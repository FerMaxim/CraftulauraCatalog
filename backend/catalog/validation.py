import re
import unicodedata

CATEGORIES = ("Крылья", "Обувь", "Одежда", "Аксессуары", "Миниатюры", "Кастом")
DEFAULT_FORMATS = (
    "По меркам",
    "Любой формат",
    "Monster High",
    "Monster High G1",
    "Monster High G3",
    "Ever After High",
    "Barbie",
    "Ken",
    "Bratz",
    "Blythe",
    "BJD",
    "Integrity Toys",
)
SPECIAL_FORMATS = DEFAULT_FORMATS[:2]
ITEM = re.compile(r"(?:[0-9]{1,14}-[0-9]|new-[a-f0-9-]{36})")
USER = re.compile(r"[a-zA-Z][a-zA-Z0-9_]{3,30}[a-zA-Z0-9]")
POST = re.compile(r"(?:[a-zA-Z][a-zA-Z0-9_]{3,30}[a-zA-Z0-9]/)?[1-9][0-9]{0,13}")
DENY = set(
    [
        "share",
        "login",
        "proxy",
        "joinchat",
        "addstickers",
        "socks",
        "invoice",
        "contact",
        "resolve",
        "addlist",
        "boost",
        "giftcode",
        "settings",
        "mx_doll",
    ]
)


def verify(ok):
    if not ok:
        raise ValueError("Invalid data")


def clean_names(available, fixed=(), limit=48):
    verify(isinstance(available, list) and len(available) <= 100)
    names = list(fixed)
    keys = {name.casefold() for name in names}
    for raw in available:
        verify(isinstance(raw, str) and len(raw) <= 100)
        name = " ".join(raw.split())
        verify(
            1 <= len(name) <= limit
            and "," not in name
            and all(c.isprintable() for c in name)
        )
        name.encode("utf-8")
        if name.casefold() not in keys:
            names.append(name)
            keys.add(name.casefold())
    return names


def clean(payload):
    name = payload["telegram"]
    verify(USER.fullmatch(name) and name.lower() not in DENY)
    verify(isinstance(payload["works"], list) and 1 <= len(payload["works"]) <= 3000)
    verify(isinstance(payload["photos"], dict))
    formats = clean_names(
        payload.get("formats", list(DEFAULT_FORMATS)), SPECIAL_FORMATS
    )
    categories = clean_names(payload.get("categories", list(CATEGORIES)), limit=32)
    verify(all(category.casefold() != "все работы" for category in categories))
    works, photos, ids = [], {}, set()
    for w in payload["works"]:
        item = {
            key: w[key]
            for key in ("id", "title", "description", "category", "format", "images")
        }
        tags = w.get("tags", [])
        verify(isinstance(tags, list) and len(tags) <= 20)
        item["tags"] = []
        seen = set()
        for value in tags:
            verify(isinstance(value, str) and len(value) <= 100)
            tag = " ".join(
                unicodedata.normalize("NFKC", value).strip().lstrip("#").split()
            )
            verify(
                1 <= len(tag) <= 32
                and tag[0].isalnum()
                and all(c.isalnum() or c in " _+.-" for c in tag)
            )
            key = tag.lower().replace("ё", "е")
            if key not in seen:
                seen.add(key)
                item["tags"].append(tag)
        item["post"], item["note"] = w.get("post", ""), w.get("note", "")
        verify(ITEM.fullmatch(item["id"]) and item["id"] not in ids)
        ids.add(item["id"])
        verify(item["category"] in categories and len(item["format"]) <= 300)
        selected = item["format"].split(", ")
        verify(all(f in formats for f in selected))
        verify(len(selected) == 1 or not set(selected).intersection(SPECIAL_FORMATS))
        verify(item["post"] == "" or POST.fullmatch(item["post"]))
        for key, limit in [("title", 90), ("description", 1200), ("note", 400)]:
            verify(
                isinstance(item[key], str)
                and len(item[key]) <= limit
                and "\x00" not in item[key]
            )
            item[key].encode("utf-8")
            verify(key == "note" or item[key].strip())
        verify(isinstance(item["images"], list) and 1 <= len(item["images"]) <= 8)
        for key in item["images"]:
            verify(ITEM.fullmatch(key) and key not in photos)
            src = payload["photos"][key]
            verify(isinstance(src, str) and len(src) <= 8_000_000)
            photos[key] = src
        works.append(item)
    return {
        "telegram": name,
        "works": works,
        "photos": photos,
        "formats": formats,
        "categories": categories,
    }
