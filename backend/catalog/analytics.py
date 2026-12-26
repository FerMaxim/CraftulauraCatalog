import secrets
from collections import Counter
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.db import transaction
from django.db.models import F, Sum
from django.http import HttpResponse, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from .auth import is_owner
from .models import Article, DailyMetric, DailyTraffic, Work

MOSCOW = ZoneInfo("Europe/Moscow")
SOURCES = {"search", "social", "external", "direct", "internal"}
SCREENS = {"small", "medium", "large"}


def increment(day, kind, group):
    rows = DailyMetric.objects.filter(day=day, kind=kind, group=group)
    if not rows.update(count=F("count") + 1):
        DailyMetric.objects.create(day=day, kind=kind, group=group, count=1)


@require_POST
def record_view(request):
    if int(request.META.get("CONTENT_LENGTH") or 0) > 1024:
        return HttpResponse(status=400)
    event = request.POST.get("event", "catalog")
    key = request.POST.get("key", "")
    if event in {"work", "open", "order"}:
        if len(key) > 40 or not Work.objects.filter(pk=key).exists():
            return HttpResponse(status=400)
    elif event == "article":
        if not (
            key.isascii()
            and key.isdecimal()
            and len(key) <= 18
            and Article.objects.filter(pk=key, published=True).exists()
        ):
            return HttpResponse(status=400)
        key = str(int(key))
    elif event not in {"catalog", "articles", "contact"} or key:
        return HttpResponse(status=400)

    now = datetime.now(MOSCOW)
    day = now.date()
    prefix = day.isoformat() + "."
    first = not request.get_signed_cookie("catalog_day", default="").startswith(prefix)
    response = HttpResponse(status=204)
    with transaction.atomic():
        increment(day, "work" if event == "open" else event, key)
        if event in {"open", "order", "contact"}:
            return response
        screen = request.POST.get("screen")
        source = request.POST.get("source")
        if screen in SCREENS:
            increment(day, "screen", screen)
        if source in SOURCES:
            increment(day, "source", source)
        if not DailyTraffic.objects.filter(day=day).update(
            views=F("views") + 1, visitors=F("visitors") + int(first)
        ):
            DailyTraffic.objects.create(day=day, views=1, visitors=1)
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
    period = request.GET.get("days", "30")
    if period not in {"7", "30", "90"}:
        return HttpResponse(status=400)
    size = int(period)
    today = datetime.now(MOSCOW).date()
    dates = [today - timedelta(days=i) for i in range(2 * size)]
    visits = DailyTraffic.objects.in_bulk(dates)
    metrics = DailyMetric.objects.filter(day__range=(dates[-1], today))
    counts = {
        (row["day"], row["kind"]): row["total"]
        for row in metrics.values("day", "kind").annotate(total=Sum("count"))
    }

    def daily(day):
        row = visits.get(day)
        return dict(
            day=day,
            views=row.views if row else 0,
            visitors=row.visitors if row else 0,
            works=counts.get((day, "work"), 0),
            articles=counts.get((day, "article"), 0),
            orders=counts.get((day, "order"), 0),
            contacts=counts.get((day, "contact"), 0),
        )

    groups = {
        name: Counter() for name in ("work", "order", "article", "screen", "source")
    }
    for row in (
        metrics.filter(day__gte=dates[size - 1], kind__in=groups.keys())
        .values("kind", "group")
        .annotate(total=Sum("count"))
    ):
        groups[row["kind"]][row["group"]] = row["total"]
    works = dict(Work.objects.values_list("pk", "title"))
    articles = {
        str(pk): title
        for pk, title in Article.objects.filter(published=True).values_list(
            "pk", "title"
        )
    }
    ranking = {}
    for kind, values in groups.items():
        labels = articles if kind == "article" else works
        ranking[kind] = [
            {
                "label": key
                if kind in ("screen", "source")
                else labels.get(key, "Недоступно"),
                "count": value,
            }
            for key, value in values.most_common(10)
        ]
    return JsonResponse(
        {
            "days": [daily(day) for day in dates[:size]],
            "previous": [daily(day) for day in dates[size:]],
            "ranking": ranking,
        }
    )
