"""The client half of the demand alert: compose it, offer it, and post it only when asked.

The backend route does not exist yet. Checked on 2026-12-08 against es1amnagm/BIKIA branch main:
no Notification or Demand model in the Prisma schema, no notifications router in app.js, no code
that reads `missing_demand`, and the notifications panel in the client is a component wired to
nothing. So everything here sits behind a switch that is off by default
(`DEMAND_ALERT_ENABLED`), and even when it is on, the offer appears only when the route answers a
probe. With the switch off the buyer flow behaves exactly as it did before.

The payload is the shape we gave their team, and only that shape:

    material_label, material_key, category_id, condition, governorate, city,
    min_price, max_price, raw_query
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable, Mapping

PAYLOAD_FIELDS = (
    "material_label",
    "material_key",
    "category_id",
    "condition",
    "governorate",
    "city",
    "min_price",
    "max_price",
    "raw_query",
)

OFFER_TEXT = "أنبهك لما تتوفر؟"
OFFER_BUTTON = ("notify_me", "نبّهني لما تتوفر")
CREATED_AR = "تمام، سجلت طلبك. هتتنبّه أول ما حاجة مطابقة تنزل."
LOGIN_AR = "محتاج تسجيل دخول عشان أسجل التنبيه على حسابك."
UNAVAILABLE_AR = "خدمة التنبيه لسه مش متاحة، فمش هسجل حاجة."
FAILED_AR = "مش قادر أسجل التنبيه دلوقتي."
PROBE_TTL = 600.0
TIMEOUT = 6.0

HttpCall = Callable[[str, str, dict | None, dict], tuple[int, Any]]


def _clean(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _num(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def demand_payload(missing: Mapping[str, Any] | None,
                   slots: Mapping[str, Any] | None = None) -> dict[str, Any] | None:
    """The nine fields, taken from the AI service's missing_demand and the buyer's own slots.

    Nothing is invented: a value the service did not return and the buyer did not say stays null.
    `category_id` is null today because the service returns a concept key (`material_key`), not a
    category uuid; the runbook says so, and their route can accept the key until it resolves one.
    """
    if not isinstance(missing, Mapping):
        return None
    slots = slots if isinstance(slots, Mapping) else {}

    label = _clean(missing.get("material_label")) or _clean(slots.get("material"))
    if not label:
        return None

    city = _clean(missing.get("city")) or _clean(slots.get("city"))
    if not city:
        location = missing.get("location")
        if isinstance(location, list) and len(location) == 1:
            city = _clean(location[0])

    return {
        "material_label": label,
        "material_key": _clean(missing.get("material_key")),
        "category_id": _clean(missing.get("category_id")),
        "condition": _clean(missing.get("condition")) or _clean(slots.get("condition")),
        "governorate": _clean(missing.get("governorate")),
        "city": city,
        "min_price": _num(missing.get("min_price")),
        "max_price": _num(missing.get("max_price")),
        "raw_query": _clean(missing.get("raw_query")) or _clean(slots.get("_last_message")),
    }


@dataclass
class DemandResult:
    ok: bool
    message_ar: str
    status: int | None = None
    payload: Any = field(default=None, repr=False)


def _urllib_http(timeout: float = TIMEOUT) -> HttpCall:
    def _call(method: str, url: str, body: dict | None, headers: dict) -> tuple[int, Any]:
        data = None if body is None else json.dumps(body).encode("utf-8")
        request = urllib.request.Request(
            url, data=data, method=method,
            headers={"Content-Type": "application/json", "User-Agent": "barter-bot/1.0", **headers},
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read().decode("utf-8", "replace")
                try:
                    return response.status, json.loads(raw) if raw else {}
                except json.JSONDecodeError:
                    return response.status, {"message": raw[:200]}
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8", "replace")
            try:
                return err.code, json.loads(raw) if raw else {}
            except json.JSONDecodeError:
                return err.code, {"message": raw[:200]}
    return _call


class DemandAlerts:
    """Off by default. On, it offers the alert only when the route answers a probe."""

    def __init__(self, url: str | None = None, enabled: bool = False,
                 http: HttpCall | None = None, token_provider: Callable[[], str | None] | None = None,
                 probe_ttl: float = PROBE_TTL, clock: Callable[[], float] = time.time):
        self.url = (url or "").strip() or None
        self.enabled = bool(enabled)
        self.http = http or _urllib_http()
        self.token_provider = token_provider
        self.probe_ttl = probe_ttl
        self.clock = clock
        self._probe: tuple[bool, float] | None = None

    @classmethod
    def from_env(cls, token_provider: Callable[[], str | None] | None = None) -> "DemandAlerts":
        enabled = (os.environ.get("DEMAND_ALERT_ENABLED") or "").strip().lower() in {"1", "true", "yes", "on"}
        url = (os.environ.get("DEMAND_ALERT_URL") or "").strip()
        if not url:
            base = (os.environ.get("BIKIA_API_URL") or "").strip().rstrip("/")
            url = f"{base}/api/demands" if base else ""
        if token_provider is None:
            def token_provider() -> str | None:            # noqa: D401 - a plain callable
                return (os.environ.get("BIKIA_API_TOKEN") or "").strip() or None
        return cls(url=url or None, enabled=enabled, token_provider=token_provider)

    # -- is the route there? -----------------------------------------------
    def available(self) -> bool:
        """A probe, cached. It never posts: an OPTIONS request cannot create anything."""
        if not self.enabled or not self.url:
            return False
        now = self.clock()
        if self._probe is not None:
            answer, at = self._probe
            if now - at < self.probe_ttl:
                return answer
        try:
            status, _ = self.http("OPTIONS", self.url, None, {})
            answer = 200 <= int(status) < 300
        except Exception:
            answer = False
        self._probe = (answer, now)
        return answer

    def offer(self, missing: Mapping[str, Any] | None,
              slots: Mapping[str, Any] | None = None) -> tuple[dict[str, Any], str, tuple[str, str]] | None:
        """The payload, the question and the button, or None when the offer must not appear."""
        if not self.enabled:
            return None
        if isinstance(missing, Mapping) and not missing.get("alert_eligible"):
            return None
        payload = demand_payload(missing, slots)
        if payload is None or not self.available():
            return None
        return payload, OFFER_TEXT, OFFER_BUTTON

    # -- the one write -----------------------------------------------------
    def create(self, payload: Mapping[str, Any], token: str | None = None) -> DemandResult:
        if not self.enabled:
            return DemandResult(False, UNAVAILABLE_AR)
        if not self.url:
            return DemandResult(False, UNAVAILABLE_AR)
        token = token if token is not None else (self.token_provider() if self.token_provider else None)
        if not token:
            return DemandResult(False, LOGIN_AR)
        body = {key: payload.get(key) for key in PAYLOAD_FIELDS}
        try:
            status, answer = self.http("POST", self.url, body, {"Authorization": f"Bearer {token}"})
        except Exception as err:                     # network, DNS, timeout
            return DemandResult(False, f"{FAILED_AR} ({type(err).__name__})")
        if 200 <= int(status) < 300:
            return DemandResult(True, CREATED_AR, int(status), answer)
        if int(status) in (401, 403):
            return DemandResult(False, LOGIN_AR, int(status), answer)
        if int(status) in (404, 405):
            self._probe = (False, self.clock())      # the route is gone: stop offering it
            return DemandResult(False, UNAVAILABLE_AR, int(status), answer)
        return DemandResult(False, FAILED_AR, int(status), answer)
