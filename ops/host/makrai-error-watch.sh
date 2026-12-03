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
#   APP_ERROR kind=server route=<path> type=<render|route|action|proxy|unknown> digest=none name=<Name>
#   APP_ERROR kind=client route=<masked path> name=<Name> digest=none
#
# Both print `digest=none`. A line holds no message, no stack, no address and no id of a person. A
# client line is an unauthenticated report (/api/client-error is public), so its route and name are
# what the sender sent, after masking. This script reads the journal of the nextjs container
# (CONTAINER_TAG=makrai/docker-nextjs-1), counts the lines that begin `APP_ERROR `, and ignores
# everything else.
#
# ONLY SERVER LINES TURN THE CHECK RED. A `kind=server` line is a failure the app caused; a client
# line is a report anyone can post. A line whose kind is not exactly `server` is counted with the
# client lines. Every run sends a body whose first line states both counts, and then up to 5 distinct
# summaries, server lines first, each as "<count>x kind=... route=... name=... digest=...", then
# "(+<n> more distinct)" if there were more. The fields are read by key, so the server and client
# field orders do not matter, and the server-only type= is left out. Each value is cut at 200
# characters and anything outside A-Za-z0-9 / _ . : [ ] - becomes "?", so a body never carries a
# character the app did not print.
#
#   a server line   a /fail ping. Exit 1. First line "<s> APP_ERROR kind=server lines, <c> kind=client
#                   lines" (a count of one says "line").
#   none, and the check is not held red (below)
#                   a success ping, with the same body ("0 APP_ERROR kind=server lines, <c>
#                   kind=client lines"), so a client line shows in healthchecks' event log without
#                   turning anything red. Exit 0.
#
# THE CHECK CLEARS AFTER 60 MINUTES WITHOUT SERVER ERRORS. healthchecks emails every change between
# up and down, and while it is down, a /fail sends no new email: one server line every 20 minutes
# would otherwise flip the check, and the owner's inbox, all day. So a run that finds a server line
# records its window end in `<state>.last-error` (UNIX seconds), and a run with no server line whose
# window ends less than 3600 seconds after that time sends /fail again, with a body that starts
# "0 new APP_ERROR kind=server lines, <c> kind=client lines", says when the last server line was seen
# and that the check clears after 60 minutes without one. A client line neither starts nor extends the
# hold. The success ping is sent by the first run with no server line 3600 seconds or more after it,
# and only then is the file removed. The file, like the state, is written only after a delivered
# --ping run.
#
# THE WINDOW. Each run covers [previous end, now). The previous end is the time in the state file
# (default /var/lib/makrai/error-watch.until, one line of UNIX seconds); with no state file, the last
# 10 minutes, and also when the saved time is not before now (the clock stepped back; said on
# stderr), which journalctl would refuse. Both ends are resolved once, to absolute times, before the
# journal is read. journalctl's --until includes its end, so the script asks for the last
# microsecond before now, and a line is counted by exactly one run: not twice, and not skipped in
# between. The state moves only after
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
# ONE RUN AT A TIME. A --ping run takes an exclusive lock on `<state>.lock` (flock -n). A run that
# finds it held (cron during a run by hand, or the reverse) says so on stderr, pings nothing and
# exits 3; the next run covers the span, so the cost is one missed slot, inside the check's grace.
#
# EXIT STATUS
#   0   counted, no kind=server line in the window, whatever the number of client lines (and, with
#       --ping, the ping was delivered: the success ping, or a /fail while the check is held red)
#   1   counted, some kind=server lines (and, with --ping, the /fail ping was delivered). Nothing
#       else exits 1.
#   3   failed: the journal, the state file, the lock or the ping could not be read, written,
#       taken or delivered
#   64  bad arguments
#
# --file <path>   read the lines from this text file instead of the journal. For the tests and for
#                 trying the summary by hand. A file has no times, so it cannot be combined with
#                 --state, and it cannot be combined with --ping: a fixture's verdict must never
#                 reach the production check. A --file run never moves a state.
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
HOLD=3600            # seconds without an APP_ERROR line before the check is cleared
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
# Nor can it ping: a clean fixture would send the success ping for a window nobody counted.
{ [ -z "$FILE" ] || [ "$PING" = 0 ]; } || usage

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
LAST_NEW=    # the next last-error time, the same way
FOUND=       # set when there were kind=server lines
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
  [ -z "$LAST_NEW" ] || rm -f -- "$LAST_NEW"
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

[ -n "$FILE" ] || STATE=${STATE:-$DEFAULT_STATE}
LAST_ERROR="${STATE}.last-error"

# One --ping run at a time. The lock is held to the end of the script (fd 9) and released with it.
if [ "$PING" = 1 ]; then
  command -v flock >/dev/null 2>&1 || die "flock is not installed (util-linux), so two runs could not be kept apart"
  exec 9>"${STATE}.lock" || die "cannot open the lock file ${STATE}.lock"
  flock -n 9 || die "another run is in progress (it holds ${STATE}.lock); nothing was pinged, and the next run covers this span"
fi

# --- The window: [SINCE, UNTIL), absolute, resolved once ---
UNTIL=$(date +%s)
case "$UNTIL" in ''|*[!0-9]*) die "the clock did not give a time" ;; esac
SINCE=$((UNTIL - DEFAULT_WINDOW))
LASTERR=   # when the last APP_ERROR line was seen (a window end), if one is on record
if [ -z "$FILE" ]; then
  if [ -e "$STATE" ]; then
    [ -f "$STATE" ] && [ -r "$STATE" ] || die "the state file ${STATE} is not a readable file"
    SAVED=$(<"$STATE") || die "cannot read the state file ${STATE}"
    # One line of digits, and nothing else: a state that is not a time is not guessed at.
    case "$SAVED" in ''|*[!0-9]*|??????????????*) die "the state file ${STATE} does not hold a time (UNIX seconds)" ;; esac
    if [ "$SAVED" -lt "$UNTIL" ]; then
      SINCE=$SAVED
    else
      # journalctl refuses a --since that is not before its --until, and the state would never move:
      # the watcher would be wedged until someone found the file. Start again from the default window.
      echo "makrai-error-watch: the saved time ${SAVED} is not before now (${UNTIL}); the clock may have stepped back. Using the last $((DEFAULT_WINDOW / 60)) minutes." >&2
    fi
  fi
  if [ -e "$LAST_ERROR" ]; then
    [ -f "$LAST_ERROR" ] && [ -r "$LAST_ERROR" ] || die "the last-error file ${LAST_ERROR} is not a readable file"
    LASTERR=$(<"$LAST_ERROR") || die "cannot read the last-error file ${LAST_ERROR}"
    case "$LASTERR" in ''|*[!0-9]*|??????????????*) die "the last-error file ${LAST_ERROR} does not hold a time (UNIX seconds)" ;; esac
    if [ "$LASTERR" -gt "$UNTIL" ]; then
      echo "makrai-error-watch: the last-error time ${LASTERR} is after now (${UNTIL}); counting the hour from now." >&2
      LASTERR=$UNTIL
    fi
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
    # journalctl's --until includes its end, so the window's end is the microsecond before UNTIL.
    journalctl --no-pager -o cat "--since=@$SINCE" "--until=@$((UNTIL - 1)).999999" "CONTAINER_TAG=$CONTAINER_TAG"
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
# Only an exact kind=server summary counts toward the alert; everything else is listed with the client lines.
SERVER_TOTAL=$(grep -c '^kind=server ' "$KEYS" || true)
CLIENT_TOTAL=$((TOTAL - SERVER_TOTAL))

# "1 line", "0 lines", "2 lines".
lines_word() { if [ "$1" -eq 1 ]; then echo line; else echo lines; fi; }

KEEP_RED=   # no server line in the window, but the last one is less than an hour old
if [ "$SERVER_TOTAL" -eq 0 ] && [ -n "$LASTERR" ] && [ $((UNTIL - LASTERR)) -lt "$HOLD" ]; then KEEP_RED=1; fi

{
  if [ -n "$KEEP_RED" ]; then NEW="new "; else NEW=; fi
  echo "$SERVER_TOTAL ${NEW}APP_ERROR kind=server $(lines_word "$SERVER_TOTAL"), $CLIENT_TOTAL kind=client $(lines_word "$CLIENT_TOTAL")"
  if [ -n "$KEEP_RED" ]; then
    echo "The last APP_ERROR kind=server line was seen in the window that ended $(iso "$LASTERR")."
    echo "The check clears after $((HOLD / 60)) minutes without an APP_ERROR kind=server line."
  fi
  if [ "$TOTAL" -gt 0 ]; then
    # Distinct summaries with their counts, server lines first, then most frequent, then by text.
    LC_ALL=C sort -- "$KEYS" | uniq -c | LC_ALL=C awk '{ c = $1; $1 = ""; sub(/^ /, ""); printf "%d\t%09d\t%s\n", (index($0, "kind=server ") == 1 ? 0 : 1), c, $0 }' \
      | LC_ALL=C sort -t "$(printf '\t')" -k1,1n -k2,2nr -k3 >"$SORTED"
    DISTINCT=$(wc -l <"$SORTED")
    head -n "$MAX_DISTINCT" -- "$SORTED" | awk -F '\t' '{ print ($2 + 0) "x " $3 }'
    if [ "$DISTINCT" -gt "$MAX_DISTINCT" ]; then echo "(+$((DISTINCT - MAX_DISTINCT)) more distinct)"; fi
  fi
} >"$BODY"

if [ -n "$FILE" ]; then
  echo "error-watch file=$FILE"
else
  echo "error-watch window=$(iso "$SINCE")..$(iso "$UNTIL")"
fi
cat -- "$BODY"

if [ "$PING" = 1 ]; then
  if [ "$SERVER_TOTAL" -gt 0 ]; then
    # Written before the ping like the state, so a directory that cannot be written is found first.
    LAST_NEW="${LAST_ERROR}.new.$$"
    printf '%s\n' "$UNTIL" >"$LAST_NEW" || die "cannot write the last-error file beside ${LAST_ERROR}"
  fi
  if [ "$SERVER_TOTAL" -eq 0 ] && [ -z "$KEEP_RED" ]; then
    ping_ok_body HC_ERRORS_PING_URL "$BODY" || die "the success ping could not be sent"
  else
    ping_fail_body HC_ERRORS_PING_URL "$BODY" || die "the failure ping could not be sent"
  fi
  # Delivered, so the window moves on. The last-error time goes first: if the state then cannot be
  # moved, the next run counts the span again, which is a repeat and not a loss.
  if [ -n "$LAST_NEW" ]; then
    mv -f -- "$LAST_NEW" "$LAST_ERROR" || die "could not write the last-error file ${LAST_ERROR}"
    LAST_NEW=
  elif [ "$SERVER_TOTAL" -eq 0 ] && [ -z "$KEEP_RED" ]; then
    rm -f -- "$LAST_ERROR" || die "could not remove the last-error file ${LAST_ERROR}"
  fi
  mv -f -- "$STATE_NEW" "$STATE" || die "could not write the state file ${STATE}"
  STATE_NEW=
fi

if [ "$SERVER_TOTAL" -gt 0 ]; then
  FOUND=1
  exit 1
fi
