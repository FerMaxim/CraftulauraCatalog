from django.db import models

from .validation import CATEGORIES, DEFAULT_FORMATS


def default_formats():
    return list(DEFAULT_FORMATS)


def default_categories():
    return list(CATEGORIES)


class Catalog(models.Model):
    socials = models.JSONField(default=dict)
    telegram = models.CharField(max_length=32)
    revision = models.PositiveBigIntegerField(default=1)
    formats = models.JSONField(default=default_formats)
    categories = models.JSONField(default=default_categories)


class Work(models.Model):
    id = models.CharField(primary_key=True, max_length=40)
    position = models.PositiveIntegerField()
    title = models.CharField(max_length=90)
    description = models.TextField(max_length=1200)
    note = models.CharField(max_length=400, blank=True)
    post = models.CharField(max_length=48, blank=True)
    category = models.CharField(max_length=32)
    format = models.CharField(max_length=300)
    tags = models.JSONField(default=list)

    class Meta:
        ordering = ["position"]


class Photo(models.Model):
    id = models.CharField(primary_key=True, max_length=40)
    work = models.ForeignKey(
        Work, null=True, related_name="photos", on_delete=models.CASCADE
    )
    position = models.PositiveSmallIntegerField()
    digest = models.CharField(max_length=64, db_index=True)
    size = models.PositiveIntegerField()

    class Meta:
        ordering = ["position"]


class LoginAttempt(models.Model):
    address = models.GenericIPAddressField(db_index=True)
    created = models.DateTimeField(auto_now_add=True, db_index=True)


class DailyTraffic(models.Model):
    day = models.DateField(primary_key=True)
    views = models.PositiveBigIntegerField(default=0)
    visitors = models.PositiveBigIntegerField(default=0)
