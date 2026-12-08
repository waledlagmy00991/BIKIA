"""HTTP service and adapter entry point (standard library only).

Adapter contract (what a platform backend or a Telegram/WhatsApp relay calls):
    handle_message(session_id: str, text: str, button: str | None = None,
                   account: dict | None = None) -> dict
    {"replies": [str], "buttons": [{"id", "label"}], "intent": str|None, "confidence": float|None,
     "action": None | {"type": "create_listing"|"search_listings"|"barter_offer"|"price_reference", ...},
     "state": str}
`action` is the structured result for the backend to act on; the bot itself never publishes anything.
`account` is the signed-in account the message came from: {"user_id", "roles", "company_id",
"token"}. It is optional and only read when present. With it, the bot serves a seller or an owner
too, through the role-scoped action registry; without it the bot is the buyer assistant it was.
The token is used for that call and never stored.

HTTP:  POST /message  {"session_id": "...", "text": "...", "button": "optional id", "account": {...}}   GET /health
Message text is never logged. Sessions live in memory only and expire after SESSION_TTL seconds.
"""
import base64
import json
import os
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .dialogue import Bot, Session
from .intent import IntentClassifier
from .retrieval import PriceRetriever

ROOT = Path(__file__).resolve().parent.parent
# Defaults so the service starts with only the two key files in place.
DEFAULT_BIKIA_API_URL = "http://localhost:3000"
DEFAULT_AI_SERVICE_URL = ("https://bikia-ai.livelyplant-d5aa6c4e.francecentral.azurecontainerapps.io")
# The keys live in the repo for the team, so a first run needs nothing set.
KEYS_DIR = ROOT / "keys"
DEFAULT_AI_KEY_FILE = KEYS_DIR / "ai_key.txt"
DEFAULT_LLM_KEY_FILE = KEYS_DIR / "llm_key.txt"


def key_file_for(env_name, default_path):
    """The key file to read: the env var when it is set, else the one beside the package."""
    value = (os.environ.get(env_name) or "").strip()
    return value or str(default_path)

SESSION_TTL = 1800
MAX_SESSIONS = 5000
MAX_BODY = 8 * 1024
MAX_LISTING_BODY = 24 * 1024 * 1024      # photos for one listing; a big video goes by path
MAX_ID = 128
CATEGORY_TTL = 600


def _listing_search():
    """The marketplace search the buyer flow calls, or None when no base URL is configured.

    BIKIA_API_URL is the public marketplace API (the bot only reads listings).
    BIKIA_API_TOKEN is optional: the route is public today.
    AI_SERVICE_URL points at our own AI service; when it is set the client asks its
    semantic endpoint first and falls back to the platform's text search silently.
    """
    base = (os.environ.get("BIKIA_API_URL") or DEFAULT_BIKIA_API_URL).strip()
    if not base:
        return None
    from .listings_client import ListingsClient

    key_file = key_file_for("AI_API_KEY_FILE", DEFAULT_AI_KEY_FILE)

    def _key():
        if not key_file:
            return None
        try:
            with open(key_file, encoding="utf-8") as handle:
                return handle.read().strip() or None
        except OSError:                     # a missing key file means no key, not a crash
            return None

    return ListingsClient(
        base,
        token=(os.environ.get("BIKIA_API_TOKEN") or None),
        semantic_url=(os.environ.get("AI_SERVICE_URL") or DEFAULT_AI_SERVICE_URL),
        ai_search_url=(os.environ.get("AI_SEARCH_URL") or DEFAULT_AI_SERVICE_URL),
        ai_key_provider=_key if key_file else None,
    ).search


class Engine:
    def __init__(self, prices=None, model=None, search=None, composer=None, actions=None,
                 demands=None, listing=None):
        if search is None:
            search = _listing_search()
        if demands is None:
            from .demand import DemandAlerts
            demands = DemandAlerts.from_env()   # off unless DEMAND_ALERT_ENABLED is set
        if composer is None:
            from .composer import Composer
            composer = Composer.from_env()
        self.bot = Bot(PriceRetriever(prices or ROOT / "data" / "prices.csv"),
                       IntentClassifier.load(model or ROOT / "barter_bot" / "intent_model.json"),
                       search=search, composer=composer, demands=demands)
        self.actions = actions
        self.listing = listing
        self.sessions = {}
        self.lock = threading.Lock()          # guards the dicts below, never a network call
        self._locks = {}                      # one lock per session, so a slow turn blocks only itself
        self._tokens = {}                 # user_id -> access token, this process only
        self._categories_cache = []
        self._categories_at = 0.0

    def _turn_lock(self, key):
        """The lock for one session. Held across a whole turn, so a session stays in order."""
        with self.lock:
            lock = self._locks.get(key)
            if lock is None:
                if len(self._locks) >= MAX_SESSIONS:
                    for k in [k for k, v in self._locks.items() if not v.locked()]:
                        del self._locks[k]
                        if len(self._locks) < MAX_SESSIONS // 2:
                            break
                lock = self._locks[key] = threading.Lock()
            return lock

    def action_flow(self):
        """Built on first use, so a run with no accounts never pays for the registry."""
        if self.actions is None:
            with self.lock:
                if self.actions is None:
                    from .actions.flow import ActionFlow
                    self.actions = ActionFlow.from_env()
        return self.actions

    def listing_flow(self):
        """Built on first use, and only when both service URLs are configured."""
        if self.listing is None:
            with self.lock:
                if self.listing is None:
                    self._build_listing_flow()
        return self.listing

    def _build_listing_flow(self):
        base = (os.environ.get("BIKIA_API_URL") or DEFAULT_BIKIA_API_URL).strip().rstrip("/")
        ai = (os.environ.get("AI_SERVICE_URL") or DEFAULT_AI_SERVICE_URL).strip().rstrip("/")
        if not base or not ai:
            return None
        from .listing import draft as draft_mod
        from .listing import flow as listing_flow
        from .listing import publish as publish_mod
        from .listing import vision as vision_mod

        key_file = key_file_for("AI_API_KEY_FILE", DEFAULT_AI_KEY_FILE)
        key = None
        if key_file:
            try:
                with open(key_file, encoding="utf-8") as handle:
                    key = handle.read().strip() or None
            except OSError:                 # a missing key file means no key, not a crash
                key = None
        self.listing = listing_flow.ListingFlow(
            draft_mod.DraftStore(),
            vision_mod.ImageVerdictClient(ai, api_key=key),
            publish_mod.PublishClient(base),
            categories=self._categories,
            token_for=self._token_for,
        )

    def _listing_turn(self, actor, text, button):
        """A seller in the listing context goes to the listing flow, and nowhere else.

        That is a seller with a listing already open, a seller opening one, or a press on the
        publish button. Everything else falls through to the action registry and the buyer bot.
        """
        flow = self.listing_flow()
        if flow is None:
            return None
        from .listing.flow import starts_listing

        intake = flow.intake(actor.user_id)
        open_listing = bool(intake.fields or intake.images or intake.videos) and not intake.published
        publishing = isinstance(button, str) and button.startswith("publish_listing:")
        if not (open_listing or publishing or starts_listing(text)):
            return None
        if actor.token:
            self._remember_token(actor.user_id, actor.token)
        if publishing:
            _, draft_id, draft_token = button.split(":", 2)
            result = flow.confirm(actor.user_id, draft_id, draft_token)
            return {"replies": [result.get("reply_ar") or ""], "buttons": [],
                    "published": bool(result.get("ok")),
                    "listing_id": (result.get("published") or {}).get("listing_id"),
                    "state": "listing"}
        answer = flow.step(actor.user_id, text or "")
        return {"replies": [answer.get("reply_ar") or ""],
                "buttons": answer.get("buttons") or [],
                "missing": answer.get("missing"),
                "needs_media": bool(answer.get("needs_media")),
                "blocked": bool(answer.get("blocked")),
                "draft_id": answer.get("draft_id"),
                "intent": "create_listing",
                "state": "listing"}

    def _remember_token(self, user_id, access_token):
        """Hold the seller's token for this process only, and only for its own account."""
        from .listing.identity import token_user_id

        token = str(access_token)
        if token_user_id(token) != user_id:
            raise ValueError("the access token does not belong to this account")
        with self.lock:
            if len(self._tokens) >= 500 and user_id not in self._tokens:
                self._tokens.pop(next(iter(self._tokens)))
            self._tokens[user_id] = token

    def _token_for(self, user_id):
        return self._tokens.get(user_id, "")

    def _categories(self):
        """The platform's own category list, cached, and an empty list when it cannot be read."""
        now = time.time()
        if self._categories_cache and now - self._categories_at < CATEGORY_TTL:
            return self._categories_cache
        base = (os.environ.get("BIKIA_API_URL") or DEFAULT_BIKIA_API_URL).strip().rstrip("/")
        rows = []
        if base:
            try:
                request = urllib.request.Request(base + "/api/listings/categories",
                                                 headers={"Accept": "application/json"})
                with urllib.request.urlopen(request, timeout=8) as response:
                    body = json.loads(response.read().decode("utf-8") or "null")
                data = body.get("data") if isinstance(body, dict) else body
                if isinstance(data, list):
                    rows = [{"id": str(row.get("id")), "name": str(row.get("name"))}
                            for row in data
                            if isinstance(row, dict) and row.get("id") and row.get("name")]
            except Exception:
                rows = []
        self._categories_cache = rows
        self._categories_at = now
        return rows

    @staticmethod
    def _media_item(row):
        from .listing.checks import MediaItem

        if not isinstance(row, dict):
            raise ValueError("each media item must be an object")
        name = str(row.get("filename") or "").strip()
        if not name or "/" in name or "\\" in name:
            raise ValueError("each media item needs a plain filename")
        content = row.get("content_b64")
        if content:
            try:
                return MediaItem(name, base64.b64decode(content, validate=True))
            except Exception:
                raise ValueError("content_b64 is not valid base64")
        path = str(row.get("path") or "").strip()
        if path:
            return MediaItem(name, None, path)
        raise ValueError("each media item needs content_b64 or path")

    def handle_listing_message(self, user_id, text, images=None, videos=None, access_token=None):
        """One seller message for a listing. The token lives in this process and nowhere else."""
        flow = self.listing_flow()
        if flow is None:
            raise ValueError("listing flow needs BIKIA_API_URL and AI_SERVICE_URL")
        if not isinstance(user_id, str) or not user_id or len(user_id) > MAX_ID:
            raise ValueError("user_id must be a non-empty string up to 128 chars")
        if not isinstance(text, str):
            raise ValueError("text must be a string")
        media = [self._media_item(row) for row in (images or [])]
        videos_media = [self._media_item(row) for row in (videos or [])]
        if access_token:
            self._remember_token(user_id, access_token)
        with self._turn_lock("listing:" + user_id):
            return flow.step(user_id, text, media, videos_media)

    def handle_listing_publish(self, user_id, draft_id, token, access_token=None):
        flow = self.listing_flow()
        if flow is None:
            raise ValueError("listing flow needs BIKIA_API_URL and AI_SERVICE_URL")
        if not isinstance(user_id, str) or not user_id or not isinstance(draft_id, str):
            raise ValueError("user_id and draft_id are required")
        if access_token:
            self._remember_token(user_id, access_token)
        with self._turn_lock("listing:" + user_id):
            result = flow.confirm(user_id, draft_id, str(token or ""))
            if result.get("ok"):
                self._tokens.pop(user_id, None)
            return result

    def _session(self, sid):
        now = time.time()
        with self.lock:
            return self._session_locked(sid, now)

    def _session_locked(self, sid, now):
        if len(self.sessions) >= MAX_SESSIONS:
            for k in [k for k, v in self.sessions.items() if now - v.touched > SESSION_TTL]:
                del self.sessions[k]
            if len(self.sessions) >= MAX_SESSIONS:
                oldest = min(self.sessions, key=lambda k: self.sessions[k].touched)
                del self.sessions[oldest]
        s = self.sessions.get(sid)
        if s is None or now - s.touched > SESSION_TTL:
            s = self.sessions[sid] = Session()
        return s

    def handle_message(self, session_id, text, button=None, account=None):
        if not isinstance(session_id, str) or not session_id or len(session_id) > MAX_ID:
            raise ValueError("session_id must be a non-empty string up to 128 chars")
        if not isinstance(text, str) or (button is not None and not isinstance(button, str)):
            raise ValueError("text and button must be strings")
        lock = self._turn_lock(session_id)
        if account is not None:
            from .actions.registry import Account
            actor = Account.from_dict(account) if isinstance(account, dict) else account
            with lock:
                listing = self._listing_turn(actor, text, button)
                answered = None if listing is not None else self.action_flow().handle(
                    actor, session_id, text, button)
            if listing is not None:
                return listing
            if answered is not None:
                return answered
        with lock:
            return self.bot.handle(self._session(session_id), text, button).to_dict()


def make_handler(engine):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):          # no access log: bodies and ids stay out of logs
            pass

        def _send(self, code, obj):
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            self._send(200, {"status": "ok"}) if self.path == "/health" else self._send(404, {"error": "not found"})

        def do_POST(self):
            routes = {"/message": MAX_BODY, "/listing/message": MAX_LISTING_BODY,
                      "/listing/publish": MAX_BODY}
            if self.path not in routes:
                return self._send(404, {"error": "not found"})
            limit = routes[self.path]
            try:
                n = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                return self._send(400, {"error": "bad content-length"})
            if n <= 0 or n > limit:
                return self._send(413 if n > limit else 400, {"error": "body size"})
            try:
                data = json.loads(self.rfile.read(n).decode("utf-8"))
                if not isinstance(data, dict):
                    raise ValueError("body must be an object")
                if self.path == "/message":
                    out = engine.handle_message(data.get("session_id"), data.get("text", ""),
                                               data.get("button"), data.get("account"))
                elif self.path == "/listing/message":
                    answer = engine.handle_listing_message(
                        data.get("user_id"), data.get("text", ""), data.get("images"),
                        data.get("videos"), data.get("access_token"))
                    out = {"replies": [answer.get("reply_ar") or ""],
                           "buttons": answer.get("buttons") or [],
                           "missing": answer.get("missing"),
                           "needs_media": bool(answer.get("needs_media")),
                           "blocked": bool(answer.get("blocked")),
                           "draft_id": answer.get("draft_id")}
                else:
                    answer = engine.handle_listing_publish(
                        data.get("user_id"), data.get("draft_id"), data.get("token"),
                        data.get("access_token"))
                    out = {"replies": [answer.get("reply_ar") or ""],
                           "ok": bool(answer.get("ok")),
                           "listing_id": (answer.get("published") or {}).get("listing_id")}
            except (ValueError, UnicodeDecodeError) as e:
                return self._send(400, {"error": str(e)[:200]})
            self._send(200, out)
    return H


def main():
    host = os.environ.get("BARTER_BOT_HOST", "127.0.0.1")
    port = int(os.environ.get("BARTER_BOT_PORT", "8080"))
    srv = ThreadingHTTPServer((host, port), make_handler(Engine()))
    print(f"barter-bot listening on {host}:{port}")
    srv.serve_forever()

if __name__ == "__main__":
    main()
