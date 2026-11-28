{{- define "opensignup.serviceName" -}}
{{- $name := .Release.Name -}}
{{- if ne .Release.Name .Chart.Name -}}
{{- $name = printf "%s-%s" .Release.Name .Chart.Name -}}
{{- end -}}
{{- if not (regexMatch "^[a-z]" $name) -}}
{{- $name = printf "os-%s" $name -}}
{{- end -}}
{{- if or (contains "." $name) (gt (len $name) 55) -}}
{{- $name = printf "%s-%s" (replace "." "-" $name | trunc 46 | trimSuffix "-") (sha256sum $name | trunc 8) -}}
{{- end -}}
{{- default $name .Values.fullnameOverride -}}
{{- end -}}

{{- define "opensignup.selector" -}}
app.kubernetes.io/name: {{ .root.Chart.Name | quote }}
app.kubernetes.io/instance: {{ .root.Release.Name | quote }}
app.kubernetes.io/component: {{ .role | quote }}
{{- end -}}

{{- define "opensignup.pod" -}}
automountServiceAccountToken: false
securityContext:
  runAsNonRoot: true
  runAsUser: 1001
  runAsGroup: 1001
  seccompProfile:
    type: RuntimeDefault
{{- with .Values.imagePullSecrets }}
imagePullSecrets: {{ toYaml . | nindent 2 }}
{{- end }}
{{- with .Values.nodeSelector }}
nodeSelector: {{ toYaml . | nindent 2 }}
{{- end }}
{{- end -}}

{{- define "opensignup.container" -}}
{{- $image := .Values.image -}}
{{- $reference := printf "%s:%s" $image.repository $image.tag -}}
{{- $policy := "IfNotPresent" -}}
{{- if $image.digest -}}
{{- $reference = printf "%s@%s" $image.repository $image.digest -}}
{{- else if eq $image.tag "latest" -}}
{{- $policy = "Always" -}}
{{- end -}}
image: {{ $reference | quote }}
imagePullPolicy: {{ default $policy $image.pullPolicy }}
securityContext:
  allowPrivilegeEscalation: false
  capabilities:
    drop: [ALL]
envFrom:
  - secretRef:
      name: {{ required "Set existingSecret to the name of your runtime Secret" .Values.existingSecret | quote }}
env:
  - name: HOSTNAME
    value: '0.0.0.0'
  - name: PORT
    value: '3000'
  {{- range $name, $value := .Values.env }}
  - name: {{ $name | quote }}
    value: {{ $value | quote }}
  {{- end }}
{{- end -}}
