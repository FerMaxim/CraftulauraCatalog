import io
import json
import re
import secrets
import tempfile
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from backend.catalog.models import Catalog, Photo, Work
from backend.catalog.storage import snapshot


class CatalogTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.key = secrets.token_urlsafe(24)
        get_user_model().objects.create_user("owner", password=cls.key)
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        media = override_settings(MEDIA_ROOT=Path(folder.name))
        media.enable()
        cls.addClassCleanup(media.disable)
        call_command("seed", stdout=io.StringIO())

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.client.get("/admin")

    def headers(self):
        return {"X-CSRFToken": self.client.cookies["catalogcsrf_local"].value}

    def authenticate(self, key=None):
        return self.client.post(
            "/admin/login",
            {"key": key or self.key},
            content_type="application/json",
            headers=self.headers(),
        )

    def save(self, data):
        return self.client.put(
            "/admin/catalog",
            data,
            content_type="application/json",
            headers={**self.headers(), "If-Match": f'"{data["revision"]}"'},
        )

    def test_seed_and_public_contract(self):
        page = self.client.get("/")
        self.assertNotContains(page, "/admin")
        self.assertNotContains(page, "data:image/jpeg")
        self.assertContains(self.client.get("/admin"), 'type="password"')
        public = self.client.get("/api/catalog").json()
        self.assertEqual(len(public["works"]), 24)
        self.assertEqual(len(public["photos"]), 51)
        self.assertEqual(len({t for work in public["works"] for t in work["tags"]}), 42)
        image = self.client.get(next(iter(public["photos"].values())))
        self.assertEqual(image["Content-Type"], "image/jpeg")
        image.close()
        for path in [
            "/var/secret.key",
            "/var/catalog.sqlite3",
            "/.env",
            "/admin/editor.html",
            "/media/../var/secret.key",
            "/seed/catalog.json",
            "/backend/settings.py",
        ]:
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_session_csrf_and_logout(self):
        self.assertEqual(self.save(snapshot()).status_code, 401)
        self.assertEqual(self.client.get("/admin/backup").status_code, 401)
        self.assertEqual(self.client.post("/admin/login", {}).status_code, 403)
        self.assertEqual(self.authenticate().status_code, 204)
        self.assertContains(self.client.get("/admin"), "Редактор каталога")
        self.assertEqual(self.client.put("/admin/catalog", {}).status_code, 403)
        self.assertEqual(
            self.client.post(
                "/admin/logout",
                headers=self.headers(),
                HTTP_ORIGIN="https://other.invalid",
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post("/admin/logout", headers=self.headers()).status_code, 204
        )
        self.assertEqual(self.save(snapshot()).status_code, 401)

    def test_absolute_session_expiry(self):
        self.authenticate()
        session = self.client.session
        session["limit"] = timezone.now().timestamp() - 1
        session.save()
        self.assertEqual(self.client.get("/admin/backup").status_code, 401)

    def test_limit(self):
        for _ in range(5):
            self.assertEqual(self.authenticate("wrong").status_code, 401)
        self.assertEqual(self.authenticate().status_code, 429)

    def test_persistence_revision_and_tags(self):
        self.authenticate()
        original = snapshot()
        first = original["works"][0]
        first["tags"] = [" #Чёрный ", "черный", "На заказ"]
        first["title"] = "Изменение </script>"
        original["telegram"] = "example_shop"
        self.assertEqual(self.save(original).status_code, 200)
        self.assertEqual(self.save(original).status_code, 409)
        call_command("seed", stdout=io.StringIO())
        self.assertEqual(snapshot()["telegram"], "example_shop")
        self.assertEqual(snapshot()["works"][0]["tags"], ["Чёрный", "На заказ"])
        self.assertNotContains(self.client.get("/"), "Изменение </script>")

    def test_banner_and_socials(self):
        self.authenticate()
        original = snapshot()
        data = snapshot()
        data["socials"] = {"vk": "https://vk.com/example"}
        source = data["works"].pop()["images"][0]
        data["photos"]["banner-1"] = snapshot(backup=True)["photos"][source]
        self.assertEqual(self.save(data).status_code, 200)
        saved = snapshot()
        self.assertEqual(saved["socials"], data["socials"])
        self.assertEqual(saved["photos"]["banner-1"], original["photos"][source])
        image = self.client.get(saved["photos"]["banner-1"])
        self.assertEqual(image.status_code, 200)
        image.close()
        backup = snapshot(backup=True)
        self.assertTrue(backup["photos"]["banner-1"].startswith("data:image/jpeg"))
        self.assertEqual(self.save(backup).status_code, 200)
        original.pop("socials")
        original["revision"] = snapshot()["revision"]
        original["works"].pop()
        self.assertEqual(self.save(original).status_code, 200)
        self.assertNotIn("banner-1", snapshot()["photos"])
        self.assertEqual(snapshot()["socials"], {})

    def test_youtube_channel(self):
        self.authenticate()
        data = snapshot()
        data["socials"] = {"youtube": "https://www.youtube.com/@example"}
        self.assertEqual(self.save(data).status_code, 200)
        self.assertEqual(snapshot()["socials"], data["socials"])

    def test_traffic(self):
        self.assertEqual(self.client.get("/admin/traffic").status_code, 401)
        self.assertEqual(self.client.post("/api/view").status_code, 403)
        for _ in range(2):
            self.assertEqual(
                self.client.post("/api/view", headers=self.headers()).status_code, 204
            )
        Client().post("/api/view")
        self.authenticate()
        days = self.client.get("/admin/traffic").json()["days"]
        self.assertEqual(len(days), 30)
        self.assertEqual(days[0]["views"], 3)
        self.assertEqual(days[0]["visitors"], 2)
        self.assertEqual(days[1]["views"], 0)
        self.assertNotIn("traffic", snapshot())

    def test_articles_lifecycle(self):
        admin = "/admin/articles"
        self.assertEqual(self.client.get(admin).status_code, 401)
        self.assertEqual(
            self.client.post(admin, headers=self.headers()).status_code, 401
        )
        self.authenticate()
        self.assertEqual(self.client.post(admin).status_code, 403)
        work = Work.objects.first()
        payload = {
            "action": "draft",
            "title": "Пара крыльев </script>",
            "summary": "История проекта",
            "work": work.pk,
            "body": "Вступление\n\n## Подготовка\nАккуратно <script>abc</script>",
        }
        item = self.client.post(admin, payload, headers=self.headers()).json()
        url = item["url"]
        endpoint = admin + "/" + str(item["id"])
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertNotContains(self.client.get("/articles/"), payload["summary"])
        self.assertNotContains(self.client.get("/sitemap.xml"), url)
        self.assertEqual(self.client.get(endpoint).json()["body"], payload["body"])
        payload.update(action="publish", updated=item["updated"])
        published = self.client.post(endpoint, payload, headers=self.headers()).json()
        self.assertEqual(
            self.client.post(endpoint, payload, headers=self.headers()).status_code, 409
        )
        self.assertEqual(self.client.post(url, headers=self.headers()).status_code, 405)
        page = self.client.get(url)
        self.assertContains(page, "<h2>Подготовка</h2>")
        self.assertNotContains(page, "<script>abc")
        self.assertContains(page, f"/works/{work.pk}/")
        self.assertNotContains(page, "Другие статьи")
        markup = re.search(
            r'application/ld\+json">(.+?)</script>', page.content.decode()
        )
        self.assertEqual(json.loads(markup[1])["headline"], payload["title"])
        self.assertContains(self.client.get("/sitemap.xml"), url)
        self.assertContains(self.client.get("/articles/"), url)
        other = self.client.post(
            admin, {**payload, "title": "Ещё статья"}, headers=self.headers()
        ).json()
        self.assertContains(self.client.get(url), other["url"])
        payload.update(action="draft", updated=published["updated"])
        draft = self.client.post(endpoint, payload, headers=self.headers()).json()
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(
            self.client.post(
                endpoint,
                {"action": "delete", "updated": draft["updated"]},
                headers=self.headers(),
            ).status_code,
            204,
        )
        self.assertEqual(self.client.get(endpoint).status_code, 404)

    def test_indexable_pages(self):
        work = Work.objects.first()
        url = f"/works/{work.pk}/"
        self.assertContains(self.client.get("/"), f'href="{url}"')
        self.assertContains(
            self.client.get(url), f'rel="canonical" href="http://testserver{url}"'
        )
        self.assertContains(
            self.client.get("/?page=2"),
            'rel="canonical" href="http://testserver/?page=2"',
        )
        self.assertEqual(self.client.get("/?page=7").status_code, 404)
        self.assertContains(
            self.client.get("/robots.txt"), "http://testserver/sitemap.xml"
        )
        sitemap = self.client.get("/sitemap.xml")
        ElementTree.fromstring(sitemap.content)
        self.assertContains(sitemap, url)
        self.assertNotContains(sitemap, "/admin")
        self.assertEqual(self.client.get("/admin")["X-Robots-Tag"], "noindex, nofollow")

    def test_analytics_events(self):
        client = Client()
        work = Work.objects.first()
        client.post("/api/view", {"screen": "small", "source": "search"})
        for event in ("open", "order", "work"):
            self.assertEqual(
                client.post("/api/view", {"event": event, "key": work.pk}).status_code,
                204,
            )
        self.assertEqual(
            client.post("/api/view", {"event": "article", "key": "123"}).status_code,
            400,
        )
        self.authenticate()
        result = self.client.get("/admin/traffic?days=7").json()
        self.assertEqual(len(result["previous"]), 7)
        today = result["days"][0]
        self.assertEqual(
            (today["views"], today["visitors"], today["orders"], today["works"]),
            (2, 1, 1, 2),
        )
        self.assertEqual(result["ranking"]["work"][0]["label"], work.title)
        self.assertEqual(result["ranking"]["screen"][0]["label"], "small")
        self.assertEqual(self.client.get("/admin/traffic?days=8").status_code, 400)

    def test_invalid_socials(self):
        self.authenticate()
        data = snapshot()
        for link in (
            "javascript:alert(1)",
            "https://vk.com.example.org/page",
            "https://vk.com@evil.org/test",
        ):
            data["socials"] = {"vk": link}
            self.assertEqual(self.save(data).status_code, 400)

    def test_invalid_images_and_posts(self):
        self.authenticate()
        invalid = snapshot()
        invalid["works"][0]["post"] = "javascript:alert(1)"
        self.assertEqual(self.save(invalid).status_code, 400)
        for value in [
            "data:image/jpeg;base64,/9j/AAAA",
            "/media/../../var/secret.key",
            "https://other.invalid",
        ]:
            data = snapshot()
            data["photos"][next(iter(data["photos"]))] = value
            self.assertEqual(self.save(data).status_code, 400)
        self.assertEqual(Catalog.objects.get().revision, 1)

    def test_backup_delete_and_restore(self):
        self.authenticate()
        backup = self.client.get("/admin/backup").json()
        self.assertTrue(
            all(
                x.startswith("data:image/jpeg;base64,")
                for x in backup["photos"].values()
            )
        )
        data = snapshot()
        key = data["works"].pop()["images"][0]
        self.assertEqual(self.save(data).status_code, 200)
        self.assertEqual(self.client.get(data["photos"][key]).status_code, 404)
        backup["revision"] = snapshot()["revision"]
        self.assertEqual(self.save(backup).status_code, 200)
        self.assertEqual(Work.objects.count(), 24)
        self.assertEqual(Photo.objects.count(), 51)

    def test_password_change_invalidates_old_sessions(self):
        self.authenticate()
        key = secrets.token_urlsafe(24)
        with patch(
            "backend.catalog.management.commands.setpassword.getpass", return_value=key
        ):
            call_command("setpassword", stdout=io.StringIO())
        self.assertEqual(self.client.get("/admin/backup").status_code, 401)
        self.assertEqual(self.authenticate(key).status_code, 204)

    @override_settings(
        SECURE_SSL_REDIRECT=True, SESSION_COOKIE_SECURE=True, CSRF_COOKIE_SECURE=True
    )
    def test_tls(self):
        self.client = Client(enforce_csrf_checks=True)
        self.assertEqual(self.client.get("/").status_code, 301)
        self.client.get("/admin", secure=True)
        response = self.client.post(
            "/admin/login",
            {"key": self.key},
            secure=True,
            content_type="application/json",
            headers=self.headers(),
            HTTP_ORIGIN="https://testserver",
        )
        self.assertEqual(response.status_code, 204)
        cookie = response.cookies["catalog_local"]
        self.assertTrue(cookie["secure"] and cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Strict")
