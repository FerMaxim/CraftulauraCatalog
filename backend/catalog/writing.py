from django import forms
from django.db import transaction
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from .auth import is_owner
from .models import Article


class ArticleForm(forms.ModelForm):
    class Meta:
        model = Article
        fields = ("title", "body", "summary", "work")


def serialize(item, full=False):
    row = {
        "id": item.pk,
        "title": item.title,
        "updated": item.updated.isoformat(),
        "published": item.published,
        "url": item.get_absolute_url(),
    }
    if full:
        row.update(body=item.body, summary=item.summary, work=item.work_id)
    return row


@require_http_methods(["GET", "POST"])
def manage_articles(request, pk=None):
    if not is_owner(request):
        return HttpResponse(status=401)
    if request.method == "GET":
        if pk:
            return JsonResponse(serialize(get_object_or_404(Article, pk=pk), True))
        rows = Article.objects.defer("body", "summary").order_by("-updated")
        return JsonResponse({"articles": [serialize(row) for row in rows]})
    action = request.POST.get("action")
    with transaction.atomic():
        item = get_object_or_404(Article, pk=pk) if pk else Article()
        if pk and request.POST.get("updated") != item.updated.isoformat():
            return HttpResponse(status=409)
        if action == "delete" and pk:
            item.delete()
            return HttpResponse(status=204)
        form = ArticleForm(request.POST, instance=item)
        if action not in ("publish", "draft") or not form.is_valid():
            return JsonResponse({"errors": form.errors}, status=400)
        item.published = action == "publish"
        if item.published and not item.published_at:
            item.published_at = timezone.now()
        item.save()
    return JsonResponse(serialize(item, True))
