import os
import re
import secrets
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

ROOT = Path(__file__).resolve().parent.parent
if os.name == "nt":
    data_home = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
else:
    data_home = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
DATA = Path(
    os.environ.get("CATALOG_DATA", data_home / "Craftulaura" / "catalog")
).resolve()
DATA.mkdir(mode=0o700, parents=True, exist_ok=True)
MEDIA_ROOT = DATA / "uploads"
MEDIA_URL = "/media/"
DEBUG = False
PRODUCTION = os.environ.get("CATALOG_ENV", "local") == "production"
if os.environ.get("CATALOG_ENV", "local") not in {"local", "production"}:
    raise ImproperlyConfigured("Unknown CATALOG_ENV")
if PRODUCTION:
    domain = os.environ.get("CATALOG_DOMAIN", "")
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]*\.[a-z]{2,63}", domain):
        raise ImproperlyConfigured("Set CATALOG_DOMAIN to the public hostname")
    ALLOWED_HOSTS = [domain]
else:
    ALLOWED_HOSTS = ["localhost", "127.0.0.1"]

# Persist a per-installation key across releases. Never put it in the image.
key_file = DATA / "secret.key"
if not key_file.exists():
    try:

        def private_key_file(path, flags):
            return os.open(path, flags, 0o600)

        with open(key_file, "x", encoding="ascii", opener=private_key_file) as output:
            output.write(secrets.token_urlsafe(64))
    except FileExistsError:
        pass
SECRET_KEY = key_file.read_text(encoding="ascii").strip()
if len(SECRET_KEY) < 60:
    raise ImproperlyConfigured("Invalid server secret")

INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.staticfiles",
    "backend.catalog",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "backend.headers.response_headers",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
ROOT_URLCONF = "backend.urls"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [ROOT / "frontend", ROOT / "admin"],
    }
]
STATIC_URL = "/static/"
STATIC_ROOT = ROOT / ".static" if PRODUCTION else DATA / "static"
STATICFILES_DIRS = [ROOT / "frontend/static", ROOT / "admin/static"]
WHITENOISE_USE_FINDERS = not PRODUCTION
WHITENOISE_AUTOREFRESH = not PRODUCTION
WHITENOISE_MAX_AGE = 0
WHITENOISE_ALLOW_ALL_ORIGINS = False
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": DATA / "catalog.sqlite3",
        "OPTIONS": {"timeout": 12, "transaction_mode": "IMMEDIATE"},
    }
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
LANGUAGE_CODE = "ru"
USE_TZ = True
TIME_ZONE = "UTC"
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 15},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
SESSION_COOKIE_NAME = "__Host-catalog" if PRODUCTION else "catalog_local"
SESSION_COOKIE_AGE = 1800
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = "Strict"
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = PRODUCTION
SESSION_COOKIE_HTTPONLY = CSRF_COOKIE_HTTPONLY = True
CSRF_COOKIE_NAME = "__Host-catalogcsrf" if PRODUCTION else "catalogcsrf_local"
SECURE_SSL_REDIRECT = PRODUCTION
SECURE_HSTS_SECONDS = 86400 if PRODUCTION else 0
SECURE_REFERRER_POLICY = "no-referrer"
DATA_UPLOAD_MAX_MEMORY_SIZE = 100 * 1024 * 1024
APPEND_SLASH = False
