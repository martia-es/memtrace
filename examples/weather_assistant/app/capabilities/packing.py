"""Capability de maleta: delega en otro agente, `packing-advisor`.

Es el caso que MemTrace detecta como conexión con un agente (ADR-053): el SDK anota su nombre en el span de la tool que lo llama,
y mientras nadie lo apruebe sale como conexión sin declarar.
"""

from pydantic_ai import Agent, RunContext

from app.agents.deps import AssistantDeps
from app.capabilities.base import Capability

PACKING_AGENT_NAME = "packing-advisor"

# sin modelo propio: usa el del agente que lo llama
packing_agent = Agent(
    name=PACKING_AGENT_NAME,
    output_type=str,
    instructions="Recomiendas en tres líneas qué meter en la maleta según el tiempo que te describen. No inventes datos del tiempo.",
)


async def ask_packing_advisor(ctx: RunContext[AssistantDeps], weather_summary: str) -> str:
    """Pide al asesor de equipaje qué llevar. `weather_summary`: el tiempo previsto, ya consultado, en una o dos frases."""
    result = await packing_agent.run(weather_summary, model=ctx.model, usage=ctx.usage)
    return result.output


packing_capability = Capability(
    name="packing",
    description="Qué meter en la maleta (lo responde otro agente)",
    instructions=(
        "Para preguntas sobre qué llevar o qué meter en la maleta, consulta antes la previsión y pasa un resumen a "
        "`ask_packing_advisor`."
    ),
    tools=[ask_packing_advisor],
)
