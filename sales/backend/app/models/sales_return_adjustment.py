
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class SalesReturnAdjustment(Base):
    __tablename__ = "sales_return_adjustment"

    __table_args__ = (
        UniqueConstraint(
            "return_id",
            name="uq_sales_return_adjustment_return_id",
        ),
        CheckConstraint(
            "accepted_quantity >= 0",
            name="ck_sales_return_adjustment_accepted_quantity",
        ),
        CheckConstraint(
            "adjusted_amount >= 0",
            name="ck_sales_return_adjustment_amount",
        ),
        CheckConstraint(
            "ar_reduction_amount >= 0",
            name="ck_sales_return_adjustment_ar_reduction",
        ),
        CheckConstraint(
            "refund_amount >= 0",
            name="ck_sales_return_adjustment_refund_amount",
        ),
        CheckConstraint(
            "refund_status IN ('Pending', 'Completed', 'Not Required')",
            name="ck_sales_return_adjustment_refund_status",
        ),
        CheckConstraint(
            "item_condition IN ('Good', 'Damaged', 'Defective')",
            name="ck_sales_return_adjustment_item_condition",
        ),
        CheckConstraint(
            "refund_method IS NULL OR refund_method IN ('Cash', 'E-Wallet')",
            name="ck_sales_return_adjustment_refund_method",
        ),
    )

    adjustment_id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    return_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("sales_return.return_id"),
        nullable=False,
    )

    accepted_quantity: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    item_condition: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    inspection_remarks: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    adjusted_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        nullable=False,
    )

    ar_reduction_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        nullable=False,
        default=Decimal("0"),
    )

    refund_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        nullable=False,
        default=Decimal("0"),
    )

    refund_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="Not Required",
        server_default="Not Required",
    )

    refund_method: Mapped[str | None] = mapped_column(
        String(30),
        nullable=True,
    )

    refund_reference: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    refunded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    processed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
