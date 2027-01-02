# Staging runbook

Commands in this file carry the words "Not run" beneath them. There is no staging host yet, so none of
them has run on one. `docs/runbooks/command-runs.json` holds the state of each.

Staging is a second, small Hetzner machine that gets every release before production does. It runs the
same compose file, the same images and the same host scripts as production, at
`https://staging.makrai.org`. The owner rents it and does every step below, in the owner's own session
([deployment.md](./deployment.md) 12.1), in a terminal outside the Claude app. No agent reaches the host,
and no output of the host is pasted into an AI session.

## 1. What staging is for

It is a place to rehearse a release exactly as production will receive it. It pulls the images by digest
from the registry, serves through Cloudflare and an Origin certificate, runs journald and root's cron, and
takes the staged, hash-checked installs of the host scripts. Until now those steps have only ever run on
production, where a mistake reaches pilot users first.

It is for the owner alone, behind Cloudflare Access, and it is not for anything else:

- No production data. The privacy notice does not cover copying users' records to a second host. Staging
  holds the synthetic account and accounts the owner registers by hand. The e2e fixture builder is not run
  on a host.
- No training, demos or other people's use.
- No email. `RESEND_API_KEY` stays empty, so the app skips sending and logs the reason
  (`lib/email/send.ts`), and the host scripts' alert mail is silent too (`makrai-lib.sh`, `_mail`: "mail
  settings are missing from .env; no alert sent"). Staging's only alerts are its own healthchecks pings.
  An invitation can be rehearsed only by taking its link from the app's log. The hourly reminder job is not
  rehearsed either: with no key it answers 500 on every run (`lib/reminders/job.ts`, `api_key_unset`), so
  staging's operator crontab leaves its line out and staging has no reminders check. Reminder emails are
  tried on production only.

## 2. What is not verified

- The monthly price of the machine and the smallest machine type that runs the stack.
- Whether the Cloudflare plan includes Access (Zero Trust). Step 1 checks it, and stops if it does not.
  Nginx basic auth is not documented as a fallback: it would need a change to `docker/nginx/staging.conf`,
  which is generated from `default.conf` and checked for drift.
- Whether the registry allows a second read-only token (step 7).
- The wording of the Cloudflare dashboard. Steps 1 and 5 and the teardown's Access line follow Cloudflare's docs as read on 8 December 2026;
  steps 3 and 4 and the teardown's DNS and certificate lines are written from memory. None of it is checked against the dashboard itself.
- That Access answers a request with a 302 and that the bypass rule in step 5 lets the host's own requests
  through. Both are expected, not seen.
- Any of the host steps on a fresh machine. The host-script installs in `ops/host/README.md` were written
  one release at a time on a host that already had the earlier ones. Step 10 gives an order that follows
  what each step needs, and the owner confirms it on the first bring-up.
- That nothing else in the repository names `makrai.org` beyond what section 8 lists. The final review of
  D-429 greps for it.

## 3. What differs from production

| Item | Production | Staging |
| --- | --- | --- |
| Name | `makrai.org` | `staging.makrai.org` |
| Machine | Hetzner CX32 | a smaller Hetzner machine. As built on 2026-12-18: Ubuntu 26.04.1 LTS, with OpenSSH 10.2p1, systemd 259, `sudo-rs` 0.2.13 as `sudo` and uutils coreutils 0.10.0 as the core tools (below the table) |
| Cloudflare record | the apex record | an A record named `staging`, proxied |
| Cloudflare Access | none | a self-hosted application on `staging.makrai.org` (step 5) |
| Origin certificate | `makrai.org` and `*.makrai.org` | its own, for `staging.makrai.org` only, with its own private key |
| `/etc/makrai/site-origin` | absent, which means production | present, holding `https://staging.makrai.org` (step 6) |
| Registry token | production's | a second classic token with `read:packages`, its own 90-day expiry and its own row in the credential register |
| Backup targets | production's Storage Box paths | its own `OFFSITE_TARGET` and `OFFSITE_AUDIT_TARGET`, in two sub-accounts of its own (Step 10 item 2). Staging's copies must never land in production's path. |
| Storage Box keys | production's | the operator's `.ssh/makrai_offsite` and root's `/root/.ssh/makrai_auditlog` are generated on staging and authorized for staging's own sub-accounts only. Copying production's keys would let staging write to production's box. |
| Healthchecks | production's checks | eight checks of its own, named `staging-` and the job (below). There is no check for the reminder job. |

Ubuntu 26.04's own tools differ from GNU and from production's where a runbook leans on them:

- Seen on staging on 2026-12-18: uutils `install` copying from `/dev/stdin` onto a file that already
  exists fails with `install: No such file or directory` and exit 1; onto a new file it works. So the
  runbooks stage a file from a pipe by removing it and writing it with a shell redirect under
  `umask 077`, never with `install ... /dev/stdin`.
- Seen on staging on 2026-12-18: uutils `install` copying a regular file onto one that already exists
  works (exit 0, the new mode applied), so the reinstall steps in these runbooks need no change. Only the
  `/dev/stdin` source fails.
- systemd 259 refuses `journalctl --since` beside `--cursor-file` ("Please specify only one of --since=,
  --cursor=, --cursor-file=, and --after-cursor="); 255 allowed it. The audit-log ship's first run, which
  has no cursor yet, used the pair and failed every hour on staging. The ship now starts a first run
  with `--since=-26h --show-cursor` instead (PR #136); seen on staging only once its install and first
  run are recorded.
- Expected from OpenSSH 10.2, not yet confirmed in staging's journal: a login is logged from
  `sshd-session`, not `sshd`. The ship, reconcile and email scan, and the part A post-check in
  `ops/host/README.md`, read both.

The keys in staging's `/srv/makrai/app/.env` that differ:

| Key | Production | Staging |
| --- | --- | --- |
| `NGINX_CONF` | unset, or `default.conf` | `staging.conf`. Only these two values are allowed. A misspelling does not stop compose: Docker makes an empty directory of that name in `docker/nginx` and nginx then fails to start. Step 7's check catches it first, and step 9's check fails if it gets through. |
| `MAKRAI_ENVIRONMENT` | unset | `staging`, exactly. `Staging` or ` staging` shows no banner, and the bring-up check fails. |
| `NEXTAUTH_URL` | `https://makrai.org` | `https://staging.makrai.org`. `AUTH_URL` stays unset: compose does not pass it to the app, so a line for it would do nothing. |
| `RESEND_API_KEY` | production's key | empty (`RESEND_API_KEY=`). `.env.example` ships a placeholder value, so it has to be cleared. |
| `EMAIL_FROM_ADDRESS` | `noreply@makrai.org` | left as section 4 of deployment.md sets it. It is only a sender name: nothing is sent while `RESEND_API_KEY` is empty. |
| Fresh secrets | production's | generated on the staging host, never copied from production's `.env`, a message or a file: `POSTGRES_PASSWORD` (and the password inside `DATABASE_URL`), the password inside `APP_DATABASE_URL`, `IDENTITY_DATABASE_URL`, `NEXTAUTH_SECRET`, `ADMIN_PASSWORD`, `REMINDER_JOB_TOKEN`, `BACKUP_PASSPHRASE` and `SYNTHETIC_PASSWORD`. Use the commands deployment.md section 4 gives (`openssl rand -base64 32`, `openssl rand -base64 24`, and the `openssl rand -hex 32` line for the identity lane). |
| `WEB_IMAGE`, `MIGRATOR_IMAGE` | the release production runs | the release staging is about to try, from the same release body (8.1 step 4) |
| `OFFSITE_TARGET`, `OFFSITE_AUDIT_TARGET` | production's | staging's own (above) |
| `SYNTHETIC_EMAIL`, `SYNTHETIC_ORG_SLUG`, `SYNTHETIC_PROJECT_ID`, `SYNTHETIC_STAGE`, `SYNTHETIC_QUESTION_ID` | production's synthetic account and project | a synthetic account and project created in the staging app (8.5, Step 11 describes them) |

Staging's eight healthchecks keys. Each check gets the job's crontab schedule, its own ping URL, and
production's grace where Step 7's block can tell which of production's checks runs on the same schedule
(a default otherwise). A staging ping sent to production's URL would satisfy production's
dead-man check, so no URL is shared.

| Key | Job |
| --- | --- |
| `HEALTHCHECK_PING_URL` | `makrai-backup.sh` |
| `HC_OFFSITE_PING_URL` | `makrai-offsite-copy.sh` |
| `HC_RESTORE_PING_URL` | `makrai-restore-test.sh` |
| `HC_AUDITSHIP_PING_URL` | `makrai-auditlog-ship.sh` |
| `HC_RECONCILE_PING_URL` | `makrai-auditlog-reconcile.sh` |
| `HC_EMAILSCAN_PING_URL` | `makrai-email-scan.sh` |
| `HC_ERRORS_PING_URL` | `makrai-error-watch.sh` (`staging-errors`, Cron `*/10 * * * *`, UTC, grace 10 minutes) |
| `HC_SYNTHETIC_PING_URL` | `makrai-synthetic.sh` (`staging-synthetic`, Cron `7 * * * *`, UTC, grace 30 minutes) |

## 4. Bring-up, in order

Follow the sections of deployment.md named here as written, except where a step says otherwise. Run
each step's checks before the next step.

### Step 1. Check that the account offers Access

In the Cloudflare dashboard select Zero Trust. If it opens an onboarding screen that asks for a team name, the account has no Zero Trust organization yet: onboarding asks for a team name, a plan (Zero Trust Free) and payment details. Cloudflare's docs say the Free plan still asks for payment details but does not charge.
Giving them is the owner's decision: if it is not settled, stop and bring it to the owner. Then open Access controls, then Applications. If the account offers Access (the page shows Create new application), go on.
If it does not, stop here and bring it to the owner to decide. Do not rent the machine first. The menu names are those of Cloudflare's docs as read on 8 December 2026; the dashboard itself has not been seen.

### Step 2. The machine, and deployment.md sections 1 to 3

Rent the machine with the operator key's public half (`~/makrai-keys/makrai_operator.pub`, or `ssh-keygen -y -f ~/.ssh/makrai_operator`) selected under SSH keys in Hetzner's create form: in the Hetzner Console a key can be selected only when the server is created, and without one it mails a root password and section 1.1's `ssh` asks for it. Then do sections 1.1 to 1.5, 2 and 3 as written. Section 3 makes a new deploy key on the
staging host: add its public key to the repository as a second read-only deploy key, beside production's.

Read the operator account's name once, from the checkout's owner. Wherever deployment.md writes
`<operator>`, use this account:

```bash
OP=$(stat -c %U /srv/makrai/app)
echo "$OP"
```

Not run. It prints the account that section 1.2 created.

### Step 3. DNS

In the Cloudflare dashboard open the zone `makrai.org`, then DNS, then Records, and add one record: type
`A`, name `staging`, IPv4 address the machine's address, proxy status Proxied, TTL Auto. The proxy is not
optional: the Origin certificate in step 4 is not trusted by browsers, and nginx accepts only
Cloudflare's addresses.

Check it from your workstation:

```bash
dig +short staging.makrai.org
```

Not run. It prints Cloudflare addresses. If it prints the machine's own address, the record is not
proxied: turn the proxy on.

### Step 4. The Origin certificate, deployment.md section 5

Do 5.1 with one change: set the hostnames to `staging.makrai.org` only, not the default pair, so that the
certificate and its private key are staging's own. Then 5.2 and 5.3 as written, with `<server>` the
staging host.

### Step 5. Cloudflare Access

In Zero Trust, Access controls, Applications, select Create new application, then Self-hosted and private, then Add public hostname. Name the application `makrai staging`;
its public hostname is `staging.makrai.org`. First read the machine's own addresses, on the staging host. The
proxied name has AAAA records, and a Hetzner machine has an IPv6 address, so a request from the host can leave by
either family:

```bash
IP4=$(ip -4 -o addr show scope global | awk '{print $4}' | cut -d/ -f1 | head -n 1)
IP6=$(ip -6 -o addr show scope global | awk '{print $4}' | cut -d/ -f1 | head -n 1)
echo "IPv4 range to enter: ${IP4:+${IP4}/32}"
echo "IPv6 range to enter: ${IP6:+${IP6}/128}"
```

Not run. It prints the two values to enter in policy 3, the machine's IPv4 address with `/32` and its IPv6
address with `/128`. If the IPv6 line is empty, the host has no global IPv6 address: enter the IPv4 range
only, and the host's requests leave by IPv4. If `ip -6 -o addr show scope global` lists more than one
address, enter each with `/128`. Both `ip` forms ran on the build machine and printed an address with its
prefix length; the staging host's output is not seen, and Hetzner's IPv6 layout is not verified. No
external "what is my address" service is used.

Give the application three policies:

1. Action Allow, include Emails, the owner's address.
2. Action Service Auth, include Service Token, the token `makrai-staging-check` (create it first, below), for the bring-up check.
3. Action Bypass, include IP ranges, the two values the block above printed: the IPv4 range, and the IPv6
   range if there is one. The synthetic journey runs on the staging host and cannot send Access headers
   (`scripts/synthetic-journey.mjs` sends none), so without this policy Access answers its first request
   and the journey fails every hour. A range of the wrong family leaves the other family open to Access:
   the host's `curl` and the journey leave by whichever family the name resolves to first, so both are
   listed. This policy is expected to work and has not been seen to.

Create the service token before the policies, under Access controls, Service credentials, Service Tokens, Create Service Token, named `makrai-staging-check`; choose a duration and note its expiry date with the token. Cloudflare shows the
client id and the client secret once. Put both in the password manager. Never put them in the repository,
a chat or a file on the host.

Check, from your workstation, that Access is in front:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://staging.makrai.org/login
```

Not run. It prints `302`, the redirect to Access's sign-in. A `403` also means Access answered. A `200`
means Access is not in front: stop.

### Step 6. The origin file

The host scripts read the origin they send requests to from this root-owned file, never from `.env`,
which the operator account can write. Run as root on the staging host:

```bash
install -d -o root -g root -m 0755 /etc/makrai
OFILE=$(mktemp)
printf '%s\n' 'https://staging.makrai.org' > "$OFILE"
install -m 0644 -o root -g root "$OFILE" /etc/makrai/site-origin
rm -f "$OFILE"
cat /etc/makrai/site-origin
stat -c '%U:%G %a' /etc/makrai/site-origin
```

Not run. It prints `https://staging.makrai.org` and then `root:root 644`. The scripts refuse any other
content, a symlink, a file that is not root's, and one that group or others can write. Never create this
file on the production host: production has none, and that is what makes its scripts use `https://makrai.org`.
Step 10 checks it through the library.

### Step 7. The environment, deployment.md sections 4 and 4.1

Do section 4 on the staging host: `cp .env.example .env`, then fill it with staging's values from section 3 of
this runbook. At the `RESEND_API_KEY` line, enter no key. Generate each secret on this host. Do not paste any
value from production.

Then set staging's own keys. The block defines `set_env` first, copied from the "Set these once per session"
block of deployment.md section 8, so that it does not depend on an earlier shell. `set_env` keeps the file's
owner and mode:

```bash
set_env() { local k="$1" v="$2" f=/srv/makrai/app/.env
  ( umask 077; V="$v" awk -v k="$k" 'index($0,k"=")==1{print k"="ENVIRON["V"];d=1;next}{print}END{if(!d)print k"="ENVIRON["V"]}' "$f" >"$f.new" ) \
  && cat "$f.new" >"$f" && rm -f "$f.new"; }
set_env NGINX_CONF staging.conf
set_env MAKRAI_ENVIRONMENT staging
set_env NEXTAUTH_URL https://staging.makrai.org
set_env RESEND_API_KEY ''
```

Not run. It prints nothing. The same four lines, with the function of deployment.md section 8, ran against a temporary copy of a `.env` on the build
machine, and each key ended with the value shown.

Check them, printing counts only:

```bash
grep -c '^NGINX_CONF=staging\.conf$' /srv/makrai/app/.env
grep -c '^MAKRAI_ENVIRONMENT=staging$' /srv/makrai/app/.env
grep -c '^NEXTAUTH_URL=https://staging\.makrai\.org$' /srv/makrai/app/.env
grep -c '^RESEND_API_KEY=.' /srv/makrai/app/.env
grep -c '^AUTH_URL=' /srv/makrai/app/.env
stat -c '%a %U' /srv/makrai/app/.env
[ -f "/srv/makrai/app/docker/nginx/$(sed -n 's/^NGINX_CONF=//p' /srv/makrai/app/.env)" ] && echo nginx-file-ok || echo 'NGINX_CONF names no file in docker/nginx'
```

Not run. It prints `1`, `1`, `1`, `0`, `0`, then `600` and the operator's name, then `nginx-file-ok`. Any
other number is a wrong line: fix it with `set_env` and run the check again. The last line catches a
misspelt `NGINX_CONF` before compose can mount a missing path.

Then create staging's eight healthchecks checks and write their ping URLs into `.env`, so that no URL is
typed, pasted or shown. The block does both through healthchecks' API (v3), with a read-write API key:

1. In your own browser, open the healthchecks.io project that holds production's checks, then its
   **Settings** page. Under **API Access**, click **Create** beside **API key** (read-write). Keep the key
   in the password manager until step 3.
2. On the staging host, as the operator, paste the block. It asks for the key at a hidden prompt. For each
   job it creates the check `staging-<job>` with the job's crontab schedule, time zone UTC and every
   notification channel. The grace is that of production's check on the same schedule when exactly one
   non-staging check has it, otherwise the default given. Then it writes the check's ping URL with `set_env`,
   which replaces any line the key already has: `.env.example` ships `HC_ERRORS_PING_URL`, and the host
   scripts read the last of two lines. `"unique":["name"]` makes healthchecks return the existing check of
   that name rather than add a second, so the block can be run again.

   ```bash
   set_env() { local k="$1" v="$2" f=/srv/makrai/app/.env
     ( umask 077; V="$v" awk -v k="$k" 'index($0,k"=")==1{print k"="ENVIRON["V"];d=1;next}{print}END{if(!d)print k"="ENVIRON["V"]}' "$f" >"$f.new" ) \
     && cat "$f.new" >"$f" && rm -f "$f.new"; }
   read -rs -p 'Healthchecks API key: ' HC_KEY; echo
   PROD=$(curl -fsS https://healthchecks.io/api/v3/checks/ -H @<(printf 'X-Api-Key: %s\n' "$HC_KEY"))
   hc() { local key="$1" name="$2" cron="$3" def="$4" g src url
     read -r g src < <(printf '%s' "$PROD" | python3 -c 'import sys,json; c=[x for x in json.load(sys.stdin).get("checks",[]) if x.get("schedule")==sys.argv[1] and not x.get("name","").startswith("staging-")]; print(int(c[0]["grace"]), "production") if len(c)==1 else print(sys.argv[2], "default")' "$cron" "$def")
     url=$(curl -fsS -X POST https://healthchecks.io/api/v3/checks/ \
         -H @<(printf 'X-Api-Key: %s\nContent-Type: application/json\n' "$HC_KEY") \
         --data "{\"name\":\"$name\",\"schedule\":\"$cron\",\"tz\":\"UTC\",\"grace\":$g,\"channels\":\"*\",\"unique\":[\"name\"]}" \
       | python3 -c 'import sys,json; print(json.load(sys.stdin)["ping_url"])') \
     && set_env "$key" "$url" && echo "$name ok, grace $g seconds ($src)" || echo "$name FAILED"; }
   hc HEALTHCHECK_PING_URL  staging-backup    '0 0 * * *'    3600
   hc HC_OFFSITE_PING_URL   staging-offsite   '30 0 * * *'   3600
   hc HC_RESTORE_PING_URL   staging-restore   '0 1 * * *'    3600
   hc HC_AUDITSHIP_PING_URL staging-auditship '5 * * * *'    1800
   hc HC_RECONCILE_PING_URL staging-reconcile '0 2 * * *'    3600
   hc HC_EMAILSCAN_PING_URL staging-emailscan '30 2 * * *'   3600
   hc HC_ERRORS_PING_URL    staging-errors    '*/10 * * * *' 600
   hc HC_SYNTHETIC_PING_URL staging-synthetic '7 * * * *'    1800
   unset HC_KEY PROD
   grep -cE '^(HEALTHCHECK_PING_URL|HC_OFFSITE_PING_URL|HC_RESTORE_PING_URL|HC_AUDITSHIP_PING_URL|HC_RECONCILE_PING_URL|HC_EMAILSCAN_PING_URL|HC_ERRORS_PING_URL|HC_SYNTHETIC_PING_URL)=https://hc-ping\.com/[0-9a-f-]{36}$' /srv/makrai/app/.env
   stat -c '%a %U' /srv/makrai/app/.env
   ```

   Not run as a recorded run. The owner ran this block on staging on 2026-12-15. It printed eight lines
   ending `ok, grace ... seconds`: four `(production)` (offsite, restore and emailscan at 7200, synthetic
   at 1800) and four `(default)`. Then it printed `8`, and `600` with the operator's name. A line ending
   `FAILED`, or a count below `8`, names a check whose URL is not in `.env`: the `curl:` line above it
   gives the cause, and the block can be run again. The eight schedules are those of
   `ops/host/crontab.operator` and `ops/host/crontab.root`.
3. In healthchecks, check that each name from `staging-backup` to `staging-synthetic` appears once. Then,
   on the same **Settings** page under **API Access**, click **Revoke** beside **API key**, so that no
   read-write key is left. The page labels in steps 1 and 3 were not checked against the live page.

Then do 4.1 with staging's own token: create a second classic token with `read:packages` only and a
90-day expiry, log the staging host in with it, and record its expiry in its own register row.

### Step 8. First deployment, deployment.md sections 6.1 to 6.5

A release has to exist (8.1). Use the release production is about to get, or the latest. Do 6.1 to 6.5 as
written. Section 6.1 starts nginx, which needs the certificate from step 4 and mounts `staging.conf`.

After 6.1, check that nginx mounted staging's file:

```bash
docker inspect -f '{{range .Mounts}}{{println .Source}}{{end}}' docker-nginx-1 | grep -c '/docker/nginx/staging\.conf$'
```

Not run. It prints `1`. `0` means nginx mounted production's file because `NGINX_CONF` is unset: set it
and run `$C up -d --no-deps nginx` from `/srv/makrai/app/docker`. If the container will not start and
`ls -ld /srv/makrai/app/docker/nginx/*` shows a directory, `NGINX_CONF` was misspelt: remove that empty
directory with `rmdir`, correct the key and run the same `up`. The inspect format ran on the build machine
against another container and printed that container's mount source.

Section 6.6 curls `https://makrai.org`. On staging use the check in step 9 instead, and open
`https://staging.makrai.org` in a browser to sign in as the administrator from this host's `.env`.

### Step 9. The bring-up check

Run this from your workstation, not the host. It goes through Cloudflare and Access with the service token,
reads the sign-in page and looks for the staging banner's first two sentences (the page's HTML writes the apostrophe
of the third as a code, so a search for the whole text would miss). Every route renders per request (the
build marks all of them as dynamic), so the banner is on every page except the global error page, and the
sign-in page serves the check.

```bash
read -r -p 'Access client id: ' CF_ID
read -rs -p 'Access client secret: ' CF_SECRET; echo
OUT=$(mktemp)
printf 'header = "CF-Access-Client-Id: %s"\nheader = "CF-Access-Client-Secret: %s"\n' "$CF_ID" "$CF_SECRET" \
  | curl -sS -K - -o "$OUT" -w '%{http_code}\n' https://staging.makrai.org/login
grep -qF 'Staging. This copy is for test data only.' "$OUT" && echo banner-ok || echo banner-missing
rm -f "$OUT"; unset CF_ID CF_SECRET
```

Not run. It prints `200` and then `banner-ok`. The curl line and the search ran against a local stand-in
server on the build machine, which showed that the service token reaches the server as two headers and the
search finds the text. What the real pages print is not seen.

Read a miss by what it printed:

- `302` or `403`: Access did not take the token. Check the token and policy 2 in step 5.
- A `52x` code, or `curl` failing: nginx or the app is down, or `NGINX_CONF` is unset and nginx is serving
  production's file, which answers a request for `staging.makrai.org` by closing the connection. Run the
  mount check in step 8, then `$C ps`.
- `200` and `banner-missing`: the page is not staging's. `MAKRAI_ENVIRONMENT` is not exactly `staging`, or the app was
  not recreated after `.env` changed. Run the env checks in step 7, then `$C up -d --no-deps nextjs`.

Staging is not up until this prints `200` and `banner-ok`.

### Step 10. Host jobs and monitoring

Set up what production runs, with staging's values. The order comes from what each step needs on the host.
Part C of the audit-log install (item 7) creates `/usr/local/lib/makrai` and `/var/lib/makrai` and installs
root's crontab, whose lines run scripts that later items install. So what that crontab and part C's own
post-check read or write is made first (item 6), and what the other crons run after part C is installed in
item 8. Two-factor SSH (item 4) comes before every other change to sshd, for the reason given there.

1. deployment.md 7.3, the log retention. Skip 7.1: Access blocks UptimeRobot, and the healthchecks pings are
   staging's alarm.
2. Two Storage Box sub-accounts, so that no key on staging can reach production's backups (section 3). In the
   Hetzner Console, in your own browser, open the Storage Box that holds production's backups and add two
   sub-accounts: one for staging's backups (`OFFSITE_TARGET`, item 3) and one for staging's audit log
   (`OFFSITE_AUDIT_TARGET`, item 5). Hetzner's API reference (docs.hetzner.cloud, read on 18 December 2026)
   lists what a sub-account has: a home directory, a password, and access settings for SSH, reachability
   from outside Hetzner's network, read-only, Samba and WebDAV. Give each sub-account its own home
   directory, such as `staging-backups` and `staging-auditlog`, because a sub-account reaches its own
   directory only. Turn SSH on, leave read-only, Samba and WebDAV off, and set outside reachability as
   production's sub-accounts have it: open one of theirs and copy it. Generate each password in the password
   manager. The console's form has not been seen, so its labels may differ from these names. Hetzner's docs
   give a sub-account's username as `uXXXXX-subX` and its host as the username followed by
   `.your-storagebox.de`; keep both usernames for items 3 and 5.
3. The backups, the off-site copy and the restore test: backup-restore.md sections 1, 5 and 6, with the install
   map and "Installing from the checkout" at the top of `ops/host/README.md`. Section 5's `OFFSITE_TARGET` is
   the backups sub-account of item 2: its username, `@`, its host, then `:`. In 1.3, run this block in place
   of its `crontab` line. It installs the operator's crontab without the hourly reminder job, which staging
   does not run (section 1), and shows that the line is not there:

   ```bash
   OP=$(stat -c %U /srv/makrai/app)
   install -d -m 0700 /root/makrai-stage
   ( umask 077 && rm -f /root/makrai-stage/crontab.operator.staging && grep -v 'makrai-reminders\.sh' /srv/makrai/app/ops/host/crontab.operator > /root/makrai-stage/crontab.operator.staging )
   crontab -u "$OP" /root/makrai-stage/crontab.operator.staging
   crontab -u "$OP" -l | grep -c 'makrai-reminders\.sh'
   crontab -u "$OP" -l | grep -c '^[0-9*]'
   ```

   Not run. It prints `0` and then `4`: no reminder line, and the four jobs of backup-restore.md 1.3 (backup,
   off-site copy, restore test and backup check). Any other number: do not go on, and show the crontab.
4. Two-factor SSH: deployment.md 12.7, with the issuer `makrai-staging`, so that the phone's entry for
   staging is not production's. Do it before item 5 and before anything else that changes sshd. Part A of
   the audit-log install puts in `ops/host/50-makrai-sshd.conf`, and that one file holds both
   `LogLevel VERBOSE` and `AuthenticationMethods publickey,keyboard-interactive:pam`. Installed before a code
   is enrolled and before `/etc/pam.d/sshd` is replaced, it would send the code stage to Ubuntu's own PAM
   stack, which asks for root's password over SSH, or refuses root when it has none. That is read from the
   files, not tried. 12.7 installs the drop-in and the PAM file together, and writes both markers,
   `ssh-two-factor-since` and `ssh-verbose-since`, with the same time. Keep its first session open until its
   second login has passed, and have 12.5's recovery through the Hetzner Console ready.
5. `ops/host/README.md`, "Audit log: ship, reconcile, daily email scan (Task 22)", part B: the audit-log key,
   on the audit-log sub-account of item 2. Skip part A: item 4 installed the same drop-in and wrote
   `/etc/makrai/ssh-verbose-since`, which part C's pre-check looks for. In part B, `<auditlog-user>` is that
   sub-account's username and `<auditlog-host>` its host. The ED25519 host key Hetzner publishes for Storage
   Boxes is `SHA256:XqONwb1S0zuj5A1CDxpOSuD2hnAArV1A3wKY7Z3sdgM` (docs.hetzner.com, Storage Box, "SSH host
   keys", read on 18 December 2026). Then, as root, set `OFFSITE_AUDIT_TARGET` and check that the two
   targets are two different sub-accounts:

   ```bash
   set_env() { local k="$1" v="$2" f=/srv/makrai/app/.env
     ( umask 077; V="$v" awk -v k="$k" 'index($0,k"=")==1{print k"="ENVIRON["V"];d=1;next}{print}END{if(!d)print k"="ENVIRON["V"]}' "$f" >"$f.new" ) \
     && cat "$f.new" >"$f" && rm -f "$f.new"; }
   read -r -p 'audit-log sub-account username: ' AU
   B=$(sed -n 's/^OFFSITE_TARGET=\([^@]*\)@.*/\1/p' /srv/makrai/app/.env)
   if [[ ! $B =~ ^u[0-9]+-sub[0-9]+$ ]]; then echo 'OFFSITE_TARGET is not a sub-account: fix item 3 first'
   elif [[ ! $AU =~ ^u[0-9]+-sub[0-9]+$ || $AU == "$B" ]]; then echo 'not the audit-log sub-account: run again'
   else set_env OFFSITE_AUDIT_TARGET "$AU@$AU.your-storagebox.de:" \
     && A=$(sed -n 's/^OFFSITE_AUDIT_TARGET=\([^@]*\)@.*/\1/p' /srv/makrai/app/.env) \
     && [[ $A =~ ^u[0-9]+-sub[0-9]+$ && $A != "$B" ]] && echo two-sub-accounts; fi
   stat -c '%a %U' /srv/makrai/app/.env
   ```

   Not run on a host. It prints `two-sub-accounts`, then `600` and the operator's name. It writes
   nothing when `OFFSITE_TARGET` is not a sub-account's (fix item 3 first), or when the name given is not a
   sub-account's or is the backups one (run the block again with the audit-log sub-account's username; a
   later run replaces the line). On the build machine it ran against a scratch file: the backups
   sub-account's name and a main account's were refused and not written, a second sub-account printed
   `two-sub-accounts`, a third given next replaced it, the mode stayed 600, and a directory-style
   `OFFSITE_TARGET` was refused. Step 8 (the first deployment) comes before part C, which needs
   `WEB_IMAGE` in `.env`.
6. Before part C, two things it needs that no document in the repository creates. The first is
   `/etc/makrai/allowed-keys.fp`, which the reconcile in part C's post-check refuses to run without. It lists
   the fingerprints of the keys the host lets in, one `SHA256:<fingerprint> <label>` line each. Logins are
   as root (deployment.md section 12), so the list comes from root's `authorized_keys`, and the labels are
   numbered. The second is the two logs that root's crontab appends to. Without them, cron creates them
   at its own umask the first time a line fires. Run as root:

   ```bash
   AFILE=$(mktemp)
   ssh-keygen -lf /root/.ssh/authorized_keys | awk '{printf "%s authorized-%d\n", $2, NR}' > "$AFILE"
   cat "$AFILE"
   [ -s "$AFILE" ] && [ "$(grep -cE '^SHA256:[A-Za-z0-9+/]{43} authorized-[0-9]+$' "$AFILE")" = "$(wc -l < "$AFILE")" ] \
     && install -d -o root -g root -m 0755 /etc/makrai \
     && install -m 0644 -o root -g root "$AFILE" /etc/makrai/allowed-keys.fp
   rm -f "$AFILE"
   stat -c '%U:%G %a %n' /etc/makrai/allowed-keys.fp
   install -d -m 0700 /var/log/makrai
   for f in synthetic error-watch; do
     [ -e "/var/log/makrai/$f.log" ] || install -m 0600 /dev/null "/var/log/makrai/$f.log"
   done
   stat -c '%a %U:%G %n' /var/log/makrai/synthetic.log /var/log/makrai/error-watch.log
   ```

   Not run. It prints one `SHA256:... authorized-<n>` line per key in root's `authorized_keys`, then
   `root:root 644 /etc/makrai/allowed-keys.fp`, then `600 root:root` for each of the two logs. If the
   first part prints nothing or the `stat` fails, the list was not installed: root has no readable
   `authorized_keys`, or a line in it is not a key. The list has no secret in it. Mode 0644 matches the
   origin file in step 6; the reconcile reads it as root, and the access baseline in section 12 hashes it.
   When a key is replaced later, the README's "Key rotation" note says how the list changes.
7. The same section's part C. It installs the scripts, creates the other directories and installs root's
   crontab, which already carries the synthetic and error-watch lines. Until items 9 and 10 install those two
   scripts, cron's runs of them fail into the logs from item 6, and their two checks may go red. A new host
   has no crontab, which is what part C's pre-check expects.
8. What the crontabs run that part C does not install: the seal check's five files, which the restore test
   mounts and refuses to run without. Do this before 01:00 UTC, when the restore test first runs. The hashes
   come from the workstation, as the README's "Installing from the checkout" requires. In the checkout on the
   workstation, with the release commit checked out:

   ```bash
   for p in ops/host/seal-check.mjs lib/integrity/canonical.mjs lib/integrity/sealCheck.mjs lib/findings/state.mjs lib/findings/itemState.mjs; do
     git show "HEAD:$p" | sha256sum | cut -d' ' -f1
   done | paste -sd' '
   ```

   Not run. It prints five hashes on one line. On the staging host, as root, paste that line at the prompt:

   ```bash
   read -r -p 'five sha256 values from the workstation, in order: ' -a H
   cd /srv/makrai/app
   [ "${#H[@]}" = 5 ] \
     && install -d -m 0700 /root/makrai-stage \
     && install -m 0600 ops/host/seal-check.mjs /root/makrai-stage/seal-check.mjs \
     && install -m 0600 lib/integrity/canonical.mjs /root/makrai-stage/canonical.mjs \
     && install -m 0600 lib/integrity/sealCheck.mjs /root/makrai-stage/sealCheck.mjs \
     && install -m 0600 lib/findings/state.mjs /root/makrai-stage/state.mjs \
     && install -m 0600 lib/findings/itemState.mjs /root/makrai-stage/itemState.mjs \
     && printf '%s  /root/makrai-stage/%s\n' "${H[0]}" seal-check.mjs "${H[1]}" canonical.mjs "${H[2]}" sealCheck.mjs "${H[3]}" state.mjs "${H[4]}" itemState.mjs | sha256sum -c --strict \
     && install -d -m 0755 /usr/local/lib/makrai/integrity /usr/local/lib/makrai/findings \
     && install -m 0644 /root/makrai-stage/seal-check.mjs /usr/local/lib/makrai/seal-check.mjs \
     && install -m 0644 /root/makrai-stage/canonical.mjs /usr/local/lib/makrai/integrity/canonical.mjs \
     && install -m 0644 /root/makrai-stage/sealCheck.mjs /usr/local/lib/makrai/integrity/sealCheck.mjs \
     && install -m 0644 /root/makrai-stage/state.mjs /usr/local/lib/makrai/findings/state.mjs \
     && install -m 0644 /root/makrai-stage/itemState.mjs /usr/local/lib/makrai/findings/itemState.mjs
   ```

   Not run. The hash check prints five lines ending `OK`, and if any ends `FAILED` nothing is installed. The seal
   files are proved by the restore test's first run, the morning after:

   ```bash
   grep -oE 'seals=[0-9]+ valid=[0-9]+ mismatched=[0-9]+' /srv/makrai/restore-test.log | tail -n 1
   tail -n 1 /srv/makrai/restore-test.log
   ```

   Not run. The first line shows equal counts and `mismatched=0`, and the second ends `Restore test PASSED`. A
   pass without the `seals=` line ran an older script.
9. The synthetic journey: deployment.md 7.4 and `ops/host/README.md`, "Hourly synthetic journey (Task 20b)",
   with the chain that installs `makrai-lib.sh` before the script. Step 6 has to be done first. Create the
   synthetic account and project in the staging app, as 8.5 Step 11 describes, then add its six keys with the
   block below, in place of the README's Pre-check B. Skip Pre-check A: it saves the previous release's
   crontab as a rollback copy, and part C has already replaced root's crontab, so there is none to save.
10. The error watch: deployment.md 7.5.

Not installed on staging: the console break-glass hook of ADR-0010 (`makrai-break-glass-session` and
`pam.d-login` in the README's install map). The tracked `pam.d-login` is a whole copy of production's
`/etc/pam.d/login`. On 18 December 2026 staging's own file was compared with it: the tracked copy adds
the hook line and a `pam_lastlog.so` block that 26.04's file does not have. The hook would not keep the
reconcile green on staging either. Staging sends no email, so the hook's notice would fail
(`notice=failed:config`) and the reconcile would count it in `noticeFailures`. The owner chose on
18 December 2026 to leave the hook off. A Hetzner Console login on staging therefore writes no integrity
entry and sends no notice. The next nightly reconcile counts it in `consoleLoginsWithoutEntry`, a failing
field, and its check goes red. 12.5's "confirm that the break-glass notice email arrived" does not apply
on staging. Use the console on staging for recovery only.

The six synthetic keys, from the password manager at a hidden prompt. The block defines `OP` and `unset_env`
itself. The password is letters and digits only, at least 8 of them. `HC_SYNTHETIC_PING_URL` went in with
step 7:

```bash
OP=$(stat -c %U /srv/makrai/app)
unset_env() { local k="$1" f=/srv/makrai/app/.env
  ( umask 077; awk -v k="$k" 'index($0,k"=")!=1' "$f" >"$f.new" ) \
  && cat "$f.new" >"$f" && rm -f "$f.new"; }
for k in SYNTHETIC_EMAIL SYNTHETIC_PASSWORD SYNTHETIC_ORG_SLUG SYNTHETIC_PROJECT_ID SYNTHETIC_STAGE SYNTHETIC_QUESTION_ID; do
  unset_env "$k"
  read -rs -p "$k: " V && echo && ( umask 077; printf '%s=%s\n' "$k" "$V" >> /srv/makrai/app/.env ); unset V
done
grep -cE '^(SYNTHETIC_EMAIL|SYNTHETIC_PASSWORD|SYNTHETIC_ORG_SLUG|SYNTHETIC_PROJECT_ID|SYNTHETIC_STAGE|SYNTHETIC_QUESTION_ID)=.' /srv/makrai/app/.env
grep -cE '^SYNTHETIC_PASSWORD=[A-Za-z0-9]{8,}$' /srv/makrai/app/.env
sudo -u "$OP" bash -c '. /usr/local/bin/makrai-lib.sh; load_env; echo ok'
```

Not run. It asks six times and prints `6`, `1` and `ok`. A wrong count names a key that is empty or a password
outside the format: run the loop again, which replaces each line. The last line proves that the new lines
cannot break the operator's backup jobs, which source the file under `set -u`. The loop and the first two
`grep` lines ran against a temporary file on the build machine with stand-in values; the `sudo` line needs the
installed library and the real `.env`.

Not part of bring-up: deployment.md 7.6, the usage report. The first release that changes it installs it
here, so that its install is rehearsed.

When the synthetic chain and the post-check have run, check that the library reads staging's origin, and that
the journey passed:

```bash
bash -c '. /usr/local/bin/makrai-lib.sh; site_origin'
tail -n 8 /var/log/makrai/synthetic.log
```

Not run. The first line prints `https://staging.makrai.org`. The tail ends `result=pass`, with `step=signin
status=302` and `step=save status=201` before it. After the next :07 the `staging-synthetic` check shows a
ping and is green. If the first line prints `https://makrai.org`, the origin file is missing; if it prints
`makrai: site origin file /etc/makrai/site-origin is not usable`, the file is wrong (step 6). In both cases
nothing was sent.

## 5. Releases: staging first

This applies once staging is up, and only while it is. Staging is up when step 10 has been finished and its last
check has passed: the library reads staging's origin, the synthetic log ends `result=pass`, and
`staging-synthetic` is green. Until then deployment.md section 8 runs as written, and the D-429 release itself is
deployed before staging exists. The rule is in deployment.md section 8, "Staging first". Three cases skip it, and
in each the release notes say that staging was skipped and why:

- Staging is down, or taken down (section 7).
- Staging is broken for a reason other than the release under test: the machine is gone, the certificate has
  expired, or Access is misconfigured. A release that fails on staging is not that case: it stays on staging.
- An urgent fix-forward (deployment.md 9.9), when the owner says so.

On the staging host:

- v0.15.0 starts on an empty database: deployment.md 9.12a gives the order of that day, on staging too.
- Run 8.2 to 8.4 as written, except the first `curl` line of 8.2 and the first of 8.4. Both name
  `https://makrai.org`, which from the staging host is production. Run on staging, each prints production's `200`,
  a green line about the wrong host that says nothing about staging, so never run the literal. Use staging's name:

  ```bash
  curl -s -o /dev/null -w '%{http_code}\n' https://staging.makrai.org/login
  ```

  Not run. From the staging host it should print `200`, the request passing Access through the bypass rule for
  the host's own addresses (step 5). That is expected, not seen. `302` means Access did not take the host's
  address: run step 9's check from your workstation instead, which also checks the banner, and expect `200` and
  `banner-ok`.
- 8.3 step 7 and 9.2 test nginx with `docker/nginx/default.conf` itself, on staging too. `staging.conf` differs
  from it in two `server_name` lines only (`node scripts/staging-nginx.mjs --check` fails on any other
  difference), so the test still proves that the file staging mounts parses. A fault in those two lines shows
  only in step 9's check. A change to `staging.conf` is a change to `default.conf`, so 8.3 step 7b applies,
  with its restart of `docker-nginx-1`.
- Everything else in sections 8 and 9 is the same, including the backup before a migration. 9.3 step 4 sends the
  owner to backup-restore.md 4.6, which has the same literal `curl`: see section 8.

Production waits until, on staging, all three hold: the `staging-synthetic` check is green with a ping later
than the swap, the error watch has been quiet for an hour, and the release's own checks pass. Quiet means that
`staging-errors` is green and that the last run, an hour or more after the swap, has a summary that starts
`0 APP_ERROR kind=server lines, ` and goes on with the client count and `kind=client line` or `kind=client lines`
(the word is `line` for exactly one). A summary that starts `0 new APP_ERROR kind=server lines` is the hold after a
server error and does not count, however long ago the swap was. Read it on the staging host:

```bash
tail -n 8 /var/log/makrai/error-watch.log
```

Not run. It shows the last run, with its `error-watch window=` line and its summary, as 7.5 describes. A failed
release stays on staging. Fix it forward, or return staging with section 9.

## 6. Keeping staging current

Staging runs the release production will run next, not the one it runs now. After production deploys, staging
stays on that release until the next one is cut. A release that changes `docker/nginx/default.conf` also
changes `docker/nginx/staging.conf` (the drift test fails otherwise), and the checkout brings both. When a
release changes a host script, install it on staging first by the same staged, hash-checked chain
`ops/host/README.md` gives production, and check its hash against the merged commit.

The Origin certificate lasts 15 years and Cloudflare sends no reminder: put its `notAfter` date in a
calendar. The registry token lasts 90 days: renew it as 4.1 says, in its own register row.

## 7. Taking staging down

Taking staging down ends "staging first" (section 5): from then on, deployment.md section 8 runs as written, and
each release's notes say that staging was skipped. Remove it in this order, so that nothing alerts or answers for
a host that is gone:

1. Pause or delete the eight `staging-` checks in healthchecks.
2. Delete the Access application (Access controls, Applications) and the service token (Access controls, Service credentials, Service Tokens) in Zero Trust.
3. Delete the `staging` DNS record in Cloudflare.
4. Delete the second deploy key in the repository's settings, and the second registry token in GitHub.
5. Delete the Origin certificate for `staging.makrai.org` in Cloudflare.
6. Delete its Storage Box sub-account or directory, once the owner is sure nothing there is wanted.
7. Delete the machine in the Hetzner console. Its volumes go with it, and they hold test data only.

## 8. Names of production in the runbooks and scripts

These lines name `https://makrai.org` or `makrai.org`. Production's runbooks keep them. Several of them check or
report production, so run from the staging host they pass or fail about the wrong machine. On staging:

- deployment.md 4 (`NEXTAUTH_URL`, `EMAIL_FROM_ADDRESS`): staging's values are in section 3.
- 5.1 (certificate hostnames): step 4.
- 6.6 (the `curl` and the browser): step 8.
- 7.1 (UptimeRobot): not set up on staging.
- 7.4 (prose naming the journey's origin): the origin comes from `/etc/makrai/site-origin`.
- 8.2 and 8.4 (the first `curl` line of each): they reach production from the staging host and print production's
  `200`. Never run the literal. Use the staging line in section 5, and step 9's check.
- 10 (`dig makrai.org`): step 3 checks the staging name.
- 11 (the `openssl s_client` line): use `staging.makrai.org:443`, from your workstation.
- 8.5 steps 1 and 4c (the Resend domain and the registrar): production only.
- backup-restore.md 4.6, "Verify the restore", reached from deployment.md 9.3 step 4: its `curl` names
  `https://makrai.org` and prints production's `200` on staging. Use `https://staging.makrai.org` in its place.
- troubleshooting.md: its `curl`, `openssl s_client` and `dig` lines and the monitor URLs (the lines that name
  `makrai.org`, from the one under "returns an SSL error" to the health-check URLs near the end) check
  production. On staging, read each with `staging.makrai.org` in its place, and remember that the UptimeRobot monitors
  are production's and do not exist for staging.
- `makrai-rotate-secrets.sh` ends Stage A with a hint to sign in at the site. It reads the origin from
  `/etc/makrai/site-origin`, so on staging it names staging. `ops/host/README.md`, in the Stage A text near its end,
  still says `https://makrai.org`: on staging, sign in at `https://staging.makrai.org`.
