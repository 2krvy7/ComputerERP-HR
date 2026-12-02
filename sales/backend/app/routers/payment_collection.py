
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import require_password_change_completed
from app.models.accounts_receivable import AccountsReceivable
from app.models.payment_collection import PaymentCollection
from app.models.finance_payment_sync import FinancePaymentSync
from app.schemas.payment_collection import (
    PaymentCollectionCreate,
    PaymentCollectionResponse,
)

router = APIRouter(
    prefix="/api/payment-collections",
    tags=["Payment Collections"],
    dependencies=[Depends(require_password_change_completed)],
)


@router.get("", response_model=list[PaymentCollectionResponse])
def get_payment_collections(db: Session = Depends(get_db)):
    statement = (
        select(PaymentCollection)
        .order_by(PaymentCollection.payment_id.desc())
    )
    return db.scalars(statement).all()


@router.get("/{payment_id}", response_model=PaymentCollectionResponse)
def get_payment_collection(
    payment_id: int,
    db: Session = Depends(get_db),
):
    payment = db.get(PaymentCollection, payment_id)

    if payment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Payment collection not found.",
        )

    return payment


@router.post(
    "",
    response_model=PaymentCollectionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_payment_collection(
    payment_data: PaymentCollectionCreate,
    db: Session = Depends(get_db),
):
    try:
        payment_amount = Decimal(str(payment_data.amount_paid))

        if not payment_amount.is_finite() or payment_amount <= Decimal("0"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment amount must be greater than zero.",
            )

        ar_record = db.scalar(
            select(AccountsReceivable)
            .where(AccountsReceivable.AR_ID == payment_data.AR_ID)
            .with_for_update()
        )

        if ar_record is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Accounts receivable record not found.",
            )

        current_balance = Decimal(str(ar_record.balance))

        if not current_balance.is_finite() or current_balance < Decimal("0"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid accounts receivable balance.",
            )

        if current_balance == Decimal("0"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This receivable has already been fully paid.",
            )

        if payment_amount > current_balance:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment amount cannot exceed the remaining balance.",
            )

        payment = PaymentCollection(
            AR_ID=payment_data.AR_ID,
            payment_date=payment_data.payment_date,
            payment_method=payment_data.payment_method,
            transaction_number=payment_data.transaction_number,
            amount_paid=payment_amount,
        )

        new_amount_paid = (
            Decimal(str(ar_record.amount_paid)) + payment_amount
        )
        new_balance = current_balance - payment_amount

        ar_record.amount_paid = new_amount_paid
        ar_record.balance = new_balance
        ar_record.status = (
            "Paid" if new_balance == Decimal("0") else "Partially Paid"
        )

        db.add(payment)
        db.flush()

        sync_record = FinancePaymentSync(
            payment_id=payment.payment_id,
            sync_status="Pending",
            attempts=0,
        )

        db.add(sync_record)

        db.commit()
        db.refresh(payment)

        return payment

    except HTTPException:
        db.rollback()
        raise

    except (InvalidOperation, ValueError):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid payment amount.",
        )

    except Exception:
        db.rollback()
        raise
