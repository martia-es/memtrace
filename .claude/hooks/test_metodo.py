import json
import os
import subprocess
import sys
import tempfile
import unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "metodo.py")
TASK = """---
id: T-1
estado: definicion
archivos:
  - src/
aprobado_por:
aprobado_el:
huella:
---
# Prueba

## Petición
Algo.

## Criterios de aceptación
- [ ] funciona
"""


class MetodoTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = os.path.realpath(tmp.name)
        subprocess.run(["git", "init", "-q", self.root], check=True)
        os.mkdir(os.path.join(self.root, "tasks"))
        self.task = os.path.join(self.root, "tasks/T-1.md")

    def hook(self, **data):
        env = {**os.environ, "CLAUDE_PROJECT_DIR": self.root}
        return subprocess.run(
            [sys.executable, HOOK],
            input=json.dumps({"cwd": self.root, **data}),
            capture_output=True,
            text=True,
            env=env,
        )

    def tool(self, name, **args):
        return self.hook(
            hook_event_name="PreToolUse", tool_name=name, tool_input=args
        ).returncode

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
        self.assertIn("aprobada", self.say("/approve T-1"))
        self.assertEqual(self.write_code(), 0)
        self.assertEqual(self.write_code("other.py"), 2)
        self.assertEqual(
            self.edit_task("estado: en_progreso", "estado: verificacion"), 2
        )
        self.assertEqual(
            self.edit_task("- [ ] funciona", "- [x] funciona | evidencia: test ok"), 0
        )
        self.assertEqual(
            self.edit_task("estado: en_progreso", "estado: verificacion"), 0
        )
        self.assertEqual(self.write_code(), 2)
        self.assertIn("vuelve", self.say("/reject T-1 falta un caso"))
        self.assertEqual(
            self.edit_task("estado: en_progreso", "estado: verificacion"), 0
        )
        self.assertIn("aceptada", self.say("/accept T-1"))
        self.assertIn("estado: hecha", self.read())

    def test_agent_cannot_approve(self):
        self.create()
        self.assertEqual(self.edit_task("estado: definicion", "estado: en_progreso"), 2)
        self.assertEqual(self.tool("Bash", command="sed -i '' s/a/b/ tasks/T-1.md"), 2)
        self.assertEqual(self.tool("Bash", command="claude -p '/approve T-1'"), 2)
        self.assertEqual(self.tool("ScheduleWakeup", prompt="/approve T-1"), 2)
        self.assertEqual(
            self.tool("Write", file_path=".claude/settings.json", content="{}"), 2
        )
        self.assertEqual(
            self.tool("Bash", command="git add tasks/T-1.md && npm test"), 0
        )

    def test_changing_the_definition_needs_new_approval(self):
        self.create()
        self.say("/approve T-1")
        self.assertEqual(self.edit_task("  - src/", "  - src/\n  - other.py"), 0)
        self.assertEqual(self.write_code("other.py"), 2)
        self.say("/approve T-1")
        self.assertEqual(self.write_code("other.py"), 0)

    def test_outside_the_project_is_free(self):
        self.assertEqual(self.tool("Write", file_path="/tmp/nota.txt", content="x"), 0)


if __name__ == "__main__":
    unittest.main()
