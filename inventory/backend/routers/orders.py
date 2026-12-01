
import os
import httpx

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import Optional, Literal
from database import get_db_connection
from psycopg.rows import dict_row
from auth import require_inventory, require_admin

router = APIRouter(
    prefix="/orders",
    tags=["Orders"]
)

# ==========================================
# REQUEST MODELS
# ==========================================
class GoodsReceivedConfirmation(BaseModel):
    quantity_received: int = Field(..., ge=0)
    item_condition: Literal["Good", "Partial", "Damaged"]
    remarks: Optional[str] = None
    reorder_level: Optional[int] = Field(default=None, ge=0)

class StockReorderLevelUpdate(BaseModel):
    reorder_level: int = Field(..., ge=0)


class RestockRequestCreate(BaseModel):
    stock_id: int = Field(..., gt=0)
    quantity: int = Field(..., gt=0)

class GoodsReceivedCreate(BaseModel):
    po_id: int = Field(..., gt=0)
    quantity_received: int = Field(..., ge=0)
    item_condition: str
    remarks: Optional[str] = None

class SalesReturnInspection(BaseModel):
    accepted_quantity: int = Field(..., ge=0)
    warehouse_id: int = Field(..., gt=0)
    item_condition: Literal["Good", "Partial", "Damaged"]
    remarks: Optional[str] = None
    reorder_level: Optional[int] = Field(default=None, ge=0)


# ==========================================
# UPCOMING REQUESTS
# ADMIN + STAFF
# ==========================================

@router.get("/upcoming-requests")
def get_upcoming_requests(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    s."STOCK_ID",
                    s."IM_ID",
                    im."Item_Name",
                    im."SKU",
                    im."ItemType",
                    s."quantity_on_hand",
                    s."reorder_level",
                    s."WH_ID",
                    w."Warehouse_Name",

                    CASE
                        WHEN s."quantity_on_hand" <= s."reorder_level"
                            THEN 'Low Stock'
                        ELSE 'Approaching Reorder'
                    END AS "stock_status",

                    active_request."RR_ID",
                    active_request."Quantity" AS "RequestedQuantity",

                    CASE
                        WHEN active_request."RR_ID" IS NOT NULL
                            THEN COALESCE(active_request."status", 'Pending')
                        ELSE 'Not Requested'
                    END AS "RequestStatus"

                FROM "STOCK" s

                JOIN "ITEM_MASTER" im
                    ON s."IM_ID" = im."IM_ID"

                JOIN "WAREHOUSE" w
                    ON s."WH_ID" = w."WH_ID"

                LEFT JOIN LATERAL (
                    SELECT
                        rr."RR_ID",
                        rr."Quantity",
                        rr."status"
                    FROM "RestockRequest" rr
                    WHERE rr."IM_ID" = s."IM_ID"
                      AND rr."WH_ID" = s."WH_ID"
                      AND (
                          rr."status" IN ('Pending', 'Approved')
                          OR rr."status" IS NULL
                      )
                    ORDER BY rr."RR_ID" DESC
                    LIMIT 1
                ) active_request ON TRUE

                WHERE im."ItemType" IN ('Raw', 'Finished')
                  AND s."reorder_level" > 0
                  AND s."quantity_on_hand" <= CEIL(
                      s."reorder_level" * 1.2
                  )

                ORDER BY
                    s."quantity_on_hand" ASC,
                    im."Item_Name" ASC
            """)

            return cur.fetchall()

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

# ==========================================
# CREATE RESTOCK REQUEST
# ADMIN + STAFF
# ==========================================

@router.post("/restock-requests")
def create_restock_request(
    request: RestockRequestCreate,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:

            cur.execute("""
                SELECT
                    s."STOCK_ID",
                    s."IM_ID",
                    s."WH_ID",
                    im."Item_Name",
                    im."ItemType",
                    im."status"
                FROM "STOCK" s
                JOIN "ITEM_MASTER" im
                    ON s."IM_ID" = im."IM_ID"
                WHERE s."STOCK_ID" = %s
                FOR UPDATE OF s
            """, (request.stock_id,))

            stock = cur.fetchone()

            if stock is None:
                raise HTTPException(
                    status_code=404,
                    detail="Stock record not found."
                )

            if stock["status"] != "Active":
                raise HTTPException(
                    status_code=400,
                    detail="Inactive items cannot be requested."
                )

            # Check if an active request already exists
            cur.execute("""
                SELECT
                    rr."RR_ID",
                    rr."status"
                FROM "RestockRequest" rr
                WHERE rr."IM_ID" = %s
                  AND rr."WH_ID" = %s
                  AND (
                      rr."status" IN ('Pending', 'Approved')
                      OR rr."status" IS NULL
                  )
                LIMIT 1
            """, (
                stock["IM_ID"],
                stock["WH_ID"]
            ))

            existing_request = cur.fetchone()

            if existing_request is not None:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "An active request already exists "
                        "for this item and warehouse."
                    )
                )

            # Automatically approve the request
            cur.execute("""
                INSERT INTO "RestockRequest" (
                    "IM_ID",
                    "WH_ID",
                    "Quantity",
                    "issued",
                    "status",
                    "approved_date"
                )
                VALUES (
                    %s,
                    %s,
                    %s,
                    CURRENT_TIMESTAMP,
                    'Approved',
                    CURRENT_TIMESTAMP
                )
                RETURNING
                    "RR_ID",
                    "IM_ID",
                    "WH_ID",
                    "Quantity",
                    "issued",
                    "status",
                    "approved_date"
            """, (
                stock["IM_ID"],
                stock["WH_ID"],
                request.quantity
            ))
            print("RESTOCK REQUEST RECEIVED:")  
            result = cur.fetchone()

        conn.commit()

        return {
            "message": "Restock request created successfully.",
            "request": result   
        }

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Exception as e:
        if conn is not None:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

# ==========================================
# UPDATE REORDER LEVEL
# ADMIN ONLY
# ==========================================

@router.put("/stock/{stock_id}/reorder-level")
def update_stock_reorder_level(
    stock_id: int,
    update: StockReorderLevelUpdate,
    user: dict = Depends(require_admin)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                UPDATE "STOCK"
                SET "reorder_level" = %s
                WHERE "STOCK_ID" = %s
                RETURNING
                    "STOCK_ID",
                    "IM_ID",
                    "WH_ID",
                    "quantity_on_hand",
                    "reorder_level"
            """, (
                update.reorder_level,
                stock_id
            ))

            result = cur.fetchone()

            if result is None:
                raise HTTPException(
                    status_code=404,
                    detail="Stock record not found."
                )

        conn.commit()

        return {
            "message": "Reorder level updated successfully.",
            "stock": result
        }

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Exception as e:
        if conn is not None:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

# ==========================================
# INCOMING REQUESTS
# ADMIN + STAFF
# ==========================================

@router.get("/incoming-requests")
def get_incoming_requests(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    rr."RR_ID",
                    rr."IM_ID",
                    im."Item_Name",
                    im."SKU",
                    im."ItemType",
                    rr."Quantity",
                    rr."WH_ID",
                    w."Warehouse_Name",
                    rr."issued",
                    rr."approved_by",
                    rr."approved_date",
                    rr."status"
                FROM "RestockRequest" rr
                JOIN "ITEM_MASTER" im
                    ON rr."IM_ID" = im."IM_ID"
                JOIN "WAREHOUSE" w
                    ON rr."WH_ID" = w."WH_ID"
                WHERE rr."status" = 'Approved'
                AND im."ItemType" = 'Raw'
                ORDER BY rr."issued" DESC
            """)

            rows = cur.fetchall()
            columns = [desc[0] for desc in cur.description]

            return [
                dict(zip(columns, row))
                for row in rows
            ]

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

# ==========================================
# APPROVE RESTOCK REQUEST
# ADMIN ONLY
# ==========================================

# ==========================================
# PURCHASE REQUESTS
# ADMIN + STAFF
# ==========================================

@router.get("/purchase-requests")
def get_purchase_requests(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    pr."PR_ID",
                    pr."Status",
                    pr."DateIssued",
                    pr."RestockRequestID",
                    rr."IM_ID",
                    im."Item_Name",
                    im."SKU",
                    im."ItemType",
                    rr."Quantity" AS "QuantityRequested",
                    rr."WH_ID",
                    w."Warehouse_Name"
                FROM "PurchaseRequest" pr
                LEFT JOIN "RestockRequest" rr
                    ON pr."RestockRequestID" = rr."RR_ID"
                LEFT JOIN "ITEM_MASTER" im
                    ON rr."IM_ID" = im."IM_ID"
                LEFT JOIN "WAREHOUSE" w
                    ON rr."WH_ID" = w."WH_ID"
                ORDER BY pr."DateIssued" DESC
            """)

            rows = cur.fetchall()
            columns = [desc[0] for desc in cur.description]

            return [
                dict(zip(columns, row))
                for row in rows
            ]

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# PURCHASE ORDERS
# ADMIN + STAFF
# ==========================================

@router.get("/purchase-orders")
def get_purchase_orders(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    po."PO_ID",
                    po."RFQ_ID",
                    rq."PR_ID",
                    rq."SupplierID",
                    s."SupplierName",
                    rq."QuotedAmount",
                    rq."DeliveryTerms",
                    po."Total_Amount",
                    po."OrderDate"
                FROM "PurchaseOrder" po
                JOIN "RequestQuotation" rq
                    ON po."RFQ_ID" = rq."RFQ_ID"
                JOIN "Supplier" s
                    ON rq."SupplierID" = s."SupplierID"
                ORDER BY po."OrderDate" DESC
            """)

            rows = cur.fetchall()
            columns = [desc[0] for desc in cur.description]

            return [
                dict(zip(columns, row))
                for row in rows
            ]

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# GOODS RECEIVED
# ADMIN + STAFF
# ==========================================

@router.get("/goods-received")
def get_goods_received(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:

            # 1. Automatically create pending Goods Received
            # records for Purchase Orders that do not have one.
            cur.execute("""
                INSERT INTO public."GoodsReceived" ("PO_ID")
                SELECT po."PO_ID"
                FROM public."PurchaseOrder" po
                LEFT JOIN public."GoodsReceived" gr
                    ON gr."PO_ID" = po."PO_ID"
                WHERE gr."PO_ID" IS NULL
                ON CONFLICT ("PO_ID") DO NOTHING
            """)

            # 2. Retrieve all Goods Received records.
            cur.execute("""
                SELECT
                    gr."GR_ID",
                    gr."PO_ID",
                    po."RFQ_ID",
                    rq."PR_ID",
                    s."SupplierName",
                    gr."ReceivedBy",
                    gr."ReceivedDate",
                    gr."ItemCondition",
                    rr."Quantity" AS "RequestedQuantity",
                    gr."QuantityReceived",
                    gr."Remarks",

                    CASE
                        WHEN sl."LogID" IS NULL
                            THEN 'Pending Stock Confirmation'
                        ELSE 'Stock Confirmed'
                    END AS "InspectionStatus"

                FROM public."GoodsReceived" gr

                LEFT JOIN public."STOCK_LEDGER" sl
                    ON sl."ReferenceNo" =
                        'GR-' || gr."GR_ID"::text
                    AND sl."TransactionType" = 'STOCK_IN'

                JOIN public."PurchaseOrder" po
                    ON gr."PO_ID" = po."PO_ID"

                JOIN public."RequestQuotation" rq
                    ON po."RFQ_ID" = rq."RFQ_ID"

                JOIN public."PurchaseRequest" pr
                    ON rq."PR_ID" = pr."PR_ID"

                JOIN public."RestockRequest" rr
                    ON pr."RestockRequestID" = rr."RR_ID"

                JOIN public."Supplier" s
                    ON rq."SupplierID" = s."SupplierID"

                ORDER BY 
                    po."OrderDate" DESC, gr."GR_ID" DESC         
               """)

            rows = cur.fetchall()

        # 3. Save the automatically created pending records.
        conn.commit()

        return rows

    except Exception as e:
        if conn is not None:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

# ==========================================
# CONFIRM GOODS RECEIVED
# ADMIN + STAFF
# ==========================================

@router.put("/goods-received/{gr_id}/confirm-count")
def confirm_goods_received(
    gr_id: int,
    confirmation: GoodsReceivedConfirmation,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:

            # 1. Get and lock the Goods Received record.
            cur.execute("""
                SELECT
                    gr."GR_ID",
                    gr."PO_ID",
                    rr."RR_ID",
                    rr."IM_ID",
                    rr."WH_ID",
                    rr."Quantity" AS "RequestedQuantity"
                FROM "GoodsReceived" gr
                JOIN "PurchaseOrder" po
                    ON gr."PO_ID" = po."PO_ID"
                JOIN "RequestQuotation" rq
                    ON po."RFQ_ID" = rq."RFQ_ID"
                JOIN "PurchaseRequest" pr
                    ON rq."PR_ID" = pr."PR_ID"
                JOIN "RestockRequest" rr
                    ON pr."RestockRequestID" = rr."RR_ID"
                WHERE gr."GR_ID" = %s
                FOR UPDATE OF gr
            """, (gr_id,))

            gr = cur.fetchone()

            if gr is None:
                raise HTTPException(
                    status_code=404,
                    detail="Goods Received record not found."
                )

            requested_quantity = gr["RequestedQuantity"]
            actual_quantity = confirmation.quantity_received
            item_condition = confirmation.item_condition

            remarks = (
                confirmation.remarks.strip()
                if confirmation.remarks
                else None
            )

            # Damaged deliveries are recorded, but none of their quantity is sellable.
            stock_quantity = 0 if item_condition == "Damaged" else actual_quantity

            # 2. Validate received quantity and inspection.
            if actual_quantity > requested_quantity:
                raise HTTPException(
                    status_code=400,
                    detail="Received quantity cannot exceed ordered quantity."
                )

            if actual_quantity < requested_quantity and not remarks:
                raise HTTPException(
                    status_code=400,
                    detail="Please provide a reason for the shortage."
                )

            if item_condition in ["Partial", "Damaged"] and not remarks:
                raise HTTPException(
                    status_code=400,
                    detail="Remarks are required for Partial or Damaged items."
                )

            rr_id = gr["RR_ID"]
            im_id = gr["IM_ID"]
            wh_id = gr["WH_ID"]

            # 3. Prevent duplicate stock confirmation.
            reference_no = f"GR-{gr_id}"

            cur.execute("""
                SELECT "LogID"
                FROM "STOCK_LEDGER"
                WHERE "ReferenceNo" = %s
                  AND "TransactionType" = 'STOCK_IN'
                LIMIT 1
            """, (reference_no,))

            if cur.fetchone() is not None:
                raise HTTPException(
                    status_code=409,
                    detail="This Goods Received record has already been confirmed."
                )

            # 4. Find and lock existing stock.
            cur.execute("""
                SELECT
                    "STOCK_ID",
                    "quantity_on_hand",
                    "reorder_level"
                FROM "STOCK"
                WHERE "IM_ID" = %s
                  AND "WH_ID" = %s
                FOR UPDATE
            """, (im_id, wh_id))

            stock_row = cur.fetchone()

            # 5. Increase STOCK using only the sellable accepted quantity.
            updated_stock = None

            if stock_quantity > 0:

                if stock_row is None:
                    if confirmation.reorder_level is None:
                        raise HTTPException(
                            status_code=400,
                            detail="Reorder level is required because this item has no existing stock record."
                        )

                    stock_reorder_level = confirmation.reorder_level

                else:
                    stock_reorder_level = stock_row["reorder_level"]

                cur.execute("""
                    INSERT INTO "STOCK" (
                        "IM_ID",
                        "WH_ID",
                        "quantity_on_hand",
                        "reorder_level"
                    )
                    VALUES (%s, %s, %s, %s)

                    ON CONFLICT ("IM_ID", "WH_ID")
                    DO UPDATE SET
                        "quantity_on_hand" =
                            "STOCK"."quantity_on_hand"
                            + EXCLUDED."quantity_on_hand"

                    RETURNING
                        "STOCK_ID",
                        "quantity_on_hand",
                        "reorder_level"
                """, (
                    im_id,
                    wh_id,
                    stock_quantity,
                    stock_reorder_level
                ))

                updated_stock = cur.fetchone()

                actual_stock_balance = updated_stock["quantity_on_hand"]

            else:
                actual_stock_balance = (
                    stock_row["quantity_on_hand"]
                    if stock_row is not None
                    else 0
                )

            # 6. Save Goods Received inspection details.
            cur.execute("""
                UPDATE "GoodsReceived"
                SET
                    "QuantityReceived" = %s,
                    "ItemCondition" = %s,
                    "Remarks" = %s,
                    "ReceivedDate" = CURRENT_TIMESTAMP,
                    "ReceivedBy" = %s
                WHERE "GR_ID" = %s
            """, (
                actual_quantity,
                item_condition,
                remarks,
                user["sub"],
                gr_id
            ))

            # 7. Record the stock movement.
            # Quantity = ordered quantity.
            # ActualQuantity = quantity accepted into sellable stock.
            cur.execute("""
                INSERT INTO "STOCK_LEDGER" (
                    "IM_ID",
                    "WH_ID",
                    "TransactionType",
                    "Quantity",
                    "ActualQuantity",
                    "ReferenceNo",
                    "LoggedBy",
                    "LogDate",
                    "Remarks"
                )
                VALUES (
                    %s,
                    %s,
                    'STOCK_IN',
                    %s,
                    %s,
                    %s,
                    %s,
                    CURRENT_TIMESTAMP,
                    %s
                )
                RETURNING "LogID"
            """, (
                im_id,
                wh_id,
                requested_quantity,
                stock_quantity,
                reference_no,
                user["sub"],
                remarks
            ))

            ledger_result = cur.fetchone()

            # 8. Update Restock Request status.
            if actual_quantity > 0:
                cur.execute("""
                    UPDATE "RestockRequest"
                    SET "status" = 'Completed'
                    WHERE "RR_ID" = %s
                    RETURNING "RR_ID", "status"
                """, (rr_id,))
            else:
                cur.execute("""
                    SELECT "RR_ID", "status"
                    FROM "RestockRequest"
                    WHERE "RR_ID" = %s
                """, (rr_id,))

            completed_request = cur.fetchone()

            conn.commit()

            return {
                "message": "Goods Received inspection and stock confirmation completed successfully.",
                "GR_ID": gr_id,
                "PO_ID": gr["PO_ID"],
                "RR_ID": completed_request["RR_ID"],
                "RequestStatus": completed_request["status"],
                "OrderedQuantity": requested_quantity,
                "QuantityReceived": actual_quantity,
                "AcceptedQuantity": stock_quantity,
                "ItemCondition": item_condition,
                "Remarks": remarks,
                "Stock": updated_stock,
                "ActualStockBalance": actual_stock_balance,
                "LogID": ledger_result["LogID"]
            }

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Exception as e:
        if conn is not None:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

@router.get("/material-requests")
def get_material_request_availability(
    user: dict = Depends(require_inventory)
):
    query = '''
        SELECT
            mr."MR_ID",
            mr."productionID",
            mr."DateRequested",
            mr."RequiredDate",
            mr."Status",

            mrd."IM_ID",
            i."SKU",
            i."Item_Name",
            mrd."QuantityRequested",

            w."WH_ID",
            w."Warehouse_Name",
            COALESCE(s.quantity_on_hand, 0) AS quantity_on_hand

        FROM public."MaterialRequest" AS mr

        INNER JOIN public."MaterialRequestDetail" AS mrd
            ON mr."MR_ID" = mrd."MR_ID"

        INNER JOIN public."ITEM_MASTER" AS i
            ON mrd."IM_ID" = i."IM_ID"

        CROSS JOIN public."WAREHOUSE" AS w

        LEFT JOIN public."STOCK" AS s
            ON s."IM_ID" = mrd."IM_ID"
            AND s."WH_ID" = w."WH_ID"

        WHERE mr."Status" = 'Pending'

        ORDER BY mr."MR_ID", mrd."IM_ID", w."WH_ID"
    '''

    with get_db_connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(query)
            rows = cur.fetchall()

    requests = {}

    for row in rows:
        mr_id = row["MR_ID"]

        if mr_id not in requests:
            requests[mr_id] = {
                "MR_ID": mr_id,
                "productionID": row["productionID"],
                "DateRequested": row["DateRequested"],
                "RequiredDate": row["RequiredDate"],
                "Status": row["Status"],
                "materials": {}
            }

        im_id = row["IM_ID"]

        if im_id not in requests[mr_id]["materials"]:
            requests[mr_id]["materials"][im_id] = {
                "IM_ID": im_id,
                "SKU": row["SKU"],
                "Item_Name": row["Item_Name"],
                "QuantityRequested": row["QuantityRequested"],
                "total_available": 0,
                "warehouses": []
            }

        material = requests[mr_id]["materials"][im_id]

        available = int(row["quantity_on_hand"] or 0)

        material["total_available"] += available

        material["warehouses"].append({
            "WH_ID": row["WH_ID"],
            "Warehouse_Name": row["Warehouse_Name"],
            "quantity_on_hand": available
        })

    result = []

    for request in requests.values():
        materials = []

        for material in request["materials"].values():
            requested = material["QuantityRequested"]
            total = material["total_available"]

            best_warehouse_stock = max(
                (w["quantity_on_hand"] for w in material["warehouses"]),
                default=0
            )

            if total < requested:
                status = "Insufficient Stock"
            elif best_warehouse_stock >= requested:
                status = "Ready to Release"
            else:
                status = "Transfer Required"

            material["missing_quantity"] = max(0, requested - total)

            material["transfer_quantity"] = max(
                0, requested - best_warehouse_stock
            )

            material["availability_status"] = status

            materials.append(material)

        request["materials"] = materials
        result.append(request)

    return result


# ==========================================
# RELEASE MATERIAL REQUEST
# INVENTORY ADMIN + STAFF
# ==========================================

@router.post("/material-requests/{mr_id}/release")
def release_material_request(
    mr_id: int,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:

            # 1. Lock and retrieve the Material Request.
            cur.execute("""
                SELECT
                    "MR_ID",
                    "Status"
                FROM "MaterialRequest"
                WHERE "MR_ID" = %s
                FOR UPDATE
            """, (mr_id,))

            material_request = cur.fetchone()

            if material_request is None:
                raise HTTPException(
                    status_code=404,
                    detail="Material Request not found."
                )

            if material_request["Status"] != "Pending":
                raise HTTPException(
                    status_code=409,
                    detail="Only Pending Material Requests can be released."
                )

            # 2. Find the Main Warehouse.
            cur.execute("""
                SELECT
                    "WH_ID",
                    "Warehouse_Name"
                FROM "WAREHOUSE"
                WHERE "WH_ID" = 14
                FOR UPDATE
            """)

            warehouse = cur.fetchone()

            if not warehouse:
                raise HTTPException(
                    status_code=404,
                    detail="Warehouse A (WH_ID: 14) was not found."
                )

            main_wh_id = warehouse["WH_ID"]


            # 3. Retrieve requested materials.
            # Group by IM_ID in case an item appears more than once.
            cur.execute("""
                SELECT
                    mrd."IM_ID",
                    im."Item_Name",
                    im."SKU",
                    SUM(mrd."QuantityRequested") AS "QuantityRequested"
                FROM "MaterialRequestDetail" mrd
                JOIN "ITEM_MASTER" im
                    ON mrd."IM_ID" = im."IM_ID"
                WHERE mrd."MR_ID" = %s
                GROUP BY
                    mrd."IM_ID",
                    im."Item_Name",
                    im."SKU"
                ORDER BY mrd."IM_ID"
            """, (mr_id,))

            materials = cur.fetchall()

            if not materials:
                raise HTTPException(
                    status_code=400,
                    detail="This Material Request has no materials."
                )

            # 4. Lock and validate stock for ALL materials.
            # No stock will be deducted unless every item is available.
            for material in materials:

                cur.execute("""
                    SELECT
                        "STOCK_ID",
                        "quantity_on_hand"
                    FROM "STOCK"
                    WHERE "IM_ID" = %s
                      AND "WH_ID" = %s
                    FOR UPDATE
                """, (
                    material["IM_ID"],
                    main_wh_id
                ))

                stock = cur.fetchone()

                available = (
                    stock["quantity_on_hand"]
                    if stock is not None
                    else 0
                )

                requested = material["QuantityRequested"]

                if available < requested:
                    raise HTTPException(
                        status_code=400,
                        detail=(
                            f"Insufficient stock for {material['Item_Name']}. "
                            f"Requested: {requested}, "
                            f"Available in Main Warehouse: {available}."
                        )
                    )

            # 5. Deduct stock and record STOCK_OUT.
            reference_no = f"MR-{mr_id}"
            released_by = user["sub"]

            for material in materials:

                im_id = material["IM_ID"]
                quantity = material["QuantityRequested"]

                cur.execute("""
                    UPDATE "STOCK"
                    SET "quantity_on_hand" =
                        "quantity_on_hand" - %s
                    WHERE "IM_ID" = %s
                      AND "WH_ID" = %s
                    RETURNING
                        "STOCK_ID",
                        "quantity_on_hand"
                """, (
                    quantity,
                    im_id,
                    main_wh_id
                ))

                updated_stock = cur.fetchone()

                # Record the stock movement.
                cur.execute("""
                    INSERT INTO "STOCK_LEDGER" (
                        "IM_ID",
                        "WH_ID",
                        "TransactionType",
                        "Quantity",
                        "ActualQuantity",
                        "ReferenceNo",
                        "LoggedBy",
                        "LogDate",
                        "Remarks"
                    )
                    VALUES (
                        %s,
                        %s,
                        'STOCK_OUT',
                        %s,
                        %s,
                        %s,
                        %s,
                        CURRENT_TIMESTAMP,
                        %s
                    )
                    RETURNING "LogID"
                """, (
                    im_id,
                    main_wh_id,
                    quantity,
                    quantity,
                    reference_no,
                    released_by,
                    f"Materials released for Material Request MR-{mr_id}."
                ))

            # 6. Update Material Request status.
            cur.execute("""
                UPDATE "MaterialRequest"
                SET
                    "Status" = 'Released',
                    "ReleasedBy" = %s,
                    "ReleasedAt" = CURRENT_TIMESTAMP
                WHERE "MR_ID" = %s
                RETURNING
                    "MR_ID",
                    "Status",
                    "ReleasedBy",
                    "ReleasedAt"
            """, (
                released_by,
                mr_id
            ))

            updated_request = cur.fetchone()

        # 7. Save all changes together.
        conn.commit()

        return {
            "message": "Materials released successfully.",
            "material_request": updated_request,
            "warehouse": warehouse["Warehouse_Name"],
            "released_materials": materials
        }

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Exception as e:
        if conn is not None:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# MATERIAL RELEASE HISTORY
# INVENTORY ADMIN + STAFF
# ==========================================

@router.get("/material-releases")
def get_material_releases(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    mr."MR_ID",
                    mr."productionID",
                    mr."DateRequested",
                    mr."RequiredDate",
                    mr."Status",
                    mr."ReleasedBy",
                    mr."ReleasedAt",
                    mr."ReceivedBy",
                    mr."ReceivedAt",

                    mrd."IM_ID",
                    im."SKU",
                    im."Item_Name",
                    mrd."QuantityRequested",

                    sl."WH_ID",
                    w."Warehouse_Name",
                    sl."Quantity" AS "ReleasedQuantity",
                    sl."ActualQuantity",
                    sl."LogDate"

                FROM "MaterialRequest" mr

                JOIN "MaterialRequestDetail" mrd
                    ON mr."MR_ID" = mrd."MR_ID"

                JOIN "ITEM_MASTER" im
                    ON mrd."IM_ID" = im."IM_ID"

                LEFT JOIN "STOCK_LEDGER" sl
                    ON sl."IM_ID" = mrd."IM_ID"
                    AND sl."ReferenceNo" = 'MR-' || mr."MR_ID"::text
                    AND sl."TransactionType" = 'STOCK_OUT'

                LEFT JOIN "WAREHOUSE" w
                    ON sl."WH_ID" = w."WH_ID"

                WHERE mr."Status" IN ('Released', 'Received')

                ORDER BY
                    mr."ReleasedAt" DESC,
                    mr."MR_ID" DESC,
                    mrd."IM_ID"
            """)

            rows = cur.fetchall()

        requests = {}

        for row in rows:
            mr_id = row["MR_ID"]

            if mr_id not in requests:
                requests[mr_id] = {
                    "MR_ID": mr_id,
                    "productionID": row["productionID"],
                    "DateRequested": row["DateRequested"],
                    "RequiredDate": row["RequiredDate"],
                    "Status": row["Status"],
                    "ReleasedBy": row["ReleasedBy"],
                    "ReleasedAt": row["ReleasedAt"],
                    "ReceivedBy": row["ReceivedBy"],
                    "ReceivedAt": row["ReceivedAt"],
                    "materials": []
                }

            requests[mr_id]["materials"].append({
                "IM_ID": row["IM_ID"],
                "SKU": row["SKU"],
                "Item_Name": row["Item_Name"],
                "QuantityRequested": row["QuantityRequested"],
                "ReleasedQuantity": row["ReleasedQuantity"],
                "ActualQuantity": row["ActualQuantity"],
                "WH_ID": row["WH_ID"],
                "Warehouse_Name": row["Warehouse_Name"],
                "LogDate": row["LogDate"]
            })

        return list(requests.values())

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

@router.get("/production-updates")
def get_production_updates(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    p."Production_ID",
                    p."ProductionOrder_ID",
                    p."PM_ID",
                    im."Item_Name",
                    im."SKU",
                    p."WH_ID",
                    w."Warehouse_Name",
                    p."QuantityRequired",
                    p."QuantityProduced",
                    p."StartDate",
                    p."Deadline",
                    p."CompletionDate",
                    p.status

                FROM "PRODUCTION" p

                LEFT JOIN "PRODUCT_MASTER" pm
                    ON pm."PM_ID" = p."PM_ID"

                LEFT JOIN "ITEM_MASTER" im
                    ON im."IM_ID" = pm."IM_ID"

                LEFT JOIN "WAREHOUSE" w
                    ON w."WH_ID" = p."WH_ID"

                ORDER BY p."Production_ID" DESC
            """)

            return cur.fetchall()

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

# ==========================================
# SALES ORDERS
# INVENTORY ADMIN + STAFF
# SALES BACKEND INTEGRATION
# ==========================================

MAIN_WAREHOUSE_ID = 14


# ==========================================
# SALES API CONFIGURATION
# ==========================================

def call_sales_api(
    method: str,
    endpoint: str,
    json_body: Optional[dict] = None
):
    sales_api_url = os.getenv("SALES_API_URL")
    sales_token = os.getenv("SALES_INTEGRATION_TOKEN")

    if not sales_api_url or not sales_token:
        raise HTTPException(
            status_code=500,
            detail="Sales API configuration is missing."
        )

    url = f"{sales_api_url.rstrip('/')}{endpoint}"

    headers = {
        "Authorization": f"Bearer {sales_token}",
        "Content-Type": "application/json"
    }

    try:
        response = httpx.request(
            method=method,
            url=url,
            headers=headers,
            json=json_body,
            timeout=30.0
        )

        try:
            response_data = response.json()
        except ValueError:
            response_data = {}

        if response.is_error:
            error_detail = (
                response_data.get("detail")
                if isinstance(response_data, dict)
                else None
            )

            raise HTTPException(
                status_code=response.status_code,
                detail=error_detail or "Sales API request failed."
            )

        return response_data

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Sales API request timed out. Please check the order status before retrying."
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Unable to connect to the Sales backend."
        )


# ==========================================
# GET SALES ORDER ITEMS
# ==========================================

def get_sales_order_items(cur, order_id):
    cur.execute("""
        SELECT
            sod."IM_ID",
            im."Item_Name",
            im."SKU",
            im."ItemType",
            SUM(sod.quantity) AS "QuantityRequested",

            GREATEST(
                COALESCE(s.quantity_on_hand, 0)
                - COALESCE(s.quantity_reserved, 0),
                0
            ) AS "AvailableStock"

        FROM sales_order_detail sod

        JOIN "ITEM_MASTER" im
            ON sod."IM_ID" = im."IM_ID"

        LEFT JOIN "STOCK" s
            ON s."IM_ID" = sod."IM_ID"
            AND s."WH_ID" = %s

        WHERE sod.order_id = %s

        GROUP BY
            sod."IM_ID",
            im."Item_Name",
            im."SKU",
            im."ItemType",
            s.quantity_on_hand,
            s.quantity_reserved

        ORDER BY sod."IM_ID"
    """, (MAIN_WAREHOUSE_ID, order_id))

    return cur.fetchall()


# ==========================================
# GET DELIVERY BY SALES ORDER
# ==========================================

def get_delivery_by_order(cur, order_id):
    cur.execute("""
        SELECT
            delivery_id,
            order_id,
            "WH_ID",
            status
        FROM delivery
        WHERE order_id = %s
        ORDER BY delivery_id DESC
        LIMIT 1
    """, (order_id,))

    return cur.fetchone()


# ==========================================
# GET SALES ORDERS
# ADMIN + STAFF
# ==========================================

@router.get("/sales-orders")
def get_sales_orders(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    so.order_id,
                    so.order_date,
                    so.status,
                    so.total_amount,
                    c.customer_id,
                    c.name AS "CustomerName",
                    c.contact AS "CustomerContact"

                FROM sales_order so

                JOIN customers c
                    ON so.customer_id = c.customer_id

                ORDER BY
                    so.order_date DESC,
                    so.order_id DESC
            """)

            orders = cur.fetchall()

            result = []

            for order in orders:
                order_id = order["order_id"]

                items = get_sales_order_items(cur, order_id)

                delivery = get_delivery_by_order(cur, order_id)

                all_finished = (
                    len(items) > 0
                    and all(
                        item["ItemType"] == "Finished"
                        for item in items
                    )
                )

                all_available = (
                    all_finished
                    and all(
                        item["AvailableStock"] >= item["QuantityRequested"]
                        for item in items
                    )
                )

                order["items"] = items

                order["warehouse"] = "Warehouse A"
                order["WH_ID"] = MAIN_WAREHOUSE_ID

                order["all_available"] = all_available

                order["delivery_id"] = (
                    delivery["delivery_id"]
                    if delivery else None
                )

                order["delivery_status"] = (
                    delivery["status"]
                    if delivery else None
                )

                order["delivery_WH_ID"] = (
                    delivery["WH_ID"]
                    if delivery else None
                )

                result.append(order)

            return result

    except Exception as e:
        if isinstance(e, HTTPException):
            raise

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# ACCEPT SALES ORDER
# PENDING -> SALES API
# SALES DECIDES PREPARING OR WAITING FOR STOCK
# ==========================================

@router.post("/sales-orders/{order_id}/accept")
def accept_sales_order(
    order_id: int,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT order_id, status
                FROM sales_order
                WHERE order_id = %s
            """, (order_id,))

            order = cur.fetchone()

            if order is None:
                raise HTTPException(
                    status_code=404,
                    detail="Sales Order not found."
                )

            if order["status"] != "Pending":
                raise HTTPException(
                    status_code=409,
                    detail="Only Pending Sales Orders can be accepted."
                )

        # Inventory does not update the Sales Order directly.
        # Sales handles reservation and order status.
        sales_result = call_sales_api(
            method="PATCH",
            endpoint=f"/api/orders/{order_id}/inventory-status",
            json_body={"status": "Accepted"}
        )

        return {
            "message": "Sales Order acceptance processed by Sales.",
            "order_id": order_id,
            "sales_response": sales_result
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# PREPARE SALES ORDER
# WAITING FOR STOCK -> SALES API
# ==========================================

@router.post("/sales-orders/{order_id}/prepare")
def prepare_sales_order(
    order_id: int,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT order_id, status
                FROM sales_order
                WHERE order_id = %s
            """, (order_id,))

            order = cur.fetchone()

            if order is None:
                raise HTTPException(
                    status_code=404,
                    detail="Sales Order not found."
                )

            if order["status"] != "Waiting for Stock":
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "Only orders with Waiting for Stock status "
                        "can be prepared again."
                    )
                )

        # Sales checks and reserves stock.
        # Sales creates the Delivery when reservation is complete.
        sales_result = call_sales_api(
            method="PATCH",
            endpoint=f"/api/orders/{order_id}/inventory-status",
            json_body={"status": "Preparing"}
        )

        return {
            "message": "Sales preparation request processed.",
            "order_id": order_id,
            "sales_response": sales_result
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# RELEASE FINISHED GOODS TO SALES
# PREPARING -> SALES DELIVERY RELEASE API
# SALES HANDLES STOCK DEDUCTION AND LEDGER
# ==========================================

@router.post("/sales-orders/{order_id}/release")
def release_sales_order(
    order_id: int,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:

            # 1. Check Sales Order.
            cur.execute("""
                SELECT order_id, status
                FROM sales_order
                WHERE order_id = %s
            """, (order_id,))

            order = cur.fetchone()

            if order is None:
                raise HTTPException(
                    status_code=404,
                    detail="Sales Order not found."
                )

            if order["status"] != "Preparing":
                raise HTTPException(
                    status_code=409,
                    detail="Only Preparing orders can be released."
                )

            # 2. Retrieve the Delivery created by Sales.
            delivery = get_delivery_by_order(
                cur,
                order_id
            )

            if delivery is None:
                raise HTTPException(
                    status_code=404,
                    detail="Delivery record not found for this Sales Order."
                )

            delivery_id = delivery["delivery_id"]

            if delivery["status"] != "pending-sales":
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "Delivery is not waiting for Inventory release. "
                        f"Current status: {delivery['status']}."
                    )
                )

        # 3. Ask Sales to release the Delivery.
        # Sales deducts physical stock and records STOCK_OUT.
        sales_result = call_sales_api(
            method="PATCH",
            endpoint=f"/api/deliveries/{delivery_id}/inventory-release"
        )

        return {
            "message": "Delivery released successfully by Sales.",
            "order_id": order_id,
            "delivery_id": delivery_id,
            "sales_response": sales_result
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# FINISHED GOODS RECEIVED
# ADMIN + STAFF
# COMPLETED PRODUCTION ORDERS
# AWAITING INVENTORY INSPECTION
# ==========================================

@router.get("/finished-goods")
def get_finished_goods(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    p."Production_ID",
                    p."ProductionOrder_ID",
                    p."PM_ID",
                    pm."IM_ID",
                    im."Item_Name",
                    im."SKU",
                    im."ItemType",
                    p."WH_ID",
                    w."Warehouse_Name",
                    p."QuantityRequired",
                    p."QuantityProduced",
                    p."StartDate",
                    p."Deadline",
                    p."status"

                FROM "PRODUCTION" p

                JOIN "PRODUCT_MASTER" pm
                    ON p."PM_ID" = pm."PM_ID"

                JOIN "ITEM_MASTER" im
                    ON pm."IM_ID" = im."IM_ID"

                JOIN "WAREHOUSE" w
                    ON p."WH_ID" = w."WH_ID"

                WHERE p."status" = 'Released'
                  AND im."ItemType" = 'Finished'

                  AND NOT EXISTS (
                      SELECT 1
                      FROM "STOCK_LEDGER" sl
                      WHERE sl."ReferenceNo" =
                          'PROD-' || p."Production_ID"::text
                        AND sl."TransactionType" = 'STOCK_IN'
                  )

                ORDER BY p."Production_ID" DESC
            """)

            return cur.fetchall()

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# CONFIRM FINISHED GOODS
# ADMIN + STAFF
# INVENTORY INSPECTION AND STOCK-IN
# ==========================================

@router.put("/finished-goods/{production_id}/confirm")
def confirm_finished_goods(
    production_id: int,
    confirmation: GoodsReceivedConfirmation,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:

            # 1. Retrieve and lock the completed Production record.
            cur.execute("""
                SELECT
                    p."Production_ID",
                    p."ProductionOrder_ID",
                    p."PM_ID",
                    p."WH_ID",
                    p."QuantityProduced",
                    p."status",
                    pm."IM_ID",
                    im."Item_Name",
                    im."ItemType",
                    w."Warehouse_Name"

                FROM "PRODUCTION" p

                JOIN "PRODUCT_MASTER" pm
                    ON p."PM_ID" = pm."PM_ID"

                JOIN "ITEM_MASTER" im
                    ON pm."IM_ID" = im."IM_ID"

                JOIN "WAREHOUSE" w
                    ON p."WH_ID" = w."WH_ID"

                WHERE p."Production_ID" = %s
                FOR UPDATE OF p
            """, (production_id,))

            production = cur.fetchone()

            if production is None:
                raise HTTPException(
                    status_code=404,
                    detail="Production record not found."
                )

            if production["status"] != "Released":
                raise HTTPException(
                    status_code=400,
                    detail="Only released Production Orders can be received."
                )

            if production["ItemType"] != "Finished":
                raise HTTPException(
                    status_code=400,
                    detail="Only finished products can be received."
                )

            # 2. Get inspection details.
            produced_quantity = production["QuantityProduced"]
            actual_quantity = confirmation.quantity_received

            if produced_quantity is None:
                raise HTTPException(
                status_code=400,
                detail="Produced quantity is missing."
            )
            item_condition = confirmation.item_condition

            # Damaged finished goods are rejected and must not enter sellable stock.
            if item_condition == "Damaged" and actual_quantity != 0:
                raise HTTPException(
                    status_code=400,
                    detail="Damaged finished goods must have an accepted quantity of 0."
                )

            remarks = (
                confirmation.remarks.strip()
                if confirmation.remarks
                else None
            )

            # 3. Validate accepted quantity.
            if actual_quantity > produced_quantity:
                raise HTTPException(
                    status_code=400,
                    detail="Accepted quantity cannot exceed the produced quantity."
                )

            if actual_quantity < produced_quantity and not remarks:
                raise HTTPException(
                    status_code=400,
                    detail="Please provide a reason for the unaccepted quantity."
                )

            if item_condition in ["Partial", "Damaged"] and not remarks:
                raise HTTPException(
                    status_code=400,
                    detail="Remarks are required for Partial or Damaged items."
                )

            im_id = production["IM_ID"]
            wh_id = production["WH_ID"]

            # 4. Prevent duplicate stock confirmation.
            reference_no = f"PROD-{production_id}"

            cur.execute("""
                SELECT "LogID"
                FROM "STOCK_LEDGER"
                WHERE "ReferenceNo" = %s
                  AND "TransactionType" = 'STOCK_IN'
                LIMIT 1
            """, (reference_no,))

            if cur.fetchone() is not None:
                raise HTTPException(
                    status_code=409,
                    detail="This Production Order has already been received."
                )

            # 5. Lock existing stock record.
            cur.execute("""
                SELECT
                    "STOCK_ID",
                    "quantity_on_hand",
                    "reorder_level"
                FROM "STOCK"
                WHERE "IM_ID" = %s
                  AND "WH_ID" = %s
                FOR UPDATE
            """, (im_id, wh_id))

            stock_row = cur.fetchone()

            updated_stock = None

            # 6. Add only accepted quantity to STOCK.
            if actual_quantity > 0:

                if stock_row is None:
                    if confirmation.reorder_level is None:
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                "Reorder level is required because "
                                "this item has no existing stock record."
                            )
                        )

                    stock_reorder_level = confirmation.reorder_level

                else:
                    stock_reorder_level = stock_row["reorder_level"]

                cur.execute("""
                    INSERT INTO "STOCK" (
                        "IM_ID",
                        "WH_ID",
                        "quantity_on_hand",
                        "reorder_level"
                    )
                    VALUES (%s, %s, %s, %s)

                    ON CONFLICT ("IM_ID", "WH_ID")
                    DO UPDATE SET
                        "quantity_on_hand" =
                            "STOCK"."quantity_on_hand"
                            + EXCLUDED."quantity_on_hand"

                    RETURNING
                        "STOCK_ID",
                        "quantity_on_hand",
                        "reorder_level"
                """, (
                    im_id,
                    wh_id,
                    actual_quantity,
                    stock_reorder_level
                ))

                updated_stock = cur.fetchone()

                actual_stock_balance = updated_stock["quantity_on_hand"]

            else:
                actual_stock_balance = (
                    stock_row["quantity_on_hand"]
                    if stock_row is not None
                    else 0
                )

            ledger_remarks = f"Condition: {item_condition}"

            if remarks:
                ledger_remarks += f" | Remarks: {remarks}"

            # 7. Record STOCK_IN in the Stock Ledger.
            # Quantity = total quantity produced.
            # ActualQuantity = quantity accepted by Inventory.
            # Even zero accepted quantity is recorded to prevent
            # the same Production Order from being confirmed again.

            cur.execute("""
                INSERT INTO "STOCK_LEDGER" (
                    "IM_ID",
                    "WH_ID",
                    "TransactionType",
                    "Quantity",
                    "ActualQuantity",
                    "ReferenceNo",
                    "LoggedBy",
                    "LogDate",
                    "Remarks"
                )
                VALUES (
                    %s,
                    %s,
                    'STOCK_IN',
                    %s,
                    %s,
                    %s,
                    %s,
                    CURRENT_TIMESTAMP,
                    %s
                )
                RETURNING "LogID"
            """, (
                im_id,
                wh_id,
                produced_quantity,
                actual_quantity,
                reference_no,
                user["sub"],
                ledger_remarks            
                ))

            ledger_result = cur.fetchone()

        conn.commit()

        return {
            "message": "Finished goods inspection and stock-in completed successfully.",
            "Production_ID": production_id,
            "ProductionOrder_ID": production["ProductionOrder_ID"],
            "Item_Name": production["Item_Name"],
            "Warehouse": production["Warehouse_Name"],
            "WH_ID": wh_id,
            "ProducedQuantity": produced_quantity,
            "AcceptedQuantity": actual_quantity,
            "ItemCondition": item_condition,
            "Remarks": remarks,
            "Stock": updated_stock,
            "ActualStockBalance": actual_stock_balance,
            "ReferenceNo": reference_no,
            "LogID": ledger_result["LogID"]
        }

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Exception as e:
        if conn is not None:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# FINISHED GOODS HISTORY
# ADMIN + STAFF
# PREVIOUSLY CONFIRMED PRODUCTION ORDERS
# ==========================================

@router.get("/finished-goods/history")
def get_finished_goods_history(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    p."Production_ID",
                    p."ProductionOrder_ID",
                    p."PM_ID",

                    pm."IM_ID",
                    im."Item_Name",
                    im."SKU",

                    sl."WH_ID",
                    w."Warehouse_Name",

                    p."QuantityProduced" AS "ProducedQuantity",
                    sl."ActualQuantity" AS "AcceptedQuantity",

                    sl."TransactionType",
                    sl."ReferenceNo",
                    sl."LoggedBy",
                    sl."LogDate",
                    sl."Remarks",
                    sl."LogID"

                FROM "STOCK_LEDGER" sl

                JOIN "PRODUCTION" p
                    ON sl."ReferenceNo" =
                        'PROD-' || p."Production_ID"::text

                JOIN "PRODUCT_MASTER" pm
                    ON p."PM_ID" = pm."PM_ID"

                JOIN "ITEM_MASTER" im
                    ON pm."IM_ID" = im."IM_ID"

                JOIN "WAREHOUSE" w
                    ON sl."WH_ID" = w."WH_ID"

                WHERE sl."TransactionType" = 'STOCK_IN'
                  AND im."ItemType" = 'Finished'

                ORDER BY sl."LogDate" DESC, sl."LogID" DESC
            """)

            return cur.fetchall()

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()

@router.get("/return-warehouses")
def get_return_warehouses(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    "WH_ID",
                    "Warehouse_Name"
                FROM "WAREHOUSE"
                ORDER BY "Warehouse_Name"
            """)

            return cur.fetchall()

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        if conn is not None:
            conn.close()

@router.get("/sales-returns")
def get_sales_returns(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    sr.return_id,
                    sr."Order_Detail_ID",
                    sr.invoice_id,
                    sr.return_date,
                    sr.quantity,
                    sr.reason,
                    sr.return_amount,
                    sr.status,

                    si.invoice_date,

                    sod."IM_ID",

                    im."Item_Name",
                    im."SKU"

                FROM sales_return sr

                JOIN sales_order_detail sod
                    ON sod.order_detail_id = sr."Order_Detail_ID"

                JOIN "ITEM_MASTER" im
                    ON im."IM_ID" = sod."IM_ID"

                JOIN sales_invoice si
                    ON si.invoice_id = sr.invoice_id

                WHERE sr.status = 'Accepted'

                AND NOT EXISTS (
                    SELECT 1
                    FROM "STOCK_LEDGER" sl
                    WHERE sl."ReferenceNo" =
                        'SR-' || sr.return_id::text
                      AND sl."TransactionType" = 'STOCK_IN'
                )

                ORDER BY sr.return_date DESC
            """)

            return cur.fetchall()

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        if conn is not None:
            conn.close()

@router.put("/sales-returns/{return_id}/confirm")
def confirm_sales_return(
    return_id: int,
    confirmation: SalesReturnInspection,
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:

            # 1. Retrieve and lock the Sales Return.
            cur.execute("""
                SELECT
                    sr.return_id,
                    sr."Order_Detail_ID",
                    sr.quantity,
                    sr.status,

                    sod."IM_ID",

                    im."Item_Name",
                    im."SKU"

                FROM sales_return sr

                JOIN sales_order_detail sod
                    ON sod.order_detail_id = sr."Order_Detail_ID"

                JOIN "ITEM_MASTER" im
                    ON sod."IM_ID" = im."IM_ID"

                WHERE sr.return_id = %s
                FOR UPDATE OF sr
            """, (return_id,))

            sales_return = cur.fetchone()

            if sales_return is None:
                raise HTTPException(
                    status_code=404,
                    detail="Sales Return not found."
                )

            if sales_return["status"] != "Accepted":
                raise HTTPException(
                    status_code=400,
                    detail="Only accepted Sales Returns can be inspected."
                )

            # 2. Get inspection details.
            returned_quantity = sales_return["quantity"]
            actual_quantity = confirmation.accepted_quantity

            item_condition = confirmation.item_condition

            # Damaged returns are fully rejected and must not enter sellable stock.
            if item_condition == "Damaged" and actual_quantity != 0:
                raise HTTPException(
                    status_code=400,
                    detail="Damaged returns must have an accepted quantity of 0."
                )

            remarks = (
                confirmation.remarks.strip()
                if confirmation.remarks
                else None
            )

            # 3. Validate accepted quantity.
            if actual_quantity > returned_quantity:
                raise HTTPException(
                    status_code=400,
                    detail="Accepted quantity cannot exceed returned quantity."
                )

            if actual_quantity < returned_quantity and not remarks:
                raise HTTPException(
                    status_code=400,
                    detail="Please provide a reason for the unaccepted quantity."
                )

            if item_condition in ["Partial", "Damaged"] and not remarks:
                raise HTTPException(
                    status_code=400,
                    detail="Remarks are required for Partial or Damaged items."
                )

            rejected_quantity = returned_quantity - actual_quantity

            im_id = sales_return["IM_ID"]
            wh_id = confirmation.warehouse_id

            # 4. Validate selected warehouse.
            cur.execute("""
                SELECT
                    "WH_ID",
                    "Warehouse_Name"
                FROM "WAREHOUSE"
                WHERE "WH_ID" = %s
            """, (wh_id,))

            warehouse = cur.fetchone()

            if warehouse is None:
                raise HTTPException(
                    status_code=404,
                    detail="Selected warehouse not found."
                )

            # 5. Prevent duplicate stock confirmation.
            reference_no = f"SR-{return_id}"

            cur.execute("""
                SELECT "LogID"
                FROM "STOCK_LEDGER"
                WHERE "ReferenceNo" = %s
                  AND "TransactionType" = 'STOCK_IN'
                LIMIT 1
            """, (reference_no,))

            if cur.fetchone() is not None:
                raise HTTPException(
                    status_code=409,
                    detail="This Sales Return has already been inspected."
                )

            # 6. Lock existing stock record.
            cur.execute("""
                SELECT
                    "STOCK_ID",
                    quantity_on_hand,
                    reorder_level
                FROM "STOCK"
                WHERE "IM_ID" = %s
                  AND "WH_ID" = %s
                FOR UPDATE
            """, (im_id, wh_id))

            stock_row = cur.fetchone()

            updated_stock = None

            # 7. Add only accepted quantity to STOCK.
            if actual_quantity > 0:

                if stock_row is None:
                    if confirmation.reorder_level is None:
                        raise HTTPException(
                            status_code=400,
                            detail=(
                                "Reorder level is required because "
                                "this item has no existing stock record "
                                "in the selected warehouse."
                            )
                        )

                    stock_reorder_level = confirmation.reorder_level

                else:
                    stock_reorder_level = stock_row["reorder_level"]

                cur.execute("""
                    INSERT INTO "STOCK" (
                        "IM_ID",
                        "WH_ID",
                        "quantity_on_hand",
                        "reorder_level"
                    )
                    VALUES (%s, %s, %s, %s)

                    ON CONFLICT ("IM_ID", "WH_ID")
                    DO UPDATE SET
                        quantity_on_hand =
                            "STOCK".quantity_on_hand
                            + EXCLUDED.quantity_on_hand

                    RETURNING
                        "STOCK_ID",
                        quantity_on_hand,
                        reorder_level
                """, (
                    im_id,
                    wh_id,
                    actual_quantity,
                    stock_reorder_level
                ))

                updated_stock = cur.fetchone()

                actual_stock_balance = updated_stock["quantity_on_hand"]

            else:
                actual_stock_balance = (
                    stock_row["quantity_on_hand"]
                    if stock_row is not None
                    else 0
                )

            # 8. Prepare inspection remarks.
            ledger_remarks = (
                f"Condition: {item_condition} | "
                f"Accepted: {actual_quantity} | "
                f"Rejected: {rejected_quantity}"
            )

            if remarks:
                ledger_remarks += f" | Remarks: {remarks}"

            # 9. Record STOCK_IN in Stock Ledger.
            cur.execute("""
                INSERT INTO "STOCK_LEDGER" (
                    "IM_ID",
                    "WH_ID",
                    "TransactionType",
                    "Quantity",
                    "ActualQuantity",
                    "ReferenceNo",
                    "LoggedBy",
                    "LogDate",
                    "Remarks"
                )
                VALUES (
                    %s, %s, 'STOCK_IN', %s, %s,
                    %s, %s, CURRENT_TIMESTAMP, %s
                )
                RETURNING "LogID"
            """, (
                im_id,
                wh_id,
                returned_quantity,
                actual_quantity,
                reference_no,
                user["sub"],
                ledger_remarks
            ))

            ledger_result = cur.fetchone()

            # 10. Update Sales Return status.
            cur.execute("""
                UPDATE sales_return
                SET status = 'Inspection Completed'
                WHERE return_id = %s
            """, (return_id,))

        conn.commit()

        return {
            "message": "Sales Return inspection completed successfully.",
            "Return_ID": return_id,
            "Item_Name": sales_return["Item_Name"],
            "Warehouse": warehouse["Warehouse_Name"],
            "WH_ID": wh_id,
            "ReturnedQuantity": returned_quantity,
            "AcceptedQuantity": actual_quantity,
            "RejectedQuantity": rejected_quantity,
            "ItemCondition": item_condition,
            "Remarks": remarks,
            "Stock": updated_stock,
            "ActualStockBalance": actual_stock_balance,
            "ReferenceNo": reference_no,
            "LogID": ledger_result["LogID"],
            "Status": "Inspection Completed"
        }

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Exception as e:
        if conn is not None:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()


# ==========================================
# SALES RETURN INSPECTION HISTORY
# ADMIN + STAFF
# PREVIOUSLY INSPECTED SALES RETURNS
# ==========================================

@router.get("/sales-returns/history")
def get_sales_returns_history(
    user: dict = Depends(require_inventory)
):
    conn = None

    try:
        conn = get_db_connection()

        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT
                    sr.return_id AS "Return_ID",
                    sr."Order_Detail_ID",
                    sr.invoice_id,
                    sr.return_date,
                    sr.reason,
                    sr.return_amount,
                    sr.status,

                    sod."IM_ID",
                    im."Item_Name",
                    im."SKU",

                    sl."WH_ID",
                    w."Warehouse_Name",

                    sl."Quantity" AS "ReturnedQuantity",
                    sl."ActualQuantity" AS "AcceptedQuantity",

                    GREATEST(
                        sl."Quantity" - COALESCE(sl."ActualQuantity", 0),
                        0
                    ) AS "RejectedQuantity",

                    sl."TransactionType",
                    sl."ReferenceNo",
                    sl."LoggedBy",
                    sl."LogDate",
                    sl."Remarks",
                    sl."LogID"

                FROM sales_return sr

                JOIN sales_order_detail sod
                    ON sod.order_detail_id = sr."Order_Detail_ID"

                JOIN "ITEM_MASTER" im
                    ON im."IM_ID" = sod."IM_ID"

                JOIN "STOCK_LEDGER" sl
                    ON sl."ReferenceNo" =
                        'SR-' || sr.return_id::text
                    AND sl."TransactionType" = 'STOCK_IN'

                JOIN "WAREHOUSE" w
                    ON w."WH_ID" = sl."WH_ID"

                ORDER BY
                    sl."LogDate" DESC,
                    sl."LogID" DESC
            """)

            return cur.fetchall()

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        if conn is not None:
            conn.close()
