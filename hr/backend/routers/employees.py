from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from datetime import date
from database import get_db_connection
from auth import current_user, require_hr, require_admin

router = APIRouter(
    prefix="/employees",
    tags=["Employees"]
)


# =========================
# Request Models
# =========================

class EmployeeCreate(BaseModel):
    userid: str | None = None
    position_id: int | None = None
    first_name: str
    last_name: str
    birth_date: date | None = None
    contact_no: str
    email: str
    address: str
    hire_date: date
    employment_status: str


class EmployeeUpdate(BaseModel):
    userid: str | None = None
    position_id: int | None = None
    first_name: str
    last_name: str
    birth_date: date | None = None
    contact_no: str
    email: str
    address: str
    hire_date: date
    employment_status: str


# =========================
# GET ALL EMPLOYEES
# HR ONLY
# =========================

@router.get("/")
def get_employees(
    user: dict = Depends(require_hr)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        cur.execute("""
            SELECT
                employee_id,
                "UserID",
                position_id,
                first_name,
                last_name,
                birth_date,
                contact_no,
                email,
                address,
                hire_date,
                employment_status
            FROM "EmployeeRecords"
            ORDER BY employee_id
        """)

        rows = cur.fetchall()

        employees = []

        for row in rows:
            employees.append({
                "employee_id": row[0],
                "userid": row[1],
                "position_id": row[2],
                "first_name": row[3],
                "last_name": row[4],
                "birth_date": row[5],
                "contact_no": row[6],
                "email": row[7],
                "address": row[8],
                "hire_date": row[9],
                "employment_status": row[10]
            })

        return employees

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        cur.close()
        conn.close()


# =========================
# GET MY EMPLOYEE RECORD
# ANY LOGGED-IN EMPLOYEE
# =========================

@router.get("/me")
def get_my_employee(
    user: dict = Depends(current_user)
):

    user_id = user.get("sub")

    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Invalid user session"
        )

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        cur.execute("""
            SELECT
                e.employee_id,
                e."UserID",
                e.position_id,
                e.first_name,
                e.last_name,
                e.birth_date,
                e.contact_no,
                e.email,
                e.address,
                e.hire_date,
                e.employment_status,
                p.position_name
            FROM "EmployeeRecords" e
            LEFT JOIN "Position" p
                ON e.position_id = p.position_id
            WHERE e."UserID" = %s
        """, (user_id,))

        row = cur.fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Employee record not found"
            )

        return {
            "employee_id": row[0],
            "userid": row[1],
            "position_id": row[2],
            "first_name": row[3],
            "last_name": row[4],
            "birth_date": row[5],
            "contact_no": row[6],
            "email": row[7],
            "address": row[8],
            "hire_date": row[9],
            "employment_status": row[10],
            "position_name": row[11]
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        cur.close()
        conn.close()


# =========================
# GET ONE EMPLOYEE
# HR ONLY
# =========================

@router.get("/{employee_id}")
def get_employee(
    employee_id: int,
    user: dict = Depends(require_hr)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        cur.execute("""
            SELECT
                employee_id,
                "UserID",
                position_id,
                first_name,
                last_name,
                birth_date,
                contact_no,
                email,
                address,
                hire_date,
                employment_status
            FROM "EmployeeRecords"
            WHERE employee_id = %s
        """, (employee_id,))

        row = cur.fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

        return {
            "employee_id": row[0],
            "userid": row[1],
            "position_id": row[2],
            "first_name": row[3],
            "last_name": row[4],
            "birth_date": row[5],
            "contact_no": row[6],
            "email": row[7],
            "address": row[8],
            "hire_date": row[9],
            "employment_status": row[10]
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        cur.close()
        conn.close()


# =========================
# CREATE EMPLOYEE
# HR ADMIN ONLY
# =========================

@router.post("/")
def create_employee(
    employee: EmployeeCreate,
    user: dict = Depends(require_admin)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:

        # ---------------------------------
        # CREATE EMPLOYEE RECORD
        # ---------------------------------
        #
        # UserID can be NULL when the employee
        # is created.
        #
        # The Superadmin can assign the
        # UserID later.
        # ---------------------------------

        cur.execute("""
            INSERT INTO "EmployeeRecords" (
                "UserID",
                position_id,
                first_name,
                last_name,
                birth_date,
                contact_no,
                email,
                address,
                hire_date,
                employment_status
            )
            VALUES (
                %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s
            )
            RETURNING employee_id
        """, (
            employee.userid,
            employee.position_id,
            employee.first_name,
            employee.last_name,
            employee.birth_date,
            employee.contact_no,
            employee.email,
            employee.address,
            employee.hire_date,
            employee.employment_status
        ))

        employee_id = cur.fetchone()[0]

        conn.commit()

        return {
            "message": "Employee created successfully",
            "employee_id": employee_id,
            "userid": employee.userid
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        cur.close()
        conn.close()


# =========================
# UPDATE EMPLOYEE
# HR ADMIN ONLY
# =========================

@router.put("/{employee_id}")
def update_employee(
    employee_id: int,
    employee: EmployeeUpdate,
    user: dict = Depends(require_admin)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:

        # ---------------------------------
        # GET CURRENT HIRE DATE
        # ---------------------------------

        cur.execute("""
            SELECT hire_date
            FROM "EmployeeRecords"
            WHERE employee_id = %s
        """, (employee_id,))

        existing_employee = cur.fetchone()

        if not existing_employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

        old_hire_date = existing_employee[0]

        # ---------------------------------
        # UPDATE EMPLOYEE
        # ---------------------------------

        cur.execute("""
            UPDATE "EmployeeRecords"
            SET
                "UserID" = %s,
                position_id = %s,
                first_name = %s,
                last_name = %s,
                birth_date = %s,
                contact_no = %s,
                email = %s,
                address = %s,
                hire_date = %s,
                employment_status = %s
            WHERE employee_id = %s
        """, (
            employee.userid,
            employee.position_id,
            employee.first_name,
            employee.last_name,
            employee.birth_date,
            employee.contact_no,
            employee.email,
            employee.address,
            employee.hire_date,
            employee.employment_status,
            employee_id
        ))

        # ---------------------------------
        # CLEAN OLD ATTENDANCE RECORDS
        # ---------------------------------
        #
        # If the new hire date is later than
        # the old hire date, attendance records
        # before the new hire date are no longer
        # valid for this employee.
        # ---------------------------------

        if (
            old_hire_date is not None
            and employee.hire_date is not None
            and employee.hire_date > old_hire_date
        ):

            cur.execute("""
                DELETE FROM "Attendance"
                WHERE employee_id = %s
                  AND date < %s
            """, (
                employee_id,
                employee.hire_date
            ))

        # ---------------------------------
        # SAVE CHANGES
        # ---------------------------------

        conn.commit()

        return {
            "message": "Employee updated successfully",
            "employee_id": employee_id
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        cur.close()
        conn.close()
