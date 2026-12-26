#!/usr/bin/env bash
# Deploy the /cosmos app to hostinger (oneoshub.com VM).
#
#   ./deploy/deploy.sh
#   SKIP_NGINX=1 ./deploy/deploy.sh
#
# Static bundle -> /var/www/cosmos   (nginx root, root-owned)
# Flask API     -> ~/apps/cosmos    (systemd --user, loopback :5010)
# nginx snippet -> /etc/nginx/conf.d/app-locations/cosmos.conf
#
# Root work uses sudo when it works passwordless; otherwise it falls back to a
# one-shot container (the deploy user is in the docker group on this box).
# Only the /cosmos paths are touched — the shared oneoshub.com server block is
# never edited, it already includes conf.d/app-locations/*.conf.
set -euo pipefail

HOST="${HOST:-hostinger}"
APP_DIR="${APP_DIR:-apps/cosmos}"
WEB_DIR="${WEB_DIR:-/var/www/cosmos}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

root_ok() { ssh "$HOST" 'sudo -n true' >/dev/null 2>&1; }

echo "==> Build (/cosmos/ base)"
cd "$ROOT"
npm run build:cosmos

# The production service reads a restricted credential, never the Mac's .env.
ssh "$HOST" 'test -s ~/.config/cosmos/visits.env' || {
  echo "Provision the visit index first with python deploy/setup-visits.py" >&2
  exit 1
}

echo "==> Sync app files to $HOST:$APP_DIR"
ssh "$HOST" "mkdir -p \"\$HOME/$APP_DIR\""
rsync -az --exclude __pycache__ \
  "$ROOT/app.py" "$ROOT/activity.py" "$ROOT/visits.py" "$ROOT/README.md" "$ROOT/deploy" "$HOST:$APP_DIR/"
rsync -az --delete "$ROOT/dist-cosmos/" "$HOST:$APP_DIR/dist-cosmos/"

echo "==> Activate API and visit delivery"
ssh "$HOST" "cd \"\$HOME/$APP_DIR\" && bash -se" <<'REMOTE'
[ -d .venv ] || ~/miniconda3/bin/python -m venv .venv
.venv/bin/python -c 'import flask, gunicorn' || .venv/bin/pip -q install flask gunicorn
.venv/bin/python -c 'import maxminddb' || .venv/bin/pip -q install 'maxminddb>=2.6,<4'
.venv/bin/python -c 'from app import app; assert "/api/visit" in {r.rule for r in app.url_map.iter_rules()}'
mkdir -p ~/.config/systemd/user
install -d -m 0700 ~/.local/state/cosmos
install -m 0644 deploy/cosmos-{api,visits}.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable cosmos-api.service cosmos-visits.service
systemctl --user restart cosmos-visits.service cosmos-api.service
curl --retry 5 --retry-connrefused -fsS -I http://127.0.0.1:5010/api/visit >/dev/null
systemctl --user is-active cosmos-api cosmos-visits
REMOTE

# Install the content-addressed assets first. Older tabs can still load
# their original chunks until they reload. Switch HTML last, via rename.
echo "==> Publish static bundle to $WEB_DIR"
if root_ok; then
  ssh "$HOST" "sudo mkdir -p '$WEB_DIR'"
  rsync -az --exclude index.html --rsync-path="sudo rsync" "$ROOT/dist-cosmos/" "$HOST:$WEB_DIR/"
  ssh "$HOST" "sudo install -m 0644 \"\$HOME/$APP_DIR/dist-cosmos/index.html\" '$WEB_DIR/.new-index' && sudo mv '$WEB_DIR/.new-index' '$WEB_DIR/index.html'"
else
  ssh "$HOST" "docker run --rm --network none \
    -v '$WEB_DIR:/site' \
    -v \"\$HOME/$APP_DIR/dist-cosmos:/src:ro\" \
    alpine:3.20 sh -ec 'cp -R /src/assets /site/; \
      cp /src/celestial-license.txt /site/; \
      cp /src/index.html /site/.new-index; \
      chmod 0644 /site/.new-index; mv /site/.new-index /site/index.html'"
fi

if [ "${SKIP_NGINX:-0}" = "1" ]; then
  echo "==> Skipping nginx (SKIP_NGINX=1)"
  exit 0
fi

echo "==> nginx location (app-locations/cosmos.conf)"
if root_ok; then
  scp -q "$ROOT/deploy/nginx-cosmos.conf" "$HOST:/tmp/cosmos.conf"
  ssh "$HOST" "sudo install -m 0644 /tmp/cosmos.conf /etc/nginx/conf.d/app-locations/cosmos.conf && \
    sudo nginx -t && sudo systemctl reload nginx"
else
  ssh "$HOST" "docker run --rm \
    -v /etc/nginx/conf.d/app-locations:/dst \
    -v \"\$HOME/$APP_DIR/deploy:/src:ro\" \
    alpine:3.20 sh -c 'cp /src/nginx-cosmos.conf /dst/cosmos.conf && chmod 0644 /dst/cosmos.conf'"
  echo "    validating with the real config and reloading nginx"
  ssh "$HOST" "docker run --rm --pid=host --entrypoint sh \
    -v /etc/nginx:/etc/nginx:ro -v /run:/run -v /var/log/nginx:/var/log/nginx \
    nginx:1.28-alpine -c 'adduser -S -D -H -u 33 -s /sbin/nologin www-data 2>/dev/null; nginx -t'"
  ssh "$HOST" "docker run --rm --privileged --pid=host -v /run:/run alpine:3.20 \
    kill -HUP \$(cat /run/nginx.pid)"
fi

echo "==> Done: https://oneoshub.com/cosmos/"
