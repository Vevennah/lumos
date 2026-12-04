"""
LUMOS backend – Flask + SQLite.

    python backend/app.py          ->  open http://localhost:5050

Serves the existing front end unchanged and adds a small JSON API:
    GET    /api/health              server, model and mode status
    POST   /api/sessions            save a finished assessment; returns CR-MTSN scores + SHAP explanation
    GET    /api/sessions            list sessions        (hosted mode: teacher PIN required)
    GET    /api/sessions/<id>       one session          (hosted mode: the session's token or the PIN)
    DELETE /api/sessions            delete all sessions  (hosted mode: PIN required)
    DELETE /api/sessions/<id>       delete one session   (hosted mode: token or PIN)
    GET    /api/model               model card (metrics.json written by train.py)

Environment variables:
    LUMOS_HOSTED=1        enable hosted mode (parent-consent screen, per-session tokens, teacher PIN)
    LUMOS_ADMIN_PIN=...   teacher PIN for listing / deleting all sessions in hosted mode
    LUMOS_DB=path         SQLite file (default backend/lumos.db)
    PORT=5050             port
"""
import hmac
import json
import os
import secrets
import sqlite3
import time
import uuid

from flask import Flask, abort, g, jsonify, request, send_from_directory

from lumos_core import DOMAINS, features_from_log
from model_runtime import get_runtime, load_metrics, runtime_status

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
DB_PATH = os.environ.get("LUMOS_DB", os.path.join(HERE, "lumos.db"))
HOSTED = os.environ.get("LUMOS_HOSTED", "0") == "1"
ADMIN_PIN = os.environ.get("LUMOS_ADMIN_PIN", "")

app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 256 * 1024

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id          TEXT PRIMARY KEY,
    token       TEXT NOT NULL,
    created     TEXT NOT NULL,
    lang        TEXT NOT NULL,
    age         INTEGER NOT NULL,
    nick        TEXT,
    duration_ms INTEGER,
    consent     INTEGER NOT NULL DEFAULT 0,
    log_json    TEXT NOT NULL,
    demo_json   TEXT,
    model_json  TEXT
);
"""


# ------------------------------------------------------------------ database
def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.executescript(SCHEMA)
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def row_to_record(r, include_token=False):
    rec = {"id": r["id"], "date": r["created"], "lang": r["lang"], "age": r["age"], "nick": r["nick"] or "",
           "durationMs": r["duration_ms"], "log": json.loads(r["log_json"]),
           "results": json.loads(r["demo_json"]) if r["demo_json"] else None,
           "model": json.loads(r["model_json"]) if r["model_json"] else None, "server": True}
    if include_token:
        rec["token"] = r["token"]
    return rec


# ------------------------------------------------------------------ access control (hosted mode only)
def pin_ok():
    supplied = request.headers.get("X-Admin-Pin", "")
    return bool(ADMIN_PIN) and hmac.compare_digest(supplied, ADMIN_PIN)


def can_access(row):
    if not HOSTED:
        return True
    tok = request.args.get("token") or request.headers.get("X-Session-Token", "")
    return pin_ok() or (tok and hmac.compare_digest(tok, row["token"]))


# ------------------------------------------------------------------ CORS (lets index.html opened as a file talk to the server)
@app.after_request
def cors(resp):
    if request.path.startswith("/api/"):
        resp.headers["Access-Control-Allow-Origin"] = "*"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type, X-Admin-Pin, X-Session-Token"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp


@app.route("/api/<path:_any>", methods=["OPTIONS"])
def preflight(_any):
    return ("", 204)


# ------------------------------------------------------------------ validation
def validate(body):
    if not isinstance(body, dict):
        abort(400, "JSON object expected")
    try:
        age = int(body.get("age"))
    except (TypeError, ValueError):
        abort(400, "age must be a number")
    if not 5 <= age <= 12:
        abort(400, "age must be 5–12")
    lang = body.get("lang")
    if lang not in ("en", "kn"):
        abort(400, "lang must be en or kn")
    nick = str(body.get("nick") or "")[:20]
    log = body.get("log")
    if not isinstance(log, list) or not 1 <= len(log) <= 60:
        abort(400, "log must be a list of 1–60 answers")
    clean = []
    for e in log:
        try:
            if e["domain"] not in DOMAINS:
                raise ValueError
            clean.append({"domain": e["domain"], "id": str(e.get("id", ""))[:8], "a": float(e["a"]), "b": float(e["b"]),
                          "correct": bool(e["correct"]), "rt": max(0.0, min(float(e.get("rt", 0)), 600000.0)),
                          "thetaAfter": float(e.get("thetaAfter", 0))})
        except (KeyError, TypeError, ValueError):
            abort(400, "invalid answer in log")
    if HOSTED and body.get("consent") is not True:
        abort(403, "parent/guardian consent is required")
    return age, lang, nick, clean


def model_scores(age, log):
    rt = get_runtime()
    if rt is None:
        return None
    x = features_from_log(age, log)
    out = rt.score(x)
    out["explanation"] = rt.explain(x)
    out["source"] = "CR-MTSN"
    out["note"] = rt.info.get("note")
    return out


# ------------------------------------------------------------------ API
@app.get("/api/health")
def health():
    return jsonify({"ok": True, "hosted": HOSTED, "pinConfigured": bool(ADMIN_PIN), "model": runtime_status()})


@app.get("/api/model")
def model_card():
    return jsonify({"status": runtime_status(), "metrics": load_metrics()})


@app.post("/api/sessions")
def create_session():
    body = request.get_json(silent=True)
    age, lang, nick, log = validate(body)
    model = model_scores(age, log)
    sid, token = uuid.uuid4().hex[:16], secrets.token_urlsafe(16)
    demo = body.get("results")
    db().execute(
        "INSERT INTO sessions (id, token, created, lang, age, nick, duration_ms, consent, log_json, demo_json, model_json)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (sid, token, time.strftime("%Y-%m-%dT%H:%M:%S"), lang, age, nick, int(body.get("durationMs") or 0),
         1 if body.get("consent") else 0, json.dumps(log), json.dumps(demo) if demo else None,
         json.dumps(model) if model else None))
    db().commit()
    return jsonify({"id": sid, "token": token, "model": model}), 201


@app.get("/api/sessions")
def list_sessions():
    if HOSTED and not pin_ok():
        abort(403, "teacher PIN required")
    rows = db().execute("SELECT * FROM sessions ORDER BY created DESC").fetchall()
    return jsonify([row_to_record(r) for r in rows])


@app.get("/api/sessions/<sid>")
def get_session(sid):
    r = db().execute("SELECT * FROM sessions WHERE id = ?", (sid,)).fetchone()
    if r is None or not can_access(r):
        abort(404)
    return jsonify(row_to_record(r))


@app.delete("/api/sessions")
def delete_all():
    if HOSTED and not pin_ok():
        abort(403, "teacher PIN required")
    db().execute("DELETE FROM sessions")
    db().commit()
    return jsonify({"deleted": "all"})


@app.delete("/api/sessions/<sid>")
def delete_one(sid):
    r = db().execute("SELECT * FROM sessions WHERE id = ?", (sid,)).fetchone()
    if r is None or not can_access(r):
        abort(404)
    db().execute("DELETE FROM sessions WHERE id = ?", (sid,))
    db().commit()
    return jsonify({"deleted": sid})


@app.errorhandler(400)
@app.errorhandler(403)
@app.errorhandler(404)
def api_error(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": getattr(e, "description", str(e))}), e.code
    return e


# ------------------------------------------------------------------ front end (only these folders are public)
@app.get("/")
def index():
    return send_from_directory(ROOT, "index.html")


@app.get("/<folder>/<path:filename>")
def static_files(folder, filename):
    if folder not in ("css", "js", "assets"):
        abort(404)
    return send_from_directory(os.path.join(ROOT, folder), filename)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5050))
    st = runtime_status()
    print("\n  LUMOS is running →  http://localhost:%d\n" % port)
    print("  Model: " + ("CR-MTSN loaded" if st["loaded"] else "not trained yet – using demonstration scoring "
                         "(run: python backend/train.py)"))
    print("  SHAP library: " + ("installed" if st["shap"] else "not installed – using exact domain-level Shapley values"))
    print("  Mode: " + ("HOSTED (consent + PIN)" if HOSTED else "local") + "\n")
    app.run(host="0.0.0.0" if HOSTED else "127.0.0.1", port=port, debug=False)
