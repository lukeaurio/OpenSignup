# Deploy OpenSignup with Helm

The chart runs the same three processes as the production Docker setup: a migration job, the web app, and one reminder worker. All three use the same image and runtime settings. Bring a Postgres database and an HTTPS ingress, Gateway API route, or reverse proxy. The chart creates only an internal `ClusterIP` Service for the web app.

## Build your image and chart

1. Set your fork's [public build variables](../README.md#prebuilt-images-from-your-repository). Do not use an image built for somebody else's site. The Docker build bakes in the public URL, instance name, support email, source URL, governing law, operator name, and commit. Helm cannot change those values.
2. Push to `main` (or your fork's default branch). The `CI` workflow tests and publishes the Docker image to `ghcr.io/<owner>/<repository>:latest`. It then publishes a chart to `oci://ghcr.io/<owner>/<repository>/charts/opensignup`, with its default image pinned to the exact digest pushed by that workflow. Pinning the chart version therefore pins its default image, even when `latest` changes. The chart version, such as `0.1.0-main.123.1`, and install command appear in the `publish-chart` job summary. PRs get a chart-check artifact, not a registry push; it is not digest-bound.
3. If the chart package is private, use `helm registry login ghcr.io` with a token that can read it before installing or building dependencies. If the **image** package is private, create a registry pull Secret in the app namespace and set `imagePullSecrets: [{ name: ghcr-pull }]`. Helm's registry login does not give Kubernetes access.

The image targets `linux/amd64`. Change `nodeSelector` only if your image supports the target nodes.

## Configure and install

Create the namespace and a runtime Kubernetes Secret in it **before** running Helm. Put secret settings such as `DATABASE_URL` and `AUTH_SECRET` into the Secret under their exact environment variable names. For example, you can load a protected file of unquoted `KEY=value` lines with:

```bash
kubectl -n signups create secret generic opensignup-runtime --from-env-file=/secure/opensignup.env
```

Use a Postgres URL reachable from the pods and an auth secret of at least 32 characters. Make sure the database role can create tables, indexes, and the worker's schema. If moving from Compose, keep the same database and auth secret. Use the database's address in `DATABASE_URL` rather than Compose's `EXTERNAL_DATABASE_URL` or its `db` hostname. Supply the password in the URL, URL-encoded, or in `PGPASSWORD`. Take a backup before deploying against an existing database.

Keep Postgres on a private network reachable from the pods. The chart does not expose a database port. To [run with one administrator](../README.md#run-with-one-administrator), set `SINGLE_ADMIN_MODE: 'true'` and `SINGLE_ADMIN_EMAIL: owner@example.com` in the runtime Secret or under `env`.

Put non-secret runtime settings into your values file. These override keys of the same name in the Secret:

```yaml
existingSecret: opensignup-runtime
env:
  AUTH_URL: https://signups.example.com
  NEXT_PUBLIC_APP_URL: https://signups.example.com
  EMAIL_TRANSPORT: smtp
  EMAIL_FROM: Signups <signup@example.com>
  SMTP_HOST: smtp.example.com
  SMTP_PORT: '587'
```

Use the same HTTPS origin for `AUTH_URL`, the runtime `NEXT_PUBLIC_APP_URL` and the image's baked-in `NEXT_PUBLIC_APP_URL`. Put real mail credentials (`SMTP_USER`/`SMTP_PASSWORD` or `RESEND_API_KEY`) in the Secret. All runtime options from [`.env.example`](../.env.example) work the same way, including magic-link expiry, SMTP TLS, Google OAuth, Magic Compose, OAuth static clients and default locale. Quote numbers, booleans and JSON strings in `env`. Only the container bind address and port are fixed (`0.0.0.0:3000`); `service.port` is the counterpart of Compose's host port.

```bash
helm upgrade --install opensignup oci://ghcr.io/example-owner/opensignup/charts/opensignup \
  --version 0.1.0-main.123.1 --namespace signups --values values.yaml --wait
```

Use your actual registry path and chart version. To test from source, use `./charts/opensignup` in place of the OCI URL, omit `--version`, and set `image.repository` to your own image repository.

On install and upgrade, Helm waits for the migration Job before rolling out the web app or worker. The Postgres database, runtime Secret and image pull Secret must already exist: a Kubernetes resource in the same release generally isn't ready when the pre-install hook runs. If your deploy tool cannot run Helm hooks, or you provision the database in the same release, provision those dependencies and run the same image's `pnpm exec tsx src/db/migrate.ts` yourself before rolling out the app with `migrations.enabled: false`.

Published charts default to the tested image digest. To use another digest, set `image.repository` and `image.digest`. To use a tag instead, set `image.repository` and `image.tag`, and explicitly clear the packaged digest with `image.digest: ""`; the digest takes precedence over the tag. Under a parent chart, nest these values under the dependency alias, such as `signup.image`. For example:

```yaml
image:
  repository: ghcr.io/example-owner/opensignup
  tag: '1.2.3'
  digest: ''
```

Source checkouts default to `latest` without a digest. Mutable tags can change between migration and startup, or on a pod restart outside Helm; use a digest for repeatable deployments. Back up Postgres before an upgrade; a Helm rollback does not undo database migrations. Keep only one release's worker pointed at a given database, including when migrating from Compose.

## Change the runtime Secret

Secret values are read when a container starts. Changing the Secret alone does not restart the web app or worker. For the example release and namespace above, record the current web and worker pod names, replace the Secret with a protected file containing **all** its keys, then restart both Deployments:

```bash
kubectl -n signups get pods -l app.kubernetes.io/instance=opensignup
kubectl -n signups create secret generic opensignup-runtime --from-env-file=/secure/opensignup.env --dry-run=client -o yaml | kubectl -n signups replace -f -
kubectl -n signups rollout restart deployment/opensignup-web deployment/opensignup-worker
kubectl -n signups rollout status deployment/opensignup-web
kubectl -n signups rollout status deployment/opensignup-worker
kubectl -n signups get pods -l app.kubernetes.io/instance=opensignup
```

Confirm every old web and worker pod is gone, including terminating pods, before retiring an old credential or key. `rollout status` alone does not guarantee terminating pods have exited. Use the actual Deployment names if you set `fullnameOverride` or use another release name. A Helm upgrade also rolls both Deployments, but wait for all old web and worker pods to disappear before retiring the old value.

During a rolling restart, old and new web pods can serve requests at the same time. To enforce a single-admin change at cutover, or rotate a key that cannot overlap, schedule downtime and stop traffic at the ingress. Stop any autoscaler or other controller that would change replicas during this procedure. Do not run a Helm upgrade during this sequence; it can restore replicas before the Secret is updated.

```bash
kubectl -n signups scale deployment/opensignup-web deployment/opensignup-worker --replicas=0
kubectl -n signups get pods -l app.kubernetes.io/instance=opensignup
```

Wait until all web and worker pods are gone, including terminating pods. Then replace the Secret as above and restore the configured web replica count (the example below uses one) and one worker replica:

```bash
kubectl -n signups create secret generic opensignup-runtime --from-env-file=/secure/opensignup.env --dry-run=client -o yaml | kubectl -n signups replace -f -
kubectl -n signups scale deployment/opensignup-web --replicas=1
kubectl -n signups scale deployment/opensignup-worker --replicas=1
kubectl -n signups rollout status deployment/opensignup-web
kubectl -n signups rollout status deployment/opensignup-worker
```

After both rollouts succeed, restore ingress traffic and any autoscaler or other controller stopped for this procedure.

## Use as a subchart with your own ingress

Copy [`examples/helm-parent`](../examples/helm-parent/) as a starting point. In the parent `Chart.yaml`, point the dependency to your own chart package and pin its published version. The OCI repository path ends in `/charts`; Helm appends `opensignup` from `name`. The example aliases the dependency to `signup`, so the parent values nest settings such as `existingSecret`, `image` and `env` under `signup:`.

```bash
helm dependency update ./examples/helm-parent
helm template my-site ./examples/helm-parent --namespace signups
helm upgrade --install my-site ./examples/helm-parent --namespace signups --wait
```

The example parent owns `templates/ingress.yaml`. It sets the TLS Secret, controller class and public hostname. Use any controller, or replace that template with an `HTTPRoute` or your own ingress and annotations. Send the **whole host** at `/` to the web Service without a path rewrite. Keep the original Host and HTTPS forwarding headers so authentication and public links use the right origin.

Set `signup.fullnameOverride` to a known Service name (the example uses `signup-site`), or use `{{ include "opensignup.serviceName" .Subcharts.signup }}` in your parent template to obtain the generated name. The backend port is `signup.service.port` (80 by default), not the container port. The migration job and worker are not exposed.
