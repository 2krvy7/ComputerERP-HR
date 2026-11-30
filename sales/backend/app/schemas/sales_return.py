
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class SalesReturnCreate(BaseModel):
    Order_Detail_ID: int = Field(gt=0)
    invoice_id: int = Field(gt=0)
    return_date: date
    quantity: int = Field(gt=0)
    reason: str | None = None
    return_amount: Decimal | None = Field(default=None, ge=0)


class SalesReturnInspectionRequest(BaseModel):
    accepted_quantity: int = Field(ge=0)
    item_condition: Literal["Good", "Damaged", "Defective"]
    inspection_remarks: str | None = None


class SalesReturnRefundRequest(BaseModel):
    refund_method: Literal["Cash", "E-Wallet"]
    refund_reference: str | None = Field(
        default=None,
        max_length=100,
    )
    refunded_at: datetime


class SalesReturnAdjustmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    adjustment_id: int
    return_id: int
    accepted_quantity: int
    item_condition: Literal["Good", "Damaged", "Defective"]
    inspection_remarks: str | None = None
    adjusted_amount: Decimal
    ar_reduction_amount: Decimal
    refund_amount: Decimal
    refund_status: Literal["Pending", "Completed", "Not Required"]
    refund_method: Literal["Cash", "E-Wallet"] | None = None
    refund_reference: str | None = None
    refunded_at: datetime | None = None
    processed_at: datetime


class SalesReturnResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    return_id: int
    Order_Detail_ID: int
    invoice_id: int
    return_date: date
    quantity: int
    reason: str | None = None
    return_amount: Decimal | None = None
    status: Literal["Accepted", "Rejected", "Completed"]
    adjustment: SalesReturnAdjustmentResponse | None = None
