"""Start the loopback preview or the private Compose service."""

import argparse
import os
import threading
import webbrowser
from urllib.request import ProxyHandler, build_opener

from django.core.wsgi import get_wsgi_application
from waitress import serve


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--production", action="store_true")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "backend.settings")
    application = get_wsgi_application()
    from django.conf import settings
    from django.contrib.auth import get_user_model

    if args.production != settings.PRODUCTION:
        parser.error("Check CATALOG_ENV before starting")
    options = {
        "threads": 6,
        "max_request_body_size": settings.DATA_UPLOAD_MAX_MEMORY_SIZE,
    }
    if settings.PRODUCTION:
        if (
            not get_user_model()
            .objects.filter(username="owner", is_active=True)
            .exists()
        ):
            parser.error("Set the password using manage.py setpassword before starting")
        # Only Caddy reaches this process over the internal Compose network.
        serve(
            application,
            host="0.0.0.0",
            port=8000,
            trusted_proxy="*",
            trusted_proxy_count=1,
            trusted_proxy_headers={"x-forwarded-proto", "x-forwarded-for"},
            clear_untrusted_proxy_headers=True,
            **options,
        )
        return
    address = f"http://127.0.0.1:{args.port}/"
    print(address, flush=True)
    if args.open:
        local = build_opener(ProxyHandler({}))
        try:
            with local.open(address + "healthz", timeout=1) as status:
                if (
                    status.status == 204
                    and status.headers.get("X-Catalog") == "Craftulaura"
                ):
                    webbrowser.open(address)
                    return
        except OSError:
            pass
        threading.Timer(0.6, webbrowser.open, args=(address,)).start()
    serve(application, host="127.0.0.1", port=args.port, **options)


if __name__ == "__main__":
    main()
