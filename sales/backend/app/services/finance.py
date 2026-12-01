
import json
import os
import urllib.request
from decimal import Decimal, InvalidOperation
from urllib.parse import urlencode

from fastapi import HTTPException
from sqlalchemy import text

from app.database import SessionLocal


FINANCE_API_URL = os.getenv("FINANCE_API_URL", "").rstrip("/")
FINANCE_MARGIN_PCT = os.getenv("FINANCE_MARGIN_PCT", "20")
FINANCE_VAT_PCT = os.getenv("FINANCE_VAT_PCT", "12")

FINANCE_PRICING_ALERTS_URL = (
    f"{FINANCE_API_URL}/api/expense/pricing-alerts?"
    + urlencode({
        "margin_pct": FINANCE_MARGIN_PCT,
        "vat_pct": FINANCE_VAT_PCT,
    })
    if FINANCE_API_URL
    else None
)


def get_product_id_mapping() -> dict[int, int]:
    """
    Returns the mapping:
    Production PM_ID -> Sales ITEM_MASTER.IM_ID
    """

    try:
        with SessionLocal() as db:
            result = db.execute(
                text("""
                    SELECT "PM_ID", "IM_ID"
                    FROM "PRODUCT_MASTER"
                    WHERE "PM_ID" IS NOT NULL
                      AND "IM_ID" IS NOT NULL
                """)
            )

            mapping = {}

            for row in result:
                pm_id = int(row[0])
                im_id = int(row[1])

                if pm_id in mapping and mapping[pm_id] != im_id:
                    raise HTTPException(
                        status_code=502,
                        detail=f"Multiple Sales products are mapped to Production PM_ID {pm_id}.",
                    )

                mapping[pm_id] = im_id

            return mapping

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to retrieve Production-to-Sales product mappings.",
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

        with urllib.request.urlopen(request, timeout=10) as response:
            alerts = json.loads(response.read().decode("utf-8"))

        if not isinstance(alerts, list):
            raise ValueError("Invalid Finance pricing alerts response.")

        return alerts

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to retrieve minimum selling prices from Finance.",
        )


def get_finance_minimum_prices() -> dict[int, Decimal]:
    """
    Returns Sales IM_ID -> highest Finance minimum selling price
    across all production batches.
    """

    alerts = get_finance_pricing_alerts()
    product_mapping = get_product_id_mapping()

    minimum_prices: dict[int, Decimal] = {}

    for alert in alerts:
        if not isinstance(alert, dict):
            continue

        try:
            pm_id = int(alert.get("productID"))
            minimum_price = Decimal(str(alert.get("minSellingPrice")))
        except (TypeError, ValueError, InvalidOperation):
            continue

        if not minimum_price.is_finite() or minimum_price < 0:
            continue

        im_id = product_mapping.get(pm_id)

        if im_id is None:
            continue

        current_price = minimum_prices.get(im_id)

        if current_price is None or minimum_price > current_price:
            minimum_prices[im_id] = minimum_price

    return minimum_prices


def get_finance_minimum_selling_price(product_id: int) -> Decimal:
    """
    product_id here refers to Sales ITEM_MASTER.IM_ID.
    """

    minimum_prices = get_finance_minimum_prices()
    floor_price = minimum_prices.get(product_id)

    if floor_price is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "No Finance minimum selling price found "
                f"for Sales item ID {product_id}."
            ),
        )

    return floor_price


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
