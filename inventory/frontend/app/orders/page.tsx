"use client";

import { useMemo, useState, type ReactNode } from "react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import {
  Badge,
  ConfirmDialog,
  DataList,
  Field,
  FormError,
  Info,
  Modal,
  Toast,
  btnPrimary,
  btnSecondary,
  btnSuccess,
  inputCls,
  useApiList,
  useToast,
  type Column,
} from "@/components/erp-ui";

type RestockRequest = {
  RR_ID: number;
  IM_ID: number;
  Item_Name: string;
  SKU: string;
  ItemType: string;
  Quantity: number;
  WH_ID: number;
  Warehouse_Name: string;
  issued: string | null;
  approved_by: string | null;
  approved_date: string | null;
  status: string;
};

type UpcomingStock = {
  STOCK_ID: number;
  IM_ID: number;
  Item_Name: string;
  SKU: string;
  ItemType: string;
  quantity_on_hand: number;
  reorder_level: number;
  WH_ID: number;
  Warehouse_Name: string;
  stock_status: string;
  // Present when an active restock request already exists for this item + warehouse.
  RR_ID?: number | null;
  RequestStatus?: string | null;
};

type FinishedGoodHistory = {
  Production_ID: number;
  ProductionOrder_ID: number | null;
  Item_Name: string;
  SKU: string;
  Warehouse_Name: string;
  ProducedQuantity: number;
  AcceptedQuantity: number | null;
  LoggedBy: string | null;
  LogDate: string | null;
  Remarks: string | null;
  LogID: number;
};

type PurchaseRequest = {
  PR_ID: number;
  Status: string;
  DateIssued: string | null;
  RestockRequestID: number;
  IM_ID: number;
  Item_Name: string;
  SKU: string;
  ItemType: string;
  QuantityRequested: number;
  WH_ID: number;
  Warehouse_Name: string;
};

type PurchaseOrder = {
  PO_ID: number;
  RFQ_ID: number;
  PR_ID: number;
  SupplierID: number;
  SupplierName: string;
  QuotedAmount: number;
  DeliveryTerms: string;
  Total_Amount: number;
  OrderDate: string | null;
};

type GoodsReceived = {
  GR_ID: number;
  PO_ID: number;
  RFQ_ID: number;
  PR_ID: number;
  SupplierName: string;
  ReceivedBy: string | null;
  ReceivedDate: string | null;
  ItemCondition: string | null;
  RequestedQuantity: number;
  QuantityReceived: number | null;
  Remarks: string | null;
  InspectionStatus: string;
};


type MaterialWarehouseStock = {
  WH_ID: number;
  Warehouse_Name: string;
  quantity_on_hand: number;
};

type RequestedMaterial = {
  IM_ID: number;
  SKU: string;
  Item_Name: string;
  QuantityRequested: number;
  total_available: number;
  missing_quantity: number;
  transfer_quantity: number;
  availability_status:
    | "Ready to Release"
    | "Transfer Required"
    | "Insufficient Stock";
  warehouses: MaterialWarehouseStock[];
};

type MaterialRequest = {
  MR_ID: number;
  productionID: number;
  DateRequested: string;
  RequiredDate: string;
  Status: string;
  materials: RequestedMaterial[];
};

type ReleasedMaterial = {
  IM_ID: number;
  SKU: string;
  Item_Name: string;
  QuantityRequested: number;
  ReleasedQuantity: number | null;
  ActualQuantity: number | null;
  WH_ID: number | null;
  Warehouse_Name: string | null;
  LogDate: string | null;
};

type MaterialRelease = {
  MR_ID: number;
  productionID: number;
  DateRequested: string;
  RequiredDate: string;
  Status: "Released" | "Received" | string;
  ReleasedBy: string | null;
  ReleasedAt: string | null;
  ReceivedBy: string | null;
  ReceivedAt: string | null;
  materials: ReleasedMaterial[];
};

type ProductionUpdate = {
  Production_ID: number;
  ProductionOrder_ID: number | null;
  PM_ID: number;
  IM_ID: number;
  Item_Name: string;
  SKU: string;
  WH_ID: number;
  Warehouse_Name: string;
  QuantityRequired: number;
  QuantityProduced: number;
  StartDate: string | null;
  Deadline: string | null;
  status: string;
};

type FinishedGood = {
  Production_ID: number;
  ProductionOrder_ID: number | null;
  Item_Name: string;
  SKU: string;
  WH_ID: number;
  Warehouse_Name: string;
  QuantityProduced: number;
  Deadline: string | null;
  status: string;
};

type SalesOrderItem = {
  IM_ID: number;
  Item_Name: string;
  SKU: string;
  ItemType: string;
  QuantityRequested: number;
  AvailableStock: number;
};


type SalesOrder = {
  order_id: number;
  CustomerName: string;
  CustomerContact: string | null;
  order_date: string;
  total_amount: number;
  status: string;
  all_available: boolean;
  delivery_id?: number | null;
  delivery_status?: string | null;
  delivery_WH_ID?: number | null;
  items: SalesOrderItem[];
};

type SalesReturn = {
  return_id: number;
  Order_Detail_ID: number;
  invoice_id: number;
  return_date: string;
  quantity: number;
  reason: string | null;
  return_amount: number;
  status: string;
  invoice_date: string | null;
  IM_ID: number;
  Item_Name: string;
  SKU: string;
};

type ReturnWarehouse = {
  WH_ID: number;
  Warehouse_Name: string;
};

type SalesReturnHistory = {
  Return_ID: number;
  Order_Detail_ID: number;
  invoice_id: number;
  return_date: string;
  reason: string | null;
  return_amount: number;
  status: string;
  IM_ID: number;
  Item_Name: string;
  SKU: string;
  WH_ID: number;
  Warehouse_Name: string;
  ReturnedQuantity: number;
  AcceptedQuantity: number;
  RejectedQuantity: number;
  TransactionType: string;
  ReferenceNo: string;
  LoggedBy: string | null;
  LogDate: string | null;
  Remarks: string | null;
  LogID: number;
};
/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

type Condition = "Good" | "Partial" | "Damaged";

const tabs = {
  "Upcoming Requests": [] as string[],
  Procurement: ["Incoming Requests", "Purchase Requests", "Purchase Orders", "Goods Received"],
  Production: ["Material Requests", "Material Release", "Production Updates", "Finished Goods Received"],
  Sales: ["Sales Orders", "Preparing Orders", "Sales Returns"],
};
type Dept = keyof typeof tabs;
const departments = Object.keys(tabs) as Dept[];

const descriptions: Record<string, string> = {
  "Upcoming Requests": "Low-stock items. Send a replenishment request to Procurement or Production.",
  "Incoming Requests": "Approved Raw Material requests sent to Procurement.",
  "Purchase Requests": "Purchase requests created by Procurement.",
  "Purchase Orders": "Purchase orders created by Procurement.",
  "Goods Received": "Inspect delivered items and record the accepted quantity.",
  "Material Requests": "Material requests from Production waiting to be released.",
  "Material Release": "Materials already released to Production.",
  "Production Updates": "Production progress.",
  "Finished Goods Received": "Inspect finished products from Production.",
  "Sales Orders": "New customer orders waiting for Inventory acceptance.",
  "Preparing Orders": "Orders forwarded by Sales: check stock, prepare, then release to Sales.",
  "Sales Returns": "Inspect returned products and record accepted items.",
};

const date = (v?: string | null) => (v ? new Date(v).toLocaleDateString() : "-");
const dateTime = (v?: string | null) => (v ? new Date(v).toLocaleString() : "-");
const peso = (v: number) => `₱${Number(v).toLocaleString()}`;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

async function call(path: string, method: "POST" | "PUT", body?: unknown) {
  const response = await apiFetch(path, {
    method,
    ...(body !== undefined
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.detail;
    throw new Error(typeof detail === "string" ? detail : "The request could not be completed.");
  }
  return data as { message?: string } | null;
}

function Sub({ children }: { children: ReactNode }) {
  return <span className="block text-[13px] font-normal text-[#4A656B]">{children}</span>;
}

function ItemCell({ name, sku }: { name: string; sku: string }) {
  return (
    <span className="font-semibold">
      {name}
      <Sub>{sku}</Sub>
    </span>
  );
}

const availabilityTone = (s: string) =>
  s === "Ready to Release" ? "green" : s === "Transfer Required" ? "yellow" : "red";

/* ---- Ordering: work waiting for Inventory first, finished work last ---- */
type Stage = "action" | "progress" | "done";
const stageRank: Record<Stage, number> = { action: 0, progress: 1, done: 2 };

// Stable: inside each group the server's order (newest first) is kept.
function sortByStage<T>(rows: T[], stageOf: (row: T) => Stage): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => stageRank[stageOf(a.row)] - stageRank[stageOf(b.row)] || a.index - b.index)
    .map((x) => x.row);
}

const salesStage = (o: SalesOrder): Stage =>
  o.delivery_status === "received-customer" || o.status === "Completed" || o.status === "Cancelled"
    ? "done"
    : o.status === "Pending" || o.status === "Waiting for Stock" || o.status === "Preparing"
      ? "action"
      : "progress";

const deliveryLabels: Record<string, [string, "yellow" | "blue" | "green"]> = {
  "pending-sales": ["Waiting for release", "yellow"],
  "released-inventory": ["Released by Inventory", "blue"],
  "received-sales": ["Received by Sales", "blue"],
  "received-customer": ["Delivered to customer", "green"],
};

function DeliveryBadge({ status }: { status?: string | null }) {
  if (!status) return <span>-</span>;
  const known = deliveryLabels[status];
  return <Badge tone={known ? known[1] : "gray"}>{known ? known[0] : status}</Badge>;
}

function goodsReceivedStatus(r: GoodsReceived): {
  label: string;
  tone: "yellow" | "green" | "red";
  stage: Stage;
} {
  if (r.InspectionStatus !== "Stock Confirmed")
    return { label: "Awaiting inspection", tone: "yellow", stage: "action" };
  const received = r.QuantityReceived ?? 0;
  if (received === 0) return { label: "Rejected - no stock added", tone: "red", stage: "done" };
  if (received < r.RequestedQuantity)
    return { label: "Partial - stock added", tone: "yellow", stage: "done" };
  return { label: "Stock confirmed", tone: "green", stage: "done" };
}

function readiness(r: MaterialRequest): {
  label: string;
  tone: "green" | "yellow" | "red";
  rank: number;
} {
  const m = r.materials;
  if (m.length > 0 && m.every((x) => x.availability_status === "Ready to Release"))
    return { label: "Ready to Release", tone: "green", rank: 0 };
  if (m.some((x) => x.availability_status === "Insufficient Stock"))
    return { label: "Insufficient Stock", tone: "red", rank: 2 };
  return { label: "Transfer Required", tone: "yellow", rank: 1 };
}

/* ------------------------------------------------------------------ */
/* One inspection pop-up for Goods Received, Finished Goods and Returns */
/* ------------------------------------------------------------------ */

type InspectionValues = {
  quantity: number;
  condition: Condition;
  remarks: string;
  warehouseId: number | null;
  reorderLevel: number | null;
};

function InspectionModal({
  title,
  subtitle,
  facts,
  maxQty,
  qtyLabel,
  defaultQty = "",
  shortfallNeedsRemarks,
  warehouses,
  askReorder,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle: string;
  facts: { label: string; value: ReactNode }[];
  maxQty: number;
  qtyLabel: string;
  defaultQty?: string;
  shortfallNeedsRemarks: boolean;
  warehouses?: ReturnWarehouse[];
  askReorder?: boolean;
  submitLabel: string;
  onSubmit: (values: InspectionValues) => Promise<void>;
  onClose: () => void;
}) {
  const [qty, setQty] = useState(defaultQty);
  const [condition, setCondition] = useState<Condition | "">("");
  const [remarks, setRemarks] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [reorder, setReorder] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const quantity = Number(qty);
    if (qty.trim() === "" || !Number.isInteger(quantity) || quantity < 0 || quantity > maxQty) {
      setError(`${qtyLabel} must be a whole number from 0 to ${maxQty}.`);
      return;
    }
    if (warehouses && !warehouseId) {
      setError("Please select a warehouse.");
      return;
    }
    if (!condition) {
      setError("Please select the item condition.");
      return;
    }
    const needsRemarks =
      condition !== "Good" || (shortfallNeedsRemarks && quantity < maxQty);
    if (needsRemarks && !remarks.trim()) {
      setError("Remarks are required for rejected quantities and Partial or Damaged items.");
      return;
    }
    let reorderLevel: number | null = null;
    if (askReorder && reorder.trim() !== "") {
      const r = Number(reorder);
      if (!Number.isInteger(r) || r < 0) {
        setError("Please enter a valid reorder level.");
        return;
      }
      reorderLevel = r;
    }

    try {
      setBusy(true);
      setError("");
      await onSubmit({
        quantity,
        condition,
        remarks: remarks.trim(),
        warehouseId: warehouseId ? Number(warehouseId) : null,
        reorderLevel,
      });
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={btnPrimary} disabled={busy} onClick={submit}>
            {busy ? "Processing..." : submitLabel}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#F2F7F8] p-4 sm:grid-cols-3">
        {facts.map((f) => (
          <Info key={f.label} label={f.label}>
            {f.value}
          </Info>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={qtyLabel} hint={`Maximum: ${maxQty}`}>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max={maxQty}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className={inputCls}
          />
        </Field>

        <Field label="Item condition">
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as Condition | "")}
            className={inputCls}
          >
            <option value="">Select condition</option>
            <option value="Good">Good</option>
            <option value="Partial">Partial</option>
            <option value="Damaged">Damaged</option>
          </select>
        </Field>

        {warehouses && (
          <Field label="Return warehouse">
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className={inputCls}
            >
              <option value="">Select warehouse</option>
              {warehouses.map((w) => (
                <option key={w.WH_ID} value={w.WH_ID}>
                  {w.Warehouse_Name}
                </option>
              ))}
            </select>
          </Field>
        )}

        {askReorder && (
          <Field label="Reorder level (optional)" hint="Only needed if no stock record exists yet.">
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={reorder}
              onChange={(e) => setReorder(e.target.value)}
              className={inputCls}
            />
          </Field>
        )}
      </div>

      <div className="mt-4">
        <Field label="Remarks">
          <textarea
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Required for rejected quantities and Partial or Damaged items"
            className={inputCls}
          />
        </Field>
      </div>

      {(() => {
        // Live preview of the agreed inspection rule:
        // Damaged -> nothing enters sellable stock; otherwise only the accepted quantity.
        const q = Number(qty);
        if (qty.trim() === "" || !Number.isInteger(q) || q < 0 || q > maxQty) return null;
        const usable = condition === "Damaged" ? 0 : q;
        return (
          <p className="mt-4 rounded-lg bg-[#F2F7F8] p-3 text-sm text-[#1F3338]">
            Added to sellable stock: <b>{usable}</b> · Not added: <b>{maxQty - usable}</b>
            {condition === "Damaged" && q > 0 && (
              <span className="mt-1 block text-[13px] text-[#4A656B]">
                Damaged items never enter sellable stock.
              </span>
            )}
          </p>
        );
      })()}

      {error && <FormError>{error}</FormError>}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
} | null;

export default function OrdersPage() {
  const [dept, setDept] = useState<Dept>("Upcoming Requests");
  const [section, setSection] = useState("Upcoming Requests");

  // ---- Data (each list loads once; reload() after an action) ----
  const upcoming = useApiList<UpcomingStock>("/orders/upcoming-requests", "Failed to load upcoming requests.");
  const incoming = useApiList<RestockRequest>("/orders/incoming-requests", "Failed to load incoming requests.");
  const purchaseRequests = useApiList<PurchaseRequest>("/orders/purchase-requests", "Failed to load purchase requests.");
  const purchaseOrders = useApiList<PurchaseOrder>("/orders/purchase-orders", "Failed to load purchase orders.");
  const goodsReceived = useApiList<GoodsReceived>("/orders/goods-received", "Failed to load goods received records.");
  const materialRequests = useApiList<MaterialRequest>("/orders/material-requests", "Failed to load material requests.");
  const materialReleases = useApiList<MaterialRelease>("/orders/material-releases", "Failed to load material release records.");
  const productionUpdates = useApiList<ProductionUpdate>("/orders/production-updates", "Failed to load Production Updates.");
  const finishedGoods = useApiList<FinishedGood>("/orders/finished-goods", "Failed to load Finished Goods.");
  const finishedHistory = useApiList<FinishedGoodHistory>("/orders/finished-goods/history", "Failed to load Finished Goods history.");
  const salesOrders = useApiList<SalesOrder>("/orders/sales-orders", "Failed to load Sales Orders.");
  const salesReturns = useApiList<SalesReturn>("/orders/sales-returns", "Failed to load Sales Returns.");
  const returnWarehouses = useApiList<ReturnWarehouse>("/orders/return-warehouses", "Failed to load warehouses.");
  const returnHistory = useApiList<SalesReturnHistory>("/orders/sales-returns/history", "Failed to load Sales Returns History.");

  // ---- Pop-up state ----
  const [restockItem, setRestockItem] = useState<UpcomingStock | null>(null);
  const [restockQty, setRestockQty] = useState("");
  const [restockError, setRestockError] = useState("");
  const [restockBusy, setRestockBusy] = useState(false);

  const [grTarget, setGrTarget] = useState<GoodsReceived | null>(null);
  const [grView, setGrView] = useState<GoodsReceived | null>(null);
  const [prepFilter, setPrepFilter] = useState<"all" | "action" | "progress" | "done">("all");
  const [fgTarget, setFgTarget] = useState<FinishedGood | null>(null);
  const [returnTarget, setReturnTarget] = useState<SalesReturn | null>(null);
  const [mrTarget, setMrTarget] = useState<MaterialRequest | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<MaterialRelease | null>(null);
  const [soTargetId, setSoTargetId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const { toast, notify } = useToast();

  // ---- Derived lists ----
  const rawIncoming = useMemo(
    () => incoming.data.filter((r) => r.ItemType === "Raw"),
    [incoming.data]
  );
  const pendingSales = useMemo(
    () => salesOrders.data.filter((o) => o.status === "Pending"),
    [salesOrders.data]
  );
  const preparingSales = useMemo(
    () =>
      salesOrders.data.filter((o) =>
        ["Accepted", "Waiting for Stock", "Preparing", "Released to Sales"].includes(o.status)
      ),
    [salesOrders.data]
  );
  const soTarget = salesOrders.data.find((o) => o.order_id === soTargetId) ?? null;

  // Needs action first, finished last (newest first inside each group).
  const upcomingSorted = sortByStage(upcoming.data, (r) => (r.RR_ID != null ? "progress" : "action"));
  const goodsSorted = sortByStage(goodsReceived.data, (r) => goodsReceivedStatus(r).stage);
  const releasesSorted = sortByStage(materialReleases.data, (r) => (r.Status === "Received" ? "done" : "progress"));
  const materialSorted = [...materialRequests.data].sort(
    (a, b) => readiness(a).rank - readiness(b).rank || b.MR_ID - a.MR_ID
  );
  const prepSorted = sortByStage(preparingSales, salesStage);
  const prepCounts = {
    all: prepSorted.length,
    action: prepSorted.filter((o) => salesStage(o) === "action").length,
    progress: prepSorted.filter((o) => salesStage(o) === "progress").length,
    done: prepSorted.filter((o) => salesStage(o) === "done").length,
  };
  const prepShown = prepFilter === "all" ? prepSorted : prepSorted.filter((o) => salesStage(o) === prepFilter);

  const pendingGoods = goodsReceived.data.filter((r) => r.InspectionStatus !== "Stock Confirmed").length;

  // Small count badges on the tabs (things waiting for Inventory).
  const counts: Record<string, number> = {
    "Upcoming Requests": upcoming.data.length,
    Procurement: pendingGoods,
    Production: materialRequests.data.length + finishedGoods.data.length,
    Sales: pendingSales.length + salesReturns.data.length + salesOrders.data.filter((o) => o.status === "Waiting for Stock" || o.status === "Preparing").length,
    "Goods Received": pendingGoods,
    "Material Requests": materialRequests.data.length,
    "Finished Goods Received": finishedGoods.data.length,
    "Sales Orders": pendingSales.length,
    "Preparing Orders": salesOrders.data.filter((o) => o.status === "Waiting for Stock" || o.status === "Preparing").length,
    "Sales Returns": salesReturns.data.length,
  };

  function changeDept(next: Dept) {
    setDept(next);
    setSection(next === "Upcoming Requests" ? "Upcoming Requests" : tabs[next][0]);
  }

  // ---- Actions ----
  function openRestock(item: UpcomingStock) {
    setRestockItem(item);
    setRestockQty("");
    setRestockError("");
  }

  async function submitRestock() {
    const item = restockItem;
    if (!item) return;
    const quantity = Number(restockQty);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setRestockError("Please enter a whole number greater than 0.");
      return;
    }
    if (item.ItemType !== "Raw" && item.ItemType !== "Finished") {
      setRestockError("Unsupported item type.");
      return;
    }
    try {
      setRestockBusy(true);
      setRestockError("");
      await call("/orders/restock-requests", "POST", { stock_id: item.STOCK_ID, quantity });
      notify(item.ItemType === "Raw" ? "Request sent to Procurement." : "Request sent to Production.");
      setRestockItem(null);
      await upcoming.reload();
    } catch (e) {
      setRestockError(errMsg(e));
    } finally {
      setRestockBusy(false);
    }
  }

  async function confirmGoodsReceived(record: GoodsReceived, v: InspectionValues) {
    await call(`/orders/goods-received/${record.GR_ID}/confirm-count`, "PUT", {
      quantity_received: v.quantity,
      item_condition: v.condition,
      remarks: v.remarks || null,
      ...(v.reorderLevel !== null ? { reorder_level: v.reorderLevel } : {}),
    });
    notify("Goods Received and stock confirmation completed.");
    setGrTarget(null);
    await Promise.all([goodsReceived.reload(), upcoming.reload()]);
  }

  async function confirmFinishedGood(record: FinishedGood, v: InspectionValues) {
    await call(`/orders/finished-goods/${record.Production_ID}/confirm`, "PUT", {
      quantity_received: v.quantity,
      item_condition: v.condition,
      remarks: v.remarks || null,
      ...(v.reorderLevel !== null ? { reorder_level: v.reorderLevel } : {}),
    });
    notify("Finished Goods inspection confirmed.");
    setFgTarget(null);
    await Promise.all([finishedGoods.reload(), finishedHistory.reload(), upcoming.reload()]);
  }

  async function confirmReturn(record: SalesReturn, v: InspectionValues) {
    await call(`/orders/sales-returns/${record.return_id}/confirm`, "PUT", {
      accepted_quantity: v.quantity,
      warehouse_id: v.warehouseId,
      item_condition: v.condition,
      remarks: v.remarks || null,
      ...(v.reorderLevel !== null ? { reorder_level: v.reorderLevel } : {}),
    });
    notify("Sales Return inspection completed.");
    setReturnTarget(null);
    await Promise.all([salesReturns.reload(), returnHistory.reload()]);
  }

  function askRelease(request: MaterialRequest) {
    setConfirm({
      title: `Release Material Request #${request.MR_ID}?`,
      message: "All requested materials will be released to Production.",
      confirmLabel: "Release materials",
      onConfirm: async () => {
        const data = await call(`/orders/material-requests/${request.MR_ID}/release`, "POST");
        notify(data?.message || "Materials released successfully.");
        setConfirm(null);
        setMrTarget(null);
        await Promise.all([materialRequests.reload(), materialReleases.reload()]);
      },
    });
  }

  function askSalesAction(order: SalesOrder, action: "accept" | "prepare" | "release") {
    const text = {
      accept: ["Accept Sales Order", "Accept this Sales Order?", "Accept order"],
      prepare: ["Check stock / prepare", "Check stock and prepare this Sales Order?", "Prepare order"],
      release: ["Release to Sales", "Release this PC to Sales?", "Release"],
    }[action];
    setConfirm({
      title: `${text[0]} #${order.order_id}`,
      message: text[1],
      confirmLabel: text[2],
      onConfirm: async () => {
        const data = await call(`/orders/sales-orders/${order.order_id}/${action}`, "POST");
        notify(data?.message || "Sales Order updated successfully.");
        setConfirm(null);
        await salesOrders.reload();
      },
    });
  }

  /* ---------------- Column definitions ---------------- */

  const upcomingCols: Column<UpcomingStock>[] = [
    { header: "Item", primary: true, cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    { header: "Type", cell: (r) => (r.ItemType === "Raw" ? "Raw Material" : r.ItemType === "Finished" ? "Finished Good" : r.ItemType) },
    { header: "Warehouse", cell: (r) => r.Warehouse_Name },
    { header: "Stock / Reorder", cell: (r) => `${r.quantity_on_hand} / ${r.reorder_level}` },
    { header: "Status", cell: (r) => <Badge tone={r.stock_status === "Low Stock" ? "red" : "yellow"}>{r.stock_status}</Badge> },
    {
      header: "Action",
      action: true,
      cell: (r) =>
        r.RR_ID != null ? (
          <Badge tone="blue">Request sent</Badge>
        ) : (
          <button type="button" className={btnPrimary} onClick={() => openRestock(r)}>
            Request
          </button>
        ),
    },
  ];

  const incomingCols: Column<RestockRequest>[] = [
    { header: "Request", primary: true, cell: (r) => `#${r.RR_ID}` },
    { header: "Item", cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    { header: "Quantity", cell: (r) => r.Quantity },
    { header: "Warehouse", cell: (r) => r.Warehouse_Name },
    { header: "Approved By", cell: (r) => r.approved_by ?? "-" },
    { header: "Status", cell: (r) => <Badge tone="blue">{r.status}</Badge> },
  ];

  const prCols: Column<PurchaseRequest>[] = [
    { header: "PR", primary: true, cell: (r) => `PR #${r.PR_ID}` },
    { header: "Item", cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    { header: "Quantity", cell: (r) => r.QuantityRequested },
    { header: "Warehouse", cell: (r) => r.Warehouse_Name },
    { header: "Date Issued", cell: (r) => date(r.DateIssued) },
    { header: "Status", cell: (r) => <Badge tone="blue">{r.Status}</Badge> },
  ];

  const poCols: Column<PurchaseOrder>[] = [
    { header: "PO", primary: true, cell: (r) => `PO #${r.PO_ID}` },
    { header: "PR", cell: (r) => `#${r.PR_ID}` },
    { header: "Supplier", cell: (r) => r.SupplierName },
    { header: "Quoted", cell: (r) => peso(r.QuotedAmount) },
    { header: "Total", cell: (r) => peso(r.Total_Amount) },
    { header: "Delivery Terms", cell: (r) => r.DeliveryTerms },
    { header: "Order Date", cell: (r) => date(r.OrderDate) },
  ];

  const grCols: Column<GoodsReceived>[] = [
    { header: "Receipt", primary: true, cell: (r) => <span className="font-semibold">GR #{r.GR_ID}<Sub>{r.SupplierName} · PO #{r.PO_ID}</Sub></span> },
    { header: "Requested", cell: (r) => r.RequestedQuantity },
    { header: "Received", cell: (r) => r.QuantityReceived ?? "-" },
    { header: "Condition", cell: (r) => r.ItemCondition ?? "-" },
    { header: "Received Date", cell: (r) => date(r.ReceivedDate) },
    { header: "Status", cell: (r) => { const st = goodsReceivedStatus(r); return <Badge tone={st.tone}>{st.label}</Badge>; } },
    {
      header: "Action",
      action: true,
      cell: (r) =>
        r.InspectionStatus === "Stock Confirmed" ? (
          <button type="button" className={btnSecondary} onClick={() => setGrView(r)}>
            View
          </button>
        ) : (
          <button type="button" className={btnPrimary} onClick={() => setGrTarget(r)}>
            Inspect
          </button>
        ),
    },
  ];

  const mrCols: Column<MaterialRequest>[] = [
    { header: "Request", primary: true, cell: (r) => <span className="font-semibold">Material Request #{r.MR_ID}<Sub>Production Order #{r.productionID}</Sub></span> },
    { header: "Materials", cell: (r) => r.materials.length },
    { header: "Required Date", cell: (r) => date(r.RequiredDate) },
    { header: "Readiness", cell: (r) => { const rd = readiness(r); return <Badge tone={rd.tone}>{rd.label}</Badge>; } },
    {
      header: "Action",
      action: true,
      cell: (r) => (
        <button type="button" className={btnPrimary} onClick={() => setMrTarget(r)}>
          Review
        </button>
      ),
    },
  ];

  const releaseCols: Column<MaterialRelease>[] = [
    { header: "Request", primary: true, cell: (r) => <span className="font-semibold">Material Request #{r.MR_ID}<Sub>Production Order #{r.productionID}</Sub></span> },
    { header: "Released By", cell: (r) => r.ReleasedBy ?? "-" },
    { header: "Released", cell: (r) => dateTime(r.ReleasedAt) },
    { header: "Received By", cell: (r) => r.ReceivedBy ?? "-" },
    { header: "Received", cell: (r) => dateTime(r.ReceivedAt) },
    { header: "Status", cell: (r) => <Badge tone={r.Status === "Received" ? "green" : "blue"}>{r.Status}</Badge> },
    {
      header: "Action",
      action: true,
      cell: (r) => (
        <button type="button" className={btnSecondary} onClick={() => setReleaseTarget(r)}>
          Materials
        </button>
      ),
    },
  ];

  const puCols: Column<ProductionUpdate>[] = [
    { header: "Product", primary: true, cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    { header: "Production", cell: (r) => `#${r.Production_ID}${r.ProductionOrder_ID ? ` (Order #${r.ProductionOrder_ID})` : ""}` },
    { header: "Warehouse", cell: (r) => r.Warehouse_Name },
    { header: "Produced / Required", cell: (r) => `${r.QuantityProduced} / ${r.QuantityRequired}` },
    { header: "Start", cell: (r) => date(r.StartDate) },
    { header: "Deadline", cell: (r) => date(r.Deadline) },
    { header: "Status", cell: (r) => <Badge>{r.status}</Badge> },
  ];

  const fgCols: Column<FinishedGood>[] = [
    { header: "Product", primary: true, cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    { header: "Production", cell: (r) => `#${r.Production_ID}` },
    { header: "Warehouse", cell: (r) => r.Warehouse_Name },
    { header: "Produced", cell: (r) => r.QuantityProduced },
    { header: "Deadline", cell: (r) => date(r.Deadline) },
    {
      header: "Action",
      action: true,
      cell: (r) => (
        <button type="button" className={btnPrimary} onClick={() => setFgTarget(r)}>
          Inspect
        </button>
      ),
    },
  ];

  const soCols: Column<SalesOrder>[] = [
    { header: "Order", primary: true, cell: (r) => <span className="font-semibold">SO #{r.order_id}<Sub>{r.CustomerName}</Sub></span> },
    { header: "Order Date", cell: (r) => date(r.order_date) },
    { header: "Items", cell: (r) => r.items.length },
    { header: "Total", cell: (r) => peso(r.total_amount) },
    { header: "Status", cell: (r) => <Badge tone={r.status === "Pending" ? "yellow" : r.status === "Waiting for Stock" ? "yellow" : r.status === "Released to Sales" || r.status === "Completed" ? "green" : "blue"}>{r.status}</Badge> },
    { header: "Delivery", cell: (r) => <DeliveryBadge status={r.delivery_status} /> },
    {
      header: "Action",
      action: true,
      cell: (r) => (
        <button type="button" className={btnPrimary} onClick={() => setSoTargetId(r.order_id)}>
          Open
        </button>
      ),
    },
  ];

  const returnCols: Column<SalesReturn>[] = [
    { header: "Item", primary: true, cell: (r) => <span className="font-semibold">{r.Item_Name}<Sub>Return #{r.return_id} · {r.SKU}</Sub></span> },
    { header: "Invoice", cell: (r) => `#${r.invoice_id}` },
    { header: "Returned Qty", cell: (r) => r.quantity },
    { header: "Amount", cell: (r) => peso(r.return_amount) },
    { header: "Return Date", cell: (r) => date(r.return_date) },
    { header: "Reason", wide: true, cell: (r) => r.reason || "No reason provided." },
    {
      header: "Action",
      action: true,
      cell: (r) => (
        <button type="button" className={btnPrimary} onClick={() => setReturnTarget(r)}>
          Inspect
        </button>
      ),
    },
  ];

  const fgHistoryCols: Column<FinishedGoodHistory>[] = [
    { header: "Product", primary: true, cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    { header: "Production", cell: (r) => `#${r.Production_ID}` },
    { header: "Warehouse", cell: (r) => r.Warehouse_Name },
    { header: "Produced", cell: (r) => r.ProducedQuantity },
    { header: "Accepted", cell: (r) => <span className="font-semibold text-green-700">{r.AcceptedQuantity ?? 0}</span> },
    { header: "Not added", cell: (r) => <span className="font-semibold text-red-700">{Math.max(0, r.ProducedQuantity - (r.AcceptedQuantity ?? 0))}</span> },
    { header: "Inspected By", cell: (r) => r.LoggedBy || "-" },
    { header: "Date", cell: (r) => dateTime(r.LogDate) },
    { header: "Remarks", wide: true, cell: (r) => r.Remarks || "-" },
  ];

  const historyCols: Column<SalesReturnHistory>[] = [
    { header: "Item", primary: true, cell: (r) => <span className="font-semibold">{r.Item_Name}<Sub>Return #{r.Return_ID} · {r.SKU}</Sub></span> },
    { header: "Invoice", cell: (r) => `#${r.invoice_id}` },
    { header: "Returned", cell: (r) => r.ReturnedQuantity },
    { header: "Accepted", cell: (r) => <span className="font-semibold text-green-700">{r.AcceptedQuantity}</span> },
    { header: "Rejected", cell: (r) => <span className="font-semibold text-red-700">{r.RejectedQuantity}</span> },
    { header: "Warehouse", cell: (r) => r.Warehouse_Name },
    { header: "Inspected By", cell: (r) => r.LoggedBy || "-" },
    { header: "Date", cell: (r) => dateTime(r.LogDate) },
    { header: "Remarks", wide: true, cell: (r) => r.Remarks || "-" },
  ];

  /* ---------------- Section content ---------------- */

  let content: ReactNode = null;
  switch (section) {
    case "Upcoming Requests":
      content = <DataList rows={upcomingSorted} columns={upcomingCols} rowKey={(r) => r.STOCK_ID} loading={upcoming.loading} error={upcoming.error} emptyText="No low-stock or approaching-reorder items." />;
      break;
    case "Incoming Requests":
      content = <DataList rows={rawIncoming} columns={incomingCols} rowKey={(r) => r.RR_ID} loading={incoming.loading} error={incoming.error} emptyText="No incoming Raw Material requests." />;
      break;
    case "Purchase Requests":
      content = <DataList rows={purchaseRequests.data} columns={prCols} rowKey={(r) => r.PR_ID} loading={purchaseRequests.loading} error={purchaseRequests.error} emptyText="No purchase requests." />;
      break;
    case "Purchase Orders":
      content = <DataList rows={purchaseOrders.data} columns={poCols} rowKey={(r) => r.PO_ID} loading={purchaseOrders.loading} error={purchaseOrders.error} emptyText="No purchase orders." />;
      break;
    case "Goods Received":
      content = <DataList rows={goodsSorted} columns={grCols} rowKey={(r) => r.GR_ID} loading={goodsReceived.loading} error={goodsReceived.error} emptyText="No goods received records." />;
      break;
    case "Material Requests":
      content = <DataList rows={materialSorted} columns={mrCols} rowKey={(r) => r.MR_ID} loading={materialRequests.loading} error={materialRequests.error} emptyText="No pending material requests." />;
      break;
    case "Material Release":
      content = <DataList rows={releasesSorted} columns={releaseCols} rowKey={(r) => r.MR_ID} loading={materialReleases.loading} error={materialReleases.error} emptyText="No released material requests." />;
      break;
    case "Production Updates":
      content = <DataList rows={productionUpdates.data} columns={puCols} rowKey={(r) => r.Production_ID} loading={productionUpdates.loading} error={productionUpdates.error} emptyText="No production records." />;
      break;
    case "Finished Goods Received":
      content = (
        <div className="space-y-8">
          <DataList rows={finishedGoods.data} columns={fgCols} rowKey={(r) => r.Production_ID} loading={finishedGoods.loading} error={finishedGoods.error} emptyText="No completed Finished Goods waiting for inspection." />
          <div>
            <h3 className="mb-3 text-base font-bold text-[#1F3338]">Inspection history</h3>
            <DataList rows={finishedHistory.data} columns={fgHistoryCols} rowKey={(r) => r.LogID} loading={finishedHistory.loading} error={finishedHistory.error} emptyText="No completed inspections yet." />
          </div>
        </div>
      );
      break;
    case "Sales Orders":
      content = <DataList rows={pendingSales} columns={soCols} rowKey={(r) => r.order_id} loading={salesOrders.loading} error={salesOrders.error} emptyText="No pending Sales Orders." />;
      break;
    case "Preparing Orders":
      content = (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", "All"],
                ["action", "Needs action"],
                ["progress", "In progress"],
                ["done", "Done"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={prepFilter === key}
                onClick={() => setPrepFilter(key)}
                className={`min-h-[40px] rounded-full border px-4 text-sm font-semibold transition-colors ${
                  prepFilter === key
                    ? "border-[#365f68] bg-[#365f68] text-white"
                    : "border-[#B9CDD2] bg-white text-[#2B4D55] hover:bg-[#F2F7F8]"
                }`}
              >
                {label} <span className="ml-1 opacity-80">{prepCounts[key]}</span>
              </button>
            ))}
          </div>
          <DataList key={prepFilter} rows={prepShown} columns={soCols} rowKey={(r) => r.order_id} loading={salesOrders.loading} error={salesOrders.error} emptyText="No orders in this group." />
        </div>
      );
      break;
    case "Sales Returns":
      content = (
        <div className="space-y-8">
          <DataList rows={salesReturns.data} columns={returnCols} rowKey={(r) => r.return_id} loading={salesReturns.loading} error={salesReturns.error} emptyText="No Sales Returns waiting for inspection." />
          <div>
            <h3 className="mb-3 text-base font-bold text-[#1F3338]">Inspection history</h3>
            <DataList rows={returnHistory.data} columns={historyCols} rowKey={(r) => r.LogID} loading={returnHistory.loading} error={returnHistory.error} emptyText="No completed return inspections yet." />
          </div>
        </div>
      );
      break;
  }

  const tabBtn = (active: boolean, size: "lg" | "sm") =>
    `shrink-0 whitespace-nowrap rounded-full font-semibold transition-colors ${
      size === "lg" ? "min-h-[44px] px-5 text-sm" : "min-h-[40px] px-4 text-sm"
    } ${
      active
        ? size === "lg"
          ? "bg-[#365f68] text-white"
          : "bg-[#668d98] text-white"
        : "bg-[#F2F7F8] text-[#2B4D55] hover:bg-[#DCE7EA]"
    }`;

  const countBadge = (label: string) =>
    counts[label] > 0 ? (
      <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
        {counts[label]}
      </span>
    ) : null;

  return (
    <DashboardLayout title="Orders" description="">
      <div className="flex h-full min-h-0 flex-col gap-3">
        {/* Tabs */}
        <div className="shrink-0 space-y-2">
          <div role="tablist" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {departments.map((d) => (
              <button
                key={d}
                role="tab"
                aria-selected={dept === d}
                onClick={() => changeDept(d)}
                className={tabBtn(dept === d, "lg")}
              >
                {d}
                {countBadge(d)}
              </button>
            ))}
          </div>

          {dept !== "Upcoming Requests" && (
            <div role="tablist" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {tabs[dept].map((s) => (
                <button
                  key={s}
                  role="tab"
                  aria-selected={section === s}
                  onClick={() => setSection(s)}
                  className={tabBtn(section === s, "sm")}
                >
                  {s}
                  {countBadge(s)}
                </button>
              ))}
            </div>
          )}

          <p className="text-sm text-[#4A656B]">{descriptions[section]}</p>
        </div>

        {/* List */}
        <div key={section} className="min-h-0 flex-1 overflow-y-auto">
          {content}
        </div>
      </div>

      {/* ---------------- Pop-ups ---------------- */}

      {restockItem && (
        <Modal
          title="Send Restock Request"
          subtitle={`${restockItem.Item_Name} · ${restockItem.SKU}`}
          onClose={() => setRestockItem(null)}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={() => setRestockItem(null)}>
                Cancel
              </button>
              <button type="button" className={btnPrimary} disabled={restockBusy} onClick={submitRestock}>
                {restockBusy
                  ? "Sending..."
                  : restockItem.ItemType === "Raw"
                    ? "Send to Procurement"
                    : "Send to Production"}
              </button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#F2F7F8] p-4 sm:grid-cols-4">
            <Info label="Warehouse">{restockItem.Warehouse_Name}</Info>
            <Info label="Available">{restockItem.quantity_on_hand}</Info>
            <Info label="Reorder level">{restockItem.reorder_level}</Info>
            <Info label="Status">{restockItem.stock_status}</Info>
          </div>
          <div className="mt-5">
            <Field label="Quantity to request">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                autoFocus
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          {restockError && <FormError>{restockError}</FormError>}
        </Modal>
      )}

      {grTarget && (
        <InspectionModal
          title={`Inspect GR #${grTarget.GR_ID}`}
          subtitle={`${grTarget.SupplierName} · PO #${grTarget.PO_ID}`}
          facts={[
            { label: "Requested quantity", value: grTarget.RequestedQuantity },
            { label: "Received date", value: date(grTarget.ReceivedDate) },
            { label: "Status", value: grTarget.InspectionStatus },
          ]}
          maxQty={grTarget.RequestedQuantity}
          qtyLabel="Quantity received"
          shortfallNeedsRemarks
          askReorder
          submitLabel="Confirm Stock"
          onSubmit={(v) => confirmGoodsReceived(grTarget, v)}
          onClose={() => setGrTarget(null)}
        />
      )}

      {grView && (
        <Modal
          title={`GR #${grView.GR_ID}`}
          subtitle={`${grView.SupplierName} · PO #${grView.PO_ID}`}
          onClose={() => setGrView(null)}
          footer={<button type="button" className={btnSecondary} onClick={() => setGrView(null)}>Close</button>}
        >
          <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#F2F7F8] p-4 sm:grid-cols-3">
            <Info label="Requested">{grView.RequestedQuantity}</Info>
            <Info label="Accepted">{grView.QuantityReceived ?? "-"}</Info>
            <Info label="Condition">{grView.ItemCondition ?? "-"}</Info>
            <Info label="Inspected by">{grView.ReceivedBy ?? "-"}</Info>
            <Info label="Date">{dateTime(grView.ReceivedDate)}</Info>
            <Info label="Status">{goodsReceivedStatus(grView).label}</Info>
          </div>
          <div className="mt-4">
            <p className="text-[13px] font-medium text-[#4A656B]">Remarks</p>
            <p className="mt-1 text-sm text-[#1F3338]">{grView.Remarks || "No remarks."}</p>
          </div>
        </Modal>
      )}

      {fgTarget && (
        <InspectionModal
          title={`Inspect ${fgTarget.Item_Name}`}
          subtitle={`Production #${fgTarget.Production_ID} · ${fgTarget.SKU}`}
          facts={[
            { label: "Produced quantity", value: fgTarget.QuantityProduced },
            { label: "Warehouse", value: fgTarget.Warehouse_Name },
            { label: "Deadline", value: date(fgTarget.Deadline) },
          ]}
          maxQty={fgTarget.QuantityProduced}
          qtyLabel="Accepted quantity"
          defaultQty={String(fgTarget.QuantityProduced)}
          shortfallNeedsRemarks
          askReorder
          submitLabel="Confirm Inspection"
          onSubmit={(v) => confirmFinishedGood(fgTarget, v)}
          onClose={() => setFgTarget(null)}
        />
      )}

      {returnTarget && (
        <InspectionModal
          title={`Inspect Return #${returnTarget.return_id}`}
          subtitle={`${returnTarget.Item_Name} · ${returnTarget.SKU}`}
          facts={[
            { label: "Returned quantity", value: returnTarget.quantity },
            { label: "Invoice", value: `#${returnTarget.invoice_id}` },
            { label: "Return amount", value: peso(returnTarget.return_amount) },
            { label: "Customer's reason", value: returnTarget.reason || "No reason provided." },
          ]}
          maxQty={returnTarget.quantity}
          qtyLabel="Accepted quantity"
          shortfallNeedsRemarks
          warehouses={returnWarehouses.data}
          askReorder
          submitLabel="Complete Inspection"
          onSubmit={(v) => confirmReturn(returnTarget, v)}
          onClose={() => setReturnTarget(null)}
        />
      )}

      {mrTarget && (() => {
        const ready =
          mrTarget.materials.length > 0 &&
          mrTarget.materials.every((m) => m.availability_status === "Ready to Release");
        const materialCols: Column<RequestedMaterial>[] = [
          { header: "Material", primary: true, cell: (m) => <ItemCell name={m.Item_Name} sku={m.SKU} /> },
          { header: "Requested", cell: (m) => m.QuantityRequested },
          { header: "Available", cell: (m) => m.total_available },
          { header: "Missing", cell: (m) => m.missing_quantity },
          { header: "Availability", cell: (m) => <Badge tone={availabilityTone(m.availability_status)}>{m.availability_status}</Badge> },
          {
            header: "Stock by warehouse",
            wide: true,
            cell: (m) => (
              <span className="block text-sm font-normal">
                {m.warehouses.map((w) => (
                  <span key={w.WH_ID} className="block">
                    {w.Warehouse_Name}: <b>{w.quantity_on_hand}</b>
                  </span>
                ))}
              </span>
            ),
          },
        ];
        return (
          <Modal
            size="lg"
            title={`Material Request #${mrTarget.MR_ID}`}
            subtitle={`Production Order #${mrTarget.productionID} · requested ${date(mrTarget.DateRequested)} · required ${date(mrTarget.RequiredDate)}`}
            onClose={() => setMrTarget(null)}
            footer={
              <>
                <button type="button" className={btnSecondary} onClick={() => setMrTarget(null)}>
                  Close
                </button>
                <button type="button" className={btnPrimary} disabled={!ready} onClick={() => askRelease(mrTarget)}>
                  Release materials
                </button>
              </>
            }
          >
            <DataList rows={mrTarget.materials} columns={materialCols} rowKey={(m) => m.IM_ID} emptyText="No materials." pageSize={50} />
            <p className="mt-4 text-sm font-medium text-[#4A656B]">
              {ready
                ? "All requested materials are ready for release."
                : "Resolve stock shortages or transfers before releasing."}
            </p>
          </Modal>
        );
      })()}

      {releaseTarget && (() => {
        const cols: Column<ReleasedMaterial>[] = [
          { header: "Material", primary: true, cell: (m) => <ItemCell name={m.Item_Name} sku={m.SKU} /> },
          { header: "Requested", cell: (m) => m.QuantityRequested },
          { header: "Released", cell: (m) => m.ReleasedQuantity ?? "-" },
          { header: "Actual received", cell: (m) => m.ActualQuantity ?? "-" },
          { header: "Warehouse", cell: (m) => m.Warehouse_Name ?? "-" },
        ];
        return (
          <Modal
            size="lg"
            title={`Material Request #${releaseTarget.MR_ID}`}
            subtitle={`Production Order #${releaseTarget.productionID} · released by ${releaseTarget.ReleasedBy ?? "-"} · received by ${releaseTarget.ReceivedBy ?? "-"}`}
            onClose={() => setReleaseTarget(null)}
            footer={<button type="button" className={btnSecondary} onClick={() => setReleaseTarget(null)}>Close</button>}
          >
            <DataList rows={releaseTarget.materials} columns={cols} rowKey={(m) => m.IM_ID} emptyText="No materials." pageSize={50} />
          </Modal>
        );
      })()}

      {soTarget && (() => {
        const itemCols: Column<SalesOrderItem>[] = [
          { header: "Item", primary: true, cell: (i) => <ItemCell name={i.Item_Name} sku={i.SKU} /> },
          { header: "Requested", cell: (i) => i.QuantityRequested },
          { header: "In Warehouse A (reference)", cell: (i) => i.AvailableStock },
          { header: "Stock", cell: (i) => <Badge tone={i.AvailableStock >= i.QuantityRequested ? "green" : "red"}>{i.AvailableStock >= i.QuantityRequested ? "Sufficient" : "Insufficient"}</Badge> },
        ];
        return (
          <Modal
            size="lg"
            title={`Sales Order #${soTarget.order_id}`}
            subtitle={soTarget.status}
            onClose={() => setSoTargetId(null)}
            footer={
              <>
                <button type="button" className={btnSecondary} onClick={() => setSoTargetId(null)}>
                  Close
                </button>
                {soTarget.status === "Pending" && (
                  <button type="button" className={btnPrimary} onClick={() => askSalesAction(soTarget, "accept")}>
                    Accept Order
                  </button>
                )}
                {soTarget.status === "Waiting for Stock" && (
                  <button type="button" className={btnPrimary} onClick={() => askSalesAction(soTarget, "prepare")}>
                    Check Stock / Prepare
                  </button>
                )}
                {soTarget.status === "Preparing" && (
                  <button type="button" className={btnSuccess} onClick={() => askSalesAction(soTarget, "release")}>
                    Release to Sales
                  </button>
                )}
              </>
            }
          >
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#F2F7F8] p-4 sm:grid-cols-4">
              <Info label="Customer">{soTarget.CustomerName}</Info>
              <Info label="Contact">{soTarget.CustomerContact || "-"}</Info>
              <Info label="Order date">{date(soTarget.order_date)}</Info>
              <Info label="Total">{peso(soTarget.total_amount)}</Info>
            </div>

            <div className="mt-4 rounded-xl border border-[#DCE7EA] p-4">
              <h3 className="text-sm font-bold text-[#1F3338]">Delivery</h3>
              {soTarget.delivery_id ? (
                <div className="mt-2 grid grid-cols-3 gap-4">
                  <Info label="Delivery ID">#{soTarget.delivery_id}</Info>
                  <Info label="Status">{soTarget.delivery_status || "Pending"}</Info>
                  <Info label="Warehouse ID">{soTarget.delivery_WH_ID ?? "-"}</Info>
                </div>
              ) : (
                <p className="mt-1 text-sm text-[#4A656B]">
                  Delivery information appears once Sales confirms the stock reservation.
                </p>
              )}
            </div>

            <h3 className="mb-2 mt-5 text-sm font-bold text-[#1F3338]">
              Finished PC items ({soTarget.items.length})
            </h3>
            <DataList rows={soTarget.items} columns={itemCols} rowKey={(i) => i.IM_ID} emptyText="No items." pageSize={50} />

            {soTarget.status === "Accepted" && (
              <p className="mt-4 text-sm font-medium text-[#4A656B]">
                Accepted by Sales. Sales will forward it to Inventory for stock checking.
              </p>
            )}
            {soTarget.status === "Waiting for Stock" && (
              <p className="mt-4 text-sm font-medium text-amber-700">
                Forwarded by Sales. Check the stock, then press Check Stock / Prepare.
              </p>
            )}
            {soTarget.status === "Released to Sales" && (
              <p className="mt-4 text-sm font-semibold text-green-700">
                {soTarget.delivery_status === "received-customer"
                  ? "The customer has received this order."
                  : soTarget.delivery_status === "received-sales"
                    ? "Sales has received the PC. Waiting for customer pickup."
                    : "PC released to Sales. Waiting for Sales to receive it."}
              </p>
            )}
          </Modal>
        );
      })()}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}

      <Toast toast={toast} />
    </DashboardLayout>
  );
}
