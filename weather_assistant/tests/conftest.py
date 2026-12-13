import os

# Los tests nunca envían trazas al MemTrace del `.env` (se carga con override=False, así que gana esto).
# Los que comprueban spans lo vuelven a activar con un exportador en memoria.
os.environ["MEMTRACE_ENABLED"] = "false"
