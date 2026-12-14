#!/bin/sh
# Starts the examiner as its own user (it alone can read /opt/harness/checks),
# then the harness as the "harness" user. If the platform already runs the
# container as a non-root user, both run as that user and the separation is
# weaker; the harness logs a warning and still only talks to the examiner over HTTP.
set -eu
WORK="${SIMHOURS_WORKDIR:-/work}"
mkdir -p "$WORK" 2>/dev/null || true
EXAMINER_TOKEN="$(node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("hex"))')"
EXAMINER_PORT="${EXAMINER_PORT:-7071}"
export EXAMINER_URL="http://127.0.0.1:${EXAMINER_PORT}"
if [ "$(id -u)" = "0" ]; then
  chown -R harness:harness "$WORK" 2>/dev/null || true
  # Keep model keys and the registration secret away from the examiner process.
  env -u SIMHOURS_REGISTRATION_SECRET -u SIMHOURS_GIT_REMOTE \
    EXAMINER_TOKEN="$EXAMINER_TOKEN" EXAMINER_PORT="$EXAMINER_PORT" \
    setpriv --reuid=examiner --regid=examiner --init-groups node /opt/harness/checks/examiner/server.js &
  RUN_AS="setpriv --reuid=harness --regid=harness --init-groups"
else
  echo '{"ev":"warning","msg":"container not started as root: examiner and harness share a user"}'
  env -u SIMHOURS_REGISTRATION_SECRET EXAMINER_TOKEN="$EXAMINER_TOKEN" EXAMINER_PORT="$EXAMINER_PORT" node /opt/harness/checks/examiner/server.js &
  RUN_AS=""
fi
i=0
until node -e "fetch(process.env.EXAMINER_URL+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"; do
  i=$((i+1)); [ "$i" -gt 100 ] && { echo '{"ev":"error","msg":"examiner did not start"}'; exit 1; }
  sleep 0.1
done
export EXAMINER_TOKEN SPAWN_EXAMINER=0 CHECKS_DIR=/nonexistent
exec $RUN_AS node /opt/harness/src/server.js
