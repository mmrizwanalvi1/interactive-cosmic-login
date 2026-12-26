"""Cosmos page-open collection and a durable, single-consumer Elasticsearch outbox."""
import ipaddress
import json
import logging
import os
from pathlib import Path
import re
import sqlite3
import ssl
import time
import urllib.error
import urllib.request
import uuid
from contextlib import closing
from datetime import datetime, timezone

from flask import request

# Events go to the shared usage-log data stream (owned by NewsPulse, scripts/schema.py there),
# next to the other apps' events; app_name keeps Cosmos's apart. Until 2026-12-19 this was the
# app-logs-v1 index, now an alias of the same stream, so older deployments still deliver.
INDEX = os.getenv("COSMOS_LOG_INDEX", "newspulse-logs")
APP_NAME = "cosmos"
MAX_QUEUE = 50000
LOG = logging.getLogger("cosmos.visits")
KINDS = {"navigate", "reload", "back_forward", "restore", "prerender"}


def client_ip(req):
    # The loopback Gunicorn port is behind nginx, which overwrites X-Real-IP.
    # The left end of X-Forwarded-For and client JSON are untrusted.
    peer = ipaddress.ip_address(req.remote_addr)
    if peer.is_loopback and req.headers.get("X-Real-IP"):
        peer = ipaddress.ip_address(req.headers["X-Real-IP"])
    return str(peer)


def event_for(req, data):
    kind = data.get("navigation")
    if req.method == "GET":
        kind = "noscript"
    elif not isinstance(kind, str) or kind not in KINDS:
        raise ValueError("Invalid navigation")
    event = {
        "@timestamp": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
        "event": {"id": uuid.uuid4().hex, "action": "page_view", "navigation": kind},
        "app_name": APP_NAME,
        "service": {"name": APP_NAME},
        "url": {"domain": req.host.split(":")[0], "path": "/cosmos/"},
        "client": {"ip": client_ip(req)},
        "user_agent": {"original": req.headers.get("User-Agent", "Unknown")[:768]},
    }
    language = req.headers.get("Accept-Language", "").split(",")[0].split(";")[0]
    if re.fullmatch(r"[a-zA-Z0-9-]{1,35}", language):
        event["client"]["language"] = language
    mobile = req.headers.get("Sec-CH-UA-Mobile")
    if mobile in ("?0", "?1"):
        event["client"]["mobile_hint"] = mobile == "?1"
    platform = req.headers.get("Sec-CH-UA-Platform", "").strip('"')
    if re.fullmatch(r"[a-zA-Z0-9 ._-]{1,40}", platform):
        event["client"]["platform_hint"] = platform
    ref = data.get("referrer_domain")
    if isinstance(ref, str) and re.fullmatch(r"[A-Za-z0-9.-]{1,253}", ref):
        event["referrer_domain"] = ref.lower()
    w, h = data.get("width"), data.get("height")
    if all(type(n) is int and 0 < n <= 65535 for n in (w, h)):
        event["viewport"] = {"width": w, "height": h}
    return event


def connect(path):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=2)
    db.execute("PRAGMA secure_delete = ON")
    db.execute("CREATE TABLE IF NOT EXISTS pending (id TEXT PRIMARY KEY, body TEXT NOT NULL)")
    return db


def enqueue(path, event):
    with closing(connect(path)) as db, db:
        # Limit disk use if the cluster becomes unavailable.
        row = db.execute(
            "INSERT INTO pending SELECT ?, ? WHERE (SELECT count(*) FROM pending) < ?",
            (event["event"]["id"], json.dumps(event), MAX_QUEUE),
        )
        return row.rowcount == 1


def register_visits(app):
    @app.route("/api/visit", methods=["POST", "GET"])
    def record_visit():
        path = os.getenv("COSMOS_VISIT_DB")
        if not path or request.method == "HEAD":
            return "", 204
        if request.headers.get("Sec-Fetch-Site") not in (None, "same-origin"):
            return "", 403
        origin = request.headers.get("Origin")
        if origin and origin != "https://" + request.host:
            return "", 403
        if request.method == "POST":
            if request.content_length is None or request.content_length > 1024:
                return "", 413
            data = request.get_json(silent=True)
            if not isinstance(data, dict):
                return "", 400
        else:
            # Only the no-JavaScript image fallback uses GET.
            if request.headers.get("Sec-Fetch-Dest") != "image":
                return "", 400
            data = {}
        try:
            event = event_for(request, data)
            if not enqueue(Path(path), event):
                LOG.error("Visit outbox is full")
                return "", 503
        except ValueError:
            return "", 400
        except (OSError, sqlite3.Error):
            LOG.error("Visit outbox is unavailable")
            return "", 503
        return "", 204, {"Cache-Control": "no-store"}


def deliver(db, url, key, context):
    row = db.execute("SELECT id, body FROM pending ORDER BY rowid LIMIT 1").fetchone()
    if not row:
        return False
    identifier, body = row
    # Events queued before the switch have no application field.
    event = json.loads(body)
    event["app_name"] = APP_NAME
    # A data stream only accepts creates: _create keeps a retried event from being stored twice.
    req = urllib.request.Request(
        f"{url}/{INDEX}/_create/{identifier}",
        method="PUT", data=json.dumps(event).encode(),
        headers={"Authorization": "ApiKey " + key, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, context=context, timeout=6) as res:
            if res.status != 201:
                raise OSError("Unexpected Elasticsearch response")
    except urllib.error.HTTPError as error:
        # A retry after a lost response may find this event already indexed.
        if error.code != 409:
            raise
    with db:
        db.execute("DELETE FROM pending WHERE id = ?", (identifier,))
    return True


def run():
    url = os.environ["COSMOS_ELASTIC_URL"]
    key = os.environ["COSMOS_ELASTIC_KEY"]
    context = ssl.create_default_context(cafile=os.environ["COSMOS_ELASTIC_CA"])
    delay = 1
    with closing(connect(Path(os.environ["COSMOS_VISIT_DB"]))) as db:
        while True:
            try:
                if not deliver(db, url, key, context):
                    time.sleep(1)
                delay = 1
            except (OSError, sqlite3.Error) as error:
                LOG.warning("Visit delivery failed (%s), retry in %ss",
                            getattr(error, "code", type(error).__name__), delay)
                time.sleep(delay)
                delay = min(60, delay * 2)


if __name__ == "__main__":
    run()
