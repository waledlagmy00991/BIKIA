"""Whose account a platform access token belongs to.

Their verifyAccessToken (Server/src/middlewares/verify.tokens.js on bikia-mern) checks the
signature against ACCESS_TOKEN_SECRET_KEY and then re-reads the user row by `payload.userId`, so
`userId` in the token is the account the platform will publish as. We read that claim here without
verifying the signature, only to refuse a publish that would go out under a different seller than
the one the listing was built for. Their server still does the real verification; nothing here is
a substitute for it, and the token is never stored, logged or echoed.
"""
from __future__ import annotations

import base64
import json


def token_user_id(token: str | None) -> str | None:
    """The userId claim, or None when the token is not a readable three-part JWT with one."""
    if not isinstance(token, str):
        return None
    parts = token.split(".")
    if len(parts) != 3 or not parts[1]:
        return None
    payload = parts[1] + "=" * (-len(parts[1]) % 4)
    try:
        data = json.loads(base64.urlsafe_b64decode(payload.encode("ascii")).decode("utf-8"))
    except Exception:
        return None
    user_id = data.get("userId") if isinstance(data, dict) else None
    return str(user_id) if user_id else None
