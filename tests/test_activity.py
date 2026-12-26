import json
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from flask import Flask
from werkzeug.security import generate_password_hash

import activity


class ActivityTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.queue = root / "queue.sqlite"
        env = patch.dict(
            os.environ, COSMOS_VISIT_DB=str(self.queue), COSMOS_CONFIG=str(root)
        )
        env.start()
        self.addCleanup(env.stop)
        self.app = Flask(__name__)
        self.app.config.update(
            TESTING=True,
            ACTIVITY_COOKIE_PATH="/api/",
            ACTIVITY_ACCOUNT={
                "username": "admin",
                "hash": generate_password_hash(
                    "valid-test", method="pbkdf2:sha256:1000"
                ),
            },
        )
        activity.register_activity(self.app)
        self.client = self.app.test_client()
        self.headers = {
            "X-Cosmos": "activity",
            "Origin": "https://localhost",
            "X-Real-IP": "192.0.2.15",
            "User-Agent": "Test phone",
        }
        search = patch("activity.search", return_value=[])
        self.search = search.start()
        self.addCleanup(search.stop)
        apps = patch("activity.list_apps", return_value=["cosmos", "earlyalert"])
        self.apps = apps.start()
        self.addCleanup(apps.stop)

    def login(self, password="valid-test", username="admin"):
        return self.client.post(
            "/api/login",
            headers=self.headers,
            json={
                "username": username,
                "password": password,
                "width": 395,
                "height": 870,
                "ip": "198.51.100.1",
                "action": "spoof",
            },
            base_url="https://localhost",
        )

    def records(self):
        return self.client.get("/api/activity", base_url="https://localhost")

    def test_login_history_and_session_revocation(self):
        self.assertEqual(self.records().status_code, 401)
        self.assertEqual(self.login("wrong-password").status_code, 401)
        self.assertEqual(self.login(username="unknown").status_code, 401)
        self.assertEqual(self.records().status_code, 401)
        self.search.assert_not_called()
        result = self.login()
        self.assertEqual(result.status_code, 200)
        for attr in ("Secure", "HttpOnly", "SameSite=Strict", "Max-Age=28800"):
            self.assertIn(attr, result.headers["Set-Cookie"])
        token = self.client.get_cookie(activity.COOKIE, path="/api/").value
        response = self.records()
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertNotIn("hash", response.get_json())
        self.assertEqual(
            self.client.post(
                "/api/logout",
                json={},
                headers=self.headers,
                base_url="https://localhost",
            ).status_code,
            200,
        )
        self.client.set_cookie(activity.COOKIE, token, path="/api/")
        self.assertEqual(self.records().status_code, 401)
        db = sqlite3.connect(self.queue)
        self.addCleanup(db.close)
        events = [
            json.loads(s)
            for (s,) in db.execute("select body from pending order by rowid")
        ]
        self.assertEqual(
            ["login_failed", "login_failed", "login_success", "logout"],
            [e["event"]["action"] for e in events],
        )
        self.assertEqual(events[2]["client"]["ip"], "192.0.2.15")
        self.assertEqual(events[2]["viewport"]["width"], 395)
        for secret in ("admin", "valid-test", "wrong-password", token, "spoof"):
            self.assertNotIn(secret, json.dumps(events))

    def test_expiration_and_account_reset(self):
        self.login()
        with patch("activity.time.time", return_value=1e11):
            self.assertEqual(self.records().status_code, 401)
        self.app.config["ACTIVITY_ACCOUNT"]["hash"] = "changed"
        self.assertEqual(self.records().status_code, 401)

    def test_rate_limit_shared_across_clients(self):
        for i in range(8):
            self.assertEqual(self.login("invalid").status_code, 401)
        self.client = self.app.test_client()
        self.assertEqual(self.login().status_code, 429)
        self.headers["X-Real-IP"] = "192.0.2.16"
        self.assertEqual(self.login().status_code, 200)

    def test_reject_cross_site_unconfigured_and_oversize(self):
        self.assertEqual(self.client.post("/api/login", json={}).status_code, 403)
        self.assertEqual(self.login("a" * 3000).status_code, 413)
        self.headers["Origin"] = "https://untrusted.invalid"
        self.assertEqual(self.login().status_code, 403)
        self.app.config["ACTIVITY_ACCOUNT"] = None
        self.assertEqual(self.login().status_code, 503)

    def test_projection_and_query_limits(self):
        self.login()
        self.search.return_value = [
            {
                "_source": {
                    "@timestamp": "2026-01-01T00:00:00Z",
                    "event": {"action": "page_view", "id": "a" * 32},
                    "secret": "never return",
                    "user_agent": {
                        "device": {"name": "iPhone", "type": "Phone"},
                        "os": {"name": "iOS"},
                    },
                }
            }
        ]
        row = self.records().get_json()["rows"][0]
        self.assertEqual(
            (row["device"], row["model"], row["os"]), ("Phone", "iPhone", "iOS")
        )
        self.assertNotIn("secret", row)
        self.assertEqual(self.client.get("/api/activity?after=bad").status_code, 400)
        self.search.side_effect = TimeoutError()
        self.assertEqual(self.records().status_code, 503)

    def test_app_selection_defaults_and_is_returned(self):
        self.login()
        response = self.records()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["app"], "cosmos")
        self.assertEqual(response.get_json()["apps"], ["cosmos", "earlyalert"])
        response = self.client.get(
            "/api/activity?app=earlyalert", base_url="https://localhost"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.search.call_args.args[3], "earlyalert")
        self.assertEqual(
            self.client.get(
                "/api/activity?app=Bad%20Name", base_url="https://localhost"
            ).status_code,
            400,
        )
