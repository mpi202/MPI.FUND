#!/bin/sh
# Starts the local preview server for the site (unless one is already running)
# and opens it in the default browser.
# Run automatically by the SessionStart hook in .claude/settings.local.json.

PORT=8000
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0

is_listening() {
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1
}

if ! is_listening; then
  # Bound to 127.0.0.1 so the site is only reachable from this Mac, not the network.
  nohup python3 -m http.server "$PORT" --bind 127.0.0.1 </dev/null >/dev/null 2>&1 &
  # Wait up to ~3s for the server to come up before opening the browser.
  i=0
  while [ "$i" -lt 30 ] && ! is_listening; do
    sleep 0.1
    i=$((i + 1))
  done
fi

open "http://localhost:$PORT"
