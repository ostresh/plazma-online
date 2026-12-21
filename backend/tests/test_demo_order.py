import json
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Never

import httpx
import pytest
import pytest_asyncio
from sqlalchemy import Executable, Result, create_engine
from sqlalchemy.orm import Session

from app.core.db.models.order import (
    Base,
    Invoice,
    Order,
    OrderItem,
    Payer,
    ProductOffer,
)
from app.main import app

MATERIALS = Path(__file__).resolve().parents[2] / "materials"
ORDER_URL = "/api/v1/demo/order"
INVOICE_URL = "/api/v1/demo/invoices/{}/download"


class TestUnitOfWork:
    """Даёт репозиторию реальную тестовую БД без отдельного процесса."""

    __test__ = False

    def __init__(self, session: Session) -> None:
        self.session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[TestUnitOfWork]:
        yield self

    async def execute(self, statement: Executable) -> Result[Any]:
        return self.session.execute(statement)


@pytest.fixture
def database() -> Iterator[Session]:
    """Загружает один снимок из учебного JSON и чужую заявку."""
    raw = json.loads((MATERIALS / "order.json").read_text(encoding="utf-8"))
    payer = Payer(
        id=1,
        **{
            key: raw["payer"][key] for key in ("name", "inn", "kpp", "address", "email")
        },
    )
    order = Order(
        id=1,
        number=raw["number"],
        payer=payer,
        status="partially_matched",
        currency="RUB",
    )
    for row in reversed(raw["items"]):
        item = OrderItem(
            id=row["id"] + 20,
            position=row["id"],
            client_name=row["clientName"],
            quantity=row["quantity"],
            unit=row["unit"],
        )
        if row["status"] == "matched":
            item.offer = ProductOffer(
                id=row["id"],
                supplier_name=row["supplierName"],
                supplier_sku=row["supplierSku"],
                unit_price_kopecks=row["unitPriceKopecks"],
                shipping_eta=row["shippingEta"],
            )
        order.items.append(item)
    order.invoices.append(
        Invoice(
            id=3,
            number=raw["invoice"]["number"],
            file_path=raw["invoice"]["filename"],
            payment_status=raw["paymentStatus"],
            total_kopecks=raw["totalKopecks"],
        )
    )
    another_order = Order(
        id=2, number="100000", payer=payer, status="received", currency="RUB"
    )
    engine = create_engine("sqlite://")
    try:
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add_all((order, another_order))
            session.commit()
            yield session
    finally:
        engine.dispose()


@pytest_asyncio.fixture
async def client(
    database: Session, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[httpx.AsyncClient]:
    """Запускает маршруты с временной БД и реальным репозиторием."""
    monkeypatch.setattr(
        app.state, "unit_of_work", TestUnitOfWork(database), raising=False
    )
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        yield client


@pytest.mark.asyncio
async def test_order_scenarios(client: httpx.AsyncClient) -> None:
    """Проверяет четыре снимка, суммы, отсутствие цены и порядок позиций."""
    for scenario, count, total in (
        ("received", 0, 0),
        ("processing", 0, 0),
        ("completed", 10, 13_678_600),
        ("partially_matched", 9, 13_178_600),
    ):
        response = await client.get(ORDER_URL, params={"scenario": scenario})
        assert response.status_code == 200
        data = response.json()
        assert (data["number"], data["status"], data["currency"]) == (
            "853933",
            scenario,
            "RUB",
        )
        assert data["payer"]["inn"] == "0000000000"
        assert (
            data["processed_count"],
            data["total_count"],
            data["total_kopecks"],
        ) == (count, 10, total)
        assert [item["id"] for item in data["items"]] == list(range(1, 11))
        for index, item in enumerate(data["items"]):
            if index < count:
                assert item["status"] == "matched"
                assert (
                    item["line_total_kopecks"]
                    == item["quantity"] * item["offer"]["unit_price_kopecks"]
                )
            else:
                assert item["status"] == "pending"
                assert item["line_total_kopecks"] is None
                assert item["offer"] is None
        if scenario == "completed":
            assert data["items"][-1]["offer"]["supplier_sku"] == "DEMO-010"
        assert data["invoices"] == (
            [
                {
                    "id": 3,
                    "number": "DEMO-853933",
                    "payment_status": "unpaid",
                    "total_kopecks": 13_178_600,
                    "download_url": INVOICE_URL.format(3),
                }
            ]
            if count
            else []
        )

    assert (await client.get(ORDER_URL)).json() == data
    assert (
        await client.get(ORDER_URL, params={"scenario": "unknown"})
    ).status_code == 422


@pytest.mark.asyncio
async def test_invoice_download(client: httpx.AsyncClient) -> None:
    """Сверяет вложение с учебным PDF и проверяет неизвестный ID."""
    response = await client.get(INVOICE_URL.format(3))
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert (
        response.headers["content-disposition"]
        == 'attachment; filename="invoice-demo.pdf"'
    )
    assert response.content == (MATERIALS / "invoice-demo.pdf").read_bytes()
    for invoice_id in (9, 10**20):
        missing = await client.get(INVOICE_URL.format(invoice_id))
        assert missing.status_code == 404
        assert missing.json() == {"detail": "Счёт не найден"}


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("field", "value"),
    [("order_id", 2), ("number", "OTHER"), ("file_path", "other.pdf")],
)
async def test_invoice_outside_demo(
    client: httpx.AsyncClient, database: Session, field: str, value: str | int
) -> None:
    """Отклоняет чужую заявку, иной номер счёта и иной файл."""
    invoice = database.get(Invoice, 3)
    assert invoice is not None
    setattr(invoice, field, value)
    database.commit()

    response = await client.get(INVOICE_URL.format(3))
    assert response.status_code == 404
    assert response.json() == {"detail": "Счёт не найден"}
    assert (await client.get(ORDER_URL)).json()["invoices"] == []


@pytest.mark.asyncio
async def test_order_errors(
    client: httpx.AsyncClient, database: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Проверяет безопасные тела ответов при отсутствии заявки и отказе БД."""
    order = database.get(Order, 1)
    assert order is not None
    order.number = "100001"
    database.commit()
    response = await client.get(ORDER_URL)
    assert response.status_code == 404
    assert response.json() == {"detail": "Заявка не найдена"}

    def broken_execute(*args: object, **kwargs: object) -> Never:
        raise RuntimeError("internal detail")

    monkeypatch.setattr(database, "execute", broken_execute)
    response = await client.get(ORDER_URL)
    assert response.status_code == 500
    assert response.json() == {"detail": "Внутренняя ошибка сервера"}
