import json
import os
import subprocess
import sys
import tempfile
import unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "method.py")
TASK = """---
id: T-1
status: definition
files:
  - src/
approved_by:
approved_on:
fingerprint:
---
# Test

## Request
Something.

## Acceptance criteria
- [ ] works
"""


class MethodTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = os.path.realpath(tmp.name)
        subprocess.run(["git", "init", "-q", self.root], check=True)
        os.mkdir(os.path.join(self.root, "tasks"))
        self.task = os.path.join(self.root, "tasks/T-1.md")

    def hook(self, **data):
        env = {**os.environ, "CLAUDE_PROJECT_DIR": self.root}
        return subprocess.run([sys.executable, HOOK], input=json.dumps({"cwd": self.root, **data}),
                              capture_output=True, text=True, env=env)

    def tool(self, name, **args):
        return self.hook(hook_event_name="PreToolUse", tool_name=name, tool_input=args).returncode

    def say(self, prompt):
        return self.hook(hook_event_name="UserPromptSubmit", prompt=prompt).stdout

    def edit_task(self, old, new):
        code = self.tool("Edit", file_path=self.task, old_string=old, new_string=new)
        if code == 0:
            text = self.read().replace(old, new, 1)
            with open(self.task, "w") as f:
                f.write(text)
        return code

    def read(self):
        with open(self.task) as f:
            return f.read()

    def write_code(self, path="src/a.py"):
        return self.tool("Write", file_path=os.path.join(self.root, path), content="x")

    def create(self):
        self.assertEqual(self.tool("Write", file_path=self.task, content=TASK), 0)
        with open(self.task, "w") as f:
            f.write(TASK)

    def test_full_journey(self):
        self.assertEqual(self.write_code(), 2)
        self.create()
        self.assertEqual(self.write_code(), 2)
        self.assertIn("approved", self.say("/approve T-1"))
        self.assertEqual(self.write_code(), 0)
        self.assertEqual(self.write_code("other.py"), 2)
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 2)
        self.assertEqual(self.edit_task("- [ ] works", "- [x] works | evidence: test ok"), 0)
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 0)
        self.assertEqual(self.write_code(), 2)
        self.assertIn("goes back", self.say("/reject T-1 a case is missing"))
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 0)
        self.assertIn("accepted", self.say("/accept T-1"))
        self.assertIn("status: done", self.read())

    def test_agent_cannot_approve(self):
        self.create()
        self.assertEqual(self.edit_task("status: definition", "status: in_progress"), 2)
        self.assertEqual(self.tool("Bash", command="sed -i '' s/a/b/ tasks/T-1.md"), 2)
        self.assertEqual(self.tool("Bash", command="claude -p '/approve T-1'"), 2)
        self.assertEqual(self.tool("ScheduleWakeup", prompt="/approve T-1"), 2)
        self.assertEqual(self.tool("Write", file_path=".claude/settings.json", content="{}"), 2)
        self.assertEqual(self.tool("Bash", command="git add tasks/T-1.md && npm test"), 0)

    def test_changing_the_definition_needs_new_approval(self):
        self.create()
        self.say("/approve T-1")
        self.assertEqual(self.edit_task("  - src/", "  - src/\n  - other.py"), 0)
        self.assertEqual(self.write_code("other.py"), 2)
        self.say("/approve T-1")
        self.assertEqual(self.write_code("other.py"), 0)

    def as_reviewer(self, old, new):
        args = {"file_path": self.task, "old_string": old, "new_string": new}
        who = {"tool_name": "Edit", "tool_input": args, "agent_type": "reviewer", "session_id": "s-rev"}
        code = self.hook(hook_event_name="PreToolUse", **who).returncode
        if code == 0:
            text = self.read().replace(old, new, 1)
            with open(self.task, "w") as f:
                f.write(text)
            self.hook(hook_event_name="PostToolUse", **who)
        return code

    def worked_on(self, path="src/a.py", session="s-dev"):
        return self.hook(hook_event_name="PostToolUse", tool_name="Write", session_id=session,
                         tool_input={"file_path": os.path.join(self.root, path)})

    def board(self):
        with open(os.path.join(self.root, "tasks/KANBAN.md")) as f:
            return f.read()

    def test_reviewer_approves_and_accepts(self):
        self.create()
        self.assertEqual(self.as_reviewer("status: definition", "status: in_progress"), 0)
        self.assertIn("approved_by: agent:reviewer", self.read())
        self.assertEqual(self.write_code(), 0)
        self.worked_on()
        self.worked_on()
        self.assertIn("sessions: s-rev, s-dev\n", self.read())
        self.assertIn("## In progress (1)", self.board())
        self.assertEqual(self.edit_task("- [ ] works", "- [x] works | evidence: ok"), 0)
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 0)
        self.assertEqual(self.edit_task("status: verification", "status: done"), 2)
        self.assertEqual(self.as_reviewer("status: verification", "status: done"), 0)
        self.assertIn("accepted_by: agent:reviewer", self.read())
        self.assertIn("goes back", self.say("/reject T-1 not convinced"))
        self.assertNotIn("agent:reviewer\naccepted_on: 2", self.read())

    def test_reviewer_cannot_code_or_redefine(self):
        self.create()
        self.assertEqual(self.as_reviewer("Something.", "Something else."), 2)
        self.assertEqual(self.hook(hook_event_name="PreToolUse", tool_name="Write", agent_type="reviewer",
                                   tool_input={"file_path": "src/a.py"}).returncode, 2)

    def test_sensitive_work_needs_a_person(self):
        with open(self.task, "w") as f:
            f.write(TASK.replace("  - src/", "  - migrations/"))
        self.assertEqual(self.as_reviewer("status: definition", "status: in_progress"), 2)
        self.say("/approve T-1")
        self.assertEqual(self.write_code("migrations/1.sql"), 0)

    def test_dependencies_block_the_work(self):
        with open(self.task, "w") as f:
            f.write(TASK.replace("files:", "depends_on: T-0\nfiles:"))
        self.say("/approve T-1")
        self.assertEqual(self.write_code(), 2)

    def test_session_start_lists_open_tasks(self):
        self.create()
        self.assertIn("T-1", self.hook(hook_event_name="SessionStart").stdout)

    def test_outside_the_project_is_free(self):
        self.assertEqual(self.tool("Write", file_path="/tmp/note.txt", content="x"), 0)


if __name__ == "__main__":
    unittest.main()
