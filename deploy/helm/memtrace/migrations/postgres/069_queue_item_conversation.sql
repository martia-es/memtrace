-- Copia de la conversación de un item de cola (ADR-084): sobrevive a la retención de trazas.
-- NULL = todavía no copiada; {"messages": []} = la traza no tenía contenido.
ALTER TABLE annotation_queue_items ADD COLUMN IF NOT EXISTS conversation JSONB;
