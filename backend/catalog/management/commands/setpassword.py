from getpass import getpass

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction


class Command(BaseCommand):
    help = "Установить или заменить пароль единственного редактора."

    def add_arguments(self, parser):
        parser.add_argument("--initial", action="store_true")

    def handle(self, *args, **options):
        users = get_user_model().objects
        if (
            options["initial"]
            and users.filter(username="owner", is_active=True).exists()
        ):
            return
        password = getpass("Пароль редактора (15–256 символов) > ")
        if password != getpass("Повторите пароль > "):
            raise CommandError("Пароли не совпадают.")
        if len(password) > 256 or not password.strip():
            raise CommandError("Проверьте длину и содержимое пароля.")
        try:
            validate_password(password)
        except ValidationError as error:
            raise CommandError(" ".join(error.messages)) from error
        with transaction.atomic():
            account, _ = users.get_or_create(username="owner")
            account.set_password(password)
            account.is_active = True
            account.save()
        self.stdout.write("Пароль редактора сохранён.")
