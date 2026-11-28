#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
chart=${1:-charts/opensignup}
image=${2:-ghcr.io/richshaw/opensignup}
default_digest=${3:-}
flags=(--set-string existingSecret=opensignup-runtime)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

helm lint "$chart" --strict "${flags[@]}"
manifest=$(helm template signup "$chart" "${flags[@]}")
if [[ -n "$default_digest" ]]; then
  [[ "$default_digest" =~ ^sha256:[a-f0-9]{64}$ ]]
  default_image="$image@$default_digest"
  default_policy=IfNotPresent
else
  default_image="$image:latest"
  default_policy=Always
fi
test "$(grep -Fc "image: \"$default_image\"" <<< "$manifest")" -eq 3
test "$(grep -c "imagePullPolicy: $default_policy" <<< "$manifest")" -eq 3
if [[ -n "$default_digest" ]]; then
  tagged=$(helm template signup "$chart" "${flags[@]}" --set-string image.tag=ignored)
  test "$(grep -Fc "image: \"$default_image\"" <<< "$tagged")" -eq 3
fi
test "$(grep -c '^kind: Deployment$' <<< "$manifest")" -eq 2
! grep -Eq '^kind: (Ingress|HTTPRoute|Secret|StatefulSet)$' <<< "$manifest" || exit 1
grep -Fq "command: ['pnpm', 'worker']" <<< "$manifest"
grep -Fq 'type: Recreate' <<< "$manifest"
grep -Fq 'path: /api/public/health' <<< "$manifest"
grep -Fq "command: ['pnpm', 'exec', 'tsx', 'src/db/migrate.ts']" <<< "$manifest"
grep -Fq 'helm.sh/hook: pre-install,pre-upgrade' <<< "$manifest"
printf 'Default: three roles on %s, one Recreate worker, no ingress\n' "$default_image"

digest="sha256:$(printf '%064d' 1)"
manifest=$(helm template signup "$chart" "${flags[@]}" --set-string "image.digest=$digest" \
  --set-string 'imagePullSecrets[0].name=ghcr-pull' --set-string env.DEFAULT_LOCALE=sv)
test "$(grep -Fc "image: \"$image@$digest\"" <<< "$manifest")" -eq 3
test "$(grep -c 'imagePullPolicy: IfNotPresent' <<< "$manifest")" -eq 3
for entry in 'name: ghcr-pull' 'name: "opensignup-runtime"' 'name: "DEFAULT_LOCALE"' 'value: "sv"'; do
  test "$(grep -Fc -- "$entry" <<< "$manifest")" -eq 3
done
manifest=$(helm template signup "$chart" "${flags[@]}" --set migrations.enabled=false \
  --set-string image.digest= --set-string image.tag=1.2.3)
test "$(grep -Fc "image: \"$image:1.2.3\"" <<< "$manifest")" -eq 2
! grep -q '^kind: Job$' <<< "$manifest" || exit 1
manifest=$(helm template signup "$chart" "${flags[@]}" --set-string image.digest= \
  --set-string image.repository=ghcr.io/example/custom --set-string image.tag=custom)
test "$(grep -Fc 'image: "ghcr.io/example/custom:custom"' <<< "$manifest")" -eq 3
manifest=$(helm template signup "$chart" "${flags[@]}" --set-string image.tag=ignored \
  --set-string "image.digest=$digest")
test "$(grep -Fc "image: \"$image@$digest\"" <<< "$manifest")" -eq 3
printf 'Overrides: digest or version, pull Secret, shared environment, migrations off\n'

reject() {
  if helm template signup "$chart" "$@" >"$scratch/rejected" 2>&1; then
    printf 'Expected helm template to refuse %s\n' "$*"
    exit 1
  fi
}
reject
grep -Fq 'Set existingSecret' "$scratch/rejected"
reject "${flags[@]}" --set-string image.digest=broken
reject "${flags[@]}" --set-string env.PORT=8080
reject "${flags[@]}" --set-string image.repository=ghcr.io/example-owner/opensignup:latest
printf 'Validation: missing runtime Secret and invalid digest, port override or repository rejected\n'

# Render the guide's parent without pulling from a registry.
parent="$scratch/parent"
cp -R examples/helm-parent "$parent"
mkdir "$parent/charts"
if [[ "$chart" == *.tgz ]]; then
  cp "$chart" "$parent/charts/"
else
  helm package "$chart" --destination "$parent/charts"
fi
version=$(helm show chart "$parent"/charts/opensignup-*.tgz | awk '/^version:/ {print $2}')
sed -i "s/^    version:.*/    version: $version/" "$parent/Chart.yaml"
manifest=$(helm template demo "$parent" --set signup.service.port=8080 \
  --set signup.fullnameOverride=example-signups)
test "$(grep -Fc "image: \"$default_image\"" <<< "$manifest")" -eq 3
test "$(grep -c '^kind: Ingress$' <<< "$manifest")" -eq 1
grep -Fq 'name: "example-signups"' <<< "$manifest"
grep -Fq 'name: example-signups' <<< "$manifest"
grep -Fq 'port: 8080' <<< "$manifest"
grep -Fq 'number: 8080' <<< "$manifest"
manifest=$(helm template demo "$parent" --set-string signup.image.digest= \
  --set-string signup.image.repository=ghcr.io/example/custom --set-string signup.image.tag=custom)
test "$(grep -Fc 'image: "ghcr.io/example/custom:custom"' <<< "$manifest")" -eq 3
printf 'Parent: packaged child under alias, custom ingress matches Service name and port\n'
