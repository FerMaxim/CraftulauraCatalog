from django.urls import path, re_path

from backend.catalog import analytics, pages, views, writing

urlpatterns = [
    path("", pages.gallery),
    path("articles/", pages.articles),
    path("articles/<int:pk>/", pages.article),
    path("works/<slug:key>/", pages.work_page),
    path("robots.txt", pages.robots),
    path("sitemap.xml", pages.sitemap),
    path("admin/articles", writing.manage_articles),
    path("admin/articles/<int:pk>", writing.manage_articles),
    path("api/view", analytics.record_view),
    path("admin/traffic", analytics.traffic),
    path("api/catalog", views.public_catalog),
    re_path(r"^media/(?P<digest>[a-f0-9]{64})\.jpg$", views.media),
    path("healthz", views.health),
    path("admin", views.editor),
    path("admin/", views.editor),
    path("admin/login", views.enter),
    path("admin/logout", views.leave),
    path("admin/catalog", views.update),
    path("admin/backup", views.export),
]
