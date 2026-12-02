from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from datetime import date, time, datetime, timedelta
from zoneinfo import ZoneInfo
from database import get_db_connection
from auth import current_user, require_hr, require_admin

router = APIRouter(
    prefix="/attendance",
    tags=["Attendance"]
)


# =========================================================
# ATTENDANCE SCHEDULE
# =========================================================

OFFICIAL_START_TIME = time(8, 0)
GRACE_PERIOD_MINUTES = 15

# Regular working hours
REGULAR_WORK_HOURS = 8.0

# Unpaid meal break
MEAL_BREAK_HOURS = 1.0

# 8:00 AM + 15 minutes = 8:15 AM
# Anything after 8:15 AM is Late.


def determine_attendance_status(time_in: time | None) -> str:
    """
    Determines attendance status based on Time In.

    Rules:
    - No Time In -> Absent
    - 8:00 AM to 8:15 AM -> Present
    - After 8:15 AM -> Late
    """

    if time_in is None:
        return "Absent"

    # Remove microseconds so comparison is consistent.
    time_in = time_in.replace(microsecond=0)

    grace_end_time = (
        datetime.combine(date.today(), OFFICIAL_START_TIME)
        + timedelta(minutes=GRACE_PERIOD_MINUTES)
    ).time()

    if time_in <= grace_end_time:
        return "Present"

    return "Late"


# =========================================================
# OVERTIME CALCULATION
# =========================================================

def calculate_overtime_hours(
    time_in: time | None,
    time_out: time | None
) -> float:
    """
    Calculates overtime based on actual hours worked.

    Rules:
    - Regular work = 8 actual working hours
    - 1-hour unpaid meal break is deducted
    - Only hours beyond 8 actual working hours count as OT
    - Late arrival does NOT automatically create OT

    Examples:

    8:00 AM - 5:00 PM
    = 9 hours elapsed
    - 1 hour meal break
    = 8 hours worked
    = 0 OT

    8:00 AM - 6:00 PM
    = 10 hours elapsed
    - 1 hour meal break
    = 9 hours worked
    = 1 OT

    10:00 AM - 6:00 PM
    = 8 hours elapsed
    - 1 hour meal break
    = 7 hours worked
    = 0 OT

    10:00 AM - 7:00 PM
    = 9 hours elapsed
    - 1 hour meal break
    = 8 hours worked
    = 0 OT

    10:00 AM - 8:00 PM
    = 10 hours elapsed
    - 1 hour meal break
    = 9 hours worked
    = 1 OT
    """

    if time_in is None or time_out is None:
        return 0.0

    # Combine both times with the same date.
    start = datetime.combine(date.today(), time_in)
    end = datetime.combine(date.today(), time_out)

    # Safety for overnight time records.
    if end < start:
        end += timedelta(days=1)

    total_elapsed_hours = (
        end - start
    ).total_seconds() / 3600

    # Deduct the unpaid meal break.
    actual_work_hours = max(
        total_elapsed_hours - MEAL_BREAK_HOURS,
        0
    )

    # Only hours beyond 8 actual working hours are OT.
    overtime_hours = max(
        actual_work_hours - REGULAR_WORK_HOURS,
        0
    )

    # Round to 2 decimal places.
    return round(overtime_hours, 2)


class AttendanceCreate(BaseModel):
    employee_id: int
    date: date
    time_in: time | None = None
    time_out: time | None = None
    status: str


class AttendanceUpdate(BaseModel):
    employee_id: int
    date: date
    time_in: time | None = None
    time_out: time | None = None
    status: str


class TimeInRequest(BaseModel):
    employee_id: int


# =========================================================
# AUTOMATIC ABSENCE / ON LEAVE
# =========================================================

def mark_missing_days_absent(conn, cur):
    """
    Automatically creates attendance records for active employees.

    Rules:
    - Approved leave takes priority over Absent.
    - If an employee is on approved leave for a date,
      the attendance status becomes "On Leave".
    - Missing past dates without approved leave become "Absent".
    - Today's date is only created automatically when the
      employee is on approved leave.
    - Existing attendance records are normally preserved.
    - An automatically created Absent record can be changed
      to On Leave if an approved leave is later added.
    """

    # Get current Philippine date
    philippines_now = datetime.now(
        ZoneInfo("Asia/Manila")
    )

    today = philippines_now.date()

    # Only automatically mark missing dates as Absent
    # through yesterday.
    yesterday = today - timedelta(days=1)

    # Get active employees who have already been hired.
    cur.execute("""
        SELECT
            employee_id,
            hire_date
        FROM "EmployeeRecords"
        WHERE employment_status = 'Active'
          AND hire_date IS NOT NULL
          AND hire_date <= %s
    """, (today,))

    employees = cur.fetchall()

    for employee in employees:
        employee_id = employee[0]
        hire_date = employee[1]

        # Convert datetime to date if necessary.
        if isinstance(hire_date, datetime):
            hire_date = hire_date.date()

        # -------------------------------------------------
        # GET APPROVED LEAVES FOR THIS EMPLOYEE
        # -------------------------------------------------

        cur.execute("""
            SELECT
                start_date,
                end_date
            FROM "Leave"
            WHERE employee_id = %s
              AND status = 'Approved'
        """, (employee_id,))

        approved_leaves = cur.fetchall()

        # -------------------------------------------------
        # CHECK DATES FROM HIRE DATE THROUGH TODAY
        # -------------------------------------------------

        current_date = hire_date

        while current_date <= today:

            # Check whether this date is covered
            # by an approved leave.
            on_approved_leave = False

            for leave in approved_leaves:
                leave_start = leave[0]
                leave_end = leave[1]

                if (
                    leave_start <= current_date
                    and current_date <= leave_end
                ):
                    on_approved_leave = True
                    break

            # -------------------------------------------------
            # CHECK EXISTING ATTENDANCE
            # -------------------------------------------------

            cur.execute("""
                SELECT
                    attendance_id,
                    time_in,
                    time_out,
                    status
                FROM "Attendance"
                WHERE employee_id = %s
                  AND date = %s
                LIMIT 1
            """, (
                employee_id,
                current_date
            ))

            existing_record = cur.fetchone()

            # -------------------------------------------------
            # APPROVED LEAVE
            # -------------------------------------------------

            if on_approved_leave:

                if existing_record:

                    attendance_id = existing_record[0]
                    time_in = existing_record[1]
                    time_out = existing_record[2]
                    status = existing_record[3]

                    # If the record was automatically marked
                    # Absent and has no time in/out, change it
                    # to On Leave.
                    if (
                        status == "Absent"
                        and time_in is None
                        and time_out is None
                    ):
                        cur.execute("""
                            UPDATE "Attendance"
                            SET status = 'On Leave'
                            WHERE attendance_id = %s
                        """, (attendance_id,))

                else:

                    # Create an On Leave record.
                    cur.execute("""
                        INSERT INTO "Attendance" (
                            employee_id,
                            date,
                            time_in,
                            time_out,
                            status
                        )
                        VALUES (%s, %s, %s, %s, %s)
                    """, (
                        employee_id,
                        current_date,
                        None,
                        None,
                        "On Leave"
                    ))

            # -------------------------------------------------
            # NORMAL ABSENCE
            # -------------------------------------------------

            elif current_date <= yesterday:

                # Only create Absent if there is no
                # attendance record.
                if not existing_record:

                    cur.execute("""
                        INSERT INTO "Attendance" (
                            employee_id,
                            date,
                            time_in,
                            time_out,
                            status
                        )
                        VALUES (%s, %s, %s, %s, %s)
                    """, (
                        employee_id,
                        current_date,
                        None,
                        None,
                        "Absent"
                    ))

            # Move to the next date.
            current_date += timedelta(days=1)


# =========================================================
# GET ALL ATTENDANCE
# HR ONLY
# =========================================================

@router.get("/")
def get_attendance(
    user: dict = Depends(require_hr)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        # Automatically create/update attendance records
        # based on approved leave and missing attendance.
        mark_missing_days_absent(conn, cur)

        # Save automatically created/updated records.
        conn.commit()

        cur.execute("""
            SELECT
                a.attendance_id,
                a.employee_id,
                e.first_name,
                e.last_name,
                a.date,
                a.time_in,
                a.time_out,
                a.status
            FROM "Attendance" a
            JOIN "EmployeeRecords" e
                ON a.employee_id = e.employee_id
            ORDER BY a.date DESC, a.attendance_id DESC
        """)

        rows = cur.fetchall()

        attendance = []

        for row in rows:

            overtime_hours = calculate_overtime_hours(
                row[5],
                row[6]
            )

            attendance.append({
                "attendance_id": row[0],
                "employee_id": row[1],
                "employee_name": f"{row[2]} {row[3]}",
                "date": row[4],
                "time_in": row[5],
                "time_out": row[6],
                "status": row[7],
                "overtime_hours": overtime_hours
            })

        return attendance

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        cur.close()
        conn.close()


# =========================================================
# GET MY ATTENDANCE
# ANY LOGGED-IN EMPLOYEE
# =========================================================

@router.get("/me")
def get_my_attendance(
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
        # Find the employee record belonging to
        # the currently logged-in user.
        cur.execute("""
            SELECT employee_id
            FROM "EmployeeRecords"
            WHERE "UserID" = %s
        """, (user_id,))

        employee = cur.fetchone()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee record not found"
            )

        employee_id = employee[0]

        # Keep the automatic attendance rules active
        # so the employee sees current attendance status.
        mark_missing_days_absent(conn, cur)

        conn.commit()

        # Get only this employee's attendance records.
        cur.execute("""
            SELECT
                a.attendance_id,
                a.employee_id,
                e.first_name,
                e.last_name,
                a.date,
                a.time_in,
                a.time_out,
                a.status
            FROM "Attendance" a
            JOIN "EmployeeRecords" e
                ON a.employee_id = e.employee_id
            WHERE a.employee_id = %s
            ORDER BY a.date DESC, a.attendance_id DESC
        """, (employee_id,))

        rows = cur.fetchall()

        attendance = []

        for row in rows:

            overtime_hours = calculate_overtime_hours(
                row[5],
                row[6]
            )

            attendance.append({
                "attendance_id": row[0],
                "employee_id": row[1],
                "employee_name": f"{row[2]} {row[3]}",
                "date": row[4],
                "time_in": row[5],
                "time_out": row[6],
                "status": row[7],
                "overtime_hours": overtime_hours
            })

        return attendance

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


# =========================================================
# GET ONE ATTENDANCE RECORD
# HR ONLY
# =========================================================

@router.get("/{attendance_id}")
def get_attendance_record(
    attendance_id: int,
    user: dict = Depends(require_hr)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        cur.execute("""
            SELECT
                a.attendance_id,
                a.employee_id,
                e.first_name,
                e.last_name,
                a.date,
                a.time_in,
                a.time_out,
                a.status
            FROM "Attendance" a
            JOIN "EmployeeRecords" e
                ON a.employee_id = e.employee_id
            WHERE a.attendance_id = %s
        """, (attendance_id,))

        row = cur.fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Attendance record not found"
            )

        overtime_hours = calculate_overtime_hours(
            row[5],
            row[6]
        )

        return {
            "attendance_id": row[0],
            "employee_id": row[1],
            "employee_name": f"{row[2]} {row[3]}",
            "date": row[4],
            "time_in": row[5],
            "time_out": row[6],
            "status": row[7],
            "overtime_hours": overtime_hours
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


# =========================================================
# EMPLOYEE TIME IN
# =========================================================
# Kept available for the employee dashboard.
# =========================================================

@router.post("/time-in")
def employee_time_in(request: TimeInRequest):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        # Check if employee exists
        cur.execute("""
            SELECT employee_id
            FROM "EmployeeRecords"
            WHERE employee_id = %s
        """, (request.employee_id,))

        employee = cur.fetchone()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

        # Get current Philippine date and time
        philippines_now = datetime.now(
            ZoneInfo("Asia/Manila")
        )

        today = philippines_now.date()

        current_time = philippines_now.time().replace(
            microsecond=0
        )

        # -------------------------------------------------
        # CHECK APPROVED LEAVE
        # -------------------------------------------------

        cur.execute("""
            SELECT leave_id
            FROM "Leave"
            WHERE employee_id = %s
              AND status = 'Approved'
              AND start_date <= %s
              AND end_date >= %s
            LIMIT 1
        """, (
            request.employee_id,
            today,
            today
        ))

        approved_leave = cur.fetchone()

        if approved_leave:
            raise HTTPException(
                status_code=400,
                detail="You are on approved leave today and cannot Time In."
            )

        # -------------------------------------------------
        # DETERMINE ATTENDANCE STATUS
        # -------------------------------------------------

        attendance_status = determine_attendance_status(
            current_time
        )

        # -------------------------------------------------
        # CHECK EXISTING ATTENDANCE
        # -------------------------------------------------

        cur.execute("""
            SELECT
                attendance_id,
                time_in,
                time_out,
                status
            FROM "Attendance"
            WHERE employee_id = %s
              AND date = %s
            ORDER BY attendance_id ASC
            LIMIT 1
        """, (
            request.employee_id,
            today
        ))

        existing_record = cur.fetchone()

        if existing_record:

            # Already timed in
            if existing_record[1]:
                raise HTTPException(
                    status_code=400,
                    detail="You have already timed in today."
                )

            # If the existing record is On Leave,
            # do not allow Time In.
            if existing_record[3] == "On Leave":
                raise HTTPException(
                    status_code=400,
                    detail="You are on approved leave today and cannot Time In."
                )

            # If a record exists but has no time in,
            # update that record.
            cur.execute("""
                UPDATE "Attendance"
                SET
                    time_in = %s,
                    status = %s
                WHERE attendance_id = %s
            """, (
                current_time,
                attendance_status,
                existing_record[0]
            ))

            attendance_id = existing_record[0]

        else:

            # Create today's attendance record
            cur.execute("""
                INSERT INTO "Attendance" (
                    employee_id,
                    date,
                    time_in,
                    time_out,
                    status
                )
                VALUES (%s, %s, %s, %s, %s)
                RETURNING attendance_id
            """, (
                request.employee_id,
                today,
                current_time,
                None,
                attendance_status
            ))

            attendance_id = cur.fetchone()[0]

        conn.commit()

        return {
            "message": "Time In recorded successfully",
            "attendance_id": attendance_id,
            "date": today,
            "time_in": current_time,
            "status": attendance_status,
            "overtime_hours": 0.0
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


# =========================================================
# EMPLOYEE TIME OUT
# =========================================================

@router.put("/time-out/{attendance_id}")
def employee_time_out(attendance_id: int):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        # Get current Philippine time
        philippines_now = datetime.now(
            ZoneInfo("Asia/Manila")
        )

        current_time = philippines_now.time().replace(
            microsecond=0
        )

        # Check attendance record
        cur.execute("""
            SELECT
                attendance_id,
                employee_id,
                date,
                time_in,
                time_out,
                status
            FROM "Attendance"
            WHERE attendance_id = %s
        """, (attendance_id,))

        record = cur.fetchone()

        if not record:
            raise HTTPException(
                status_code=404,
                detail="Attendance record not found"
            )

        # Employee must Time In first
        if not record[3]:
            raise HTTPException(
                status_code=400,
                detail="You need to Time In first."
            )

        # Prevent multiple Time Outs
        if record[4]:
            raise HTTPException(
                status_code=400,
                detail="You have already timed out today."
            )

        # Prevent Time Out on a leave record
        if record[5] == "On Leave":
            raise HTTPException(
                status_code=400,
                detail="You are on approved leave and cannot Time Out."
            )

        # Calculate overtime using the newly recorded Time Out.
        overtime_hours = calculate_overtime_hours(
            record[3],
            current_time
        )

        # Update Time Out
        cur.execute("""
            UPDATE "Attendance"
            SET time_out = %s
            WHERE attendance_id = %s
        """, (
            current_time,
            attendance_id
        ))

        conn.commit()

        return {
            "message": "Time Out recorded successfully",
            "attendance_id": attendance_id,
            "time_out": current_time,
            "overtime_hours": overtime_hours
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


# =========================================================
# CREATE ATTENDANCE
# HR ADMIN ONLY
# =========================================================

@router.post("/")
def create_attendance(
    attendance: AttendanceCreate,
    user: dict = Depends(require_admin)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        # Check if employee exists
        cur.execute("""
            SELECT employee_id
            FROM "EmployeeRecords"
            WHERE employee_id = %s
        """, (attendance.employee_id,))

        employee = cur.fetchone()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

        # Check if an attendance record already exists
        # for this employee on this date.
        cur.execute("""
            SELECT attendance_id
            FROM "Attendance"
            WHERE employee_id = %s
              AND date = %s
            LIMIT 1
        """, (
            attendance.employee_id,
            attendance.date
        ))

        existing_record = cur.fetchone()

        if existing_record:
            raise HTTPException(
                status_code=400,
                detail="Attendance record already exists for this employee on this date."
            )

        # Determine status automatically if Time In exists.
        # Leave/On Leave/Absent can still be manually selected
        # when there is no Time In.
        if attendance.time_in is not None:
            attendance_status = determine_attendance_status(
                attendance.time_in
            )
        else:
            attendance_status = attendance.status

        # Calculate overtime.
        overtime_hours = calculate_overtime_hours(
            attendance.time_in,
            attendance.time_out
        )

        # Create attendance record
        cur.execute("""
            INSERT INTO "Attendance" (
                employee_id,
                date,
                time_in,
                time_out,
                status
            )
            VALUES (%s, %s, %s, %s, %s)
            RETURNING attendance_id
        """, (
            attendance.employee_id,
            attendance.date,
            attendance.time_in,
            attendance.time_out,
            attendance_status
        ))

        attendance_id = cur.fetchone()[0]

        conn.commit()

        return {
            "message": "Attendance created successfully",
            "attendance_id": attendance_id,
            "status": attendance_status,
            "overtime_hours": overtime_hours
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


# =========================================================
# UPDATE ATTENDANCE
# HR ADMIN ONLY
# =========================================================

@router.put("/{attendance_id}")
def update_attendance(
    attendance_id: int,
    attendance: AttendanceUpdate,
    user: dict = Depends(require_admin)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        # Check if the attendance record exists
        cur.execute("""
            SELECT attendance_id
            FROM "Attendance"
            WHERE attendance_id = %s
        """, (attendance_id,))

        existing_attendance = cur.fetchone()

        if not existing_attendance:
            raise HTTPException(
                status_code=404,
                detail="Attendance record not found"
            )

        # Check if the employee exists
        cur.execute("""
            SELECT employee_id
            FROM "EmployeeRecords"
            WHERE employee_id = %s
        """, (attendance.employee_id,))

        employee = cur.fetchone()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

        # Check if another attendance record already
        # exists for the same employee and date.
        # Exclude the record currently being updated.
        cur.execute("""
            SELECT attendance_id
            FROM "Attendance"
            WHERE employee_id = %s
              AND date = %s
              AND attendance_id != %s
            LIMIT 1
        """, (
            attendance.employee_id,
            attendance.date,
            attendance_id
        ))

        duplicate_record = cur.fetchone()

        if duplicate_record:
            raise HTTPException(
                status_code=400,
                detail="Another attendance record already exists for this employee on this date."
            )

        # Determine status automatically when Time In exists.
        # If there is no Time In, preserve the status supplied
        # by the Admin for cases such as Absent or On Leave.
        if attendance.time_in is not None:
            attendance_status = determine_attendance_status(
                attendance.time_in
            )
        else:
            attendance_status = attendance.status

        # Calculate overtime.
        overtime_hours = calculate_overtime_hours(
            attendance.time_in,
            attendance.time_out
        )

        # Update attendance
        cur.execute("""
            UPDATE "Attendance"
            SET
                employee_id = %s,
                date = %s,
                time_in = %s,
                time_out = %s,
                status = %s
            WHERE attendance_id = %s
        """, (
            attendance.employee_id,
            attendance.date,
            attendance.time_in,
            attendance.time_out,
            attendance_status,
            attendance_id
        ))

        conn.commit()

        return {
            "message": "Attendance updated successfully",
            "attendance_id": attendance_id,
            "status": attendance_status,
            "overtime_hours": overtime_hours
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


# =========================================================
# DELETE ATTENDANCE
# HR ADMIN ONLY
# =========================================================

@router.delete("/{attendance_id}")
def delete_attendance(
    attendance_id: int,
    user: dict = Depends(require_admin)
):

    conn = get_db_connection()
    cur = conn.cursor()

    try:
        cur.execute("""
            DELETE FROM "Attendance"
            WHERE attendance_id = %s
        """, (attendance_id,))

        if cur.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Attendance record not found"
            )

        conn.commit()

        return {
            "message": "Attendance deleted successfully",
            "attendance_id": attendance_id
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
