"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CircleUser,
  Clock3,
  CalendarDays,
  Wallet,
  LogOut,
  ArrowLeft,
} from "lucide-react";
import { logout, getUser } from "@/components/AuthGate";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const COLORS = {
  sidebar: "#365f68",
  light: "#668d98",
  logo: "#c0d9d9",
};

// Department dashboard links
const DEPARTMENT_DASHBOARDS: Record<string, string | null> = {
  HR: null,
  Inventory: "https://computer-erp-inventory-frontend.vercel.app/",
  Finance: null,
  Management: null,
  Procurement: null,
  Production: null,
};

const NAV = [
  {
    label: "Dashboard",
    href: "/employee-dashboard",
    Icon: LayoutDashboard,
  },
  {
    label: "My Attendance",
    href: "/employee-attendance",
    Icon: Clock3,
  },
  {
    label: "My Leave",
    href: "/employee-leave",
    Icon: CalendarDays,
  },
  {
    label: "My Payroll",
    href: "/employee-payroll",
    Icon: Wallet,
  },
];

type Props = {
  username?: string;
  userId?: string;
  role?: string;
  onLogout?: () => void;
};

type Employee = {
  employee_id: number;
  first_name: string;
  last_name: string;
};

export default function EmployeeSidebar({
  username = "Employee",
  userId = "EMP-001",
  role = "Employee",
}: Props) {
  const pathname = usePathname();

  const [hovered, setHovered] = useState<string | null>(null);
  const [hoverAccount, setHoverAccount] = useState(false);
  const [hoverDashboard, setHoverDashboard] = useState(false);
  const [hoverLogout, setHoverLogout] = useState(false);

  const [displayUsername, setDisplayUsername] = useState(username);
  const [displayRole, setDisplayRole] = useState(role);
  const [department, setDepartment] = useState<string | null>(null);

  // ==========================
  // SESSION INFO
  // ==========================

  useEffect(() => {
    const user = getUser();

    if (!user) {
      return;
    }

    if (user.username) {
      setDisplayUsername(user.username);
    }

    if (user.role) {
      setDisplayRole(user.role);
    }

    if (user.department) {
      setDepartment(user.department.trim());
    }
  }, []);

  // ==========================
  // GET CURRENT EMPLOYEE NAME
  // ==========================

  useEffect(() => {
    const fetchEmployeeName = async () => {
      try {
        const employeeId = Number(
          String(userId).replace("EMP-", "").trim()
        );

        if (!employeeId) {
          return;
        }

        const response = await fetch(`${API_URL}/employees/`);

        if (!response.ok) {
          throw new Error("Failed to fetch employees");
        }

        const employees: Employee[] = await response.json();

        const currentEmployee = employees.find(
          (employee) =>
            Number(employee.employee_id) === employeeId
        );

        if (currentEmployee) {
          setDisplayUsername(
            `${currentEmployee.first_name} ${currentEmployee.last_name}`
          );
        }
      } catch (error) {
        console.error("Error fetching employee name:", error);
      }
    };

    fetchEmployeeName();
  }, [userId]);

  // ==========================
  // DEPARTMENT DASHBOARD
  // ==========================

  const getDepartmentKey = () => {
    if (!department) {
      return null;
    }

    const normalizedDepartment = department
      .trim()
      .toLowerCase();

    const matchingDepartment = Object.keys(
      DEPARTMENT_DASHBOARDS
    ).find(
      (key) => key.toLowerCase() === normalizedDepartment
    );

    return matchingDepartment ?? null;
  };

  const departmentKey = getDepartmentKey();

  const dashboardUrl = departmentKey
    ? DEPARTMENT_DASHBOARDS[departmentKey]
    : null;

  const handleBackToDashboard = () => {
    console.log("Department:", department);
    console.log("Department Key:", departmentKey);
    console.log("Dashboard URL:", dashboardUrl);

    if (!dashboardUrl) {
      console.log(
        "No dashboard URL is configured for this department."
      );
      return;
    }

    window.location.href = dashboardUrl;
  };

  // ==========================
  // LOGOUT
  // ==========================

  const handleLogout = () => {
    logout();
  };

  return (
    <aside
      style={{
        position: "fixed",
        top: "1.14vw",
        left: "1.14vw",
        bottom: "1.14vw",
        width: "15.66vw",
        zIndex: 50,
        backgroundColor: COLORS.sidebar,
        borderRadius: "1.8vw",
        padding: "1.9vw 0.76vw 2.6vw",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        color: "white",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      {/* Your Account */}
      <Link
        href="/employee-profile"
        onMouseEnter={() => setHoverAccount(true)}
        onMouseLeave={() => setHoverAccount(false)}
        style={{
          height: "4.2vw",
          borderRadius: "1vw",
          display: "flex",
          alignItems: "center",
          gap: "0.9vw",
          padding: "0 1.2vw",
          textDecoration: "none",
          color: pathname?.startsWith("/employee-profile")
            ? COLORS.sidebar
            : "white",
          backgroundColor: pathname?.startsWith("/employee-profile")
            ? "#ffffff"
            : hoverAccount
              ? COLORS.light
              : "transparent",
          transition: "background-color 0.15s",
          marginBottom: "1.15vw",
        }}
      >
        {/* User profile logo */}
        <div
          style={{
            width: "2.65vw",
            height: "2.65vw",
            borderRadius: "50%",
            backgroundColor: COLORS.logo,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: COLORS.sidebar,
          }}
        >
          <CircleUser
            style={{
              width: "1.55vw",
              height: "1.55vw",
            }}
          />
        </div>

        {/* Account information */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            minWidth: 0,
            lineHeight: 1.3,
          }}
        >
          <span
            style={{
              fontSize: "0.78vw",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            Your Account
          </span>

          <span
            style={{
              fontSize: "0.52vw",
              opacity: 0.8,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {displayUsername}
          </span>
        </div>
      </Link>

      {/* Navigation */}
      <nav
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.5vw",
        }}
      >
        {NAV.map(({ label, href, Icon }) => {
          const active = pathname?.startsWith(href);
          const hover = hovered === href && !active;

          return (
            <Link
              key={href}
              href={href}
              onMouseEnter={() => setHovered(href)}
              onMouseLeave={() => setHovered(null)}
              style={{
                position: "relative",
                height: "3.15vw",
                borderRadius: "99vw",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "0.75vw",
                fontWeight: 500,
                textDecoration: "none",
                color: active ? COLORS.sidebar : "white",
                backgroundColor: active
                  ? "#ffffff"
                  : hover
                    ? COLORS.light
                    : "transparent",
                transition: "background-color 0.15s",
              }}
            >
              <Icon
                style={{
                  position: "absolute",
                  left: "1.5vw",
                  width: "1.65vw",
                  height: "1.65vw",
                }}
              />

              {label}
            </Link>
          );
        })}
      </nav>

      {/* Push buttons to bottom */}
      <div style={{ flexGrow: 1 }} />

      {/* Back to Department */}
      <button
        type="button"
        onClick={handleBackToDashboard}
        onMouseEnter={() => setHoverDashboard(true)}
        onMouseLeave={() => setHoverDashboard(false)}
        style={{
          height: "3vw",
          borderRadius: "1vw",
          backgroundColor: COLORS.light,
          border: "none",
          color: "white",
          display: "flex",
          alignItems: "center",
          gap: "1.2vw",
          padding: "0 1.64vw",
          fontSize: "0.75vw",
          fontFamily: "inherit",
          cursor: "pointer",
          opacity: 1,
          filter: hoverDashboard
            ? "brightness(1.12)"
            : "none",
          transition: "filter 0.15s",
        }}
      >
        <ArrowLeft
          style={{
            width: "1.5vw",
            height: "1.5vw",
          }}
        />

        Back to {departmentKey || department || "Department"}
      </button>

      {/* Logout */}
      <button
        type="button"
        onClick={handleLogout}
        onMouseEnter={() => setHoverLogout(true)}
        onMouseLeave={() => setHoverLogout(false)}
        style={{
          marginTop: "0.65vw",
          height: "3vw",
          borderRadius: "1vw",
          backgroundColor: COLORS.light,
          border: "none",
          color: "white",
          display: "flex",
          alignItems: "center",
          gap: "1.2vw",
          padding: "0 1.64vw",
          fontSize: "0.75vw",
          fontFamily: "inherit",
          cursor: "pointer",
          filter: hoverLogout
            ? "brightness(1.12)"
            : "none",
          transition: "filter 0.15s",
        }}
      >
        <LogOut
          style={{
            width: "1.5vw",
            height: "1.5vw",
          }}
        />

        Logout
      </button>
    </aside>
  );
}
