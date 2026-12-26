import json
import os
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from flask import Flask

from visits import connect, deliver, register_visits


class VisitTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.db = Path(directory.name) / "pending.sqlite"
        env = patch.dict(os.environ, COSMOS_VISIT_DB=str(self.db))
        env.start()
        self.addCleanup(env.stop)
        app = Flask("visit-tests")
        register_visits(app)
        self.client = app.test_client()

    def rows(self):
        with closing(connect(self.db)) as db:
            return [json.loads(r[0]) for r in db.execute("select body from pending")]

    def test_proxy_and_minimal_fields(self):
        res = self.client.post("/api/visit?secret=abc", headers={
            "Origin": "https://localhost", "X-Real-IP": "2001:db8::3",
            "X-Forwarded-For": "198.51.100.9", "Accept-Language": "en-GB,en",
            "Sec-CH-UA-Mobile": "?1", "Sec-CH-UA-Platform": '"Android"',
            "Authorization": "Bearer secret", "User-Agent": "TestAgent",
        }, json={"navigation": "reload", "app_name": "other", "ip": "198.51.100.20",
                 "width": 320, "height": 720, "password": "secret",
                 "referrer_domain": "https://example.org/?token=secret"})
        self.assertEqual(204, res.status_code)
        event, = self.rows()
        self.assertEqual(event["app_name"], "cosmos")
        self.assertEqual(event["client"], {"ip": "2001:db8::3", "language": "en-GB",
                                          "mobile_hint": True, "platform_hint": "Android"})
        self.assertEqual(event["viewport"], {"width": 320, "height": 720})
        self.assertNotIn("secret", json.dumps(event))
        self.assertNotIn("referrer_domain", event)

    def test_origin_and_validation(self):
        url = "/api/visit"
        for headers in [{"Sec-Fetch-Site": "cross-site"}, {"Origin": "https://example.org"}]:
            self.assertEqual(403, self.client.post(url, headers=headers, json={}).status_code)
        self.assertEqual(400, self.client.post(url, json={"navigation": []}).status_code)
        self.assertEqual(413, self.client.post(url, data="a" * 1025).status_code)
        self.assertEqual(400, self.client.get(url).status_code)
        self.client.head(url)
        self.assertEqual([], self.rows())

    def test_independent_visits_and_non_proxy(self):
        for _ in range(2):
            self.client.get("/api/visit", headers={"Sec-Fetch-Dest": "image",
                            "X-Real-IP": "127.0.0.1"}, environ_overrides={"REMOTE_ADDR": "192.0.2.1"})
        first, second = self.rows()
        self.assertEqual(first["client"]["ip"], "192.0.2.1")
        self.assertEqual(first["app_name"], "cosmos")
        self.assertEqual(first["event"]["navigation"], "noscript")
        self.assertNotEqual(first["event"]["id"], second["event"]["id"])

    @patch("visits.urllib.request.urlopen")
    def test_legacy_outbox_event_is_tagged_on_delivery(self, send):
        self.client.post("/api/visit", json={"navigation": "navigate"})
        event, = self.rows()
        del event["app_name"]
        with closing(connect(self.db)) as db:
            with db:
                db.execute("UPDATE pending SET body = ?", (json.dumps(event),))
            send.return_value.__enter__.return_value.status = 201
            self.assertTrue(deliver(db, "https://localhost:9200", "dummy", None))
        req = send.call_args.args[0]
        self.assertEqual(req.full_url, "https://localhost:9200/newspulse-logs/_create/" + event["event"]["id"])
        self.assertEqual(json.loads(req.data), {**event, "app_name": "cosmos"})
        self.assertEqual([], self.rows())

    @patch("visits.urllib.request.urlopen")
    def test_outage_retries_same_document(self, send):
        self.client.post("/api/visit", json={"navigation": "navigate"})
        with closing(connect(self.db)) as db:
            args = (db, "https://localhost:9200", "dummy", None)
            send.side_effect = TimeoutError()
            with self.assertRaises(TimeoutError):
                deliver(*args)
            self.assertEqual(1, len(self.rows()))
            send.side_effect = HTTPError("url", 409, "duplicate", None, None)
            self.assertTrue(deliver(*args))
            self.assertEqual(send.call_args_list[0].args[0].full_url,
                             send.call_args_list[1].args[0].full_url)
            self.assertEqual([], self.rows())


if __name__ == "__main__":
    unittest.main()
