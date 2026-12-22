from datetime import timedelta

from django.contrib.auth import authenticate, login, logout
from django.db import transaction
from django.utils import timezone

from .models import LoginAttempt


def sign_in(request, password):
    address = request.META["REMOTE_ADDR"]
    now = timezone.now()
    # Reserve a slot before doing an expensive password check.
    with transaction.atomic():
        attempts = LoginAttempt.objects
        attempts.filter(created__lt=now - timedelta(minutes=5)).delete()
        if attempts.filter(address=address).count() >= 5 or attempts.count() >= 60:
            return 429
        attempt = attempts.create(address=address)
    user = authenticate(request, username="owner", password=password)
    if user is None:
        return 401
    attempt.delete()
    login(request, user)
    request.session["limit"] = now.timestamp() + 8 * 3600
    return 204


def is_owner(request):
    if not request.user.is_authenticated or request.user.username != "owner":
        return False
    remaining = int(request.session.get("limit", 0) - timezone.now().timestamp())
    if remaining <= 0:
        logout(request)
        return False
    request.session.set_expiry(min(1800, remaining))
    return True
