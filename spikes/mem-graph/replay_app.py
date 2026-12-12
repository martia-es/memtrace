"""Arranca el asistente del tiempo con una lección añadida a su prompt, sin tocar su código (solo para el experimento de repetición).

Se lanza desde weather_assistant/, con su entorno y las mismas variables de MemTrace que la instancia original:
  REPLAY_LESSON="..." uvicorn replay_app:app --app-dir <spikes/mem-graph> --port 8102
Sin REPLAY_LESSON es el control: exactamente el prompt original. La lección se añade al final, venga el prompt del registro o del código.
"""
import os
import sys

sys.path.insert(0, os.getcwd())  # el paquete `app` del asistente

import app.main as main  # noqa: E402

lesson = os.getenv("REPLAY_LESSON", "").strip()
if lesson:
    _build = main.build_assistant

    def build_with_lesson(model, capabilities, instructions=None):
        extra = "\n\nLección aprendida de conversaciones anteriores: " + lesson
        if callable(instructions):
            base = instructions
            instructions = lambda *a, **k: base(*a, **k) + extra  # noqa: E731
        elif instructions is not None:
            instructions += extra
        else:
            from app.agents.assistant import compose_instructions
            instructions = compose_instructions(capabilities) + extra
        return _build(model, capabilities, instructions)

    main.build_assistant = build_with_lesson

app = main.app
