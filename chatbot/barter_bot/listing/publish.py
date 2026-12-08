"""Publish one finished listing through the platform's own route.

Contract read on 2026-12-08 from bikia-mern:
  Server/src/features/Listing/listing.routes.js lines 215-233
      router.use(verifyAccessToken); router.use(allowedTo("OWNER","ADMIN","SELLER"))
      POST /  ->  upload.fields([{name:"images",maxCount:10},{name:"videos",maxCount:2}])
                  validateSchema(createListingSchema), requireFixedPriceListing,
                  validateListingFiles, createListingController
  Server/src/features/Listing/create/listing.controller.js
      201 {success: true, message: "Listing created successfully", data: <serialized listing>}
      media files are uploaded to Cloudinary by the server; the client only sends bytes
  Server/src/features/Listing/create/listing.service.js
      the created row is written with status "PENDING_AI_REVIEW", so it reaches the platform's
      review queue and not the public marketplace until an admin approves it

The account's own access token is the only credential used: the route reads userId and companyId
from the token, so a listing is always created under the account that confirmed it.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request
import uuid
from typing import Any, Mapping, Sequence

PUBLISH_PATH = "/api/listings"
USER_AGENT = "barter-bot/1.0"

SESSION_AR = "الجلسة انتهت، لازم تسجل دخول تاني وبعدها نكمل النشر."
GENERIC_AR = "المنصة رفضت الإعلان، والرسالة اللي رجعت منها تحت."
UNREACHABLE_AR = "مش قادر أوصل للمنصة دلوقتي، فالإعلان لسه متنشرش."
CREATED_AR = "الإعلان اتنشر ووصل لمراجعة المنصة."


def _multipart(fields: Mapping[str, Any], images: Sequence[tuple[str, bytes]],
               videos: Sequence[tuple[str, bytes]]) -> tuple[bytes, str]:
    boundary = "----barterbot" + uuid.uuid4().hex
    parts: list[bytes] = []
    for name, value in fields.items():
        if value is None or value == "":
            continue
        parts.append(f"--{boundary}\r\n".encode())
        parts.append(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
        parts.append(str(value).encode("utf-8"))
        parts.append(b"\r\n")
    for field_name, items in (("images", images), ("videos", videos)):
        for filename, content in items:
            content_type = "video/mp4" if field_name == "videos" else "image/jpeg"
            parts.append(f"--{boundary}\r\n".encode())
            parts.append(f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'
                         f"Content-Type: {content_type}\r\n\r\n".encode())
            parts.append(content)
            parts.append(b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def read_answer(status: int, raw: bytes) -> dict[str, Any]:
    """Their envelope, turned into one result the flow can act on."""
    try:
        body = json.loads((raw or b"").decode("utf-8") or "null")
    except (UnicodeDecodeError, json.JSONDecodeError):
        body = None
    body = body if isinstance(body, Mapping) else {}
    data = body.get("data") if isinstance(body.get("data"), Mapping) else {}
    message = body.get("message") if isinstance(body.get("message"), str) else None
    listing_id = data.get("id") if isinstance(data.get("id"), str) else None
    if status in (200, 201) and body.get("success") is not False and listing_id:
        return {"ok": True, "status": status, "listing_id": listing_id,
                "listing_status": data.get("status"), "message_ar": CREATED_AR,
                "their_message": message, "warnings": body.get("warnings")}
    if status in (401, 403):
        return {"ok": False, "status": status, "listing_id": None, "listing_status": None,
                "message_ar": SESSION_AR, "their_message": message}
    return {"ok": False, "status": status, "listing_id": None, "listing_status": None,
            "message_ar": GENERIC_AR, "their_message": message}


class PublishClient:
    """Sends one finished listing to POST /api/listings as the account that confirmed it."""

    def __init__(self, base_url: str, timeout: float = 90.0,
                 post: Any = None):
        self.base_url = (base_url or "").rstrip("/")
        self.timeout = timeout
        self._post = post or self._http_post

    @staticmethod
    def _http_post(url: str, body: bytes, content_type: str, headers: dict,
                   timeout: float) -> tuple[int, bytes]:
        request = urllib.request.Request(url, data=body, method="POST",
                                         headers={"Content-Type": content_type,
                                                  "User-Agent": USER_AGENT, **headers})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as err:
            return err.code, err.read() or b""

    def publish(self, fields: Mapping[str, Any], images: Sequence[tuple[str, bytes]],
                videos: Sequence[tuple[str, bytes]], access_token: str) -> dict[str, Any]:
        if not access_token:
            return {"ok": False, "status": 0, "listing_id": None, "listing_status": None,
                    "message_ar": SESSION_AR, "their_message": None}
        body, content_type = _multipart(fields, images, videos)
        headers = {"Accept": "application/json", "Authorization": "Bearer " + access_token}
        try:
            status, raw = self._post(self.base_url + PUBLISH_PATH, body, content_type,
                                     headers, self.timeout)
        except Exception:                                    # refused, DNS, timeout
            return {"ok": False, "status": 0, "listing_id": None, "listing_status": None,
                    "message_ar": UNREACHABLE_AR, "their_message": None}
        return read_answer(status, raw)
