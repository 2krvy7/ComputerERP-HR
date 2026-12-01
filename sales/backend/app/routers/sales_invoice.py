
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import require_password_change_completed
from app.models.sales_invoice import SalesInvoice
from app.schemas.sales_invoice import SalesInvoiceResponse

router = APIRouter(
    prefix="/api/invoices",
    tags=["Sales Invoices"],
    dependencies=[Depends(require_password_change_completed)],
)


@router.get("", response_model=list[SalesInvoiceResponse])
def get_invoices(db: Session = Depends(get_db)):
    statement = select(SalesInvoice).order_by(
        SalesInvoice.invoice_id.desc()
    )

    return db.scalars(statement).all()


@router.get("/{invoice_id}", response_model=SalesInvoiceResponse)
def get_invoice(
    invoice_id: int,
    db: Session = Depends(get_db),
):
    invoice = db.get(SalesInvoice, invoice_id)

    if invoice is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sales invoice not found.",
        )

    return invoice
