from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

Scenario = Literal["received", "processing", "partially_matched", "completed"]


class PayerView(BaseModel):
    """Реквизиты учебного плательщика."""

    model_config = ConfigDict(from_attributes=True)

    name: str
    inn: str
    kpp: str
    address: str
    email: str


class OfferView(BaseModel):
    """Предложение поставщика по позиции."""

    model_config = ConfigDict(from_attributes=True)

    supplier_name: str
    supplier_sku: str
    unit_price_kopecks: int
    shipping_eta: str | None


class ItemView(BaseModel):
    """Общие поля позиции заявки."""

    id: int
    client_name: str
    quantity: int
    unit: str


class PendingItemView(ItemView):
    """Позиция в ожидании подбора."""

    status: Literal["pending"] = "pending"
    line_total_kopecks: None = None
    offer: None = None


class MatchedItemView(ItemView):
    """Позиция с подобранным предложением."""

    status: Literal["matched"] = "matched"
    line_total_kopecks: int
    offer: OfferView


class InvoiceView(BaseModel):
    """Доступный покупателю учебный счёт."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    number: str
    payment_status: Literal["unpaid", "paid"]
    total_kopecks: int
    download_url: str


class OrderView(BaseModel):
    """Снимок заявки для выбранного сценария."""

    number: str
    status: Scenario
    currency: Literal["RUB"]
    processed_count: int
    total_count: int
    total_kopecks: int
    payer: PayerView
    items: list[
        Annotated[PendingItemView | MatchedItemView, Field(discriminator="status")]
    ]
    invoices: list[InvoiceView]
