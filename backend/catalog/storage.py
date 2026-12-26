"""Store metadata transactionally and serve only currently referenced JPEGs."""

import base64
import hashlib
import io
import os
import tempfile
from pathlib import Path

from django.conf import settings
from django.db import transaction
from PIL import Image, UnidentifiedImageError

from .models import Catalog, Photo, Work
from .validation import BANNER_KEYS, clean, verify

JPEG = "data:image/jpeg;base64,"
FIELDS = ("id", "title", "category", "description", "note", "post", "format", "tags")


class Conflict(Exception):
    """The editor opened an earlier version of this catalog."""


def url(digest):
    return f"{settings.MEDIA_URL}{digest}.jpg"


def image_path(digest):
    return settings.MEDIA_ROOT / f"{digest}.jpg"


def prepare_image(source):
    verify(source.startswith(JPEG))
    raw = base64.b64decode(source[len(JPEG) :], validate=True)
    # Backups made by this installation can reuse already sanitized JPEGs.
    digest = hashlib.sha256(raw).hexdigest()
    if image_path(digest).is_file():
        return digest, len(raw)
    try:
        with Image.open(io.BytesIO(raw), formats=["JPEG"]) as image:
            verify(max(image.size) <= 4096 and image.width * image.height <= 12_000_000)
            image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            buffer = io.BytesIO()
            image.convert("RGB").save(buffer, "JPEG", quality=92, optimize=True)
            data = buffer.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError("Invalid photo") from error
    verify(len(data) <= 5_900_000)
    return hashlib.sha256(data).hexdigest(), data


def write_once(digest, data):
    destination = image_path(digest)
    if destination.exists():
        return
    with tempfile.NamedTemporaryFile(dir=settings.MEDIA_ROOT, delete=False) as handle:
        temp = Path(handle.name)
        try:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        except OSError:
            handle.close()
            temp.unlink(missing_ok=True)
            raise
    try:
        os.replace(temp, destination)
    finally:
        temp.unlink(missing_ok=True)


def snapshot(backup=False):
    # Retry a read if another request committed between our queries.
    for _ in range(3):
        catalog = Catalog.objects.get(pk=1)
        works = []
        photos = {
            photo.id: url(photo.digest)
            for photo in Photo.objects.filter(work__isnull=True)
        }
        for work in Work.objects.prefetch_related("photos"):
            entry = {key: getattr(work, key) for key in FIELDS}
            entry["images"] = []
            for photo in work.photos.all():
                entry["images"].append(photo.id)
                photos[photo.id] = url(photo.digest)
            works.append(entry)
        if Catalog.objects.filter(pk=1, revision=catalog.revision).exists():
            break
    else:
        raise Conflict()
    if backup:
        for key, path in photos.items():
            raw = (settings.MEDIA_ROOT / Path(path).name).read_bytes()
            photos[key] = JPEG + base64.b64encode(raw).decode("ascii")
    return {
        "works": works,
        "photos": photos,
        "telegram": catalog.telegram,
        "socials": catalog.socials,
        "formats": catalog.formats,
        "categories": catalog.categories,
        "revision": str(catalog.revision),
    }


def save_catalog(payload, expected):
    data = clean(payload)
    before = Catalog.objects.filter(pk=1).first()
    if (str(before.revision) if before else None) != expected:
        raise Conflict()
    existing = Photo.objects.in_bulk()
    pictures, pending = {}, {}
    total = 0
    for key, source in data["photos"].items():
        old = existing.get(key)
        if old and source == url(old.digest):
            digest, size = old.digest, old.size
        else:
            digest, content = prepare_image(source)
            if isinstance(content, bytes):
                pending[digest] = content
                size = len(content)
            else:
                size = content
        total += size
        pictures[key] = digest, size
    # Ensure an exported copy fits the restore endpoint.
    verify(
        total * 4 // 3 + len(str(data["works"]).encode()) + len(pictures) * 80
        < settings.DATA_UPLOAD_MAX_MEMORY_SIZE - 1024 * 1024
    )
    settings.MEDIA_ROOT.mkdir(exist_ok=True, parents=True)
    with transaction.atomic():
        current = Catalog.objects.filter(pk=1).first()
        if (str(current.revision) if current else None) != expected:
            raise Conflict()
        for digest, content in pending.items():
            write_once(digest, content)
        previous = Work.objects.in_bulk()
        removed = set(previous) - {work["id"] for work in data["works"]}
        if removed:
            Work.objects.filter(pk__in=removed).delete()
        for position, work in enumerate(data["works"]):
            fields = {key: work[key] for key in FIELDS}
            fields["position"] = position
            old = previous.get(work["id"])
            if not old or any(getattr(old, k) != v for k, v in fields.items()):
                Work(**fields).save()
        removed = set(existing) - pictures.keys()
        if removed:
            Photo.objects.filter(pk__in=removed).delete()
        for work in data["works"]:
            for index, key in enumerate(work["images"]):
                digest, size = pictures[key]
                old = existing.get(key)
                if old and (old.work_id, old.position, old.digest) == (
                    work["id"],
                    index,
                    digest,
                ):
                    continue
                Photo(
                    id=key, digest=digest, position=index, work_id=work["id"], size=size
                ).save()
        for position, key in enumerate(BANNER_KEYS):
            if key in pictures:
                digest, size = pictures[key]
                if key not in existing or existing[key].digest != digest:
                    Photo(id=key, position=position, digest=digest, size=size).save()
        if not current:
            current = Catalog(id=1)
        else:
            current.revision += 1
        current.socials = data["socials"]
        current.telegram = data["telegram"]
        current.formats = data["formats"]
        current.categories = data["categories"]
        current.save()
        return {
            "revision": str(current.revision),
            "formats": current.formats,
            "categories": current.categories,
            "photos": {k: url(v[0]) for k, v in pictures.items()},
        }
