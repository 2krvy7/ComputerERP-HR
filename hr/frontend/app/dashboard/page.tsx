"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import HRISSidebar from "@/components/HRISSidebar";
import "./dashboard.css";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

type Employee = {
  employee_id: number;
  first_name: string;
  last_name: string;
  position_id?: number;
  position_name?: string;
  employment_status: string;
  hire_date?: string;
};

type Position = {
  position_id: number;
  position_name: string;
};

type Applicant = {
  applicant_id: number;
  first_name: string;
  last_name: string;
  status: string;
};

type Recruitment = {
  recruitment_id: number;
  applicant_id: number;
  recruitment_status: string;
};

type Attendance = {
  attendance_id: number;
  employee_id: number;
  date: string;
  status: string;
};

type Leave = {
  leave_id: number;
  employee_id: number;
  employee_name?: string;
  leave_type: string;
  status: string;
};

type Payroll = {
  payroll_id: number;
  employee_id: number;
  employee_name?: string;
  gross_salary: number;
  net_salary: number;
  payroll_status: string;
  pay_period: string;
};

export default function Dashboard() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [recruitments, setRecruitments] = useState<Recruitment[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [payroll, setPayroll] = useState<Payroll[]>([]);
  const [loading, setLoading] = useState(true);

  // Prevent multiple fetch requests from running at the same time
  const [isFetching, setIsFetching] = useState(false);

  // Date is stored in state so it is not calculated during prerender
  const [currentDate, setCurrentDate] = useState("");
  const [today, setToday] = useState("");

  // =========================
  // PAYROLL SUMMARY
  // =========================

  const [showPayrollCalendar, setShowPayrollCalendar] =
    useState(false);

  const [payrollStartDate, setPayrollStartDate] = useState("");
  const [payrollEndDate, setPayrollEndDate] = useState("");

  const [appliedPayrollStartDate, setAppliedPayrollStartDate] =
    useState("");

  const [appliedPayrollEndDate, setAppliedPayrollEndDate] =
    useState("");

  const [selectingEndDate, setSelectingEndDate] =
    useState(false);

  const [calendarMonth, setCalendarMonth] =
    useState("");

  useEffect(() => {
    // =========================
    // CURRENT DATE
    // =========================

    const now = new Date();

    setCurrentDate(
      now.toLocaleDateString("en-PH", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "Asia/Manila",
      })
    );

    setToday(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
      }).format(now)
    );

    // =========================
    // INITIAL DATA LOAD
    // =========================

    fetchDashboardData(true);
  }, []);

  // =========================
  // FETCH DASHBOARD DATA
  // =========================

  const fetchDashboardData = async (showLoading = false) => {
    if (isFetching) {
      return;
    }

    try {
      setIsFetching(true);

      if (showLoading) {
        setLoading(true);
      }

      const results = await Promise.allSettled([
        fetch(`${API}/employees/`, {
          cache: "no-store",
        }),

        fetch(`${API}/positions/`, {
          cache: "no-store",
        }),

        fetch(`${API}/applicants/`, {
          cache: "no-store",
        }),

        fetch(`${API}/recruitment/`, {
          cache: "no-store",
        }),

        fetch(`${API}/attendance/?_=${Date.now()}`, {
          cache: "no-store",
        }),

        fetch(`${API}/leave/`, {
          cache: "no-store",
        }),

        fetch(`${API}/payroll/?_=${Date.now()}`, {
          cache: "no-store",
        }),
      ]);

      // =========================
      // EMPLOYEES
      // =========================

      if (results[0].status === "fulfilled") {
        if (results[0].value.ok) {
          const data = await results[0].value.json();
          setEmployees(Array.isArray(data) ? data : []);
        } else {
          console.error(
            "Employees API error:",
            results[0].value.status
          );
        }
      } else {
        console.error(
          "Employees fetch failed:",
          results[0].reason
        );
      }

      // =========================
      // POSITIONS
      // =========================

      if (results[1].status === "fulfilled") {
        if (results[1].value.ok) {
          const data = await results[1].value.json();
          setPositions(Array.isArray(data) ? data : []);
        } else {
          console.error(
            "Positions API error:",
            results[1].value.status
          );
        }
      } else {
        console.error(
          "Positions fetch failed:",
          results[1].reason
        );
      }

      // =========================
      // APPLICANTS
      // =========================

      if (results[2].status === "fulfilled") {
        if (results[2].value.ok) {
          const data = await results[2].value.json();
          setApplicants(Array.isArray(data) ? data : []);
        } else {
          console.error(
            "Applicants API error:",
            results[2].value.status
          );
        }
      } else {
        console.error(
          "Applicants fetch failed:",
          results[2].reason
        );
      }

      // =========================
      // RECRUITMENT
      // =========================

      if (results[3].status === "fulfilled") {
        if (results[3].value.ok) {
          const data = await results[3].value.json();
          setRecruitments(Array.isArray(data) ? data : []);
        } else {
          console.error(
            "Recruitment API error:",
            results[3].value.status
          );
        }
      } else {
        console.error(
          "Recruitment fetch failed:",
          results[3].reason
        );
      }

      // =========================
      // ATTENDANCE
      // =========================

      if (results[4].status === "fulfilled") {
        if (results[4].value.ok) {
          const data = await results[4].value.json();
          setAttendance(Array.isArray(data) ? data : []);
        } else {
          console.error(
            "Attendance API error:",
            results[4].value.status
          );
        }
      } else {
        console.error(
          "Attendance fetch failed:",
          results[4].reason
        );
      }

      // =========================
      // LEAVE
      // =========================

      if (results[5].status === "fulfilled") {
        if (results[5].value.ok) {
          const data = await results[5].value.json();
          setLeaves(Array.isArray(data) ? data : []);
        } else {
          console.error(
            "Leave API error:",
            results[5].value.status
          );
        }
      } else {
        console.error(
          "Leave fetch failed:",
          results[5].reason
        );
      }

      // =========================
      // PAYROLL
      // =========================

      if (results[6].status === "fulfilled") {
        if (results[6].value.ok) {
          const data = await results[6].value.json();

          console.log(
            "Dashboard payroll data:",
            data
          );

          const payrollData = Array.isArray(data)
            ? data
            : [];

          setPayroll(payrollData);

          // Set initial range from latest payroll period
          if (payrollData.length > 0) {
            const sortedPayroll = [...payrollData].sort(
              (a, b) => {
                const endA =
                  getPayPeriodEndDate(
                    a.pay_period
                  );

                const endB =
                  getPayPeriodEndDate(
                    b.pay_period
                  );

                if (endB !== endA) {
                  return endB - endA;
                }

                return (
                  b.payroll_id -
                  a.payroll_id
                );
              }
            );

            const latestPeriod =
              sortedPayroll[0]?.pay_period;

            if (latestPeriod) {
              const start =
                getPayPeriodStartDate(
                  latestPeriod
                );

              const end =
                getPayPeriodEndDate(
                  latestPeriod
                );

              if (start && end) {
                const latestStartDate =
                  new Date(start);

                const latestEndDate =
                  new Date(end);

                // Default to the actual
                // latest payroll period.
                const startDate =
                  formatDateForInput(
                    latestStartDate
                  );

                const endDate =
                  formatDateForInput(
                    latestEndDate
                  );

                setPayrollStartDate(
                  (current) =>
                    current || startDate
                );

                setPayrollEndDate(
                  (current) =>
                    current || endDate
                );

                setAppliedPayrollStartDate(
                  (current) =>
                    current || startDate
                );

                setAppliedPayrollEndDate(
                  (current) =>
                    current || endDate
                );

                setCalendarMonth(
                  `${latestStartDate.getFullYear()}-${String(
                    latestStartDate.getMonth() + 1
                  ).padStart(2, "0")}`
                );
              }
            }
          }
        } else {
          console.error(
            "Payroll API error:",
            results[6].value.status
          );
        }
      } else {
        console.error(
          "Payroll fetch failed:",
          results[6].reason
        );
      }
    } catch (error) {
      console.error(
        "Error loading dashboard:",
        error
      );
    } finally {
      setIsFetching(false);

      if (showLoading) {
        setLoading(false);
      }
    }
  };

  // =========================
  // PAY PERIOD DATE HELPERS
  // =========================

  const getPayPeriodEndDate = (
    payPeriod: string
  ) => {
    if (!payPeriod) return 0;

    const match = payPeriod.match(
      /^([A-Za-z]+)\s+\d{1,2}-(\d{1,2}),\s*(\d{4})$/
    );

    if (!match) return 0;

    const monthName = match[1];
    const endDay = Number(match[2]);
    const year = Number(match[3]);

    const monthIndex = new Date(
      `${monthName} 1, ${year}`
    ).getMonth();

    if (isNaN(monthIndex)) return 0;

    return new Date(
      year,
      monthIndex,
      endDay
    ).getTime();
  };

  const getPayPeriodStartDate = (
    payPeriod: string
  ) => {
    if (!payPeriod) return 0;

    const match = payPeriod.match(
      /^([A-Za-z]+)\s+(\d{1,2})-(\d{1,2}),\s*(\d{4})$/
    );

    if (!match) return 0;

    const monthName = match[1];
    const startDay = Number(match[2]);
    const year = Number(match[4]);

    const monthIndex = new Date(
      `${monthName} 1, ${year}`
    ).getMonth();

    if (isNaN(monthIndex)) return 0;

    return new Date(
      year,
      monthIndex,
      startDay
    ).getTime();
  };

  const formatDateForInput = (
    date: Date
  ) => {
    const year = date.getFullYear();

    const month = String(
      date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
      date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const formatDateForDisplay = (
    dateString: string
  ) => {
    if (!dateString) return "";

    const [year, month, day] =
      dateString.split("-").map(Number);

    if (!year || !month || !day) {
      return dateString;
    }

    return new Date(
      year,
      month - 1,
      day
    ).toLocaleDateString("en-PH", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  // =========================
  // CALENDAR HELPERS
  // =========================

  const getCalendarDate = () => {
    if (!calendarMonth) {
      return new Date();
    }

    const [year, month] =
      calendarMonth.split("-").map(Number);

    return new Date(
      year,
      month - 1,
      1
    );
  };

  const getCalendarDays = () => {
    const date = getCalendarDate();

    const year = date.getFullYear();
    const month = date.getMonth();

    const firstDay =
      new Date(
        year,
        month,
        1
      ).getDay();

    const daysInMonth =
      new Date(
        year,
        month + 1,
        0
      ).getDate();

    const days: (string | null)[] = [];

    for (
      let i = 0;
      i < firstDay;
      i++
    ) {
      days.push(null);
    }

    for (
      let day = 1;
      day <= daysInMonth;
      day++
    ) {
      days.push(
        formatDateForInput(
          new Date(
            year,
            month,
            day
          )
        )
      );
    }

    return days;
  };

  const changeCalendarMonth = (
    amount: number
  ) => {
    const date =
      getCalendarDate();

    date.setMonth(
      date.getMonth() + amount
    );

    setCalendarMonth(
      `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`
    );
  };

  const openPayrollCalendar = () => {
    if (payrollStartDate) {
      setCalendarMonth(
        payrollStartDate.substring(
          0,
          7
        )
      );
    } else {
      const now = new Date();

      setCalendarMonth(
        `${now.getFullYear()}-${String(
          now.getMonth() + 1
        ).padStart(2, "0")}`
      );
    }

    setSelectingEndDate(false);
    setShowPayrollCalendar(true);
  };

  // =========================
  // MANUAL DATE SELECTION
  // =========================

  const handlePayrollDateClick = (
    date: string
  ) => {
    // First click = start date
    if (!selectingEndDate) {
      setPayrollStartDate(date);
      setPayrollEndDate("");
      setSelectingEndDate(true);
      return;
    }

    // If the second date is earlier,
    // make it the new start date.
    if (date < payrollStartDate) {
      setPayrollStartDate(date);
      setPayrollEndDate("");
      return;
    }

    // Second click = end date
    setPayrollEndDate(date);
    setSelectingEndDate(false);
  };

  const applyPayrollCalendar = () => {
    if (
      !payrollStartDate ||
      !payrollEndDate
    ) {
      alert(
        "Please select a start date and end date."
      );
      return;
    }

    if (
      payrollStartDate >
      payrollEndDate
    ) {
      alert(
        "The end date cannot be before the start date."
      );
      return;
    }

    setAppliedPayrollStartDate(
      payrollStartDate
    );

    setAppliedPayrollEndDate(
      payrollEndDate
    );

    setShowPayrollCalendar(false);
    setSelectingEndDate(false);
  };

  const cancelPayrollCalendar = () => {
    setShowPayrollCalendar(false);
    setSelectingEndDate(false);
  };

  const getCalendarTitle = () => {
    const date =
      getCalendarDate();

    return date.toLocaleDateString(
      "en-US",
      {
        month: "long",
        year: "numeric",
      }
    );
  };

  const getPayrollCalendarSelectionText = () => {
    if (
      payrollStartDate &&
      payrollEndDate
    ) {
      return `${formatDateForDisplay(
        payrollStartDate
      )} - ${formatDateForDisplay(
        payrollEndDate
      )}`;
    }

    if (payrollStartDate) {
      return `${formatDateForDisplay(
        payrollStartDate
      )} - Select end date`;
    }

    return "Select a start date and end date";
  };

  // =========================
  // PAYROLL PERIOD TYPE
  // =========================

  const getPayrollPeriodType = (
    startDate: string,
    endDate: string
  ) => {
    if (
      !startDate ||
      !endDate
    ) {
      return "Select a payroll period";
    }

    const start =
      new Date(
        `${startDate}T00:00:00`
      );

    const end =
      new Date(
        `${endDate}T00:00:00`
      );

    const sameYear =
      start.getFullYear() ===
      end.getFullYear();

    const sameMonth =
      sameYear &&
      start.getMonth() ===
        end.getMonth();

    const lastDayOfStartMonth =
      new Date(
        start.getFullYear(),
        start.getMonth() + 1,
        0
      ).getDate();

    // 1-15
    if (
      start.getDate() === 1 &&
      end.getDate() === 15 &&
      sameMonth
    ) {
      return "Semi-Monthly";
    }

    // 16-end of month
    if (
      start.getDate() === 16 &&
      end.getDate() ===
        lastDayOfStartMonth &&
      sameMonth
    ) {
      return "Semi-Monthly";
    }

    // Complete month
    if (
      start.getDate() === 1 &&
      end.getDate() ===
        lastDayOfStartMonth &&
      sameMonth
    ) {
      return "Monthly";
    }

    // Complete year
    if (
      start.getMonth() === 0 &&
      start.getDate() === 1 &&
      end.getMonth() === 11 &&
      end.getDate() === 31 &&
      sameYear
    ) {
      return "Yearly";
    }

    return "Custom";
  };

  // =========================
  // PAYROLL SUMMARY LABEL
  // =========================

  const payrollSummaryLabel =
    appliedPayrollStartDate &&
    appliedPayrollEndDate
      ? `${getPayrollPeriodType(
          appliedPayrollStartDate,
          appliedPayrollEndDate
        )}: ${formatDateForDisplay(
          appliedPayrollStartDate
        )} - ${formatDateForDisplay(
          appliedPayrollEndDate
        )}`
      : "Select a payroll period";

  // =========================
  // POSITION NAME
  // =========================

  const getPositionName = (
    positionId?: number
  ) => {
    if (!positionId) {
      return "No Position";
    }

    const position =
      positions.find(
        (item) =>
          item.position_id ===
          positionId
      );

    return (
      position?.position_name ||
      `Position ${positionId}`
    );
  };

  // =========================
  // EMPLOYEE SUMMARY
  // =========================

  const totalEmployees =
    employees.filter(
      (employee) =>
        employee.employment_status?.toLowerCase() !==
        "archived"
    ).length;

  const activeEmployees =
    employees.filter(
      (employee) =>
        employee.employment_status?.toLowerCase() ===
        "active"
    ).length;

  // =========================
  // APPLICANTS
  // =========================

  const pendingApplicants =
    recruitments.filter(
      (item) =>
        item.recruitment_status?.toLowerCase() !==
        "hired"
    ).length;

  // =========================
  // TODAY'S ATTENDANCE
  // =========================

  const todayAttendance =
    attendance.filter(
      (item) => {
        const attendanceDate =
          String(item.date).substring(
            0,
            10
          );

        return (
          attendanceDate === today
        );
      }
    );

  const presentToday =
    todayAttendance.filter(
      (item) =>
        item.status?.toLowerCase() ===
        "present"
    ).length;

  const lateToday =
    todayAttendance.filter(
      (item) =>
        item.status?.toLowerCase() ===
        "late"
    ).length;

  const absentToday =
    todayAttendance.filter(
      (item) =>
        item.status?.toLowerCase() ===
        "absent"
    ).length;

  const leaveToday =
    todayAttendance.filter(
      (item) =>
        item.status?.toLowerCase() ===
        "leave"
    ).length;

  // =========================
  // PENDING LEAVE
  // =========================

  const pendingLeave =
    leaves.filter(
      (item) =>
        item.status?.toLowerCase() ===
        "pending"
    ).length;

  // =========================
  // RECENT EMPLOYEES
  // =========================

  const recentEmployees =
    [...employees]
      .filter(
        (employee) =>
          employee.employment_status?.toLowerCase() !==
          "archived"
      )
      .sort((a, b) => {
        const dateA =
          a.hire_date
            ? new Date(
                a.hire_date
              ).getTime()
            : 0;

        const dateB =
          b.hire_date
            ? new Date(
                b.hire_date
              ).getTime()
            : 0;

        if (dateB !== dateA) {
          return dateB - dateA;
        }

        return (
          b.employee_id -
          a.employee_id
        );
      });

  // =========================
  // PAYROLL
  // =========================

  const filteredPayroll =
    payroll.filter((item) => {
      const startDate =
        getPayPeriodStartDate(
          item.pay_period
        );

      const endDate =
        getPayPeriodEndDate(
          item.pay_period
        );

      if (
        !startDate ||
        !endDate ||
        !appliedPayrollStartDate ||
        !appliedPayrollEndDate
      ) {
        return false;
      }

      const selectedStart =
        new Date(
          `${appliedPayrollStartDate}T00:00:00`
        ).getTime();

      const selectedEnd =
        new Date(
          `${appliedPayrollEndDate}T23:59:59`
        ).getTime();

      if (
        !selectedStart ||
        !selectedEnd
      ) {
        return false;
      }

      // Include payroll if its pay period
      // overlaps the selected date range.
      return (
        endDate >= selectedStart &&
        startDate <= selectedEnd
      );
    });

  const displayedPayroll =
    filteredPayroll;

  const totalPayroll =
    displayedPayroll.reduce(
      (total, item) =>
        total +
        Number(
          item.net_salary || 0
        ),
      0
    );

  const recentPayroll =
    [...displayedPayroll]
      .sort((a, b) => {
        const dateDifference =
          getPayPeriodEndDate(
            b.pay_period
          ) -
          getPayPeriodEndDate(
            a.pay_period
          );

        if (
          dateDifference !== 0
        ) {
          return dateDifference;
        }

        return (
          b.payroll_id -
          a.payroll_id
        );
      })
      .slice(0, 4);

  // =========================
  // RECENT LEAVE REQUESTS
  // =========================

  const recentLeaves =
    [...leaves]
      .sort(
        (a, b) =>
          b.leave_id -
          a.leave_id
      )
      .slice(0, 3);

  // =========================
  // AVATAR
  // =========================

  const getInitials = (
    firstName: string,
    lastName: string
  ) => {
    return `${firstName?.charAt(0) || ""}${
      lastName?.charAt(0) || ""
    }`.toUpperCase();
  };

  // =========================
  // STATUS CLASS
  // =========================

  const getStatusClass = (
    status: string
  ) => {
    const value =
      status?.toLowerCase();

    if (value === "active")
      return "active";

    if (
      value === "on leave" ||
      value === "leave"
    )
      return "leave";

    if (value === "pending")
      return "pending";

    if (value === "approved")
      return "approved";

    if (value === "rejected")
      return "rejected";

    if (value === "paid")
      return "paid";

    if (value === "processed")
      return "processed";

    return "pending";
  };

  return (
    <div className="employees-page">

      {/* =========================
          SHARED HRIS SIDEBAR
      ========================= */}

      <HRISSidebar />

      {/* =========================
          MAIN CONTENT
      ========================= */}

      <main className="main-content">

        {/* HEADER */}

        <div className="page-header">

          <div>
            <h1>
              Dashboard
            </h1>

            <p>
              Welcome back! Here's your HR overview.
            </p>
          </div>

          <div className="date">
            {currentDate}
          </div>

        </div>

        {/* =========================
            SUMMARY CARDS
        ========================= */}

        <div className="stats-grid">

          <Link
            href="/employees"
            className="stat-card stat-card-link"
          >
            <div className="stat-title">
              TOTAL EMPLOYEES
            </div>

            <div className="stat-number">
              {loading
                ? "..."
                : totalEmployees}
            </div>

            <div className="stat-description">
              {activeEmployees} active employees
            </div>
          </Link>

          <Link
            href="/recruitment"
            className="stat-card stat-card-link"
          >
            <div className="stat-title">
              PENDING APPLICANTS
            </div>

            <div className="stat-number">
              {loading
                ? "..."
                : pendingApplicants}
            </div>

            <div className="stat-description">
              Applications to review
            </div>
          </Link>

          <Link
            href="/attendance"
            className="stat-card stat-card-link"
          >
            <div className="stat-title">
              TODAY'S ATTENDANCE
            </div>

            <div className="stat-number">
              {loading
                ? "..."
                : presentToday}
            </div>

            <div className="stat-description">
              Present today
            </div>
          </Link>

          <Link
            href="/leave"
            className="stat-card stat-card-link"
          >
            <div className="stat-title">
              PENDING LEAVE
            </div>

            <div className="stat-number">
              {loading
                ? "..."
                : pendingLeave}
            </div>

            <div className="stat-description">
              Requests awaiting approval
            </div>
          </Link>

        </div>

        {/* =========================
            MIDDLE SECTION
        ========================= */}

        <div className="dashboard-grid">

          {/* RECENT EMPLOYEES */}

          <div className="employee-card">

            <div className="card-header">

              <div>
                <h2>
                  Recent Employees
                </h2>

                <p>
                  Recently added employees
                </p>
              </div>

              <Link
                href="/employees"
                className="view-link"
              >
                View all →
              </Link>

            </div>

            <div
              className="table-wrapper"
              style={{
                maxHeight: "320px",
                overflowY: "auto",
                paddingBottom: "10px",
                boxSizing: "border-box",
              }}
            >

              <table>

                <thead>
                  <tr>
                    <th>
                      EMPLOYEE
                    </th>

                    <th>
                      POSITION
                    </th>

                    <th>
                      STATUS
                    </th>
                  </tr>
                </thead>

                <tbody>

                  {recentEmployees.length ===
                  0 ? (

                    <tr>
                      <td colSpan={3}>
                        No employees found.
                      </td>
                    </tr>

                  ) : (

                    recentEmployees.map(
                      (employee) => (

                        <tr
                          key={
                            employee.employee_id
                          }
                        >

                          <td>

                            <div className="employee-name">

                              <div className="employee-avatar">
                                {getInitials(
                                  employee.first_name,
                                  employee.last_name
                                )}
                              </div>

                              <div>

                                <strong>
                                  {
                                    employee.first_name
                                  }{" "}
                                  {
                                    employee.last_name
                                  }
                                </strong>

                                <small>
                                  ID:{" "}
                                  {String(
                                    employee.employee_id
                                  ).padStart(
                                    3,
                                    "0"
                                  )}
                                </small>

                              </div>

                            </div>

                          </td>

                          <td>
                            {getPositionName(
                              employee.position_id
                            )}
                          </td>

                          <td>

                            <span
                              className={`status ${getStatusClass(
                                employee.employment_status
                              )}`}
                            >
                              {
                                employee.employment_status
                              }
                            </span>

                          </td>

                        </tr>

                      )
                    )

                  )}

                </tbody>

              </table>

            </div>

          </div>

          {/* =========================
              PAYROLL SUMMARY
          ========================= */}

          <div className="employee-card">

            <div className="card-header">

              <div>
                <h2>
                  Payroll Summary
                </h2>

                <p>
                  Select a payroll date range
                </p>
              </div>

              {/* =========================
                  PAYROLL CALENDAR BUTTON
              ========================= */}

              <button
                type="button"
                className="pay-period-display dashboard-pay-period-display"
                onClick={
                  openPayrollCalendar
                }
              >
                📅{" "}
                {payrollStartDate &&
                payrollEndDate
                  ? `${formatDateForDisplay(
                      payrollStartDate
                    )} - ${formatDateForDisplay(
                      payrollEndDate
                    )}`
                  : "Select period"}
              </button>

            </div>

            {/* =========================
                PAYROLL CALENDAR
            ========================= */}

            {showPayrollCalendar && (

              <div className="pay-period-calendar">

                <div className="calendar-header">

                  <button
                    type="button"
                    onClick={() =>
                      changeCalendarMonth(-1)
                    }
                  >
                    ‹
                  </button>

                  <strong>
                    {getCalendarTitle()}
                  </strong>

                  <button
                    type="button"
                    onClick={() =>
                      changeCalendarMonth(1)
                    }
                  >
                    ›
                  </button>

                </div>

                <div className="calendar-selection-info">

                  <span>
                    {getPayrollPeriodType(
                      payrollStartDate,
                      payrollEndDate
                    )}
                  </span>

                  <small>
                    {getPayrollCalendarSelectionText()}
                  </small>

                </div>

                <div className="calendar-weekdays">

                  {[
                    "Sun",
                    "Mon",
                    "Tue",
                    "Wed",
                    "Thu",
                    "Fri",
                    "Sat",
                  ].map(
                    (day) => (
                      <span
                        key={day}
                      >
                        {day}
                      </span>
                    )
                  )}

                </div>

                <div className="calendar-days">

                  {getCalendarDays().map(
                    (date, index) => {

                      if (!date) {
                        return (
                          <div
                            key={`empty-${index}`}
                            className="calendar-empty"
                          />
                        );
                      }

                      const isStart =
                        date ===
                        payrollStartDate;

                      const isEnd =
                        date ===
                        payrollEndDate;

                      const inRange =
                        payrollStartDate &&
                        payrollEndDate &&
                        date >=
                          payrollStartDate &&
                        date <=
                          payrollEndDate;

                      return (
                        <button
                          type="button"
                          key={date}
                          className={`calendar-day ${
                            inRange
                              ? "in-range"
                              : ""
                          } ${
                            isStart
                              ? "range-start"
                              : ""
                          } ${
                            isEnd
                              ? "range-end"
                              : ""
                          }`}
                          onClick={() =>
                            handlePayrollDateClick(
                              date
                            )
                          }
                        >
                          {Number(
                            date.substring(
                              8,
                              10
                            )
                          )}
                        </button>
                      );
                    }
                  )}

                </div>

                <div className="calendar-actions">

                  <button
                    type="button"
                    className="calendar-cancel"
                    onClick={
                      cancelPayrollCalendar
                    }
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="calendar-apply"
                    onClick={
                      applyPayrollCalendar
                    }
                    disabled={
                      !payrollStartDate ||
                      !payrollEndDate
                    }
                  >
                    Apply
                  </button>

                </div>

                <div className="calendar-note">
                  Select a start date and end date. You can use the calendar for semi-monthly, monthly, yearly, or custom payroll periods.
                </div>

              </div>

            )}

            <div className="payroll-total">

              <span>
                Total Payroll
              </span>

              <strong>
                ₱
                {totalPayroll.toLocaleString(
                  "en-PH",
                  {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  }
                )}
              </strong>

              <small>
                {payrollSummaryLabel}
              </small>

            </div>

            <div className="chart">

              {recentPayroll.length ===
              0 ? (

                <div
                  style={{
                    padding: "20px",
                  }}
                >
                  No payroll records found.
                </div>

              ) : (

                recentPayroll.map(
                  (item, index) => {

                    const maxPayroll =
                      Math.max(
                        ...recentPayroll.map(
                          (record) =>
                            Number(
                              record.net_salary ||
                                0
                            )
                        ),
                        1
                      );

                    const height =
                      (Number(
                        item.net_salary ||
                          0
                      ) /
                        maxPayroll) *
                      100;

                    return (
                      <div
                        className={`bar bar-${
                          index + 1
                        }`}
                        key={
                          item.payroll_id
                        }
                        style={{
                          height: `${Math.max(
                            height,
                            10
                          )}%`,
                        }}
                      >
                        <span>
                          ₱
                          {(
                            Number(
                              item.net_salary ||
                                0
                            ) /
                            1000
                          ).toFixed(0)}
                          K
                        </span>
                      </div>
                    );
                  }
                )

              )}

            </div>

            <div className="chart-labels">

              {recentPayroll.map(
                (item) => (
                  <span
                    key={
                      item.payroll_id
                    }
                  >
                    {item.employee_name ||
                      `Employee ${item.employee_id}`}
                  </span>
                )
              )}

            </div>

          </div>

        </div>

        {/* =========================
            BOTTOM SECTION
        ========================= */}

        <div className="bottom-grid">

          {/* ATTENDANCE */}

          <div className="employee-card">

            <div className="card-header">

              <div>
                <h2>
                  Today's Attendance
                </h2>

                <p>
                  Attendance overview for today
                </p>
              </div>

              <Link
                href="/attendance"
                className="view-link"
              >
                View all →
              </Link>

            </div>

            <div className="attendance-summary">

              <div>
                <strong>
                  {presentToday}
                </strong>

                <span>
                  Present
                </span>
              </div>

              <div>
                <strong>
                  {lateToday}
                </strong>

                <span>
                  Late
                </span>
              </div>

              <div>
                <strong>
                  {absentToday}
                </strong>

                <span>
                  Absent
                </span>
              </div>

              <div>
                <strong>
                  {leaveToday}
                </strong>

                <span>
                  On Leave
                </span>
              </div>

            </div>

          </div>

          {/* LEAVE REQUESTS */}

          <div className="employee-card">

            <div className="card-header">

              <div>
                <h2>
                  Leave Requests
                </h2>

                <p>
                  Recent leave requests
                </p>
              </div>

              <Link
                href="/leave"
                className="view-link"
              >
                View all →
              </Link>

            </div>

            <div className="leave-list">

              {recentLeaves.length ===
              0 ? (

                <div className="leave-item">

                  <div>

                    <strong>
                      No leave requests
                    </strong>

                    <span>
                      There are no records yet.
                    </span>

                  </div>

                </div>

              ) : (

                recentLeaves.map(
                  (leave) => (

                    <div
                      className="leave-item"
                      key={
                        leave.leave_id
                      }
                    >

                      <div>

                        <strong>
                          {leave.employee_name ||
                            `Employee ${leave.employee_id}`}
                        </strong>

                        <span>
                          {
                            leave.leave_type
                          }
                        </span>

                      </div>

                      <span
                        className={`status ${getStatusClass(
                          leave.status
                        )}`}
                      >
                        {
                          leave.status
                        }
                      </span>

                    </div>

                  )
                )

              )}

            </div>

          </div>

        </div>

        {/* FOOTER */}

        <div className="table-footer">
          HRIS & Payroll System • Dashboard
        </div>

      </main>

    </div>
  );
}
