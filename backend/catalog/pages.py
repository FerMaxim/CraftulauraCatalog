import json
from urllib.parse import quote

from django.core.paginator import InvalidPage, Paginator
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404, render
from django.utils.text import Truncator
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe

from .models import Article, Catalog, Work
from .storage import snapshot, url

SIZE = 20


def published():
    return Article.objects.filter(published=True).order_by("-published_at", "-pk")


def cards(query):
    for item in query.select_related("work").prefetch_related("work__photos"):
        if item.work:
            item.cover = url(item.work.photos.all()[0].digest)
        yield item


def page_of(request, items, size):
    try:
        return Paginator(items, size).page(request.GET.get("page", "1"))
    except InvalidPage as exc:
        raise Http404 from exc


def page_path(path, number):
    return path if number == 1 else f"{path}?page={number}"


def public(request, template, title, description, *, image="", schema=None, **context):
    number = getattr(context.get("page"), "number", 1)
    canonical = request.build_absolute_uri(page_path(request.path, number))
    if number > 1:
        title += f" · Страница {number}"
    if "catalog" not in context:
        catalog = Catalog.objects.get(pk=1)
        context["catalog"] = {"telegram": catalog.telegram, "socials": catalog.socials}
    if image:
        image = request.build_absolute_uri(image)
    if schema:
        schema.update({"@context": "https://schema.org", "url": canonical})
        if image:
            schema["image"] = image
        context["schema"] = json.dumps(schema, ensure_ascii=False).replace(
            "<", "\\u003c"
        )
    return render(
        request,
        template,
        dict(
            title=title,
            description=Truncator(" ".join(description.split())).chars(175),
            canonical=canonical,
            image=image,
            **context,
        ),
    )


@require_safe
@never_cache
def gallery(request):
    data = snapshot()
    page = page_of(request, data["works"], SIZE)
    page.object_list = [
        dict(work, cover=data["photos"][work["images"][0]]) for work in page.object_list
    ]
    return public(
        request,
        "index.html",
        "Аксессуары для кукол на заказ — каталог Craftulaura",
        "Крылья, обувь, одежда и миниатюры для Monster High, Ever After High, Barbie и BJD. 3D-печать на заказ по вашим эскизам и фотографиям.",
        image=page[0]["cover"],
        catalog=data,
        page=page,
        home=True,
        schema={"@type": "WebSite", "name": "Craftulaura"}
        if page.number == 1
        else None,
    )


@require_safe
def work_page(request, key):
    work = get_object_or_404(Work, pk=key)
    images = [url(p.digest) for p in work.photos.all()]
    post = work.post if "/" in work.post else "mx_doll/" + work.post
    message = (
        "Здравствуйте! Хочу заказать "
        + work.title
        + " — "
        + request.build_absolute_uri(request.path)
    )
    return public(
        request,
        "work.html",
        work.title + " — " + work.category + " | Craftulaura",
        work.format + ". " + work.description,
        image=images[0],
        work=work,
        images=images,
        message=quote(message),
        post="https://t.me/" + post if work.post else "",
        related=list(cards(published().filter(work=work)[:3])),
    )


@require_safe
def articles(request):
    page = page_of(request, published(), 12)
    return public(
        request,
        "articles.html",
        "Статьи о куклах и аксессуарах — Craftulaura",
        "Публикации мастерской Craftulaura о создании аксессуаров и миниатюр для кукол, 3D-печати и авторских работах.",
        stories=True,
        items=cards(page.object_list),
        page=page,
        empty=not page.paginator.count,
    )


@require_safe
def article(request, pk):
    item = get_object_or_404(published().select_related("work"), pk=pk)
    blocks = []
    lines = []
    for line in item.body.splitlines():
        if line.startswith("## ") or not line.strip():
            if lines:
                blocks.append(("p", "\n".join(lines)))
                lines = []
            if line.startswith("## "):
                blocks.append(("h2", line[3:]))
        else:
            lines.append(line)
    if lines:
        blocks.append(("p", "\n".join(lines)))
    image = url(item.work.photos.first().digest) if item.work else ""
    return public(
        request,
        "article.html",
        item.title + " | Craftulaura",
        item.excerpt,
        stories=True,
        story=item,
        blocks=blocks,
        image=image,
        related=list(cards(published().exclude(pk=pk)[:3])),
        schema={
            "@type": "BlogPosting",
            "headline": item.title,
            "description": item.excerpt,
            "author": {
                "@type": "Organization",
                "name": "Craftulaura",
                "url": request.build_absolute_uri("/"),
            },
            "datePublished": item.published_at.isoformat(),
            "dateModified": item.updated.isoformat(),
        },
    )


@require_safe
def robots(request):
    return HttpResponse(
        "User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /healthz\nSitemap: "
        + request.build_absolute_uri("/sitemap.xml")
        + "\n",
        content_type="text/plain; charset=utf-8",
    )


@require_safe
def sitemap(request):
    paths = []
    for path, query, size in [
        ("/", Work.objects.all(), SIZE),
        ("/articles/", published(), 12),
    ]:
        paths.extend(
            (page_path(path, i), None)
            for i in range(1, (query.count() + size - 1) // size + 1)
        )
    paths.extend(
        (f"/works/{pk}/", None) for pk in Work.objects.values_list("pk", flat=True)
    )
    paths.extend(
        (row.get_absolute_url(), row.updated.isoformat())
        for row in published().only("updated")
    )
    return render(
        request,
        "sitemap.xml",
        {
            "paths": [
                (request.build_absolute_uri(path), modified) for path, modified in paths
            ]
        },
        content_type="application/xml",
    )
