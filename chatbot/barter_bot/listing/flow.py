"""The seller's chat flow: from "عندي حديد للبيع" to a publish button on a finished listing.

Rules this flow follows, all of them the user's:
  - every message is read for every field it carries, and nothing already known is asked again
  - one question per turn, in Egyptian Arabic, in the order the platform's form needs
  - the material check runs on the photos and on the video before anything is offered for publish
  - nothing is written to the platform until the seller presses the publish button, and that button
    only works for the account that was shown the listing
  - the publish call is their own POST /api/listings, with the seller's own token

Deterministic extraction owns every value. There is no model in this module: a value the seller
did not say is a value we do not send.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Callable, Mapping, Sequence

from . import checks as checks_mod
from . import contract, draft as draft_mod, identity, media, publish as publish_mod

GOVERNORATES = (
    "القاهرة", "الجيزة", "الإسكندرية", "الدقهلية", "الشرقية", "المنوفية", "القليوبية",
    "البحيرة", "الغربية", "بورسعيد", "دمياط", "الإسماعيلية", "السويس", "كفر الشيخ",
    "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان",
    "البحر الأحمر", "الوادي الجديد", "مطروح", "شمال سيناء", "جنوب سيناء",
)

UNIT_WORDS = {
    "طن": "طن", "أطنان": "طن", "اطنان": "طن", "كيلو": "كجم", "كجم": "كجم",
    "كيلوجرام": "كجم", "متر مربع": "متر مربع", "متر مكعب": "متر مكعب", "م3": "متر مكعب",
    "م2": "متر مربع", "متر": "متر", "امتار": "متر", "أمتار": "متر",
    "قطعة": "قطعة", "قطع": "قطعة", "لفة": "لفة", "شيكارة": "شيكارة", "شكارة": "شيكارة",
}

CONDITION_WORDS = {
    "جديد": "new", "جديدة": "new", "مستعمل": "used", "مستعملة": "used",
    "خردة": "used", "كسر": "used", "تشغيل": "used",
}

SHIPPING_WORDS = (
    (("على المشتري", "على المشترى", "المشتري يشيل", "هو يشيل"), "BUYER"),
    (("عليا", "على البايع", "أنا أشيل", "انا اشيل"), "SELLER"),
    (("المنصة", "الموقع"), "PLATFORM"),
    (("الاتنين", "مش فارقة", "أي حد"), "ANY"),
)

QUESTIONS_AR = {
    "title": "اكتبلي عنوان قصير للإعلان، زي: خردة حديد تسليح 12 مم.",
    "description": "اكتبلي وصف من 30 حرف على الأقل: المادة، حالتها، ومتخزنة فين.",
    "type": "السعر ثابت ولا متغير؟ (ثابت / متغير)",
    "price": "السعر كام للوحدة؟",
    "totalQuantity": "عندك كام وحدة للبيع؟",
    "unit": "الوحدة إيه؟ (طن، كجم، متر، قطعة...)",
    "condition": "المادة جديدة ولا مستعملة؟",
    "governorate": "في أنهي محافظة؟",
    "city": "في أنهي مدينة أو منطقة؟",
    "fullAddress": "العنوان بالتفصيل عشان الاستلام؟",
    "shippingResponsibility": "الشحن على مين؟ (عليك، على المشتري، على المنصة، أو أي حد)",
    "categoryId": "اختارلي التصنيف المناسب من دول: {categories}",
}

DONE_AR = "تمام، كل حاجة جاهزة. دي صورة الإعلان النهائي:"
PRESS_AR = "اضغط نشر عشان يتبعت للمنصة."
MEDIA_FIRST_AR = "لازم أول حاجة 3 صور على الأقل وفيديو واحد للمادة، ابعتهم وأنا أكمل معاك."
BLOCKED_AR = "مش هقدر أنشر الإعلان كده:"
UNVERIFIED_AR = "ملاحظة: {files} مش متحقق منها، بس مش هتمنع النشر."
NO_CATEGORY_AR = "مش لاقي تصنيف بالاسم ده عند المنصة، اكتبلي اسم تاني أو اختار من اللي فوق."
PUBLISH_FAILED_AR = "الإعلان متنشرش: {message}"
OTHER_ACCOUNT_TOKEN_AR = "الجلسة اللي فتحت بيها الإعلان مش هي اللي هتنشره، سجل دخول تاني بنفس الحساب وبعدها اضغط نشر."

_NUMBER_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(ألف|الف|آلاف|الاف)?")
_MULTIPLIERS = {"ألف": 1000, "الف": 1000, "آلاف": 1000, "الاف": 1000}


def _clean(text: str) -> str:
    return (text or "").replace("،", " ").replace(",", " ").strip()


def parse_number(text: str) -> float | None:
    """The first number in the sentence, with an Arabic thousands word applied."""
    match = _NUMBER_RE.search(_clean(text))
    if not match:
        return None
    raw = match.group(1).replace(",", ".")
    try:
        value = float(raw)
    except ValueError:
        return None
    if match.group(2) in _MULTIPLIERS:
        value *= _MULTIPLIERS[match.group(2)]
    return value


def extract_fields(text: str, categories: Sequence[Mapping[str, Any]] = ()) -> dict[str, Any]:
    """Every field this sentence carries, and nothing it does not."""
    out: dict[str, Any] = {}
    sentence = re.sub(r"\s+", " ", (text or "").strip())
    if not sentence:
        return out

    for governorate in GOVERNORATES:
        if governorate in sentence:
            out["governorate"] = governorate
            break

    for word, unit in UNIT_WORDS.items():
        if word in sentence:
            out["unit"] = unit
            break

    for word, condition in CONDITION_WORDS.items():
        if word in sentence:
            out["condition"] = condition
            break

    for words, responsibility in SHIPPING_WORDS:
        if any(word in sentence for word in words):
            out["shippingResponsibility"] = responsibility
            break

    if "متغير" in sentence:
        out["type"] = "DYNAMIC"
    elif "ثابت" in sentence:
        out["type"] = "FIXED"

    # A number belongs to the field named next to it: "18 طن" is a quantity, "سعر الطن 42000"
    # is a price. The words nearest before a number decide, then a unit right after it does.
    price_words = ("سعر", "جنيه", "للطن", "للكيلو", "الوحدة", "السعر")
    quantity_words = ("عندي", "كام", "كمية", "متاح", "متوفر")
    for match in _NUMBER_RE.finditer(sentence):
        before = sentence[max(0, match.start() - 18):match.start()]
        after = sentence[match.end():match.end() + 15]
        number = parse_number(match.group(0))
        if number is None:
            continue
        if "price" not in out and any(word in before for word in price_words):
            out["price"] = number
        elif "totalQuantity" not in out and any(word in before for word in quantity_words):
            out["totalQuantity"] = number
        elif "totalQuantity" not in out and any(word in after for word in UNIT_WORDS):
            out["totalQuantity"] = number

    for category in categories:
        name = str(category.get("name") or "")
        if name and name in sentence:
            out["categoryId"] = category.get("id")
            out["category_name"] = name
            break

    return out


START_PHRASES = (
    "أنشر إعلان", "انشر اعلان", "أضيف إعلان", "اضيف اعلان", "إعلان جديد", "اعلان جديد",
    "عايز أبيع", "عايز ابيع", "عندي حاجة للبيع", "عندى حاجة للبيع", "أبيع بضاعة", "ابيع بضاعة",
)


def starts_listing(text: str | None) -> bool:
    """Whether this message opens the listing flow rather than a search.

    Only seller phrasing counts: a buyer asking to buy must never land here.
    """
    sentence = (text or "").strip()
    if not sentence:
        return False
    return any(phrase in sentence for phrase in START_PHRASES)


def render_listing(fields: Mapping[str, Any], checks: Mapping[str, Any] | None = None,
                   category_name: str | None = None) -> str:
    """The finished listing as the seller will see it before the button."""
    lines = [str(fields.get("title") or "").strip()]
    price = fields.get("price")
    quantity = fields.get("totalQuantity")
    unit = fields.get("unit") or ""
    lines.append(f"السعر: {price:g} جنيه / {unit}".strip() if isinstance(price, (int, float)) else "السعر: -")
    lines.append(f"الكمية: {quantity:g} {unit}".strip() if isinstance(quantity, (int, float)) else "الكمية: -")
    condition = {"new": "جديد", "used": "مستعمل"}.get(str(fields.get("condition")), str(fields.get("condition") or "-"))
    lines.append(f"الحالة: {condition}")
    place = "، ".join(part for part in (fields.get("city"), fields.get("governorate")) if part)
    lines.append(f"المكان: {place or '-'}")
    lines.append(f"العنوان: {fields.get('fullAddress') or '-'}")
    if category_name or fields.get("categoryId"):
        lines.append(f"التصنيف: {category_name or fields.get('categoryId')}")
    shipping = {
        "SELLER": "عليا", "BUYER": "على المشتري", "PLATFORM": "على المنصة", "ANY": "أي حد",
    }.get(str(fields.get("shippingResponsibility")), str(fields.get("shippingResponsibility") or "-"))
    lines.append(f"الشحن: {shipping}")
    lines.append(f"نوع السعر: {'ثابت' if str(fields.get('type')) == 'FIXED' else 'متغير'}")
    lines.append("")
    lines.append(str(fields.get("description") or "").strip())
    if checks:
        photos = len(checks.get("photos") or [])
        videos = len(checks.get("videos") or [])
        frames = checks.get("frames_per_video")
        lines.append("")
        lines.append(f"الصور: {photos} · الفيديوهات: {videos} (بنتحقق من {frames} فريم لكل فيديو)")
        if checks.get("unverified"):
            lines.append(UNVERIFIED_AR.format(files="، ".join(checks["unverified"])))
    return "\n".join(line for line in lines if line is not None)


@dataclass
class Intake:
    user_id: str
    fields: dict[str, Any] = field(default_factory=dict)
    images: list[tuple[str, bytes]] = field(default_factory=list)
    videos: list[tuple[str, bytes]] = field(default_factory=list)
    checks: dict[str, Any] | None = None
    checked_counts: tuple[int, int] | None = None
    asked: str | None = None
    media_asked: bool = False
    published: dict[str, Any] | None = None
    blocked: bool = False


class ListingFlow:
    """One seller's listing, turn by turn. Deterministic: the same words always fill the same fields."""

    def __init__(self, store: draft_mod.DraftStore, verdict_client: Any, publish_client: Any,
                 categories: Callable[[], Sequence[Mapping[str, Any]]] | None = None,
                 sampler: Callable[..., list[bytes]] = media.sample_frames,
                 frame_count: int = media.FRAME_COUNT,
                 token_for: Callable[[str], str] | None = None):
        self.store = store
        self.verdict_client = verdict_client
        self.publish_client = publish_client
        self.categories = categories or (lambda: [])
        self.sampler = sampler
        self.frame_count = frame_count
        self.token_for = token_for or (lambda _user_id: "")
        self._intakes: dict[str, Intake] = {}

    def intake(self, user_id: str) -> Intake:
        if user_id not in self._intakes:
            self._intakes[user_id] = Intake(user_id=user_id)
        return self._intakes[user_id]

    def _fill_asked(self, intake: Intake, text: str) -> None:
        """The seller's answer to the question we just asked goes to that field, verbatim."""
        name = intake.asked
        value = text.strip()
        if not name or not value:
            return
        if str(intake.fields.get(name) or "").strip():
            return
        if name in ("price", "totalQuantity"):
            number = parse_number(value)
            if number is not None:
                intake.fields[name] = number
        elif name == "categoryId":
            for category in self.categories():
                if str(category.get("name") or "") and str(category.get("name")) in value:
                    intake.fields["categoryId"] = category.get("id")
                    intake.fields["category_name"] = category.get("name")
                    break
        elif name == "type":
            if "متغير" in value:
                intake.fields["type"] = "DYNAMIC"
            elif "ثابت" in value:
                intake.fields["type"] = "FIXED"
            else:
                intake.fields["type"] = value
        elif name == "condition":
            for word, condition in CONDITION_WORDS.items():
                if word in value:
                    intake.fields["condition"] = condition
                    break
            else:
                intake.fields["condition"] = value
        elif name == "shippingResponsibility":
            for words, responsibility in SHIPPING_WORDS:
                if any(word in value for word in words):
                    intake.fields["shippingResponsibility"] = responsibility
                    break
            else:
                intake.fields["shippingResponsibility"] = value
        else:
            intake.fields[name] = value
        if str(intake.fields.get(name) or "").strip():
            intake.asked = None

    def _next_field(self, fields: Mapping[str, Any]) -> str | None:
        for name in contract.REQUIRED:
            if name == "categoryId":
                if not fields.get("categoryId"):
                    return name
                continue
            if name in ("price", "totalQuantity"):
                if not isinstance(fields.get(name), (int, float)):
                    return name
                continue
            if not str(fields.get(name) or "").strip():
                return name
        return None

    def _ask(self, intake: Intake, name: str | None, extra: str = "") -> dict[str, Any]:
        """Ask exactly one question, and remember which field it was for."""
        if name is None:
            intake.asked = None
            return {"reply_ar": extra, "buttons": [], "missing": None}
        intake.asked = name
        reply = (extra + "\n" + self._question(name)) if extra else self._question(name)
        return {"reply_ar": reply, "buttons": [], "missing": name}

    def _question(self, name: str) -> str:
        if name == "categoryId":
            names = "، ".join(str(c.get("name")) for c in self.categories() if c.get("name"))
            return QUESTIONS_AR[name].format(categories=names or "مش متاحين دلوقتي")
        return QUESTIONS_AR[name]

    def step(self, user_id: str, text: str | None = None,
             images: Sequence[tuple[str, bytes]] = (), videos: Sequence[tuple[str, bytes]] = ()) -> dict[str, Any]:
        """One seller message in, one bot answer out. Never publishes without a confirm call."""
        intake = self.intake(user_id)
        if intake.published:
            return {"reply_ar": publish_mod.CREATED_AR, "buttons": [], "done": True}

        intake.images.extend(images)
        intake.videos.extend(videos)
        self._fill_asked(intake, text or "")
        # A field we already know is not overwritten by a later sentence, so a description that
        # happens to mention "متر" cannot rewrite the unit. A sentence that starts with a
        # correction word ("لأ", "غلط", "تصحيح") is the seller fixing a value, and does overwrite.
        correction = bool(re.match(r"^\s*(لأ|لا|غلط|تصحيح)", text or ""))
        for key, value in extract_fields(text or "", self.categories()).items():
            if correction or not str(intake.fields.get(key) or "").strip():
                intake.fields[key] = value

        counts = (len(intake.images), len(intake.videos))
        if counts != (0, 0) and counts != intake.checked_counts:
            intake.checks = checks_mod.check_media(
                [checks_mod.MediaItem(name, content) for name, content in intake.images],
                [checks_mod.MediaItem(name, content) for name, content in intake.videos],
                str(intake.fields.get("title") or intake.fields.get("description") or text or ""),
                self.verdict_client, sampler=self.sampler, frame_count=self.frame_count)
            intake.checked_counts = counts
            if intake.checks["blocked"]:
                return {"reply_ar": BLOCKED_AR + "\n" + "\n".join(intake.checks["reasons_ar"]),
                        "buttons": [], "blocked": True, "checks": intake.checks}

        missing = self._next_field(intake.fields)
        media_problems = contract.validate_media(
            [(name, len(content)) for name, content in intake.images],
            [(name, len(content)) for name, content in intake.videos])

        if not intake.images and not intake.videos:
            # Say the media rule once, then keep asking one question per turn.
            extra = "" if intake.media_asked else MEDIA_FIRST_AR
            intake.media_asked = True
            answer = self._ask(intake, missing, extra)
            answer["needs_media"] = True
            return answer

        if missing:
            return self._ask(intake, missing)

        if media_problems:
            return {"reply_ar": "\n".join(media_problems), "buttons": [],
                    "media_problems": media_problems}

        problems = contract.validate(intake.fields)
        if problems:
            return {"reply_ar": "\n".join(problems), "buttons": [], "problems": problems}

        draft = self.store.put(
            user_id=user_id,
            fields=dict(intake.fields),
            images=list(intake.images),
            videos=list(intake.videos),
            checks=dict(intake.checks or {}),
        )
        return {
            "reply_ar": DONE_AR + "\n\n" + render_listing(
                intake.fields, intake.checks, intake.fields.get("category_name")) + "\n\n" + PRESS_AR,
            "buttons": [{"label": "نشر الإعلان", "action": "publish_listing",
                         "draft_id": draft.draft_id, "token": draft.token}],
            "draft_id": draft.draft_id,
            "done": False,
        }

    def confirm(self, user_id: str, draft_id: str, token: str) -> dict[str, Any]:
        """The publish button. Publishes once, for this account, and only what was shown."""
        draft, reason = self.store.confirm(draft_id, user_id, token)
        if draft is None:
            return {"ok": False, "reply_ar": reason, "published": None}
        token = self.token_for(user_id)
        # The token must be the draft owner's own: their route publishes as payload.userId, so a
        # token for someone else would create the listing under the wrong account.
        if not token or identity.token_user_id(token) != user_id:
            return {"ok": False, "reply_ar": OTHER_ACCOUNT_TOKEN_AR, "published": None}
        result = self.publish_client.publish(
            contract.to_form_fields(draft.fields),
            draft.images,
            draft.videos,
            access_token=token,
        )
        if not result.get("ok"):
            return {"ok": False, "reply_ar": PUBLISH_FAILED_AR.format(message=result.get("message_ar")),
                    "published": None}
        self.store.mark_published(draft, result)
        self.intake(user_id).published = result
        return {"ok": True, "reply_ar": result.get("message_ar") or publish_mod.CREATED_AR,
                "published": result}
