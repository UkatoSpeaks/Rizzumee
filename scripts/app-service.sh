#!/bin/bash
# Runs the production build at login via a macOS LaunchAgent, on 127.0.0.1:4321 only (AGENTS.md 8.12).
#   install  build, then start now and at every login
#   remove   stop it and remove the LaunchAgent
#   update   rebuild and restart
#   run      what launchd runs: wait for Postgres, then start the server
# Never print env values here: launchd writes this script's output to logs/app.log.
set -euo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.rizzume.app"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DOMAIN="gui/$(id -u)"
PORT=4321

secure_env() {
	[ -f "$DIR/.env" ] || { echo "Missing .env: copy .env.example and fill it in." >&2; exit 1; }
	chmod 600 "$DIR/.env"
	git -C "$DIR" check-ignore -q .env || { echo ".env is not ignored by git. Fix .gitignore first." >&2; exit 1; }
}

build() {
	cd "$DIR"
	pnpm install --frozen-lockfile
	pnpm build
}

wait_for_http() {
	for _ in $(seq 1 60); do
		curl -fs -o /dev/null "http://127.0.0.1:$PORT/" && { echo "Running at http://127.0.0.1:$PORT"; return 0; }
		sleep 1
	done
	echo "No answer on port $PORT after 60s. See $DIR/logs/app.log" >&2
	exit 1
}

case "${1:-}" in
install)
	secure_env
	build
	mkdir -p "$DIR/logs" "$HOME/Library/LaunchAgents"
	cat >"$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key><string>$LABEL</string>
	<key>ProgramArguments</key>
	<array><string>/bin/bash</string><string>$DIR/scripts/app-service.sh</string><string>run</string></array>
	<key>WorkingDirectory</key><string>$DIR</string>
	<key>EnvironmentVariables</key>
	<dict><key>PATH</key><string>$(dirname "$(command -v node)"):$(dirname "$(command -v docker)"):/usr/local/bin:/usr/bin:/bin</string></dict>
	<key>RunAtLoad</key><true/>
	<key>KeepAlive</key><true/>
	<key>ThrottleInterval</key><integer>10</integer>
	<key>StandardOutPath</key><string>$DIR/logs/app.log</string>
	<key>StandardErrorPath</key><string>$DIR/logs/app.log</string>
</dict>
</plist>
EOF
	launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
	launchctl bootstrap "$DOMAIN" "$PLIST"
	wait_for_http
	;;
remove)
	launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
	rm -f "$PLIST"
	echo "Removed. Rizzume no longer starts at login."
	;;
update)
	[ -f "$PLIST" ] || { echo "Not installed. Run: pnpm app:start-on-login" >&2; exit 1; }
	secure_env
	# shortcut: builds in place, so a failed build leaves the running app broken until the next good build.
	build
	launchctl kickstart -k "$DOMAIN/$LABEL"
	wait_for_http
	;;
run)
	cd "$DIR"
	echo "$(date -u +%FT%TZ) waiting for Postgres"
	until docker compose exec -T db pg_isready -q 2>/dev/null; do sleep 3; done
	echo "$(date -u +%FT%TZ) starting on 127.0.0.1:$PORT"
	# BODY_SIZE_LIMIT: the resume upload allows 5 MB; adapter-node's default is 512 KB.
	HOST=127.0.0.1 PORT=$PORT BODY_SIZE_LIMIT=6M exec node --env-file=.env build
	;;
*)
	echo "Usage: $0 install|remove|update|run" >&2
	exit 1
	;;
esac
