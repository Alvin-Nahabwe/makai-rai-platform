#!/usr/bin/env bash
# /usr/local/sbin/makrai-usage-report.sh
# Print the usage report (D-431): how far real projects got, from the database, read-only.
#
#   makrai-usage-report.sh [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--facilitated YYYY-MM-DD[,...]]
#                          [--stalled-days N] [--json]
#
# Defaults: --until today (Africa/Kampala), --since 90 days before --until, --stalled-days 14.
# --json prints the one JSON line the query returns; without it, a plain-text table.
#
# It sends makrai-usage-report.sql (beside this script) to psql as the database owner inside
# BEGIN TRANSACTION READ ONLY ... ROLLBACK. Projects and organisations appear only as the first 12 hex
# characters of sha256(salt || id). No address, name or record text is in the output.
#
# Keys read from the server .env (as text, never sourced):
#   POSTGRES_USER, POSTGRES_DB
#   USAGE_REPORT_SALT           lowercase hex, at least 32 characters (openssl rand -hex 32)
#   USAGE_REPORT_EXCLUDE_ORGS   optional, comma-separated organisation slugs left out of the report
#                               (someone who objects under privacy notice 9.6)
#   SYNTHETIC_PROJECT_ID, SYNTHETIC_ORG_SLUG, SYNTHETIC_EMAIL   the monitor's identity (each may be empty)
# The salt and the synthetic values reach psql only as \set lines on stdin: never argv, never a file.
#
# Exit codes: 0 report printed; 1 the .env cannot be read (makrai-lib.sh says so); 2 bad arguments; 3 a missing or malformed .env value, or a psql or SQL
# error (psql's stderr is kept in a mode-700 temp dir whose path is printed); 4 privacy version 3 is not
# published in the checkout (the report runs on production only once it is live).
#
# Test seams: MAKRAI_ENV_FILE (the .env), MAKRAI_APP_DIR (the checkout, default /srv/makrai/app), and a
# stand-in `docker` first on PATH. Cron never sets the first two.
set -Eeuo pipefail
umask 077

HERE=$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")
# Installed, this script and the SQL file are in /usr/local/sbin and the library in /usr/local/bin.
LIBDIR=$HERE
[ -r "$LIBDIR/makrai-lib.sh" ] || LIBDIR=/usr/local/bin
# shellcheck source=makrai-lib.sh
. "$LIBDIR/makrai-lib.sh"

SQL_FILE=$HERE/makrai-usage-report.sql
APP_DIR=${MAKRAI_APP_DIR:-/srv/makrai/app}

usage() { echo "usage: makrai-usage-report.sh [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--facilitated YYYY-MM-DD[,...]] [--stalled-days N] [--json]" >&2; exit 2; }
# The reasons below never include the value that failed.
refuse() { echo "makrai-usage-report: $1" >&2; exit 3; }

# --- Arguments (exit 2) ---
SINCE='' UNTIL='' FACILITATED='' STALLED=14 JSON='' GOT_SINCE='' GOT_UNTIL=''
while [ $# -gt 0 ]; do
  case "$1" in
    --json) JSON=1; shift ;;
    --since) [ $# -ge 2 ] || usage; SINCE=$2; GOT_SINCE=1; shift 2 ;;
    --until) [ $# -ge 2 ] || usage; UNTIL=$2; GOT_UNTIL=1; shift 2 ;;
    --facilitated) [ $# -ge 2 ] || usage; FACILITATED=$2; shift 2 ;;
    --stalled-days) [ $# -ge 2 ] || usage; STALLED=$2; shift 2 ;;
    *) usage ;;
  esac
done

# A real calendar day: the shape, and `date` reads it back as the same text (2026-02-30 and 2026-13-40 fail).
valid_day() {
  [[ $1 =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || return 1
  [ "$(date -d "$1" +%F 2>/dev/null)" = "$1" ]
}

[ -n "$GOT_UNTIL" ] || UNTIL=$(TZ=Africa/Kampala date +%F)
valid_day "$UNTIL" || usage
[ -n "$GOT_SINCE" ] || SINCE=$(date -d "$UNTIL -90 days" +%F)
valid_day "$SINCE" || usage
if [[ $SINCE > $UNTIL ]]; then usage; fi
if [ -n "$FACILITATED" ]; then
  # read drops one trailing comma, so two are added and the empty last field they make is removed again:
  # a real empty last entry ("a,") then stays visible to the loop.
  IFS=',' read -r -a days <<<"$FACILITATED,,"
  unset 'days[${#days[@]}-1]'
  for d in "${days[@]}"; do valid_day "$d" || usage; done
fi
[[ $STALLED =~ ^[0-9]{1,4}$ ]] || usage

# --- Values from the .env (exit 3; exit 1 from the library if the file cannot be read) ---
read_env POSTGRES_USER POSTGRES_DB USAGE_REPORT_SALT USAGE_REPORT_EXCLUDE_ORGS SYNTHETIC_PROJECT_ID SYNTHETIC_ORG_SLUG SYNTHETIC_EMAIL

{ [ -n "${POSTGRES_USER:-}" ] && [ -n "${POSTGRES_DB:-}" ]; } || refuse "POSTGRES_USER or POSTGRES_DB is not set"
[[ ${USAGE_REPORT_SALT:-} =~ ^[0-9a-f]{32,}$ ]] || refuse "USAGE_REPORT_SALT is missing, shorter than 32 characters, or not lowercase hex (openssl rand -hex 32)"

slug_re='^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$'
uuid_re='^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$'
address_re='^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
if [ -n "${SYNTHETIC_PROJECT_ID:-}" ] && ! [[ $SYNTHETIC_PROJECT_ID =~ $uuid_re ]]; then refuse "SYNTHETIC_PROJECT_ID is not a UUID"; fi
if [ -n "${SYNTHETIC_ORG_SLUG:-}" ] && ! [[ $SYNTHETIC_ORG_SLUG =~ $slug_re ]]; then refuse "SYNTHETIC_ORG_SLUG is not a slug"; fi
if [ -n "${SYNTHETIC_EMAIL:-}" ] && ! [[ $SYNTHETIC_EMAIL =~ $address_re ]]; then refuse "SYNTHETIC_EMAIL is not an address"; fi

EXCLUDE=''
if [ -n "${USAGE_REPORT_EXCLUDE_ORGS:-}" ]; then
  IFS=',' read -r -a slugs <<<"$USAGE_REPORT_EXCLUDE_ORGS,,"
  unset 'slugs[${#slugs[@]}-1]'
  for s in "${slugs[@]}"; do
    s=${s#"${s%%[![:space:]]*}"}
    s=${s%"${s##*[![:space:]]}"}
    [[ $s =~ $slug_re ]] || refuse "USAGE_REPORT_EXCLUDE_ORGS holds an entry that is not a slug"
    EXCLUDE=${EXCLUDE:+$EXCLUDE,}$s
  done
fi

# --- Privacy version 3 must be published in the checkout (exit 4) ---
# Parsed, not grepped: version is a string in a list of objects.
python3 -I -c '
import json, sys
try:
    with open(sys.argv[1]) as f:
        entries = json.load(f)
    ok = isinstance(entries, list) and any(
        isinstance(e, dict) and e.get("kind") == "privacy" and str(e.get("version", "")).isdigit() and int(e["version"]) >= 3
        for e in entries
    )
except Exception:
    ok = False
sys.exit(0 if ok else 1)
' "$APP_DIR/data/legal/published.json" \
  || { echo "makrai-usage-report: privacy version 3 is not published in ${APP_DIR}; run this only once it is live" >&2; exit 4; }

[ -r "$SQL_FILE" ] || SQL_FILE=/usr/local/sbin/makrai-usage-report.sql
[ -r "$SQL_FILE" ] || refuse "makrai-usage-report.sql is not beside this script"

# --- Run the query ---
# In TMPDIR (/tmp unless set), mode 700 from mktemp and the umask above. Removed on success; kept on
# failure so the operator can read what psql said (an SQL error can quote a row, so it is never printed).
TMP_BASE=${TMPDIR:-/tmp}
WORK=$(mktemp -d -p "$TMP_BASE") || refuse "cannot make a working directory in ${TMP_BASE}"
ERRS="$WORK/psql.err"
KEEP=''
cleanup() { if [ -z "$KEEP" ]; then rm -rf -- "$WORK"; fi; }
trap cleanup EXIT

# -q: psql prints command tags (BEGIN, DO, ROLLBACK) even with -At, so it runs quiet and the check below
# insists on exactly one line. The \set lines are on stdin so the salt and identity are never in argv.
RC=0
OUT=$(
  {
    echo 'BEGIN TRANSACTION READ ONLY;'
    printf '\\set since '"'%s'"'\n' "$SINCE"
    printf '\\set until '"'%s'"'\n' "$UNTIL"
    printf '\\set facilitated '"'%s'"'\n' "$FACILITATED"
    printf '\\set stalled_days '"'%s'"'\n' "$STALLED"
    printf '\\set salt '"'%s'"'\n' "$USAGE_REPORT_SALT"
    printf '\\set synthetic_project_id '"'%s'"'\n' "${SYNTHETIC_PROJECT_ID:-}"
    printf '\\set synthetic_org_slug '"'%s'"'\n' "${SYNTHETIC_ORG_SLUG:-}"
    printf '\\set synthetic_email '"'%s'"'\n' "${SYNTHETIC_EMAIL:-}"
    printf '\\set exclude_orgs '"'%s'"'\n' "$EXCLUDE"
    cat -- "$SQL_FILE"
    echo
    echo 'ROLLBACK;'
  } | docker exec -i docker-postgres-1 psql -X -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -At 2>"$ERRS"
) || RC=$?
if [ "$RC" -ne 0 ]; then
  KEEP=1
  echo "makrai-usage-report: psql failed (exit ${RC}); its stderr is in ${ERRS}" >&2
  exit 3
fi

# Exactly one line, and a JSON object. Anything else is not forwarded.
LINES=$(printf '%s\n' "$OUT" | grep -c '[^[:space:]]' || true)
if [ "$LINES" -ne 1 ]; then
  KEEP=1
  echo "makrai-usage-report: expected exactly one line from psql, got ${LINES}; stderr is in ${ERRS}" >&2
  exit 3
fi
case "$OUT" in
  '{'*'}') ;;
  *) KEEP=1; echo "makrai-usage-report: the line from psql is not a JSON object" >&2; exit 3 ;;
esac

if [ -n "$JSON" ]; then
  printf '%s\n' "$OUT"
  exit 0
fi

# --- Plain text ---
read -r -d '' RENDER <<'PY' || true
import json, sys

d = json.load(sys.stdin)


def v(x):
    if x is None:
        return "-"
    if isinstance(x, bool):
        return "yes" if x else "no"
    if isinstance(x, float) and x == int(x):
        return str(int(x))
    return str(x)


w, f = d["window"], d["funnel"]
print("Usage report, %s to %s (%s)" % (w["since"], w["until"], w["timezone"]))
print("Facilitated days: %s" % (", ".join(w["facilitated"]) or "-"))
print()
print("Funnel (projects created in the window)")
for k in ("created", "answered_any", "review_started", "sealed", "document_issued"):
    print("  %-16s %s" % (k, v(f[k])))
for k in ("stage_started", "stage_complete"):
    s = f[k]
    print("  %-16s pre:%s  in:%s  post:%s" % (k, v(s.get("pre")), v(s.get("in")), v(s.get("post"))))
print()
projects = d["projects"]
print("Projects (%d)" % len(projects))
for p in projects:
    st = p["stages"]
    mix = p["status_mix"]
    parts = [
        p["project"],
        "org=%s" % p["org"],
        "archived=%s" % v(p["archived"]),
        "created=%s" % v(p["created_on"]),
        "dev_stage=%s" % v(p["development_stage"]),
        "members=%s" % v(p["members"]),
        "savers=%s" % v(p["savers"]),
        "saves=%s" % v(p["saves"]),
        "withdrawals=%s" % v(p["withdrawals"]),
        "saves_per_answered=%s" % v(p["saves_per_answered"]),
        "mix=done:%s,partly:%s,not_yet:%s,n/a:%s,gate:%s"
        % (v(mix["done"]), v(mix["partly"]), v(mix["not_yet"]), v(mix["not_applicable"]), v(mix["gate"])),
    ]
    for k in ("pre", "in", "post"):
        s = st[k]
        saves = "-" if s["first_save"] is None else "%s..%s" % (s["first_save"], s["last_save"])
        parts.append("%s=%s/%s%s%s %s" % (k, v(s["answered"]), v(s["recordable"]), " done" if s["complete"] else "", "" if s["applies"] else " (n/a)", saves))
    parts.append("min_per_answered=" + "  ".join("%s:%s" % (k, v(st[k]["minutes_per_answered"])) for k in ("pre", "in", "post")))
    parts += [
        "save_days=%s" % v(p["save_days"]),
        "outside_facilitated=%s" % v(p["save_days_outside_facilitated"]),
        "findings=%s" % v(p["findings"]),
        "open_mitigations=%s" % v(p["open_mitigations"]),
        "accepted_risks=%s" % v(p["accepted_risks"]),
        "evidence=%s" % v(p["evidence"]),
        "reviews=%s" % v(p["reviews"]),
        "seals=%s" % v(p["seals"]),
        "documents=%s" % v(p["documents"]),
        "days_since_save=%s" % v(p["days_since_last_save"]),
        "stalled=%s" % v(p["stalled"]),
    ]
    print("  " + "  ".join(parts))
PY
printf '%s\n' "$OUT" | python3 -I -c "$RENDER"
