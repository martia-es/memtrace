from app.agents.assistant import build_assistant
from app.agents.deps import AssistantDeps
from app.capabilities.packing import PACKING_AGENT_NAME, packing_agent, packing_capability
from app.capabilities.registry import ALL_CAPABILITIES, build_capabilities
from pydantic_ai.models.test import TestModel


async def test_delegates_to_the_packing_advisor_agent():
    assert packing_agent.name == PACKING_AGENT_NAME
    agent = build_assistant("test", [packing_capability])
    model = TestModel(call_tools=["ask_packing_advisor"])
    with packing_agent.override(model=TestModel(custom_output_text="Un paraguas")):
        result = await agent.run("¿Qué meto en la maleta?", model=model, deps=AssistantDeps(weather=None))
    calls = [p.tool_name for m in result.all_messages() for p in m.parts if p.part_kind == "tool-return"]
    assert "ask_packing_advisor" in calls


def test_only_the_running_assistant_has_it():
    assert "packing" not in [c.name for c in ALL_CAPABILITIES]
    assert "packing" in [c.name for c in build_capabilities(None)]
