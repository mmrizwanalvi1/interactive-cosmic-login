"""Private Cosmos activity viewer. The browser never receives the index credential."""

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import ssl
import time
import urllib.request
from contextlib import closing
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request
from werkzeug.security import check_password_hash

from visits import APP_NAME, client_ip, enqueue, event_for

COOKIE = "cosmos_activity"
LIFETIME = 8 * 3600
BATCH = 1000
ACTIONS = ("page_view", "login_success", "login_failed", "logout")
APP_PATTERN = re.compile(r"[a-z0-9][a-z0-9._-]{0,63}\Z")


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def valid_app(value):
    return value if isinstance(value, str) and APP_PATTERN.fullmatch(value) else None


def search(settings, context, cursor, app_name=APP_NAME):
    filters = [{"term": {"app_name": app_name}}, {"terms": {"event.action": ACTIONS}}]
    query = {
        "query": {"bool": {"filter": filters}},
        "size": BATCH + 1,
        "_source": [
            "@timestamp",
            "event",
            "client",
            "user_agent",
            "viewport",
            "referrer_domain",
        ],
        "sort": [{"@timestamp": "desc"}, {"event.id": "desc"}],
        "track_total_hits": False,
    }
    if cursor:
        query["search_after"] = cursor
    req = urllib.request.Request(
        settings["url"],
        data=json.dumps(query).encode(),
        headers={
            "Authorization": "ApiKey " + settings["key"],
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, context=context, timeout=8) as response:
        result = json.load(response)
    if result.get("timed_out") or result.get("_shards", {}).get("failed"):
        raise OSError("Incomplete activity results")
    return result["hits"]["hits"]


def list_apps(settings, context):
    query = {
        "size": 0,
        "aggs": {"applications": {"terms": {"field": "app_name", "size": 100}}},
        "track_total_hits": False,
    }
    req = urllib.request.Request(
        settings["url"],
        data=json.dumps(query).encode(),
        headers={
            "Authorization": "ApiKey " + settings["key"],
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, context=context, timeout=8) as response:
        result = json.load(response)
    if result.get("timed_out") or result.get("_shards", {}).get("failed"):
        raise OSError("Incomplete application results")
    buckets = result.get("aggregations", {}).get("applications", {}).get("buckets", [])
    return sorted(
        app["key"] for app in buckets if valid_app(app.get("key"))
    )


def present(source, geo):
    client = source.get("client", {})
    agent = source.get("user_agent", {})
    device = agent.get("device", {})
    system = agent.get("os", {})
    address = client.get("ip", "")
    place = {}
    if geo and address:
        try:
            place = geo.get(address) or {}
        except ValueError:
            pass
    country = place.get("country", {})
    location = place.get("location", {})
    return {
        "id": source["event"]["id"],
        "app_name": source.get("app_name", APP_NAME),
        "time": source["@timestamp"],
        "action": source["event"]["action"],
        "navigation": source["event"].get("navigation"),
        "ip": address,
        "language": client.get("language"),
        "city": place.get("city", {}).get("names", {}).get("en"),
        "country": country.get("names", {}).get("en"),
        "code": country.get("iso_code"),
        "latitude": location.get("latitude"),
        "longitude": location.get("longitude"),
        "device": device.get("type")
        or ("Phone" if client.get("mobile_hint") else "Unknown"),
        "model": device.get("name"),
        "os": system.get("full") or system.get("name") or client.get("platform_hint"),
        "browser": agent.get("name"),
        "version": agent.get("version"),
        "agent": agent.get("original"),
        "viewport": source.get("viewport"),
        "referrer": source.get("referrer_domain"),
    }


def register_activity(app):
    folder = Path(os.environ.get("COSMOS_CONFIG", Path.home() / ".config/cosmos"))
    path = folder / "viewer.json"
    settings = json.loads(path.read_text()) if path.exists() else None
    context = geo = None
    if settings:
        context = ssl.create_default_context(cafile=str(folder / "http_ca.crt"))
        if (folder / "city.mmdb").is_file():
            import maxminddb

            geo = maxminddb.open_database(str(folder / "city.mmdb"))
    app.config.setdefault("ACTIVITY_ACCOUNT", settings)
    app.config.setdefault("ACTIVITY_COOKIE_PATH", "/cosmos/api/")
    app.config.setdefault("ACTIVITY_DB", folder / "sessions.sqlite")
    api = Blueprint("activity", __name__, url_prefix="/api")

    def database():
        db = sqlite3.connect(current_app.config["ACTIVITY_DB"], timeout=3)
        db.execute(
            "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER)"
        )
        db.execute("CREATE TABLE IF NOT EXISTS attempts (peer TEXT, expires INTEGER)")
        return db

    def session_id():
        # Rotating the configured password hash also invalidates previous sessions.
        return digest(
            current_app.config["ACTIVITY_ACCOUNT"]["hash"]
            + request.cookies.get(COOKIE, "")
        )

    def audit(action, data):
        path = os.getenv("COSMOS_VISIT_DB")
        if not path:
            return
        event = event_for(
            request,
            {
                "navigation": "navigate",
                "width": data.get("width"),
                "height": data.get("height"),
            },
        )
        event["event"] = {"id": event["event"]["id"], "action": action}
        try:
            if not enqueue(Path(path), event):
                current_app.logger.error("Activity outbox full")
        except (OSError, sqlite3.Error):
            current_app.logger.error("Activity outbox unavailable")

    @api.before_request
    def guard():
        if not current_app.config["ACTIVITY_ACCOUNT"]:
            return jsonify(error="Activity access is unavailable."), 503
        if request.headers.get("Sec-Fetch-Site") not in (None, "same-origin"):
            return "", 403
        if request.method == "POST":
            if request.content_length is None or request.content_length > 2048:
                return "", 413
            if not request.is_json or request.headers.get("X-Cosmos") != "activity":
                return "", 403
            origin = request.headers.get("Origin")
            if origin and origin != "https://" + request.host:
                return "", 403

    @api.after_request
    def private(response):
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @api.post("/login")
    def login():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return "", 400
        name, password = data.get("username"), data.get("password")
        if not isinstance(name, str) or not isinstance(password, str):
            return "", 400
        account = current_app.config["ACTIVITY_ACCOUNT"]
        peer = digest(client_ip(request))
        now = int(time.time())
        # Reserve an attempt across all workers before expensive password verification.
        with closing(database()) as db, db:
            db.execute("DELETE FROM attempts WHERE expires <= ?", (now,))
            db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
            if (
                db.execute(
                    "SELECT COUNT(*) FROM attempts WHERE peer=?", (peer,)
                ).fetchone()[0]
                >= 8
            ):
                return jsonify(error="Too many attempts. Try again in 10 minutes."), 429
            db.execute("INSERT INTO attempts VALUES (?,?)", (peer, now + 600))
        if not check_password_hash(
            account["hash"], password
        ) or not hmac.compare_digest(name.encode(), account["username"].encode()):
            audit("login_failed", data)
            return jsonify(error="Incorrect username or password."), 401
        token = secrets.token_urlsafe(32)
        with closing(database()) as db, db:
            db.execute("DELETE FROM attempts WHERE peer=?", (peer,))
            db.execute("DELETE FROM sessions WHERE token=?", (session_id(),))
            db.execute(
                "INSERT INTO sessions VALUES (?,?)",
                (digest(account["hash"] + token), now + LIFETIME),
            )
        audit("login_success", data)
        response = jsonify(ok=True)
        response.set_cookie(
            COOKIE,
            token,
            secure=True,
            httponly=True,
            samesite="Strict",
            path=current_app.config["ACTIVITY_COOKIE_PATH"],
            max_age=LIFETIME,
        )
        return response

    @api.post("/logout")
    def logout():
        with closing(database()) as db, db:
            removed = db.execute(
                "DELETE FROM sessions WHERE token=?", (session_id(),)
            ).rowcount
        if removed:
            audit("logout", {})
        response = jsonify(ok=True)
        response.delete_cookie(
            COOKIE,
            path=current_app.config["ACTIVITY_COOKIE_PATH"],
            secure=True,
            httponly=True,
            samesite="Strict",
        )
        return response

    @api.get("/activity")
    def activity():
        if not request.cookies.get(COOKIE):
            return jsonify(error="Sign in to see activity."), 401
        with closing(database()) as db:
            if not db.execute(
                "SELECT 1 FROM sessions WHERE token=? AND expires>?",
                (session_id(), time.time()),
            ).fetchone():
                return jsonify(error="Sign in to see activity."), 401
        cursor = request.args.get("after")
        app_name = request.args.get("app", APP_NAME)
        if not valid_app(app_name):
            return jsonify(error="Invalid application."), 400
        if cursor:
            if not re.fullmatch(r"[0-9]{1,15},[a-f0-9]{32}", cursor):
                return "", 400
            timestamp, identifier = cursor.split(",")
            cursor = [int(timestamp), identifier]
        account = current_app.config["ACTIVITY_ACCOUNT"]
        try:
            hits = search(account, context, cursor, app_name)
            available = list_apps(account, context)
            more = (
                ",".join(map(str, hits[BATCH - 1]["sort"]))
                if len(hits) > BATCH
                else None
            )
            rows = [present(hit["_source"], geo) for hit in hits[:BATCH]]
        except (ValueError, KeyError, OSError):
            current_app.logger.error("Activity search unavailable")
            return jsonify(error="Activity could not be loaded. Please retry."), 503
        return jsonify(
            username=account["username"],
            app=app_name,
            apps=sorted(set(available + [app_name])),
            rows=rows,
            after=more,
        )

    app.register_blueprint(api)
