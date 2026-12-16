CLUSTER ?= memtrace-cluster
NS      ?= memtrace
PYTHON  ?= python3
# Nombre completo: Podman antepone "localhost/" a los nombres cortos y el pod (memtrace/api:dev) no la encontraría
API_IMAGE  ?= docker.io/memtrace/api:dev
INGEST_IMAGE ?= docker.io/memtrace/ingest:dev
DASH_IMAGE ?= docker.io/memtrace/dashboard:dev
DOCS_IMAGE ?= docker.io/memtrace/docs:dev
# Debe coincidir con la imagen del CronJob (k8s/81-model-pricing-sync.yaml)
PRICING_IMAGE ?= localhost/memtrace/model-pricing:dev
# Debe coincidir con la imagen del CronJob (k8s/86-model-quality-sync.yaml)
QUALITY_IMAGE ?= localhost/memtrace/model-quality:dev
# Debe coincidir con la imagen del CronJob (k8s/90-mem-episodes.yaml)
MEM_IMAGE ?= localhost/memtrace/mem:dev
# Debe coincidir con la imagen del CronJob (k8s/91-mem-discovery.yaml)
MEM_DISCOVERY_IMAGE ?= localhost/memtrace/mem-discovery:dev

.DEFAULT_GOAL := help
.PHONY: demo demo-down demo-reset load-seed load-read load-clean load-ingest help check up images dashboard api ingest monitoring monitoring-down prune kafka-topics dedupe dedupe-cleanup compact metrics-server keda autoscaling autoscaling-down status forward logs query migrate backfill-experiment-id netpol-check migrate-postgres pricing-sync quality-sync down reset db-reset dev-data docs weather weather-bg weather-stop weather-restart rag rag-bg rag-stop rag-restart

help: ## Muestra esta ayuda
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

check: ## Comprueba que docker, kind y kubectl están instalados
	@for tool in docker kind kubectl; do \
		command -v $$tool >/dev/null 2>&1 || { echo "Falta '$$tool': instálalo antes de continuar"; exit 1; }; \
	done
	@docker info >/dev/null 2>&1 || { echo "Docker no está en ejecución"; exit 1; }
	@echo "OK: docker, kind y kubectl disponibles"

up: check ## Levanta todo en 1 solo comando (clúster, despliegue, migraciones y puertos)
	@if kind get clusters 2>/dev/null | grep -q "^$(CLUSTER)$$"; then \
		echo "El clúster '$(CLUSTER)' ya existe."; \
		docker start $(CLUSTER)-control-plane >/dev/null 2>&1 || true; \
	else \
		kind create cluster --name $(CLUSTER); \
	fi
	kubectl config use-context kind-$(CLUSTER)
	@$(MAKE) --no-print-directory images
	# los Jobs son inmutables: todos son idempotentes y se recrean en cada despliegue (un cambio en su spec haría fallar el apply)
	kubectl delete job clickhouse-migrate postgres-migrate kafka-topics dedupe-otel-traces -n $(NS) --ignore-not-found
	kubectl apply -k .
	kubectl wait --for=condition=complete job/clickhouse-migrate -n $(NS) --timeout=300s
	kubectl rollout status statefulset/clickhouse -n $(NS) --timeout=300s
	kubectl rollout status statefulset/postgres -n $(NS) --timeout=300s
	kubectl rollout status statefulset/kafka -n $(NS) --timeout=300s
	kubectl wait --for=condition=complete job/kafka-topics -n $(NS) --timeout=300s
	kubectl rollout status deployment/otel-collector deployment/otel-collector-writer -n $(NS) --timeout=300s
	kubectl rollout status deployment/api -n $(NS) --timeout=300s
	kubectl rollout status deployment/ingest -n $(NS) --timeout=300s
	kubectl rollout status deployment/dashboard -n $(NS) --timeout=300s
	kubectl rollout status deployment/docs -n $(NS) --timeout=300s
	@$(MAKE) --no-print-directory pricing-sync
	@$(MAKE) --no-print-directory quality-sync
	@$(MAKE) --no-print-directory prune
	@pkill -f "kubectl port-forward" 2>/dev/null || true
	@nohup kubectl port-forward svc/clickhouse 8123:8123 -n $(NS) >/dev/null 2>&1 &
	@nohup kubectl port-forward svc/dashboard 8080:8080 -n $(NS) >/dev/null 2>&1 &
	@nohup kubectl port-forward svc/postgres 5432:5432 -n $(NS) >/dev/null 2>&1 &
	@nohup kubectl port-forward svc/docs 8081:8080 -n $(NS) >/dev/null 2>&1 &
	@nohup kubectl port-forward svc/api 3001:3001 -n $(NS) >/dev/null 2>&1 &
	@$(MAKE) --no-print-directory weather-bg
	@$(MAKE) --no-print-directory rag-bg
	@echo ""
	@echo "✨ ¡Todo listo en 1 solo comando!"
	@echo "  • Dashboard:         http://localhost:8080"
	@echo "  • Documentación:     http://localhost:8081"
	@echo "  • API (SDK/ejemplos): http://localhost:3001"
	@echo "  • UI de ClickHouse:  http://localhost:8123/play (Usuario: default | Pass: memtrace-dev-only)"
	@echo "  • Asistente del tiempo: http://localhost:8000 (logs: weather_assistant/uvicorn.log)"
	@echo "  • Asistente RAG de FAQs: http://localhost:8001 (logs: rag_assistant/uvicorn.log)"
	@echo "  • OTel Collector:    solo accesible desde el servicio ingest (ingesta: http://localhost:8080/api/v1/ingest)"
	@echo "  • Postgres:          localhost:5432 (Usuario: memtrace | DB: memtrace_identity | Pass: memtrace-dev-only)"
	@echo ""

images: ## Construye las imágenes de la API, la ingesta, el dashboard y la documentación y las carga en el clúster (reinicia sus pods)
	docker build -t $(API_IMAGE) api
	docker build --target ingest -t $(INGEST_IMAGE) api
	docker build -f dashboard/Dockerfile -t $(DASH_IMAGE) .
	docker build -t $(DOCS_IMAGE) docs-site
	docker build -t $(PRICING_IMAGE) analytics/model_pricing
	docker build -t $(QUALITY_IMAGE) analytics/model_quality
	docker build --target episodes -t $(MEM_IMAGE) analytics/mem
	docker build --target discovery -t $(MEM_DISCOVERY_IMAGE) analytics/mem
	@tmp=$$(mktemp -t memtrace-image.XXXXXX); \
	for img in $(API_IMAGE) $(INGEST_IMAGE) $(DASH_IMAGE) $(DOCS_IMAGE) $(PRICING_IMAGE) $(QUALITY_IMAGE) $(MEM_IMAGE) $(MEM_DISCOVERY_IMAGE); do \
		docker save -o $$tmp $$img && kind load image-archive $$tmp --name $(CLUSTER) || { rm -f $$tmp; exit 1; }; \
	done; rm -f $$tmp
	@kubectl rollout restart deployment/api deployment/ingest deployment/dashboard deployment/docs -n $(NS) 2>/dev/null \
		&& kubectl rollout status deployment/api deployment/ingest deployment/dashboard deployment/docs -n $(NS) --timeout=300s || true
	@$(MAKE) --no-print-directory prune

# Reconstruye UNA imagen, la carga en el clúster, reinicia su deployment y relanza solo su port-forward
# $(1)=deployment  $(2)=imagen  $(3)=comando docker build  $(4)=puerto local:servicio
define redeploy
	$(3)
	@tmp=$$(mktemp -t memtrace-image.XXXXXX); \
	docker save -o $$tmp $(2) && kind load image-archive $$tmp --name $(CLUSTER) || { rm -f $$tmp; exit 1; }; rm -f $$tmp
	kubectl rollout restart deployment/$(1) -n $(NS)
	kubectl rollout status deployment/$(1) -n $(NS) --timeout=300s
	@pkill -f "kubectl port-forward svc/$(1) " 2>/dev/null || true
	@nohup kubectl port-forward svc/$(1) $(4) -n $(NS) >/dev/null 2>&1 &
	@$(MAKE) --no-print-directory prune
endef

dashboard: ## Reconstruye y despliega solo el dashboard (más rápido que make images)
	$(call redeploy,dashboard,$(DASH_IMAGE),docker build -f dashboard/Dockerfile -t $(DASH_IMAGE) .,8080:8080)
	@echo "Dashboard actualizado: http://localhost:8080 (recarga forzada: Ctrl/Cmd+Shift+R)"

api: ## Reconstruye y despliega solo la API (más rápido que make images)
	$(call redeploy,api,$(API_IMAGE),docker build -t $(API_IMAGE) api,3001:3001)
	@echo "API actualizada: http://localhost:3001"

ingest: ## Reconstruye y despliega solo el servicio de ingesta (ADR-098); queda también en http://localhost:3002
	$(call redeploy,ingest,$(INGEST_IMAGE),docker build --target ingest -t $(INGEST_IMAGE) api,3002:3002)
	@echo "Ingesta actualizada: los SDK siguen enviando a http://localhost:8080/api/v1/ingest"

metrics-server: ## Instala metrics-server en el clúster local (lo necesita el HPA; en un clúster gestionado ya viene)
	curl -sL https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.7.2/components.yaml | \
		sed 's|        - --metric-resolution=15s|        - --metric-resolution=15s\n        - --kubelet-insecure-tls|' | kubectl apply -f -
	kubectl -n kube-system rollout status deployment/metrics-server --timeout=180s

keda: ## Instala KEDA en el clúster local (lo necesita el autoescalado del escritor por lag; en la nube, instálalo con su chart)
	kubectl apply --server-side -f https://github.com/kedacore/keda/releases/download/v2.16.1/keda-2.16.1.yaml
	kubectl -n keda rollout status deployment/keda-operator deployment/keda-metrics-apiserver deployment/keda-admission --timeout=300s

autoscaling: ## Activa el autoescalado (ADR-098): HPA por CPU en ingest y el Collector de entrada, KEDA por lag en el de escritura
	kubectl apply -k k8s/autoscaling
	@kubectl get hpa,scaledobject -n $(NS)

autoscaling-down: ## Quita el autoescalado y deja las réplicas de los manifiestos (ingest 2, Collectors 1)
	kubectl delete -k k8s/autoscaling --ignore-not-found
	kubectl scale deployment/ingest --replicas=2 -n $(NS)
	kubectl scale deployment/otel-collector deployment/otel-collector-writer --replicas=1 -n $(NS)

monitoring: ## Despliega Prometheus y Grafana (opcional, ADR-098) y abre Grafana en http://localhost:3000 (admin / memtrace-grafana-dev-only)
	kubectl apply -k k8s/monitoring
	kubectl rollout status statefulset/prometheus -n $(NS) --timeout=300s
	kubectl rollout status deployment/grafana -n $(NS) --timeout=300s
	@pkill -f "kubectl port-forward svc/grafana " 2>/dev/null || true
	@pkill -f "kubectl port-forward svc/prometheus " 2>/dev/null || true
	@nohup kubectl port-forward svc/grafana 3000:3000 -n $(NS) >/dev/null 2>&1 &
	@nohup kubectl port-forward svc/prometheus 9090:9090 -n $(NS) >/dev/null 2>&1 &
	@echo "Grafana: http://localhost:3000 (dashboard «MemTrace · Pipeline de ingesta»)  ·  Prometheus y sus alertas: http://localhost:9090/alerts"

monitoring-down: ## Quita Prometheus y Grafana. Los datos de Prometheus (PVC data-prometheus-0) se conservan: bórralos a mano si no los quieres
	-@pkill -f "kubectl port-forward svc/grafana " 2>/dev/null
	-@pkill -f "kubectl port-forward svc/prometheus " 2>/dev/null
	kubectl delete -k k8s/monitoring --ignore-not-found

docs: ## Reconstruye y despliega solo la documentación (más rápido que make images)
	$(call redeploy,docs,$(DOCS_IMAGE),docker build -t $(DOCS_IMAGE) docs-site,8081:8080)
	@echo "Documentación actualizada: http://localhost:8081 (recarga forzada: Ctrl/Cmd+Shift+R)"

prune: ## Borra imágenes viejas: las versiones anteriores que kind load deja en el nodo y las sin etiqueta de Docker/Podman (se ejecuta solo tras make images, api, dashboard, ingest y up)
	-@docker image prune -f >/dev/null 2>&1
	@$(PYTHON) scripts/prune-kind-images.py --cluster $(CLUSTER) --namespace $(NS)

status: ## Estado de pods, volúmenes y migraciones
	kubectl get pods,pvc,job -n $(NS)

forward: ## Re-ejecuta la redirección de puertos en primer plano (Ctrl+C para parar)
	@echo "Exponiendo OTel Collector (4317, 4318), ClickHouse UI (8123), Postgres (5432), la API (3001) el dashboard (http://localhost:8080) y la documentación (http://localhost:8081)..."
	@trap 'kill 0' EXIT; \
	kubectl port-forward svc/clickhouse 8123:8123 -n $(NS) & \
	kubectl port-forward svc/dashboard 8080:8080 -n $(NS) & \
	kubectl port-forward svc/postgres 5432:5432 -n $(NS) & \
	kubectl port-forward svc/docs 8081:8080 -n $(NS) & \
	kubectl port-forward svc/api 3001:3001 -n $(NS) & \
	wait

logs: ## Logs del Collector de escritura (errores de inserción en ClickHouse); el de entrada: kubectl logs deploy/otel-collector
	kubectl logs deploy/otel-collector-writer -n $(NS) --tail=100 -f

query: ## Spans y trazas por servicio guardadas en ClickHouse
	kubectl exec statefulset/clickhouse -n $(NS) -- sh -c \
		'clickhouse-client --password "$$CLICKHOUSE_PASSWORD" --query "SELECT ServiceName, count() AS spans, uniqExact(TraceId) AS traces FROM memtrace.otel_traces GROUP BY ServiceName FORMAT PrettyCompact"'

kafka-topics: ## Relanza el Job que crea y ajusta el tópico de trazas en Kafka (ADR-098)
	kubectl delete job kafka-topics -n $(NS) --ignore-not-found
	kubectl apply -f k8s/43-kafka-topics.yaml
	kubectl wait --for=condition=complete job/kafka-topics -n $(NS) --timeout=300s

compact: ## Lanza ahora el mantenimiento de otel_traces (compactar días cerrados; ADR-099) sin esperar al CronJob horario
	kubectl delete job maintain-otel-traces-manual -n $(NS) --ignore-not-found
	kubectl create job maintain-otel-traces-manual --from=cronjob/maintain-otel-traces -n $(NS)
	kubectl wait --for=condition=complete job/maintain-otel-traces-manual -n $(NS) --timeout=3600s
	kubectl logs job/maintain-otel-traces-manual -n $(NS)

rollup: ## Calcula ahora los totales por hora de Overview y Errores (ADR-106) sin esperar al CronJob
	kubectl delete job rollup-overview-manual -n $(NS) --ignore-not-found
	kubectl create job rollup-overview-manual --from=cronjob/rollup-overview -n $(NS)
	kubectl wait --for=condition=complete job/rollup-overview-manual -n $(NS) --timeout=3600s
	kubectl logs job/rollup-overview-manual -n $(NS)

dedupe: ## Relanza el Job que cambia otel_traces a su versión sin duplicados (ADR-099); es idempotente
	kubectl delete job dedupe-otel-traces -n $(NS) --ignore-not-found
	kubectl apply -f k8s/88-dedupe-otel-traces.yaml
	kubectl wait --for=condition=complete job/dedupe-otel-traces -n $(NS) --timeout=3600s
	kubectl logs job/dedupe-otel-traces -n $(NS) --tail=20

dedupe-cleanup: ## Borra la tabla antigua otel_traces_pre_dedup (ocupa disco) una vez comprobado el cambio (pide confirmación)
	@read -p "Borra la copia de otel_traces anterior al cambio de motor (ADR-099). ¿Seguro? [y/N] " ans; \
	if [ "$$ans" = "y" ] || [ "$$ans" = "Y" ]; then \
		pw=$$(kubectl get secret clickhouse-credentials -n $(NS) -o jsonpath='{.data.password}' | base64 -d); \
		ch="kubectl exec statefulset/clickhouse -n $(NS) -c clickhouse -- clickhouse-client --password $$pw"; \
		done=$$($$ch --query "SELECT count() FROM memtrace.schema_migrations WHERE version = 'dedupe-otel-traces'"); \
		[ "$$done" = "1" ] || { echo "El cambio aún no está verificado: ejecuta antes make dedupe"; exit 1; }; \
		$$ch --query "DROP TABLE IF EXISTS memtrace.otel_traces_pre_dedup SYNC" && echo "Tabla antigua borrada"; \
	else echo "Cancelado"; fi

migrate: ## Relanza las migraciones de ClickHouse
	kubectl delete job clickhouse-migrate kafka-topics dedupe-otel-traces -n $(NS) --ignore-not-found
	kubectl apply -k .
	kubectl wait --for=condition=complete job/clickhouse-migrate -n $(NS) --timeout=300s

backfill-experiment-id: ## Asigna el experimento a las filas de ClickHouse anteriores a la migración 013 (ADR-088)
	kubectl delete job backfill-experiment-id -n $(NS) --ignore-not-found
	kubectl apply -k .
	kubectl wait --for=condition=complete job/backfill-experiment-id -n $(NS) --timeout=600s
	kubectl logs job/backfill-experiment-id -n $(NS)

migrate-postgres: ## Relanza las migraciones de Postgres (necesario tras añadir un archivo en migrations/postgres/)
	kubectl delete job postgres-migrate -n $(NS) --ignore-not-found
	kubectl apply -k .
	kubectl wait --for=condition=complete job/postgres-migrate -n $(NS) --timeout=300s

pricing-sync: ## Puebla la tabla de costes (model_pricing) ahora, sin esperar al CronJob diario (no falla si no hay red)
	@kubectl delete job model-pricing-sync-manual -n $(NS) --ignore-not-found >/dev/null
	@kubectl create job model-pricing-sync-manual --from=cronjob/model-pricing-sync -n $(NS) >/dev/null
	@kubectl wait --for=condition=complete job/model-pricing-sync-manual -n $(NS) --timeout=180s \
		&& echo "Tabla de costes poblada" \
		|| echo "Aviso: la sincronización de precios falló (¿sin red?). Reintenta con 'make pricing-sync'"

quality-sync: ## Puebla la calidad por modelo (model_quality, de Arena) ahora, sin esperar al CronJob diario (no falla si no hay red)
	@kubectl delete job model-quality-sync-manual -n $(NS) --ignore-not-found >/dev/null
	@kubectl create job model-quality-sync-manual --from=cronjob/model-quality-sync -n $(NS) >/dev/null
	@kubectl wait --for=condition=complete job/model-quality-sync-manual -n $(NS) --timeout=180s \
		&& echo "Calidad por modelo poblada" \
		|| echo "Aviso: la sincronización de calidad falló (¿sin red?). Reintenta con 'make quality-sync'"

DEMO_COMPOSE = docker compose -f deploy/compose/docker-compose.yml
DEMO_PORT ?= 8080

demo: ## Demo without Kubernetes (Docker Compose): the whole stack at http://localhost:8080 (first start builds the images: a few minutes)
	@docker info >/dev/null 2>&1 || { echo "Docker is not running"; exit 1; }
	python3 deploy/compose/sync.py
	MEMTRACE_DEMO_PORT=$(DEMO_PORT) $(DEMO_COMPOSE) up -d --build --wait --wait-timeout 600
	@echo ""
	@echo "MemTrace demo ready: http://localhost:$(DEMO_PORT)  (click 'Try the demo')"
	@echo "Send traces with the demo API key: MEMTRACE_API_KEY=mtk_demo_memtrace_local_only"
	@echo "Stop: make demo-down   |   Stop and delete the data: make demo-reset"

demo-down: ## Stops the Compose demo and keeps its data
	$(DEMO_COMPOSE) down

demo-reset: ## Stops the Compose demo and DELETES its data
	$(DEMO_COMPOSE) down -v

down: weather-stop ## Para el clúster conservando los datos (reanuda con 'make up')
	@pkill -f "kubectl port-forward" 2>/dev/null || true
	docker stop $(CLUSTER)-control-plane 2>/dev/null || true

reset: ## BORRA el clúster y TODOS los datos (pide confirmación)
	@read -p "Esto elimina el clúster '$(CLUSTER)' y todas las trazas. ¿Seguro? [y/N] " ans; \
	if [ "$$ans" = "y" ] || [ "$$ans" = "Y" ]; then \
		pkill -f "kubectl port-forward" 2>/dev/null || true; \
		kind delete cluster --name $(CLUSTER); \
	else \
		echo "Cancelado"; \
	fi

backup: ## Copia de seguridad de Postgres y ClickHouse ahora (sin esperar a los CronJob nocturnos) y espera a que terminen
	-@kubectl delete job backup-now backup-now-ch -n $(NS) --ignore-not-found >/dev/null
	kubectl create job --from=cronjob/postgres-backup backup-now -n $(NS)
	kubectl create job --from=cronjob/clickhouse-backup backup-now-ch -n $(NS)
	kubectl wait --for=condition=complete job/backup-now job/backup-now-ch -n $(NS) --timeout=900s
	@kubectl logs job/backup-now -n $(NS) --all-containers
	@kubectl logs job/backup-now-ch -n $(NS)

restore-test: ## Restaura la última copia de Postgres y de ClickHouse en bases temporales y las compara con las reales (no toca los datos)
	-@kubectl delete job restore-test restore-test-ch -n $(NS) --ignore-not-found >/dev/null
	kubectl create job --from=cronjob/postgres-restore-check restore-test -n $(NS)
	@kubectl wait --for=condition=complete job/restore-test -n $(NS) --timeout=900s || { kubectl logs job/restore-test -n $(NS); exit 1; }
	@kubectl logs job/restore-test -n $(NS) | tail -n 8
	kubectl create job --from=cronjob/clickhouse-restore-check restore-test-ch -n $(NS)
	@kubectl wait --for=condition=complete job/restore-test-ch -n $(NS) --timeout=900s || { kubectl logs job/restore-test-ch -n $(NS); exit 1; }
	@kubectl logs job/restore-test-ch -n $(NS)

load-gate: ## Puerta de rendimiento (ADR-096): manda carga al clúster y falla si se pierden spans o se superan los umbrales (load-testing/thresholds.json)
	$(PYTHON) load-testing/load_gate.py --namespace $(NS)

load-seed: ## Prueba de carga de lectura: crea un proyecto aparte con 1 millón de trazas falsas
	$(PYTHON) load-testing/seed_read_data.py --namespace $(NS)

load-read: ## Prueba de carga de lectura (necesita k6 y load-seed): sube usuarios hasta que el p95 pase de 500 ms
	$(PYTHON) load-testing/run_read.py --namespace $(NS)

load-clean: ## Borra los datos, el usuario y la sesión de la prueba de carga de lectura
	$(PYTHON) load-testing/seed_read_data.py --namespace $(NS) --clean

load-ingest: ## Prueba de carga de ingesta (necesita k6): sube las trazas/s hasta que un nivel falle (COPIES=2 para probar con dos copias de ingest) y borra sus datos
	$(PYTHON) load-testing/run_ingest.py --namespace $(NS) --copies $(or $(COPIES),1)

db-reset: ## BORRA las tablas de Postgres y ClickHouse (conserva el clúster) y relanza las migraciones (pide confirmación)
	@read -p "Esto borra TODAS las tablas de Postgres y ClickHouse (trazas, datasets, usuarios...). ¿Seguro? [y/N] " ans; \
	if [ "$$ans" = "y" ] || [ "$$ans" = "Y" ]; then \
		kubectl exec statefulset/postgres -n $(NS) -- sh -c 'psql -U memtrace -d memtrace_identity -v ON_ERROR_STOP=1 -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"' && \
		kubectl exec statefulset/clickhouse -n $(NS) -- sh -c 'clickhouse-client --password "$$CLICKHOUSE_PASSWORD" --query "DROP DATABASE IF EXISTS memtrace SYNC"' && \
		$(MAKE) --no-print-directory migrate migrate-postgres && \
		kubectl rollout restart deployment/api deployment/ingest deployment/otel-collector deployment/otel-collector-writer -n $(NS) && \
		echo "Bases de datos reseteadas y migraciones aplicadas"; \
	else \
		echo "Cancelado"; \
	fi

dev-data: ## Genera trazas de ejemplo (agente simulado) para probar el dashboard. Requiere MEMTRACE_API_KEY (ver README)
	@$(PYTHON) -c "import opentelemetry.sdk, opentelemetry.exporter.otlp.proto.http" 2>/dev/null || { echo "Falta el SDK de Python: pip install -e sdk/python"; exit 1; }
	@test -n "$$MEMTRACE_API_KEY" || { echo "Falta MEMTRACE_API_KEY: crea una API key en Admin → experimento → API keys y expórtala (el Collector ya no es accesible sin la pasarela, ADR-090)"; exit 1; }
	MEMTRACE_OTLP_PROTOCOL=http/protobuf MEMTRACE_OTLP_ENDPOINT=http://localhost:8080/api/v1/ingest \
	MEMTRACE_OTLP_HEADERS="authorization=Bearer $$MEMTRACE_API_KEY" \
	MEMTRACE_CAPTURE_CONTENT=true MEMTRACE_BATCH_SCHEDULE_DELAY_MS=500 $(PYTHON) examples/02_multi_step_agent.py

netpol-check: ## Comprueba si el CNI del clúster aplica las NetworkPolicy (un pod ajeno no debe llegar al Collector)
	@kubectl run netpol-probe -n $(NS) --rm -i --restart=Never --labels=app=intruder --image=curlimages/curl:8.8.0 --command -- \
		sh -c 'code=$$(curl -s -m 5 -o /dev/null -w "%{http_code}" http://otel-collector:4318/v1/traces -X POST -H "content-type: application/json" -d "{}"); echo "respuesta=$$code"' 2>/dev/null | tee /tmp/netpol-probe.out; \
	if grep -q "respuesta=000" /tmp/netpol-probe.out; then echo "OK: el CNI aplica las NetworkPolicy (el pod ajeno no llegó al Collector)"; \
	elif grep -q "respuesta=401" /tmp/netpol-probe.out; then echo "AVISO: el pod ajeno LLEGÓ al Collector. Tu CNI no aplica NetworkPolicy (kindnet): solo te protege el token del Collector. Usa Calico o Cilium (ver ADR-090)"; \
	else echo "Resultado inesperado: revisa /tmp/netpol-probe.out"; fi

weather: ## Arranca el asistente del tiempo (API + UI en http://localhost:8000). Ctrl+C para parar
	@command -v uv >/dev/null 2>&1 || { echo "Falta 'uv': instálalo antes de continuar"; exit 1; }
	cd weather_assistant && uv sync --all-groups && uv run uvicorn app.main:app --reload --port 8000

weather-stop: ## Para el asistente del tiempo lanzado en segundo plano
	@pkill -f "uvicorn app.main:app --reload --port 8000" 2>/dev/null || true

# Relanza el asistente en segundo plano: el proceso nuevo relee el .env (la API key de MemTrace se lee solo al arrancar)
weather-bg: weather-stop ## Arranca el asistente del tiempo en segundo plano (lo usa make up)
	@command -v uv >/dev/null 2>&1 || { echo "Falta 'uv': omito el asistente del tiempo"; exit 0; }
	@cd weather_assistant && uv sync --all-groups >/dev/null && \
		(nohup uv run uvicorn app.main:app --reload --port 8000 >uvicorn.log 2>&1 &)

weather-restart: weather-bg ## Reinicia el asistente del tiempo (relee el .env: API key, id del experimento y prompt solo se leen al arrancar)
	@sleep 4
	@echo "Asistente reiniciado: http://localhost:8000 (logs: weather_assistant/uvicorn.log)"
	@curl -s -m 5 http://localhost:8000/api/prompt && echo || echo "Aún arrancando: revisa weather_assistant/uvicorn.log"

rag: ## Arranca el asistente RAG de FAQs (API + UI en http://localhost:8001). Ctrl+C para parar
	@command -v uv >/dev/null 2>&1 || { echo "Falta 'uv': instálalo antes de continuar"; exit 1; }
	cd rag_assistant && uv sync --all-groups && uv run uvicorn app.main:app --reload --port 8001

rag-stop: ## Para el asistente RAG lanzado en segundo plano
	@pkill -f "uvicorn app.main:app --reload --port 8001" 2>/dev/null || true

# Lee rag_assistant/.env (y el .env de la raíz como respaldo) solo al arrancar. Para que cada traza lleve su prompt hacen falta, de ese experimento (el del RAG):
# RAG_ASSISTANT_MEMTRACE_HEADERS, RAG_ASSISTANT_MEMTRACE_API_URL (con su id) y RAG_ASSISTANT_MEMTRACE_API_KEY
rag-bg: rag-stop ## Arranca el asistente RAG en segundo plano enlazado a MemTrace: trazas + prompt del registro (lo usa make up)
	@command -v uv >/dev/null 2>&1 || { echo "Falta 'uv': omito el asistente RAG"; exit 0; }
	@for var in RAG_ASSISTANT_MEMTRACE_HEADERS RAG_ASSISTANT_MEMTRACE_API_URL RAG_ASSISTANT_MEMTRACE_API_KEY; do \
		grep -qs "^$$var=." rag_assistant/.env .env || echo "Aviso: falta $$var en .env: el RAG no enlazará $$( [ $$var = RAG_ASSISTANT_MEMTRACE_HEADERS ] && echo las trazas || echo el prompt )"; \
	done
	@cd rag_assistant && uv sync --all-groups >/dev/null && \
		(MEMTRACE_ENVIRONMENT=$${MEMTRACE_ENVIRONMENT:-dev} nohup uv run uvicorn app.main:app --reload --port 8001 >uvicorn.log 2>&1 &)

rag-restart: rag-bg ## Reinicia el asistente RAG (relee el .env) y muestra qué prompt usa
	@sleep 6
	@echo "Asistente RAG reiniciado: http://localhost:8001 (logs: rag_assistant/uvicorn.log)"
	@curl -s -m 5 http://localhost:8001/api/prompt && echo || echo "Aún arrancando: revisa rag_assistant/uvicorn.log"

diagrams:
	cd docs/architecture && env -u GEMINI_API_KEY npx likec4@1.59.2 serve

NGROK_DOMAIN ?= data-unsealed-resigned.ngrok-free.dev

tunel: ## Expone la API (puerto 3001) en un dominio público fijo de ngrok: lo necesita el webhook de la GitHub App (ADR-064)
	@command -v ngrok >/dev/null 2>&1 || { echo "Falta 'ngrok': brew install ngrok"; exit 1; }
	@echo "Webhook URL de la GitHub App: https://$(NGROK_DOMAIN)/api/v1/webhooks/github"
	ngrok http --url=$(NGROK_DOMAIN) 3001

npm-publish:
	npm publish --access public --provenance=false
