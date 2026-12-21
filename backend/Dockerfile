FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/backend/src

WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt

COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/src ./src
COPY materials/order.json materials/invoice-demo.pdf /app/materials/

USER 10001:10001
EXPOSE 8000
CMD ["sh", "-c", "python -m alembic upgrade head && python -m app.core.db.seed && exec python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"]
