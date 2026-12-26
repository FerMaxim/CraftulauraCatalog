import json
import secrets
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.contrib.auth import logout
from django.db.models import F
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.shortcuts import render
from django.views.decorators.cache import never_cache
from django.views.decorators.http import (
    require_GET,
    require_http_methods,
    require_POST,
    require_safe,
)

from .auth import is_owner, sign_in
from .models import Catalog, DailyTraffic, Photo
from .storage import Conflict, image_path, save_catalog, snapshot


@require_safe
@never_cache
def gallery(request):
    return render(request, "index.html", {"catalog": snapshot()})


@require_GET
@never_cache
def public_catalog(request):
    return JsonResponse(snapshot(), json_dumps_params={"ensure_ascii": False})


@require_safe
def media(request, digest):
    if not Photo.objects.filter(digest=digest).exists():
        raise Http404
    try:
        file = image_path(digest).open("rb")
    except FileNotFoundError as error:
        raise Http404 from error
    response = FileResponse(file, content_type="image/jpeg")
    response["Cache-Control"] = "public, max-age=86400, immutable"
    return response


@require_GET
def editor(request):
    if not is_owner(request):
        return render(request, "login.html")
    return render(request, "editor.html", {"catalog": snapshot()})


@require_POST
def enter(request):
    if (
        request.content_type != "application/json"
        or int(request.META.get("CONTENT_LENGTH") or 0) > 4096
    ):
        return HttpResponse(status=400)
    try:
        key = json.loads(request.body)["key"]
        if not isinstance(key, str) or not 1 <= len(key) <= 256:
            raise ValueError
        key.encode("utf-8")
        status = sign_in(request, key)
    except ValueError, KeyError, TypeError, RecursionError:
        return HttpResponse(status=400)
    response = HttpResponse(status=status)
    if status == 429:
        response["Retry-After"] = "300"
    return response


@require_POST
def leave(request):
    logout(request)
    return HttpResponse(status=204)


@require_http_methods(["PUT"])
def update(request):
    if not is_owner(request):
        return HttpResponse(status=401)
    if request.content_type != "application/json":
        return HttpResponse(status=415)
    expected = request.headers.get("If-Match")
    if not expected:
        return HttpResponse(status=428)
    try:
        result = save_catalog(json.loads(request.body), expected.strip('"'))
    except Conflict:
        return HttpResponse(status=409)
    except (
        ValueError,
        TypeError,
        AttributeError,
        KeyError,
        RecursionError,
        OverflowError,
    ):
        return HttpResponse(status=400)
    return JsonResponse(result)


@require_GET
def export(request):
    if not is_owner(request):
        return HttpResponse(status=401)
    response = JsonResponse(
        snapshot(backup=True), json_dumps_params={"ensure_ascii": False}
    )
    response["Content-Disposition"] = (
        'attachment; filename="Craftulaura-portfolio.json"'
    )
    return response


@require_GET
def health(request):
    return HttpResponse(
        status=204 if Catalog.objects.filter(pk=1).exists() else 503,
        headers={"X-Catalog": "Craftulaura"},
    )


MOSCOW = ZoneInfo("Europe/Moscow")


@require_POST
def record_view(request):
    now = datetime.now(MOSCOW)
    day = now.date()
    prefix = day.isoformat() + "."
    marker = request.get_signed_cookie("catalog_day", default="")
    first = not marker.startswith(prefix)
    _, created = DailyTraffic.objects.get_or_create(
        day=day, defaults={"views": 1, "visitors": 1}
    )
    if not created:
        DailyTraffic.objects.filter(day=day).update(
            views=F("views") + 1, visitors=F("visitors") + int(first)
        )
    response = HttpResponse(status=204)
    if first:
        tomorrow = datetime.combine(
            day + timedelta(days=1), datetime.min.time(), MOSCOW
        )
        response.set_signed_cookie(
            "catalog_day",
            prefix + secrets.token_urlsafe(12),
            max_age=max(1, int((tomorrow - now).total_seconds())),
            path="/api/view",
            secure=request.is_secure(),
            httponly=True,
            samesite="Strict",
        )
    return response


@require_GET
@never_cache
def traffic(request):
    if not is_owner(request):
        return HttpResponse(status=401)
    today = datetime.now(MOSCOW).date()
    days = [today - timedelta(days=i) for i in range(30)]
    rows = DailyTraffic.objects.in_bulk(days)
    return JsonResponse(
        {
            "days": [
                {
                    "day": day,
                    "views": rows[day].views if day in rows else 0,
                    "visitors": rows[day].visitors if day in rows else 0,
                }
                for day in days
            ]
        }
    )
