-- Informes con pestañas, secciones y bloques (ADR-107): el layout completo es un documento por informe.
-- Idempotente: las migraciones se relanzan en cada despliegue y solo se rellena lo que aún no tiene layout.
-- `metric_report_charts` se conserva sin tocar (permite volver a la versión anterior); ya no se escribe.

ALTER TABLE metric_reports ADD COLUMN IF NOT EXISTS layout JSONB;

UPDATE metric_reports r
   SET layout = jsonb_build_object('tabs', jsonb_build_array(jsonb_build_object(
         'id', gen_random_uuid(),
         'title', '',
         'sections', jsonb_build_array(jsonb_build_object(
           'id', gen_random_uuid(),
           'title', NULL,
           'blocks', COALESCE((
             SELECT jsonb_agg(jsonb_build_object(
                      'id', c.id, 'type', 'chart', 'customMetricId', c.custom_metric_id,
                      'x', c.grid_x, 'y', c.grid_y, 'w', c.grid_w, 'h', c.grid_h
                    ) ORDER BY c.grid_y, c.grid_x)
               FROM metric_report_charts c
              WHERE c.report_id = r.id
           ), '[]'::jsonb)
         ))
       )))
 WHERE r.layout IS NULL;
