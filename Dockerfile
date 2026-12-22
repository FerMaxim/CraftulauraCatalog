FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt \
    && groupadd -g 10001 catalog && useradd --uid 10001 --gid catalog --no-create-home catalog \
    && mkdir -p /data/var && chown catalog:catalog /data/var
COPY manage.py .
COPY backend/ backend/
COPY frontend/ frontend/
COPY admin/ admin/
COPY seed/ seed/
RUN --mount=type=tmpfs,target=/tmp/build CATALOG_ENV=production CATALOG_DOMAIN=build.invalid CATALOG_DATA=/tmp/build python manage.py collectstatic --noinput
ENV CATALOG_ENV=production CATALOG_DATA=/data/var
USER catalog
CMD ["sh", "-ec", "python manage.py migrate --noinput && python manage.py seed && exec python -m backend.serve --production"]
