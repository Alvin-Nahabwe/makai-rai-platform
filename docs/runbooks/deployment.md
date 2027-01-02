# Deployment Runbook

> RAI Toolkit Platform — `makrai.org`

Commands in this file that were added or changed after 13 November 2026 carry a recorded run
under `docs/runbooks/runs/` or the words "Not run" beneath them. Older commands have no record
either way. `docs/runbooks/command-runs.json` holds the state.

---

## Overview

This runbook walks through deploying the RAI Toolkit Platform from a bare
Hetzner CX32 VPS to a fully running production environment.

| Item             | Value                                           |
| ---------------- | ----------------------------------------------- |
| Server           | Hetzner CX32 (4 vCPU, 8 GB RAM, 80 GB disk)    |
| OS               | Ubuntu 22.04 LTS                                |
| Domain           | `makrai.org`                                    |
| SSL              | Cloudflare Origin CA (section 5)                |
| Stack            | Next.js + PostgreSQL 16 + Nginx (Docker)        |
| Compose file     | `docker/docker-compose.prod.yml`                |
| Images           | Built by GitHub Actions on a tag, run by digest (section 8) |

---

## 1. Initial Server Setup

### 1.1 SSH into the server

```bash
ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server>
```

### 1.2 Create a non-root user

```bash
adduser alvin
```

This account has no authorized key, so it has no SSH login. It has no sudo rule and is not in
the sudo group: every SSH login is root's, with the operator key and a TOTP code (section 12).
Besides the cron jobs, it holds the read-only GitHub deploy key and owns the server checkout
(section 3), and section 2 puts it in the docker group, which is root-equivalent. That residual
is recorded for the M0-10 evaluation.

### 1.3 Configure the firewall

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
ufw status
```

### 1.4 Update the system

```bash
apt update && apt upgrade -y
apt install -y curl git ufw
```

### 1.5 Set the timezone

The server runs on UTC. Every schedule in these runbooks is written in UTC: the crontabs in
`ops/host/`, the healthchecks checks (time zone UTC) and the times in backup-restore.md 1.3, which
recorded production's clock as `Etc/UTC` on 2026-08-29. cron reads the server's clock, so on another
zone every daily job fires at the wrong hour and its check reports it missing. Until 18 December 2026
this step set `Africa/Kampala`. Staging was built from it and came up on EAT, and its clock was
moved to UTC on 2026-12-16. cron is restarted so that it picks up the new zone:

```bash
timedatectl set-timezone Etc/UTC && systemctl restart cron
timedatectl show -p Timezone --value
```

Not run. It prints `Etc/UTC`. On staging on 2026-12-16 the owner ran the same two commands, with
`timedatectl show -p Timezone --value` before them as well, and it printed `Africa/Kampala` and then
`Etc/UTC`.

---

## 2. Install Docker & Docker Compose

```bash
# Install Docker (official method)
curl -fsSL https://get.docker.com | sh

# Add your user to the docker group (avoids needing sudo)
usermod -aG docker alvin

# Apply group change (or log out and back in)
newgrp docker

# Verify installation
docker --version
docker compose version
```

---

## 3. Clone the Repository

The repository is **private** (ruling R1), so an unauthenticated HTTPS clone fails with
`could not read Username for 'https://github.com'`. The server needs its own read-only
credential. Do this once, as the deploy user:

```bash
sudo -u alvin ssh-keygen -t ed25519 -f /home/alvin/.ssh/github_deploy -N '' -C 'makrai-vps-deploy-readonly'
sudo -u alvin tee /home/alvin/.ssh/config <<'CFG'
Host github.com
  HostName github.com
  User git
  IdentityFile /home/alvin/.ssh/github_deploy
  IdentitiesOnly yes
CFG
sudo -u alvin chmod 600 /home/alvin/.ssh/config
cat /home/alvin/.ssh/github_deploy.pub
```

Add that public key to the repository under **Settings → Deploy keys**, **without** write access.
A deploy key is scoped to the one repository, unlike a personal access token, and read-only means a
compromised server cannot push to it.

Then clone over SSH, into the server path rather than a developer's laptop path:

```bash
sudo -u alvin git clone git@github.com:Alvin-Nahabwe/makai-rai-platform.git /srv/makrai/app
cd /srv/makrai/app
```

> **Corrected 2026-08-27.** This step previously read
> `cd /home/alvin/Downloads/MAK_RAI` and
> `git clone https://github.com/YOUR_ORG/toolkit-platform.git` — a local development path and a
> placeholder org and repository name, neither of which exists. It could not be followed as
> written, and the HTTPS URL would have failed on a private repository even with the names
> corrected.

---

## 4. Configure Environment Variables

```bash
cp .env.example .env
nano .env
```

> **`--env-file .env` is not optional on the commands below, and this was found
> the hard way.** Compose looks for `.env` in the *project directory*, which
> defaults to the directory holding the compose file — `docker/`, not the repo
> root where this step just created it. Without the flag every `${VAR}` in
> `docker-compose.prod.yml` interpolates to an empty string: verified by running
> `docker compose -f docker/docker-compose.prod.yml config` with a populated
> root `.env` and reading back `NEXTAUTH_SECRET: ""`. The container then starts
> with no auth secret and no database credentials.
>
> Do **not** "fix" this with `--project-directory .` instead. It also resolves
> the variables, and it silently moves the build context one directory up — to
> `MAK_RAI/` rather than `MAK_RAI/toolkit-platform/` — so the image builds from
> the wrong tree. Both were tested; only `--env-file` is correct.
>
> The Compose commands in sections 6 and 11 run the way section 8's do: from
> `/srv/makrai/app/docker`, with `--env-file ../.env`.

Set production values:

```env
DATABASE_URL="postgresql://makrai:STRONG_PASSWORD_HERE@postgres:5432/makrai"
POSTGRES_DB=makrai
POSTGRES_USER=makrai
POSTGRES_PASSWORD=STRONG_PASSWORD_HERE

# MUST be changed. .env.example ships the well-known local default
# `app_dev_password`; leaving it means production runs on a credential
# published in a public repository, for the role RLS depends on (D-076).
# Section 6.4 provisions the role with the SAME secret, read from this line.
# Never run `npm run db:provision` here: it provisions the dev passwords.
APP_DATABASE_URL="postgresql://makrai_app:STRONG_APP_PASSWORD_HERE@postgres:5432/makrai"

# The identity lane (ADR-0009): sign-in, registration, invitations and
# organisation creation connect as makrai_identity. Do not type this line;
# generate it below. The app will not start without it, or if it names a
# superuser. It is deliberately unquoted: section 6.4 reads it with sed.
# IDENTITY_DATABASE_URL=postgresql://makrai_identity:<64 hex characters>@postgres:5432/makrai

# The images this host runs, by digest. Section 8 sets them from the `web:` and
# `migrator:` lines of a GitHub release body: not typed from memory, and never a
# tag. Compose refuses to start while either is unset or empty.
WEB_IMAGE=ghcr.io/<owner>/makrai-web@sha256:<64 hex characters>
MIGRATOR_IMAGE=ghcr.io/<owner>/makrai-migrator@sha256:<64 hex characters>

NEXTAUTH_SECRET=GENERATE_WITH_openssl_rand_-base64_32
NEXTAUTH_URL=https://makrai.org

RESEND_API_KEY=re_your_production_key
# Must be an address at a domain VERIFIED in Resend. Until makrai.org is
# verified there, Resend's shared sender onboarding@resend.dev delivers only
# to the address that owns the API key above -- so invitations to anyone else
# silently do not arrive. See CLOUDFLARE_SETUP.md step 4.
EMAIL_FROM_ADDRESS=noreply@makrai.org
ADMIN_EMAIL=admin@air.ug
ADMIN_PASSWORD=STRONG_ADMIN_PASSWORD
ADMIN_NAME="Platform Admin"
```

> **Generate a secret:** `openssl rand -base64 32`
>
> **Generate a strong password:** `openssl rand -base64 24`

Then write the identity lane's URL, generated on the server so the password is
never displayed, typed or pasted (run from `/srv/makrai/app`, in a terminal outside
any AI session). Run it once, before section 6.4 provisions the role: a second run
makes a new password that the role does not have. `.env.example` ships a quoted
`IDENTITY_DATABASE_URL` line with the local default, so the block first removes every
line the key already has, then appends the new one:

```bash
umask 077
awk 'index($0,"IDENTITY_DATABASE_URL=")!=1' .env > .env.new && cat .env.new > .env && rm -f .env.new
printf 'IDENTITY_DATABASE_URL=postgresql://makrai_identity:%s@postgres:5432/%s\n' \
  "$(openssl rand -hex 32)" "$(sed -n 's/^POSTGRES_DB=//p' .env)" >> .env
grep -c '^IDENTITY_DATABASE_URL=' .env
grep -c '^IDENTITY_DATABASE_URL=postgresql://makrai_identity:[0-9a-f]\{64\}@postgres:5432/[A-Za-z0-9_]\{1,\}$' .env
```

Not run. It prints `1`, then `1`: one line for the key, and that line has the shape
`ops/host/makrai-rotate-secrets.sh` checks (`identity_shape`), database name included.
`cat .env.new > .env` keeps the file's owner and mode. Hex, not base64: a base64
password can contain `/` and `+`, which a URL would have to escape.

**A host built from this section between 8 October and 18 December 2026** appended the line without
removing the example's, so its `.env` has two `IDENTITY_DATABASE_URL` lines: the quoted
default first, the generated one last. The app runs on the generated one, because Compose
takes the last line for a key and section 6.4 reads only the unquoted form. But the
secrets rotation's pre-check (`ops/host/makrai-rotate-secrets.sh`, README "Rotating the
production secrets") requires one line and no quoted one, so it fails there. Count them,
as root:

```bash
grep -c '^IDENTITY_DATABASE_URL=' /srv/makrai/app/.env
grep -c "^IDENTITY_DATABASE_URL=[\"']" /srv/makrai/app/.env
```

Not run. `1` and `0` mean the file is right. `2` and `1` mean it has the old default line;
remove that line only, keeping the file's owner and mode, and count again:

```bash
( umask 077; grep -v "^IDENTITY_DATABASE_URL=[\"']" /srv/makrai/app/.env > /srv/makrai/app/.env.new ) \
  && cat /srv/makrai/app/.env.new > /srv/makrai/app/.env && rm -f /srv/makrai/app/.env.new
grep -c '^IDENTITY_DATABASE_URL=' /srv/makrai/app/.env
grep -c "^IDENTITY_DATABASE_URL=[\"']" /srv/makrai/app/.env
```

Not run. It prints `1` and `0`. The running containers are not touched, and they already use
the line that stays. Any other pair of counts: stop, and do not edit the file by hand.

### 4.1 The registry pull credential

The release images are in a private package on ghcr.io, so the host needs a
credential to pull them. It is **read-only, expires after 90 days, lives only on the
server, and is removed once the packages are public, at the move to the public
repository (Phase C Task 36)**, because a public package needs no credential to pull.

1. **The owner creates it**, in their own browser: GitHub, Settings, Developer
   settings, Personal access tokens (classic), Generate new token (classic). Tick
   **`read:packages`** and nothing else, and set the expiry to 90 days. GitHub shows
   the token once.
2. **The owner logs the host in**, in their own SSH session (section 12.1) in a
   terminal outside the Claude app. The token is typed at the hidden password prompt,
   never put in a command line, a file or a chat:

   ```bash
   docker login ghcr.io -u <github-user>
   ```

3. **Check it** without printing anything but a count. Expect `1`:

   ```bash
   grep -c '"ghcr.io"' /root/.docker/config.json
   ```

4. **Record the expiry date** in the owner's credential register (row C26), with
   the date to renew it by.

Docker keeps the token in `/root/.docker/config.json`, readable by root only. When it
expires, `docker compose pull` fails with `unauthorized` or `denied` and nothing else
changes: the running containers are unaffected, and only a deploy, or a rollback to
an image no longer on the host, stops. To renew, create a new token and repeat step
2, then delete the old token in GitHub. To remove the credential, run
`docker logout ghcr.io` and delete the token in GitHub.

---

## 5. TLS certificate — Cloudflare Origin CA

**Not certbot.** This section said `certbot certonly --standalone` until
2026-08-29 and it could never have worked here: the HTTP-01 challenge arrives on
port 80, which `docker/nginx/default.conf` redirects to HTTPS unconditionally,
and the HTTPS leg needs the very certificate the challenge is trying to obtain.
It also carried a renewal cron pointing at `/home/alvin/Downloads/...`, a laptop
path that does not exist on the server.

A Cloudflare Origin CA certificate removes the problem entirely: no ACME client,
no renewal cron, no nightly nginx restart, and a 15-year lifetime. Browsers do
not trust it, which does not matter because browsers only ever talk to
Cloudflare — but it does mean **the DNS record cannot go back to grey** without
breaking the site.

### 5.1 Create it (Cloudflare dashboard)

**SSL/TLS → Origin Server → Create Certificate.** Defaults are correct: RSA 2048,
hostnames `makrai.org, *.makrai.org`, 15 years. Cloudflare shows the certificate
and the private key **once**.

### 5.2 Install it on the server

The key is a credential: keep it out of terminals that log, out of chat, and out
of the repository. Write each block to a file locally, then stream it over SSH
without printing it:

```bash
ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server> 'mkdir -p /etc/ssl/makrai && chmod 700 /etc/ssl/makrai'
cat fullchain.pem | ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server> 'cat > /etc/ssl/makrai/fullchain.pem'
cat privkey.pem   | ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server> 'cat > /etc/ssl/makrai/privkey.pem'
ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server> 'chmod 644 /etc/ssl/makrai/fullchain.pem; chmod 600 /etc/ssl/makrai/privkey.pem; chown -R root:root /etc/ssl/makrai'
```

Each `ssh` line is a login of its own (section 12.1). It asks for the key's passphrase, then a
code not used before.

### 5.3 Verify the pair before starting nginx

A mismatched key and certificate fail at nginx startup with a message that does
not say which one is wrong. Compare their moduli — this prints hashes, never the
key:

```bash
ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server> 'openssl x509 -in /etc/ssl/makrai/fullchain.pem -noout -modulus | openssl sha256; openssl rsa -in /etc/ssl/makrai/privkey.pem -noout -modulus | openssl sha256'
```

The two hashes must be identical. Also confirm the names and expiry:

```bash
ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server> 'openssl x509 -in /etc/ssl/makrai/fullchain.pem -noout -dates -ext subjectAltName'
```

**Put the `notAfter` date in a calendar.** Cloudflare sends no renewal reminder,
and fifteen years is comfortably longer than anyone's memory of this runbook.

---

## 6. First Deployment

### 6.1 Pull and start all services

The host builds nothing. `WEB_IMAGE` and `MIGRATOR_IMAGE` in `.env` (section 4) name
a release's images, so a release has to exist first (section 8.1), and the host has
to be logged in to the registry (section 4.1).

```bash
cd /srv/makrai/app/docker
C="docker compose --env-file ../.env -f docker-compose.prod.yml"

$C pull nextjs migrator
$C up -d
```

Every block in this section that runs Compose sets `$C` and moves to
`/srv/makrai/app/docker` itself, and every block that reads `.env` or `scripts/` moves to
`/srv/makrai/app` first, so each can be run on its own (6.4's first two share the values
the first one loads or derives from `.env`, `APP_DB_PASSWORD`, `POSTGRES_USER` and `POSTGRES_DB`, so
they run in one shell). This one has no `--no-deps`: it
starts all three services.

This will:
- Pull the two release images by digest
- Pull postgres and nginx at the digests `docker/docker-compose.prod.yml` pins
- Start all three services

### 6.2 Verify containers are running

```bash
cd /srv/makrai/app/docker
C="docker compose --env-file ../.env -f docker-compose.prod.yml"

$C ps
```

All three services (`nextjs`, `postgres`, `nginx`) should show `Up`. On a first
deployment `nextjs` restarts in a loop until 6.4 has run: at start it checks both
database roles and exits while the identity role has no password (ADR-0009).

### 6.3 Run database migrations

**Not** `docker exec <app> npx prisma migrate deploy`. That is what this runbook
said until 2026-08-29 and it cannot work: `prisma` and `tsx` are both
devDependencies and neither reaches the serving image, so `npx` would try to
fetch the CLI from the network at run time as an unprivileged user. Migrations
run from their own short-lived image instead — `docker/Dockerfile`'s `migrator`
stage, which holds the Prisma command, the schema, the migrations and the seed,
kept out of `up` by the `tools` profile.

```bash
cd /srv/makrai/app/docker
C="docker compose --env-file ../.env -f docker-compose.prod.yml"

$C --profile tools run --rm --no-deps migrator
```

`run --rm` removes the container afterwards; the image stays cached for the next
deploy. Expect `All migrations have been successfully applied.` `--no-deps` does not
wait for Postgres, so run it once `$C ps` shows `postgres` as `(healthy)`.

### 6.4 Give the `makrai_app` and `makrai_identity` roles their passwords

The migration in 6.3 **creates** `makrai_app`
(`prisma/migrations/20260803062144_add_restricted_app_role/migration.sql:12`,
`LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) but deliberately does
not give it a password — a password in a committed migration would publish
production's application credential to every environment and to git history.
So the role exists, is allowed to log in, and cannot authenticate until this
step runs. Skip it and the app starts cleanly and then fails every tenant-scoped
query.

`--env-file ../.env` hands those values to **Compose**, not to your shell, so this
step has to load them itself — and the password is derived from
`APP_DATABASE_URL` rather than retyped, so what is provisioned here cannot drift
from what the app will present:

```bash
cd /srv/makrai/app
set -a; . ./.env; set +a
APP_DB_PASSWORD="$(printf '%s' "$APP_DATABASE_URL" | sed -n 's#.*://makrai_app:\([^@]*\)@.*#\1#p')"
[ -n "$APP_DB_PASSWORD" ] && echo "parsed a ${#APP_DB_PASSWORD}-character password" || echo 'FAILED to parse — check APP_DATABASE_URL in .env'
```

That prints the password's *length*, never the password. If it reports a failure,
`APP_DATABASE_URL` is not in the expected
`postgresql://makrai_app:PASSWORD@postgres:5432/DB` shape — fix it before
continuing rather than provisioning a password the app will not send.

```bash
cd /srv/makrai/app
APP_DB_PASSWORD="$APP_DB_PASSWORD" \
  PSQL_CMD="docker exec -i docker-postgres-1 psql -U $POSTGRES_USER" \
  scripts/provision-app-db-role.sh "$POSTGRES_DB" makrai_app
```

The script refuses the well-known development password unless
`ALLOW_DEV_DB_PASSWORD=1` is set, whatever `NODE_ENV` says, and refuses it even
when it arrives in `APP_DB_PASSWORD` (D-076) — so a `.env` still carrying
`app_dev_password` stops here instead of being provisioned. Never set that flag
on the server. The container name is
`docker-postgres-1` because Compose takes its project name from the directory
holding the compose file — `docker/` — not from the repository root.

Then clear it from the shell so it does not sit in the environment or in history:

```bash
unset APP_DB_PASSWORD; history -d $((HISTCMD-1)) 2>/dev/null || true
```

#### The identity role

Migration `20261008000100_identity_lane_role` creates `makrai_identity` the same
way: able to log in, no password (ADR-0009). Until it has one the `nextjs`
container will not start — its start-up check cannot connect as that role, and a
server that cannot verify both roles exits rather than serve. Provision it from
the `IDENTITY_DATABASE_URL` line generated in section 4. Run from `/srv/makrai/app`;
nothing is loaded into the shell and no value is printed:

```bash
cd /srv/makrai/app
IDENTITY_DB_PASSWORD="$(sed -n 's#^IDENTITY_DATABASE_URL=postgresql://makrai_identity:\([^@]*\)@.*#\1#p' .env)" \
PSQL_CMD="docker exec -i docker-postgres-1 psql -U $(sed -n 's/^POSTGRES_USER=//p' .env)" \
  scripts/provision-app-db-role.sh "$(sed -n 's/^POSTGRES_DB=//p' .env)" makrai_identity
```

Expect `makrai_identity password provisioned on '<db>'`. An empty
`IDENTITY_DB_PASSWORD` (the line is missing or quoted) is refused rather than
provisioned with a default. The script turns off statement logging for its own
session before `ALTER ROLE`, so the password does not reach the Postgres log even
where `log_statement` is on.

Then start the app and check that both lanes connect as their own unprivileged
role:

```bash
cd /srv/makrai/app/docker
C="docker compose --env-file ../.env -f docker-compose.prod.yml"

$C up -d --no-deps nextjs
docker exec docker-nextjs-1 node -e "
const { Client } = require('pg');
(async () => {
  for (const name of ['APP_DATABASE_URL', 'IDENTITY_DATABASE_URL']) {
    const c = new Client({ connectionString: process.env[name] });
    await c.connect();
    const { rows: [r] } = await c.query('SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user');
    console.log(name, r.current_user, r.rolsuper, r.rolbypassrls);
    await c.end();
  }
})();"
docker inspect docker-nextjs-1 --format '{{range .Config.Env}}{{println .}}{{end}}' | cut -d= -f1 | grep -cx DATABASE_URL
```

Expect `APP_DATABASE_URL makrai_app false false`,
`IDENTITY_DATABASE_URL makrai_identity false false`, and `0`: the web container
holds no owner-role URL.

### 6.5 Seed the admin user

Same image, same reason as 6.3. The seed (`prisma/seed.ts`, bundled into the image) imports `lib/data/identity` and
`lib/data/preauth`, so it runs the application's own connection code and needs
6.4 to have happened first.

`ADMIN_PASSWORD` must be set in `.env` first. The seed refuses, naming the variable, when it is
empty; it never generates a password. It prints neither the password nor the admin's address,
because the migrator's output goes to the host journal.

```bash
cd /srv/makrai/app/docker
C="docker compose --env-file ../.env -f docker-compose.prod.yml"

$C --profile tools run --rm --no-deps migrator npx prisma db seed
```

### 6.6 Verify the deployment

```bash
# Should return 200
curl -s -o /dev/null -w "%{http_code}" https://makrai.org

# Check logs for errors
cd /srv/makrai/app/docker
C="docker compose --env-file ../.env -f docker-compose.prod.yml"
$C logs --tail=50
```

Open `https://makrai.org` in a browser and log in with the admin credentials
from your `.env` file.

On staging the `curl` and the browser use `staging.makrai.org`, and the `curl` needs Cloudflare
Access's service token: `staging.md`, steps 8 and 9.

---

## 7. Monitoring Setup

### 7.1 UptimeRobot (free tier)

1. Go to [https://uptimerobot.com](https://uptimerobot.com) and create an account
2. Add a new monitor:
   - **Type:** HTTP(s)
   - **URL:** `https://makrai.org`
   - **Interval:** 5 minutes
   - **Alert contacts:** Add your email / Slack / Telegram
3. Optionally add a keyword monitor checking for a known string on the page

### 7.2 Basic server monitoring (on the VPS)

Check resource usage at any time:

```bash
# Container CPU/memory
docker stats --no-stream

# Disk usage
df -h

# Memory
free -m

# Top processes
htop
```

### 7.3 Security log retention (DEP-07)

The application's audit trail — logins, lockouts, admin actions, membership
changes, evidence uploads — is written by `lib/security-logger.ts` as one JSON
object per line on stdout. Two pieces of configuration decide what happens to
that stream, and **neither works without the other**:

| Where | What it decides | File |
| --- | --- | --- |
| Repo | *Where* the stream goes | `docker/docker-compose.prod.yml` — every service sets `logging: driver: journald` |
| Host | *How long* it is kept | `/etc/systemd/journald.conf.d/99-makrai.conf` — source of truth kept at `docker/journald/99-makrai.conf` |

**Retention is 90 days**, enforced by `MaxRetentionSec=90day`, capped at 2 GB of
disk by `SystemMaxUse`.

#### Why not the Docker defaults

`/etc/docker/daemon.json` already carried `{"max-size":"10m","max-file":"5"}`,
and this looks like a retention policy. It is not. Those options bound how much
disk the log file uses; they do not change the fact that the file lives at
`/var/lib/docker/containers/<id>/<id>-json.log` and is **deleted with the
container**. Since a redeploy recreates the container, every redeploy destroyed
the audit trail. `json-file` also has no time-based rotation at all, so "90
days" cannot be expressed in it even in principle.

This was not theoretical. Before the fix, nginx's own log recorded a successful
login, two membership additions, an invitation registration and a password
change between 29 and 31 August 2026 — all before the then-current container
started at `2026-08-31T07:15:40Z`, and none of them recoverable.

#### Installing the host half

On the server, do not paste the block below as written: its first line installs straight from
the checkout, which the operator can write. Install that file with the staged-install rule in
[`ops/host/README.md`](../../ops/host/README.md) ("Installing from the checkout"), then run the
other two lines.

```bash
install -m 0644 docker/journald/99-makrai.conf /etc/systemd/journald.conf.d/99-makrai.conf
ln -sf /dev/null /etc/systemd/journald.conf.d/syslog.conf
systemctl restart systemd-journald
```

**The second line is required, not optional.** systemd orders drop-ins by
*filename across all directories* — `/etc` does not outrank `/usr/lib` except
for files of the same name. The vendor drop-in
`/usr/lib/systemd/journald.conf.d/syslog.conf` sorts after `99-makrai.conf`, so
without the mask its `ForwardToSyslog=yes` wins and every entry is duplicated
into `/var/log/syslog` under logrotate's own shorter schedule — a second copy of
other organisations' personal data that the 90-day policy does not describe.
This failed silently on first install; see "Verifying" below for the check that
caught it.

#### Reading the log

```bash
# Everything the app has emitted, newest last
journalctl CONTAINER_TAG=makrai/docker-nextjs-1

# Just the security events, as JSON
journalctl CONTAINER_TAG=makrai/docker-nextjs-1 -o cat | grep '"event":'

# One organisation's activity over a window
journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since "2026-09-01" -o cat | grep '"event":'

# How much disk the journal holds, and the oldest entry still kept
journalctl --disk-usage
journalctl -o short-iso | head -1
```

Tags are `makrai/docker-nextjs-1`, `makrai/docker-postgres-1`,
`makrai/docker-nginx-1`, `makrai/docker-migrator-run-*`.

#### Verifying (do not trust the config file)

Every setting below was checked by observing behaviour, not by reading config
back — writing the file and restarting the service reports success either way.

```bash
# 1. The driver is actually attached to the containers
docker inspect -f '{{.HostConfig.LogConfig.Type}}' docker-nextjs-1   # -> journald

# 2. Forwarding is really off: the marker must appear in ONE place, not two
MARK="fwdtest-$(date +%s)"; logger -t makrai-test "$MARK"; sleep 3
journalctl -t makrai-test --since -2min | grep -c "$MARK"   # -> 1
grep -c "$MARK" /var/log/syslog                             # -> 0   (1 means the mask is missing)

# 3. The disk cap took effect — journald reports its own limit
journalctl -u systemd-journald -o cat | grep 'System Journal' | tail -1   # -> "max 2.0G"

# 4. THE ONE THAT MATTERS: logs survive a redeploy
OLD=$(docker inspect -f '{{.Id}}' docker-nextjs-1 | cut -c1-12)
cd /srv/makrai/app/docker && docker compose --env-file ../.env -f docker-compose.prod.yml up -d --force-recreate nextjs
docker ps -a --format '{{.ID}}' | grep -c "^$OLD"      # -> 0  (old container is gone)
journalctl CONTAINER_ID=$OLD | grep -c 'Next.js'       # -> 1  (its logs are NOT)
```

Step 4 is the acceptance test for this whole mechanism. It was run on
2026-09-01 and passed: container `f1aa56807a3a` was destroyed and its entries
remained queryable.

#### Trade-offs accepted, so they are not "tidied up" later

- **Everything the containers print is captured, not only security events.**
  More noise, better context — when investigating you see what surrounded the
  event. The 90 days applies to all of it.
- **Rate limiting is disabled** (`RateLimitBurst=0`). journald silently discards
  messages above the default 10000-per-30s cap; for an audit trail that means a
  burst of failed logins could be partly thrown away with no error and no gap
  marker. `SystemMaxUse` carries the disk risk instead. The full reasoning is in
  `docker/journald/99-makrai.conf`.

### 7.4 Synthetic journey

Once an hour, a synthetic account signs in to `https://makrai.org`, saves its in-progress
assessment and reads it back (`scripts/synthetic-journey.mjs`; RL 2.3). It is the one check that
goes through the whole product the way a person does: DNS, Cloudflare, nginx, Next.js, the
session and Postgres. It publishes `"syntheticJourneyInterval": "PT1H"`
(`public/service-parameters.json`), and GitHub's `schedule` could not keep that (it fires hours
late or not at all), so the hourly run is on the host.

- **Where it runs.** Root's crontab, at 7 past every hour: `makrai-synthetic.sh --ping`
  (`ops/host/crontab.root`). The journey runs in a throwaway container built from the image the
  running web container `docker-nextjs-1` is using, with root's copy of the script in
  `/usr/local/lib/makrai`. The install, the post-check and the rollback are in
  [`ops/host/README.md`](../../ops/host/README.md), "Hourly synthetic journey (Task 20b)"; they
  take one session of the owner's own (12.1) after the release that carries them is deployed
  (section 8).
- **The check.** A pass sends one success ping, and a failure sends `/fail`, to the healthchecks
  check `makrai-synthetic` (Cron `7 * * * *`, UTC, grace 30 minutes), whose URL is
  `HC_SYNTHETIC_PING_URL` in the server `.env`. The host is its only sender:
  `.github/workflows/synthetic.yml` is manual-only and never pings (`gh workflow run
  synthetic.yml` runs the journey once from a GitHub runner, to tell a host fault from a fault in
  the world). Silence (the host, cron or Docker dead) is reported when a :07 slot goes 30 minutes
  without its ping. The owner's steps that finish the move right after the manual-only workflow has
  merged (delete the old check and the GitHub secret, rename `makrai-synthetic-host`, switch it to
  Cron, check that GitHub has stopped scheduling the workflow) are in the README, "Hourly
  synthetic journey (Task 20b)", under "The check". If the hourly run is ever given back to GitHub (the README's rollback), whatever
  the state of the owner's steps, the GitHub secret is set before the revert merges, to the URL of
  a new check, `makrai-synthetic-gh` (Simple, period 1 day, grace 36 h, email on), never this one:
  GitHub's schedule is hours late or does not fire, so it cannot meet an hourly check.
- **The log.** `/var/log/makrai/synthetic.log`, mode 600. A run prints a `run at=` line, one
  `step=<name> status=<code>` line per step, and `result=pass|fail at=<UTC time>` last: 7 lines when
  the first attempt passes (8 with a `waiting for the lock` line), so `tail -n 8` shows it whole. A
  retried run adds an `attempt=2 at=` line and the second attempt's steps, up to 14 lines in all, so
  `tail -n 14` covers it. A fault that clears on the retry is on record there even though nothing
  alerted.
- **Deploys.** A failed first attempt is tried once more after 60 seconds, so a swap at 7 past in
  D2 step 5 is absorbed by the retry: the old container is replaced, the first attempt fails, the
  second passes against the new one, and healthchecks hears one success ping. A swap that takes
  longer than that sends `/fail` once, and the next hour's ping clears it. Do not run the script
  by hand between :05 and :12; a hand run that does overlap makes the cron run wait for it (up to
  500 seconds), and stopping a run that is waiting removes nothing.
- **Drift.** Root runs its own copy of the journey, not the checkout's, so the host does not move
  when the checkout does. Any change to `scripts/synthetic-journey.mjs` ships with a staged
  reinstall of it (the install chain in the README, which stages, hash-checks and installs the
  current `makrai-lib.sh` before the script: the script calls `site_origin` from it, and without the
  new library every run exits 127 and sends no ping); so does a change to `makrai-synthetic.sh`,
  `makrai-lib.sh` or to the `7 * * * *` line in `crontab.root`. Until then the host keeps running the old one.

The owner's step on production, once the release that carries D-429 is deployed (section 8). It does not
wait for staging: that release is deployed before staging exists. Run the
install chain in [`ops/host/README.md`](../../ops/host/README.md), "Hourly synthetic journey (Task 20b)",
and its post-check, again. `makrai-synthetic.sh` now calls `site_origin` from `makrai-lib.sh`, so the
chain installs the new library first and the script after it, and nothing else installs the script. The
agent hands over the hashes of the merged `makrai-synthetic.sh`, `scripts/synthetic-journey.mjs` and
`ops/host/crontab.root`, as the README says. Pre-check A and Pre-check B belong to the first install: the
crontab line and the seven keys are already on production. D-429 does not change `crontab.root`.
Production gets no `/etc/makrai/site-origin`: no file means `https://makrai.org`. Until the chain has run,
the host keeps its old script and library, which still work together.

The chain ends by replacing root's whole crontab with the merged `crontab.root`, so first compare the
live crontab with it, and check that the seven keys are in `.env`. As root on the host:

```bash
diff <(crontab -l) /srv/makrai/app/ops/host/crontab.root; echo "diff-rc=$?"
grep -cE '^(SYNTHETIC_EMAIL|SYNTHETIC_PASSWORD|SYNTHETIC_ORG_SLUG|SYNTHETIC_PROJECT_ID|SYNTHETIC_STAGE|SYNTHETIC_QUESTION_ID|HC_SYNTHETIC_PING_URL)=.' /srv/makrai/app/.env
```

Not run on the host. Expect no `diff` lines, `diff-rc=0` and `7`; the count prints key names matched, never a
value. The error watch's line (7.5 step 5) was appended to the live crontab, last, and `crontab.root` carries the
same line last, so it does not show in the diff. Stop on any other difference, and on a count other than
`7`. A diff whose only line is `>` and the `makrai-error-watch.sh` entry means 7.5's step 5 has not run on
this host: do 7.5 first, then compare again. A line marked `<` is something the host has that the file does
not: find out what it is before the chain removes it.

If the post-check fails, roll back by reinstalling the previous release's `makrai-lib.sh` and
`makrai-synthetic.sh` by the same staged, hash-checked install, and not by the README's Rollback, which
restores `crontab.root.prev`: that file was saved at the journey's first install, before the error watch's
line existed, so restoring it would drop that line. D-429 did not change the crontab, so it stays as it is,
except for the error watch's line below.

Take the error watch (7.5) out first, if its line is in root's crontab. The error watch calls `ping_ok_body`
and `ping_fail_body`, which the library of every release before v0.14.0 lacks (they came with D-430), so beside
the previous release's library it can send no ping and `makrai-errors` goes red by silence. Remove its line
without an editor, `crontab -l | grep -vF 'makrai-error-watch.sh' | crontab -`, check that
`crontab -l | grep -c makrai-error-watch.sh` prints `0`, and pause the check in healthchecks, as 7.5's
rollback says. The error watch then stays off until this chain is run again and 7.5 step 5 puts its line
back. Then reinstall the library and the script.

On the workstation, in the checkout, give the hashes of the two files at the tag the host ran before (the PREV
tag written down in 8.2):

```bash
read -r -p 'PREV tag from 8.2: ' PREV
for p in ops/host/makrai-lib.sh ops/host/makrai-synthetic.sh; do git show "$PREV:$p" | sha256sum | cut -d' ' -f1; done | paste -sd' '
```

Not run. It prints two hashes on one line. On the host, as root, paste the same tag and that line:

```bash
read -r -p 'PREV tag from 8.2: ' PREV
read -r -p 'two sha256 values from the workstation, library first: ' -a H
OP=$(stat -c %U /srv/makrai/app)
[ "${#H[@]}" = 2 ] \
  && install -d -m 0700 /root/makrai-stage \
  && ( umask 077 && rm -f /root/makrai-stage/makrai-lib.sh && sudo -u "$OP" git -C /srv/makrai/app show "$PREV:ops/host/makrai-lib.sh" > /root/makrai-stage/makrai-lib.sh ) \
  && ( umask 077 && rm -f /root/makrai-stage/makrai-synthetic.sh && sudo -u "$OP" git -C /srv/makrai/app show "$PREV:ops/host/makrai-synthetic.sh" > /root/makrai-stage/makrai-synthetic.sh ) \
  && printf '%s  /root/makrai-stage/%s\n' "${H[0]}" makrai-lib.sh "${H[1]}" makrai-synthetic.sh | sha256sum -c --strict \
  && install -m 0755 /root/makrai-stage/makrai-lib.sh /usr/local/bin/makrai-lib.sh \
  && install -m 0755 /root/makrai-stage/makrai-synthetic.sh /usr/local/sbin/makrai-synthetic.sh
```

Not run on the host. It prints two lines ending `OK`, and if either ends `FAILED` nothing is installed. The
library goes in first, so the host is never left with the new script beside the old library.

The rotation script's precheck reads the installed library's hash prefix and expects `921836ed4cde`, the
library of this release. Until this chain, or 7.5 step 3, which installs the same library, has run,
production's library is still the released one, prefix `27fedba505bf` (the library of every release from
v0.8.0 to v0.13.1), so a rotation started in between stops at its precheck. That is the safe direction.
After the rollback above it stops again, until the chain is run once more.

### 7.5 Error watch

When a page, route or action fails on the server, or a browser reports an error to
`/api/client-error`, the app prints one line that starts `APP_ERROR ` (D-430). Every ten minutes the
host script `makrai-error-watch.sh` counts the new ones and reports to the healthchecks check
`makrai-errors`. No error service outside the platform is involved. Only `kind=server` lines turn the
check red, and healthchecks emails the owner when it goes red. Browser reports are listed in each run's
body and never turn the check red by themselves.

- **A line.** There are two forms:

  ```text
  APP_ERROR kind=server route=/orgs/[slug]/projects type=render digest=none name=TypeError
  APP_ERROR kind=client route=/orgs/:org/projects name=ChunkLoadError digest=none
  ```

  `kind` says who saw it: the server, or a browser. `route` is where it happened. The server prints
  the route's pattern, never the address a person typed; the browser's path has its ids, organisation
  names and invitation tokens masked (`:id`, `:org`, `[token]`) before it is sent. `name` is the class
  of the error (`TypeError`, `ChunkLoadError`). Server lines print `digest=none`. Client lines print
  `digest=none` too. Client lines are unauthenticated reports: anyone can post one, and their route and
  name are what the sender sent, after masking. A line never holds an error message, a stack, an email
  address or a query string.
- **Reading the lines.** On the host, as root:

  ```bash
  journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since -1h -o cat | grep '^APP_ERROR '
  ```

  Not run on the host. It prints the lines of the last hour, or nothing. The count is a signal
  and not a number of faults: one failed page load can print several server lines, one for each part
  of the page that threw (five in the live check, which ran on the development server; `next start`
  was not checked), so the count is errors, not people or requests.
- **Finding the full error.** An `APP_ERROR` line says where and what kind. No line carries a
  digest, so there are two ways in. First, search the journal for the reference a person reports:
  ask whoever reports a failure for the support reference on the screen. On an error page the reference is the error's digest,
  and Next.js prints the error with that digest in the container's own output. In an answer to a
  request that failed (a 500 or worse) the reference is 8 hexadecimal characters. Its
  `REQUEST_FAILED` line carries the same `reference`, with the status and the code (and a cause
  when the database was unavailable), and never the error message, by design. For the other
  statuses it tells you which request failed and in what way, not why; for an unexpected 500 the
  line also holds the error's class and where it was thrown, never the message, which is the best
  lead to a cause. Second, when nobody has a reference, go by the time and
  route of the `APP_ERROR` line: print the lines around it with their times and read what the
  container logged next to it. If a search for a digest finds nothing, the full error is not in the
  journal, and the line's time, route and `name` are what there is.

  ```bash
  REF=1a2b3c4d
  journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since -2d -o cat | grep -F -- "$REF"
  journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since -1h -o short-iso | grep -F -B5 -A5 'APP_ERROR kind=server route=/orgs/[slug]/projects'
  ```

  Not run on the host. `1a2b3c4d` and the route are examples: use the reference you were given and
  the route on the line. The journal keeps 90 days (7.3), so search with `--since -90d` for an older
  report. A client line has no full error on the server: the error happened in the person's
  browser, and `name` and `route`, which the sender chose, are all the platform has.
- **The check.** `makrai-errors` (Cron `*/10 * * * *`, UTC, grace 10 minutes), whose URL is
  `HC_ERRORS_PING_URL` in the server `.env`. Only `kind=server` lines turn the check red. A run with
  some sends `/fail` with a body whose first line states both counts (`2 APP_ERROR kind=server lines,
  3 kind=client lines`), then up to 5 distinct summaries with their counts, server lines first
  (`2x kind=server route=... name=... digest=none`), so the alert email says what failed before
  anyone logs in. A run with no server line sends the success ping, also with a body, so browser
  reports show in healthchecks' event log without turning anything red. The check clears only after
  60 minutes without a server line. `/api/client-error` is public, so one stray report every 20
  minutes would otherwise turn the check red and green all day, with an email each time. A run with no
  new server line, less than an hour after the last one, sends `/fail` again with a body that starts
  `0 new APP_ERROR kind=server lines` and says when the last server line was seen. The first run with
  no server line an hour or more after the last one sends the success ping. The time of the last
  server line is kept in `/var/lib/makrai/error-watch.until.last-error`, and removed once the
  success ping is delivered. A run that cannot read the journal, or whose ping does not go through,
  sends nothing. The check then goes red by silence, 10 minutes after its slot. While the check is
  red, new errors send no email, because healthchecks emails only when the state changes: a burst of
  server lines during the hour only changes the body of the next `/fail`. Read each run's body in
  healthchecks' event log, or in `/var/log/makrai/error-watch.log`.
- **No gaps, no repeats.** Each run covers the time since the previous run ended, kept in
  `/var/lib/makrai/error-watch.until`. The file moves only after a ping was delivered, so a run that
  failed is covered by the next one, and a line is counted once. Running the script by hand
  without `--ping` shows the window and the summary and leaves the file alone. A hand run with
  `--ping` counts as a run: it clears the lines it reports from the next cron run's view. Only one
  `--ping` run goes at a time (a lock beside the state file): a run that finds another in progress
  says so, pings nothing and exits 3, and the next run covers its span.
- **The log.** `/var/log/makrai/error-watch.log`, mode 600. A run prints `error-watch window=` with
  both ends, then the summary, so `tail -n 8` shows the last run.

The owner's steps, as root on the host, once the release that carries the script is deployed
(section 8):

1. In healthchecks, create the check `makrai-errors`: schedule Cron `*/10 * * * *`, time zone UTC,
   grace time 10 minutes, with the owner's email as the channel. Copy its ping URL.
2. Add the line `HC_ERRORS_PING_URL=` followed by the ping URL to `/srv/makrai/app/.env`, in an
   editor. The URL is a secret: do not paste it into a shell command, where the shell would keep it
   in its history. Keep the file at mode 600.
3. Stage the library, which now holds `ping_fail_body`, and the script, check their hashes, and only
   then install them. The checkout is writable by the operator, so root installs from the stage, not
   from the checkout. Each hash is the file's at the release that carries D-430; check them against
   the merged commit first.

   ```bash
   install -d -m 0700 /root/makrai-stage
   install -m 0600 /srv/makrai/app/ops/host/makrai-lib.sh /root/makrai-stage/makrai-lib.sh
   install -m 0600 /srv/makrai/app/ops/host/makrai-error-watch.sh /root/makrai-stage/makrai-error-watch.sh
   printf '%s  %s\n' \
     921836ed4cde6b94a3bfc90200b692bf916950851a1c8e80b58e90b45fca6742 /root/makrai-stage/makrai-lib.sh \
     1690e70e02ea60cf15f54cf867175bea415f8f2143932185a8336c35509d06d6 /root/makrai-stage/makrai-error-watch.sh \
     | sha256sum -c --strict \
     && install -m 0755 /root/makrai-stage/makrai-lib.sh /usr/local/bin/makrai-lib.sh \
     && install -m 0755 /root/makrai-stage/makrai-error-watch.sh /usr/local/sbin/makrai-error-watch.sh
   ```

   Not run on the host. It prints two lines ending `OK`. If either ends `FAILED`, nothing is
   installed. The rotation script has its own install (ops/host/README.md). Until then the host
   keeps its old copy of `makrai-rotate-secrets.sh`, which does not wait for a running error watch:
   the worst case is one missed watch run, and the next run covers its span. After this install the
   rotation precheck's `lib_sha256_prefix` reads `921836ed4cde`. A precheck run before it reports the
   old prefix, which is a stop and not a start: the safe direction.
4. Check that the tag matches the web container's journal. Stop if it does not:

   ```bash
   journalctl -q CONTAINER_TAG=makrai/docker-nextjs-1 -n 3 -o cat | grep -q . || { echo 'the tag matches nothing: stop'; false; }
   ```

   Not run on the host. It prints nothing when the tag matches. If it prints `the tag matches
   nothing: stop`, do not go on: a compose project rename does that, and the watch would report no
   errors for good. Restore the Compose project name so the container's tag is
   `makrai/docker-nextjs-1` again. Editing the script instead changes its pinned hash.
5. Create the state directory and the log, add the crontab line once, and run the script once by
   hand, as the crontab will:

   ```bash
   install -d -m 0700 /var/lib/makrai
   { [ -e /var/log/makrai/error-watch.log ] || install -m 0600 /dev/null /var/log/makrai/error-watch.log; }
   crontab -l | grep -qF makrai-error-watch.sh || { crontab -l; echo '*/10 * * * * /usr/local/sbin/makrai-error-watch.sh --ping >> /var/log/makrai/error-watch.log 2>&1'; } | crontab -
   /usr/local/sbin/makrai-error-watch.sh --ping >> /var/log/makrai/error-watch.log 2>&1; echo rc=$?
   tail -n 4 /var/log/makrai/error-watch.log
   ```

   Not run on the host. The run should print `rc=0` and a log ending
   `0 APP_ERROR kind=server lines, 0 kind=client lines`, and the `makrai-errors` check should turn
   green. A run that finds only browser reports also prints `rc=0` and pings success; the lines are
   in the body. If it prints `rc=1`, the window held a server error: read it (above). The check
   stays red until a run an hour or more after the last server line sends the success ping. If it
   prints `rc=3`, the log says why (the journal, the state file, the lock or the ping) and nothing
   was pinged.

Rollback: remove the `makrai-error-watch.sh` line from root's crontab, `crontab -l | grep -vF 'makrai-error-watch.sh' | crontab -`,
check that `crontab -l | grep -c makrai-error-watch.sh` prints `0`, and pause the check in healthchecks. The script and the library function are inert until cron runs them.

### 7.6 Usage report

`makrai-usage-report.sh` answers one question: do people who are not in a facilitated session come
back and get somewhere? It reads the database, changes nothing, and prints how far each real project
got. It adds no table, no cookie and no tracking to the app.

**Run it only after privacy notice v3 is live.** The notice is what tells people this counting
happens. The script checks for itself: it exits 4 unless `data/legal/published.json` in the checkout
lists privacy version 3 or later.

**What it leaves out.** Organisations that are deleted, the synthetic monitor's organisation and
project, every organisation named in `USAGE_REPORT_EXCLUDE_ORGS`, and everything done by a platform
admin or the monitor's account: their saves are not counted, and projects they created are not
listed. Entries withdrawn as `test_entry` are ignored. Archived projects stay in and show
`archived=yes`. Projects and organisations appear only as 12 hex characters, a keyed hash of the id.
No name, address or record text is in the output.

**One-time setup.** Add a salt to the server `.env`, as the operator. The salt is a secret: without
it nobody can work out which project a 12-character code stands for. Keep it. A new salt gives every
project a new code, so two reports could no longer be compared.

```bash
grep -q "^USAGE_REPORT_SALT=[\"']\?[0-9a-f]" /srv/makrai/app/.env || printf '\nUSAGE_REPORT_SALT=%s\n' "$(openssl rand -hex 32)" >> /srv/makrai/app/.env
```

Not run. It prints nothing. If the `.env` already holds a salt, the command does nothing (a salt
wrapped in quotes counts); if the line is missing, it adds one. Delete any
empty `USAGE_REPORT_SALT=` line (copied from `.env.example`) afterwards: the report reads the last
matching line, so the new salt wins, but the empty line is clutter. The script refuses any salt that is not lowercase hex of at least 32 characters.

Then install the script and its SQL file side by side, through the stage and the hash check that
the README's "Installing from the checkout" requires: `/srv/makrai/app` is writable by the operator,
so nothing from it goes into a root path unchecked. Each hash is the file's at the release; the
release notes check them against the merge commit first (the SQL file is mode 0644):

```bash
install -d -m 0700 /root/makrai-stage \
  && install -m 0600 /srv/makrai/app/ops/host/makrai-usage-report.sh /root/makrai-stage/makrai-usage-report.sh \
  && install -m 0600 /srv/makrai/app/ops/host/makrai-usage-report.sql /root/makrai-stage/makrai-usage-report.sql \
  && printf '%s  %s\n' 'f5a9b4acbaeb6d2175641c6d2a3d10e3f97decc49b4f58b37f6b80b89b49be0e' /root/makrai-stage/makrai-usage-report.sh '6276900d46d9609ea4d90b59afb907c0e8a80a8b1682f9207c6628c7bb4a3892' /root/makrai-stage/makrai-usage-report.sql | sha256sum -c --strict \
  && install -m 0755 /root/makrai-stage/makrai-usage-report.sh /usr/local/sbin/makrai-usage-report.sh \
  && install -m 0644 /root/makrai-stage/makrai-usage-report.sql /usr/local/sbin/makrai-usage-report.sql
```

Not run. It prints two lines ending `OK`. If either ends `FAILED`, nothing is installed. The script
looks for the SQL file beside itself first. A release that changes either file needs this install
again, as 7.4 says for the synthetic script; until then the host keeps running the old copy.

**Running it,** as root. Dates are Kampala calendar days and `--until` is included. Name the days a
facilitator was in the room with `--facilitated`, so the report can show how many save days fell
outside them:

```bash
/usr/local/sbin/makrai-usage-report.sh --since 2026-09-01 --until 2026-11-30 --facilitated 2026-10-14,2026-10-15
```

Not run. It prints the window, a funnel and one line per project. `--json` prints the same figures as
one JSON line, `--stalled-days N` changes the stall threshold (default 14), and with no dates it
covers the last 90 days. Exit codes: 1 if the `.env` cannot be read, 2 for a bad argument, 3 for a
missing or malformed `.env` value or a database error (the error text is kept in a temp directory
whose path is printed, never shown), 4 for privacy v3 not yet published.

**When someone objects.** Privacy notice section 9.6 lets a person ask not to be counted. Add the
slug of every organisation they belong to, comma-separated, to `USAGE_REPORT_EXCLUDE_ORGS` in the
`.env`. The next run leaves those organisations out of the funnel and the project lines. Keep the
entries: removing one brings that organisation back into every later report. A slug that is not
lowercase letters, digits and hyphens stops the run (exit 3) without printing it.

**The funnel** counts projects created in the window: `created`; `answered_any` (at least one
answer, not withdrawn, by a counted user); `stage_started` and `stage_complete` for pre, in and
post; `review_started`; `sealed`; `document_issued` (not withdrawn).

**Each project line** covers the project's whole life up to the end of the `--until` day, and appears
if it was created in the window or had a save in it.

- `members`: active members of its organisation. `savers`: distinct counted people who saved.
- `saves`: saved answers, withdrawals not included. `withdrawals`: withdrawn answers, not counting
  `test_entry`. `saves_per_answered`: saves divided by questions now answered; high means people keep
  changing answers.
- `mix`: the current answers by status (`done`, `partly`, `not_yet`, `n/a`) and the sensitive-data gate
  question. A question is answered when its latest version, across all stages, is not a withdrawal.
- `pre`, `in`, `post`: answered over recordable questions, `done` when every one is answered, `(n/a)`
  when the project's development stage means that stage does not apply. A gate answer of "no"
  removes the two questions it controls from the total.
- `min_per_answered`: active minutes in that stage divided by questions answered there. Active
  minutes add up the gaps between one save and the next in the same stage, when a gap is 30 minutes
  or less. `-` means nothing was answered, so there is nothing to divide by.
- `save_days`: Kampala days with at least one save; `outside_facilitated`: those not listed in
  `--facilitated`. This is the figure that says whether anyone came back alone.
- `findings`, `open_mitigations`, `accepted_risks`, `evidence`, `reviews`, `seals`, `documents`:
  counts for the project to date. Open mitigations are the latest versions not `done` or `cancelled`.
  From content 5.4.0 on, each problem has a finding of its own, so `findings` is not comparable with a
  report of an earlier month. `accepted_risks` counts acceptances recorded, those that have ended too.
  An answer that a body waived counts as `not_yet` in `mix`.
- `days_since_save`: days from the last save (or from creation, if none) to the end of the window.
  `stalled=yes` means that is above `--stalled-days` and some applicable stage is not complete.
- A dash means the figure does not exist for that project.

A report that stops with `content version <x> is not in the count table` means the SQL file on the
host is older than that content version. The repo's guard test already stops a release from merging
without a row in the count table, so reinstall the SQL file from the release that added the version,
with the install above.

---

## 8. Update / Redeployment Procedure

Every deploy runs a **release**: the two images, `web` and `migrator`, that
`.github/workflows/release.yml` built from a version tag, pushed to ghcr.io and
named by digest in the GitHub release body. The host builds nothing. Compose
refuses to start while `WEB_IMAGE` or `MIGRATOR_IMAGE` in `.env` is unset or
empty (section 4), so a host with no image reference does not start by accident.
This is procedure **D2**.

Every step that changes the server is the owner's: root, in the owner's own SSH
session (section 12.1), in a terminal outside the Claude app. No agent reaches the
server (12.2).

**Staging first (D-429).** This step applies once staging is up, and only while it is. Staging is up when
[`staging.md`](./staging.md), step 10, has been finished and its last check has passed: the library
reads staging's origin, the synthetic log ends `result=pass`, and `staging-synthetic` is green. Until then,
and whenever staging is down, taken down (`staging.md`, section 7) or broken for a reason other than the
release under test, this section runs as written, without the steps below, and the release notes say that
staging was skipped and why. An urgent fix-forward (9.9) skips staging only when the owner says so, and the
release notes record that the same way. Once the step applies, a release goes to staging before production,
with the commands of this section, and production waits. `staging.md` brings staging up and says what differs there.

1. Cut the release once (8.1, including the image scan). Staging and production take the
   same two image references from the same release body.
2. On staging, run 8.2 to 8.4 as written, with the differences in `staging.md`, section 5:
   its own name in place of the `curl` lines that name `https://makrai.org`, which from the
   staging host reach production, and Cloudflare Access in front.
3. Production waits until three things hold on staging. The synthetic journey is green: the
   `staging-synthetic` check has a ping that is later than the swap. The error watch has been
   quiet for an hour: `staging-errors` is green, and the last run, an hour or more after the swap,
   has a summary that starts `0 APP_ERROR kind=server lines, ` and goes on with the client count and
   `kind=client line` or `kind=client lines` (one that starts `0 new APP_ERROR kind=server lines` is the
   hold after a server error and does not count). On the staging host,
   `tail -n 8 /var/log/makrai/error-watch.log` shows the last run (7.5). And the release's own checks pass.
4. A release that fails on staging does not go to production. Fix it forward, or return staging
   with section 9.

**Rules for every step in sections 8 and 9:**

- **Run Compose from `/srv/makrai/app/docker`, nowhere else.** The running stack's
  project name is `docker` (`docker-nextjs-1`, `docker-postgres-1`,
  `docker-nginx-1`), checked 2026-09-01 against the running containers'
  `com.docker.compose.project` label. The relative `-f docker-compose.prod.yml` and
  `--env-file ../.env` resolve only from `/srv/makrai/app/docker`, and Compose names
  the project after the compose file's directory.
- **`--no-deps` on every `up` and `run`.** A step that names one service touches that
  service only.
- **Git on the checkout runs as `<operator>`, from root's session.**
  `/srv/makrai/app` is owned by that account, and git refuses to run as root there
  (dubious ownership). Use `sudo -u <operator> git -C /srv/makrai/app …`. Never
  `git pull` as root, and never change the checkout's owner to get past the refusal.
- **After a change to `docker/nginx/default.conf`, `docker restart docker-nginx-1`.
  Never `nginx -s reload`.** The file is a single-file bind mount. Git replaces the
  file with a new one, the container keeps the old one, and a reload reads the old
  content and reports success. For the same reason `nginx -t` inside the running
  container tests the old file, not the new one.
- **No migration deploys between 00:00 and 01:10 UTC.** The 01:00 restore test
  compares the restored backup with the live database, and a migration added after
  the 00:00 backup shows up as `MISMATCH migrations`
  ([backup-restore.md](./backup-restore.md), "Deploy window").

Set these once per session:

```bash
cd /srv/makrai/app/docker
C="docker compose --env-file ../.env -f docker-compose.prod.yml"

# Sets KEY=value in .env: replaces the line or appends it, keeps the file's mode,
# opens no editor. For values that are not secret; the image references are not.
set_env() { local k="$1" v="$2" f=/srv/makrai/app/.env
  ( umask 077; V="$v" awk -v k="$k" 'index($0,k"=")==1{print k"="ENVIRON["V"];d=1;next}{print}END{if(!d)print k"="ENVIRON["V"]}' "$f" >"$f.new" ) \
  && cat "$f.new" >"$f" && rm -f "$f.new"; }

# Removes the line KEY=... from .env, in the same way: keeps the file's mode and owner,
# opens no editor, touches no other line. Prints nothing, so it cannot show a value.
unset_env() { local k="$1" f=/srv/makrai/app/.env
  ( umask 077; awk -v k="$k" 'index($0,k"=")!=1' "$f" >"$f.new" ) \
  && cat "$f.new" >"$f" && rm -f "$f.new"; }

# The owner role (`makrai`), read from .env into a variable. Never echoed. 8.5 step 2,
# 8.6 step 5, 9.3 step 5, 9.5, 9.5a and 12.6 use it to run SQL as the owner.
PGU=$(sed -n 's/^POSTGRES_USER=//p' ../.env)
```

### 8.1 Cut the release (before every deploy)

Every deploy needs a release of its own, including one made only so that the server
checkout holds new tracked files: 8.3 moves the checkout to the release tag. The
release workflow builds only when the tag **equals the `version` in `package.json`**
and the tagged commit is **on `main`**, and it never rebuilds a tag that already has
a release.

1. The change's pull request raises `version` in `package.json` and
   `package-lock.json` above the last release:
   `npm version X.Y.Z --no-git-tag-version`.
2. After the merge, **owner approval required:** the owner tags the merged commit and
   pushes the tag, from a clone on their own machine:

   ```bash
   git fetch origin main
   git tag vX.Y.Z <merge commit>
   git push origin vX.Y.Z
   ```

   The repository ruleset `Release tags` lets only a repository administrator create,
   move or delete a `v*` tag, so GitHub refuses this push from any other account.

3. Watch the run for this tag, on the same machine. It must succeed. A tag push
   records the tag as the run's branch, so `--branch vX.Y.Z` selects this tag's run
   and not the previous release's; the loop waits until the run exists:

   ```bash
   ID=
   until [ -n "$ID" ]; do
     ID=$(gh run list -R <owner>/<repo> --workflow release.yml --branch vX.Y.Z --limit 1 --json databaseId --jq '.[0].databaseId // empty')
     [ -n "$ID" ] || sleep 5
   done
   gh run watch "$ID" -R <owner>/<repo> --exit-status
   ```

4. Read the two references this section uses:

   ```bash
   gh release view vX.Y.Z -R <owner>/<repo> --json body --jq .body
   ```

   Two lines, `web: ghcr.io/<owner>/makrai-web@sha256:<64 hex>` and
   `migrator: ghcr.io/<owner>/makrai-migrator@sha256:<64 hex>`.

A run that refuses a tag (not a plain `vX.Y.Z`, not equal to `package.json`, not on
`main`, or already released) has built and published nothing. Correct the cause,
usually a version that was not raised, and tag the corrected version.

**The release cases.** The run repeats every unit and integration test on the tagged commit with
`RELEASE_CANDIDATE=1` (the `candidate` job), and builds nothing when one fails. A failing release case
names something the release still lacks. Supply it, or, where the owner accepts shipping without it,
add a waiver entry the owner records for this release in `docs/releases/release-waivers.json`; both
change the commit, so the corrected version is a new tag. Only the three cases in `WAIVABLE_CASES`
(`__tests__/helpers/releaseWaivers.ts`) can be waived, and an entry counts only when its `release` is the
version being tagged, so write it for the new number. The screen-reader walk needs its own entry in
every release until it is done. When a test failed for a reason outside the
code, such as a download that timed out, run the failed jobs of the same run again:
`gh run rerun "$ID" --failed -R <owner>/<repo>`.

A failure after the tag costs a version number, so run the same cases before step 2, on the commit to
be tagged. First run `node scripts/release/claims-markers.mjs`; if `docs/releases/claims-markers.md`
changed, commit it and merge it, and use that commit. Then the unit cases, with the test database up,
`E2E_DB_CONTAINER` naming its container and `pdftotext` installed (README.md, "Running it locally" and
"Checks"):

```bash
RELEASE_CANDIDATE=1 npx vitest run
```

Then the browser cases that read the same variable, which no workflow runs. They need a production build
(`npm run build`), `AUTH_TRUST_HOST=true` and a database you can discard (README.md, "Checks"):

```bash
CI=1 RELEASE_CANDIDATE=1 npx playwright test --project=chromium --workers=1 e2e/claims-crawl.spec.ts e2e/shell-checks.spec.ts e2e/findings.spec.ts e2e/fup-screens.spec.ts e2e/evidence-block.spec.ts
```

Not run on the host; both run on a workstation. On the build machine on 29 December 2026 the second
command ran on version 0.14.0 with installed Chrome (`E2E_BROWSER_CHANNEL=chrome`): 66 passed in six
minutes.

**After the tag, before the deploy: the image scan.** Start it from the owner's own machine and
wait for the run:

```bash
gh workflow run image-scan.yml -R <owner>/<repo> -f scanners=vuln,secret
```

It scans the two release images and the postgres and nginx images the compose file pins. It fails
on a CRITICAL advisory that has a fix (`--severity CRITICAL --ignore-unfixed --exit-code 1`), on a
secret Trivy rates HIGH or CRITICAL (a second call, with no ignore or allow file:
`--scanners secret --severity HIGH,CRITICAL --exit-code 1`), and on an image that could not be
scanned (`.github/workflows/image-scan.yml`).
A failed run stops the deploy until the owner has read which image and which advisory or secret
(`gh run view <run id> -R <owner>/<repo> --log-failed`) and has decided: move the pin or the
dependency in a new release, or deploy with the finding. The decision and its reason go in the
register. For v0.6.1 the run failed on the nginx image and the owner chose a new release, v0.6.2.
A green run says nothing about advisories below CRITICAL or without a fix. Nor does it say anything
about secrets Trivy rates below HIGH, or about files under paths Trivy's built-in secret rules skip:
`node_modules`, `test`, `examples` and `vendor`. Run it before anything
else is merged to `main`: started this way it reads the compose file's pins from `main`, not from
the tag, and the two release images from the latest release. The same scan also runs every day on
`main` and checks vulnerabilities only. While a vulnerability finding stays, that daily run fails and
its dead-man check alerts. A secret fails only a run started with `scanners=vuln,secret`. If the
owner deploys with one, no daily run fails or alerts for it.

**Before the v0.6.1 tag.** No v0.6.1 tag before the pull request that publishes version 2 of the
legal texts is merged. At v0.6.1 no workflow ran the release-candidate cases, so the tag gate was the
unit run. Whoever prepares the release may run it, on a
checkout of the commit to be tagged; the owner tags (8.1 step 2).

First regenerate the list of claims markers with `node scripts/release/claims-markers.mjs`. The
release-candidate run compares `docs/releases/claims-markers.md` with the tree byte for byte, line
numbers included (`__tests__/lint/live-run-report.test.ts`), and everyday runs do not. If the file
changed, commit it and merge it to main, and make the run on that commit: it is then the commit to
be tagged.

Run it with the test database
up, migrated and provisioned (`CONTRIBUTING.md:11-23`)
and `pdftotext` installed (CI's unit job installs `poppler-utils`, `.github/workflows/ci.yml:224`),
and see it pass first: `RELEASE_CANDIDATE=1 npx vitest run`.

If any test fails, do not tag. A failing release-candidate case names something the release still
lacks. Clear it by supplying what is missing or, where the owner accepts shipping without it, by a
waiver entry the owner records for this release in `docs/releases/release-waivers.json`. A waiver
recorded for an earlier release waives nothing: a waiver counts only when its `release` equals
`package.json`'s version (`__tests__/helpers/releaseWaivers.ts:76`).

For v0.6.1, one case passes on a waiver: the screen-reader walk (NFR-A11Y-07,
`__tests__/lint/screen-reader-walk.test.ts:114-118`; the walk sheet
`docs/accessibility/screen-reader-walk-v0.6.0.md` says "not yet walked"). The owner deferred the
walk for v0.6.1 (register D-301), and the file holds that entry for 0.6.1, with the owner's words.
It is the only entry for 0.6.1: the three entries for 0.6.0 waive nothing in this release.

**v0.6.2.** v0.6.1 was tagged on 12 November 2026 and was not deployed: the image scan run after
its tag failed on the pinned nginx image, which holds a library with a CRITICAL advisory (register
D-339). v0.6.2 is v0.6.1 with the nginx pin moved to an image that holds the fixed library; nothing
in the application changed. The release it replaces on the host is still v0.6.0, so 8.3 steps 6
and 7a move postgres and nginx from v0.6.0's digests. Read 8.6, 9.4, 9.5a and 9.6 with v0.6.2 in
place of v0.6.1: they apply to it unchanged. v0.6.1 is never a deploy or a rollback target. A
rollback of v0.6.2 returns to v0.6.0 (9.1), whose nginx image holds the same unfixed library
(D-339), and a return deploy after 9.6's emergency stop is to v0.6.2 or later. The tag gate is the
same command. The walk is deferred again, by a waiver entry for 0.6.2 with the owner's words
(register D-301); the entries for 0.6.0 and 0.6.1 waive nothing in it.

### 8.2 Pre-check

Run these, read the output, and write down the PREV lines: section 9 returns to them.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://makrai.org/login
sudo -u <operator> git -C /srv/makrai/app status --porcelain
sudo -u <operator> git -C /srv/makrai/app describe --tags --always
grep -E '^(WEB_IMAGE|MIGRATOR_IMAGE)=' ../.env
docker inspect -f '{{.Image}}' docker-nextjs-1
```

On staging, do not run the first line. It names `https://makrai.org`, which from the staging host is production:
it prints production's `200`, a green result about the wrong host. Use `staging.makrai.org` in its place
(`staging.md`, section 5), and run the check in `staging.md`, step 9, for the banner.

`/login` returns `200` and the status prints nothing. The last three lines are PREV:
the tag or commit now checked out, the two references now in `.env`, and the image
ID now running. Before the first release is deployed, `.env` has no image lines and
the host runs an image it built itself; step 0 of 8.3 gives that image a name.

**If the release adds a migration** (the pull request says so):

```bash
tail -n 1 /srv/makrai/restore-test.log | grep -c 'Restore test FAILED'
sudo -u <operator> /usr/local/bin/makrai-backup.sh
tail -n 2 /srv/makrai/backup.log | grep -cE '(watchdog pinged|Backup complete\.)$'
ls -t /srv/makrai/backups/makrai-*.sql.gz.gpg | head -n 1
```

The first prints `0`: a failed restore test stops a schema change. The third prints
`2`: the backup you just took finished and pinged. The live script writes
`Backup complete.` after `watchdog pinged`, so a `tail -n 1` form would always
print `0`. The last prints the name of that backup. **Write it down as BACKUP:** it
is the last copy of the database from before the migrator runs, and 9.3 restores
exactly that file.

### 8.3 Apply

```bash
# 0. The first release only: name the images the host built itself, so that 9.2 and
#    9.3 can return to them. They are local to this host and are in no registry.
docker image tag "$(docker inspect -f '{{.Image}}' docker-nextjs-1)" makrai-nextjs:rollback
docker image tag docker-migrator makrai-migrator:rollback

# 1. The checkout moves to the release tag, as <operator>. Prints vX.Y.Z.
sudo -u <operator> git -C /srv/makrai/app fetch --tags origin
sudo -u <operator> git -C /srv/makrai/app checkout --detach vX.Y.Z
sudo -u <operator> git -C /srv/makrai/app describe --tags --exact-match

# 2. Point .env at the release: the two references from 8.1 step 4.
set_env WEB_IMAGE 'ghcr.io/<owner>/makrai-web@sha256:<64 hex>'
set_env MIGRATOR_IMAGE 'ghcr.io/<owner>/makrai-migrator@sha256:<64 hex>'
grep -cE '^(WEB|MIGRATOR)_IMAGE=ghcr\.io/[a-z0-9-]+/makrai-(web|migrator)@sha256:[0-9a-f]{64}$' ../.env

# 3. Pull. The only step that needs the registry login (section 4.1).
$C pull nextjs migrator

# 4. Only if the release adds a migration: run it while the old app is still serving.
$C --profile tools run --rm --no-deps migrator

# 5. Replace the app, and wait up to 120 seconds for its health check to pass.
$C up -d --no-deps --wait --wait-timeout 120 nextjs

# 6. Another service, other than nginx, whose definition changed in the compose file
#    (postgres on a new digest, say). The diff shows which service block changed.
#    Postgres is down for seconds; its volume stays.
sudo -u <operator> git -C /srv/makrai/app diff <PREV tag> <new tag> -- docker/docker-compose.prod.yml
$C up -d --no-deps <service>

# 7. nginx, if its image digest in the compose file (step 6's diff shows it) or
#    docker/nginx/default.conf changed. This shows whether the file changed; empty
#    output means it did not, and 7b does not apply:
sudo -u <operator> git -C /srv/makrai/app diff --stat <PREV tag> <new tag> -- docker/nginx/default.conf
#
#    Nothing recreates or restarts nginx except the commands below, each
#    chained on a test of the NEW image with the NEW file in a throwaway container,
#    on the stack's network so that `nextjs` resolves. A broken file or image
#    therefore never reaches the running nginx. Never reload (rules above).
#
#    7a. The image digest changed: the recreate picks up the new file too.
docker run --rm --network docker_default \
  -v /srv/makrai/app/docker/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro \
  -v /etc/ssl/makrai:/etc/ssl/makrai:ro \
  "$($C config --images | grep '^nginx:')" nginx -t \
  && $C up -d --no-deps nginx

#    7b. Only the file changed: git replaced it and the container keeps the old one,
#        so it is restarted.
docker run --rm --network docker_default \
  -v /srv/makrai/app/docker/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro \
  -v /etc/ssl/makrai:/etc/ssl/makrai:ro \
  "$($C config --images | grep '^nginx:')" nginx -t \
  && docker restart docker-nginx-1
```

Step 0 names what the last build on this host left: `docker-nextjs-1` runs the web
image, and `docker-migrator` is the name Compose gave the migrator image it built. If
`docker image inspect docker-migrator` fails, the host has no earlier migrator image:
skip that line, and 9.3 then has no migrator to return to for the first release.

The `grep` in step 2 prints `2`: both lines are digest references, not tags. The
migrator prints `All migrations have been successfully applied.` Step 7 prints
`test is successful` before it acts; a failing test leaves the running nginx
untouched, and the cause is in its output. `$C config --images` prints each image
exactly as the compose file pins it (`nginx:1.31-alpine@sha256:…`), so the test runs the
nginx the checked-out file names. `docker_default` is the stack's network because the
project is `docker`; `docker network ls` shows it. Step 5 exits non-zero
if `nextjs` is not healthy within the 120 seconds: roll back (section 9).

A release that carries a content version (9.6 describes one) has one more effect between
steps 4 and 5. The migrator marks the earlier content version as no longer published, and
the app still serving was built for that version, so from the moment step 4 ends until the
swap in step 5 it refuses three actions: saving a decision, withdrawing a decision and
sealing a review. A person who presses Save sees "Not saved. Something went wrong on our side.
Your text is still here. Select Retry." (the words of v0.11.0 to v0.14.0; an app built from the copy
after v0.14.0 says "We could not confirm that this was saved. Your text is still here. Select Retry. It
will not save twice.", `lib/decision/outcome/copy.ts:16`; v0.6.x showed "Not saved: the server had a problem. Your answer
is kept on this device. Retry."). Some pages also fail in that interval: with a 500
`content_not_published` under v0.10.1 and v0.11.0 (the rehearsals of 9.7 and 9.8), and with a 503
under v0.6.0 (9.6). The working report page also answered 500 and only its download 503: seen under
v0.10.1 (9.7) and in 9.8's second window, and expected, not observed, in the interval itself. The project page, the review
page, the review's documents page and the seal page fail for a project that has a sealed review,
and a stage page fails when that stage has one; under v0.10.1 and v0.11.0 so do the question
pages of that stage and the project's working report page (9.7). The
seal page also fails, for a person who can seal, in any project that is not archived. A
question's history still opens. Run step 5 straight after step 4, so that the interval is short.

Each refusal in that interval also writes an error line to the app's log. A refused save,
withdrawal or seal writes one line that holds `"code":"content_not_published"`
(`lib/http/toResponse.ts`, `lib/http/supportReference.ts`); a page that fails writes lines of
its own. The old and the new container write under the same log name, and the post-check (8.4)
counts the error lines of the last 10 minutes, so after such a release its third line prints
more than `0` when someone saved, withdrew or sealed, or opened one of those pages, in the
interval. That alone is not a failed deploy: 8.4 says how to tell the two apart.

If step 3 fails (an expired credential, a mistyped digest), the running stack has not
changed. Fix the cause and repeat step 3, or put the checkout and `.env` back to PREV
with the first three commands of 9.2: the `checkout --detach`, `set_env WEB_IMAGE` and
`set_env MIGRATOR_IMAGE`. Do not leave `.env` pointing at images the host has not
pulled.

### 8.4 Post-check

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://makrai.org/login
$C ps
journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since -10min -p err -o cat | grep -vE '^[{]"timestamp":"[^"]*","level":"warn","event":"[A-Z_]+",' | wc -l
[ "$(docker inspect -f '{{.Config.Image}}' docker-nextjs-1)" = "$(sed -n 's/^WEB_IMAGE=//p' ../.env)" ] && echo SAME || echo DIFFERENT
[ "$(docker inspect -f '{{ index .Config.Labels "org.opencontainers.image.version" }}' docker-nextjs-1)" = "$(sudo -u <operator> git -C /srv/makrai/app describe --tags --exact-match | sed 's/^v//')" ] && echo SAME || echo DIFFERENT
```

Expect `200`; every service `Up` and `nextjs` `healthy`; `0`; and `SAME` twice. The
first `SAME` says the container runs the image `.env` names. The second says that
image is the release the checkout is on: `release.yml` labels every image with the
version it was built for, and the checkout's tag is read as `<operator>`. Anything
else is a failed deploy: roll back (section 9) and look at the logs afterwards.
The one expected exception is `makrai-nextjs:rollback`, which the host built and
which carries no version label: after a rollback to it the second line prints
`DIFFERENT`, and that is correct.

On staging, do not run the first line. It names `https://makrai.org`, which from the staging host is
production: it prints production's `200`, a green result about the wrong host. Use `staging.makrai.org` in
its place (`staging.md`, section 5), and run the check in `staging.md`, step 9, which expects `200` and the
staging banner's text and goes through Access with a service token.

The third line counts the app's error lines and leaves out its audit warnings. Docker's
journald driver records every line a container writes to its error stream at priority `err`
(`daemon/logger/journald/journald.go` in Docker's source; read there, not observed on the host), and
the app writes its audit warnings to that stream with `console.warn` (`lib/security-logger.ts:94-95`):
one line each, beginning `{"timestamp":"…","level":"warn","event":"…",`. Inviting a member or an
administrator's correction writes one; so do a failed or locked sign-in, a rate limit and a
refused password change, which anyone on the internet can cause. So this count does not show
whether signing in works. Signing in does: yours, as 8.6 step 4 has you do for v0.6.1, or the
next hourly synthetic journey. The `grep` drops those lines,
only where the line starts with that form, and counts every other line, so an audit line at
level `error` still counts, and so does a warning the app writes as plain text. A failing page
writes several lines: a first line beginning `⨯`, then its stack and fields; a failed render also prints `APP_ERROR kind=server` lines, which are the same failures, not new ones. A browser report (`kind=client`) is printed at priority info, so the count above never holds one (Docker records the output stream at that priority; read in its source, not observed on the host).

Lines that show `[auth][error]`, `[auth][cause]` or `[auth][details]` (in red in the
count's output: each starts with a colour code there, so a search for a line beginning `[auth]`
may find nothing), with stack lines between
them, are written by the sign-in library when a browser sends a session cookie the app cannot
read. They count. A few from one request are a stale or made-up cookie, not a failed deploy; one
for every signed-in person means the app cannot read any session, and is. Their form is read from
the library's logger (`node_modules/@auth/core/lib/utils/logger.js`); they were not seen from the
running app in the rehearsal.

A second expected exception, only for a release that carries a content version (8.3): the
third line may print more than `0`. Do not roll back on that count alone. Print the error
lines with their times, and the time the new container started with its restart count, all
in UTC:

```bash
journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since -10min -p err -o short-iso-precise --utc | grep -vE '^[^]]*\]: [{]"timestamp":"[^"]*","level":"warn","event":"[A-Z_]+",'
docker inspect -f '{{.State.StartedAt}} restarts={{.RestartCount}}' docker-nextjs-1
```

The second line must end in `restarts=0`; any other count is a failed deploy, as above. A
line stamped before the start time that holds `"code":"content_not_published"` was written by
the old app while it refused in the interval between 8.3 steps 4 and 5, and is expected. Any
other line stamped before the start time was also written by the old app (a failing page in
that interval, or something from before step 4): read it before you decide, and do not count
it as expected if it holds another `"code"`. A line stamped at or after the start time was
written by the new app: that is a failed deploy, as above, except for the few sign-in library
lines described above. The first line leaves out the audit warnings, as the count does, so an
invitation or an administrator's action in those ten minutes does not show here; it finds them
right after the journal's own prefix, which ends at the first `]: ` of the line. Read the listing knowing that a failed render also prints `APP_ERROR kind=server` lines, which are the same failures, not new ones. The two commands were run on a workstation to check that their times can be
compared; they have not been run on the host after a content release. The `grep` was run on the
app's error lines captured with `docker logs` in the local rehearsal of 12 November 2026, not
read from a journal: it kept the old app's one `content_not_published` line, dropped the new
app's three audit warnings, and kept an error line and a failing page's lines added by hand.

### 8.5 v0.6.0: the owner's steps

v0.6.0 is deployed. For v0.6.1, follow 8.6.

Every step here is the owner's, in the owner's own session (12.1), in a terminal outside any AI
session. No output of the host is pasted into an AI session (NFR-SEC-17). Run the "Set these once
per session" block of section 8 first: this section uses `$C`, `$PGU` and `unset_env` from it.

These are the steps of the v0.6.0 release, in order, with their commands. Where a step says to run
8.2, 8.3 or 8.4, it means that section as written, with the differences the step names. Each
"estimate" is the plan's judgment of the minutes; V-prog replaces it with the timing of the
rehearsal on a local copy with the release images. Steps 5 to 13 come to about 2 hours 40 minutes
of the 3-hour window, 18:00 to 21:00.

**Before the deploy day**

**Step 1.** Verify the Resend sending domain `makrai.org` in the Resend dashboard (A-4, K-8). It
must show as verified. Until it does, invitations and reminders reach only the address that owns
the API key (see the note beside `EMAIL_FROM_ADDRESS` in section 4); the in-app lists and the copy
link keep working. No command.

**Step 2.** Take the read-only counts that decide whether the deploy goes ahead: the real
projects, assessments and evidence outside the synthetic organisation (A-6), and the accounts that
hold the platform role admin (the first migration of step 7 stops when there is more than one).
They read numbers and no row; run them from `/srv/makrai/app/docker`:

```bash
SLUG=$(sed -n 's/^SYNTHETIC_ORG_SLUG=//p' ../.env)
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "slug=$SLUG" <<'SQL'
select (select count(*) from projects p join organizations o on o.id = p."orgId" where o.slug <> :'slug'),
       (select count(*) from assessments a join organizations o on o.id = a."orgId" where o.slug <> :'slug'),
       (select count(*) from evidence e join organizations o on o.id = e."orgId" where o.slug <> :'slug');
select count(*) from users where role = 'admin';
SQL
```

Expect two lines: `0|0|0` (projects, assessments and evidence, in that order), then `1` (the one
platform administrator). Anything else is a stop, as a count above zero is: an error message, no
output, or a different number. If `.env` holds no `SYNTHETIC_ORG_SLUG`, the first count covers
every organisation, so a non-zero result stops the deploy whatever the cause. A count above zero
stops the deploy and comes back to the owner as a decision: no export command is built, and v0.5.0
ratings are not converted into decisions (SRS 11.3). More than one administrator is corrected on
v0.5.0 before the deploy day: step 7 names the correction, and the rehearsal confirms the screen.
The same two counts are the pre-check for the owner check of step 7. The owner runs the count outside any AI session and tells the release team only
their own decision, "I proceed with the deploy" or "I stop", never a number or whether it is zero;
the numbers, and anything about the rows, stay out of any AI session (NFR-PRIV-05).

**Step 3.** Confirm the legal text files to be published (A-1): one file per kind and version,
each with its header (SRS 6.7). Each must hold the wording legal supplied, say version 1, and say
whether acceptance is required. No command.

**Step 4.** Check the Cloudflare zone for rate-limiting or bot rules on `/api/auth` (NFR-SEC-06),
in the Cloudflare dashboard. v0.6.0 limits sign-in per account only, and removes the per-address
limit at nginx and in the application (ADR-0019); a Cloudflare rule per address would bring it
back at the edge. Write down every rule whose expression covers `/api/auth`. What to do with such a
rule is the owner's decision.

Every new secret and outside-account action also comes before the deploy day:

**Step 4a.** Create the healthchecks check for the reminder job (NFR-OBS-02), in the monitoring
service, in your own browser: name `makrai-reminders`, schedule Cron `20 * * * *`, time zone UTC,
grace time 2 hours, so that a run that does not happen for 3 hours alerts. Keep its ping address
(`https://hc-ping.com/` and 36 characters) in the password manager: it is a secret, it goes into
the server `.env` in step 8 at a hidden prompt, and it is never pasted into an AI session. The
cron line that pings it is installed in step 12.

**Step 4b.** Generate the reminder-job token on the host and put it in the server `.env`, never in
an AI session (ADR-0014, NFR-SEC-14). The token is made and appended in one command, so it is never
displayed, typed or pasted, and the check counts the line without printing it. The first line adds
a newline to `.env` only if its last line lacks one, so that the token cannot be glued to it. The
second makes the token under `umask 077` in a subshell, so that the setting ends with the line and
does not change the files that later commands of the same session write:

```bash
[ "$(tail -c1 /srv/makrai/app/.env | wc -l)" = 1 ] || echo >> /srv/makrai/app/.env
( umask 077; printf 'REMINDER_JOB_TOKEN=%s\n' "$(openssl rand -hex 32)" >> /srv/makrai/app/.env )
grep -c '^REMINDER_JOB_TOKEN=[0-9a-f]\{64\}$' /srv/makrai/app/.env
```

The last line prints `1` and nothing else. Hex, as section 4 does for the identity lane's password,
and the reminder route accepts exactly 64 lowercase hex characters. Run these lines once. `2` means
they ran twice. `0` means no valid token line was written, most likely because `openssl` failed and
left a bare `REMINDER_JOB_TOKEN=` line. For either, run `unset_env REMINDER_JOB_TOKEN`, then the
lines again, and do not go on until the check prints `1`. A v0.5.0 container does not read this key,
so adding it early changes nothing that runs today.

**Step 4c.** Confirm auto-renew and the registrar lock on `makrai.org` at the registrar, and note
the renewal date. No command.

**Step 4d.** Name the monitored MAK-AI address that the Help and contact page gives (UX-03), and
tell the release team before the deploy day. It is a public address, not a secret.

**Deploy day, by 14:00**

**Step 4f.** Estimate: 13:30 to 14:00, at the latest at the 17:00 cut-off. Once the candidate has
passed the full live run, and its CI run on `release/0.6.0` shows the `verify` job within 15 minutes
and the `test-e2e` job within 30 minutes (NFR-MNT-02; the release notes record the two times),
merge `release/0.6.0` into `main`. The candidate's `package.json` already says `0.6.0`; the release
workflow refuses a tag that differs (8.1). **Owner approval required:** then tag the merged commit
and push the tag from a clone on your own machine, which is 8.1 step 2 with `0.6.0`:

```bash
git fetch origin main
git tag v0.6.0 <merge commit>
git push origin v0.6.0
```

Watch the run, and read the two image references, as 8.1 steps 3 and 4 say. The run must succeed
before the evening window.

**Deploy-day evening, in the working window 18:00 to 21:00**

**Step 5.** Run the pre-check, 8.2, including the block for a release that adds a migration (this
one does): write down the PREV lines, check that the last restore test did not fail, take the
backup, and write down BACKUP. Estimate: about 10 minutes. Rehearsed on 6 Nov 2026 on a local copy, from the v0.5.0
images on a v0.5.0-shaped database (`scripts/live-run/v050-shape.sql`): the commands and the backup ran in under 1
minute of machine time; the estimate stays for reading and writing down.

**Step 6.** Pause the hourly synthetic journey, whose old steps fail against v0.6.0, without
editing the committed crontab: save root's crontab, comment out the 7-past line in the live one,
and check that exactly one line is commented. Estimate: about 2 minutes.

```bash
install -d -m 0700 /root/makrai-stage
test -s /root/makrai-stage/crontab.root.v060-pause || { crontab -l > /root/makrai-stage/crontab.root.v060-pause.tmp && mv /root/makrai-stage/crontab.root.v060-pause.tmp /root/makrai-stage/crontab.root.v060-pause; }
sed 's|^7 \* \* \* \* /usr/local/sbin/makrai-synthetic.sh|#v060-pause 7 * * * * /usr/local/sbin/makrai-synthetic.sh|' /root/makrai-stage/crontab.root.v060-pause > /root/makrai-stage/crontab.root.v060-paused
[ "$(grep -c '^#v060-pause ' /root/makrai-stage/crontab.root.v060-paused)" = 1 ] && crontab /root/makrai-stage/crontab.root.v060-paused
crontab -l | grep -c '^#v060-pause '
```

The last line prints `1`. If it prints anything else, root's crontab has not been changed by this
step (the paused copy is installed only when it holds exactly one commented line): find the cause
before going on. Then pause the `makrai-synthetic` check in the healthchecks dashboard, so that the
silence is not an alert. The saved copy is root's crontab exactly as it was. It is written through a
temporary file and only if it is absent or empty, so a failed `crontab -l` leaves no saved file, and
running step 6 again never saves the paused crontab over the original. Step 11 puts the original
back, and every restore line in this runbook runs only if the saved file is not empty.

**Step 7.** Apply the release, 8.3 steps 1 to 7 in order; step 0 only if 8.2 showed no image lines
in `.env`. This release adds migrations, so step 4 runs. Its first file stops before changing
anything if more than one account holds the platform role admin; otherwise it removes the platform
administrator's membership and archives the seeded organisation, or stops naming an organisation
that has a project (FR-ORG-04). Time the container swap (NFR-AVL-02) by running 8.3 step 5 as:

```bash
time $C up -d --no-deps --wait --wait-timeout 120 nextjs
```

Write down the `real` time. nginx's configuration changes in this release (NFR-SEC-06, NFR-SEC-13,
NFR-OBS-01), so step 7 applies: 7a if the nginx image digest changed, 7b if only the file did, each
after its own `nginx -t`. Estimate: about 25 minutes for the step. Rehearsed on 6 Nov 2026 on a local copy, from
the v0.5.0 images to the release's, through nginx with a probe of `/api/health` every second: the migrator applied the
15 migrations of v0.6.0, the owner check first (it removed the platform administrator's membership and archived the
seeded organisation), in 2 seconds; the timed swap printed `real 0m5.844s`, with one failed probe (a 502, 1 second)
while the container was replaced; 7b's nginx restart cost none; the step's commands took 9 seconds (NFR-AVL-02's 300
seconds).

If the migrator stops on the owner check, it ends with an error and nothing of v0.6.0 is applied.
The check has two messages, both beginning `v0.6.0 step 0:`. One names an organisation that has no
owner once the platform administrator's membership is removed, and has a project. The other says
`N accounts hold the platform role admin`. Prisma then records that migration as failed and refuses
later runs until it is resolved. Seen in the rehearsal of 6 Nov 2026, on a copy of the v0.5.0-shaped database with a
project in the seeded organisation: the first run stopped with `Error: P3018` and the organisation message, and no
`20261030` migration had finished; a second run refused with `Error: P3009`; once the organisation had an owner again
(simulated by archiving it in the copy), the `migrate resolve` line below printed `Migration
20261030000000_v060_00_owner_check marked as rolled back.` and the next run applied the 15 v0.6.0 migrations (37
recorded). Do not run 8.3 step 5:
the v0.5.0 app keeps serving, and the correction is made on v0.5.0, where nothing of v0.6.0 has run:

- For the organisation message, promote an existing member of that organisation, who is not the
  platform administrator, to owner on its members page. If it has no other member, stop the
  release: it is a real organisation, and what to do is the owner's decision under step 2
  (OD-15 (a)). The rehearsal confirms that the members page of v0.5.0 allows the promotion.
- For the administrator message, on the Admin > Users page of v0.5.0 (`/admin/users`), signed in as
  the administrator who keeps the role, set the role of all but one of those accounts to assessor,
  as the message says; the owner chooses which one keeps the role. The rehearsal confirms that this
  page allows it.

Never delete a project or edit rows by hand, for either message.

If the correction cannot be made in this window, go back first, in this order. Undo step 6; the
files are removed only after the restore has worked:

```bash
[ -s /root/makrai-stage/crontab.root.v060-pause ] && crontab /root/makrai-stage/crontab.root.v060-pause && rm -f /root/makrai-stage/crontab.root.v060-pause /root/makrai-stage/crontab.root.v060-paused
crontab -l | grep -c '^#v060-pause '
```

The last line must print `0`. The restore line does nothing, and prints nothing, when the saved
file is empty or missing, so anything else is a stop before you resume the check. When it prints
`0`, resume the `makrai-synthetic` check. Then put the checkout and `.env` back to PREV with the
first three commands of 9.2 (the `checkout --detach`, `set_env WEB_IMAGE` and
`set_env MIGRATOR_IMAGE`), as 8.3 says for a failed step 3, and run the post-check of 8.4: the line
that compares the running image with `.env` must print SAME. If it prints DIFFERENT, run the two
`set_env` lines of 9.2 again with the PREV references written down in 8.2 (the value without its
`WEB_IMAGE=` or `MIGRATOR_IMAGE=` prefix), and repeat the check. If it still prints DIFFERENT after
the second try, stop: v0.5.0 keeps serving, run 9.2 in full, and do not start step 5 again until the
cause is found; compare by eye `docker inspect -f '{{.Config.Image}}' docker-nextjs-1` with the
`WEB_IMAGE` line of `.env` (image references, not secrets). Do not leave the window until it prints
SAME or you have run 9.2 in full. Without that, the checkout and `.env` name v0.6.0 while
the v0.5.0 container serves, the next evening's 8.2 records v0.6.0 as PREV, and a later rollback
returns to v0.6.0. Start again at step 5 on a later evening. There, once the cause is corrected,
run the line below after 8.3 step 3 and before 8.3 step 4, because the failed row is still
recorded. Then run the backup lines of 8.2 again and write the new file down as BACKUP, still
before 8.3 step 4: the BACKUP taken at step 5 holds that failed `_prisma_migrations` row, and a 9.3
restore of it would stop on Prisma's refusal (P3009) of a history with a failed migration.

When the cause is corrected, record the migration as rolled back, inside the migrator image, which
carries the Prisma command (the `migrator` stage of `docker/Dockerfile`):

```bash
$C --profile tools run --rm --no-deps migrator npx prisma migrate resolve --rolled-back 20261030000000_v060_00_owner_check
```

Then run 8.3 step 4 again. The command names only this migration; never resolve another one.

A migrator error that is not the owner check is not covered by this recovery: earlier v0.6.0 files
may have been applied. Do not run 8.3 step 5. Never resolve a file other than the owner check. Run
the first three commands of 9.2, so that the checkout and `.env` are PREV's again (the container
never changed). Then do 9.3 with BACKUP, which also restores the migration history, so that no
failed row remains. Diagnose the cause on the rehearsal copy and fix it in a v0.6.x. The v0.5.0
writes since BACKUP are lost, which the rollback rule of 9.5 accepts before the first real v1
record. The synthetic journey is handled as 9.5 says.

**Step 8.** Environment. Estimate: about 10 minutes (rehearsed 6 Nov 2026 from v0.5.0, without the hidden-prompt
address: the commands ran in 1 second). Remove the retired organisation limit (FR-OPS-03) and
check that it is gone:

```bash
unset_env ORG_LIMIT_PER_USER
grep -cE '^ORG_LIMIT_PER_USER=' ../.env
```

The last line prints `0` (and exits 1, which is how `grep` reports no match). Check that the token
of step 4b is still there, then add the dead-man check's address from step 4a at a hidden prompt,
which shows nothing as you paste it from the password manager:

```bash
grep -c '^REMINDER_JOB_TOKEN=[0-9a-f]\{64\}$' /srv/makrai/app/.env
unset_env HC_REMINDER_PING_URL
[ "$(tail -c1 /srv/makrai/app/.env | wc -l)" = 1 ] || echo >> /srv/makrai/app/.env
read -rs -p 'HC_REMINDER_PING_URL: ' V && echo && ( umask 077; printf 'HC_REMINDER_PING_URL=%s\n' "$V" >> /srv/makrai/app/.env ); unset V
grep -cE '^HC_REMINDER_PING_URL=https://hc-ping\.com/[0-9a-f-]{36}$' /srv/makrai/app/.env
```

Both checks print `1`. If the second prints `0`, the paste was not an address of that form: run the
last four lines again. They remove an earlier line first, so a second run leaves one line. Then
recreate the app so that the container reads the new environment:

```bash
$C up -d --no-deps --wait --wait-timeout 120 nextjs
```

Two optional storage-cap settings exist (NFR-REL-09): `MAKRAI_ORG_STORAGE_CAP_BYTES` (default
1073741824) and `MAKRAI_ACCOUNT_UPLOAD_BYTES_PER_DAY` (default 209715200). Leave them unset to keep
the defaults.

**Step 9.** Run the post-check, 8.4: the sign-in page answers 200, every service is up, the error
count is 0, and the image and version match (`SAME` twice). Estimate: about 10 minutes (rehearsed 6 Nov 2026 from
v0.5.0: under 1 minute; the second `SAME` needs the version label that `release.yml` adds, which a locally built image
lacks).

**Step 10.** Sign in as the platform administrator and accept the three texts (FR-ACC-04). Then,
on S-23 and S-24, record the agreement version for the existing organisations (FR-ORG-06). Estimate:
about 10 minutes.

**Step 11.** Synthetic monitor (FR-OPS-01, NFR-AVL-03). Estimate: about 25 minutes. Sign in as the
synthetic account, accept the three texts, create the synthetic project and its first decision, and
note the project id, the stage and the question id. Fill in that decision's written reason (the
free text, not only the reason code), who decided and the date, and do not withdraw it: the journey
saves the decision again each hour, and it stops with `reason=not_saveable` when the decision is
withdrawn or has no written reason, decider or date (`scripts/synthetic-journey.mjs`, `nextSave`). A
reason erased later on request has the same effect. To repair it, save a new version of the decision
with the missing field filled in. Seen on staging on 2026-12-18: a first decision saved without a
written reason made the journey stop at `not_saveable`, and once it was saved again with one the
next run passed. Where the question asks for boxes under "Yes" or "Partly", as most checks do from
content 5.4.0 on, fill them in once: the journey sends back what the answer holds, so each hourly
save covers them. Record no decision about this question (an accepted risk, a waiver or an
exception): it can make every later save fail. Then put root's crontab back exactly as step 6 saved it, which is what Pre-check A of the synthetic install compares by hash (`ops/host/README.md`,
"Hourly synthetic journey (Task 20b)"). Run the restore and the install chain together, outside
the minutes :05 to :12: the restore brings the old 7-past line back, and until the new script is
installed that line would run the old journey against v0.6.0 and send `/fail`.

```bash
[ -s /root/makrai-stage/crontab.root.v060-pause ] && crontab /root/makrai-stage/crontab.root.v060-pause
```

Install the new journey script by the staged-hash procedure of that section, with the three new
keys `SYNTHETIC_PROJECT_ID`, `SYNTHETIC_STAGE` and `SYNTHETIC_QUESTION_ID` in the server `.env`
and `SYNTHETIC_ASSESSMENT_ID` removed, and run it once by hand. When the install chain has run and
the hand run has passed, remove the saved copy and resume the `makrai-synthetic` check in the
dashboard:

```bash
rm -f /root/makrai-stage/crontab.root.v060-pause
rm -f /root/makrai-stage/crontab.root.v060-paused
```

If the install or the hand run fails, pause the journey again with the lines of step 6 (the saved
copy is still there), leave the check paused, and write down that it is paused. Resuming it is a
step of the next attempt.

**Step 11a.** The owner steps of v0.5.1, which v0.6.0 carries. Estimate: about 15 minutes. Finish
the synthetic check's move to host cron: the four items under "The check" in `ops/host/README.md`,
"Hourly synthetic journey (Task 20b)" (delete the old `makrai-synthetic` check, delete the GitHub
secret `HC_SYNTHETIC_PING_URL`, rename `makrai-synthetic-host` to `makrai-synthetic` with Cron
`7 * * * *`, UTC, grace 30 minutes, and check that GitHub has stopped running the schedule). Then
install the secret-rotation script as "Installing it" in "Rotating the production secrets (Task 24)"
says.

**Step 12.** Install the reminder job's wrapper, `makrai-reminders.sh`, with its cron line and dead-man
ping, the updated restore test and, if FR-REV-07 is kept, the audit-ship filter, each by the
staged-hash procedure of `ops/host/README.md` ("Installing from the checkout" and the install map
rows). Then run the reminder job once by hand and read its exit status, which must be `0`. Estimate:
about 30 minutes.

```bash
sudo -u <operator> /usr/local/bin/makrai-reminders.sh; echo "exit=$?"
```

**Step 13.** Smoke test in the synthetic organisation: open a stage review, seal it, generate a
mitigation plan, download it on a phone on mobile data and check that S-18 shows the same SHA-256,
then withdraw the document and check that S-18 reads "withdrawn". Estimate: about 20 minutes.

**The next morning**

**Step 14.** In your own terminal, read the restore-test line from 01:00 UTC, and read the other
alerts (NFR-OBS-03). The line must be today's (the UTC date of the 01:00 run) and a pass:

```bash
tail -n 1 /srv/makrai/restore-test.log | grep -c "^\[$(date +%F)T.*Restore test PASSED"
```

It prints `1`. A pass counts as one that included the seal check only if step 12 installed the
updated restore test, because the earlier script wrote the same `Restore test PASSED` line; the
section of `ops/host/README.md` that installs the updated script names the line that shows the seal
check ran. `0` means no pass today: read the line itself, in your own terminal, before anything else.

Keep the previous images until the next release passes its post-check: no `docker image prune`
before then (section 9).

### 8.6 v0.6.1: the owner's steps

The release-candidate run (8.1) may be done by whoever prepares the release; the tag needs the
owner's approval (8.1 step 2). Every step on the host and every sign-in on production is the
owner's, in the owner's own session (12.1), in a terminal and a browser outside any AI session. No
output of the host is pasted into an AI session (NFR-SEC-17). Before 8.2, on the host, run the
"Set these once per session" block of section 8. 8.2 to 8.4 use its `cd` (for `../.env`), `$C`
and `set_env`. Step 5 of the list below also uses `$PGU`. Nothing here uses `unset_env`. Deploy v0.6.1 with
8.1 to 8.4 as written, plus the steps below, in this order. 8.5 was v0.6.0's list and is not
repeated. This release carries two database migrations
(`prisma/migrations/20261112000000_v061_organisation_legal_name` and
`prisma/migrations/20261112010000_content_5_1_0`), so 8.2's backup and 8.3 step 4 (the migrator)
apply to it. The second registers content 5.1.0: from the end of 8.3 step 4 until the swap in
8.3 step 5 the old app refuses saves, withdrawals and seals, as 8.3 says, and 9.6 says what that
means for a rollback.

1. **Before the tag (8.1).** Run the release-candidate unit cases as the paragraph "Before the v0.6.1 tag"
   in 8.1 says, and see it pass. The always-on cases check that the three accepted texts are at
   version 2 and the organisation agreement is retired at version 1
   (`__tests__/unit/legal-texts.test.ts:82-108`). The release-candidate cases add that no current
   text holds placeholder text, an unresolved field, or a claim of review by a lawyer (`:184-210`).
   What to do when any case fails is in the 8.1 paragraph.
2. **Before 8.3, and until the post-check has passed: create no organisation.** The window runs from
   the migrator (8.3 step 4) until the post-check (8.4) has passed. A create sent to the old image
   and sent again after the swap is refused, or creates a second organisation. What a person at the
   screen meets: a page loaded before the swap is refused with 422, because it sends no legal name
   (`lib/data/admin.ts:221,226`). A page reloaded and sent again gets a new request id
   (`lib/client/retrySafeWrite.ts:39`, `components/admin/CreateOrganisationForm.tsx:224`) and is
   refused as `slug_taken` against the organisation the old image made
   (`prisma/migrations/20261112000000_v061_organisation_legal_name/migration.sql:86`), or, for a name
   with no letter a to z and no digit 0 to 9 once accents are removed (é counts as e; a name written only
   in Amharic, Arabic, Cyrillic or Chinese, or only in letters such as ø that have no plain form,
   has none), `deriveSlug` returns an empty string (`lib/data/preauth.ts:195-202`), the route picks
   a random slug (`app/api/admin/organisations/route.ts:40`) and a second organisation is created.
   Read from the code, not rehearsed. If a create was sent in the window, check the organisation
   list (S-23) for the name before trying again. The old create-organisation function stays
   callable until the later contract migration (`migration.sql:3-7`).
3. **8.2, 8.3 and 8.4 as written.** When it worked, the post-check prints `200`, every service is up,
   `0` (or only the lines 8.4's second exception calls expected), and `SAME` twice.
4. **After the post-check, once: accept the three version-2 texts.** In the owner's own browser, sign
   in on production as the platform administrator and then as the synthetic account, and accept the
   three texts each time. The synthetic account's password comes from wherever the owner keeps it. No
   AI session types a production password. When it worked, the synthetic account lands on its
   organisation's dashboard after it accepts (`app/(gate)/page.tsx:59-60` sends an account that has an
   organisation to `/orgs/<slug>/dashboard`), and the platform administrator lands on the list of
   organisations (S-23), which is the administrator's home (`app/(gate)/page.tsx:47`). Neither is sent back
   to where it was (`components/legal/RecordAcceptances.tsx:41`). Until the synthetic account has accepted, the hourly
   synthetic journey is refused with 403 and shows red: its read of the decision fails on any status
   other than 200 (`scripts/synthetic-journey.mjs:228-230`), and the 403 is the acceptance gate
   (`lib/auth/identity.ts:321-325`, `lib/http/errors.ts:64-67`). Do it before the next hourly run, or
   expect one red run.
5. **Then tell every account holder what changed, once.** The terms (section 17) and the privacy
   notice (section 13) both say MAK-AI will tell people what changed when it asks them to accept a
   new version, and the acceptance screen shows no summary. So on the deploy day the owner emails
   the text of `docs/releases/v0.6.1-legal-changes.md` to every person who already has an account.
   Nothing in the platform sends this message. The owner sends it from the owner's own mailbox.
   Send each address its own message, or put all of them in Bcc. Never put them in To or Cc:
   account holders in different organisations must not see each other's addresses.
   To get the addresses, run this read-only statement on the host, with the session block's `$PGU`.
   It skips accounts that were deleted, which are the ones whose address was replaced by
   `deleted-<id>@invalid` (`lib/data/identity.ts:392`):

   ```bash
   $C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 <<'SQL'
   select email from users where email not like 'deleted-%@invalid' order by email;
   SQL
   ```

   It prints one address per line. The list stays in the owner's terminal and is not pasted into any
   AI session (NFR-SEC-17). The synthetic account's address and the platform administrator's own address are on the list and
   need no message. When
   it worked, one message has gone to each other address. The statement was run on a local database
   only.
6. **Then record legal names.** As the platform administrator, on S-23, find each organisation
   flagged "Legal name not recorded" (FR-ORG-06), open it (S-24) and use its legal-name form. When it
   worked, the flag is gone from that organisation's row.

---

## 9. Rollback Procedure

Rolling back is a deploy of the previous release. It needs no new release and no
build: the previous images are in the registry and, until someone prunes them, on
this host. Do not run `docker image prune` until the release after has passed its
post-check. The rules in section 8 apply, and so do `$C` and `set_env`.

### 9.1 Find the release to return to

The PREV lines recorded in 8.2 are the answer. If they are lost, the previous
release's body has the same two references:

```bash
gh release list -R <owner>/<repo> --limit 5
gh release view vA.B.C -R <owner>/<repo> --json body --jq .body
```

A release that was tagged and never deployed (v0.6.1) is not a release to return to: PREV is the
release the host last ran, which 8.2 recorded.

### 9.2 Roll the app back

```bash
# The checkout goes back to PREV's tag, as <operator>.
sudo -u <operator> git -C /srv/makrai/app checkout --detach vA.B.C

# .env goes back to PREV's references.
set_env WEB_IMAGE 'ghcr.io/<owner>/makrai-web@sha256:<64 hex>'
set_env MIGRATOR_IMAGE 'ghcr.io/<owner>/makrai-migrator@sha256:<64 hex>'

# Only if the web image is no longer on this host. Never for makrai-nextjs:rollback,
# which is local and in no registry.
$C pull nextjs

$C up -d --no-deps --wait --wait-timeout 120 nextjs

# Did the release you are leaving change another service? Compare the two tags'
# docker/ directories, then the compose file itself, which shows which service block
# changed. vX.Y.Z is the release you are rolling back from.
sudo -u <operator> git -C /srv/makrai/app diff --stat vA.B.C vX.Y.Z -- docker/
sudo -u <operator> git -C /srv/makrai/app diff vA.B.C vX.Y.Z -- docker/docker-compose.prod.yml

# For each service whose definition differs there, other than nginx (a postgres on
# another digest, say; 8.3 step 6 recreated it), recreate it from the checkout you
# are on.
$C up -d --no-deps <service>

# nginx, if its image digest or docker/nginx/default.conf differs: the tested steps of
# 8.3 step 7, now with the old image and the old file.
# The image digest differs: the recreate picks up the old file too.
docker run --rm --network docker_default \
  -v /srv/makrai/app/docker/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro \
  -v /etc/ssl/makrai:/etc/ssl/makrai:ro \
  "$($C config --images | grep '^nginx:')" nginx -t \
  && $C up -d --no-deps nginx
# Only the file differs: restart.
docker run --rm --network docker_default \
  -v /srv/makrai/app/docker/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro \
  -v /etc/ssl/makrai:/etc/ssl/makrai:ro \
  "$($C config --images | grep '^nginx:')" nginx -t \
  && docker restart docker-nginx-1
```

**The first release has no earlier release to return to.** Do not check out the
earlier commit: its compose file builds on the host and ignores `WEB_IMAGE`. Leave
the checkout on the release tag, set `WEB_IMAGE=makrai-nextjs:rollback` (the image
8.3 step 0 named), and run only the `$C up -d --no-deps --wait --wait-timeout 120 nextjs`
line; the rest of the block does not apply, because the checkout has not moved.
`MIGRATOR_IMAGE` still needs a value, because Compose reads the whole file: leave it on
the release's migrator, which an app rollback does not run.

### 9.3 Roll back the database (if migrations were applied)

Only when the release's migrations must be undone, and it is destructive: the restore
replaces the database with a copy from the past, and **every write since that copy was
taken is lost for good**. Do 9.2 first, so that the checkout and `.env` are PREV's.

1. Take a fresh backup of the current state, as [backup-restore.md](./backup-restore.md)
   section 4 opens by saying, so that the restore can itself be undone:

   ```bash
   sudo -u <operator> /usr/local/bin/makrai-backup.sh
   ```

2. Restore **BACKUP**, the file 8.2 wrote down: the backup taken before the migrator
   ran. Not simply the newest. The 00:00 backup after the migration, and the fresh one
   from step 1, already contain it, and restoring either undoes nothing.
3. **Before** backup-restore.md section 4.4, which runs the migrator, point
   `MIGRATOR_IMAGE` at the previous release's migrator. For the first release that is
   the image the host built, `makrai-migrator:rollback` (8.3 step 0):

   ```bash
   set_env MIGRATOR_IMAGE 'ghcr.io/<owner>/makrai-migrator@sha256:<64 hex>'   # or makrai-migrator:rollback
   $C pull migrator                                                            # not for makrai-migrator:rollback
   ```

4. Follow backup-restore.md section 4 in order, naming BACKUP in 4.3. Read it as it is in the release
   you are leaving: 9.2 has put PREV's copy on the host, which may lack a step. Its 4.1a saves the list of
   erasures before the database is dropped, its 4.4 then runs PREV's migrator against the
   restored database, and its 4.4b repeats the erasures that BACKUP does not have. Its 4.1b and 4.4c do
   the same for the accounts, memberships, roles and invitations that ended since BACKUP was taken, and
   block the passwords that changed since.
5. After **any** restore, whichever backup it was, check the application role's DELETE on
   `memberships` before the application takes traffic (backup-restore.md 4.4a is the same check). A
   backup taken during an application rollback (9.5) carries the REVOKE, and restoring it brings
   that back:

   ```bash
   $C exec -T postgres psql -U "$PGU" -d makrai -c '\dp memberships'
   ```

   The access privileges must include `makrai_app=rwd/makrai`. If they do not, give it back:

   ```bash
   $C exec -T postgres psql -U "$PGU" -d makrai -Atc 'GRANT DELETE ON "memberships" TO makrai_app'
   ```

Migrations in this project are additive unless their pull request says otherwise, so
the previous release's code normally runs against the newer schema, and 9.2 alone is
the rollback. The releases v0.6.0 and v0.6.1 are the exceptions: 9.5 says why 9.2 alone is not a
full rollback for v0.6.0, and 9.5a and 9.6 say it for v0.6.1.

### 9.4 Verify

Run the post-check in 8.4. `SAME` now means the container runs the image PREV named.
After a rollback to `makrai-nextjs:rollback` the second line prints `DIFFERENT`, as 8.4
says it should.

After a rollback of v0.6.1 to v0.6.0, 8.4's third line may print more than `0`, and that alone
does not fail the verification. While content 5.1.0 stays registered, v0.6.0 keeps refusing
saves, withdrawals and seals, and fails the pages 9.6 lists. Each refused request writes an
error line, and a failing page writes several; a failed render also prints `APP_ERROR kind=server` lines, which are the same failures, not new ones (the pattern below does not leave them out, so read them as part of the failing page's lines). Count the lines that are not one of the two
refusals 9.6 describes, not part of a failing page's lines, and not an audit warning (8.4). Run
the commands once 10 minutes have passed since the last `up` of 9.2 returned (for this release
9.2 also brings up postgres, then nginx, after the app), so that they read only v0.6.0's lines; an earlier run
also counts the lines of the release you rolled back from. The first line holds the pattern, the
second prints the count, and the third prints the lines that were counted:

```bash
X='^(    at |  [a-z]+: |}$)|^ ?⨯ [A-Za-z_$][A-Za-z0-9_$]*: (unknown_content_version|content_not_published)$|^[{]"event":"REQUEST_FAILED","reference":"[0-9a-f]+","status":(503,"code":"content_not_published"|500,"code":"unknown_content_version"),"at":"[^"]*"}$|^[{]"timestamp":"[^"]*","level":"warn","event":"[A-Z_]+",'
journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since -10min -p err -o cat | grep -vcE "$X"
journalctl CONTAINER_TAG=makrai/docker-nextjs-1 --since -10min -p err -o cat | grep -vE "$X"
```

The second line prints the count (and exits 1 when the count is `0`, which is how `grep` reports
no match). The pattern leaves out, as whole lines only: a refused request,
`{"event":"REQUEST_FAILED","reference":"…","status":503,"code":"content_not_published","at":"…"}`,
and the same line with `500` and `unknown_content_version`; the first line of a failing page,
`⨯ b: unknown_content_version` (the name before the colon may differ), or the same with
`content_not_published`; a line indented four spaces that starts `at `, a line indented two
spaces that starts with a lower-case word and a colon, and a line that is only `}`, which are
the stack and fields under a failing page's first line; and an audit warning. Every other line
counts, including the first line of any other failing page, so an unexpected error shows at
least its first line. A line in another form, for example a `⨯` rendered differently by the
journal, is counted, not left out. What it could hide is an error whose own first line has one
of the stack or field shapes; none was seen. It also accepts a failing page with either code
whatever page it is: the first line names no page, so 9.6's list says which pages to expect, but
the count cannot check it.

The form of these lines was captured in the local rehearsal of 12 November 2026 (register
D-331), with `docker logs` on a workstation, not from a journal and not on the host. On the 25
lines of two failing pages and one refused save, this filter printed `0`, where the filter it
replaces printed `24`. With an unexpected error line, a failing page with another code, the
captured 500 of a missing column, or a plain-text error added, it printed `1` or more. The
`content_not_published` page line and the `unknown_content_version` request line were not
captured; v0.6.0 writes the request line for every refusal it answers with 500 or above
(`lib/http/toResponse.ts` at v0.6.0, `9932c51f`, lines 101 to 106). If the count is not `0`, read
the lines the third command prints. Each of them fails the verification, except the few sign-in
library lines 8.4 describes.

### 9.5 v0.6.0: when to roll back, and how

The rollback target of this release is v0.5.0, the last tag. The v0.5.0 application image runs
against the v0.6.0 schema, because v0.6.0 only adds to the database and drops or renames nothing
that v0.5.0 reads (NFR-REL-07, ADR-0020). Every step here is the owner's, as in 8.5. The rule
depends on one fact: whether a real team has made a record in v0.6.0 yet. A real v1 record is any
record in an organisation other than the synthetic one; the hourly journey and the step 13 smoke
test are in the synthetic organisation.

- **Before the first real v1 record.** Either an application rollback to v0.5.0 (9.2), or a
  database restore (9.3). The application rollback gives a v0.5.0 that signs in and reads but
  cannot create or save assessments, accept invitations or delete an account (NFR-REL-07).
  Accepting an invitation is refused because v0.6.0 removes the grants that v0.5.0's acceptance
  uses; the rehearsal records that refusal as expected. The database restore discards every write
  since BACKUP, the file 8.2 wrote down.
- **After the first real v1 record: fix forward with v0.6.x.** An application rollback only as an
  emergency stop, because v0.5.0 does not show v1 records. A database restore is not safe then
  (ADR-0020): it discards every write since the backup, and by then those include teams' records.

A migrator that stopped on the owner check is not a rollback: nothing of v0.6.0 was applied, and
8.5 step 7 says what to do.

**Rolling back the application.** First, while v0.6.0 still serves, take DELETE on `memberships`
from the application role, as the owner role:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'REVOKE DELETE ON "memberships" FROM makrai_app'
```

During the seconds from this line to the swap, and again from the swap back to the GRANT below,
0.6.0 refuses member removal and account deletion with 500 (42501), and removes nothing.

Why: v0.5.0's account deletion removes the person's memberships first, one organisation at a time, each in a transaction
of its own, and only then deletes their consent rows, which v0.6.0 no longer lets it do. Without this line, a person who
deletes their account while v0.5.0 serves loses every membership and keeps an active account (seen in the rehearsal of
6 Nov 2026: one membership to none, a 500, the account still active). With it, the first membership delete is refused,
so nothing is removed. While v0.5.0 serves, deleting an account, removing a member and leaving an organisation all fail
with a server error; the rule above already limits v0.5.0 to signing in and reading. Taking it before the swap means no
moment in which v0.5.0 serves with the privilege: every window fails loudly in 0.6.0, never silently in v0.5.0.

Then run 9.2 with the PREV lines written down in 8.2, then the
post-check of 9.4. The hourly synthetic journey must be paused while v0.5.0 serves, because the
journey installed in step 11 uses v0.6.0 routes that v0.5.0 does not have. If step 11 has not run,
step 6 still holds it paused. If step 11 has run, pause it again with the lines of 8.5 step 6 (they
save the current crontab, because step 11 removed the saved copy) and pause the `makrai-synthetic`
check, and write down that it is paused. If step 12 has run, also pause the reminder job's cron
line, by commenting it out in the crontab that step 12 installed it in (the install section of
`ops/host/README.md` names it), and the `makrai-reminders` check, while v0.5.0 serves: the job calls
an internal route that v0.5.0 does not have. Write down that these are paused too.

**Restoring the database (before the first real v1 record only).** Run the REVOKE above first,
then 9.2, then 9.3 with BACKUP, the file 8.2 wrote down; 9.3's last step checks the privilege on the
restored database and gives it back if it is missing. After a restore, v0.5.0 runs against the schema it was built for.
If 8.5 step 11 has not run, the journey still installed is the old one and works again: put the
crontab saved in 8.5 step 6 back with the restore block of step 7's undo (it restores, then removes
both files only after the restore has worked, and counts the pause lines, which must print `0`;
anything else is a stop before you resume the check), and resume the `makrai-synthetic` check. If
step 11 has run, pause the journey again with the lines of 8.5 step 6 (they save the current
crontab, because step 11 removed the saved copy) and pause the `makrai-synthetic` check, and write
down that it is paused. If step 12 has run, also pause the reminder cron line and the
`makrai-reminders` check as above, and expect the 01:00 restore test's seal step to fail against
the restored v0.5.0 schema until v0.6.x is back: an expected alert, not a new fault. It would
stop the return deploy at 8.2's first line of the migration block, so on that deploy a restore-test
result that failed only in its seal step, read in your own terminal, counts as 8.2's line passing for
this one deploy; any other failed field is a stop. 8.5 step 14's check runs the morning after the
return.

**Right after the swap back to v0.6.x.** The moment 8.3 step 5 of the return deploy has swapped the
container, give the application role its DELETE on `memberships` back, exactly as v0.6.0 had it, and
check it:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'GRANT DELETE ON "memberships" TO makrai_app'
$C exec -T postgres psql -U "$PGU" -d makrai -c '\dp memberships'
```

The access privileges of the second line must include `makrai_app=rwd/makrai`; if they do not, run the
GRANT again. Until it runs, v0.6.0's member removal and account deletion answer 500 (permission denied,
42501) and remove nothing. After a database restore the privilege is already back, and the two lines
only confirm it.

**After returning to v0.6.x.** v0.5.0's code writes the `ipAddress` column of consent rows, which
v0.6.0 clears and stops writing. Clear what v0.5.0 wrote during the rollback, as the owner role. No
other role can run this function, and a plain `UPDATE` of the column is refused by a trigger:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'select makrai_clear_consent_ip_addresses()'
```

It prints the number of rows cleared, and `0` when v0.5.0 wrote no consent row.

Whatever you paused and wrote down comes back now, or the hourly monitor and the reminder job stay
off and nothing says so: a paused healthchecks check never alerts. If 8.5 step 11 has not completed
(it never ran, or it ran and failed), do not use the next block: the return deploy is 8.5 again,
whose step 6 pauses the journey before the container swap and whose step 11 puts the crontab back
and installs the new journey. After a database restore step 7's undo has already resumed the old
journey, so run step 6's lines before the container swap. Otherwise put the saved crontab back, which
un-comments the journey's line, and count the pause lines:

```bash
[ -s /root/makrai-stage/crontab.root.v060-pause ] && crontab /root/makrai-stage/crontab.root.v060-pause && rm -f /root/makrai-stage/crontab.root.v060-pause /root/makrai-stage/crontab.root.v060-paused
crontab -l | grep -c '^#v060-pause '
```

The last line must print `0`; anything else is a stop before you resume anything. Then resume the
`makrai-synthetic` check. If you paused the reminder job, un-comment its cron line and resume the
`makrai-reminders` check too.

### 9.5a v0.6.1: rolling back past the legal texts

Whether to roll back v0.6.1 at all is decided by 9.6: its rule is to fix forward, because of
content 5.1.0. This section covers only the legal side of a rollback: what it does to accounts,
to the legal texts and to legal names.

Everything here is read from the code, except where it says what the rehearsal showed. The SQL
below was run on a local scratch database, and on 12 November 2026 the rollback, the revert and
the roll-forward were rehearsed on a workstation with a v0.6.0 image built locally from the
v0.6.0 release candidate (`makrai-web:v060-428c553`, not the published image) and the 0.6.1
candidate at `fd7a9da5`. Nothing in this section has been run on the host.

**Rolling back the application (9.2) keeps every stored row.** The legal-name migration only adds:
nothing is dropped or revoked, and the widened action CHECK still allows every old value
(`prisma/migrations/20261112000000_v061_organisation_legal_name/migration.sql:3-7`).

- Accounts that accepted the version-1 texts before the deploy still pass the old gate. It counts
  a row when its version and hash match a version it knows, and version 1 is the only one it
  knows (`lib/data/acceptances.ts` at v0.6.0, `9932c51f`, lines 59 to 69, and
  `data/legal/published.json` there).
- Accounts created after the deploy hold only version-2 rows. The old image does not count them,
  so it sends those accounts to accept the version-1 texts, including the one-line placeholder
  consent ("The text of this document is supplied by legal before the deploy day.", v0.6.0's
  `data/legal/cross-border-consent/1.md`). An account that accepted version 2 on top of version 1
  passes. In the rehearsal, an account holding only version-2 rows was sent to the acceptance
  page with the three version-1 texts.

After rolling forward again, or after an organisation was created by the old image during the
deploy, run the legal-name backfill again. It fills only empty values, so it is safe to repeat:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 <<'SQL'
UPDATE "organizations" o SET "legalName" = a."controllerLegalName" FROM (SELECT DISTINCT ON ("orgId") "orgId", "controllerLegalName" FROM "organization_agreements" ORDER BY "orgId", "recordedAt" DESC, "id" DESC) a WHERE o."id" = a."orgId" AND o."legalName" IS NULL;
SQL
```

It prints `UPDATE N`, where N is the number of organisations that gained a name.

**Reverting the migration itself** is only for a case where the new column or functions must go.
It is not needed for an application rollback.

**Only after 9.2, with v0.6.0's image serving and 9.4 passed as 9.4 words it for this release.** Run while v0.6.1 still serves, the
SQL drops the create-organisation function v0.6.1 calls (`lib/data/definer.ts:100`) and the
`legalName` column it reads (`app/(authenticated)/admin/organisations/page.tsx:74`,
`lib/data/admin.ts:307`), so creating an organisation and the organisation screens fail.

**Warning: the SQL deletes the `legalName` column, and these names are lost with it. Names the
administrator recorded or corrected after the deploy. Names entered when an organisation was created on
v0.6.1: they have no agreement record to copy from, and cannot be recovered. Only names copied
from agreement records can be copied again from `organization_agreements`.** Before the revert,
the owner, outside any AI session, runs this read-only statement, which saves its output to
`/root/legal-names-kept.txt`, readable by root only:

```bash
( umask 077; set -C; $C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 > /root/legal-names-kept.txt <<'SQL'
select id, name, "legalName" from organizations where "legalName" is not null order by name;
SQL
)
```

The file holds one line per organisation with a legal name: `id|name|legal name`. It is empty
when none is set. `set -C` makes the shell refuse to write over a file that exists (`cannot
overwrite existing file`), so a second run cannot replace the kept names by mistake. The statement was run in the local rehearsal of 12 November 2026 and its output
kept; the form above, which saves it to a file under `/root`, was checked on a workstation with a
stand-in for the database command, not on the host.

Run the revert as the owner role, in this order, in one transaction (the statements are the ones
run on the scratch database, unchanged):

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
DROP FUNCTION public.admin_create_organisation(text, text, text, text, text, text, text, timestamptz, boolean, uuid, text);
DROP FUNCTION public.admin_correct_org_legal_name(text, text, text);
REVOKE UPDATE ("legalName") ON "organizations" FROM makrai_definer;
ALTER TABLE "organisation_events" DROP CONSTRAINT "organisation_events_action_check";
ALTER TABLE "organisation_events" ADD CONSTRAINT "organisation_events_action_check"
  CHECK ("action" IN ('organisation_created', 'agreement_recorded', 'owner_invitation_issued',
      'owner_invitation_resent', 'owner_invitation_revoked', 'organisation_name_corrected',
      'account_deactivated', 'account_reactivated',
      'member_invited', 'member_joined', 'member_role_changed', 'member_removed', 'member_left'));
ALTER TABLE "organizations" DROP CONSTRAINT "organizations_legalName_chk";
ALTER TABLE "organizations" DROP COLUMN "legalName";
COMMIT;
SQL
```

Postgres re-checks existing rows when the constraint is added, so the script stops while an
`organisation_legal_name_corrected` row exists. The rehearsal had one, and psql printed
`ERROR:  check constraint "organisation_events_action_check" of relation "organisation_events" is violated by some row`;
the `legalName` column was still there. Those rows
are append-only history, so the CHECK stays widened: because the script is one transaction and stops on the first error,
nothing has changed, so run it again without the two `organisation_events_action_check`
statements. In the rehearsal that second run printed `COMMIT` and the column was gone.

**Rolling forward to v0.6.1 again after the revert (register D-325).** After the SQL runs, the
migration is still listed as applied, so a return deploy as 8.3 words it does not apply it again.
In the rehearsal the migrator printed `No pending migrations to apply.`, the new container came up
healthy, the login page answered 200, and the organisations screen (S-23) answered 500: Prisma's
P2022, the column `organizations.legalName` does not exist. (The two `SAME` lines of 8.4 and the
restart count, run later on the same container, printed `SAME` and 0. 8.4's third line was not run
then; it would have counted the lines of that 500.) So, as the owner role, first see that the
column is gone, then remove the migration's record, then run the migrator line of 8.3 step 4:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -Atc "select count(*) from information_schema.columns where table_name='organizations' and column_name='legalName'"
$C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 -Atc 'DELETE FROM "_prisma_migrations" WHERE migration_name = '\''20261112000000_v061_organisation_legal_name'\'''
```

The first must print `0`. If it prints `1` the revert did not commit (its first run stops with an
error, above): do not run the second line, because the migration applied again would then fail on
a column that exists. That case was not run. The second must print `DELETE 1`. In the rehearsal it
did; the migrator then printed
``Applying migration `20261112000000_v061_organisation_legal_name` `` and `All migrations have been
successfully applied.`, and S-23 answered 200. There it was run as a statement of its own, after
the revert had committed and after a return deploy without it had already swapped the container;
the migrator line was then run again. Running it before the return deploy's 8.3 step 4 was not
tried, and neither was running it inside the revert's transaction.

The migration applied again fills `legalName` only from each organisation's latest agreement record
(`prisma/migrations/20261112000000_v061_organisation_legal_name/migration.sql:23`), so the backfill
above then prints `UPDATE 0`, as it did in the rehearsal. Every other name is gone: the names an
administrator recorded or corrected, and the names entered when an organisation was created on
v0.6.1. In the rehearsal the name recorded in 8.6 step 6 was gone and S-23 flagged that
organisation "Legal name not recorded" again. Do 8.6 step 6 again. It finds only organisations
left without a name: an organisation whose name was corrected on v0.6.1 and that has an agreement
record now shows the agreement's name and is not flagged (read from the migration; the rehearsal
had no such organisation). So also run the read-only statement above again, saving to
`/root/legal-names-now.txt` in place of `/root/legal-names-kept.txt`, then run
`diff /root/legal-names-kept.txt /root/legal-names-now.txt`. Each line marked `<` is an
organisation whose kept name differs or is missing now. Open it (S-24) and record the kept name
with its legal-name form.

### 9.6 v0.6.1: content 5.1.0 and a rollback to v0.6.0

**What content 5.1.0 changes in the database.** Its migration, `20261112010000_content_5_1_0`,
marks the earlier content versions (3.0.0, 3.0.1, 4.0.0 and 5.0.0) as no longer published and
adds content 5.1.0 as the published one. It adds or drops no table or column; it updates and
inserts rows in `framework_versions`. The release's other migration,
`20261112000000_v061_organisation_legal_name`, adds a column with a check on it, the functions
that write it and a grant, and widens one other check; it takes away nothing the older image
uses, and 9.5a covers it. So 9.5's reasoning about a schema that an older image can read still
holds for both. What an older image cannot cope with is the content version, in two ways.
These effects are read from the code. Part of them was rehearsed on 12 November 2026 on a
workstation, not on the host, with a v0.6.0 image built locally from the v0.6.0 release candidate
(`makrai-web:v060-428c553`, not the published image) after the content migration had run. There,
saving a decision answered 503 `content_not_published`; a question's page and a stage page that
held a decision saved under 5.1.0 answered 500; a question saved under 5.0.0, a question's history,
a project page without a sealed review and the findings page answered 200; and an account holding
only version-2 acceptances was sent to accept version 1. Withdrawing, sealing, documents, and the
pages that read a sealed review were not exercised: no sealed review existed.

- **The v0.6.0 image refuses three actions once the content migration has run: saving a decision,
  withdrawing a decision and sealing a review.** It runs content 5.0.0, and each of these checks
  first that 5.0.0 is still the published version (`resolveRunningContentVersion` in
  `lib/data/framework.ts`). It no longer is, so the action is answered with 503
  `content_not_published`. The same check runs when a page reads a sealed review, so these pages
  also fail with a 503: the project page, the review page, the review's documents page and the
  seal page, for a project that has a sealed review, and a stage page, when that stage has one.
  The seal page also fails, for a person who can seal, in any project that is not archived; for
  anyone else it fails only when the project has a sealed review. A person who presses Save
  sees "Not saved: the server had a problem. Your answer is kept on this device. Retry." The
  answer stays as a draft on their device if the browser keeps drafts; if it does not, the
  answer is only in the open field, and the screen says so. They can save it once a v0.6.x that
  runs 5.1.0 is back. People can still sign in; an account created after the deploy is first
  asked to accept the version-1 legal texts (9.5a). A single question's page opens (unless its
  current decision was saved under 5.1.0, see the next point) and so does a question's history.
  The pages named here are the only ones that make this check: nothing else in the v0.6.0 code
  does.
- **The v0.6.0 image also fails on pages and requests that read something saved under 5.1.0.** It
  lists only content 5.0.0 (`data/content/index.json` at v0.6.0), so anything that must load the
  wording of 5.1.0 answers 500 `unknown_content_version`: a question's page when its current
  decision was saved under 5.1.0; a stage page when a current decision in it was; and the project's
  findings page and that finding's page when a shortfall finding was raised against such a decision.
  Documents cannot be made from a page opened under v0.6.0: making one needs a sealed review, and
  the review's documents page then fails as the first point says. Through the API, or from a
  documents page opened before the rollback to v0.6.0, making or previewing a document fails with
  the same 500 when the seal it is made from, or the latest seal of another stage of the project,
  holds a decision saved under 5.1.0; a mitigation plan made from a seal taken under 5.1.0 always
  fails. A document already issued can still be downloaded from a link the person already has; the
  review page and the documents page that list it fail as the first point says. A question's
  history page still opens and shows such an entry without its wording. Decisions saved under
  5.0.0 show as before. The hourly synthetic journey (7.4) saves a decision in the synthetic
  organisation once its account has accepted the version-2 legal texts (8.6 step 4; until then
  its run is refused), so from the first hourly run after that step a decision exists there
  under 5.1.0, and that question's page and its stage page fail from then. The document failures need a seal that holds such a decision or
  was taken under 5.1.0; the journey takes no seal.

The same refusals apply in the deploy itself: between 8.3 step 4 and step 5 the app still serving
is the old one, and it refuses the three actions and the pages of the first point for that short
interval (8.3 says so). The second point does not apply then, because nothing has yet been saved
under 5.1.0.

**The rule: fix forward with a later v0.6.x.** An application rollback to v0.6.0 (9.2) is an
emergency stop only. After it, people can sign in (an account created after the deploy must
first accept the version-1 legal texts, 9.5a) and read single questions (except one whose
current decision was saved under 5.1.0) and their history, but cannot save or withdraw a
decision or seal a review, the pages of the first point that read a sealed review fail, and the pages of the second point that read something saved under 5.1.0 fail.
If you must stop the release that way, say so to the teams, and expect those pages to fail until
the return deploy. The hourly journey's save is refused while v0.6.0 serves, so it reports a
failure to the `makrai-synthetic` check every hour. Pause the journey with the lines of 8.5 step 6
and pause the `makrai-synthetic` check, as 9.5 does, and write down that both are paused. After the
return deploy to v0.6.2 or later, put the crontab back and resume the check with the block at the
end of 9.5 that begins "Whatever you paused and wrote down comes back now"; 8.5 step 11 has
completed, so that block applies as 9.5 words it. A database restore (9.3) follows 9.5's rule about
real records: it is safe only before the first real v1 record, and after that it discards every
write since BACKUP, the file 8.2 wrote down. A restore to BACKUP also puts 5.0.0 back as the
published version, which is why v0.6.0 can save again after it.

This runbook gives no way to re-publish 5.0.0 by hand while the content migration stays applied.

### 9.7 v0.11.0: content 5.2.0 and a rollback to v0.10.1

**What content 5.2.0 changes in the database.** Its migration, `20261125090000_content_5_2_0`,
marks the earlier content versions (3.0.0, 3.0.1, 4.0.0, 5.0.0 and 5.1.0) as no longer published,
where they are published, and adds content 5.2.0 as the published one (`fv_5_2_0`). It adds or
drops no table or column, and it is the only migration in the release (`git diff --stat v0.10.1
v0.11.0 -- prisma` lists that one file). Nothing in `decision_versions` changes. So 9.5's
reasoning about a schema that an older image can read holds, as it did for 9.6. What v0.10.1
cannot cope with is the content version, as v0.6.0 could not with 5.1.0. 9.6 describes that case
for v0.6.0, and its list of failing pages is not this image's: the rehearsal found more, and the
list below is from the rehearsal.

These effects were rehearsed on 25 November 2026 on a workstation, not on the host, with a
v0.10.1 image built locally from the tag (`makrai-web:rehearsal-v0.10.1`, not the published
image) after the content migration had run. The project held five decision versions (Q-PP-01 and
Q-PP-18 Done and Q-PO-22 Partly, all under 5.1.0; Q-PP-20 and a second version of Q-PO-22, under
5.2.0), one finding, one sealed stage (pre-processing) and one issued data card. A failing page
answered 500 "This page could not be loaded", and its first log line carried the code. The cause
of the wider failures is inferred, not traced.

- **The v0.10.1 image refuses three actions once the content migration has run: saving a decision,
  withdrawing a decision and sealing a review.** It runs content 5.1.0, and each of these checks
  first that 5.1.0 is still the published version (`resolveRunningContentVersion` in
  `lib/data/framework.ts` at v0.10.1). It no longer is, so the action is answered with 503
  `content_not_published`. That is read from the code and does not depend on any answer saved
  under 5.2.0. The rehearsal saw it for a save of Q-IP-01 as Done: `POST` 503, no row written,
  and the page kept the answer as a browser draft ("Not saved yet. Your text is kept in this
  browser for up to 7 days…"). A withdrawal and a seal were not tried under the rollback: their
  refusal is read from the code, not seen. People can still sign in.
- **Pages that answered 500 `content_not_published`** (a page that reads a sealed review makes
  the same check): the project page (it holds a sealed review), the review page, the review's
  documents page and the seal page; the working report page, and its download, which answered 503;
  the pre-processing stage page (sealed); and the question pages in the sealed stage, Q-PP-01 and
  Q-PP-18, whose answers are 5.1.0's.
- **A page whose code was not captured:** the question page of Q-PO-01, unanswered, in the
  post-processing stage (which holds a 5.2.0 answer), answered 500. 9.4's count stayed at 0, so
  its first line was one of the two codes above.
- **Pages that answered 500 `unknown_content_version`:** a page that must load the wording of a
  5.2.0 answer. The post-processing stage page (it holds Q-PO-22's second version, saved under
  5.2.0), and the question pages of Q-PP-20 and Q-PO-22 (their current answer is under 5.2.0). The
  hourly synthetic journey (7.4) saves a decision in the synthetic organisation, so from its first
  run after the switch a decision exists there under 5.2.0, and that question's page and its stage
  page fail from then. That is 9.6's reasoning for 5.1.0, applied here; it was not observed.
- **What still answered 200:** the dashboard and the projects list; the in-processing stage page
  and the page of Q-IP-01 (a stage with neither a seal nor a 5.2.0 answer); a question's history
  (Q-PO-22's second version shows "Partly", the shared word, and its first keeps 5.1.0's words);
  the findings page, for a finding raised from a 5.1.0 answer; and an issued document by the link a
  person already has (the data card's PDF was byte-identical to the one issued before the
  rollback). Only stages with neither a seal nor a 5.2.0 answer opened.
- **The cause of the wider failures is inferred.** It is consistent with the v0.10.1 question
  page importing the seal note and the stage page loader (`SealNote` and `loadStagePage` in
  `app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page.tsx` at
  v0.10.1), which read the stage's seal and its answers. The rehearsal did not trace it.

The same refusals apply in the deploy itself: between 8.3 step 4 and step 5 the app still serving
is the old one, and it refuses the three actions for that short interval (8.3 says so). In the
rehearsal that interval and the swap together took 7.39 s from the start of step 4, and nobody saved
in it. The second point applies then: the pages that read a sealed review fail, including the question
pages of a sealed stage. That is wider than 8.3's sentence that a single question's page still
opens, which was written for v0.6.0 and does not hold for v0.10.1. The third does not, because
nothing has yet been saved under 5.2.0.

**The rule: fix forward with a later v0.11.x.** An application rollback to v0.10.1 (9.2) is an
emergency stop only. After it, people can sign in and read the pages that still answered 200
above, but cannot save, withdraw or seal, and the pages of the second and third points fail. If
you must stop the release that way, say so to the teams, and expect those pages to fail until the
return deploy. The design had said a rollback is safe before the first 5.2.0 answer exists. By the
code that is not so for saving: the refusal comes from the registry, not from an answer. A
rollback before any 5.2.0 answer was not rehearsed.

The hourly journey's save is refused while v0.10.1 serves, so it reports a failure to the
`makrai-synthetic` check every hour (inferred from the refused save: the journey was not run in the
rehearsal). Pause the journey with the lines of 8.5 step 6 and pause the `makrai-synthetic` check,
as 9.5 and 9.6 do, and write down that both are paused. After the return deploy to v0.11.1 or later,
put the crontab back and resume the check with the block at the end of 9.5 that begins "Whatever you
paused and wrote down comes back now"; 8.5 step 11 has completed, so that block applies as 9.5 words
it.

9.4 verifies the rollback. 8.4's third line prints more than `0` while v0.10.1 serves, and does
not fail the verification on that alone. Use 9.4's two journalctl lines and its pattern, once 10
minutes have passed since the last `up` of 9.2 returned: the pattern leaves out `content_not_published`
and `unknown_content_version`, the two codes above, as whole lines. In the rehearsal it printed `0`
over 250 error lines (23 page failures and 2 refused requests) with `docker logs` standing in for
the journal, and 8.4's other lines passed (`SAME` twice, 0 restarts).

**Going forward again** is a deploy of v0.11.1 or later as 8.2 to 8.4 describe it. In the
rehearsal the return to the candidate printed "No pending migrations to apply." from the migrator and
the swap took 5.92 s. The five decision versions, the finding, the seal, the stage review and the
issued document were the same before the rollback and after going forward, the refused save left no
row, and the pages that had failed served again and read as before.

A database restore (9.3) is the only way v0.10.1 saves again. It discards every write since BACKUP,
the file 8.2 wrote down, and it is the owner's decision, taken in the session. A restore to BACKUP puts 5.1.0 back as the
published version, which is why v0.10.1 can save again after it. This runbook gives no way to
re-publish 5.1.0 by hand while the content migration stays applied.

### 9.8 v0.12.0: content 5.2.1 and a rollback to v0.11.0

**What content 5.2.1 changes in the database.** Its migration, `20261128100000_content_5_2_1`,
marks the earlier content versions (3.0.0, 3.0.1, 4.0.0, 5.0.0, 5.1.0 and 5.2.0) as no longer
published, where they are published, and adds content 5.2.1 as the published one (`fv_5_2_1`). It
is one statement (`WITH "deprecated" AS (UPDATE ...) INSERT ...`), so it applies all or nothing;
earlier content migrations were two statements, and Prisma sends each statement of such a plain file
on its own (a file that holds a function body goes as one query instead: 9.9). It adds
or drops no table or column, and it is the only migration in the release (`git diff --stat v0.11.0
005d6ed5 -- prisma` lists that one file). Nothing in `decision_versions` changes. So 9.5's reasoning
about a schema that an older image can read holds, as it did for 9.6 and 9.7. What v0.11.0 cannot
cope with is the content version, as v0.10.1 could not with 5.2.0 (9.7).

These effects were rehearsed on 28 November 2026 on a workstation, not on the host, with images
built locally for v0.11.0 and the release candidate (eee4d792), not the published images. Under
v0.11.0 the project held Q-PP-01 and Q-IP-01 Done, Q-PP-18 Partly and Q-PO-22 Not yet, all under
5.2.0, with two findings, one sealed stage and one issued data card. The candidate was rebuilt from
005d6ed5 after the all-or-nothing fix, and the first window below, the swap, the post-check and a
failed migration were rehearsed again on it; the second window, going forward again and the restore
were not, because 005d6ed5 changes only the migration's text and its generator.

There are two windows, and the first opens with the migration, not with any answer:

- **W1, from the migration to the first save under 5.2.1.** The v0.11.0 image runs content 5.2.0,
  and before saving a decision, withdrawing one or sealing a review it checks that 5.2.0 is still
  the published version (`resolveRunningContentVersion` in `lib/data/framework.ts`). It no longer
  is, so each is answered with 503 `content_not_published` and writes no row. The rehearsal saw it
  with no 5.2.1 answer anywhere: save, withdraw and seal refused, and the pages that read a sealed
  review answered 500 `content_not_published` (the sealed stage's pages among them), as 9.7 lists
  for v0.10.1. The working report page (500) and its download (503) were not opened in this window;
  they failed so in W2 and under v0.10.1 (9.7), and are expected here, not observed. A person who
  presses Save sees "Not saved. Something went
  wrong on our side. Your text is still here. Select Retry.", and the answer stays as a browser
  draft; on the candidate that draft was restored. A restore to BACKUP (9.3) in this window loses
  no answer saved under 5.2.1, because there is none, but it still discards every other write made
  since BACKUP: projects, mitigations, evidence, invitations and members, finding actions,
  withdrawals, issued documents, and any save made under v0.11.0 between the backup and the
  migrator.
- **W2, from the first save under 5.2.1** (a row in `decision_versions` on `fv_5_2_1`). On top of
  W1, every page that must load the wording of a 5.2.1 answer answers 500 `unknown_content_version`:
  v0.11.0 lists content only up to 5.2.0 (`data/content/index.json` at v0.11.0). In the rehearsal
  the question page of Q-PP-20, saved under 5.2.1, answered 500 `unknown_content_version`, the four
  actions tried were refused, and the other failing pages matched 9.7's list. The hourly synthetic
  journey (7.4) saves a decision in the synthetic organisation, so its first run after the switch
  opens W2 there. A restore to BACKUP in this window discards, on top of W1's list, every answer,
  finding, seal and document made under 5.2.1.

What still answered 200 under the rollback, and the inferred cause of the wider page failures, are as
9.7 gives them for v0.10.1; the rehearsal's page list matched it.

The same refusals apply in the deploy itself: between 8.3 step 4 and step 5 the app still serving
is v0.11.0, and it refuses the three actions and fails the pages that read a sealed review for that
short interval (8.3). In the rehearsal the migrator took 1.44 to 5.29 s and the swap 5.89 to 5.92 s.
Run step 5 straight after step 4.

For this release, 8.4's reading of the error lines stamped before the new container's start time
has one more expected kind. A page that failed in that interval writes a first line beginning `⨯ `,
then an error name and `: content_not_published`, with no `"code":` on it, followed by stack lines
beginning `    at ` and field lines; 9.4's pattern matches those lines. Read them as 8.4 says: if they
are stamped before the start time and name `content_not_published`, they are the old app failing in
the interval and are expected for this release. Any other line before the start time is read before
you decide, as 8.4 says for every release.

**The rule: fix forward with a later v0.12.x.** An application rollback to v0.11.0 (9.2) is an
emergency stop only. After it, people can sign in and read the pages that still answer 200, but
cannot save, withdraw or seal, and the pages of both windows fail. If you must stop the release that
way, say so to the teams, and expect those pages to fail until the return deploy. Write down the
time of the first 5.2.1 save if one has happened: it decides what a restore would lose.

The hourly journey's save is refused while v0.11.0 serves, so it reports a failure to the
`makrai-synthetic` check every hour (inferred from the refused save: the journey was not run in the
rehearsal). Pause the journey with the lines of 8.5 step 6 and pause the `makrai-synthetic` check,
as 9.5 to 9.7 do, and write down that both are paused. After the return deploy to v0.12.1 or later,
put the crontab back and resume the check with the block at the end of 9.5 that begins "Whatever you
paused and wrote down comes back now".

9.4 verifies the rollback, with its two journalctl lines and its pattern, as 9.7 says; 8.4's third
line prints more than `0` while v0.11.0 serves and does not fail the verification on that alone. In
the rehearsal 9.4's count printed `0`.

**Going forward again** is a deploy of v0.12.1 or later as 8.2 to 8.4 describe it. In the rehearsal
the return to the candidate printed "No pending migrations to apply." from the migrator, the row
listings before the rollback and after going forward were the same, and the issued PDFs were
byte-identical.

**The restore and what it removes.** A database restore to BACKUP (9.3), the file 8.2 wrote down
before the migrator ran, is the only way v0.11.0 saves again. In the rehearsal it took 1.03 s and
removed the answer saved under 5.2.1 (Q-PP-20), the second seal, the second data card and their
rows, the `fv_5_2_1` row and its `_prisma_migrations` row, and it published `fv_5_2_0` again. It
discards every write since BACKUP, and it is the owner's decision, taken in the session. Documents
and exports already handed out after the switch still carry 5.2.1's words; the platform cannot take
them back, so list them and tell their teams. This runbook gives no way to re-publish 5.2.0 by hand
while the content migration stays applied.

**A failed content migration.** If the migrator fails in 8.3 step 4, nothing it would change is
changed: 5.2.0 stays published and v0.11.0 keeps serving and saving. The swap does not run when the
two are chained as the release notes give them. The deploy is still blocked: Prisma records the
migration as started and not finished, and every later migrator run stops with P3009. In the
rehearsal on 005d6ed5 a migration over a database that already held an `fv_5_2_1` row stopped with
P3018 (23505), and `fv_5_2_0` stayed the only published row.

While the cause is found, put the checkout and `.env` back to v0.11.0 with the first three
commands of 9.2 (the `checkout --detach` to v0.11.0 and the two `set_env` lines with the v0.11.0
references you wrote down as PREV in 8.2). The running app is still v0.11.0, so nothing restarts;
but with `.env` left on v0.12.0, any later `up` of `nextjs` would start v0.12.0 against a database
where 5.2.0 is still the published version. Then find and clear the cause in the session. People
keep saving under v0.11.0 meanwhile, so BACKUP no longer holds their work.

Once the cause is cleared, set the checkout and `.env` forward again with 8.3 step 1 (it prints
the new tag) and step 2 (its `grep` prints `2`). Mark the migration rolled back with the v0.12.0
migrator image that `.env` now names (the block below). Then take a fresh backup with 8.2's block
for a release that adds a migration, outside 00:00 to 01:10 UTC, and write it down as the new
BACKUP; taken after the resolve, it does not hold the unfinished migration's record, which a
restore through 9.3 with v0.11.0's migrator might stop on with P3009 (inferred, not run). Then run
8.3 steps 4 and 5 again.

```bash
$C --profile tools run --rm --no-deps migrator npx prisma migrate resolve --rolled-back 20261128100000_content_5_2_1
```

Not run on the host. The rehearsal ran this line on 005d6ed5 against its own stack, after
deleting the stray row: it printed "Migration 20261128100000_content_5_2_1 marked as rolled back."
and exited 0, and the migrator then applied the migration with only `fv_5_2_1` published. Run it
only once the cause is cleared, or the next migrator run fails the same way. The steps around it
(the return of the checkout and `.env` to v0.11.0, the fresh backup, and setting them forward
again) were not run anywhere, in the rehearsal or on the host.

### 9.9 v0.13.0: content 5.3.0, area findings and a rollback to v0.12.0

**What v0.13.0 changes in the database.** Two migrations, applied in this order by one migrator
run:

- `20261130100000_findings_area_lines` lets `findings.source` be `area` (the source CHECK is
  replaced by a wider one, and `findings_area_check` gives an area finding its shape) and adds the
  append-only tenant table `finding_lines`, with its policy, triggers, check function and grants.
  It is expand only: v0.12.0 writes only `shortfall` and `team` findings and never reads
  `finding_lines`, so every v0.12.0 write still succeeds. No existing row is written.
- `20261201100000_content_5_3_0` marks 3.0.0 to 5.2.1 as no longer published, where they are,
  and publishes 5.3.0 (`fv_5_3_0`). It is one statement, as 5.2.1's is (9.8).

**Each file applies all or nothing, for a different reason.** Observed with Prisma 7.10.1: a plain
file goes one statement at a time, each committed on its own; 9.8's two-statement history is that
case. A file with a function body or a `DO` block goes as one query, and PostgreSQL runs one query
as one transaction. (A semicolon inside a dollar-quoted body would explain the same results; the
tests do not separate the two, and Prisma's source was not read.) The schema file holds a function
body, so it is one transaction. The content file
is one statement. Both were checked on the build machine on 2 December 2026 with v0.13.0's
candidate images (built from f57be116) and the production Postgres pin, with every statement logged
by the server (`log_statement=all` on the test databases only):

- Schema file, failure forced at `CREATE FUNCTION` (after the `ALTER`, both `VALIDATE`s,
  `CREATE TABLE` and the indexes), at the `GRANT` (the second-to-last statement), and by a lock
  timeout at the `ALTER` and at `CREATE TABLE`'s foreign key: the server log holds the whole file as
  one statement, and each time nothing was left. The source CHECK was the old one and still
  validated, there was no `findings_area_check`, no `finding_lines`, no index and no function, and
  5.2.1 was still published. Only the unfinished `_prisma_migrations` row remained.
- Content file, with a stray `fv_5_3_0` row put in by hand: the migrator stopped with P3018
  (23505), and 5.2.1 stayed the only published version.
- For contrast, v0.12.0's own two-statement `20261125090000_content_5_2_0` and eee4d792's
  two-statement 5.2.1 file, with the INSERT made to fail: the UPDATE committed first, and no
  version was published at all.

So in this release:

- **If the schema file fails** (at any statement, a lock timeout included), nothing of either file
  is applied: the content file never runs. 5.2.1 stays published, v0.12.0 keeps serving and saving,
  and no cleanup by hand is needed.
- **If the content file fails,** the schema file stays applied, so the database has the new schema
  with 5.2.1 still published. v0.12.0 serving that state is inferred, not served: in W1 below it
  served on the new schema and refused only for content.
- Either way the next migrator run stops with P3009 until the failed migration is marked rolled
  back (the steps at the end of this section).

This is no general rule for later releases. A plain file with several statements is not all or
nothing; content migrations keep the one-statement form. Check the behaviour again after a Prisma
upgrade before relying on it.

**The lock.** The schema file takes ACCESS EXCLUSIVE on `findings` at its first `ALTER` and, being
one transaction, holds it to the end of the file. In the rehearsal that was 26.2 ms, on a copy
with 186 findings (`findings` 336 kB); production's size was not measured. If the file has to wait
for another lock, every read and write of `findings` waits with it, up to `lock_timeout` (5 s) for
each lock it waits on: with a lock held on `decision_versions` by another session, a plain read of
`findings` waited 3.9 to 4.2 s, then the file failed with 55P03 and left nothing. Up to three such
waits (`findings`, `projects`, `decision_versions`), about 15 s in the worst case, is inferred, not
measured. Run 8.3 step 4 when nobody is working. A VALIDATE cannot time out on its own and leave
the two CHECKs NOT VALID: it runs in the same transaction, which already holds the lock.

**There are two windows, as in 9.8.** Both were rehearsed on 2 December 2026 on the build machine,
on local images (v0.12.0 from its tag, the candidate from f57be116), on a copy shaped like the
pilot: `scripts/load/seed-perf-fixture.ts` (3 projects, 1,005 decision versions, 180 findings, 27
`/1` seals) plus a project with six earlier findings, two mitigations, an accepted risk, a sealed
pre-processing stage and an issued mitigation plan.

- **W1, from the migration to the first save under 5.3.0.** v0.12.0 runs content 5.2.1, which is
  no longer published, so it refuses saving, withdrawing and sealing with 503
  `content_not_published` and writes no row. In the rehearsal the withdrawal and the seal answered
  503; the save showed "Not saved. Something went wrong on our side. Your text is still here.
  Select Retry." and changed no row. The project page, the sealed stage, its question pages, the
  working report and the reviews answered 500; the findings page, an in-processing question and a
  history page answered 200; the working report's download answered 503; the `/1` mitigation
  plan's PDF answered 200; 9.4's count printed `0`. The migrator took 1.54 s and the swap 5.84 s,
  and a health probe through the rehearsal's proxy never saw a non-200 (production's nginx was not
  in the rehearsal).
- **W2, from the first save under 5.3.0** (a row in `decision_versions` on `fv_5_3_0`; a Partly or
  Not yet answer then also adds a `finding_lines` row, and may open an area finding). On top of W1,
  the pages that hold 5.3.0 answers fail (four page lines named `unknown_content_version`, the rest
  `content_not_published`), and v0.12.0 misreads area findings: the findings page lists each one
  as "Untitled finding", "From a decision · Open", and counts it, and an area finding's page answers
  200 with the heading "Untitled finding". The `/1` and `/2` PDFs answered 200; 9.4's count printed
  `0`. Area findings, lines and `/2` seals cannot be removed except by a restore.

**The rule: fix forward with a v0.13.x.** An application rollback to v0.12.0 (9.2) is an emergency
stop only, with the effects above. A restore to BACKUP (9.3) is the only clean return. Before the
first 5.3.0 save it loses no 5.3.0 answer, but it loses every other write since BACKUP; after it,
it also loses every 5.3.0 answer, area finding, line, `/2` seal and document. It is the owner's
decision, taken in the session. In the rehearsal: 9.2 back to v0.12.0, a fresh backup, then
backup-restore.md section 4 with BACKUP. The restore took 1.45 s, from a `pg_dump -Fc` file rendered
as SQL (the host's gpg and gzip format was not used). v0.12.0's migrator printed "No pending
migrations to apply.". The row listing equalled the one taken just before BACKUP, 5.2.1 was
published, and neither `fv_5_3_0` nor `finding_lines` existed. A save under v0.12.0 then answered 201.
**Going forward again** after either window printed "No pending migrations", and the rows and lines
were unchanged.

Pause the hourly synthetic journey and its check while v0.12.0 serves, as 9.8 says.

**Postgres moves too.** v0.13.0's compose file pins `postgres:16-alpine@sha256:f2f98726…` where
v0.12.0's pins `0cefaabd…` (register D-438), so 8.3 step 6 applies. Every rehearsed state ran on
`f2f98726`, under both releases: v0.12.0's file was overridden to it. v0.13.0's release notes
recreate Postgres after the pull and before the migrator, so that the migrator, the swap and every
rollback state then match what was rehearsed. With Postgres stopped, `/api/health` answered 503, and
after the restart 200, with `nextjs` still at 0 restarts (rehearsal audit; a stop and start, not a
recreate).

The recreate itself was rehearsed on 2 December 2026 on the build machine, offline (register D-438;
the findings release workspace's `task-14-rehearsal-report.md`, "D-438 recreate"). v0.12.0 ran on
`0cefaabd` (PostgreSQL 16.15) over the pilot-shaped copy above. With v0.13.0's compose file in place,
`$C up -d --no-deps --wait --wait-timeout 120 postgres` recreated the container in 10.9 s, the wait
for its health check included, on the same volume: `f2f98726` (16.16), `healthy restarts=0`, and
the log said "Skipping initialization". A probe of `/api/health` every 0.25 s saw only 200, the row
listing was unchanged, and a save under v0.12.0 answered 201. The migrator and the swap then ran
on the recreated volume, and a 5.3.0 save opened an area finding. Not rehearsed: the host's volume,
journald, nginx and size, and the pull of `f2f98726` on the host.

In a rollback, 9.2's compare of the two tags' `docker/` shows the `postgres` block changed. The
choice is yours. Leaving Postgres on `f2f98726` is what was rehearsed: v0.12.0 served on it in both
windows and after the restore. Returning it to `0cefaabd` is this line, run on the v0.12.0
checkout; it stops the database for a few seconds:

```bash
$C up -d --no-deps --wait --wait-timeout 120 postgres
```

Not run on the host. The D-438 rehearsal ran it after an emergency stop to v0.12.0, on the
recreated volume with the 5.3.0 schema and rows: `0cefaabd` (16.15) came up healthy in 10.8 s,
`/api/health` answered 200 and the row listing was unchanged.

**The restore test's seal files.** v0.13.0 changes `lib/integrity/canonical.mjs`,
`lib/integrity/sealCheck.mjs` and `lib/findings/state.mjs`. `ops/host/seal-check.mjs` and
`makrai-restore-test.sh` are unchanged. The nightly restore test runs the installed copies
(ops/host/README.md, "Seal check in the restore test"). The rehearsal ran the check as that
script's step 6 does:

| Database | Installed files | Result |
|---|---|---|
| after the migration, with `/1` and `/2` seals | v0.13.0's | every seal valid, exit 0 |
| the same | v0.12.0's | one `mismatched` (the `/2` seal, `first_difference=format`), exit 1 |
| after a restore to BACKUP | v0.12.0's | every seal valid, exit 0 |
| the same | v0.13.0's | psql: relation `finding_lines` does not exist |

The rehearsal's harness had no `pipefail`, so the last case printed fewer seals and exited 0;
`makrai-restore-test.sh` runs with `set -Eeuo pipefail` and compares the `seals=` count with the
table, so on the host it would fail loudly (read from the script, not run on the host). Hence:

- Install v0.13.0's files in the same session as a migrator run that succeeded, outside 00:00 to
  01:10 UTC, so that the next 01:00 run checks a migrated backup with them. Each hash is the
  file's at the release; v0.13.0's notes check them against the merge commit first.

```bash
install -d -m 0700 /root/makrai-stage
install -d -m 0755 /usr/local/lib/makrai/integrity /usr/local/lib/makrai/findings
install -m 0600 /srv/makrai/app/ops/host/seal-check.mjs /root/makrai-stage/seal-check.mjs
install -m 0600 /srv/makrai/app/lib/integrity/canonical.mjs /root/makrai-stage/canonical.mjs
install -m 0600 /srv/makrai/app/lib/integrity/sealCheck.mjs /root/makrai-stage/sealCheck.mjs
install -m 0600 /srv/makrai/app/lib/findings/state.mjs /root/makrai-stage/state.mjs
printf '%s  %s\n' \
  4d9fc98f1d4d0b731e04f5b5faada2a48263527e298775d182230af82f0c4202 /root/makrai-stage/seal-check.mjs \
  e4983ed1e8d28b98987a7dfeea8625a85e4212fc37384e528f58ee9673a77f96 /root/makrai-stage/canonical.mjs \
  84785ab6750020f596c789f1b6368328ed9025669669089bbe8396863fa32a7b /root/makrai-stage/sealCheck.mjs \
  f5ab10c2a8558db41b9d6472240a4a15ae3ff9e64344fd00c5c14887d80edc5b /root/makrai-stage/state.mjs \
  | sha256sum -c --strict \
  && install -m 0644 /root/makrai-stage/seal-check.mjs /usr/local/lib/makrai/seal-check.mjs \
  && install -m 0644 /root/makrai-stage/canonical.mjs /usr/local/lib/makrai/integrity/canonical.mjs \
  && install -m 0644 /root/makrai-stage/sealCheck.mjs /usr/local/lib/makrai/integrity/sealCheck.mjs \
  && install -m 0644 /root/makrai-stage/state.mjs /usr/local/lib/makrai/findings/state.mjs
```

Not run, in the rehearsal or on the host. It prints four lines ending `OK`. If any line ends
`FAILED`, nothing is installed. The next morning, this line shows the two counts equal and
`mismatched=0`, and the log's last line ends `Restore test PASSED`:
`grep -oE 'seals=[0-9]+ valid=[0-9]+ mismatched=[0-9]+' /srv/makrai/restore-test.log | tail -n 1`.

- After an application-only rollback (9.2), keep v0.13.0's files: the database stays migrated and
  may hold `/2` seals, which v0.12.0's files fail.
- After a restore to BACKUP (9.3), put v0.12.0's files back in the same session (the checkout is
  then on v0.12.0):

```bash
install -d -m 0700 /root/makrai-stage
install -m 0600 /srv/makrai/app/lib/integrity/canonical.mjs /root/makrai-stage/canonical.mjs
install -m 0600 /srv/makrai/app/lib/integrity/sealCheck.mjs /root/makrai-stage/sealCheck.mjs
install -m 0600 /srv/makrai/app/lib/findings/state.mjs /root/makrai-stage/state.mjs
printf '%s  %s\n' \
  d75fb0126f7205227057d97411bf833c7d3e88cbcf9fe1dc65980c71a9e3750c /root/makrai-stage/canonical.mjs \
  a0eea00e334286ffc5abab28a86e3bcf49991a6b47c7be3e7293e5e2ef00a030 /root/makrai-stage/sealCheck.mjs \
  fb9c3a7ca5ee3cec781162417f32b765ef21ffc132463468e1d496353f40e3a0 /root/makrai-stage/state.mjs \
  | sha256sum -c --strict \
  && install -m 0644 /root/makrai-stage/canonical.mjs /usr/local/lib/makrai/integrity/canonical.mjs \
  && install -m 0644 /root/makrai-stage/sealCheck.mjs /usr/local/lib/makrai/integrity/sealCheck.mjs \
  && install -m 0644 /root/makrai-stage/state.mjs /usr/local/lib/makrai/findings/state.mjs
```

Not run, in the rehearsal or on the host. It prints three lines ending `OK`. The hashes are those
of the three files at the tag v0.12.0 (179682bd).

**Content retention.** Every content version that a `/2` seal names, or that a sealed line's raising
decision version was saved under, stays listed in `data/content/index.json` in every later
release (controller ruling T6-R4). v0.13.0 lists 5.0.0, 5.1.0, 5.2.0, 5.2.1 and 5.3.0. A release
that drops one makes the documents of those seals fail to render.
`__tests__/content/content-retention.test.ts` fails if `index.json` drops one of these five or a
version's files are gone (register D-454); a release that adds a content version appends it there. In the rehearsal the `/1`
mitigation plan naming 5.2.1 was byte-identical under v0.13.0, and a data card issued under v0.13.0
from that `/1` seal rendered.

**A failed migration.** If the migrator fails in 8.3 step 4, the swap does not run when the two
are chained as the release notes give them, and v0.12.0 keeps serving. First put the checkout and
`.env` back to v0.12.0 with the first three commands of 9.2, as 9.8 says for v0.12.0. Then read
which file failed, and what it left, as the owner role (`PGU`, set at the top of section 8):

```bash
FAILED=$($C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 -Atc 'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL')
printf '%s\n' "$FAILED"
$C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 -Atc "SELECT semver FROM framework_versions WHERE status = 'published'"
$C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename = 'finding_lines'"
```

Not run on the host. The three queries ran on the build machine against a database migrated to
v0.13.0, where they printed nothing, `5.3.0` and `1`. Expect one migration name, then `5.2.1`, then
`0` if the name is `20261130100000_findings_area_lines` (nothing applied) or `1` if it is
`20261201100000_content_5_3_0` (the new schema with 5.2.1 published). Anything else: stop and say
so in the session. Find and clear the cause in the session (a lock timeout's cause is gone once
the lock holder is). People keep saving under v0.12.0 meanwhile, so BACKUP no longer holds their
work.

Once the cause is cleared, set the checkout and `.env` forward again with 8.3 steps 1 and 2. Mark
the failed migration rolled back with the v0.13.0 migrator image that `.env` now names, in the same
shell, so that `FAILED` still holds the name:

```bash
$C --profile tools run --rm --no-deps migrator npx prisma migrate resolve --rolled-back "$FAILED"
```

Not run on the host. It prints "Migration", the name, and "marked as rolled back.". In the
rehearsal the same command, with the name written out, ran against copies of the pilot-shaped
database, once for each file. After the cause was cleared, it printed that line and exited 0, and
the next migrator run printed "All migrations have been successfully applied." with only `fv_5_3_0`
published. Then take a fresh backup with 8.2's block for a release that adds a migration, as 9.8
says, and run 8.3 steps 4 and 5 again. The return of the checkout and `.env`, the `FAILED` read
on a real failure, the fresh backup and setting them forward again were not run, in the
rehearsal or on the host.

### 9.10 v0.13.1: npm out of the images

**What v0.13.1 changes.** The two images and nothing else: no application code, no content, no
migration, and no change to the compose file or nginx's (`git diff v0.13.0 v0.13.1 --
docker/docker-compose.prod.yml docker/nginx/` prints nothing). Postgres and nginx keep the pins
v0.13.0 has. So 8.2's migration block and its backup gate do not apply to this deploy, and 8.3
steps 4, 6 and 7 do not either. The 8.2 pre-check does apply, with v0.13.0 as PREV. The migrator is
still pulled in step 3: `.env` names it, and the secrets rotation script
(`ops/host/makrai-rotate-secrets.sh`) runs it. The release notes (`docs/releases/v0.13.1.md`) hold
the commands.

**Why.** The npm command-line tool in the `node:22-alpine` base image bundles cross-spawn 7.0.6
(CVE-2026-137199, GHSA-ghv9-86vm-4v8m, fixed in 7.1.0), and the image scan failed on it for
v0.13.0 (register row D-456). Neither production image needs npm. The `runner` and `migrator`
stages of `docker/Dockerfile` now delete `/usr/local/lib/node_modules/npm`, `/usr/local/bin/npm`
and `/usr/local/bin/npx`. The `builder` stage keeps npm, because the build uses it. The
deleted files stay as unreachable bytes in the image's lower layers, and the final filesystem has
none. Scanners read the final filesystem, so the finding should clear; the scan after the tag
(8.1) is the check. D-456 closes when it passes and the owner reports v0.13.1 "deployed"; until the
deploy, production still runs v0.13.0's images and their finding.

**The stand-in.** Every operator command in these runbooks is written `migrator npx prisma ...`,
and the migrator's default command is `npx prisma migrate deploy`. So the migrator image carries a
small stand-in under the name `npx`. Its source is `docker/npx-standin.sh`; the Dockerfile copies
it to `/usr/local/bin/npx` with mode 0755, after the deletion. The web image has no `npx` at all.

- It runs one tool from `/app/node_modules/.bin`, with that directory first on `PATH`, and hands
  over every later argument exactly as it came, so `migrate resolve --rolled-back "$FAILED"` reaches
  Prisma with the migration name whole.
- It takes no flags of its own and never touches the network. It never downloads or installs a
  tool.
- It refuses, with exit code 127 and one line on stderr that begins `npx stand-in:`, in four cases:
  no argument; a first argument that starts with `-` (`-y`, `--yes`, `-p`); a first argument that
  contains `/`; and a name that is not an executable file in `/app/node_modules/.bin`.
- Up to v0.14.0, Prisma's seed command was `npx tsx prisma/seed.ts`, which also came through the
  stand-in. From the release after it, the image runs its seed as one file, `node prisma/seed.mjs`.
  The operator's command is the same: `migrator npx prisma db seed`.

**Commands that work unchanged from v0.13.1 on.** Every `migrator npx prisma ...` command in
sections 6, 8 and 9 and in `troubleshooting.md`, and the call in the rotation script:
`migrate status`, `migrate resolve --rolled-back`, `migrate resolve --applied`, `db seed` and
`db pull` (from the release after v0.14.0, only as `db pull --print`), and the migrator's own
`migrate deploy`. The commands need no edit: no operator command
in `docs/runbooks`, `ops` or `.github` uses an `npx` flag or a tool other than `prisma` (and, up to
v0.14.0, `tsx` inside the seed). What a v0.13.1 migrator cannot do is run something from npm's registry or from a
path: `npx -y prisma` (written in the release notes only to show the refusal),
`npx prisma@7.10.1 ...` and `npx ./script` all exit 127. A tool that is not in
`/app/node_modules/.bin` is a change to the Dockerfile and a release; do not add one to a running
container.

Checked in local images built from eecb4f58, against a throwaway Postgres, on 3 December 2026: the
default command applied all 43 migrations; `migrate status` printed "Database schema is up to
date!"; `db seed` exited 0; `migrate resolve --rolled-back` with a name that holds a space reached
Prisma as one argument; `-y`, `--yes`, no argument, an empty name, `.`, `..`, a path and an unknown
tool each exited 127 with the `npx stand-in:` line. On a deliberately failed migration,
`migrate resolve --rolled-back` and `--applied` each exited 0, and `db pull --print` exited 0. Not
run on the host, and not run in the compose form.

**If the scan after the tag fails,** for the npm directory or for anything else, do not deploy. For
this release the scan is a stop: say so in the session, and do not run the host steps. A later
change to the base image keeps the deletions: `__tests__/lint/no-npm-in-images.test.ts` fails if
either stage stops removing the three paths, if the stand-in leaves the migrator, or if
`builder` starts deleting npm.

**Rollback to v0.13.0** is the app rollback of 9.2: the checkout back to `v0.13.0` and the two
image references in `.env` back to PREV's, then the swap. No migration ran, so 9.3 does not apply,
and the database, content 5.3.0 and the restore test's seal files stay as v0.13.0 left them. The
rollback brings back the image with the npm directory and the scan finding, and the daily scan does
not show it: it reads the latest release (`image-scan.yml`), which stays v0.13.1 after a host
rollback, so the scan stays green while production runs v0.13.0's images.

### 9.11 v0.14.0: privacy notice v3, the host jobs and a rollback to v0.13.1

**What v0.14.0 changes for an operator.** No migration (43 migrations, as v0.13.1), so 8.2's migration
block, its backup gate and 8.3 step 4 do not apply. The compose file gains `MAKRAI_ENVIRONMENT` on `nextjs`
(empty on production) and `NGINX_CONF` in nginx's mount (unset on production, so the mount is still
`default.conf`); `docker/nginx/default.conf` and both image pins are unchanged. `docker compose config --hash
nginx` printed the same hash for v0.13.1's compose file and v0.14.0's (Compose 2.35.1, run locally, not on the
host), so 8.3 steps 6 and 7 do not apply and nginx is not recreated; step 5 replaces `nextjs`, whose hash
differs. Compare the hash, not the whole `config nginx` output: that also prints `nextjs`, which nginx depends
on, and so differs by `MAKRAI_ENVIRONMENT: ""`. The release adds privacy notice version 3
(`data/legal/privacy/3.md`, a file, not a migration) and three host jobs on production: 7.5 (the error watch),
the 7.4 chain again (the synthetic script now reads the origin through the library) and 7.6 (the usage report).
On production they run in that order, after 8.4: the 7.4 pre-check expects the error watch's crontab line to
be there already, and 7.6 refuses until the checkout publishes privacy version 3. It is the first release to
go to staging first, and staging starts on it: v0.13.1's compose file cannot mount `staging.conf`, so the swap
from v0.13.1 was not rehearsed on staging. The release notes (`docs/releases/v0.14.0.md`) hold the commands.

**Privacy notice v3 at the swap.** The acceptance gate counts a row only when its version and hash are the
current ones. After the swap, an account that accepted version 2 of all three texts is asked once, on its next
page load, to accept the privacy notice's version 3: one checkbox, "Accept and continue", and it is back in
the app. The terms and the consent to storage abroad stay at version 2 and are not asked again. New accounts
accept privacy 3, terms 2 and consent 2. Consent rows are append-only: accepting adds a row and removes none.

**Privacy notice v3 on a rollback to v0.13.1.** Nothing in the database changes and no SQL is needed.
v0.13.1 knows privacy versions 1 and 2 only. An account that accepted version 3 at the gate also holds its
version 2 row, so it goes straight in. An account created on v0.14.0 holds privacy 3 only, which v0.13.1 does
not count, so it is asked once to accept privacy version 2, and can; that adds a version 2 row beside its
version 3 row. A later redeploy of v0.14.0 asks every account that holds only version 2 for version 3 again.
This was rehearsed on 4 December on throwaway containers built from the release branch and v0.13.1, not on a
host. It is the same mechanism as the rollback of v0.6.1 (9.5a), without that release's migration.

**The error watch on a rollback.** v0.13.1 prints no `APP_ERROR` lines. A watch left running after the app
goes back would count nothing and report a quiet hour every ten minutes, so the rollback takes it out of
root's crontab without an editor: `crontab -l | grep -vF 'makrai-error-watch.sh' | crontab -`, then
`crontab -l | grep -c makrai-error-watch.sh` prints `0`. Then pause the check in healthchecks, as 7.5's
rollback says.
The script and the library function stay on the host and are inert until cron runs them. With the checkout
back on v0.13.1, root's crontab then matches its `ops/host/crontab.root` (7.4's `diff` prints nothing).

**The 7.4 rollback after v0.14.0.** Reinstall v0.13.1's `makrai-lib.sh` and `makrai-synthetic.sh` by the staged,
hash-checked install in 7.4, never by the README's rollback: `crontab.root.prev` was saved before the error
watch's line existed. Take the error watch out first. v0.13.1's library has no `ping_ok_body` or
`ping_fail_body`, and `makrai-error-watch.sh` calls both, so a watch still in cron beside the old library
sends no ping and `makrai-errors` goes red by silence. So every path that puts v0.13.1's library back, the
full rollback and a 7.4 rollback after only the chain's post-check failed, first takes the error watch out
and pauses its check (7.4 says how); it stays off until the chain is run again. Until 7.5 step 3 or this chain
installs the new library, production's is v0.13.1's, prefix `27fedba505bf`.

**The usage report on a rollback.** Nothing to remove. With the checkout on v0.13.1, whose
`data/legal/published.json` lists no privacy version 3, `makrai-usage-report.sh` prints
`makrai-usage-report: privacy version 3 is not published in /srv/makrai/app; run this only once it is live`
and exits 4. That is
intended: the notice that tells people about the counting goes with the app. Keep `USAGE_REPORT_SALT`: a new
salt gives every project a new code. A redeploy of v0.14.0 makes the report run again.

None of this has run on a host.

### 9.12 v0.15.0: content 5.4.0, open items and a rollback

**Release day starts on an empty database: follow 9.12a, step by step.** It names the parts of this section that it uses, which are the
blocks for the host's files. The rest of this section, its two windows and its way back included, is for a host that keeps its records.

**Which release the host leaves.** Below, PREV is the release that runs on the host, the tag that 8.2 has you write down.
When this was written, staging ran v0.14.0 and production v0.13.1. Production goes straight to this release. The two
have the same database, the same code for answers, findings and seals, and the same journey script. Release day was
rehearsed from each.

**Two accounts must accept the current legal texts right after the swap:** the synthetic account and the platform
administrator. The texts are version 3 of the Terms and version 4 of the Privacy Notice (`data/legal/terms/3.md` and
`data/legal/privacy/4.md`, files, not a migration). Until the synthetic account has accepted, its hourly run gets 403 and
shows red. Sign in as each, tick "I accept the terms of service." and "I have read the privacy notice.", and choose
"Accept and continue". After a rollback the earlier application asks for its own
versions: whoever had accepted those goes on, and an account made under this release is asked to accept them. Rows of the new versions
stay and count again when this release returns. Until then My account wrongly calls them an older version; that is expected.

**From v0.13.1, the steps of v0.14.0 that the host has not had come with this release** (9.11):

- After 8.4: 7.5 (the error watch), then the 7.4 chain, then 7.6 (the usage report), in that order. `.env` needs
  `HC_ERRORS_PING_URL` and `USAGE_REPORT_SALT`, as those sections say. **Use the blocks of 7.5 and 7.6 in this file, not those
  of v0.14.0's notes,** which hold the hashes of two earlier files and would print `FAILED` and install nothing. For the chain
  of 7.4 (`ops/host/README.md`), the three hashes to fill in are:

```text
b4a87f65a01c5b562ba527430c6d804a3b3c4f8e6c24c9a86f87df8572c52a0b  makrai-synthetic.sh
64d6ea6c2f68767ce33665376c908e5969a77debc9047fa67902dddba0b214fe  synthetic-journey.mjs
8ea9a2bbc4a0917467d0b4d6f5dbbabb2e22f43414b7614b35ffe07fe9b54c0b  crontab.root
```

- The compose file's nginx mount gets a variable that is unset on production. It stays `default.conf`.

**What v0.15.0 changes for an operator.** Five migrations, applied in this order by one migrator run:

- `20261229193000_answer_parts` adds three columns to `decision_versions` for the parts of an answer.
- `20261229200000_erase_answer_part_texts` replaces two functions, so that the texts of those parts can be erased.
- `20261230100000_findings_by_type` adds the tables and columns of open items, of the decisions on them and of what
  is known about a project.
- `20261230110000_first_project_facts` writes one row for each value that a project's form holds, and one for each
  archived project.
- `20270102084726_content_5_4_0` publishes content 5.4.0 (`fv_5_4_0`) and marks 5.3.0 as no longer published.

So 8.2's block for a release that adds a migration applies, with its backup, and so does 8.3 step 4. nginx has a new
image digest and the same `default.conf`: 8.3 step 7a applies, and 7b does not. Postgres keeps its digest, so step 6
does not apply. From v0.14.0, `.env` needs no new line. The migrator image is smaller: it holds the Prisma command line, the
migrations and the seed, and every command in this file that uses it is written as before.

**How each file is applied.** Observed with Prisma 7 on PostgreSQL 16, by an event trigger that noted the transaction
of every statement: the first, third and fourth files each ran as one transaction. The second did not: it
committed each of its two functions and its grant by itself, although it holds function bodies, so 9.9's rule for such files is not general. The fifth is one
statement. A run that stops inside the second file can leave a replaced function behind. That is harmless: PREV
never fills the new columns, and the same statements run again on the next try.

**Each of the first four files waits at most 5 seconds for a lock.** A long query or an open transaction at that moment makes the
migrator stop. That is the case "A failed migration" below: once the query has ended, nothing else is wrong.

**Host files, in the same session.** Install this one **after 8.3 step 1 and before step 4**: the block copies it from the
checkout, which holds the earlier file until step 1, and then prints `FAILED` and installs nothing. The copy on the host sends an answer without the
version of its questions, and v0.15.0 refuses that with 422. The new copy works with both releases:

```bash
install -d -m 0700 /root/makrai-stage
install -m 0600 /srv/makrai/app/scripts/synthetic-journey.mjs /root/makrai-stage/synthetic-journey.mjs
printf '%s  %s\n' \
  64d6ea6c2f68767ce33665376c908e5969a77debc9047fa67902dddba0b214fe /root/makrai-stage/synthetic-journey.mjs \
  | sha256sum -c --strict \
  && install -m 0644 /root/makrai-stage/synthetic-journey.mjs /usr/local/lib/makrai/synthetic-journey.mjs
```

Not run on the host. It prints one line ending `OK`. In the rehearsal the new script passed all six steps against
v0.13.1 and against v0.15.0, and the old one stopped at `save` with 422 against v0.15.0.

The hourly journey answers one question. Before the swap, this must print `0`:

```bash
grep -c "^SYNTHETIC_QUESTION_ID=[\"']\?Q-IP-06[\"']\?$" /srv/makrai/app/.env
```

Not run on the host. A `1` means that the setting names Q-IP-06, whose options and names change in 5.4.0, so its hourly
answer would be marked as given to an earlier question. Choose another question first (`ops/host/README.md`, "Hourly
synthetic journey").

Install these after a migrator run that succeeded, and outside 00:00 to 01:10 UTC, so that the next restore test checks a
migrated backup with them:

```bash
install -d -m 0700 /root/makrai-stage
install -d -m 0755 /usr/local/lib/makrai/integrity /usr/local/lib/makrai/findings
install -m 0600 /srv/makrai/app/ops/host/seal-check.mjs /root/makrai-stage/seal-check.mjs
install -m 0600 /srv/makrai/app/lib/integrity/canonical.mjs /root/makrai-stage/canonical.mjs
install -m 0600 /srv/makrai/app/lib/integrity/sealCheck.mjs /root/makrai-stage/sealCheck.mjs
install -m 0600 /srv/makrai/app/lib/findings/state.mjs /root/makrai-stage/state.mjs
install -m 0600 /srv/makrai/app/lib/findings/itemState.mjs /root/makrai-stage/itemState.mjs
install -m 0600 /srv/makrai/app/ops/host/makrai-restore-test.sh /root/makrai-stage/makrai-restore-test.sh
install -m 0600 /srv/makrai/app/ops/host/makrai-auditlog-ship.sh /root/makrai-stage/makrai-auditlog-ship.sh
printf '%s  %s\n' \
  1d49eed9f96b80a1200d21e8285ca798677e34cf2921f1a9732e2905ea390bfd /root/makrai-stage/seal-check.mjs \
  36be8752c6d5a10f11f586b50be6350a94e58e738f2e45f601fba6a79d770d26 /root/makrai-stage/canonical.mjs \
  57af4e91ee5a854b77aa94beb97c500a7c57ec94064a531e27b3bc51c203c458 /root/makrai-stage/sealCheck.mjs \
  45528049bb0b0c44bc1370af4dcdc14f845955e1bcf2258e2af328d22671ed47 /root/makrai-stage/state.mjs \
  c76cb6bdb8897859f0482ed163587c5f3ae473508ba9a219895243da1022846a /root/makrai-stage/itemState.mjs \
  97cd962a8c3eb06bf2072ae22bc5c7f6f60b6f08446ce2f25c3e87680beda789 /root/makrai-stage/makrai-restore-test.sh \
  9e81ae02fa731e84363e60481d578e7e4886c253fc17ff1c66784471ab7df509 /root/makrai-stage/makrai-auditlog-ship.sh \
  | sha256sum -c --strict \
  && install -m 0644 /root/makrai-stage/seal-check.mjs /usr/local/lib/makrai/seal-check.mjs \
  && install -m 0644 /root/makrai-stage/canonical.mjs /usr/local/lib/makrai/integrity/canonical.mjs \
  && install -m 0644 /root/makrai-stage/sealCheck.mjs /usr/local/lib/makrai/integrity/sealCheck.mjs \
  && install -m 0644 /root/makrai-stage/state.mjs /usr/local/lib/makrai/findings/state.mjs \
  && install -m 0644 /root/makrai-stage/itemState.mjs /usr/local/lib/makrai/findings/itemState.mjs \
  && install -m 0755 /root/makrai-stage/makrai-restore-test.sh /usr/local/bin/makrai-restore-test.sh \
  && install -m 0755 /root/makrai-stage/makrai-auditlog-ship.sh /usr/local/sbin/makrai-auditlog-ship.sh
```

Not run on the host. It prints seven lines ending `OK`; if any ends `FAILED`, nothing is installed. The five `.mjs`
files belong together. Without `itemState.mjs` every nightly test ends
`Restore test FAILED: seals`. The next morning the log's last line ends `Restore test PASSED`. A line
`seal=<id> warnings=<n> first=<path>` is no failure (ops/host/README.md); report it in the session, because nobody is
told otherwise. Then run 7.6's install block (from v0.13.1, after the 7.4 chain), also where the report is installed already: an older SQL file
counts no answer given under 5.4.0. Its figures on findings cannot be compared with those of an earlier report.

`ops/host/51makrai-docker-origin` changed too. On Ubuntu 24.04 it names the same release as before, so it can wait for the
next time the host's files are installed.

**A restore has more steps than before.** `backup-restore.md` 4.1b and 4.4c now also block each password that was
changed or reset after the backup, and close open reset links. The list of those people can only be read from the old
database, before the restore. Without it, 4.4c cannot tell whose password had changed, and an old one works again. Each
person on the list sets a new password with "Forgot your password?", and one command there gives the platform
administrator a new one.

**Tell the teams first.** From the migration to the swap nobody can save, and most project pages fail. **Nobody may create a
project in that time**: PREV can, and a project that it creates as "Retired" counts later as one that was in use.

**There are two windows, as in 9.9.** Rehearsed on 1 January 2027 on the build machine, from v0.13.1 and from v0.14.0, each
built from its source and run with `next start`, on one organisation with 69 answers, 17 findings, four seals and three
issued documents. No container image, no nginx and no host took part. PREV behaved the same as either release.

- **W1, from the migration to the swap.** PREV refuses a save, a withdrawal and a seal with 503 and writes no row. The
  pages of the project, its stages, questions, working report, review, seal and documents answer 500. The list
  of projects, the findings pages, a question's history, the download of records and every issued PDF answer 200.
- **W2, PREV started again after the first save under 5.4.0.** The same, and once an open item is stored the findings pages
  answer 500 too. PREV wrote no row here either. Issued PDFs and earlier seals stay readable.

**What the log shows, and what is not a fault.** In W1 each page that fails writes a first line that begins `⨯ ` and ends
`: content_not_published`, with no `"code":` on it, and then stack lines. From v0.14.0 it also writes `APP_ERROR
kind=server`. In 8.4, such lines stamped before the new container's start are PREV's and are expected. The error watch counts
them: on staging, one project page opened between steps 4 and 5 keeps `staging-errors` red for an hour, and production waits
for it (section 8). Open no project page in that time. After a rollback to PREV, 9.4's third command also shows lines with
`[UnknownFindingSourceError]` and, from v0.14.0, `APP_ERROR kind=server`. They are the pages listed under W2. They do not mean
that the rollback failed.

The migrator took between 1 and 2 seconds on that small database. Run it when nobody is working, not between :05 and :12 past
the hour, when the hourly journey would meet W1 and report a fault, and run the swap straight after it.

**The rule: fix forward with a v0.15.x.** An application rollback to PREV (9.2) is an emergency stop, with the effects
above. Pause the hourly synthetic journey with the lines of 8.5 step 6, and its check, for as long as PREV serves the
migrated database: every save of the journey fails there. If the error watch has to come out of the crontab (9.11), take it
out before you pause the journey, because resuming restores the crontab as it was when you paused it. 8.5 step 11 shows
how to resume, once v0.15.0 or a restored PREV serves. A restore to BACKUP (9.3) is the only clean return, and it
loses every write since BACKUP. When PREV is v0.13.1 and v0.14.0's host jobs are already installed, 9.11 says what each of them needs
on either way back. A restore is the owner's decision, taken in the session. In the rehearsal the restored database held
the same rows as at the backup, and PREV then saved, withdrew and sealed. Going forward again from W2 printed "No pending
migrations to apply." and each of the 16 pages that were asked for opened.

**The seal files on a rollback.**

| Database | Installed files | Result |
|---|---|---|
| migrated, before the first new seal | PREV's or v0.15.0's | every seal valid |
| with seals made by v0.15.0 | v0.15.0's | every seal valid |
| the same | PREV's | each new seal `mismatch first_difference=format`, exit 1 |
| restored to BACKUP | PREV's | every seal valid |
| the same | v0.15.0's | stops, exit 2 |

After an application rollback keep the new files. After a restore to BACKUP, with the checkout back on PREV, put the
four seal files back. They are the same files in v0.13.1 and v0.14.0:

```bash
install -d -m 0700 /root/makrai-stage
install -m 0600 /srv/makrai/app/ops/host/seal-check.mjs /root/makrai-stage/seal-check.mjs
install -m 0600 /srv/makrai/app/lib/integrity/canonical.mjs /root/makrai-stage/canonical.mjs
install -m 0600 /srv/makrai/app/lib/integrity/sealCheck.mjs /root/makrai-stage/sealCheck.mjs
install -m 0600 /srv/makrai/app/lib/findings/state.mjs /root/makrai-stage/state.mjs
printf '%s  %s\n' \
  4d9fc98f1d4d0b731e04f5b5faada2a48263527e298775d182230af82f0c4202 /root/makrai-stage/seal-check.mjs \
  e4983ed1e8d28b98987a7dfeea8625a85e4212fc37384e528f58ee9673a77f96 /root/makrai-stage/canonical.mjs \
  84785ab6750020f596c789f1b6368328ed9025669669089bbe8396863fa32a7b /root/makrai-stage/sealCheck.mjs \
  f5ab10c2a8558db41b9d6472240a4a15ae3ff9e64344fd00c5c14887d80edc5b /root/makrai-stage/state.mjs \
  | sha256sum -c --strict \
  && install -m 0644 /root/makrai-stage/seal-check.mjs /usr/local/lib/makrai/seal-check.mjs \
  && install -m 0644 /root/makrai-stage/canonical.mjs /usr/local/lib/makrai/integrity/canonical.mjs \
  && install -m 0644 /root/makrai-stage/sealCheck.mjs /usr/local/lib/makrai/integrity/sealCheck.mjs \
  && install -m 0644 /root/makrai-stage/state.mjs /usr/local/lib/makrai/findings/state.mjs
```

Not run on the host. It ran on the build machine with other folders in place of the host's, and printed four lines ending
`OK`. `itemState.mjs` stays and does no harm, because nothing of PREV reads it. The new `synthetic-journey.mjs`,
`makrai-restore-test.sh` and `makrai-auditlog-ship.sh` work with either release and stay too.

**A failed migration.** PREV keeps serving, saving and sealing with 5.3.0 published, whichever file failed: each of the five was
made to fail in the rehearsal, from v0.13.1. **Do not run the swap.** Then, in this order:

1. Put the checkout and `.env` back to PREV with the first three commands of 9.2.
2. Read which file failed and what it left, as the owner role (`PGU`, set at the top of section 8):

```bash
FAILED=$($C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 -Atc 'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL')
printf '%s\n' "$FAILED"
$C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 -Atc "SELECT semver FROM framework_versions WHERE status = 'published'"
$C exec -T postgres psql -U "$PGU" -d makrai -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename = 'project_facts'"
```

Not run on the host. Expect one migration name, then `5.3.0`, then `0` for the first three files or `1` for
`20261230110000_first_project_facts` and `20270102084726_content_5_4_0`. Anything else: stop and say so in the session.

3. Find and clear the cause in the session.
4. **Set the checkout and `.env` forward again** with 8.3 steps 1 and 2. Without this step the next command and the migrator are
   PREV's, whose image does not hold the five files: it prints "No pending migrations to apply.", which looks like success,
   and a swap after it would start v0.15.0 on a database that was never migrated.
5. Mark the failed migration, in the same shell, so that `FAILED` still holds the name:

```bash
$C --profile tools run --rm --no-deps migrator npx prisma migrate resolve --rolled-back "$FAILED"
```

Not run on the host. It prints "Migration", the name, and "marked as rolled back.". Until then every migrator run stops
with P3009.

6. People kept saving meanwhile, so BACKUP no longer holds their work. Take a fresh backup with 8.2's block for a release
   that adds a migration.
7. Run 8.3 steps 4 and 5, under the same conditions as the first time: nobody working, the teams told, not between :05 and
   :12. The migrator must print "All migrations have been successfully applied.". If it prints "No pending
   migrations to apply.", stop: step 4 was missed.

In the rehearsal the resolve and the second run applied everything for each of the five. Steps 1, 4 and 6 were not
rehearsed.

**Content retention.** The release lists 5.0.0 to 5.4.0. No later release drops one (9.9).

### 9.12a v0.15.0: release day on an empty database

The owner chose on 2 January 2027 to start this release on an empty database. This is the order of that day, on staging
first and then on production. The records and accounts of the pilot are not brought over, and nothing of them can be added
later. Anyone who wants to keep something from it has to download it before step 4, so tell them the day in good time. The
platform is down from step 4 to the end of step 6; the uptime monitor reports that.

**Work from the day's own list.** This section sends you to others, and some of their commands hold blanks. When the tag and
the two image digests exist, the session writes one list for staging and one for production: every command of this section
and of those it names, in order, with every value filled in. On staging, `staging.md` section 5 says which two `curl` lines
of 8.2 and 8.4 name production and what to run in their place.

Why the jobs on the host need a step of their own: two of them remember the old database. The nightly backup refuses a
dump of less than half the size of the largest one it keeps, which would be every dump of a new database for about a
month. The nightly reconcile remembers the number of the last integrity entry, and a new database counts from 1 again.

Rehearsed on 2 January 2027 on the build machine, from records made under v0.13.1, on a PostgreSQL 16 server. The blocks
below ran with other folders in place of the host's and with stand-ins for Compose, `crontab` and `sudo`, except two: the
hourly journey of step 8 ran from its script without the host's container, and of step 10 the reconcile's program was run
and its log was not read. The application ran with `next start`, and Chrome did step 7. Not rehearsed: a container image of
the release, nginx, a host, a start from v0.14.0's records, the blocks of the other sections, and the pings to the watchdog: where a
count of `2` is named below, the rehearsal had no address to ping and printed `1`.

Run everything as root. Keep away from 00:00 to 02:30 UTC, and from :05 to :25 past the hour between steps 4 and 6. **In every new
session, so also before steps 10 and 11 and before the way back, run the block at the top of section 8 and then this one:**

```bash
OP=$(stat -c %U /srv/makrai/app)
DB=$(sed -n 's/^POSTGRES_DB=//p' /srv/makrai/app/.env)
[ "$DB" = makrai ] && [ -n "$PGU" ] && [ -n "$OP" ] && [ -n "$C" ] && type unset_env >/dev/null \
  && echo "ready: $(grep -qx 'MAKRAI_ENVIRONMENT=staging' /srv/makrai/app/.env && echo staging || echo production)"
```

Not run on the host. It prints `ready: staging` on staging and `ready: production` on production. If it prints anything else, or the other server's name, stop: the names below would be wrong. A later block that prints
`exec: -T: invalid option`, `stop: command not found` or lines that begin `usage: sudo` was run in a session without these names. It has changed no database: run the two
blocks, and then that block again.

**Step 1.** 8.2, with its block for a release that adds a migration. Write down PREV. BACKUP comes from step 4, because people can
still save until then.

**Step 2.** 8.3 steps 1, 2 and 3: the checkout, the two references in `.env`, and the pull. Fetch the new nginx image too, while the
platform still runs. Otherwise step 6 downloads it with the platform down, and stops there if the download fails:

```bash
$C pull nginx
```

Not run on the host. It ends without an error, and the running nginx does not change. Then install the backup script, which knows the
marker of step 9:

```bash
install -d -m 0700 /root/makrai-stage
install -m 0600 /srv/makrai/app/ops/host/makrai-backup.sh /root/makrai-stage/makrai-backup.sh
printf '%s  %s\n' \
  c1c39c39289ccec93fab0a32eeba9ad8e95545e03ca03808034bd7e3e1220c30 /root/makrai-stage/makrai-backup.sh \
  | sha256sum -c --strict \
  && install -m 0755 /root/makrai-stage/makrai-backup.sh /usr/local/bin/makrai-backup.sh
```

Not run on the host. It prints one line ending `OK`.

**Step 3.** Pause the hourly journey, because its account does not exist until step 7. In the healthchecks dashboard,
pause the check `makrai-synthetic` (`staging-synthetic` on staging) too.

```bash
T=$(crontab -l) && [ -n "$T" ] && printf '%s\n' "$T" | sed 's|^7 \* \* \* \* /usr/local/sbin/makrai-synthetic.sh|#v0150-pause &|' | crontab -
crontab -l | grep -c '^#v0150-pause 7 '
```

Not run on the host. It prints `1`. A second run changes nothing.

**Step 4.** Stop the application and take the backup that holds everything of the pilot:

```bash
P=$($C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT count(*) FROM pg_database WHERE datname = 'makrai_pilot'"); B=
[ "$P" = 0 ] && $C stop nextjs && sudo -u "$OP" /usr/local/bin/makrai-backup.sh \
  && B=$(ls -t /srv/makrai/backups/makrai-*.sql.gz.gpg | head -n 1)
ls -lt /srv/makrai/backups/makrai-*.sql.gz.gpg | head -n 2
echo "BACKUP=${B:-none}"
```

Not run on the host. It prints the two newest backups with their sizes, and then the name of the newest. **Write that name down as
BACKUP.** The two sizes must be close to each other. Then prove it: copy it off the server, and restore that copy beside the database it
came from. The copy leaves out a file younger than two minutes, so the block waits first:

```bash
sleep 130
[ -n "$B" ] && sudo -u "$OP" /usr/local/bin/makrai-offsite-copy.sh && sudo -u "$OP" /usr/local/bin/makrai-restore-test.sh
F=$(grep -o 'fetched=[^ ]*' /srv/makrai/restore-test.log | tail -n 1); echo "$F"
[ -n "$B" ] && [ "$F" = "fetched=$(basename "$B")" ] && tail -n 1 /srv/makrai/restore-test.log | grep -q 'Restore test PASSED$' && echo proven
```

Not run on the host. It prints `RESTORE MATCH`, the name of BACKUP after `fetched=`, and `proven`. **Go on only on `proven`.** If the first
block prints `BACKUP=none` or this one does not print `proven`, ask first whether anything was renamed:

```bash
[ "$($C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT count(*) FROM pg_database WHERE datname = 'makrai_pilot'")" = 0 ] && echo not-renamed
```

Not run on the host. On `not-renamed`, put the checkout and `.env` back to PREV with the first three commands of 9.2, start it with
`$C up -d --no-deps nextjs`, run 8.4, and find the cause. If it prints nothing, `makrai_pilot` exists, so the rename is done: go on at the
list of names below, and **do not start PREV**, which would meet the new database.

Then set the old database aside under another name, and make an empty one:

```bash
$C exec -T postgres psql -U "$PGU" -d postgres -v ON_ERROR_STOP=1 -c 'ALTER DATABASE makrai RENAME TO makrai_pilot' -c 'CREATE DATABASE makrai'
$C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT datname FROM pg_database WHERE datname LIKE 'makrai%' ORDER BY 1"
```

Not run on the host. It prints `ALTER DATABASE` and `CREATE DATABASE`, then `makrai` and `makrai_pilot`. If the first fails because
the database "is being accessed by other users", nothing has changed and nothing was created: something still has a connection open,
a job on the host for example. An application that only waits may hold none, so this refusal does not show that it was stopped. Wait a minute and run the block again. If the list shows `makrai_pilot` alone, only the second failed: run this.

```bash
$C exec -T postgres psql -U "$PGU" -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE makrai'
```

Not run on the host. It prints `CREATE DATABASE`.

**Step 5.** 8.3 step 4, the migrator. It applies every migration since the first and prints "All migrations have been successfully
applied.". The passwords of the two application roles belong to the server and not to one database, so 6.4 is not needed.
Then make the administrator's account. Choose a password of at least 12 letters and digits in the password manager; the
first sign-in asks for another one, and this one then opens nothing:

```bash
unset_env ADMIN_PASSWORD
read -rs -p 'first password for the administrator: ' V && echo && ( umask 077; printf 'ADMIN_PASSWORD=%s\n' "$V" >> /srv/makrai/app/.env ); unset V
grep -cE '^ADMIN_PASSWORD=[A-Za-z0-9]{12,}$' /srv/makrai/app/.env
grep -cE '^ADMIN_(EMAIL|NAME)=.' /srv/makrai/app/.env
$C --profile tools run --rm --no-deps migrator npx prisma db seed
```

Not run on the host. The two counts are `1` and `2`. Then it prints that the admin user was created and "Database seeded
successfully". The account's address is the value of `ADMIN_EMAIL`.

**Step 6.** 8.3 step 5 and step 7a, then 8.4. The release never meets the old database, and PREV never meets the new one, so no
error line comes from the change itself. The third line of 8.4 counts the last ten minutes, in which PREV may still have served: a
line stamped before the stop of step 4 is PREV's. **If 8.3 or 8.4 tells you to roll back, use "The way back" below, never 9.2
alone:** 9.2 would start PREV on the empty database.

**Step 7.** In a browser, sign in as the administrator and set a new password. The application signs you out: sign in again with
the new one and accept the texts. Then make the test account of the hourly journey:

1. As the administrator, create an organisation for it, with the test account's address as the first owner. Tick "Also show the
   invitation link": staging sends no mail, and on production the link helps if the mail does not arrive.
2. Open the invitation in a private window. Choose a password of at least 12 letters and digits, and nothing else in it.
   Accept the texts.
3. Create a project: its name is enough. Open its first question, Q-PP-01, choose "Yes, we compared the options", and **write
   something under "Reason (optional)"**: without a reason the journey stops. Save. Record no accepted risk on it.
4. Open the question again. Its address holds four of the values for the next block:
   `/orgs/<organisation>/projects/<project id>/stages/pre-processing/questions/Q-PP-01`. The stage is `pre-processing`.

```bash
for k in SYNTHETIC_EMAIL SYNTHETIC_PASSWORD SYNTHETIC_ORG_SLUG SYNTHETIC_PROJECT_ID SYNTHETIC_STAGE SYNTHETIC_QUESTION_ID; do
  unset_env "$k"
  read -rs -p "$k: " V && echo && ( umask 077; printf '%s=%s\n' "$k" "$V" >> /srv/makrai/app/.env ); unset V
done
grep -cE '^(SYNTHETIC_EMAIL|SYNTHETIC_PASSWORD|SYNTHETIC_ORG_SLUG|SYNTHETIC_PROJECT_ID|SYNTHETIC_STAGE|SYNTHETIC_QUESTION_ID)=.' /srv/makrai/app/.env
grep -cE '^SYNTHETIC_PASSWORD=[A-Za-z0-9]{8,}$' /srv/makrai/app/.env
sudo -u "$OP" bash -c '. /usr/local/bin/makrai-lib.sh; load_env; echo ok'
```

Not run on the host. It asks six times, in the order address, password, organisation, project id, stage, question id, and
prints `6`, `1` and `ok`.

**Step 8.** Install the host files of 9.12: first the one for the journey, then the seven for after the migration. Then, outside
:05 to :12 past the hour, let the hourly journey run again:

```bash
T=$(crontab -l) && [ -n "$T" ] && printf '%s\n' "$T" | sed 's|^#v0150-pause ||' | crontab -
crontab -l | grep -c '^7 \* \* \* \* /usr/local/sbin/makrai-synthetic.sh'
```

Not run on the host. It prints `1`. A second run changes nothing. After that, from v0.13.1, 7.5, the 7.4 chain and 7.6 in that
order, or from v0.14.0 7.6's salt line, which changes nothing where a salt exists, and its install block. Run the journey once by hand, and resume its check in the dashboard when it has
passed:

```bash
/usr/local/sbin/makrai-synthetic.sh >> /var/log/makrai/synthetic.log 2>&1; echo rc=$?
tail -n 1 /var/log/makrai/synthetic.log
```

Not run on the host. It prints `rc=0` and a line that begins `result=pass`.

**Step 9.** Tell the two nightly jobs about the new database, and take its first backup:

```bash
[ -e /srv/makrai/backups/.new-database ] || sudo -u "$OP" touch /srv/makrai/backups/.new-database
[ -e /var/lib/makrai/auditlog-state.pilot ] || [ ! -e /var/lib/makrai/auditlog-state ] || mv /var/lib/makrai/auditlog-state /var/lib/makrai/auditlog-state.pilot
ls /var/lib/makrai/auditlog-state 2>/dev/null | wc -l
sudo -u "$OP" /usr/local/bin/makrai-backup.sh \
  && tail -n 2 /srv/makrai/backup.log | grep -cE '(watchdog pinged|Backup complete\.)$'
```

Not run on the host. On this day the two counts are `0` and `2`. If the second is `1`, read the last two lines of the log: `Backup complete.`
below a warning about the watchdog is a good backup. If there is no second count, the
backup failed. In the rehearsal the first backup of the new database held
38,523 bytes and the last of the old one 491,027. Without the marker the script discarded the new one; with it, it kept it, and
the restore test then passed. With the old state the reconcile reported `chainBreaks=2`; without it, `0`. Leave both files:
once the earlier backups are gone the marker changes nothing, and the old state is read by nobody. A second run of this
block moves nothing.

Without its state the reconcile starts 26 hours back, as on its first night. If somebody logged in at the console in the last day
before the change, its entry is in the old database, and the next report counts it in `consoleLoginsWithoutEntry` and
`hashMismatches`. The nightly search for addresses in the logs now looks for the addresses of the new accounts only.

**Step 10.** The next morning, after 03:00 UTC, in a session with the two blocks that set the names:

```bash
tail -n 1 /srv/makrai/restore-test.log
tail -n 1 /var/log/makrai/auditlog-reconcile.log | grep -oE '(chainBreaks|hashMismatches|consoleLoginsWithoutEntry)=[0-9]+'
```

Not run on the host. The first line ends `Restore test PASSED`. The restore test needs one organisation, which step 7 made. The
other three end `=0`, but for the console login of step 9.

**Step 11. Delete the old database.** Do this when step 10 has passed and the release stays. **Nothing undoes it.** After it
the pilot's records are only in the backups, which run out by themselves about 43 days after the last one of the pilot, as
long as the nightly backup succeeds. The logs, which hold account and organisation ids, are kept for 90 days; one of them,
`/srv/makrai/restore-test.log`, is never shortened, so the last block keeps only its last line. The first block deletes the old
database only if the database in use holds this release and the old one does not:

```bash
N=$($C exec -T postgres psql -U "$PGU" -d makrai -Atc "SELECT count(*) FROM framework_versions WHERE semver = '5.4.0' AND status = 'published'")
O=$($C exec -T postgres psql -U "$PGU" -d makrai_pilot -Atc "SELECT count(*) FROM framework_versions WHERE semver = '5.4.0'")
echo "$N $O"
[ "$N $O" = '1 0' ] && $C exec -T postgres psql -U "$PGU" -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE makrai_pilot'
$C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT datname FROM pg_database WHERE datname LIKE 'makrai%' ORDER BY 1"
```

Not run on the host. It prints `1 0`, `DROP DATABASE` and `makrai`. If it says that the database is being accessed by other users, nothing
was deleted: wait a minute and run it again. Two other names can stand in the list. `makrai_failed_` and a time is an unfinished try of
step 5 and holds no record of anybody. `makrai_v0150` is there only if you went back and then started again from step 4; it holds what
was written in the first attempt. The next block deletes both kinds, once `makrai_pilot` is gone. It also removes what earlier steps may
have left of the pilot: the lists of names or ids from 9.5a or a restore, the ids in the restore test's log, and the pilot's
organisations in `USAGE_REPORT_EXCLUDE_ORGS`, where a new organisation with the same short name would be missing from the usage report.

```bash
N=$($C exec -T postgres psql -U "$PGU" -d makrai -Atc "SELECT count(*) FROM framework_versions WHERE semver = '5.4.0' AND status = 'published'")
P=$($C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT count(*) FROM pg_database WHERE datname = 'makrai_pilot'")
if [ "$N $P" = '1 0' ]; then
  for d in $($C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT datname FROM pg_database WHERE datname ~ '^makrai_(failed_[0-9]{6}|v0150)$'"); do
    $C exec -T postgres psql -U "$PGU" -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE $d"
  done
  rm -f /root/legal-names-kept.txt /root/legal-names-now.txt /srv/makrai/erasures-before-restore.csv /srv/makrai/access-before-restore.csv
  L=$(tail -n 1 /srv/makrai/restore-test.log); printf '%s\n' "$L" > /srv/makrai/restore-test.log
  sed -n 's/^USAGE_REPORT_EXCLUDE_ORGS=/left out of the usage report until now: /p' /srv/makrai/app/.env
  unset_env USAGE_REPORT_EXCLUDE_ORGS
  $C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT datname FROM pg_database WHERE datname LIKE 'makrai%' ORDER BY 1"
fi
```

Not run on the host. It prints `DROP DATABASE` for each of those names, the organisations that were left out of the usage report, if
there are any, and at the end the names that are left: `makrai` alone. If another name still stands there, something has it open: wait a
minute and run the block again. If it prints nothing at all, the old database is still there, or the one in use is not this release's,
and nothing was deleted. When the list shows `makrai` alone: if an organisation of the new database stood among those left out, add it again as section 7.6 says.

**If the migrator or the seed fails.** Nothing is lost: the old database is untouched. Read the message, and run the seed
again if only the seed failed. For a second try of step 5 from the start, this sets the unfinished database aside and makes
another. It does nothing while the old database still has its first name, or once the new one holds an organisation:

```bash
P=$($C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT count(*) FROM pg_database WHERE datname = 'makrai_pilot'")
R=$($C exec -T postgres psql -U "$PGU" -d makrai -Atc "SELECT to_regclass('public.organizations') IS NULL")
[ "$R" = t ] || R=$($C exec -T postgres psql -U "$PGU" -d makrai -Atc "SELECT count(*) = 0 FROM organizations")
[ "$P $R" = '1 t' ] && $C exec -T postgres psql -U "$PGU" -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE makrai RENAME TO makrai_failed_$(date -u +%H%M%S)" -c 'CREATE DATABASE makrai'
```

Not run on the host. It prints `ALTER DATABASE` and `CREATE DATABASE`.

**People who were signed in to the old platform** are sent to the sign-in page, where their account no longer exists.

**The way back, until step 11.** Fix forward with a v0.15.x where you can. This returns to PREV with every old record, and without
what was written since step 4:

```bash
[ "$($C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT count(*) FROM pg_database WHERE datname = 'makrai_pilot'")" = 1 ] \
  && $C stop nextjs \
  && $C exec -T postgres psql -U "$PGU" -d postgres -v ON_ERROR_STOP=1 --single-transaction -c 'ALTER DATABASE makrai RENAME TO makrai_v0150' -c 'ALTER DATABASE makrai_pilot RENAME TO makrai' \
  && rm -f /srv/makrai/backups/.new-database \
  && { [ ! -e /var/lib/makrai/auditlog-state.pilot ] || mv -f /var/lib/makrai/auditlog-state.pilot /var/lib/makrai/auditlog-state; } \
  && echo back
```

Not run on the host. It prints `ALTER DATABASE` twice and `back`. If it prints nothing at all, this block stopped nothing, because
`makrai_pilot` does not exist. If step 11 has not been done, an earlier run has changed the names already: go on with what follows. If it has, there is no way back. If it says that the database is being accessed by other users, no name
has changed, even if `ALTER DATABASE` stands above the message, and the application is stopped: wait a minute and run the block again. Without `back` for any other reason, stop and say so in the
session: the names are not what the next step needs. Then 9.2 with PREV's references, 8.4 (its third line also counts lines of the release that
you left), 9.12's block that puts the four seal files back, and the block
of step 3. The hourly journey stays paused for as long as PREV serves: after step 7 `.env` names the new test account, which PREV's
database does not have. If you turned back before step 7, `.env` still names the old one, and the first block of step 8 lets the
journey run again. When PREV is v0.13.1 and v0.14.0's host jobs are installed,
9.11 says what each of them needs.

**Forward again after the way back.** First both backup blocks of step 4, because people saved under PREV in between: this is the new
BACKUP. Its size must be close to the first BACKUP's; the other size shown is that of the new database. Then 8.3 steps 1 and 2, so that the checkout and `.env` name v0.15.0, and the names change back:

```bash
[ "$($C exec -T postgres psql -U "$PGU" -d postgres -Atc "SELECT count(*) FROM pg_database WHERE datname = 'makrai_v0150'")" = 1 ] \
  && $C stop nextjs \
  && $C exec -T postgres psql -U "$PGU" -d postgres -v ON_ERROR_STOP=1 --single-transaction -c 'ALTER DATABASE makrai RENAME TO makrai_pilot' -c 'ALTER DATABASE makrai_v0150 RENAME TO makrai' \
  && echo forward
```

Not run on the host. It prints `ALTER DATABASE` twice and `forward`. If it prints nothing at all, `makrai_v0150` does not exist and nothing was stopped. After a refusal, wait a minute and run it again, as on the way back. Then go on from the first step that the first attempt did not finish: step 5 if the
migrator or the seed had not passed, and from there in order; step 6 and then step 7 if the test account was not made; otherwise steps 6,
8 and 9.

---

## 10. DNS Configuration

Make sure your DNS is configured before deployment:

| Type  | Name  | Value            | TTL  |
| ----- | ----- | ---------------- | ---- |
| A     | rai   | YOUR_SERVER_IP   | 3600 |
| AAAA  | rai   | YOUR_IPV6 (opt.) | 3600 |

You can verify DNS propagation:

```bash
dig makrai.org +short
```

---

## 11. Quick Reference

Run from `/srv/makrai/app/docker`, with `$C` set as in section 8:
`C="docker compose --env-file ../.env -f docker-compose.prod.yml"`.

| Task                   | Command                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| Start all services     | `$C up -d`                                                                    |
| Stop all services      | `$C down`                                                                     |
| Deploy a release       | Section 8. The host does not build: `up -d --build` has nothing to build.     |
| View logs              | `$C logs -f`                                                                  |
| Run migrations         | `$C --profile tools run --rm --no-deps migrator`                              |
| Seed admin             | `$C --profile tools run --rm --no-deps migrator npx prisma db seed`           |
| Check container status | `$C ps`                                                                       |
| Check SSL expiry       | `openssl x509 -in /etc/ssl/makrai/fullchain.pem -noout -dates` (Origin CA, no renewal) |
| Check SSL expiry       | `echo \| openssl s_client -connect makrai.org:443 2>/dev/null \| openssl x509 -noout -dates` |

---

## 12. Operator access

Every SSH login is root's and needs two factors: the operator key, which has a passphrase and is
never loaded into `ssh-agent`, and a TOTP code from the authenticator app on the owner's phone
(ADR-0010; OD I.5). Neither opens a session alone. Two tracked files set this:
`ops/host/50-makrai-sshd.conf`, installed as `/etc/ssh/sshd_config.d/50-makrai-sshd.conf`, and
`ops/host/pam.d-sshd`, installed as `/etc/pam.d/sshd`.

- `AuthenticationMethods publickey,keyboard-interactive:pam`: the key first, then the code. The
  code is asked for only after the key has been accepted.
- The PAM auth stack asks for the code and nothing else. It has no password module, so root's
  password is never accepted over SSH, and no `nullok`, so a missing secret file refuses the login.
- `PermitRootLogin yes`, because `prohibit-password` also turns off keyboard-interactive for root
  and would lock it out of the code stage.
- sshd reads only `.ssh/authorized_keys`. The `<operator>` account has no key there, no sudo
  rule, and is not in the sudo group.

A host set up with the earlier version of this runbook put the operator in the sudo group. The
access change takes it out, and the check is that `id -nG <operator>` lists no `sudo`:

```bash
gpasswd -d <operator> sudo
id -nG <operator>
```

Every step below that asks for the key's passphrase or a code, or shows a QR code, runs in a
terminal outside the Claude app, never in its Terminal panel, which AI sessions can read. The
root password and the TOTP secret are never typed, displayed or generated in an AI session. The
Hetzner Console is a page in a browser, so it is opened only in a browser no AI tool can read:
never the Claude app's Browser pane, and never with an AI browser extension active. Close the
console tab when you are done.

### 12.1 The operator key, and the owner's own sessions

The operator key is never loaded into an SSH agent (OD I.5 (C)), and on an Ubuntu desktop that
takes one more step. GNOME Keyring's SSH agent (gnome-keyring 46.1, the default there) lists
every `~/.ssh/*.pub` key in its agent. The first time anything asks the agent to sign with a
passphrase-protected key, a desktop passphrase prompt appears. A passphrase entered there leaves
the key decrypted in the agent for the rest of the login session. So:

- Keep the key's public file outside `~/.ssh`, for example as `~/makrai-keys/makrai_operator.pub`.
  `ssh-keygen` writes it beside the private key, so move it once the key exists:

  ```bash
  mkdir -p ~/makrai-keys && mv ~/.ssh/makrai_operator.pub ~/makrai-keys/
  ```

  `ssh -i ~/.ssh/makrai_operator` and `ssh-keygen -lf ~/.ssh/makrai_operator` still work, because
  a new-format key carries its public half inside the private file.
- Type the passphrase only at an ssh prompt in a terminal, never into a desktop pop-up.
- Check that no agent holds the key. `ssh-keygen -lf ~/.ssh/makrai_operator` prints the
  fingerprint to put in place of the placeholder:

  ```bash
  ssh-add -l | grep -c '<operator fingerprint>'
  ```

  Expected: `0`. If it prints `1`, move the `.pub` file out of `~/.ssh` as above, then ask the
  keyring's agent directly. If it still lists the key, the key was decrypted into the agent:
  remove it with the second line, or log out of the desktop session.

  ```bash
  SSH_AUTH_SOCK=/run/user/$(id -u)/keyring/.ssh ssh-add -l
  SSH_AUTH_SOCK=/run/user/$(id -u)/keyring/.ssh ssh-add -d ~/.ssh/makrai_operator
  ```

  If the passphrase was typed into the keyring pop-up and its "Automatically unlock this key
  whenever I'm logged in" box was ticked, the passphrase is also saved in the login keyring,
  where neither command reaches it. Open Passwords and Keys (Seahorse), go to Login, delete the
  "Unlock password for: …makrai_operator" item, then log out of the desktop session.

The owner's own sessions:

```bash
ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server>
```

It asks for the key's passphrase, then `Verification code:`. `~/.ssh/config` has no entry for
this host.

### 12.2 The access baseline, and no agent windows

No agent connects to the production host, from v0.6.0 on (NFR-SEC-17). Up to v0.5.x the owner
could open a timed connection for an AI agent to ride, to read the host. That was tolerable while
production held two test-like accounts and no records. From v0.6.0 it holds real teams' records,
and root on the host reads the database and the backup passphrase in `.env`, so no AI session holds
a connection to the host, however short, and nothing the host prints is pasted into one (ruling
13, NFR-PRIV-05). Every step of sections 8, 9 and 12 is the owner's, in a session as in 12.1.

For the commands below the owner defines, in the session of 12.1:

```bash
SSH="ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server>"
```

What stays is the access baseline, a record of the effective access settings so that a change to
them is seen: the owner runs the access baseline below in their own session, records its output on
the owner's own machine after any change to sshd, PAM, sudoers or the authorized keys, and compares
a later run with that record there. The record holds host output (settings, hashes, key fingerprints
and group members), so it is kept outside any directory an AI session reads, never under `records/`
and never in a repository checkout. The baseline is sent as one script to `bash -s` on standard
input, byte for byte, with the locale fixed so that globs and `sort -u` order their output the same
way every time. The step that records the baseline and the later comparison use this same form:

```bash
$SSH 'bash -s' <<'EOF'
export LC_ALL=C
sshd -T | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|authenticationmethods|authorizedkeysfile|usepam) '
grep -lE '^\s*Match\b' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf
sha256sum /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf /etc/pam.d/sshd /etc/pam.d/login /etc/pam.d/common-auth /etc/pam.d/common-account /etc/pam.d/common-session /etc/pam.d/common-password /etc/pam.d/sudo /etc/pam.d/su /etc/sudoers /etc/sudoers.d/* /etc/makrai/allowed-keys.fp
for d in $(getent passwd | cut -d: -f6 | sort -u); do for f in "$d"/.ssh/authorized_keys "$d"/.ssh/authorized_keys2; do [ -f "$f" ] && ssh-keygen -lf "$f" | awk -v f="$f" '{print f, $2}'; done; done
getent group sudo admin wheel docker
getent passwd | awk -F: -v g="$(getent group sudo admin wheel docker | cut -d: -f3 | paste -sd'|')" '$4 ~ "^("g")$" {print $1, $4}'
stat -c '%a %U %n' /root/.google_authenticator
EOF
```

It covers:
- the effective authentication settings, and any `Match` block;
- the hashes of the sshd configuration and its drop-ins; of the `sshd`, `login`, `sudo` and `su`
  PAM files; of `common-auth`, `common-account`, `common-session` and `common-password`; of
  `/etc/sudoers` and every file in `/etc/sudoers.d`; and of the allowed-keys list;
- the fingerprint of every authorized key;
- the supplementary members of the `sudo`, `admin`, `wheel` and `docker` groups (the
  `getent group` line), and every account whose primary group is one of them (the line after it);
- the secret file's mode and owner. Its content changes at every login, because each code is
  recorded as used (`DISALLOW_REUSE`), so it is never hashed.

The comparison catches a change to what it covers, not other persistence, such as a cron job or a
systemd unit (ADR-0010). A package upgrade can change the hash of `/etc/ssh/sshd_config` or a
`common-*` file; the owner finds the cause before recording a new baseline.

### 12.3 Re-enrolling the TOTP code

Re-enrol after moving to a new phone, or if the secret may have been seen. Over SSH, open a
session as in 12.1 and run as root:

```bash
google-authenticator -t -d -f -r 3 -R 30 -w 3 -e 0 -Q UTF8 -l makrai-root -i makrai -s /root/.google_authenticator
```

At the Hetzner Console (12.5), when SSH is unavailable, draw the QR code with `-Q ANSI` instead:

```bash
google-authenticator -t -d -f -r 3 -R 30 -w 3 -e 0 -Q ANSI -l makrai-root -i makrai -s /root/.google_authenticator
```

If the console draws no usable QR code, run it with `-Q NONE` and type the secret key it prints
into the authenticator app by hand:

```bash
google-authenticator -t -d -f -r 3 -R 30 -w 3 -e 0 -Q NONE -l makrai-root -i makrai -s /root/.google_authenticator
```

Scan the QR code with the authenticator app, or enter the key. If the tool asks
`Enter code from app (-1 to skip):`, enter the code the app shows; never `-1`. Only the QR form
differs between the three; what the other flags set:

- `-t`: codes are time-based. `-d`: each code works once.
- `-r 3 -R 30`: at most 3 attempts per 30 seconds. `-w 3`: the previous, current and next code
  are accepted.
- `-e 0`: no emergency codes. Recovery is the Hetzner Console, so the phone stays a real second
  factor.
- `-f`: the file is written without asking. That replaces the old secret, so codes from the old
  app entry stop working.

Keep the session you re-enrolled in open until a new login as in 12.1, with a code from the new
entry, succeeds. The check prints only counts; the owner runs it from a second terminal, with
`$SSH` of 12.2:

```bash
$SSH 'stat -c "%a %U" /root/.google_authenticator; grep -cE "^[0-9]{8}$" /root/.google_authenticator; grep -cxE "\" (TOTP_AUTH|DISALLOW_REUSE)" /root/.google_authenticator'
```

Expected: `400 root`, then `0` (no emergency codes), then `2`.

### 12.4 A lost phone

If the lost phone also held the Hetzner account's two-factor authentication, first recover the
Hetzner account with its 2FA recovery material (the key-inventory row "Hetzner account 2FA
recovery"). The console sits behind that account.

The key alone opens nothing, so a lost phone closes SSH until the code is re-enrolled. Whoever
finds the phone gains nothing without the key and its passphrase. Re-enrol at the Hetzner
Console (12.5) with the console form of the command in 12.3, setting up the new entry on the
replacement phone. The new secret replaces the old one, so the lost phone's codes stop working.
There are no emergency codes to fall back on, by design.

This is a console login that is not a drill. Afterwards the owner rotates root's console
password, confirms that the break-glass notice arrived, and records the event, as set out at the
end of 12.5.

### 12.5 Recovery through the Hetzner Console

The Hetzner Console is the way back when SSH is unavailable: after a lost phone, or a change to
sshd or its PAM stack that refuses every login. Open the Hetzner Cloud Console (the web
interface, behind the Hetzner account's two-factor authentication) only in a browser no AI tool
can read: never the Claude app's Browser pane, and never with an AI browser extension active. A
re-enrolment shows the QR code and the secret on that page. Open the server's console and log in
as root with the password from the password manager. The console goes through
`/etc/pam.d/login`, never sshd, so it needs neither the key nor a code. Every console login is
recorded and announced (ADR-0010). Close the console tab when you are done.

From the console:

- **A lost phone:** re-enrol with the console form in 12.3.
- **A missing `/root/.google_authenticator`:** without `nullok` it refuses every login.
  Re-enrol with the console form in 12.3.
- **sshd or PAM refuses every login:** check the secret file, the clock and the module's log
  lines, then compare the live files with the tracked copies in the server checkout, and check
  the settings sshd is using:

  ```bash
  stat -c '%a %U' /root/.google_authenticator
  timedatectl show -p NTPSynchronized
  journalctl -u ssh --since -15min | grep -i google_authenticator
  cmp /srv/makrai/app/ops/host/pam.d-sshd /etc/pam.d/sshd
  cmp /srv/makrai/app/ops/host/50-makrai-sshd.conf /etc/ssh/sshd_config.d/50-makrai-sshd.conf
  sshd -t
  sshd -T | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|authenticationmethods|authorizedkeysfile) '
  ```

  Expected:
  - `400 root`;
  - `NTPSynchronized=yes`, since every code depends on the clock;
  - the journal lines show any error the module logged in the last 15 minutes;
  - `sshd -t` prints nothing when the configuration is valid;
  - the last command prints `permitrootlogin yes`, `passwordauthentication no`,
    `kbdinteractiveauthentication yes`, `authenticationmethods publickey,keyboard-interactive:pam`
    and `authorizedkeysfile .ssh/authorized_keys`.

  A reinstall leaves `/etc/makrai/ssh-two-factor-since` and `ssh-verbose-since` as they are. They
  record when the switch first went in (12.7), and the nightly reconcile measures from them: a later
  time would excuse the logins before it.

  To reinstall the tracked files, follow the rule for every install from the checkout into a
  root-owned path ([`ops/host/README.md`](../../ops/host/README.md), "Installing from the
  checkout"). The server checkout is owned by, and writable by, the operator account. So each
  file is first copied into a directory only root can write. That copy is compared with the
  reviewed, merged commit, and that copy is installed. A file swapped in the checkout after the
  copy is never the one installed. First compute the two sha256 values on the workstation, from
  that commit:

  ```bash
  git show <commit>:ops/host/pam.d-sshd | sha256sum
  git show <commit>:ops/host/50-makrai-sshd.conf | sha256sum
  ```

  Then run one chain at the console, with those two values in place of the placeholders. Each
  step runs only if the one before it succeeded, so a missing file, a hash that differs or a
  malformed one installs nothing and reloads nothing. `--strict` is what makes a malformed value,
  such as a placeholder left in or a hash typed one character short, a failure: without it,
  sha256sum skips that line with a warning and exits 0, and the file goes in unchecked.

  ```bash
  test -f /srv/makrai/app/ops/host/pam.d-sshd && test -f /srv/makrai/app/ops/host/50-makrai-sshd.conf \
    && install -d -m 0700 /root/makrai-stage \
    && install -m 0600 /srv/makrai/app/ops/host/pam.d-sshd /root/makrai-stage/pam.d-sshd \
    && install -m 0600 /srv/makrai/app/ops/host/50-makrai-sshd.conf /root/makrai-stage/50-makrai-sshd.conf \
    && printf '%s  %s\n' '<pam.d-sshd sha256>' /root/makrai-stage/pam.d-sshd '<50-makrai-sshd.conf sha256>' /root/makrai-stage/50-makrai-sshd.conf | sha256sum -c --strict \
    && install -m 0644 /root/makrai-stage/pam.d-sshd /etc/pam.d/sshd \
    && install -m 0644 /root/makrai-stage/50-makrai-sshd.conf /etc/ssh/sshd_config.d/50-makrai-sshd.conf \
    && sshd -t && systemctl reload ssh
  ```

After any console login that is not a drill, a lost-phone recovery included, the owner:

1. rotates root's console password. The owner generates the new one in the password manager,
   letters and digits only (ADR-0010), sets it with `passwd` at the console, and keeps it
   nowhere else;
2. confirms that the break-glass notice email arrived;
3. records the event, and the reason for it, in `records/EXECUTION-LOG.md`.

### 12.6 Erasing a file or a field on a controller's written instruction (v0.6.0)

Run only on the controller's written instruction, in the owner's own session (12.1), in a terminal
outside any AI session. The instruction's reference goes into the tombstone; keep the instruction
itself outside the repository (SRS 5.6). Here "controller" is the data controller that gave the
instruction, as in FR-EVD-05 and FR-REV-08, not the person who runs the build.

**A request from the person themselves.** This is for text in a team's records, a person's name
typed there included. A request about the person's own account name or email address, their address
in an invitation, or the name of an organisation is MAK-AI's to answer (privacy notice 9.3, 9.4 and
9.5). Answer it, and do not use the steps below. For a name, tell the organisation too. Someone may
write to privacy@makrai.org and ask for text about them in a team's records to be corrected or
erased. That is not an instruction. The organisation whose record it is decides, and it has to
answer the person, possibly within days. So pass it on to that organisation's owners the same day,
and write down when it came and when it was passed on. Tell the person that it was passed on and
that the organisation will answer. If the message does not name the organisation, ask the person
which one they mean; do not tell them which organisations hold text about them. Erase only when an
owner's written instruction comes.

Three SQL functions do the work. Each is owned by a dedicated role that cannot log in, and is
executable by no application role, so only the owner role `$PGU` (the session block of section 8)
can call them. Each takes the organisation id, sets the organisation context from it, stops with an
error unless exactly one target row matches, and writes one `tombstones` row. Run the commands from
`/srv/makrai/app/docker`, with `$C` and `$PGU` set as in section 8.

**Before.** Take from the instruction, and write down: the organisation id; the ids of the target,
which are the evidence id; or the table, the row id and the field name (for example table
`decision_versions` and field `reason`; the function accepts only the pairs it lists, and refuses
any other); or the document id and the typed field id; and the erasure code and the instruction
reference that the instruction gives. For the texts of an answer, the project id and the question
id do instead of row ids; for the texts of a finding and of its mitigations, the finding id; for
evidence and for a review's "prepared for", the project id. Never
the text to be erased: no procedure needs it, and nothing in this section prints a record field, so
nothing erased reaches the screen or a log.

Type the instruction reference and the erasure code once, at these prompts. `read -r` keeps every
character as typed, and psql receives them as variables, so a `$`, a quote or a backslash in them
cannot change the command. The functions accept any non-empty text for both, so read them against
the instruction before pressing Enter, in the order the prompts show. The ids are typed in place of
the `<...>` placeholders of the calls below; a placeholder left in makes the call find no row and
stop.

```bash
read -r -p 'Instruction reference: ' REF
read -r -p 'Erasure code: ' CODE
```

A procedure that matches no row or several rows stops with an error and changes nothing. Re-read the
instruction; do not retry with other ids. On success a call prints an empty line, because the
function returns nothing.

**An evidence file (FR-EVD-05).** Erases the file's bytes and every issued document that printed
it; the evidence row, its hash and the documents' SHA-256 stay. A file's name, label or link is a
text field, erased by the second call.

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "ref=$REF" -v "code=$CODE" <<'SQL'
select erase_evidence_bytes('<org id>', '<evidence id>', :'code', :'ref');
SQL
$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'vacuum evidence_blobs, issued_documents'
```

**A free-text field (FR-REV-08).** Erases one field's text and its salt, and every issued document
that printed it; the digest in every stored manifest stays.

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "ref=$REF" -v "code=$CODE" <<'SQL'
select erase_text_field('<org id>', '<table>', '<row id>', '<field>', :'code', :'ref');
SQL
$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'vacuum <table>, issued_documents'
```

**Earlier versions of the same record.** Changing an answer or a mitigation saves a new version and
keeps the one before it, and members can read it in the history. The call above erases one version. So
the instruction has to say whether it covers one version or all of them. If it does not say, ask the
organisation's owner before erasing, and do not confirm an erasure that left a version unasked about.
The texts under `partTexts`, below, are the exception: the form tells the people who type them that an
erasure takes them out of every version of the answer, so always erase that field in all of them.

An answer has two such texts, each in a field of its own. `reason` is the explanation. `partTexts` is
everything typed under the question's further fields, such as what was missing; those texts are kept
and erased together. If the instruction covers all the text of an answer, do the list and the erasure
below for each of the two.

For all versions of one of them, list them first. The list prints version numbers and row ids, never the
text:

```bash
read -r -p 'Organisation id: ' ORG
read -r -p 'Project id: ' PROJECT
read -r -p 'Question id: ' QUESTION
read -r -p 'Field, reason or partTexts: ' FIELD
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "project=$PROJECT" -v "question=$QUESTION" -v "field=$FIELD" <<'SQL'
select v."versionNumber", v."id" from decision_versions v
where v."orgId" = :'org' and v."projectId" = :'project' and v."questionId" = :'question' and to_jsonb(v) ->> :'field' <> ''
order by v."versionNumber";
SQL
```

No line means that an id or the field was mistyped, or that nothing is left to erase: read them again.
Compare the versions with the instruction before going on, because an erasure cannot be undone. If it
covers only some of them, erase each with the single call above, with its row id. If it covers all,
erase them together. It prints the same lines, one for each version it erased. If it prints no line,
nothing was erased: stop, and make the list again.

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "project=$PROJECT" -v "question=$QUESTION" -v "field=$FIELD" -v "ref=$REF" -v "code=$CODE" <<'SQL'
select v."versionNumber", v."id", erase_text_field(v."orgId", 'decision_versions', v."id", :'field', :'code', :'ref') from decision_versions v
where v."orgId" = :'org' and v."projectId" = :'project' and v."questionId" = :'question' and to_jsonb(v) ->> :'field' <> ''
order by v."versionNumber";
SQL
```

**Then list the decisions recorded about the same question, every time, also when the question has no answer.** A reason typed
there, for example why something cannot be found out or why a check is not done, is no part of the answer, so the list above
does not show it. Each line is the kind of decision and the row id:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "project=$PROJECT" -v "question=$QUESTION" <<'SQL'
select d."kind", d."id" from item_decisions d
where d."orgId" = :'org' and d."projectId" = :'project' and d."questionId" = :'question' and d."texts" <> ''
order by d."kind", d."number", d."id";
SQL
```

Each line is a decision of its own, perhaps by another person. Erase each one that the instruction covers with the single call
above: table `item_decisions`, the row id, field `texts`. Then make the list again. No line means that an id was mistyped or that
no decision holds a text: read the ids again.

For a finding, list every text that it and its mitigations, accepted risks, decisions and events hold.
The texts of one decision are kept and erased together, in the field `texts`; the list also names a
decision about the finding's question that belongs to no finding. Each line is the table, the field,
the record id, the number in that record, and the row id:

```bash
read -r -p 'Organisation id: ' ORG
read -r -p 'Finding id: ' FINDING
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "finding=$FINDING" <<'SQL'
select x.tbl, k.field, x.record, x.n, x.id
from (
  select 'findings' as tbl, f."id" as id, f."id" as record, 1 as n, to_jsonb(f) as j from findings f where f."orgId" = :'org' and f."id" = :'finding'
  union all select 'finding_events', e."id", e."findingId", e."findingSeq", to_jsonb(e) from finding_events e where e."orgId" = :'org' and e."findingId" = :'finding'
  union all select 'mitigation_versions', m."id", m."mitigationId", m."versionNumber", to_jsonb(m) from mitigation_versions m where m."orgId" = :'org' and m."findingId" = :'finding'
  union all select 'accepted_risks', a."id", a."findingId", a."findingSeq", to_jsonb(a) from accepted_risks a where a."orgId" = :'org' and a."findingId" = :'finding'
  union all select 'item_decisions', d."id", coalesce(d."findingId", d."id"), d."number", to_jsonb(d) from item_decisions d where d."orgId" = :'org' and (d."findingId" = :'finding' or exists (select 1 from finding_lines l where l."orgId" = d."orgId" and l."areaFindingId" = :'finding' and (l."id" = d."itemId" or (d."itemId" is null and d."findingId" is null and l."projectId" = d."projectId" and l."questionId" = d."questionId"))))
) x cross join unnest(array['title', 'description', 'reportedBy', 'reportedHow', 'reason', 'what', 'changeNote', 'closureNote', 'cancelReason', 'heldBy', 'lookAgainNote', 'texts']) as k(field)
where x.j ->> k.field <> ''
order by 1, 2, 3, 4;
SQL
```

Compare the list with the instruction **before** erasing; an erasure cannot be undone. The next command
erases one field in every line of the list that has the same table, field and record id:

- For `mitigation_versions` those lines are the versions of one mitigation.
- For `accepted_risks`, `finding_events` and a decision on a finding raised by hand the record id is the
  finding, so the lines are separate entries, perhaps by different people. If the instruction covers only some of them, do not use this
  command: erase each with the single call above, with the row id at the end of its line.

Type the table, the field and the record id. It must print one line for each line you meant. Run it
again for each other field or record:

```bash
read -r -p 'Table: ' TABLE
read -r -p 'Field: ' FIELD
read -r -p 'Record id: ' RECORD
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "table=$TABLE" -v "field=$FIELD" -v "record=$RECORD" -v "ref=$REF" -v "code=$CODE" <<'SQL'
select v."id", erase_text_field(v."orgId", :'table', v."id", :'field', :'code', :'ref') from :"table" v
where v."orgId" = :'org' and coalesce(to_jsonb(v) ->> 'mitigationId', to_jsonb(v) ->> 'findingId', v."id") = :'record'
  and to_jsonb(v) ->> :'field' <> '';
SQL
```

The name, link and label of a piece of evidence, and what a stage review was "prepared for", belong to no answer or finding.
List those of one project. Each line is the table, the field, when the row was made (UTC) and the row id:

```bash
read -r -p 'Organisation id: ' ORG
read -r -p 'Project id: ' PROJECT
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "project=$PROJECT" <<'SQL'
select x.tbl, k.field, to_char(x.made at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as made, x.id from (
  select 'evidence' as tbl, e."id" as id, e."uploadedAt" as made, jsonb_build_object('fileName', e."filename", 'url', e."url", 'label', e."label") as j from evidence e where e."orgId" = :'org' and (e."projectId" = :'project' or e."assessmentId" in (select a."id" from assessments a where a."orgId" = :'org' and a."projectId" = :'project'))
  union all select 'stage_reviews', r."id", r."openedAt", jsonb_build_object('preparedFor', r."preparedFor") from stage_reviews r where r."orgId" = :'org' and r."projectId" = :'project'
) x cross join unnest(array['fileName', 'url', 'label', 'preparedFor']) as k(field)
where x.j ->> k.field <> ''
order by 1, 3, 2, 4;
SQL
```

Erase each one that the instruction covers with the single call above. No line means that an id was
mistyped or that none of them holds a text: read the ids again. If more than one line could be meant, ask the organisation's
owner for the row id; the day alone does not settle it. A review's id is in the address of its page, and a file's in the
address of its download. The id of a link, or of a file that was erased, is in `export.json` of the team export, beside its
name or address.

A file added with v0.5.0 belongs to an assessment, not to a project. The list shows it, and the team export leaves it out.
If its day does not tell the owner which file is meant, send the owner the row id: a member who opens
`/api/v1/orgs/<short name>/evidence/<row id>` on the platform gets the file under its name, unless its bytes were erased.
The short name is the part after `/orgs/` in the address of the organisation's pages. Until then, erase none of them.

Each of the two erasing commands is one transaction: if one row fails, none is erased. Run the list
again afterwards. For an answer it must print nothing; for a finding, for the decisions about a
question, or for a project's evidence and reviews, no line that the instruction covers. A version saved while you worked shows up there.

**The same words elsewhere.** The functions erase the rows named to them and the documents that printed
those rows. Ask the organisation's owner whether the words were also typed in another answer, a decision
about another question, a finding, a mitigation, an accepted risk, a stage review's "prepared for", a field of an issued document, or the
name, link or label of a piece of evidence; each is its own call. A member can change two other places
in the application: a project's name, description and details, and a document field that has not been
issued. These changes write no erasure record, so `backup-restore.md` 4.4b cannot repeat them. When the
owner has made one, write it down with the written instruction: the date, the organisation id, the
project id and the name of the field, not the words.

No call reaches these, so name them to the owner before confirming:

- The reason typed when a document was withdrawn. If the words are there, do not confirm the erasure as
  complete: it needs a change to the platform (D-583).
- Copies that people downloaded or passed on. Ask the owner to tell everyone who received one that the
  text was erased or corrected. The platform does not know who they are.
- A download that a member began and did not receive whole. The server keeps the file in its temporary
  folder for up to six hours. After a restart in that time, it stays until the first download that is
  made more than 24 hours after it was written.
- Unsaved text in a member's browser. It is offered again for 7 days and could be saved as a new
  version, so run the list again after 7 days.

**A typed field of an issued document (FR-REV-08, `erase_typed_field`).** Erases one typed field of
an issued document, its draft value when it is equal, and the document's bytes; the document row
and its SHA-256 stay. A draft value whose field the current questions no longer have is on no screen:
this is the way to erase it.

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "ref=$REF" -v "code=$CODE" <<'SQL'
select erase_typed_field('<org id>', '<document id>', '<field id>', :'code', :'ref');
SQL
$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'vacuum issued_documents, document_draft_fields'
```

Each `VACUUM` follows its procedure and is not part of it, because `VACUUM` cannot run inside the
function's transaction (SRS 5.6). In the text-field pair, `<table>` in the `VACUUM` line is the
table of the call before it. The functions also replace the stored request digest on the other
record tables, and the old digest stays in their dead rows. After the last call, run one plain
`VACUUM` over the whole database, as the owner role:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'vacuum'
```

A plain `VACUUM` leaves a row version that an older transaction can still see, such as the 00:00
backup while it runs or a connection held open; if one of those was running, run the `VACUUM`
lines again when it has finished.

**The check.** Count the tombstones written for that instruction; the line prints only a number,
which is the number of single calls made under that instruction reference, plus one for each line that
the commands for all versions printed. Any other number means a
mistyped reference or a call that did not run: stop and find which:

```bash
$C exec -T postgres psql -U "$PGU" -d makrai -At -v ON_ERROR_STOP=1 -v "ref=$REF" <<'SQL'
select count(*) from tombstones where "instructionReference" = :'ref';
SQL
```

Then ask the organisation's owner, who is the controller that gave the instruction, to open "Check
this seal" on the stage review in the app; the platform owner holds no membership in the
organisation and cannot. It shows "valid; N erased", where N counts every erasure made on that stage
review: "valid; 1 field erased" after one field, "valid; 1 file erased" after one file (FR-REV-08,
FR-EVD-05).

**Keep the list of erasures off the server.** Restoring a backup brings back every text erased since
that backup, and takes the record of those erasures away with the rest. `backup-restore.md` 4.4b
repeats them from a list that the owner keeps. After each instruction, add the new erasures to that
list, from a terminal on the owner's own machine with `$SSH` of 12.2. It holds ids, field names, codes,
references and dates, and none of the erased text:

```bash
umask 077; LIST=~/makrai-erasures.csv; NEW=$(mktemp); touch "$LIST"
$SSH 'bash -s' > "$NEW" <<'EOF'
cd /srv/makrai/app/docker
docker compose --env-file ../.env -f docker-compose.prod.yml exec -T postgres psql -U "$(sed -n 's/^POSTGRES_USER=//p' ../.env)" -d makrai -v ON_ERROR_STOP=1 -c 'copy (select "orgId", "targetTable", "targetId", "field", "erasureCode", "instructionReference", "at" from tombstones order by "at", "id") to stdout with (format csv, header)' < /dev/null
EOF
LC_ALL=C sort -u "$LIST" "$NEW" > "$LIST.new" && wc -l "$LIST" "$LIST.new"
```

The second number must be larger than the first by the number of erasures just made, and by one more
the first time, for the header. If it is, keep the longer list. If it is not, find out why first:

```bash
mv "$LIST.new" "$LIST" && rm "$NEW"
```

The list only grows. An erasure stays on it even when the server no longer knows of it, because an
older backup may still hold the text.

Keep it where the baseline of 12.2 is kept: outside any directory that an AI session reads, and never
in a repository checkout.

The old value stays in the write-ahead log and in backups until they age out: about 31 days on the
server while nightly backups succeed, and about 41 to 42 days counting the off-site snapshots.
The requirement (NFR-PRIV-07) and the privacy notice say "about 31 days" and "about 43 days": 43 is
the operating documents' safe upper bound, which `backup-restore.md` explains. Nothing more is done
for them, unless a backup is restored: then `backup-restore.md` 4.4b repeats every erasure made
since it was taken.

### 12.7 Switching two-factor SSH on, on a new host

Production was switched on by hand in Task 23, and nothing above installs the switch from the start. A
new host, staging or a rebuilt production, is switched on here, once. Do it before part A of the README's
audit-log install, and before anything else that changes sshd. `ops/host/50-makrai-sshd.conf` holds both
`LogLevel VERBOSE` and `AuthenticationMethods publickey,keyboard-interactive:pam`. Installed alone, it would
send the code stage to Ubuntu's own `/etc/pam.d/sshd`, which asks for root's password over SSH, or refuses
root when root has none. That is read from the files, not tried. So the drop-in goes in with the tracked PAM
file, once a code is enrolled, and part A is not run on such a host.

Every step runs as root, in the owner's session (12.1), in a terminal outside the Claude app. Keep this first
session open until step 5 has passed. Never paste the QR code, the secret or a password anywhere.

1. The checks. They show that the operator has no sudo; that the drop-ins are read before any other
   setting; that no other drop-in, and no `Match` block, sets a keyword the tracked one sets (sshd keeps the
   first value it reads, and `ChallengeResponseAuthentication` is the old name of
   `KbdInteractiveAuthentication`); that root cannot log in with a password over SSH, since step 2 gives root
   one; and that the clock is synchronised, since every code depends on it:

   ```bash
   OP=$(stat -c %U /srv/makrai/app)
   id -nG "$OP" | tr ' ' '\n' | grep -cx sudo
   awk '!/^[[:space:]]*(#|$)/{print; exit}' /etc/ssh/sshd_config
   grep -HiE '^\s*(AuthorizedKeysFile|PubkeyAuthentication|KbdInteractiveAuthentication|ChallengeResponseAuthentication|PasswordAuthentication|UsePAM|PermitRootLogin|AuthenticationMethods|LogLevel|Match)\b' /etc/ssh/sshd_config.d/*.conf
   grep -ciE '^\s*Match\b' /etc/ssh/sshd_config
   S=$(sshd -T) && { ! grep -qx 'permitrootlogin yes' <<<"$S" || { grep -qx 'passwordauthentication no' <<<"$S" && grep -qx 'kbdinteractiveauthentication no' <<<"$S"; }; } && echo no-root-password-over-ssh
   timedatectl show -p NTPSynchronized
   ```

   Not run in this form. It prints `0`; then `Include /etc/ssh/sshd_config.d/*.conf`, the first setting in
   the main file; then nothing, or a cloud image's own line such as
   `/etc/ssh/sshd_config.d/50-cloud-init.conf:PasswordAuthentication no` (or a `No such file` message when
   there is no drop-in at all); then `0`; then `no-root-password-over-ssh`; then `NTPSynchronized=yes`. If
   the first line prints `1`, take the operator out of the group with `gpasswd -d "$OP" sudo` (section 12).
   If the second line is not the `Include`, if a drop-in sets `PasswordAuthentication yes` or any other
   keyword in the list, or if a `Match` block appears, stop: it would win over the tracked file. If
   `no-root-password-over-ssh` is missing, stop too: root would accept a password over SSH from step 2
   until the switch, and again after a rollback. The rollback returns the host to this checked state.
2. Root's console password, which 12.5's recovery needs, and the PAM module. Generate the password in the
   password manager, letters and digits only (ADR-0010), and type it twice at the prompt:

   ```bash
   passwd root
   passwd -S root | cut -d' ' -f1,2
   apt-get update && apt-get install -y libpam-google-authenticator
   dpkg -L libpam-google-authenticator | grep -c '/pam_google_authenticator\.so$'
   ```

   Not run in this form. After the two prompts it prints `root P`, then apt's output, then `1`.
3. Enrol the code on the owner's phone. The issuer names the phone's entry: `makrai` on production and
   `makrai-staging` on staging, so that the two are never confused. The flags are those of 12.3. Scan the QR
   code; when the tool asks `Enter code from app (-1 to skip):`, enter the code the app shows, never `-1`:

   ```bash
   read -r -p 'issuer (makrai on production, makrai-staging on staging): ' ISSUER
   [[ $ISSUER =~ ^makrai(-staging)?$ ]] \
     && google-authenticator -t -d -f -r 3 -R 30 -w 3 -e 0 -Q UTF8 -l makrai-root -i "$ISSUER" -s /root/.google_authenticator
   stat -c '%a %U' /root/.google_authenticator
   grep -cE '^[0-9]{8}$' /root/.google_authenticator
   grep -cxE '" (TOTP_AUTH|DISALLOW_REUSE)' /root/.google_authenticator
   ```

   Not run in this form. After the QR code and the code it prints `400 root`, `0` (no emergency codes) and
   `2`.
4. The switch. First compute the two sha256 values on the workstation, in the checkout, with the reviewed,
   merged release commit checked out:

   ```bash
   for p in ops/host/pam.d-sshd ops/host/50-makrai-sshd.conf; do
     git show "HEAD:$p" | sha256sum | cut -d' ' -f1
   done | paste -sd' '
   ```

   Not run in this form. It prints two hashes on one line: `pam.d-sshd`'s, then `50-makrai-sshd.conf`'s.
   On the host, check that the code is enrolled and the module installed, and save the live PAM file once,
   as the rollback copy:

   ```bash
   [ "$(stat -c '%a %U' /root/.google_authenticator)" = '400 root' ] \
     && dpkg -L libpam-google-authenticator | grep -q '/pam_google_authenticator\.so$' \
     && install -d -m 0700 /root/makrai-stage \
     && { [ -s /root/makrai-stage/pam.d-sshd.orig ] || ( umask 077; cat /etc/pam.d/sshd > /root/makrai-stage/pam.d-sshd.orig ); } \
     && test -s /root/makrai-stage/pam.d-sshd.orig && echo ready
   diff /root/makrai-stage/pam.d-sshd.orig /srv/makrai/app/ops/host/pam.d-sshd
   ```

   Not run in this form. It prints `ready`; without it, stop. A copy left empty by an interrupted run is
   taken again. Then `diff` prints how the tracked file differs from this host's. Against production's own
   file (commit 9f3e15d8) it prints only this, the code replacing the password:

   ```output
   4c4,5
   < @include common-auth
   ---
   > # ADR-0010 (OD I.5): the TOTP code replaces the password. No nullok: a missing secret refuses the login.
   > auth required pam_google_authenticator.so
   ```

   Any other difference means this release's stock file is not the one the tracked copy was made from, and
   installing the copy would change those lines too: stop, and bring the diff to the owner. One such
   difference is known and accepted. On Ubuntu 26.04 the diff also prints this hunk (staging, 18 December
   2026; on another point release the line numbers may differ):

   ```output
   47c48
   < session    required     pam_env.so envfile=/etc/default/locale
   ---
   > session    required     pam_env.so user_readenv=1 envfile=/etc/default/locale
   ```

   26.04's stock file no longer reads a user's `~/.pam_environment`; production's, and so the tracked copy,
   still does. Linux-PAM deprecated that reading in 1.5.0 and still supports it. Staging has run on the
   tracked copy since 16 December 2026, and the owner chose on 18 December 2026 to keep it, so that staging
   matches production. Go on past this hunk. Then run the install chain of 12.5 (the block
   after "Then run one chain at the console"), here in this session, with the first hash in place of
   `<pam.d-sshd sha256>` and the second in place of `<50-makrai-sshd.conf sha256>`. It stages both files,
   compares them with the two values, installs them, checks the configuration and reloads sshd, each step
   only if the one before it succeeded. It prints two lines ending `OK`, and `sshd -t` prints nothing. If
   anything else is printed, the reload may not have happened: do not write the markers, and run the
   rollback below. Otherwise write both markers, with one time. The block writes them only if the
   configuration is valid and sets the key and then the code, the live files are the staged ones, and no
   switch time is recorded yet:

   ```bash
   sshd -t \
     && sshd -T | grep -qx 'authenticationmethods publickey,keyboard-interactive:pam' \
     && sshd -T | grep -qx 'kbdinteractiveauthentication yes' \
     && cmp -s /root/makrai-stage/pam.d-sshd /etc/pam.d/sshd \
     && cmp -s /root/makrai-stage/50-makrai-sshd.conf /etc/ssh/sshd_config.d/50-makrai-sshd.conf \
     && [ ! -e /etc/makrai/ssh-two-factor-since ] \
     && install -d -m 0755 /etc/makrai \
     && T=$(date -u +%FT%TZ) && printf '%s\n' "$T" > /etc/makrai/ssh-verbose-since \
     && printf '%s\n' "$T" > /etc/makrai/ssh-two-factor-since && echo switched
   sshd -T | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|authenticationmethods|authorizedkeysfile|usepam|loglevel) ' | sort
   cat /etc/makrai/ssh-verbose-since /etc/makrai/ssh-two-factor-since
   ```

   Not run in this form. It prints `switched`; then `authenticationmethods
   publickey,keyboard-interactive:pam`, `authorizedkeysfile .ssh/authorized_keys`,
   `kbdinteractiveauthentication yes`, `loglevel VERBOSE`, `passwordauthentication no`,
   `permitrootlogin yes`, `pubkeyauthentication yes` and `usepam yes`; then the same time twice, shaped
   `2026-12-16T09:41:07Z`. The markers are what the nightly reconcile measures from: logins after
   `ssh-two-factor-since` must show the key and then the code, and before `ssh-verbose-since` a login's key
   is not logged (README, "Logins and keys"). They are written once, here. A later reinstall (12.5) leaves
   them as they are, because a later time would excuse the logins before it.
5. A new login, from a second terminal on the owner's machine, with the command in 12.1. It asks for the
   key's passphrase and then `Verification code:`. In that new session, run:

   ```bash
   journalctl _COMM=sshd _COMM=sshd-session --since -15min -o short | grep -E ': (Partial publickey|Accepted keyboard-interactive/pam) ' | sed -E 's/ from [^ ]+ port [0-9]+/ from IP port PORT/; s/SHA256:[A-Za-z0-9+\/]+/SHA256:FP/' | tail -n 2
   ```

   Not run in this form. It prints `Partial publickey for root from IP port PORT ssh2: ED25519 SHA256:FP`,
   then `Accepted keyboard-interactive/pam for root from IP port PORT ssh2`, each after the
   host name and the process (`sshd` or, from OpenSSH 9.8, `sshd-session`). The filter keeps only those two
   kinds of line, because sshd also logs `Accepted key ... found at` and `Accepted google_authenticator`,
   which are not logins. On the build machine it ran on four sample lines, one of each kind, and kept the
   two logins. If no `Verification code:` prompt came, or the filter prints fewer than two lines, the
   switch did not take effect: run the rollback below from the first session.

   Then the two refusals, from a third terminal, each with the 12.1 command. Not run in this form:
   - the command as it is, pressing Enter at each `Verification code:` prompt, ends with
     `Permission denied (keyboard-interactive).`: the key alone is refused;
   - the command with `-o PubkeyAuthentication=no` added ends at once with `Permission denied (publickey).`
     and no code prompt: no key, no code stage.

   The module allows three tries in 30 seconds (`-r 3 -R 30`), and the empty codes may count, so wait
   30 seconds before the next login. Close the first session after that, and record a new access baseline
   (12.2): the sshd and PAM hashes have changed. On staging, Step 10 item 6 then creates
   `allowed-keys.fp`, which the baseline hashes, so record it again after that item.

**If the second login fails,** go back to the first session, which is still open, and put back the saved PAM
file. The rollback removes the drop-in and both markers, so the host is as it was before step 4:

```bash
test -s /root/makrai-stage/pam.d-sshd.orig && cat /root/makrai-stage/pam.d-sshd.orig > /etc/pam.d/sshd \
  && rm -f /etc/ssh/sshd_config.d/50-makrai-sshd.conf /etc/makrai/ssh-two-factor-since /etc/makrai/ssh-verbose-since \
  && sshd -t && systemctl reload ssh && echo rolled-back
```

Not run in this form. It prints `rolled-back`. `cat` writes the saved copy into the live file, which keeps
its mode, 0644. If the first session was closed too, run the same command at the Hetzner Console (12.5),
which needs neither the key nor a code.

Staging's switch on 2026-12-16 used one chain that did step 4's three parts together, with the two hashes
typed in and the issuer `makrai-staging`. Its output was not recorded. The reconcile the owner ran on
staging on 2026-12-18 printed `singleFactorLogins=0`, and 0 for every other failing count.
