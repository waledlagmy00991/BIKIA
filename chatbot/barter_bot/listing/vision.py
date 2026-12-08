"""Client for the AI service's image verdict: POST /ai/image-search.

Contract read from the deployed service's own OpenAPI document on 2026-12-08
(https://bikia-ai.livelyplant-d5aa6c4e.francecentral.azurecontainerapps.io/openapi.json):

  multipart/form-data: image (binary, required), city, governorate, condition (optional text),
                       min_price, max_price (optional numbers), top_k (1..100, default 20)
  auth:                HTTP bearer, same key as /ai/search
  200 body:            ImageSearchResponse, whose `image` is
                       ImageInfo{family?, family_source, family_confidence, form?, rust?,
                                 material?, message_ar?, abstained=false, production_validated=false}

The key is never held on the instance: the caller passes it at call time. Standard library only.
"""
from __future__ import annotations

import json
import uuid
import urllib.error
import urllib.request
from typing import Any, Callable, Mapping

IMAGE_SEARCH_PATH = "/ai/image-search"
IMAGE_STATUS_PATH = "/ai/image-search/status"
USER_AGENT = "barter-bot/1.0"
TOP_K_MAX = 100
# The fields of ImageInfo we read. Anything else the service sends is carried but not used.
IMAGE_FIELDS = ("family", "family_source", "family_confidence", "form", "rust",
                "material", "message_ar", "abstained", "production_validated")


def _multipart(fields: Mapping[str, Any], image: bytes, filename: str,
               content_type: str) -> tuple[bytes, str]:
    boundary = "----barterbot" + uuid.uuid4().hex
    chunks: list[bytes] = []
    for name, value in fields.items():
        if value is None:
            continue
        chunks.append(f"--{boundary}\r\n".encode())
        chunks.append(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
        chunks.append(str(value).encode("utf-8"))
        chunks.append(b"\r\n")
    chunks.append(f"--{boundary}\r\n".encode())
    chunks.append(
        f'Content-Disposition: form-data; name="image"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n".encode())
    chunks.append(image)
    chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode())
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def normalize_image_info(answer: Mapping[str, Any] | None) -> dict[str, Any] | None:
    """The service's `image` object, with every field we read present."""
    if not isinstance(answer, Mapping):
        return None
    info = answer.get("image")
    if not isinstance(info, Mapping):
        return None
    out: dict[str, Any] = {name: info.get(name) for name in IMAGE_FIELDS}
    out["family"] = (out["family"] or None) and str(out["family"]).strip().lower()
    out["abstained"] = bool(out["abstained"])
    out["production_validated"] = bool(out["production_validated"])
    try:
        out["family_confidence"] = float(out["family_confidence"] or 0.0)
    except (TypeError, ValueError):
        out["family_confidence"] = 0.0
    out["status"] = answer.get("status")
    out["exact_listing_ids"] = list(answer.get("exact_listing_ids") or [])
    out["alternative_listing_ids"] = list(answer.get("alternative_listing_ids") or [])
    return out


class ImageVerdictClient:
    """One image in, the service's material verdict out. None when the service did not answer."""

    def __init__(self, base_url: str, api_key: str | None = None, timeout: float = 25.0,
                 top_k: int = 20,
                 post: Callable[[str, bytes, str, dict, float], tuple[int, bytes]] | None = None):
        self.base_url = (base_url or "").rstrip("/")
        self.api_key = api_key
        self.timeout = timeout
        self.top_k = max(1, min(int(top_k), TOP_K_MAX))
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

    def verdict(self, image: bytes, filename: str = "photo.jpg", *,
                city: str | None = None, governorate: str | None = None,
                condition: str | None = None, content_type: str = "image/jpeg") -> dict[str, Any] | None:
        if not image:
            return None
        fields = {"top_k": self.top_k, "city": city, "governorate": governorate,
                  "condition": condition}
        body, ctype = _multipart(fields, image, filename, content_type)
        headers = {"Accept": "application/json"}
        if self.api_key:
            headers["Authorization"] = "Bearer " + self.api_key
        try:
            status, raw = self._post(self.base_url + IMAGE_SEARCH_PATH, body, ctype,
                                     headers, self.timeout)
        except Exception:                                   # refused, DNS, timeout
            return None
        if status != 200:
            return None
        try:
            answer = json.loads(raw.decode("utf-8") or "null")
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None
        return normalize_image_info(answer)
