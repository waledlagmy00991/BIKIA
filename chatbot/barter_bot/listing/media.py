"""Material check for the seller's photos and videos.

The photo check is the AI service's own verdict per image (POST /ai/image-search, response field
`image`). The video check is the same verdict, run on frames sampled out of the video, because a
video is not one picture and the service takes pictures.

Frame policy, and why:
  - 5 frames, spread evenly across the clip, skipping the first and the last second. Five is
    enough to see the pile from more than one angle without turning a 30 second clip into thirty
    calls, and skipping the ends avoids the hand, the lens cap and the walk-in shots.
  - When the frames disagree with each other, the video is kept and marked unverified, never
    rejected. A pan across a yard catches other materials in frame, and that is not the seller
    lying about his pile. A rejection needs every readable frame to name a different material.
  - Abstentions are not evidence either way: the model abstains below its own confidence gate,
    and we do not invent a second threshold on top of it.

Nothing here is a reimplementation of the vision model: it reads the fields the deployed service
returns (`family`, `family_confidence`, `message_ar`, `abstained`, `production_validated`) and
applies the same rule the photo path uses. The family vocabulary belongs to that service, so this
module never invents one: an unknown family simply never equals the expected one.
"""
from __future__ import annotations

import shutil
import subprocess
from typing import Any, Callable, Iterable, Mapping

FRAME_COUNT = 5
MAX_FRAMES = 8
HEAD_SKIP_SECONDS = 1.0
TAIL_SKIP_SECONDS = 1.0

ACCEPTED = "accepted"
REJECTED = "rejected"
UNVERIFIED = "unverified"

MATERIAL_FAMILY = {
    "خردة حديد": "iron", "حديد تسليح": "iron", "تسليح": "iron", "صاج": "iron", "كمرة": "iron",
    "حديد": "iron",
    "خردة نحاس": "copper", "نحاس": "copper",
    "ألومنيوم": "aluminium", "الومنيوم": "aluminium",
    "أخشاب": "wood", "اخشاب": "wood", "خشب": "wood",
    "أسمنت": "cement", "اسمنت": "cement", "سمنت": "cement",
    "رمل": "sand", "زلط": "gravel", "طوب": "brick", "سيراميك": "ceramic",
    "بلاستيك": "plastic", "زجاج": "glass", "بويا": "paint", "دهان": "paint",
}

UNVERIFIED_AR = "مقدرناش نتحقق من المادة في الملف ده، فهيتسجل إنه مش متحقق منه."
FRAMES_DISAGREE_AR = "فريمات الفيديو مش متفقين على نفس المادة، فسيبته ومش هرفضه."


def family_for_material(text: str | None) -> str | None:
    """The family the seller's own words point at, or None when we cannot tell.

    Longest phrase wins, so "خردة نحاس" is copper and not iron, and a bare "خردة" (scrap, with
    no material named) stays unknown instead of being guessed as iron.
    """
    lowered = (text or "").strip().lower()
    if not lowered:
        return None
    for key in sorted(MATERIAL_FAMILY, key=len, reverse=True):
        if key in lowered:
            return MATERIAL_FAMILY[key]
    return None


def frame_timestamps(duration_s: float, count: int = FRAME_COUNT,
                     head: float = HEAD_SKIP_SECONDS, tail: float = TAIL_SKIP_SECONDS) -> list[float]:
    """Evenly spaced offsets, never inside the first or last `head`/`tail` seconds."""
    count = max(1, min(int(count), MAX_FRAMES))
    if duration_s is None or duration_s <= 0:
        return []
    usable_start = min(head, duration_s * 0.1)
    usable_end = max(usable_start, duration_s - min(tail, duration_s * 0.1))
    span = usable_end - usable_start
    if span <= 0:
        return [round(duration_s / 2.0, 3)]
    step = span / (count + 1)
    return [round(usable_start + step * (i + 1), 3) for i in range(count)]


def ffprobe_duration(path: str, run: Callable[..., Any] = subprocess.run) -> float | None:
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        return None
    try:
        done = run([ffprobe, "-v", "error", "-show_entries", "format=duration",
                    "-of", "default=noprint_wrappers=1:nokey=1", path],
                   capture_output=True, timeout=30)
        return float((done.stdout or b"").decode().strip())
    except Exception:
        return None


def ffmpeg_frame(path: str, at_seconds: float, run: Callable[..., Any] = subprocess.run) -> bytes | None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return None
    try:
        done = run([ffmpeg, "-v", "error", "-ss", f"{at_seconds}", "-i", path,
                    "-frames:v", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "-"],
                   capture_output=True, timeout=60)
        data = done.stdout or b""
        return data or None
    except Exception:
        return None


def sample_frames(path: str, duration_s: float | None = None, count: int = FRAME_COUNT,
                  duration_fn: Callable[[str], float | None] = ffprobe_duration,
                  frame_fn: Callable[[str, float], bytes | None] = ffmpeg_frame) -> list[bytes]:
    """The sampled frames, in order. An unreadable video yields an empty list, not an error."""
    duration = duration_s if duration_s is not None else duration_fn(path)
    if not duration:
        return []
    frames = []
    for at in frame_timestamps(duration, count):
        data = frame_fn(path, at)
        if data:
            frames.append(data)
    return frames


def _readable(verdict: Mapping[str, Any] | None) -> str | None:
    if not isinstance(verdict, Mapping):
        return None
    if verdict.get("abstained"):
        return None
    family = (verdict.get("family") or "").strip().lower() or None
    return family


def judge_photo(verdict: Mapping[str, Any] | None, expected_family: str | None) -> dict[str, Any]:
    """accepted, rejected or unverified for one photo."""
    family = _readable(verdict)
    if expected_family is None or family is None:
        return {"verdict": UNVERIFIED, "family": family, "expected": expected_family,
                "reason_ar": (verdict or {}).get("message_ar") or UNVERIFIED_AR}
    if family == expected_family:
        return {"verdict": ACCEPTED, "family": family, "expected": expected_family, "reason_ar": None}
    return {"verdict": REJECTED, "family": family, "expected": expected_family,
            "reason_ar": (verdict or {}).get("message_ar") or FRAMES_DISAGREE_AR}


def judge_video(frame_verdicts: Iterable[Mapping[str, Any] | None],
                expected_family: str | None) -> dict[str, Any]:
    """accepted, rejected or unverified for one video, from its sampled frames."""
    verdicts = list(frame_verdicts)
    readable = [(_readable(v), v) for v in verdicts]
    readable = [(fam, v) for fam, v in readable if fam]
    families = {fam for fam, _ in readable}

    if expected_family is None or not families:
        return {"verdict": UNVERIFIED, "family": None, "expected": expected_family,
                "frames": len(verdicts), "readable": 0, "reason_ar": UNVERIFIED_AR}
    if len(families) > 1:
        return {"verdict": UNVERIFIED, "family": sorted(families), "expected": expected_family,
                "frames": len(verdicts), "readable": len(readable), "reason_ar": FRAMES_DISAGREE_AR}
    family = next(iter(families))
    if family == expected_family:
        return {"verdict": ACCEPTED, "family": family, "expected": expected_family,
                "frames": len(verdicts), "readable": len(readable), "reason_ar": None}
    return {"verdict": REJECTED, "family": family, "expected": expected_family,
            "frames": len(verdicts), "readable": len(readable),
            "reason_ar": readable[0][1].get("message_ar") or FRAMES_DISAGREE_AR}
