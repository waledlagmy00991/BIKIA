"""The listing form exactly as bikia-mern enforces it on POST /api/listings.

Read on 2026-12-08 through the connected GitHub account, from:
  Server/src/features/Listing/create/listing.validator.js   the zod schema, ending in .strict()
  Server/src/middlewares/validate.listing.files.js          media counts and byte caps
  Server/src/features/Listing/create/listing.service.js     company must be VERIFIED, saved PENDING_AI_REVIEW
  Server/src/features/Listing/listing.routes.js             requireFixedPriceListing

Every limit below is the number in those files. Nothing here is inferred.
"""
from __future__ import annotations

from typing import Any, Mapping

# order matters: it is the order the bot asks in
REQUIRED = (
    "title",
    "description",
    "type",
    "price",
    "totalQuantity",
    "unit",
    "condition",
    "governorate",
    "city",
    "fullAddress",
    "shippingResponsibility",
    "categoryId",
)
OPTIONAL = ("minimumOrderQuantity", "storageRequirements", "defects", "specifications", "salesMethod")

ENUMS = {
    "type": ("FIXED", "DYNAMIC"),
    "salesMethod": ("FIXED_PRICE", "AUCTION"),
    "shippingResponsibility": ("SELLER", "BUYER", "ANY", "PLATFORM"),
}
LENGTHS = {"title": (1, 150), "description": (30, 3000)}

MEDIA = {
    "images_min": 3,
    "images_max": 10,
    "videos_min": 1,
    "videos_max": 2,
    "image_max_bytes": 10 * 1024 * 1024,
    "video_max_bytes": 100 * 1024 * 1024,
}

# The one route we publish through, and the only sales method it accepts.
PUBLISH_PATH = "/api/listings"
PUBLISH_SALES_METHOD = "FIXED_PRICE"

PROBLEMS_AR = {
    "missing": "ناقص: {field}",
    "title": "العنوان لازم يكون من 1 لـ 150 حرف.",
    "description": "الوصف لازم يكون من 30 لـ 3000 حرف.",
    "type": "نوع الإعلان لازم يكون FIXED أو DYNAMIC.",
    "salesMethod": "البيع من البوت بسعر ثابت، والمزاد له طريق تاني.",
    "shippingResponsibility": "مسؤولية الشحن لازم تكون SELLER أو BUYER أو ANY أو PLATFORM.",
    "price": "السعر لازم يكون أكبر من صفر.",
    "totalQuantity": "الكمية الكلية لازم تكون أكبر من صفر.",
    "minimumOrderQuantity": "أقل كمية للطلب لازم تكون أكبر من صفر، وبتتطلب بس في الإعلان بسعر متغير.",
    "categoryId": "التصنيف لازم يكون رقم تصنيف موجود عندهم.",
    "images": "لازم من 3 لـ 10 صور.",
    "videos": "لازم فيديو واحد على الأقل (وفيديو أو اتنين بالكتير).",
    "image_size": "كل صورة لازم تكون 10 ميجا أو أقل.",
    "video_size": "كل فيديو لازم يكون 100 ميجا أو أقل.",
}

FIELD_AR = {
    "title": "العنوان",
    "description": "الوصف",
    "type": "نوع الإعلان",
    "price": "السعر",
    "totalQuantity": "الكمية الكلية",
    "unit": "الوحدة",
    "condition": "الحالة",
    "governorate": "المحافظة",
    "city": "المدينة",
    "fullAddress": "العنوان بالتفصيل",
    "shippingResponsibility": "مسؤولية الشحن",
    "categoryId": "التصنيف",
    "minimumOrderQuantity": "أقل كمية للطلب",
}


def _text(value: Any) -> str:
    return "" if value is None else str(value).strip()


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool) or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def validate(fields: Mapping[str, Any]) -> list[str]:
    """Every reason the backend would refuse this listing, in Arabic. Empty list means it passes."""
    problems: list[str] = []
    f = fields or {}

    for name in REQUIRED:
        if name in ("price", "totalQuantity"):
            if _number(f.get(name)) is None:
                problems.append(PROBLEMS_AR["missing"].format(field=FIELD_AR.get(name, name)))
            continue
        if not _text(f.get(name)):
            problems.append(PROBLEMS_AR["missing"].format(field=FIELD_AR.get(name, name)))

    title = _text(f.get("title"))
    if title and not (LENGTHS["title"][0] <= len(title) <= LENGTHS["title"][1]):
        problems.append(PROBLEMS_AR["title"])
    description = _text(f.get("description"))
    if description and not (LENGTHS["description"][0] <= len(description) <= LENGTHS["description"][1]):
        problems.append(PROBLEMS_AR["description"])

    for name, allowed in ENUMS.items():
        value = _text(f.get(name))
        if value and value not in allowed:
            problems.append(PROBLEMS_AR[name])

    sales_method = _text(f.get("salesMethod")) or PUBLISH_SALES_METHOD
    if sales_method != PUBLISH_SALES_METHOD:
        problems.append(PROBLEMS_AR["salesMethod"])

    for name in ("price", "totalQuantity", "minimumOrderQuantity"):
        value = _number(f.get(name))
        if value is not None and value <= 0:
            problems.append(PROBLEMS_AR[name])

    if _text(f.get("type")) == "DYNAMIC" and _number(f.get("minimumOrderQuantity")) is None:
        problems.append(PROBLEMS_AR["minimumOrderQuantity"])
    if _text(f.get("type")) == "FIXED" and f.get("minimumOrderQuantity") not in (None, ""):
        problems.append(PROBLEMS_AR["minimumOrderQuantity"])

    return problems


def validate_media(images: list[tuple[str, int]] | None, videos: list[tuple[str, int]] | None) -> list[str]:
    """images and videos are (filename, byte size) pairs. Returns Arabic problems."""
    images = images or []
    videos = videos or []
    problems: list[str] = []
    if not (MEDIA["images_min"] <= len(images) <= MEDIA["images_max"]):
        problems.append(PROBLEMS_AR["images"])
    if not (MEDIA["videos_min"] <= len(videos) <= MEDIA["videos_max"]):
        problems.append(PROBLEMS_AR["videos"])
    if any(size > MEDIA["image_max_bytes"] for _, size in images):
        problems.append(PROBLEMS_AR["image_size"])
    if any(size > MEDIA["video_max_bytes"] for _, size in videos):
        problems.append(PROBLEMS_AR["video_size"])
    return problems


def to_form_fields(fields: Mapping[str, Any]) -> dict[str, str]:
    """The multipart text fields, as strings, with only what the route accepts."""
    out: dict[str, str] = {}
    for name in REQUIRED + OPTIONAL:
        value = (fields or {}).get(name)
        if value is None or value == "":
            continue
        if name == "specifications":
            import json
            out[name] = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
        elif name in ("price", "totalQuantity", "minimumOrderQuantity"):
            number = _number(value)
            out[name] = str(int(number)) if number is not None and float(number).is_integer() else str(number)
        else:
            out[name] = _text(value)
    out.setdefault("salesMethod", PUBLISH_SALES_METHOD)
    return out
