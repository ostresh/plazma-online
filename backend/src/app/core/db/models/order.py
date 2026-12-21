from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    """Общая база моделей и метаданных миграций."""

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Payer(Base):
    """Хранит реквизиты плательщика заявки."""

    __tablename__ = "payers"

    name: Mapped[str] = mapped_column(Text)
    inn: Mapped[str] = mapped_column(String(12))
    kpp: Mapped[str] = mapped_column(String(9))
    address: Mapped[str] = mapped_column(Text)
    email: Mapped[str] = mapped_column(Text)


class Order(Base):
    """Хранит состояние заявки и ссылки на плательщика, позиции и счета."""

    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint(
            "status IN ('received', 'processing', 'partially_matched', 'completed')",
            name="ck_orders_status",
        ),
        UniqueConstraint("number", name="uq_orders_number"),
    )

    number: Mapped[str] = mapped_column(Text)
    payer_id: Mapped[int] = mapped_column(ForeignKey("payers.id"), index=True)
    status: Mapped[str] = mapped_column(Text)
    currency: Mapped[str] = mapped_column(String(3))
    payer: Mapped[Payer] = relationship(lazy="raise")
    items: Mapped[list[OrderItem]] = relationship(
        lazy="raise", order_by="OrderItem.position"
    )
    invoices: Mapped[list[Invoice]] = relationship(lazy="raise", order_by="Invoice.id")


class OrderItem(Base):
    """Хранит исходную позицию клиента с количеством и единицей измерения."""

    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("position > 0", name="ck_order_items_position_positive"),
        CheckConstraint("quantity > 0", name="ck_order_items_quantity_positive"),
        UniqueConstraint("order_id", "position", name="uq_order_items_order_position"),
    )

    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    position: Mapped[int]
    client_name: Mapped[str] = mapped_column(Text)
    quantity: Mapped[int]
    unit: Mapped[str] = mapped_column(Text)
    offer: Mapped[ProductOffer | None] = relationship(lazy="raise")


class ProductOffer(Base):
    """Хранит подобранный товар поставщика и цену в целых копейках."""

    __tablename__ = "product_offers"
    __table_args__ = (
        CheckConstraint(
            "unit_price_kopecks > 0", name="ck_product_offers_price_positive"
        ),
        UniqueConstraint("order_item_id", name="uq_product_offers_order_item"),
    )

    order_item_id: Mapped[int] = mapped_column(ForeignKey("order_items.id"))
    supplier_name: Mapped[str] = mapped_column(Text)
    supplier_sku: Mapped[str] = mapped_column(Text)
    unit_price_kopecks: Mapped[int] = mapped_column(BigInteger)
    shipping_eta: Mapped[str | None] = mapped_column(Text)


class Invoice(Base):
    """Хранит номер, сумму в копейках и состояние оплаты счёта."""

    __tablename__ = "invoices"
    __table_args__ = (
        CheckConstraint(
            "payment_status IN ('unpaid', 'paid')", name="ck_invoices_payment_status"
        ),
        CheckConstraint("total_kopecks >= 0", name="ck_invoices_total_nonnegative"),
        UniqueConstraint("number", name="uq_invoices_number"),
    )

    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    number: Mapped[str] = mapped_column(Text)
    payment_status: Mapped[str] = mapped_column(Text)
    total_kopecks: Mapped[int] = mapped_column(BigInteger)
    file_path: Mapped[str] = mapped_column(Text)
