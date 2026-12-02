"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { apiFetch } from "@/lib/api";
import { Pagination, usePagination } from "@/components/pagination";

/* ---------- Shared styles (min 44px touch targets, readable text) ---------- */
export const inputCls =
  "w-full min-h-[44px] rounded-lg border border-[#B9CDD2] bg-white px-3 py-2 text-base text-[#1F3338] outline-none focus:border-[#365f68] focus:ring-2 focus:ring-[#365f68]/20";
const btnBase =
  "inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-lg px-5 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";
export const btnPrimary = `${btnBase} bg-[#365f68] text-white hover:bg-[#24363B]`;
export const btnSuccess = `${btnBase} bg-green-700 text-white hover:bg-green-800`;
export const btnSecondary = `${btnBase} border border-[#B9CDD2] bg-white text-[#365f68] hover:bg-[#F2F7F8]`;
export const btnDanger = `${btnBase} border border-red-200 bg-red-50 text-red-700 hover:bg-red-100`;

/* ---------- Small shared helpers (same ones every page needs) ---------- */
export const peso = (v: number | string) =>
  `₱${Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

/** FastAPI sends `detail` as text, or as a list for validation errors. Always return readable text. */
export function errorDetail(data: unknown, fallback: string): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: string; loc?: unknown[] };
    const field = Array.isArray(first?.loc) ? String(first.loc[first.loc.length - 1]) : "";
    if (first?.msg) return field ? `${field}: ${first.msg}` : first.msg;
  }
  return fallback;
}

/* ---------- Data loading (replaces 12 near-identical useEffects) ---------- */
export function useApiList<T>(path: string, failMessage: string) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const response = await apiFetch(path);
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = body?.detail;
        throw new Error(typeof detail === "string" ? detail : failMessage);
      }
      setData(Array.isArray(body) ? body : []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [path, failMessage]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}

/* ---------- Badge ---------- */
const tones = {
  green: "bg-green-100 text-green-800",
  yellow: "bg-yellow-100 text-yellow-800",
  red: "bg-red-100 text-red-800",
  blue: "bg-blue-100 text-blue-800",
  gray: "bg-[#F2F7F8] text-[#2B4D55]",
};
export function Badge({
  tone = "gray",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/* ---------- Pop-up window (bottom sheet on phones, centred card on desktop) ---------- */
const modalStack: object[] = [];

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = "md",
  stack = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  stack?: boolean;
}) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const id = {};
    modalStack.push(id);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      // Only the top-most pop-up reacts to Escape.
      if (e.key === "Escape" && modalStack[modalStack.length - 1] === id) {
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      modalStack.splice(modalStack.indexOf(id), 1);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const width = { sm: "sm:max-w-md", md: "sm:max-w-2xl", lg: "sm:max-w-4xl" }[size];

  return (
    <div
      className={`fixed inset-0 ${stack ? "z-[60]" : "z-50"} flex items-end justify-center bg-[#1F3338]/50 sm:items-center sm:p-4`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${width}`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#DCE7EA] p-4 sm:p-5">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#1F3338]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-sm text-[#4A656B]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-2xl leading-none text-[#4A656B] hover:bg-[#F2F7F8]"
          >
            ×
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>

        {footer && (
          <footer className="flex flex-col-reverse gap-2 border-t border-[#DCE7EA] p-4 sm:flex-row sm:flex-wrap sm:justify-end sm:p-5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

/* ---------- Confirm pop-up (replaces window.confirm) ---------- */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    try {
      setBusy(true);
      setError("");
      await onConfirm();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <Modal
      stack
      size="sm"
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={btnPrimary} disabled={busy} onClick={run}>
            {busy ? "Processing..." : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-base text-[#1F3338]">{message}</p>
      {error && <FormError>{error}</FormError>}
    </Modal>
  );
}

/* ---------- Toast (replaces alert) ---------- */
type ToastState = { message: string; type: "success" | "error" } | null;

export function useToast() {
  const [toast, setToast] = useState<ToastState>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast(null), 5000);
    },
    []
  );

  return { toast, notify };
}

export function Toast({ toast }: { toast: ToastState }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-4 right-4 z-[70] rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg sm:left-auto sm:max-w-sm ${
        toast.type === "success" ? "bg-green-700" : "bg-red-700"
      }`}
    >
      {toast.message}
    </div>
  );
}

/* ---------- Two-line cell: bold name + small grey line ---------- */
export function Sub({ children }: { children: ReactNode }) {
  return <span className="block text-[13px] font-normal text-[#4A656B]">{children}</span>;
}
export function ItemCell({ name, sku }: { name: string; sku: string }) {
  return (
    <span className="font-semibold">
      {name}
      <Sub>{sku}</Sub>
    </span>
  );
}

/* ---------- Form helpers ---------- */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-[#1F3338]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-[#4A656B]">{hint}</span>}
    </label>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
    >
      {children}
    </p>
  );
}

export function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[13px] font-medium text-[#4A656B]">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-[#1F3338]">{children}</p>
    </div>
  );
}

/* ---------- One list component: table on desktop, cards on phones ---------- */
export type Column<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  primary?: boolean; // title line of the phone card
  action?: boolean; // buttons: right-aligned column / full-width on phones
  wide?: boolean; // spans both columns on the phone card
};

export function DataList<T>({
  rows,
  columns,
  rowKey,
  loading,
  error,
  emptyText,
  pageSize = 5,
  actionPosition = "start",
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  error?: string;
  emptyText: string;
  pageSize?: number;
  /** "start": Action column sits right after the first column (desktop). "end": far right. */
  actionPosition?: "start" | "end";
}) {
  const pg = usePagination(rows, pageSize);

  if (loading) return <StateMessage>Loading...</StateMessage>;
  if (error) return <StateMessage tone="error">{error}</StateMessage>;
  if (rows.length === 0) return <StateMessage>{emptyText}</StateMessage>;

  const primary = columns.find((c) => c.primary);
  const actions = columns.filter((c) => c.action);
  const rest = columns.filter((c) => !c.primary && !c.action);
  const desktopColumns =
    actionPosition === "start" && primary
      ? [primary, ...actions, ...rest]
      : columns;
  const actionAlign = actionPosition === "end" ? "text-right" : "";

  return (
    <div>
      {/* Desktop / tablet table */}
      <div className="hidden overflow-x-auto rounded-xl border border-[#DCE7EA] md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F2F7F8] text-[#2B4D55]">
            <tr>
              {desktopColumns.map((c, i) => (
                <th
                  key={i}
                  className={`whitespace-nowrap px-4 py-3 font-semibold ${c.action ? actionAlign : ""}`}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pg.pageItems.map((row) => (
              <tr key={rowKey(row)} className="border-t border-[#DCE7EA] text-[#1F3338]">
                {desktopColumns.map((c, i) => (
                  <td
                    key={i}
                    // Smaller buttons inside the desktop table; phone cards keep big tap targets.
                    className={`px-4 py-3 align-middle ${c.action ? `${actionAlign} [&_button]:min-h-9 [&_button]:px-4` : ""}`}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone cards */}
      <ul className="space-y-3 md:hidden">
        {pg.pageItems.map((row) => (
          <li
            key={rowKey(row)}
            className="rounded-xl border border-[#DCE7EA] bg-white p-4 shadow-sm"
          >
            {primary && <div className="text-base text-[#1F3338]">{primary.cell(row)}</div>}

            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {rest.map((c, i) => (
                <div key={i} className={c.wide ? "col-span-2" : ""}>
                  <dt className="text-[13px] font-medium text-[#4A656B]">{c.header}</dt>
                  <dd className="mt-0.5 break-words text-sm font-medium text-[#1F3338]">
                    {c.cell(row)}
                  </dd>
                </div>
              ))}
            </dl>

            {actions.length > 0 && (
              <div className="mt-4 flex flex-col gap-2 [&>*]:w-full">
                {actions.map((c, i) => (
                  <Fragment key={i}>{c.cell(row)}</Fragment>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      <Pagination pg={pg} />
    </div>
  );
}

export function StateMessage({
  children,
  tone,
}: {
  children: ReactNode;
  tone?: "error";
}) {
  return (
    <p
      className={`rounded-xl bg-[#F2F7F8] p-8 text-center text-sm ${
        tone === "error" ? "bg-red-50 font-medium text-red-700" : "text-[#4A656B]"
      }`}
    >
      {children}
    </p>
  );
}
