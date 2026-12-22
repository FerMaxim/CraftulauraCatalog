import base64
import json

from django.conf import settings
from django.core.management.base import BaseCommand

from backend.catalog.models import Catalog
from backend.catalog.storage import save_catalog


class Command(BaseCommand):
    help = "Импортировать начальную подборку только в новую базу."

    def handle(self, *args, **options):
        if Catalog.objects.exists():
            return
        directory = settings.ROOT / "seed"
        data = json.loads((directory / "catalog.json").read_text(encoding="utf-8"))
        data["photos"] = {
            file.stem: "data:image/jpeg;base64,"
            + base64.b64encode(file.read_bytes()).decode()
            for file in (directory / "photos").glob("*.jpg")
        }
        save_catalog(data, expected=None)
        self.stdout.write(f"Работ загружено: {len(data['works'])}")
