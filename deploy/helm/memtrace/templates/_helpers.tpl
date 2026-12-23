{{- /* repository:tag de una imagen. Se llama con (dict "image" .Values.images.x "root" $). Con `tag` vacío usa la appVersion del chart. */ -}}
{{- define "memtrace.image" -}}
{{ .image.repository }}:{{ .image.tag | default .root.Chart.AppVersion }}
{{- end }}

{{- /* Valor de un secreto: el que das; si no, el que ya existe en el clúster; si no, uno al azar. */ -}}
{{- define "memtrace.secretValue" -}}
{{- $given := .given -}}
{{- if $given -}}
{{- if hasSuffix "dev-only" ($given | toString | trim) -}}
{{- fail (printf "%s/%s: las contraseñas de desarrollo (*-dev-only) son públicas; pon una propia o déjala vacía para generarla" .secret .key) -}}
{{- end -}}
{{- $given -}}
{{- else -}}
{{- $existing := lookup "v1" "Secret" .ctx.Release.Namespace .secret -}}
{{- if and $existing $existing.data (hasKey $existing.data .key) -}}
{{- index $existing.data .key | b64dec -}}
{{- else -}}
{{- randAlphaNum 32 -}}
{{- end -}}
{{- end -}}
{{- end }}

{{- /* Réplicas de una pieza sin estado. Se llama con (dict "name" "api" "default" 1 "ha" 2 "root" $).
        Manda el valor puesto a mano (`replicas.<name>`); si no, el del perfil (`profile: ha`); si no, el de desarrollo. */ -}}
{{- define "memtrace.replicas" -}}
{{- if not (has .root.Values.profile (list "" "ha")) -}}
{{- fail (printf "profile debe ser \"\" o \"ha\", no %q" .root.Values.profile) -}}
{{- end -}}
{{- $given := index .root.Values.replicas .name -}}
{{- if not (kindIs "invalid" $given) -}}
{{- $given -}}
{{- else if eq .root.Values.profile "ha" -}}
{{- .ha -}}
{{- else -}}
{{- .default -}}
{{- end -}}
{{- end }}

{{- /* Con `profile: ha`, reparte los pods de una pieza entre nodos (preferente: no impide arrancar en un solo nodo). Se llama con (dict "app" "api"). */ -}}
{{- define "memtrace.spread" -}}
affinity:
  podAntiAffinity:
    preferredDuringSchedulingIgnoredDuringExecution:
    - weight: 100
      podAffinityTerm:
        topologyKey: kubernetes.io/hostname
        labelSelector:
          matchLabels:
            app: {{ .app }}
{{- end }}
