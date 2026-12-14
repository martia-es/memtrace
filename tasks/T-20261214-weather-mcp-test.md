---
id: T-20261214-weather-mcp-test
status: done
phase: Maintenance
files:
  - weather_assistant/tests/test_air_quality_mcp.py
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 4609dd863642
sessions: 9a55480e-a7b7-4d6a-9683-5d3ac683bfe6
accepted_by: Marta
accepted_on: 2026-12-14
---
# Fix the failing MCP span test in weather_assistant

## Request
Look into `test_tool_span_names_the_mcp_server`, which fails on main («sii»).

## Clarifications
- none: one test file, no change of behaviour; the fixture just does what the other span fixture already does.

## Target shape
The `spans` fixture turns tracing on (`tests/conftest.py` turns it off for every test, so no span is recorded):

```python
@pytest.fixture
def spans(monkeypatch):
    memtrace.shutdown()
    monkeypatch.setenv("MEMTRACE_ENABLED", "true")
    ...
```

## Decisions
- Same pattern as the `spans` fixture in `tests/test_input_guardrail.py`.

## Acceptance criteria
- [x] All weather_assistant tests pass | evidence: `pytest -q` on Python 3.11, 112 passed

## Assumptions
- none

## Next step
Waiting for /accept; then merge fix/weather-mcp-test into main.

## History
