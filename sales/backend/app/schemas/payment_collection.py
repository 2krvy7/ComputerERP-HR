
from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class PaymentCollectionCreate(BaseModel):
    AR_ID: int = Field(gt=0)
    payment_date: date
    payment_method: Literal["Cash", "E-Wallet"]
    transaction_number: str | None = None
    amount_paid: Decimal = Field(gt=0, max_digits=12, decimal_places=2)

    @field_validator("amount_paid")
    @classmethod
    def validate_amount_paid(cls, value: Decimal):
        if not value.is_finite():
            raise ValueError("Payment amount must be a valid finite number.")
        return value

    @model_validator(mode="after")
    def validate_transaction_number(self):
        if self.payment_method == "E-Wallet":
            if not self.transaction_number or not self.transaction_number.strip():
                raise ValueError(
                    "Transaction number is required for E-Wallet payments."
                )

            self.transaction_number = self.transaction_number.strip()
        else:
            self.transaction_number = None

        return self


class PaymentCollectionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    payment_id: int
    AR_ID: int
    payment_date: date
    payment_method: str | None
    transaction_number: str | None = None
    amount_paid: Decimal
