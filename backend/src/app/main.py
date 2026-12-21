from fastapi import FastAPI

app = FastAPI(title="Кабинет покупателя")


@app.get("/health")
async def health() -> dict[str, str]:
    """Возвращает состояние HTTP-приложения."""
    return {"status": "ok"}
