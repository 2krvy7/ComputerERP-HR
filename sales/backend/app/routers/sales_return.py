
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db

from app.dependencies.auth import (
    require_password_change_completed,
)

from app.dependencies.integration_auth import (
    require_inventory_integration,
)

from app.models.accounts_receivable import AccountsReceivable
from app.models.sales_return import SalesReturn
from app.models.sales_return_adjustment import SalesReturnAdjustment
from app.models.sales_order_detail import SalesOrderDetail
from app.models.sales_invoice import SalesInvoice

from app.schemas.sales_return import (
    SalesReturnCreate,
    SalesReturnResponse,
    SalesReturnInspectionRequest,
    SalesReturnRefundRequest,
)


router = APIRouter(
    prefix="/api/returns",
    tags=["Sales Returns"],
    dependencies=[
        Depends(require_password_change_completed)
    ],
)


# GET ALL SALES RETURNS

@router.get(
    "",
    response_model=list[SalesReturnResponse],
)
def get_returns(
    db: Session = Depends(get_db),
):
    statement = (
        select(
            SalesReturn,
            SalesReturnAdjustment,
        )
        .outerjoin(
            SalesReturnAdjustment,
            SalesReturn.return_id
            == SalesReturnAdjustment.return_id,
        )
        .order_by(SalesReturn.return_id.desc())
    )

    results = db.execute(statement).all()

    return [
        {
            "return_id": record.return_id,
            "Order_Detail_ID": record.Order_Detail_ID,
            "invoice_id": record.invoice_id,
            "return_date": record.return_date,
            "quantity": record.quantity,
            "reason": record.reason,
            "return_amount": record.return_amount,
            "status": record.status,
            "adjustment": adjustment,
        }
        for record, adjustment in results
    ]


# GET SINGLE SALES RETURN

@router.get(
    "/{return_id}",
    response_model=SalesReturnResponse,
)
def get_return(
    return_id: int,
    db: Session = Depends(get_db),
):
    statement = (
        select(
            SalesReturn,
            SalesReturnAdjustment,
        )
        .outerjoin(
            SalesReturnAdjustment,
            SalesReturn.return_id
            == SalesReturnAdjustment.return_id,
        )
        .where(
            SalesReturn.return_id == return_id
        )
    )

    result = db.execute(statement).first()

    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sales return not found.",
        )

    record, adjustment = result

    return {
        "return_id": record.return_id,
        "Order_Detail_ID": record.Order_Detail_ID,
        "invoice_id": record.invoice_id,
        "return_date": record.return_date,
        "quantity": record.quantity,
        "reason": record.reason,
        "return_amount": record.return_amount,
        "status": record.status,
        "adjustment": adjustment,
    }


# CREATE SALES RETURN

@router.post(
    "",
    response_model=SalesReturnResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_return(
    return_data: SalesReturnCreate,
    db: Session = Depends(get_db),
):
    try:
        detail = db.scalar(
            select(SalesOrderDetail)
            .where(
                SalesOrderDetail.order_detail_id
                == return_data.Order_Detail_ID
            )
            .with_for_update()
        )

        if detail is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sales order detail not found.",
            )

        invoice = db.get(
            SalesInvoice,
            return_data.invoice_id,
        )

        if invoice is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sales invoice not found.",
            )

        if invoice.order_id != detail.order_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "The invoice does not belong to "
                    "the selected sales order item."
                ),
            )

        previous_quantity = db.scalar(
            select(
                func.coalesce(
                    func.sum(SalesReturn.quantity),
                    0,
                )
            ).where(
                SalesReturn.Order_Detail_ID
                == return_data.Order_Detail_ID,
                SalesReturn.status != "Rejected",
            )
        )

        remaining_quantity = (
            detail.quantity - int(previous_quantity or 0)
        )

        if remaining_quantity <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "This item has no remaining "
                    "returnable quantity."
                ),
            )

        if return_data.quantity > remaining_quantity:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Return quantity exceeds the remaining "
                    f"returnable quantity ({remaining_quantity})."
                ),
            )

        if return_data.return_amount is not None:
            calculated_amount = return_data.return_amount
        else:
            calculated_amount = (
                Decimal(str(detail.line_total))
                / Decimal(detail.quantity)
                * Decimal(return_data.quantity)
            ).quantize(Decimal("0.01"))

        record = SalesReturn(
            Order_Detail_ID=return_data.Order_Detail_ID,
            invoice_id=return_data.invoice_id,
            return_date=return_data.return_date,
            quantity=return_data.quantity,
            reason=return_data.reason,
            return_amount=calculated_amount,
            status="Accepted",
        )

        db.add(record)
        db.commit()
        db.refresh(record)

        return {
            "return_id": record.return_id,
            "Order_Detail_ID": record.Order_Detail_ID,
            "invoice_id": record.invoice_id,
            "return_date": record.return_date,
            "quantity": record.quantity,
            "reason": record.reason,
            "return_amount": record.return_amount,
            "status": record.status,
            "adjustment": None,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise


# PROCESS INVENTORY INSPECTION

@router.patch(
    "/{return_id}/inspection",
    response_model=dict,
    dependencies=[
        Depends(require_inventory_integration)
    ],
)
def process_return_inspection(
    return_id: int,
    inspection_data: SalesReturnInspectionRequest,
    db: Session = Depends(get_db),
):
    try:
        return_record = db.scalar(
            select(SalesReturn)
            .where(
                SalesReturn.return_id == return_id
            )
            .with_for_update()
        )

        if return_record is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sales return not found.",
            )

        if return_record.status != "Accepted":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This return is not awaiting inspection.",
            )

        accepted_quantity = inspection_data.accepted_quantity

        if accepted_quantity > return_record.quantity:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Accepted quantity cannot exceed "
                    "the requested return quantity."
                ),
            )

        original_amount = Decimal(
            str(return_record.return_amount or 0)
        )

        if accepted_quantity == 0:
            adjusted_amount = Decimal("0.00")
        else:
            adjusted_amount = (
                original_amount
                * Decimal(accepted_quantity)
                / Decimal(return_record.quantity)
            ).quantize(Decimal("0.01"))

        ar_reduction = Decimal("0.00")
        refund_amount = Decimal("0.00")
        refund_status = "Not Required"

        if accepted_quantity > 0:

            if adjusted_amount <= 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        "The accepted return has no "
                        "valid adjustment amount."
                    ),
                )

            ar_record = db.scalar(
                select(AccountsReceivable)
                .where(
                    AccountsReceivable.invoice_id
                    == return_record.invoice_id
                )
                .with_for_update()
            )

            if ar_record is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "Accounts receivable record not found "
                        "for this invoice."
                    ),
                )

            current_balance = Decimal(
                str(ar_record.balance)
            )

            current_amount_due = Decimal(
                str(ar_record.amount_due)
            )

            current_amount_paid = Decimal(
                str(ar_record.amount_paid)
            )

            ar_reduction = min(
                adjusted_amount,
                current_balance,
            )

            refund_amount = (
                adjusted_amount - ar_reduction
            )

            if refund_amount > 0:
                refund_status = "Pending"

            ar_record.amount_due = max(
                current_amount_due - adjusted_amount,
                Decimal("0.00"),
            )

            ar_record.balance = max(
                ar_record.amount_due - current_amount_paid,
                Decimal("0.00"),
            )

            if ar_record.balance == 0:
                ar_record.status = "Paid"

            elif current_amount_paid > 0:
                ar_record.status = "Partially Paid"

            else:
                ar_record.status = "Unpaid"

        adjustment = SalesReturnAdjustment(
            return_id=return_record.return_id,
            accepted_quantity=accepted_quantity,
            item_condition=inspection_data.item_condition,
            inspection_remarks=(
                inspection_data.inspection_remarks.strip()
                if inspection_data.inspection_remarks
                else None
            ),
            adjusted_amount=adjusted_amount,
            ar_reduction_amount=ar_reduction,
            refund_amount=refund_amount,
            refund_status=refund_status,
        )

        db.add(adjustment)

        if accepted_quantity == 0:
            return_record.status = "Rejected"
        else:
            return_record.status = "Completed"

        db.commit()
        db.refresh(adjustment)

        return {
            "message": (
                "Return inspection and financial "
                "adjustment completed."
            ),
            "return_id": return_record.return_id,
            "adjustment_id": adjustment.adjustment_id,
            "accepted_quantity": adjustment.accepted_quantity,
            "item_condition": adjustment.item_condition,
            "inspection_remarks": adjustment.inspection_remarks,
            "adjusted_amount": adjustment.adjusted_amount,
            "ar_reduction_amount": adjustment.ar_reduction_amount,
            "refund_amount": adjustment.refund_amount,
            "refund_status": adjustment.refund_status,
            "status": return_record.status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise


# PROCESS CUSTOMER REFUND

@router.patch(
    "/{return_id}/refund",
    response_model=dict,
)
def process_return_refund(
    return_id: int,
    refund_data: SalesReturnRefundRequest,
    db: Session = Depends(get_db),
):
    try:
        adjustment = db.scalar(
            select(SalesReturnAdjustment)
            .where(
                SalesReturnAdjustment.return_id == return_id
            )
            .with_for_update()
        )

        if adjustment is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sales return adjustment not found.",
            )

        if adjustment.refund_status != "Pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "This refund is not pending or "
                    "has already been processed."
                ),
            )

        if adjustment.refund_amount <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="There is no refund amount to process.",
            )

        reference = (
            refund_data.refund_reference.strip()
            if refund_data.refund_reference
            else None
        )

        if (
            refund_data.refund_method == "E-Wallet"
            and not reference
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "An E-Wallet transaction reference "
                    "is required."
                ),
            )

        if (
            refund_data.refunded_at.tzinfo is None
            or refund_data.refunded_at.utcoffset() is None
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Refund date must include a timezone.",
            )

        adjustment.refund_method = refund_data.refund_method
        adjustment.refund_reference = reference
        adjustment.refunded_at = refund_data.refunded_at
        adjustment.refund_status = "Completed"

        db.commit()
        db.refresh(adjustment)

        return {
            "message": "Refund successfully recorded.",
            "return_id": adjustment.return_id,
            "adjustment_id": adjustment.adjustment_id,
            "refund_amount": adjustment.refund_amount,
            "refund_method": adjustment.refund_method,
            "refund_reference": adjustment.refund_reference,
            "refunded_at": adjustment.refunded_at,
            "refund_status": adjustment.refund_status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise
