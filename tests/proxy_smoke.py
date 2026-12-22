"""Exercise the production WSGI entry point on loopback with isolated state."""

import http.client
import json
import os
import secrets
import sys
import tempfile
import threading
from http.cookies import SimpleCookie
from unittest.mock import patch

from waitress import create_server


def exercise(app, **options):
    options.update(host="127.0.0.1", port=0)
    service = create_server(app, **options)
    thread = threading.Thread(target=service.run, daemon=True)
    thread.start()
    domain = os.environ["CATALOG_DOMAIN"]
    client = http.client.HTTPConnection("127.0.0.1", service.effective_port, timeout=5)
    headers = {"Host": domain}
    try:
        client.request("GET", "/", headers=headers)
        response = client.getresponse()
        assert response.status == 301
        response.read()
        headers.update({"X-Forwarded-Proto": "https", "X-Forwarded-For": "192.0.2.17"})
        for path, code in [
            ("/healthz", 204),
            ("/", 200),
            ("/static/gallery.js", 200),
            ("/admin", 200),
        ]:
            client.request("GET", path, headers=headers)
            response = client.getresponse()
            assert response.status == code, (path, response.status)
            response.read()
        cookies = SimpleCookie(response.getheader("Set-Cookie"))
        token = cookies["__Host-catalogcsrf"].value
        headers.update(
            {
                "Origin": "https://" + domain,
                "Content-Type": "application/json",
                "Cookie": "__Host-catalogcsrf=" + token,
                "X-CSRFToken": token,
            }
        )
        client.request("POST", "/admin/login", json.dumps({"key": password}), headers)
        response = client.getresponse()
        assert response.status == 204, response.status
        session = SimpleCookie()
        for field in response.headers.get_all("Set-Cookie", []):
            session.load(field)
        cookie = session["__Host-catalog"]
        assert (
            cookie["secure"] and cookie["httponly"] and cookie["samesite"] == "Strict"
        )
        assert response.getheader("Strict-Transport-Security")
        response.read()
        print("WSGI proxy smoke test passed")
    finally:
        client.close()
        service.close()
        thread.join(timeout=2)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        os.environ.update(
            CATALOG_ENV="production",
            CATALOG_DOMAIN="catalog.example.org",
            CATALOG_DATA=folder,
            DJANGO_SETTINGS_MODULE="backend.settings",
        )
        import django

        django.setup()
        from django.contrib.auth import get_user_model
        from django.core.management import call_command
        from django.db import connections

        from backend.serve import main

        try:
            call_command("migrate", interactive=False, verbosity=0)
            call_command("seed")
            password = secrets.token_urlsafe(24)
            get_user_model().objects.create_user("owner", password=password)
            with (
                patch.object(sys, "argv", ["serve", "--production"]),
                patch("backend.serve.serve", exercise),
            ):
                main()
        finally:
            connections.close_all()
