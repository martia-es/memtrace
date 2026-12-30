"""python3 -m unittest scripts/test_demo_pii.py"""

import io
import subprocess
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import demo_pii  # noqa: E402


def span(name, attributes=None, status=""):
    return {"SpanName": name, "SpanAttributes": attributes or {}, "StatusMessage": status, "Events": []}


MASKED = [
    span("pii_prompt", {"gen_ai.input.messages": "Mi correo es ****"}),
    span("pii_tool_result", {"memtrace.output": "Correo del cliente: ****"}),
    span("pii_error", status="No se pudo avisar a ****"),
]
CLEAN = {"ClickHouse": [], "Postgres": [], "Kafka": []}


def passes(masked, found):
    with redirect_stdout(io.StringIO()):
        return demo_pii.report(masked, found)


class DemoPiiTest(unittest.TestCase):
    def test_passes_when_masked_and_not_stored(self):
        self.assertTrue(passes(demo_pii.masked_cases(MASKED), CLEAN))

    def test_fails_when_the_email_is_anywhere(self):
        for store in CLEAN:
            self.assertFalse(passes(demo_pii.masked_cases(MASKED), {**CLEAN, store: ["x"]}), store)

    def test_fails_when_a_case_is_not_masked(self):
        for index in range(len(MASKED)):
            spans = [s for i, s in enumerate(MASKED) if i != index]
            self.assertFalse(passes(demo_pii.masked_cases(spans), CLEAN))

    def test_error_must_be_masked_in_the_status_message(self):
        spans = [*MASKED[:2], span("pii_error", {"x": "No se pudo avisar a ****"})]
        self.assertFalse(demo_pii.masked_cases(spans)["error"])

    def test_counting_finds_the_email_around_nul_bytes(self):
        data = b"a\x00b " + demo_pii.EMAIL.upper().encode() + b"\x00c\n"
        done = subprocess.run(["sh", "-c", demo_pii.COUNT, "sh", demo_pii.EMAIL], input=data, capture_output=True, check=True)
        self.assertEqual(done.stdout.strip(), b"1")

    def test_unreadable_store_is_a_failure(self):
        broken = subprocess.CompletedProcess([], 1, b"", b"boom")
        with mock.patch.object(demo_pii.subprocess, "run", return_value=broken):
            with self.assertRaises(demo_pii.Failure):
                demo_pii.scan("compose", "demo-pii-x")


if __name__ == "__main__":
    unittest.main()
