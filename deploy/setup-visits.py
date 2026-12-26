"""Run on the Mac with python-dotenv. Pass bootstrap credentials only through SSH stdin."""
import base64
import json
import os
from pathlib import Path
import shlex
import ssl
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

# Cosmos logs to the shared usage-log data stream that NewsPulse owns: its mapping and ingest
# pipeline (user agent, place from client.ip) live in NewsPulse's scripts/schema.py and are
# created by its create_schema.py. This script never creates or changes them.
STREAM = "newspulse-logs"
LEGACY = "app-logs-v1"  # the old shared index, now an alias of STREAM; keys keep it for old builds
APP_FILTER = {"exists": {"field": "app_name"}}  # the other apps' events, never NewsPulse's
FOLDER = Path.home() / ".config" / "cosmos"


def setup_viewer(config, call, url):
    # The API filters app_name itself after reading this read-only alias. The alias
    # itself only shows events that carry app_name (Cosmos, Quran with AI…), never
    # NewsPulse's own. The delivery worker keeps its separate create_doc key and
    # cannot use this key to append events.
    alias = "cosmos-activity-read"
    current = call("GET", "/_alias/" + alias)
    if current is None:
        call("POST", "/_aliases", {"actions": [
            {"add": {"index": STREAM, "alias": alias, "filter": APP_FILTER}},
        ]})
    elif set(current) == {LEGACY}:
        # Still on the old index (before the merge): move it to the stream in one step.
        call("POST", "/_aliases", {"actions": [
            {"remove": {"index": LEGACY, "alias": alias}},
            {"add": {"index": STREAM, "alias": alias, "filter": APP_FILTER}},
        ]})
    elif set(current) != {STREAM} or current[STREAM]["aliases"][alias].get("filter") != APP_FILTER:
        raise SystemExit("Unexpected activity alias, left untouched")
    path = FOLDER / "viewer.json"
    if config.get("reuse_viewer"):
        if not path.exists():
            raise SystemExit("Existing viewer configuration not found")
        existing = json.loads(path.read_text())
        config["viewer"] = existing["username"]
        config["hash"] = existing["hash"]
    if path.exists():
        settings = json.loads(path.read_text())
        key = settings["key"]
    else:
        key = call("POST", "/_security/api_key", {
            "name": "cosmos-activity-viewer",
            "role_descriptors": {"viewer": {"cluster": [], "indices": [
                {"names": [alias], "privileges": ["read"]},
            ]}},
        })["encoded"]
    settings = {"url": url + "/" + alias + "/_search", "key": key,
                "username": config["viewer"], "hash": config["hash"]}
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(settings))
    temp.replace(path)
    print("Viewer account and read-only alias configured")


def remote_setup(config):
    os.umask(0o077)
    # Elasticsearch is on the same VM. Verify the node's loopback SAN
    # against the CA obtained directly from its local container.
    ca = subprocess.check_output([
        "docker", "exec", "es01", "cat", "/usr/share/elasticsearch/config/certs/http_ca.crt",
    ])
    context = ssl.create_default_context(cadata=ca.decode())
    url = "https://127.0.0.1:" + str(config["port"])
    credentials = (config["username"] + ":" + config["password"]).encode()
    auth = "Basic " + base64.b64encode(credentials).decode()

    def call(method, path, body=None):
        req = urllib.request.Request(
            url + path, method=method,
            data=None if body is None else json.dumps(body).encode(),
            headers={"Authorization": auth, "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, context=context, timeout=15) as res:
                return json.load(res)
        except urllib.error.HTTPError as exc:
            if method == "GET" and exc.code == 404:
                return None
            raise

    if "viewer" in config:
        return setup_viewer(config, call, url)

    streams = (call("GET", "/_data_stream/" + STREAM) or {}).get("data_streams", [])
    if not streams:
        raise SystemExit(f"{STREAM} doesn't exist: run NewsPulse's scripts/create_schema.py first")
    field = call("GET", f"/{STREAM}/_mapping/field/app_name") or {}
    types = {m["mappings"].get("app_name", {}).get("mapping", {}).get("app_name", {}).get("type")
             for m in field.values() if isinstance(m, dict) and m.get("mappings")}
    if "keyword" not in types:
        raise SystemExit(f"{STREAM} has no app_name field yet: run NewsPulse's scripts/create_schema.py")
    print("Shared usage-log stream ready:", STREAM)
    FOLDER.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = FOLDER / "visits.env"
    cert = FOLDER / "http_ca.crt"
    cert.write_bytes(ca)
    key_name = "cosmos-visits-appender"
    roles = {"cosmos": {
        "cluster": [], "indices": [{"names": [STREAM, LEGACY], "privileges": ["create_doc"]}],
    }}
    if path.exists():
        # Update only this deployment's dedicated appender, never a shared key.
        settings = dict(line.split("=", 1) for line in path.read_text().splitlines() if "=" in line)
        key_id = base64.b64decode(settings["COSMOS_ELASTIC_KEY"]).split(b":", 1)[0].decode()
        key_id = urllib.parse.quote(key_id, safe="")
        keys = call("GET", "/_security/api_key?id=" + key_id)["api_keys"]
        if (len(keys) != 1 or keys[0]["name"] != key_name or keys[0]["invalidated"]
                or set(keys[0]["role_descriptors"]) != {"cosmos"}):
            raise SystemExit("Unexpected API key, left untouched")
        call("PUT", "/_security/api_key/" + key_id, {"role_descriptors": roles})
    else:
        result = call("POST", "/_security/api_key", {
            "name": key_name, "role_descriptors": roles,
        })
        with path.open("x") as file:
            file.write(f"COSMOS_ELASTIC_URL={url}\nCOSMOS_ELASTIC_CA={cert}\n")
            file.write("COSMOS_ELASTIC_KEY=" + result["encoded"] + "\n")
        print("Created stream-scoped append-only key")
    print("Cosmos logger configured")


def bootstrap():
    from dotenv import dotenv_values
    env = dotenv_values(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
    target = os.environ.get("HOST", "hostinger")
    ssh = subprocess.check_output(["ssh", "-G", target], text=True)
    host = next(line.split()[1] for line in ssh.splitlines() if line.startswith("hostname "))
    url = urllib.parse.urlsplit(env["ELASTIC_URL"])
    if url.scheme != "https" or url.hostname != host:
        raise SystemExit("ELASTIC_URL must use HTTPS on the SSH deployment host")
    config = {"port": url.port or 443,
              "username": env["ELASTIC_USERNAME"], "password": env["ELASTIC_PASSWORD"]}
    if sys.argv[1:] == ["--viewer"]:
        from getpass import getpass
        from werkzeug.security import generate_password_hash
        config["viewer"] = input("Viewer username: ").strip()
        password = getpass("Viewer password: ")
        if not config["viewer"] or not password:
            raise SystemExit("Empty username or password")
        config["hash"] = generate_password_hash(password, method="scrypt")
    elif sys.argv[1:] == ["--expand-viewer"]:
        config["viewer"] = None
        config["reuse_viewer"] = True
    source = Path(__file__).read_text()
    subprocess.run(["ssh", target, "python3 -c " + shlex.quote(source) + " --remote"],
                   text=True, input=json.dumps(config), check=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--remote"]:
        remote_setup(json.load(sys.stdin))
    else:
        bootstrap()
