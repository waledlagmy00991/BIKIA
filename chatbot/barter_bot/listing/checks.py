"""The material check over a seller's whole media set: every photo, and every video by frames.

One rule for both: a clear contradiction with what the seller stated stops the listing, an
abstention or frames that disagree with each other does not. What comes out of here is what the
chat flow shows the seller before the publish button.
"""
from __future__ import annotations

import os
import tempfile
from dataclasses import dataclass
from typing import Any, Callable, Iterable, Sequence

from . import media

VIDEO_EXTENSIONS = (".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv", ".3gp")


@dataclass
class MediaItem:
    filename: str
    content: bytes | None = None
    path: str | None = None

    @property
    def size(self) -> int:
        if self.content is not None:
            return len(self.content)
        if self.path and os.path.exists(self.path):
            return os.path.getsize(self.path)
        return 0

    @property
    def data(self) -> bytes:
        """The bytes, whether they came in memory or as a file on this machine."""
        if self.content is not None:
            return self.content
        if self.path and os.path.exists(self.path):
            with open(self.path, "rb") as handle:
                return handle.read()
        return b""

    @property
    def is_video(self) -> bool:
        return self.filename.lower().endswith(VIDEO_EXTENSIONS)


def _materialize(item: MediaItem) -> tuple[str, Callable[[], None]]:
    """A path for ffmpeg, plus the cleanup for it when we had to write one."""
    if item.path and os.path.exists(item.path):
        return item.path, (lambda: None)
    suffix = os.path.splitext(item.filename)[1] or ".mp4"
    handle = tempfile.NamedTemporaryFile(prefix="barter-video-", suffix=suffix, delete=False)
    try:
        handle.write(item.content or b"")
    finally:
        handle.close()
    return handle.name, (lambda: os.path.exists(handle.name) and os.unlink(handle.name))


def check_media(images: Sequence[MediaItem], videos: Sequence[MediaItem],
                stated_material: str | None, verdict_client: Any,
                sampler: Callable[..., list[bytes]] = media.sample_frames,
                frame_count: int = media.FRAME_COUNT) -> dict[str, Any]:
    """Photo and video verdicts for one listing, plus the reason to stop when there is one."""
    expected = media.family_for_material(stated_material)
    photos: list[dict[str, Any]] = []
    for item in images:
        verdict = verdict_client.verdict(item.data, item.filename)
        judged = media.judge_photo(verdict, expected)
        judged["filename"] = item.filename
        photos.append(judged)

    checked_videos: list[dict[str, Any]] = []
    for item in videos:
        path, cleanup = _materialize(item)
        try:
            frames = sampler(path, count=frame_count)
        finally:
            cleanup()
        frame_verdicts = [verdict_client.verdict(frame, f"{os.path.splitext(item.filename)[0]}-f{i}.jpg")
                          for i, frame in enumerate(frames)]
        judged = media.judge_video(frame_verdicts, expected)
        judged["filename"] = item.filename
        judged["frames_sampled"] = len(frames)
        checked_videos.append(judged)

    rejected = [row["filename"] for row in photos + checked_videos if row["verdict"] == media.REJECTED]
    unverified = [row["filename"] for row in photos + checked_videos if row["verdict"] == media.UNVERIFIED]
    reasons = [row["reason_ar"] for row in photos + checked_videos
               if row["verdict"] == media.REJECTED and row.get("reason_ar")]
    return {
        "expected_family": expected,
        "photos": photos,
        "videos": checked_videos,
        "rejected": rejected,
        "unverified": unverified,
        "blocked": bool(rejected),
        "reasons_ar": reasons,
        "frames_per_video": frame_count,
    }
