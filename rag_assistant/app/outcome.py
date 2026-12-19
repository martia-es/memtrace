"""Autoevaluación del agente: devuelve la respuesta y si la resolvió, y esa nota viaja a Mem en la traza.

Mem lee `memtrace.outcome` (`success` o `failure`) del span raíz del turno (`conversation_turn`). Sin esa nota, o sin error,
bucle, evaluador ni voto, el episodio queda como «unknown» y el descubrimiento no lo usa.
"""

from opentelemetry import trace
from pydantic import BaseModel, Field

OUTCOME_ATTRIBUTE = "memtrace.outcome"


class AgentReply(BaseModel):
    """Lo que devuelve el agente: el texto para la persona y su propia valoración."""

    reply: str = Field(description="Respuesta para la persona.")
    solved: bool = Field(
        description=(
            "true si la respuesta resuelve lo que pidió la persona con la información de las FAQs; "
            "false si no pudiste, no encontraste la respuesta en las FAQs o tienes dudas."
        )
    )


def report_outcome(reply: AgentReply) -> None:
    """Escribe la nota en el span actual (el del turno). Sin traza activa no hace nada."""
    span = trace.get_current_span()
    if span.is_recording():
        span.set_attribute(OUTCOME_ATTRIBUTE, "success" if reply.solved else "failure")
