import json
import os
import subprocess
import sys
import tempfile
import unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "method.py")
HEAD = """---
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
"""
CRITERIA = """
## Acceptance criteria
- [ ] works
"""
CLARIFIED = """
## Clarifications
- Q: Where does it live? | A: In src | by: Marta

## Target shape
src/a.py holds it.
"""
# A task as it was written before Clarifications existed
LEGACY = HEAD + CRITERIA
TASK = HEAD + CLARIFIED + CRITERIA + "\n## Assumptions\n- none\n"
PENDING = "\n## Assumptions\n- [ ] names stay in English\n"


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

    def put(self, text):
        with open(self.task, "w") as f:
            f.write(text)

    def test_approval_is_refused_while_something_is_open(self):
        cases = {
            "Clarifications is missing": HEAD + CRITERIA,
            "unanswered": HEAD + CLARIFIED.replace("In src", "?") + CRITERIA,
            "without 'by:'": HEAD + CLARIFIED.replace(" | by: Marta", "") + CRITERIA,
            "Target shape is missing": HEAD + CLARIFIED.replace("## Target shape\nsrc/a.py holds it.\n", "") + CRITERIA,
            "no questions": HEAD + "\n## Clarifications\nnothing yet\n\n## Target shape\nx\n" + CRITERIA,
            "malformed": HEAD + CLARIFIED.replace("| A:", "| R:") + CRITERIA,
        }
        for expected, text in cases.items():
            self.put(text)
            out = self.say("/approve T-1")
            self.assertIn("Not recorded", out, expected)
            self.assertIn(expected, out)
            self.assertEqual(self.write_code(), 2, expected)

    def test_none_is_only_for_trivial_tasks(self):
        trivial = HEAD.replace("  - src/", "  - src/a.py") + "\n## Clarifications\n- none: typo in a comment\n" + CRITERIA
        self.put(trivial)
        self.assertIn("approved", self.say("/approve T-1"))
        for text in (
            HEAD + "\n## Clarifications\n- none: small\n" + CRITERIA,  # a folder
            trivial.replace("typo in a comment", ""),  # no reason
            trivial.replace("  - src/a.py", "  - src/a.py\n  - src/b.py"),  # two files
            trivial.replace("  - src/a.py", "  - migrations/a.sql"),  # sensitive
            trivial.replace("status: definition", "status: definition\nreview: human"),
            trivial.replace("- none: typo in a comment", "- none: typo\n- Q: x | A: y | by: Marta"),
        ):
            self.put(text)
            self.assertIn("Not recorded", self.say("/approve T-1"), text)

    def test_the_task_file_itself_does_not_count_as_a_second_file(self):
        self.put(HEAD.replace("  - src/", "  - src/a.py\n  - tasks/T-1.md")
                 + "\n## Clarifications\n- none: typo\n" + CRITERIA)
        self.assertIn("approved", self.say("/approve T-1"))

    def test_reviewer_applies_the_same_gate(self):
        self.put(HEAD + CRITERIA)
        self.assertEqual(self.as_reviewer("status: definition", "status: in_progress"), 2)
        self.put(TASK)
        self.assertEqual(self.as_reviewer("status: definition", "status: in_progress"), 0)

    def test_fingerprint_covers_answers_but_not_old_tasks(self):
        sys.path.insert(0, os.path.dirname(HOOK))
        import hashlib

        import method

        old = hashlib.sha256(json.dumps(["Something.", ["src/"], ["works"]]).encode()).hexdigest()[:12]
        self.assertEqual(method.fingerprint(LEGACY), old)
        self.assertNotEqual(method.fingerprint(TASK), old)
        self.assertNotEqual(method.fingerprint(TASK), method.fingerprint(TASK.replace("In src", "In lib")))

    def test_a_new_answer_during_the_build_needs_approval_again(self):
        self.put(TASK)
        self.say("/approve T-1")
        self.assertEqual(self.write_code(), 0)
        self.assertEqual(self.edit_task("In src", "In lib"), 0)
        self.assertEqual(self.write_code(), 2)
        self.say("/approve T-1")
        self.assertEqual(self.write_code(), 0)

    def test_old_tasks_keep_working_without_the_new_sections(self):
        sys.path.insert(0, os.path.dirname(HOOK))
        import method

        self.put(LEGACY.replace("status: definition", "status: in_progress")
                 .replace("fingerprint:", f"fingerprint: {method.fingerprint(LEGACY)}"))
        self.assertEqual(self.write_code(), 0)
        self.assertEqual(self.edit_task("- [ ] works", "- [x] works | evidence: ok"), 0)
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 0)
        self.assertIn("accepted", self.say("/accept T-1"))

    def test_verification_needs_the_assumptions_section(self):
        self.put(HEAD + CLARIFIED + CRITERIA)
        self.say("/approve T-1")
        self.assertEqual(self.edit_task("- [ ] works", "- [x] works | evidence: ok"), 0)
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 2)
        self.assertEqual(self.edit_task("- [x] works | evidence: ok", "- [x] works | evidence: ok\n\n## Assumptions\n- none"), 0)
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 0)

    def test_only_a_person_confirms_assumptions(self):
        self.put(HEAD + CLARIFIED + CRITERIA + PENDING)
        self.say("/approve T-1")
        self.assertEqual(self.edit_task("- [ ] names stay", "- [x] names stay"), 2)
        self.assertEqual(self.tool("Write", file_path=self.task.replace("T-1", "T-2"),
                                   content=TASK.replace("- none", "- [x] sure")), 2)
        self.assertEqual(self.edit_task("- [ ] works", "- [x] works | evidence: ok"), 0)
        self.assertEqual(self.edit_task("status: in_progress", "status: verification"), 0)
        self.assertEqual(self.as_reviewer("status: verification", "status: done"), 2)
        out = self.say("/accept T-1")
        self.assertIn("not confirmed", out)
        self.assertIn("status: verification", self.read())
        self.assertIn("1 assumption(s) confirmed", self.say("/confirm T-1"))
        self.assertIn("- [x] names stay in English | confirmed:", self.read())
        self.assertIn("no pending", self.say("/confirm T-1"))
        self.assertIn("accepted", self.say("/accept T-1"))

    def test_the_reviewer_cannot_touch_assumptions(self):
        self.put(HEAD + CLARIFIED + CRITERIA + PENDING)
        self.assertEqual(self.as_reviewer("- [ ] names stay", "- [x] names stay"), 2)
        self.assertEqual(self.as_reviewer("names stay in English", "names stay"), 2)

    def test_agent_cannot_schedule_or_run_a_confirmation(self):
        self.assertEqual(self.tool("ScheduleWakeup", prompt="/confirm T-1"), 2)
        self.assertEqual(self.tool("Bash", command="claude -p '/confirm T-1'"), 2)
        self.assertEqual(self.tool("Write", file_path=".claude/skills/confirm/SKILL.md", content="x"), 2)

    def test_outside_the_project_is_free(self):
        self.assertEqual(self.tool("Write", file_path="/tmp/note.txt", content="x"), 0)


if __name__ == "__main__":
    unittest.main()
