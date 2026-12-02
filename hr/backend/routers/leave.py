from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from datetime import date
from database import get_db_connection
from auth import current_user, require_hr, require_admin

router = APIRouter(
    prefix="/leave",
    tags=["Leave Management"]
)


class LeaveCreate(BaseModel):
    employee_id: int
    leave_type: str
    start_date: date
    end_date: date
    reason: str
    status: str


class LeaveUpdate(BaseModel):
    employee_id: int
    leave_type: str
    start_date: date
    end_date: date
    reason: str
    status: str


# =========================================================
# GET MY LEAVE RECORDS
# Employee self-service endpoint
# =========================================================

@router.get("/me")
def get_my_leave(user: dict = Depends(current_user)):
    user_id = user.get("sub")

    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Invalid user session"
        )

    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Find the employee linked to the logged-in UserID
        cursor.execute("""
            SELECT employee_id
            FROM "EmployeeRecords"
            WHERE "UserID" = %s
        """, (user_id,))

        employee = cursor.fetchone()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee record not found"
            )

        employee_id = employee[0]

        # Get only this employee's leave records
        cursor.execute("""
            SELECT
                l.leave_id,
                l.employee_id,
                e.first_name || ' ' || e.last_name AS employee_name,
                l.leave_type,
                l.start_date,
                l.end_date,
                l.reason,
                l.status
            FROM "Leave" l
            JOIN "EmployeeRecords" e
                ON l.employee_id = e.employee_id
            WHERE l.employee_id = %s
            ORDER BY l.leave_id DESC
        """, (employee_id,))

        rows = cursor.fetchall()

        columns = [
            "leave_id",
            "employee_id",
            "employee_name",
            "leave_type",
            "start_date",
            "end_date",
            "reason",
            "status"
        ]

        return [dict(zip(columns, row)) for row in rows]

    except HTTPException:
        raise

    except Exception as e:
        print("Error loading employee leave records:", e)

        raise HTTPException(
            status_code=500,
            detail="Failed to load employee leave records"
        )

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()


# =========================================================
# GET ALL LEAVE RECORDS
# HR ONLY
# =========================================================

@router.get("/")
def get_leaves(user: dict = Depends(require_hr)):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT
                l.leave_id,
                l.employee_id,
                e.first_name || ' ' || e.last_name AS employee_name,
                l.leave_type,
                l.start_date,
                l.end_date,
                l.reason,
                l.status
            FROM "Leave" l
            JOIN "EmployeeRecords" e
                ON l.employee_id = e.employee_id
            ORDER BY l.leave_id DESC
        """)

        rows = cursor.fetchall()

        columns = [
            "leave_id",
            "employee_id",
            "employee_name",
            "leave_type",
            "start_date",
            "end_date",
            "reason",
            "status"
        ]

        result = [dict(zip(columns, row)) for row in rows]

        return result

    except Exception as e:
        print("Error loading leave records:", e)

        raise HTTPException(
            status_code=500,
            detail="Failed to load leave records"
        )

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()


# =========================================================
# GET SINGLE LEAVE RECORD
# HR ONLY
# =========================================================

@router.get("/{leave_id}")
def get_leave(
    leave_id: int,
    user: dict = Depends(require_hr)
):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT
                l.leave_id,
                l.employee_id,
                e.first_name || ' ' || e.last_name AS employee_name,
                l.leave_type,
                l.start_date,
                l.end_date,
                l.reason,
                l.status
            FROM "Leave" l
            JOIN "EmployeeRecords" e
                ON l.employee_id = e.employee_id
            WHERE l.leave_id = %s
        """, (leave_id,))

        row = cursor.fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Leave record not found"
            )

        columns = [
            "leave_id",
            "employee_id",
            "employee_name",
            "leave_type",
            "start_date",
            "end_date",
            "reason",
            "status"
        ]

        return dict(zip(columns, row))

    except HTTPException:
        raise

    except Exception as e:
        print(f"Error loading leave record {leave_id}:", e)

        raise HTTPException(
            status_code=500,
            detail="Failed to load leave record"
        )

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()


# =========================================================
# CREATE LEAVE REQUEST
# Employee submission
# =========================================================

@router.post("/")
def create_leave(leave: LeaveCreate):
    """
    Employee leave submission.

    This endpoint is intentionally not protected by require_admin
    because employees need to be able to submit their own leave requests.
    """

    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Check if employee exists
        cursor.execute("""
            SELECT employee_id
            FROM "EmployeeRecords"
            WHERE employee_id = %s
        """, (leave.employee_id,))

        employee = cursor.fetchone()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

        cursor.execute("""
            INSERT INTO "Leave"
            (
                employee_id,
                leave_type,
                start_date,
                end_date,
                reason,
                status
            )
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING leave_id
        """, (
            leave.employee_id,
            leave.leave_type,
            leave.start_date,
            leave.end_date,
            leave.reason,
            leave.status
        ))

        leave_id = cursor.fetchone()[0]

        conn.commit()

        return {
            "message": "Leave record created successfully",
            "leave_id": leave_id
        }

    except HTTPException:
        if conn:
            conn.rollback()
        raise

    except Exception as e:
        if conn:
            conn.rollback()

        print("Error creating leave record:", e)

        raise HTTPException(
            status_code=500,
            detail="Failed to create leave record"
        )

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()


# =========================================================
# UPDATE LEAVE
# HR ADMIN ONLY
# =========================================================

@router.put("/{leave_id}")
def update_leave(
    leave_id: int,
    leave: LeaveUpdate,
    user: dict = Depends(require_admin)
):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT leave_id
            FROM "Leave"
            WHERE leave_id = %s
        """, (leave_id,))

        existing = cursor.fetchone()

        if not existing:
            raise HTTPException(
                status_code=404,
                detail="Leave record not found"
            )

        # Check if employee exists
        cursor.execute("""
            SELECT employee_id
            FROM "EmployeeRecords"
            WHERE employee_id = %s
        """, (leave.employee_id,))

        employee = cursor.fetchone()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

        cursor.execute("""
            UPDATE "Leave"
            SET
                employee_id = %s,
                leave_type = %s,
                start_date = %s,
                end_date = %s,
                reason = %s,
                status = %s
            WHERE leave_id = %s
        """, (
            leave.employee_id,
            leave.leave_type,
            leave.start_date,
            leave.end_date,
            leave.reason,
            leave.status,
            leave_id
        ))

        conn.commit()

        return {
            "message": "Leave record updated successfully"
        }

    except HTTPException:
        if conn:
            conn.rollback()
        raise

    except Exception as e:
        if conn:
            conn.rollback()

        print(f"Error updating leave record {leave_id}:", e)

        raise HTTPException(
            status_code=500,
            detail="Failed to update leave record"
        )

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()


# =========================================================
# DELETE LEAVE
# HR ADMIN ONLY
# =========================================================

@router.delete("/{leave_id}")
def delete_leave(
    leave_id: int,
    user: dict = Depends(require_admin)
):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            DELETE FROM "Leave"
            WHERE leave_id = %s
            RETURNING leave_id
        """, (leave_id,))

        deleted = cursor.fetchone()

        if not deleted:
            raise HTTPException(
                status_code=404,
                detail="Leave record not found"
            )

        conn.commit()

        return {
            "message": "Leave record deleted successfully"
        }

    except HTTPException:
        if conn:
            conn.rollback()
        raise

    except Exception as e:
        if conn:
            conn.rollback()

        print(f"Error deleting leave record {leave_id}:", e)

        raise HTTPException(
            status_code=500,
            detail="Failed to delete leave record"
        )

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()
