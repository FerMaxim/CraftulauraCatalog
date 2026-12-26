from django.urls import path, re_path

from backend.catalog import views

urlpatterns = [
    path("", views.gallery),
    path("api/view", views.record_view),
    path("admin/traffic", views.traffic),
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
