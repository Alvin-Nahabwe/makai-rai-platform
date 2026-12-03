#!/usr/bin/env bash
# /usr/local/sbin/makrai-error-watch.sh
# Count the APP_ERROR lines the web container printed since the last run, and report them to the
# healthchecks check `makrai-errors` (D-430).
#
#   makrai-error-watch.sh [--file <path>] [--state <path>] [--ping]
#
# The app prints one line per server error and per browser error report, and nothing else starts
# with `APP_ERROR ` (lib/observability/appError.ts):
#
#   APP_ERROR kind=server route=<path> type=<render|route|action|proxy|unknown> digest=<id|none> name=<Name>
#   APP_ERROR kind=client route=<masked path> name=<Name> digest=<id|none>
#
# A line holds no message, no stack, no address and no id of a person. This script reads the
# journal of the nextjs container (CONTAINER_TAG=makrai/docker-nextjs-1), counts the lines that
# begin `APP_ERROR `, and ignores everything else.
#
#   none        a success ping (the check's URL, no suffix). Exit 0.
#   some        a /fail ping whose body says what happened. Exit 1. The body's first line is
#               "<n> APP_ERROR lines"; then up to 5 distinct "kind route name digest" summaries,
#               most frequent first, each as "<count>x kind=... route=... name=... digest=...";
#               then "(+<n> more distinct)" if there were more. The fields are read by key, so the
#               server and client field orders do not matter, and the server-only type= is left
#               out. Each value is cut at 200 characters and anything outside A-Za-z0-9 / _ . : [ ] -
#               becomes "?", so a body never carries a character the app did not print.
#
# THE WINDOW. Each run covers [previous end, now). The previous end is the time in the state file
# (default /var/lib/makrai/error-watch.until, one line of UNIX seconds); with no state file, the last
# 10 minutes. Both ends are resolved once, to absolute times, before the journal is read, so a line
# is counted by exactly one run: not twice, and not skipped in between. The state moves only after
# the ping was delivered, and only on a --ping run. A look by hand without --ping reads the window
# and prints the summary, and leaves the state where it was, so it cannot swallow errors from the
# next cron run. A run that fails leaves the state alone, so the next run covers the same span plus
# its own.
#
# A WATCHER THAT FAILS SAYS NOTHING, ON PURPOSE. If the journal cannot be read, or the state file
# is unreadable, no ping is sent at all and the script exits 3: a success ping would say "no
# errors" about a journal nobody looked at, and a /fail would say there were errors when nobody
# counted. healthchecks raises the silence itself, when a 10-minute slot goes 10 minutes without
# its ping. Run as an account that can read the whole system journal (root). journalctl does not
# fail for one that cannot: it shows what that account may see, so check the account once.
#
# EXIT STATUS
#   0   counted, no APP_ERROR line (and, with --ping, the success ping was delivered)
#   1   counted, some APP_ERROR lines (and, with --ping, the /fail ping was delivered). Nothing
#       else exits 1.
#   3   failed: the journal, the state file or the ping could not be read, written or delivered
#   64  bad arguments
#
# --file <path>   read the lines from this text file instead of the journal. For the tests and for
#                 trying the summary by hand. A file has no times, so it cannot be combined with
#                 --state, and a --file run never moves a state.
# --state <path>  where the previous run's end time is kept.
# --ping          report to the check (HC_ERRORS_PING_URL in the server .env, read as text and never
#                 run, T22-3). The URL goes to curl on a config on stdin, never in argv.
#
# Stdout is the summary, so root's crontab appends it to /var/log/makrai/error-watch.log, whose
# last lines are the evidence. Nothing secret reaches stdout, stderr or argv.
set -Eeuo pipefail
umask 077

CONTAINER_TAG=makrai/docker-nextjs-1
DEFAULT_STATE=/var/lib/makrai/error-watch.until
DEFAULT_WINDOW=600   # seconds, with no state file
MAX_DISTINCT=5

usage() {
  echo "usage: makrai-error-watch.sh [--file <path>] [--state <path>] [--ping]" >&2
  exit 64
}

FILE=
STATE=
PING=0
while [ $# -gt 0 ]; do
  case "$1" in
    --file)  [ $# -ge 2 ] && [ -n "$2" ] && [ -z "$FILE" ] || usage; FILE=$2; shift 2 ;;
    --state) [ $# -ge 2 ] && [ -n "$2" ] && [ -z "$STATE" ] || usage; STATE=$2; shift 2 ;;
    --ping)  PING=1; shift ;;
    *)       usage ;;
  esac
done
# A file has no times, so it cannot hold a window against a state. Refused, because ignoring one of
# the two silently is how a run ends up looking at the wrong thing.
{ [ -z "$FILE" ] || [ -z "$STATE" ]; } || usage

HERE=$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")
# Installed, this script is in /usr/local/sbin and the library in /usr/local/bin. A copy beside this
# script is used first, which is how the tests and a run from the repository find it.
LIBDIR=$HERE
[ -r "$LIBDIR/makrai-lib.sh" ] || LIBDIR=/usr/local/bin
[ -r "$LIBDIR/makrai-lib.sh" ] || { echo "makrai-error-watch: cannot read makrai-lib.sh, beside this script or in /usr/local/bin." >&2; exit 3; }
# shellcheck source=makrai-lib.sh
. "$LIBDIR/makrai-lib.sh"

WORK=        # mode-700 directory holding the lines and the body
STATE_NEW=   # the next state, written before the ping and moved into place after it
FOUND=       # set when there were APP_ERROR lines
ERR_LINE=    # the line of the last command that failed outside a test, for the report below
trap 'ERR_LINE=$LINENO' ERR

die() { echo "makrai-error-watch: $*" >&2; exit 3; }

# EXIT, not ERR: it also catches `set -u` violations and a failing `.`.
finish() {
  local rc=$?
  trap - EXIT
  trap '' HUP INT TERM
  set +e
  [ -z "$STATE_NEW" ] || rm -f -- "$STATE_NEW"
  if [ -n "$WORK" ] && [ -d "$WORK" ]; then rm -f -- "$WORK"/*; rmdir "$WORK"; fi
  # Status 1 means "found something" and nothing else. A command that fails without a handler of
  # its own (`set -e`) also exits 1, and a caller who reads that as a finding is misled, so it
  # becomes 3 here, with the line it happened near.
  if [ "$rc" -eq 1 ] && [ -z "$FOUND" ]; then
    echo "makrai-error-watch: failed unexpectedly (a command exited non-zero near line ${ERR_LINE:-unknown})." >&2
    rc=3
  fi
  exit "$rc"
}
trap finish EXIT
trap 'exit 130' HUP INT TERM

# After the trap, so that a .env that cannot be read is reported as a failure (status 3) and not
# as the bare `set -e` status 1. As text: this runs as root, and the file is the operator's.
# Not needed for a look by hand.
if [ "$PING" = 1 ]; then read_env HC_ERRORS_PING_URL; fi

# --- The window: [SINCE, UNTIL), absolute, resolved once ---
UNTIL=$(date +%s)
case "$UNTIL" in ''|*[!0-9]*) die "the clock did not give a time" ;; esac
SINCE=$((UNTIL - DEFAULT_WINDOW))
if [ -z "$FILE" ]; then
  STATE=${STATE:-$DEFAULT_STATE}
  if [ -e "$STATE" ]; then
    [ -f "$STATE" ] && [ -r "$STATE" ] || die "the state file ${STATE} is not a readable file"
    SAVED=$(<"$STATE") || die "cannot read the state file ${STATE}"
    # One line of digits, and nothing else: a state that is not a time is not guessed at.
    case "$SAVED" in ''|*[!0-9]*|??????????????*) die "the state file ${STATE} does not hold a time (UNIX seconds)" ;; esac
    SINCE=$SAVED
  fi
  # The next state is written now, so that a state directory that cannot be written is found
  # before anything is pinged, and moved into place only after the ping was delivered.
  if [ "$PING" = 1 ]; then
    STATE_NEW="${STATE}.new.$$"
    printf '%s\n' "$UNTIL" >"$STATE_NEW" || die "cannot write the state file beside ${STATE}"
  fi
fi

WORK=$(mktemp -d -p "${TMPDIR:-/tmp}") || die "cannot make a working directory"   # mode 700
KEYS="$WORK/keys"
SORTED="$WORK/sorted"
BODY="$WORK/body"

iso() { date -u -d "@$1" '+%Y-%m-%dT%H:%M:%SZ'; }

# --- The lines ---
source_lines() {
  if [ -n "$FILE" ]; then
    cat -- "$FILE"
  else
    # `-o cat` prints the message and nothing else. Both ends are absolute (@<seconds>).
    journalctl --no-pager -o cat "--since=@$SINCE" "--until=@$UNTIL" "CONTAINER_TAG=$CONTAINER_TAG"
  fi
}

# One normalised summary per APP_ERROR line: its fields read by key, in a fixed order, each value
# cut and restricted to the characters the app prints. A missing field is "?" (digest: "none").
# awk exits 0 on no lines, so a failure of the pipeline is the journal's. LC_ALL=C: the ranges mean
# the ASCII letters, and a line with odd bytes is still a line.
summarise() {
  LC_ALL=C awk '
    BEGIN { bad = "[^][A-Za-z0-9/_.:-]" }
    index($0, "APP_ERROR ") == 1 {
      kind = ""; route = ""; name = ""; digest = ""
      for (i = 2; i <= NF; i++) {
        p = index($i, "=")
        if (p < 2) continue
        k = substr($i, 1, p - 1)
        v = substr($i, p + 1)
        v = substr(v, 1, 200)
        gsub(bad, "?", v)
        if (v == "") continue
        if (k == "kind" && kind == "") kind = v
        else if (k == "route" && route == "") route = v
        else if (k == "name" && name == "") name = v
        else if (k == "digest" && digest == "") digest = v
      }
      printf "kind=%s route=%s name=%s digest=%s\n", (kind == "" ? "?" : kind), (route == "" ? "?" : route), (name == "" ? "?" : name), (digest == "" ? "none" : digest)
    }'
}

source_lines | summarise >"$KEYS" || die "could not read the journal (journalctl or --file failed)"
TOTAL=$(wc -l <"$KEYS")

if [ "$TOTAL" -eq 0 ]; then
  echo "0 APP_ERROR lines" >"$BODY"
else
  # Distinct summaries with their counts, most frequent first, then by text.
  LC_ALL=C sort -- "$KEYS" | uniq -c | LC_ALL=C sort -k1,1nr -k2 >"$SORTED"
  DISTINCT=$(wc -l <"$SORTED")
  {
    if [ "$TOTAL" -eq 1 ]; then echo "1 APP_ERROR line"; else echo "$TOTAL APP_ERROR lines"; fi
    head -n "$MAX_DISTINCT" -- "$SORTED" | awk '{ c = $1; $1 = ""; sub(/^ /, ""); print c "x " $0 }'
    if [ "$DISTINCT" -gt "$MAX_DISTINCT" ]; then echo "(+$((DISTINCT - MAX_DISTINCT)) more distinct)"; fi
  } >"$BODY"
fi

if [ -n "$FILE" ]; then
  echo "error-watch file=$FILE"
else
  echo "error-watch window=$(iso "$SINCE")..$(iso "$UNTIL")"
fi
cat -- "$BODY"

if [ "$PING" = 1 ]; then
  if [ "$TOTAL" -eq 0 ]; then
    ping_ok HC_ERRORS_PING_URL || die "the success ping could not be sent"
  else
    ping_fail_body HC_ERRORS_PING_URL "$BODY" || die "the failure ping could not be sent"
  fi
  # Delivered, so the window moves on. A --file run has no state to move.
  if [ -n "$STATE_NEW" ]; then
    mv -f -- "$STATE_NEW" "$STATE" || die "could not write the state file ${STATE}"
    STATE_NEW=
  fi
fi

if [ "$TOTAL" -gt 0 ]; then
  FOUND=1
  exit 1
fi
