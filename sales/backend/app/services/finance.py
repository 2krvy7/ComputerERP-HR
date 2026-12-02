
import os
import json
import urllib.request
from urllib.parse import urlencode
from decimal import Decimal, InvalidOperation

from fastapi import HTTPException


FINANCE_API_URL = os.getenv("FINANCE_API_URL", "").rstrip("/")
FINANCE_MARGIN_PCT = os.getenv("FINANCE_MARGIN_PCT", "20")

FINANCE_PRICING_ALERTS_URL = (
    f"{FINANCE_API_URL}/api/expense/pricing-alerts?"
    f"{urlencode({'margin_pct': FINANCE_MARGIN_PCT})}"
    if FINANCE_API_URL
    else None
)


def get_finance_pricing_alerts() -> list[dict]:
    if not FINANCE_PRICING_ALERTS_URL:
        raise HTTPException(
            status_code=503,
            detail="Finance API URL is not configured. Set FINANCE_API_URL.",
        )

    try:
        request = urllib.request.Request(
            FINANCE_PRICING_ALERTS_URL,
            headers={"Accept": "application/json"},
            method="GET",
        )

        with urllib.request.urlopen(request, timeout=5) as response:
            alerts = json.loads(response.read().decode("utf-8"))

        if not isinstance(alerts, list):
            raise ValueError("Invalid Finance pricing alerts response.")

        return alerts

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to retrieve minimum selling prices from Finance.",
        )


def get_finance_minimum_selling_price(product_id: int) -> Decimal:
    alerts = get_finance_pricing_alerts()

    for item in alerts:
        if not isinstance(item, dict):
            continue

        try:
            finance_product_id = int(item.get("productID"))
        except (TypeError, ValueError):
            continue

        if finance_product_id != product_id:
            continue

        try:
            floor_price = Decimal(str(item.get("minSellingPrice")))
        except (InvalidOperation, TypeError, ValueError):
            raise HTTPException(
                status_code=502,
                detail="Finance returned an invalid minimum selling price.",
            )

        if not floor_price.is_finite() or floor_price < 0:
            raise HTTPException(
                status_code=502,
                detail="Finance returned an invalid minimum selling price.",
            )

        return floor_price

    raise HTTPException(
        status_code=404,
        detail=f"No Finance minimum selling price found for product ID {product_id}.",
    )


def validate_sales_price_against_finance(
    product_id: int,
    proposed_vat_ex_price: Decimal | float,
):
    floor_price = get_finance_minimum_selling_price(product_id)

    try:
        proposed_price = Decimal(str(proposed_vat_ex_price))
    except (InvalidOperation, TypeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Invalid proposed selling price.",
        )

    if not proposed_price.is_finite() or proposed_price < 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid proposed selling price.",
        )

    if proposed_price < floor_price:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Price {proposed_price:.2f} is below Finance minimum "
                f"floor price ({floor_price:.2f} VAT-Exclusive)."
            ),
        )
