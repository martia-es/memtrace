"""Autoevaluación del agente: llama a `report_outcome` al terminar y esa nota viaja a Mem en la traza.

Mem lee `memtrace.outcome` (`success` o `failure`) del span raíz del turno (`conversation_turn`). Sin esa nota, y sin error,
bucle, evaluador ni voto, el episodio queda como «unknown» y el descubrimiento no lo usa.

Es una herramienta y no una salida estructurada a propósito: con Groq, la salida estructurada rompía el chat en 1 o 2 de cada 8
preguntas, mientras que si el modelo no llama a la herramienta el usuario recibe igual su respuesta y el turno queda sin nota.
"""

from opentelemetry import trace
from pydantic_ai import RunContext

from app.agents.deps import AssistantDeps

OUTCOME_ATTRIBUTE = "memtrace.outcome"

# Va aparte del prompt (que puede venir del registro de MemTrace), así que vale siempre.
OUTCOME_INSTRUCTIONS = (
    "Antes de escribir tu respuesta final, llama siempre una vez a report_outcome: solved=true si resolviste lo que pidió la persona "
    "con la información de las FAQs; solved=false si no pudiste, no encontraste datos o tienes dudas."
)


async def report_outcome(ctx: RunContext[AssistantDeps], solved: bool) -> str:
    """Anota si resolviste la petición de la persona. Llámala una vez, justo antes de tu respuesta final."""
    ctx.deps.solved = solved  # si se llama más de una vez, vale la última
    return "ok"


def write_outcome(solved: bool | None) -> None:
    """Escribe la nota en el span actual (el del turno). Sin nota del modelo o sin traza activa no hace nada."""
    if solved is None:
        return
    span = trace.get_current_span()
    if span.is_recording():
        span.set_attribute(OUTCOME_ATTRIBUTE, "success" if solved else "failure")
