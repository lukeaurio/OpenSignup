<p align="center">
  <img src="docs/assets/logo.png" width="80" alt="OpenSignup logo" />
</p>

<h1 align="center">OpenSignup</h1>

<p align="center">
  <strong>Ad-free, open-source sign-up sheets. No accounts for participants — ever.</strong>
</p>

<p align="center">
  <a href="https://opensignup.org"><strong>Use it free at opensignup.org →</strong></a>
  <br />
  No credit card. Publish a signup in minutes.
</p>

<p align="center">
  <img src="docs/assets/example-signup.png" width="600" alt="A public OpenSignup sheet titled 'U9 Soccer Snack Duty' with six date slots, capacity counters, and Sign up buttons" />
</p>

Coordinate snack rotations, potlucks, volunteer shifts, and carpools. Made for school parents, coaches, and community organizers who are tired of ad-soaked signup tools.

## Why OpenSignup

- **No accounts for participants.** People click a link, pick a slot, and they're done.
- **Ad-free, structurally.** The code is AGPL-3.0 open source — "we won't bait-and-switch you" is enforced by the license, not a pricing page.
- **Slots, not forms.** Each signup has its own fields (text, date, time, number, or a list of choices). Slots stop taking people when they're full. Participants can get a reminder email the day before, and an email if the organizer moves their slot to a new date or time.
- **Signup themes.** Workspace owners and admins can choose a preset or [design a theme](docs/signup-themes.md) for each shared signup.
- **Response wording.** Owners and admins can [ask for a dish name, a guest's name or another note](docs/response-dialog.md), without changing the signup's slots.
- **Self-hostable.** One Docker Compose file runs everything. The only outside service you need is email.
- **Works with AI assistants.** Organizers can connect Claude, ChatGPT, or any MCP client to create and manage signups. See [`docs/connect-ai-assistant.md`](docs/connect-ai-assistant.md).
- **In English and Swedish.** Each organizer picks their own language, and each signup has one, for its page and its emails. The home, help and legal pages are English. To add a language, see [`docs/translating.md`](docs/translating.md).

## Run it locally

You need Node 22.12 or later, pnpm (`corepack enable` installs it), and a running Docker daemon. Nix users can use the [development shell](#nix-development-shell) below instead.

```bash
git clone https://github.com/richshaw/OpenSignup.git && cd OpenSignup
cp .env.example .env.local
docker compose up -d --wait db   # Wait for Postgres on :5433
pnpm install
pnpm db:migrate
pnpm dev               # http://localhost:3000
```

Keep `pnpm dev` running, then follow [Sign in locally](#sign-in-locally).

Reminders and the emails about moved slots need the worker. Run it in a second terminal:

```bash
pnpm worker
```

### Nix development shell

With Nix flakes enabled, run `nix develop` from the repository root. The pinned
shell provides Node 22 (including npm), Corepack's pnpm shim, Docker CLI and
Compose, OpenSSL, Helm, jq and actionlint. Corepack downloads the exact pnpm
version in `package.json` on first use; keep using pnpm, not `npm install`, so
the lockfile stays consistent.

Nix only sees tracked files in Git checkouts. If you are adding this shell to
a fork, track `flake.nix`, `flake.lock` and `scripts/dev.sh` before using it.

```bash
nix develop
signup setup          # Locked install; create local-only settings if absent
signup db             # Start Postgres on :5433; requires a running Docker daemon
signup migrate        # Apply migrations to the DB in your environment settings
signup dev            # http://localhost:3000
# Optional, for reminders, in another nix develop terminal:
signup worker
```

Nothing starts automatically when entering the shell. `signup setup` preserves
an existing `.env.local`; new files get a random auth secret and obvious local
branding. These defaults are not for deployment. Check `DATABASE_URL` before
running migrations, especially when reusing existing settings.

Use `signup build` for the production build plus bundle budgets, and
`signup check` for lint, formatting, types, unused-code and unit checks.
`signup compose down` stops local Postgres without deleting its volume.

### Database and browser tests

Use a separate, disposable PostgreSQL database, never the app database. Its
name must end in `_test` and differ from every `DATABASE_URL` in your shell and
environment files, even if the host or user differs. Create it separately;
the normal development database is not suitable. Set `TEST_DATABASE_URL` in
your shell, not an env file. Database URLs with query parameters and PostgreSQL
connection override variables such as `PGHOST` are not supported.

```bash
export TEST_DATABASE_URL='postgres://signup:password@localhost:5433/signup_test'
DATABASE_URL="$TEST_DATABASE_URL" pnpm db:migrate
pnpm test:db
NEXT_PUBLIC_APP_URL=http://localhost:3100 pnpm build
pnpm test:e2e --project=chromium
```

Check the URL carefully before migrating: the migration command is not a test
command and does not perform the test safety checks. Tests create and delete
data in the disposable database. Browser tests start their own production
server on `localhost:3100`; stop anything using that port first. They never
reuse the development server, and `E2E_BASE_URL` is not supported. The same
setup applies to `pnpm help:screenshots` and `pnpm translation:screenshots`.
Tests use a disposable auth secret and console email, with single-admin mode off.

For the full container stack, first configure `.env` as described below, then
run `signup docker up --build -d`. `signup docker logs -f` and
`signup docker down` use the same production Compose file. The Nix shell only
provides clients; enable Docker on the host (or start Docker Desktop on macOS).

### Sign in locally

The organizer dashboard is at http://localhost:3000/app. There is no separate
`/admin` console or default admin password.

1. Open the dashboard and enter any email address, such as `dev@example.com`.
2. With the default `EMAIL_TRANSPORT=console`, no email is sent. Copy the sign-in
   link from the terminal running `signup dev` or `pnpm dev`.
3. Open the link in your browser and click **Sign in**. Your first login creates
   an organizer account and a personal workspace you own.

Use the development server for this flow. With `pnpm start`, console email
redacts sign-in tokens, so you cannot use the logged link to sign in.

### Daily development

After the first setup, start Postgres and the development server each session:

```bash
nix develop
signup db
signup dev
```

Without Nix, use `docker compose up -d --wait db` and `pnpm dev` instead.
Run `signup migrate` (or `pnpm db:migrate`) before starting the app whenever
new database migrations arrive. Check that `DATABASE_URL` targets your local
database first. Source edits reload automatically; restart the server after
changing `.env.local`. The worker is optional unless you are testing reminders.

### If local sign-in fails

- **`AdapterError` during `getUserByEmail`** means the account lookup failed
  before email could be sent. Check the underlying database error in the
  server log; this is not a missing admin account.
- **`ECONNREFUSED` at `localhost:5433`** means local Postgres is not reachable.
  Run `signup db` (or `docker compose up -d --wait db`). If that fails, make
  sure the Docker daemon is running.
- **Missing tables or columns** usually mean migrations have not run. Check
  `DATABASE_URL` in `.env.local`, then run `signup migrate` (or
  `pnpm db:migrate`) and retry sign-in.

The default local database URL is
`postgres://signup:signup@localhost:5433/signup`. Starting Next.js or entering
`nix develop` does not start Postgres or apply migrations.

## Self-host

The easiest way to run your own OpenSignup is Docker Compose. It runs the web app, the reminder worker and a Postgres database, and it prepares the database for you. The Compose file builds an image from your source code and branding settings. The first build takes a few minutes. To build once in GitHub Actions instead, see [Prebuilt images from your repository](#prebuilt-images-from-your-repository).

1. Copy the example settings:

   ```bash
   cp .env.example .env
   ```

2. Open `.env` and fill in:
   - `POSTGRES_PASSWORD`: a password for the database, for example the output of `openssl rand -hex 24`. Do not use the `$` character.
   - `AUTH_SECRET`: a random string of 32 characters or more, for example the output of `openssl rand -hex 32`.
   - `AUTH_URL` and `NEXT_PUBLIC_APP_URL`: the address people use to open your site, for example `https://signups.example.org`.
   - The branding values in [Branding your instance](#branding-your-instance).
   - The email settings. Organizers sign in with a link that we email to them, so you need working email to sign in. For most email providers, set `EMAIL_TRANSPORT=smtp`, fill in the `SMTP_` values, and set `EMAIL_FROM` to an address your provider lets you send from. To use Resend instead, set `EMAIL_TRANSPORT=resend` and `RESEND_API_KEY`.

   With Compose, you do not need to change `DATABASE_URL`. Compose connects the app to its own database. To use a Postgres database you already run instead, set `EXTERNAL_DATABASE_URL`. Compose still starts its own database, which the app then does not use, so you still need `POSTGRES_PASSWORD`.

3. Start OpenSignup:

   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```

   To show the commit you're running in the site footer, put `GIT_COMMIT_SHA` in front:

   ```bash
   GIT_COMMIT_SHA=$(git rev-parse HEAD) docker compose -f docker-compose.prod.yml up -d --build
   ```

The site listens on `127.0.0.1:3000` by default. To use a different port, set `PORT` in `.env`. If people open the site on that port, put the port in `AUTH_URL` and `NEXT_PUBLIC_APP_URL` too. Compose does not set up HTTPS, so for a public site put a reverse proxy (for example Caddy or nginx) on the same host in front of it. If the proxy must connect over a network, set `WEB_BIND_ADDRESS` to the host IP it reaches, such as `0.0.0.0` for all IPv4 interfaces. This exposes plain HTTP on that address; restrict access with firewall rules and terminate HTTPS at the proxy.

When you change `.env`, run the same command again. Values that start with `NEXT_PUBLIC_` are built into the app, and `--build` picks up the new ones.

To run your own outbound SMTP server, use the [Docker Mailserver setup guide](docs/docker-mailserver.md).

Organizers can connect AI assistants with no extra setup, as long as `AUTH_URL` is your site's HTTPS address. See [For self-hosters](docs/connect-ai-assistant.md#for-self-hosters).

### Optional features

These are off until you set them:

- **Sign in with Google**, as well as by email link: set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. `.env.example` says how to get them.
- **AI drafting**: an organizer describes their signup in their own words and gets a draft to edit. Set `LLM_BASE_URL` and `LLM_MODEL`, and `LLM_API_KEY` if your provider needs one. Any OpenAI-compatible service works, including Ollama.

### Run with one administrator

To let only one organizer use the instance, add this to your deployment's environment (`.env` for Compose):

```dotenv
SINGLE_ADMIN_MODE=true
SINGLE_ADMIN_EMAIL=owner@example.com
```

Use an email address you control. On an existing instance, choose the address that already owns your signups. Other organizers cannot sign in or use existing sessions or connected apps while the mode is on. Their data stays in place; ownership does not transfer. Participants can still respond to invitations without an account.

For a custom image, `--build-arg SINGLE_ADMIN_MODE=true` enables the mode by default. Supply the email at runtime, not in the image. With a prebuilt image or a source install, set both variables at runtime. To return to multi-organizer mode, set `SINGLE_ADMIN_MODE=false` and clear `SINGLE_ADMIN_EMAIL`.

This flag controls organizer access, not network access. Production Compose does not publish a Postgres port; only the app's HTTP port is published. For your own Postgres, use a private address reachable by the app and keep its port off the public internet.

### If something goes wrong

- To see what happened, read the logs: `docker compose -f docker-compose.prod.yml logs migrate web worker`.
- If the logs say `password authentication failed`, the database still has the password it first started with. Put that password back in `POSTGRES_PASSWORD`. On a new install with no data to keep, you can instead start again with an empty database: `docker compose -f docker-compose.prod.yml down -v`. This deletes all data.
- Migration `0001` stops if the old `slots` or `slot_groups` tables contain records: it cannot preserve their old fields. Keep a backup and arrange a manual data migration before upgrading; do not delete those records to bypass the check. Run migrations in a transaction, as `pnpm db:migrate` does.
- The organizer email migration stops if two accounts have the same lowercase email. Back up the database and resolve the accounts manually before retrying; it never merges them automatically. A later migration repeats the lowercase update for installations that skipped `0002`.

### Other ways to run it

You can run the image from the `Dockerfile` on any container host, or run the app directly with **Node 22.12 or later** and your own Postgres. Either way, set `DATABASE_URL` to your database, for example `postgres://signup:password@localhost:5432/signup`. A role that owns an empty database is enough. From the source code, run `pnpm install` first.

Then you run three parts:

- `pnpm exec tsx src/db/migrate.ts` in the image, or `pnpm db:migrate` from source, before the first start and after each update. It prepares the database.
- The web app: `node server.js` in the image, or `pnpm build` and then `pnpm start` from the source code. `pnpm start` doesn't read `PORT` from `.env`, so for a port other than 3000 run `PORT=8080 pnpm start`.
- `pnpm worker` (from the source code, `NODE_ENV=production pnpm worker`), which sends reminders and the emails about moved slots, and deletes expired data such as old sign-in codes. It runs next to the web app, as a second process. Run exactly one: two workers can send the same email twice. To give it background jobs of your own, see [`src/jobs/extensions/`](src/jobs/extensions/README.md).

All settings are environment variables, listed in `.env.example`. For Fly.io, start from `fly.example.toml`.

For Kubernetes, use the [Helm chart and subchart guide](docs/helm.md). Published charts pin the tested Docker image; ingress is yours to configure.

### Prebuilt images from your repository

The `CI` workflow can publish a **repository-specific** image to `ghcr.io/<owner>/<repository>` (all lowercase). This is not a generic image: Next.js bakes your public branding, contact details, jurisdiction and site URL into it. Use an image built for your instance, not another operator's image. Runtime environment variables cannot change those baked values.

1. Enable GitHub Actions in your fork. Under **Settings → Secrets and variables → Actions → Variables**, set these repository variables:
   - `NEXT_PUBLIC_INSTANCE_NAME`
   - `NEXT_PUBLIC_SUPPORT_EMAIL`
   - `NEXT_PUBLIC_GOVERNING_LAW`
   - `NEXT_PUBLIC_APP_URL`, matching your site's public `AUTH_URL`
   - Optionally, `NEXT_PUBLIC_OPERATOR_NAME` and `NEXT_PUBLIC_SOURCE_URL`. Source defaults to `https://github.com/<owner>/<repository>/tree/<commit>`, so users can read the exact source of your build.
2. Push to your repository's default branch, push a stable release tag such as `v1.2.3`, or run **Actions → CI → Run workflow** on either of those refs. Default-branch pushes without any branding variables only smoke-test. Partial or invalid branding fails the build. Manual runs on other branches and prerelease tags cannot publish.
3. Wait for the application checks, browser tests and container smoke test to pass. The smoke test runs migrations, checks the web app against Postgres and starts the worker. A separate job publishes that same tested image, without rebuilding it.
4. Find the image digest in the publication job's summary. GHCR packages may initially be private: either make the package public in its package settings, or authenticate your container host with a token that can read it.

Default-branch builds get `latest`, `edge` and `sha-<full-commit>` tags. Stable `v1.2.3` tags get `1.2.3` and `sha-<full-commit>` without moving `latest`. Tags can move on a rerun; pin `ghcr.io/<owner>/<repository>@sha256:<digest>` for repeatable deployments. Images currently target **linux/amd64**.

Pull requests build and smoke-test with synthetic branding only. They never log into GHCR or publish, and their jobs have read-only repository permissions. Forks publish only into their own package namespace using their own repository variables. No registry credentials are needed to build from source.

To run a prebuilt image with an existing Postgres database, first fill `.env` with your runtime settings, including a `DATABASE_URL` reachable **from the container** (not the host's `localhost`). Keep `NEXT_PUBLIC_APP_URL` consistent with the value used for the build. Then use the same digest for all three roles:

```bash
IMAGE='ghcr.io/example-owner/opensignup@sha256:<digest>'
docker pull "$IMAGE"
docker run --rm --env-file .env "$IMAGE" pnpm exec tsx src/db/migrate.ts
docker run -d --name opensignup-web --env-file .env \
  -e HOSTNAME=0.0.0.0 -e PORT=3000 -p 3000:3000 --restart unless-stopped "$IMAGE"
docker run -d --name opensignup-worker --env-file .env \
  --restart unless-stopped "$IMAGE" pnpm worker
```

Replace the example image and digest before running these commands. Use exactly one worker. Put HTTPS in front of the web app. Back up Postgres before an upgrade, stop the old web app and worker, run the new image's migrations, then recreate both containers with the new digest. A container rollback does not undo database migrations.

The existing `docker-compose.prod.yml` remains a source-build setup. These prebuilt-image commands do not change it. To change baked branding, update the repository variables and run CI again, or keep using the Compose source-build instructions above.

### Branding your instance

The footer and the privacy, terms and cookies pages show your details, not the OpenSignup project's. They come from these values:

- `NEXT_PUBLIC_INSTANCE_NAME`: the name of your site (required)
- `NEXT_PUBLIC_SUPPORT_EMAIL`: the email address people can contact (required)
- `NEXT_PUBLIC_SOURCE_URL`: where people can get the source code, as the AGPL-3.0 license (§13) requires (required, must be https). If you changed the code, point it at your fork. If not, leave it as it is.
- `NEXT_PUBLIC_GOVERNING_LAW`: the jurisdiction for your terms of service (required)
- `NEXT_PUBLIC_OPERATOR_NAME`: your name or organisation, shown as the data controller (optional; without it the pages say "the operator of this instance")

If a required value is missing, the build stops with an error. That is on purpose: a failed build is better than a site that shows someone else's contact email or jurisdiction. Local development (`pnpm dev`) is the exception: it shows placeholders such as "OpenSignup (dev)" instead, so you can [run it locally](#run-it-locally) before you fill these in.

These values are built into the app, so they must be set when you build it. Setting them only when the app starts (for example with `docker run -e`) is too late:

- **Docker Compose**: put them in `.env`. Compose passes them to the build.
- **GitHub Actions images**: set repository variables before building, as described above. Changing `.env` on the container host does not rebuild an image.
- **`docker build`**: pass each one as `--build-arg NEXT_PUBLIC_INSTANCE_NAME=…`, and `NEXT_PUBLIC_APP_URL` the same way.
- **Fly.io**: copy the template (`cp fly.example.toml fly.toml`) and set your values under `[build.args]`. Git ignores `fly.toml`, so your settings stay out of the repository. `fly secrets` only apply when the app starts, so they do not work here.
- **Local development** (`pnpm dev`): put them in `.env.local`. Next.js reads it each time it starts.

`DEFAULT_LOCALE` sets your instance's language, for an instance that serves one language community. It accepts `en` and `sv`. It also accepts `de`, but that does nothing yet: German isn't finished, so the site stays in English. Any other value stops the app: the reminder worker exits at startup, and every page that needs the database fails with an "Invalid environment" error. Set to `sv`, it puts everything that has no language of its own in Swedish at once: every signup that stores none, which includes every signup made before signups had a language, and every organizer whose account stores none, with the sign-in pages and the sign-in email. So an instance that set `sv` before Swedish shipped turns Swedish with the upgrade that ships it. While it's set, a new account stores no language and follows it until its organizer chooses another in account Settings. Left unset, a new account stores its browser's top language if it has shipped and isn't English (so Swedish, today), and everything with none stored is in English. Each new signup stores the language it starts in, so a later change to `DEFAULT_LOCALE` moves only the signups made before that release. Give the web app and the reminder worker the same value, or a signup's pages and its reminders can be in different languages; Docker Compose gives both the same `.env`. The table in [docs/translating.md](docs/translating.md#an-organizers-language) shows each case.

Unlike the values above, `DEFAULT_LOCALE` is read when the app starts, so changing it needs a restart, not a rebuild:

- **Docker Compose**: put it in `.env`.
- **Fly.io**: put it under `[env]` in `fly.toml`, or set it with `fly secrets set DEFAULT_LOCALE=…`.
- **Other container hosts**: pass it when the container starts, for example with `docker run -e DEFAULT_LOCALE=…`.
- **Local development** (`pnpm dev`): put it in `.env.local`.

`EMBEDS_ENABLED` decides whether other websites may show a signup inside their own pages. Each signup has an address for that, `/s/<slug>/embed`, which is the only page on your instance another site may put in an `<iframe>`. It shows the slots and the places left, and its Sign up buttons open the signup's own page in a new tab, so nobody signs up inside the frame. It's on unless you set `EMBEDS_ENABLED=false`, which makes those addresses show "not found". Like `DEFAULT_LOCALE`, it's read when the app starts.

To link pages of your own from the footer of every page, list them in `src/lib/footer-links.ts`. This one is a code change, not an environment variable. The file holds only that list, so your copy merges cleanly when you update.

If your site does more than the OpenSignup software does, such as sending an email of its own, say so on the privacy page by filling in `src/lib/privacy-additions.ts`: the date your sections last changed, written YYYY-MM-DD, and one or more sections, each with a heading, paragraphs of plain text saying what you collect or send, an item for "Why we use your data" (what it's for, and what allows it), and one for "How long we keep it". The page shows the sections under "Added on this site", lists each section's reason and retention with its own, points to the sections wherever it would otherwise read as the whole story, and shows the later of its own date and yours as "Last updated". A date that isn't a real day stops the build. Like the footer list, the file holds only that value, so your copy merges cleanly. It covers the privacy page only: the cookies page has no place for cookies of your own. Anything you add is something you, as the site's operator, decide to do and are responsible for. Like any change to the code, it also means pointing `NEXT_PUBLIC_SOURCE_URL` at where your copy's code can be read, if your site is open to other people.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). To report a security issue, see [`SECURITY.md`](SECURITY.md).

## License

[AGPL-3.0](LICENSE). Contributors keep the copyright on their contributions and license them under the same terms. If you run a modified version of OpenSignup as a network service, the AGPL requires you to offer its source code to your users. See the [AGPL FAQ](https://www.gnu.org/licenses/agpl-3.0.html) for details.
