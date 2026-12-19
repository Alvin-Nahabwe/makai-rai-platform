#!/usr/bin/env bash
# /usr/local/bin/makrai-lib.sh
# Helpers shared by the host scripts. Sourced by them; never run.
#
#   . "$HERE/makrai-lib.sh"
#
# The options below apply to the sourcing script too, which has set them anyway.
# Having them here means a script that forgets still fails fast.
set -Eeuo pipefail

# How a script reaches the Storage Box: port 23, the dedicated key, no prompts,
# and a host key that must already be known. Written once so the copy and the
# restore test cannot disagree about it. rsync takes its remote shell as a single
# word, so this is a string and not a function.
#
# Read-only on purpose: .env is sourced after this, and a stray assignment there
# must not be able to redirect the connection.
readonly OFFSITE_SSH="ssh -p 23 -i $HOME/.ssh/makrai_offsite -o BatchMode=yes -o StrictHostKeyChecking=yes"

# The same for root's audit-log jobs (Task 22), which reach their own sub-account with
# root's own key. The host key must already be in root's known_hosts, pinned once by the
# owner against Hetzner's published Storage Box fingerprints (ops/host/README.md): an
# unknown or changed key fails the job rather than being trusted. Absolute paths, so the
# connection does not depend on $HOME.
readonly AUDITLOG_SSH="ssh -p 23 -i /root/.ssh/makrai_auditlog -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=/root/.ssh/known_hosts"

# Read the server .env into the calling shell, exporting every variable in it. For the
# operator's own jobs only, whose file it is: a job run as root uses read_env, below.
# Every value a script needs comes from here and from nowhere else: not argv, not
# a file under the repository. A script that needs a secret reads it from the
# environment this puts in place.
load_env() {
  set -a
  . /srv/makrai/app/.env
  set +a
}

# The same values for ROOT, read as text (T22-3). /srv/makrai/app is the operator's, .env
# included, so sourcing it as root would run whatever the operator account wrote there as root.
# Root's jobs (the email scan, the audit-log ship and reconcile, the pre-fix export) name the
# keys they need:
#   read_env POSTGRES_USER POSTGRES_DB ...
# Each is unset first, so nothing inherited survives, then set to the value of its LAST line in
# the file, as sourcing would. Surrounding double or single quotes are removed, and from an
# unquoted value a trailing ` # comment`, as makrai-break-glass-session reads the same file.
# Nothing is evaluated, expanded or run: `$(...)` in a value stays text. MAKRAI_ENV_FILE exists
# for the tests; cron never sets it.
read_env() {
  local file=${MAKRAI_ENV_FILE:-/srv/makrai/app/.env} key line val
  for key in "$@"; do
    [[ $key =~ ^[A-Z_][A-Z0-9_]*$ ]] || { echo "makrai-lib: read_env: not a variable name" >&2; return 1; }
    unset "$key"
  done
  [ -f "$file" ] && [ -r "$file" ] || { echo "makrai-lib: cannot read ${file}" >&2; return 1; }
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    for key in "$@"; do
      [[ $line == "$key="* ]] || continue
      val=${line#*=}
      case $val in
        \"*\" | \'*\') val=${val:1:${#val}-2} ;;
        *) val=${val%%[[:space:]]#*} ;;
      esac
      printf -v "$key" '%s' "$val"
      export "${key?}"
    done
  done <"$file"
}

# The origin the host scripts that send a request to the site use (the synthetic journey, whose
# password goes to it, and the rotation script's checks). Not read from .env: /srv/makrai/app is the
# operator's and .env is writable by that account, so a line there could send the synthetic password
# anywhere. The origin comes from /etc/makrai/site-origin instead, a file only root can change:
#   site_origin   prints the origin, one line
# No such file is production, so a host that never had one needs no new step: it prints
# https://makrai.org. A file that exists must hold exactly one of the two allowed origins, alone on
# its one line (a final newline is fine), be a regular file (not a symlink) owned by uid 0, and not
# be writable by group or others. Anything else prints
#   makrai: site origin file <path> is not usable
# to stderr and returns 3, and the caller stops before it has sent anything. The two origins are
# listed here and nowhere else; a third needs a change to this file, which is reviewed.
# MAKRAI_SITE_FILE exists for the tests; cron never sets it. It is harmless if something else does:
# the file it names must pass the same checks, so the worst it can name is an allowed origin.
site_origin() {
  local file=${MAKRAI_SITE_FILE:-/etc/makrai/site-origin} origin owner_mode
  if [ ! -e "$file" ] && [ ! -L "$file" ]; then
    echo https://makrai.org
    return 0
  fi
  # A symlink is refused even when it points at a good file: its own owner and mode say nothing
  # about the file it names. Group and others must not hold write (octal 022 clear).
  if [ -f "$file" ] && [ ! -L "$file" ] && [ -r "$file" ] \
    && owner_mode=$(stat -c '%u %a' -- "$file" 2>/dev/null) \
    && [[ $owner_mode =~ ^0\ [0-7]+$ ]] && (( (8#${owner_mode#0 } & 8#022) == 0 )); then
    for origin in https://makrai.org https://staging.makrai.org; do
      # cmp compares bytes, so a trailing space, a second line, a carriage return or a NUL cannot pass.
      if printf '%s\n' "$origin" | cmp -s - "$file" || printf '%s' "$origin" | cmp -s - "$file"; then
        echo "$origin"
        return 0
      fi
    done
  fi
  echo "makrai: site origin file ${file} is not usable" >&2
  return 3
}

# Dead-man pings. $1 is the NAME of a variable holding a check URL, not the URL:
#   ping_ok HC_RESTORE_PING_URL
# so the URL itself never appears in a script or a log. An unset or empty variable
# is reported and returns 1 rather than tripping `set -u`, which would kill the
# failure handler that called this before it could alert.
#
# The URL goes to curl as a config on STDIN, not as an argument. A ping URL is a
# credential: anyone who holds it can send a success ping and silence a real
# alarm, and an argument is readable by every local account for as long as curl
# runs (up to about 40 s with the retries). `printf` is a builtin, so the URL never
# exists as an argument to any process. Because the URL is now written into a
# config, a character that would end the quoted string or start a new line (and so
# could add a config line of its own, such as `output = ...`) is refused.
# The URL a check variable holds, or a refusal. A ping URL is written into a curl config, so a
# character that would end the quoted string or start a new line (and so could add a config line of
# its own, such as `output = ...`) is refused, and so is an unset or empty variable.
_ping_url_check() { # $1 = variable name
  local url="${!1:-}"
  if [ -z "$url" ]; then
    echo "makrai-lib: $1 is unset or empty; nothing was pinged." >&2
    return 1
  fi
  case "$url" in
    *[\"\\[:space:]]*)
      echo "makrai-lib: $1 holds a quote, a backslash or whitespace; nothing was pinged." >&2
      return 1 ;;
  esac
}

_ping() { # $1 = variable name, $2 = suffix ("" or "/fail")
  _ping_url_check "$1" || return 1
  printf 'url = "%s%s"\n' "${!1}" "$2" | curl -fsS -m 10 --retry 3 -o /dev/null --config -
}
ping_ok()   { _ping "$1" ""; }
ping_fail() { _ping "$1" "/fail"; }

# A ping that carries a short text body: `ping_fail_body <VAR> <bodyfile>` (the /fail ping) and
# `ping_ok_body <VAR> <bodyfile>` (the success ping). healthchecks shows the body with the ping, so the
# alert, and the event log after it, say what the run saw. Same rules as _ping: the URL goes
# to curl on the stdin config and never in argv, and the body is named by a `data-binary` config
# line, so the file's content is not in argv either. The body file must be a regular file of mode
# 600 (the discipline of every other file these scripts write), and its
# path must be safe to write inside a quoted config value. They return 1, sending nothing, when any
# of that fails. The caller removes the file.
_ping_body() { # $1 = variable name, $2 = suffix ("" or "/fail"), $3 = body file
  local body=${3:-}
  _ping_url_check "$1" || return 1
  case "$body" in
    ''|*[\"\\[:space:]]*)
      echo "makrai-lib: the body file name is empty or holds a quote, a backslash or whitespace; nothing was pinged." >&2
      return 1 ;;
  esac
  if [ ! -f "$body" ] || [ ! -r "$body" ] || [ "$(stat -c %a -- "$body")" != 600 ]; then
    echo "makrai-lib: the body file is missing or is not mode 600; nothing was pinged." >&2
    return 1
  fi
  printf 'url = "%s%s"\ndata-binary = "@%s"\n' "${!1}" "$2" "$body" | curl -fsS -m 10 --retry 3 -o /dev/null --config -
}
ping_fail_body() { _ping_body "$1" "/fail" "${2:-}"; }
ping_ok_body()   { _ping_body "$1" "" "${2:-}"; }

# A content-free mail to the administrator, through the platform's own Resend
# account. The subject names the job and what happened and the body is fixed
# text: no log lines, no field values, no row content ever goes in it.
#
#   alert  "<subject>"   a failure
#   report "<subject>"   a job's daily report, which is not a failure: the audit-log
#                        reconcile mails its two review counts every night (Task 22).
#                        Its subject carries counts only, never a value.
#
# The API key, the addresses and the subject all go to curl on STDIN as a config
# (`header = ...` and `data = ...`), never as arguments. Anything in argv is
# readable by every local account for the life of the process. `printf` is a shell
# builtin, so none of it exists as an argument to any process. The only things in
# argv are the endpoint and the content type.
#
# Always returns 0. A broken alert path must never mask the failure it was
# raised for, and it is reported on stderr, which the calling script has pointed
# at its log.
alert()  { _mail "$1" "A scheduled job on this host reported a failure. Read its log on the host. This message carries no data."; }
report() { _mail "$1" "A scheduled job on this host sent its daily counts, in the subject. Read its log on the host for more. This message carries no other data."; }

_mail() { # $1 = subject, $2 = fixed body text
  local subject=$1 text=$2 cfg resp code
  if [ -z "${RESEND_API_KEY:-}" ] || [ -z "${ADMIN_EMAIL:-}" ] || [ -z "${EMAIL_FROM_ADDRESS:-}" ]; then
    echo "makrai-lib: mail settings are missing from .env; no alert sent for: ${subject}" >&2
    return 0
  fi
  # Builds one curl config line, `data = "<json>"`. Inside the quotes a curl config
  # reads \\ and \" as escapes, so both are escaped here; the JSON keeps non-ASCII
  # characters as they are, because a config would drop the backslash of \uXXXX.
  cfg=$(TO="$ADMIN_EMAIL" FROM="$EMAIL_FROM_ADDRESS" SUBJ="[makrai] ${subject} on $(hostname)" TEXT="$text" python3 -I -c '
import json, os
bs, q = chr(92), chr(34)
body = json.dumps({"from": os.environ["FROM"], "to": [os.environ["TO"]],
                   "subject": os.environ["SUBJ"], "text": os.environ["TEXT"]},
                  ensure_ascii=False)
print("data = " + q + body.replace(bs, bs + bs).replace(q, bs + q) + q)') || {
    echo "makrai-lib: could not build the alert payload for: ${subject}" >&2
    return 0
  }
  # curl exits 0 on an HTTP 4xx, so the status code is read, not the exit status.
  resp=$({ printf 'header = "Authorization: Bearer %s"\n' "$RESEND_API_KEY"; printf '%s\n' "$cfg"; } \
         | curl -sS --max-time 20 -w '\n%{http_code}' --config - \
                -X POST https://api.resend.com/emails \
                -H "Content-Type: application/json" 2>&1) || true
  code=$(printf '%s' "$resp" | tail -n1)
  # The status only, never the response. A refusal names its cause, and in Resend's testing
  # mode the cause is "you can only send to your own address (<that address>)": printing the
  # body would put an email address in the job's log. When there is no three-digit status
  # the last line is curl's own message (also not printed: it can name a host or a payload).
  case "$code" in
    2[0-9][0-9])        echo "makrai-lib: alert accepted by Resend (HTTP ${code})" >&2 ;;
    [0-9][0-9][0-9])    echo "makrai-lib: alert NOT delivered (HTTP ${code})" >&2 ;;
    *)                  echo "makrai-lib: alert NOT delivered (no HTTP status: the request failed or timed out)" >&2 ;;
  esac
  return 0
}
