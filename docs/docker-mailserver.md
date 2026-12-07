# Send email with Docker Mailserver

OpenSignup can send sign-in links, confirmations and reminders through [Docker Mailserver](https://docker-mailserver.github.io/docker-mailserver/). The [Compose overlay](../docker-compose.mail.yml) uses the official image, so there's no Dockerfile to build. It adds an authenticated SMTP server for the web app and worker without publishing mail or Postgres ports.

## 1. Prepare the host

- Pick a mail hostname such as `mail.notify.example.org` and a sender such as `signup@notify.example.org`. Use a dedicated sender subdomain so Docker Mailserver does not treat mail to your existing domain as local. Use an inbox you can already receive mail at for your organizer account, not the SMTP sender account.
- For delivery directly to recipients' mail servers, use a stable public IP with **outbound TCP 25** allowed. Set the mail hostname's DNS `A` record to that IP and ask your hosting provider to set reverse DNS (PTR) back to the hostname. If outbound 25 is blocked or delivery is unreliable, use an [authenticated upstream relay](https://docker-mailserver.github.io/docker-mailserver/latest/config/advanced/mail-forwarding/relay-hosts/) or point OpenSignup at your existing SMTP provider instead. Opening inbound ports will not fix blocked outbound mail.
- Obtain a publicly trusted TLS certificate for the mail hostname. Use your existing ACME client; DNS-01 works without publishing a mail port. Copy its full chain and key to a dedicated directory on the Docker host. For example, for a Certbot certificate:

  ```bash
  sudo install -d -m 0700 /srv/opensignup-mail/config /srv/opensignup-mail/tls
  sudo install -m 0600 \
    /etc/letsencrypt/live/mail.notify.example.org/fullchain.pem \
    /etc/letsencrypt/live/mail.notify.example.org/privkey.pem \
    /srv/opensignup-mail/tls/
  ```

  Set your renewal hook to repeat the copy and verify Docker Mailserver serves the renewed certificate. If it doesn't reload automatically, run `mail_compose restart mailserver` from the OpenSignup directory using the function below. Keep the mail directory outside the repository and Docker build context; it holds private keys and password hashes.

## 2. Configure OpenSignup and create its SMTP account

From the OpenSignup directory, keep the other settings from [Self-host](../README.md#self-host). Add or replace these values in its `.env`. Use a new password, such as the output of `openssl rand -hex 24`, and keep `.env` private.

```dotenv
DMS_HOSTNAME=mail.notify.example.org
DMS_DATA_DIR=/srv/opensignup-mail
EMAIL_TRANSPORT=smtp
EMAIL_FROM="OpenSignup <signup@notify.example.org>"
SMTP_HOST=mail.notify.example.org
SMTP_PORT=587
SMTP_SECURE=false
SMTP_REQUIRE_TLS=true
SMTP_USER=signup@notify.example.org
SMTP_PASSWORD=REPLACE_WITH_YOUR_PASSWORD
```

`SMTP_HOST` must match the certificate. Docker resolves that name to the mail container on the private network. Port 587 uses STARTTLS, so `SMTP_SECURE=false` does **not** mean plaintext: `SMTP_REQUIRE_TLS=true` refuses delivery without TLS.

Run the following in the same shell. Enter the matching `SMTP_PASSWORD` when prompted. The container's built-in `setup` command is what the upstream [`setup.sh`](https://github.com/docker-mailserver/docker-mailserver/blob/v17.0.0/setup.sh) wrapper calls.

```bash
mail_compose() { docker compose -f docker-compose.prod.yml -f docker-compose.mail.yml "$@"; }
mail_compose config --quiet
mail_compose run --rm --no-deps mailserver setup email add signup@notify.example.org
mail_compose run --rm --no-deps mailserver setup config dkim domain notify.example.org
sudo cat /srv/opensignup-mail/config/opendkim/keys/notify.example.org/mail.txt
```

## 3. Publish DNS and verify delivery

For direct delivery, set up these records for your sender domain:

| Name                                 | Record      | Value                                                            |
| ------------------------------------ | ----------- | ---------------------------------------------------------------- |
| `notify.example.org`                 | A           | Your public sending IP, if the subdomain has no MX               |
| `notify.example.org`                 | TXT (SPF)   | `v=spf1 ip4:YOUR_PUBLIC_IP -all` if this host is its only sender |
| `mail._domainkey.notify.example.org` | TXT (DKIM)  | The public value printed from `mail.txt`, not the private key    |
| `_dmarc.notify.example.org`          | TXT (DMARC) | `v=DMARC1; p=none` to start; tighten after verifying alignment   |

For an upstream relay, follow its sender verification and DNS instructions instead. Don't change your main domain's MX records for this setup. It sends mail only; it does not accept public replies or delivery failure notices. Use a separate inbound service if you need those.

```bash
mail_compose up -d --wait mailserver
mail_compose up -d --build
```

On an already-running deployment with no app update, replace the second command with `mail_compose up -d --no-deps --force-recreate web worker` to load the new mail settings without rerunning migrations.

Request an OpenSignup sign-in email at an inbox you control. Check spam and inspect the received message for SPF, DKIM and DMARC results. If it doesn't arrive, check both the app and mail queue:

```bash
mail_compose logs --tail=100 web worker mailserver
mail_compose exec mailserver postqueue -p
```

Use both Compose files for later upgrades and restarts, and back up the mail config and volumes. Keep the official image tag on a supported release.
