"""The pending listing a seller has been shown but not yet published.

One draft per seller, held in memory, with a single-use confirm token bound to that seller. The
publish button in the chat carries the draft id and that token; anything else is refused, which is
how "only the same account can publish" is enforced on our side before their route sees a request
(their route enforces the same thing again from the access token).

Nothing is written to the platform before the button is pressed: a draft here is a dict in this
process, so a seller who walks away leaves no half-listing behind.
"""
from __future__ import annotations

import secrets
import time
from dataclasses import dataclass, field
from typing import Any, Callable

DEFAULT_TTL_SECONDS = 1800

EXPIRED_AR = "الإعلان ده قديم، ابعتهولي تاني وأنا أجهزه من جديد."
WRONG_ACCOUNT_AR = "الإعلان ده مش بتاع الحساب ده، فمش هينفع أنشره منه."
USED_AR = "الإعلان ده اتنشر خلاص."
UNKNOWN_AR = "مش لاقي الإعلان ده، ابعتهولي تاني."


@dataclass
class Draft:
    draft_id: str
    user_id: str
    fields: dict[str, Any]
    images: list[tuple[str, bytes]] = field(default_factory=list)
    videos: list[tuple[str, bytes]] = field(default_factory=list)
    checks: dict[str, Any] = field(default_factory=dict)
    token: str = ""
    created_at: float = 0.0
    published: dict[str, Any] | None = None


class DraftStore:
    def __init__(self, ttl_seconds: int = DEFAULT_TTL_SECONDS,
                 clock: Callable[[], float] = time.time):
        self.ttl_seconds = ttl_seconds
        self._clock = clock
        self._drafts: dict[str, Draft] = {}

    def put(self, user_id: str, fields: dict[str, Any],
            images: list[tuple[str, bytes]] | None = None,
            videos: list[tuple[str, bytes]] | None = None,
            checks: dict[str, Any] | None = None) -> Draft:
        """Replace whatever this seller had pending: one listing at a time, no orphan drafts."""
        for draft_id, existing in list(self._drafts.items()):
            if existing.user_id == user_id:
                del self._drafts[draft_id]
        draft = Draft(
            draft_id="drf_" + secrets.token_hex(8),
            user_id=user_id,
            fields=dict(fields),
            images=list(images or []),
            videos=list(videos or []),
            checks=dict(checks or {}),
            token=secrets.token_urlsafe(16),
            created_at=self._clock(),
        )
        self._drafts[draft.draft_id] = draft
        return draft

    def get(self, draft_id: str) -> Draft | None:
        return self._drafts.get(draft_id)

    def expired(self, draft: Draft) -> bool:
        return (self._clock() - draft.created_at) > self.ttl_seconds

    def confirm(self, draft_id: str, user_id: str, token: str) -> tuple[Draft | None, str | None]:
        """The draft ready to publish, or None with the Arabic reason it was refused."""
        draft = self._drafts.get(draft_id)
        if draft is None:
            return None, UNKNOWN_AR
        if draft.user_id != user_id:
            return None, WRONG_ACCOUNT_AR
        if draft.published is not None:
            return None, USED_AR
        if not token or not secrets.compare_digest(token, draft.token):
            return None, WRONG_ACCOUNT_AR
        if self.expired(draft):
            return None, EXPIRED_AR
        return draft, None

    def mark_published(self, draft: Draft, result: dict[str, Any]) -> None:
        draft.published = dict(result)

    def drop(self, draft_id: str) -> None:
        self._drafts.pop(draft_id, None)

    def pending_for(self, user_id: str) -> Draft | None:
        for draft in self._drafts.values():
            if draft.user_id == user_id and draft.published is None:
                return draft
        return None
