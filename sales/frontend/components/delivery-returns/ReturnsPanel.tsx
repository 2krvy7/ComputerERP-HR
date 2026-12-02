
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  customerAPI,
  invoiceAPI,
  salesOrderAPI,
  salesReturnAPI,
} from "../../lib/api";

import type { Customer } from "../../types/customer";
import type { SalesInvoice } from "../../types/invoice";
import type { SalesOrder, SalesOrderItem } from "../../types/order";
import type {
  SalesReturn,
  SalesReturnCreate,
  SalesReturnRefund,
  SalesReturnRefundMethod,
} from "../../types/return";

const money = (amount: string | number) =>
  `₱${Number(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getTodayDate = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getLocalDateTime = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16);
};

const formatReturnDate = (dateValue: string) => {
  const datePart = String(dateValue).split("T")[0];
  const [year, month, day] = datePart.split("-");

  if (!year || !month || !day) return datePart;

  return `${month}/${day}/${year}`;
};

const formatDateTime = (dateValue: string | null | undefined) => {
  if (!dateValue) return "—";

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const statusClass = (value: string) => {
  switch (value) {
    case "Accepted":
      return "bg-blue-100 text-blue-700";
    case "Completed":
      return "bg-green-100 text-green-700";
    case "Rejected":
      return "bg-red-100 text-red-700";
    case "Pending":
      return "bg-amber-100 text-amber-700";
    case "Not Required":
      return "bg-gray-100 text-gray-600";
    default:
      return "bg-gray-100 text-gray-600";
  }
};

export default function ReturnsPage() {
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [items, setItems] = useState<SalesOrderItem[]>([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processingRefund, setProcessingRefund] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [orderDetailId, setOrderDetailId] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [returnAmount, setReturnAmount] = useState("");

  const [selectedReturn, setSelectedReturn] =
    useState<SalesReturn | null>(null);

  const [showRefundForm, setShowRefundForm] = useState(false);
  const [refundMethod, setRefundMethod] =
    useState<SalesReturnRefundMethod>("Cash");
  const [refundReference, setRefundReference] = useState("");
  const [refundedAt, setRefundedAt] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        returnData,
        orderData,
        invoiceData,
        customerData,
        itemData,
      ] = await Promise.all([
        salesReturnAPI.getAll(),
        salesOrderAPI.getAll(),
        invoiceAPI.getAll(),
        customerAPI.getAll(),
        salesOrderAPI.getItems(),
      ]);

      setReturns(returnData);
      setOrders(orderData);
      setInvoices(invoiceData);
      setCustomers(customerData);
      setItems(itemData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load sales returns."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setReturnDate(getTodayDate());
    void loadData();
  }, [loadData]);

  const orderMap = useMemo(
    () => new Map(orders.map((order) => [order.order_id, order])),
    [orders]
  );

  const customerMap = useMemo(
    () =>
      new Map(
        customers.map((customer) => [
          customer.customer_id,
          customer,
        ])
      ),
    [customers]
  );

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.IM_ID, item])),
    [items]
  );

  const invoiceMap = useMemo(
    () => new Map(invoices.map((invoice) => [invoice.order_id, invoice])),
    [invoices]
  );

  const returnedQuantities = useMemo(() => {
    const totals = new Map<number, number>();

    returns.forEach((record) => {
      if (record.status === "Rejected") return;

      const current = totals.get(record.Order_Detail_ID) ?? 0;

      totals.set(
        record.Order_Detail_ID,
        current + record.quantity
      );
    });

    return totals;
  }, [returns]);

  const availableDetails = useMemo(
    () =>
      orders
        .filter((order) => invoiceMap.has(order.order_id))
        .filter((order) => order.status !== "Cancelled")
        .flatMap((order) =>
          order.details
            .filter((detail) => {
              const returned =
                returnedQuantities.get(detail.order_detail_id) ?? 0;

              return returned < detail.quantity;
            })
            .map((detail) => ({
              ...detail,
              order,
              remaining:
                detail.quantity -
                (returnedQuantities.get(detail.order_detail_id) ?? 0),
            }))
        ),
    [orders, invoiceMap, returnedQuantities]
  );

  const selectedDetail = availableDetails.find(
    (detail) => detail.order_detail_id === Number(orderDetailId)
  );

  const selectedInvoice = selectedDetail
    ? invoiceMap.get(selectedDetail.order_id)
    : undefined;

  const calculatedAmount =
    selectedDetail && Number(quantity) > 0
      ? (Number(selectedDetail.line_total) /
          selectedDetail.quantity) *
        Number(quantity)
      : 0;

  const totalReturnedAmount = returns.reduce(
    (sum, record) => sum + Number(record.return_amount ?? 0),
    0
  );

  const totalReturnedItems = returns.reduce(
    (sum, record) => sum + record.quantity,
    0
  );

  const pendingRefunds = returns.filter(
    (record) => record.adjustment?.refund_status === "Pending"
  ).length;

  const filteredReturns = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return returns;

    return returns.filter((record) => {
      const relatedOrder = orderMap.get(
        orders.find((order) =>
          order.details.some(
            (detail) =>
              detail.order_detail_id === record.Order_Detail_ID
          )
        )?.order_id ?? -1
      );

      const customerName = relatedOrder
        ? customerMap.get(relatedOrder.customer_id)?.name ?? ""
        : "";

      const relatedDetail = relatedOrder?.details.find(
        (detail) =>
          detail.order_detail_id === record.Order_Detail_ID
      );

      const itemName = relatedDetail
        ? itemMap.get(relatedDetail.IM_ID)?.Item_Name ?? ""
        : "";

      return (
        String(record.return_id).includes(term) ||
        String(record.invoice_id).includes(term) ||
        String(relatedOrder?.order_id ?? "").includes(term) ||
        customerName.toLowerCase().includes(term) ||
        itemName.toLowerCase().includes(term) ||
        record.status.toLowerCase().includes(term) ||
        (record.adjustment?.refund_status ?? "")
          .toLowerCase()
          .includes(term)
      );
    });
  }, [returns, orders, orderMap, customerMap, itemMap]);

  function resetForm() {
    setOrderDetailId("");
    setReturnDate(getTodayDate());
    setQuantity("1");
    setReason("");
    setReturnAmount("");
    setShowForm(false);
  }

  function closeRefundForm() {
    setShowRefundForm(false);
    setSelectedReturn(null);
    setRefundMethod("Cash");
    setRefundReference("");
    setRefundedAt("");
  }

  async function handleCreateReturn() {
    setError("");
    setSuccess("");

    if (!selectedDetail || !selectedInvoice) {
      setError("Please select an available sales order item.");
      return;
    }

    const returnQuantity = Number(quantity);

    if (!Number.isInteger(returnQuantity) || returnQuantity <= 0) {
      setError("Return quantity must be a positive whole number.");
      return;
    }

    if (returnQuantity > selectedDetail.remaining) {
      setError(
        `Only ${selectedDetail.remaining} item(s) remain eligible for return.`
      );
      return;
    }

    if (!returnDate) {
      setError("Please select a return date.");
      return;
    }

    if (
      returnAmount.trim() &&
      (!Number.isFinite(Number(returnAmount)) ||
        Number(returnAmount) < 0)
    ) {
      setError("Please enter a valid non-negative return amount.");
      return;
    }

    const data: SalesReturnCreate = {
      Order_Detail_ID: selectedDetail.order_detail_id,
      invoice_id: selectedInvoice.invoice_id,
      return_date: returnDate,
      quantity: returnQuantity,
      reason: reason.trim() || null,
      return_amount: returnAmount.trim()
        ? Number(returnAmount)
        : null,
    };

    setSaving(true);

    try {
      await salesReturnAPI.create(data);
      resetForm();
      setSuccess("Sales return successfully created.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create sales return."
      );
    } finally {
      setSaving(false);
    }
  }

  function openRefundForm(record: SalesReturn) {
    setError("");
    setSuccess("");
    setSelectedReturn(record);
    setRefundMethod("Cash");
    setRefundReference("");
    setRefundedAt(getLocalDateTime());
    setShowRefundForm(true);
  }

  async function handleProcessRefund() {
    setError("");
    setSuccess("");

    if (!selectedReturn?.adjustment) {
      setError("Return adjustment details could not be found.");
      return;
    }

    if (!refundedAt) {
      setError("Please select the actual refund date and time.");
      return;
    }

    if (
      refundMethod === "E-Wallet" &&
      !refundReference.trim()
    ) {
      setError("An E-Wallet transaction reference is required.");
      return;
    }

    const refundData: SalesReturnRefund = {
      refund_method: refundMethod,
      refund_reference: refundReference.trim() || null,
      refunded_at: new Date(refundedAt).toISOString(),
    };

    setProcessingRefund(true);

    try {
      await salesReturnAPI.processRefund(
        selectedReturn.return_id,
        refundData
      );

      closeRefundForm();
      setSuccess("Refund successfully recorded.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process refund."
      );
    } finally {
      setProcessingRefund(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6 text-gray-900 md:p-10">
      <div className="mx-auto max-w-7xl space-y-8">
        <header>
          <div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold">Sales Returns</h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage customer returns, inspections, adjustments, and refunds.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setError("");
                setSuccess("");
                setShowForm(true);
              }}
              disabled={availableDetails.length === 0}
              className="rounded-lg bg-gray-900 px-5 py-3 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Create Sales Return
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-gray-200 bg-gray-100 p-5">
            <p className="text-sm text-gray-500">Total Returns</p>
            <p className="mt-2 text-2xl font-semibold">
              {returns.length}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-100 p-5">
            <p className="text-sm text-gray-500">Total Returned Amount</p>
            <p className="mt-2 text-2xl font-semibold">
              {money(totalReturnedAmount)}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-100 p-5">
            <p className="text-sm text-gray-500">Total Returned Items</p>
            <p className="mt-2 text-2xl font-semibold">
              {totalReturnedItems}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-100 p-5">
            <p className="text-sm text-gray-500">Pending Refunds</p>
            <p className="mt-2 text-2xl font-semibold">
              {pendingRefunds}
            </p>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">Sales Return History</h2>
              <p className="mt-1 text-sm text-gray-500">
                View return requests, Inventory inspections, adjustments, and refunds.
              </p>
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search return, order, item, or customer..."
              className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm outline-none focus:border-gray-900 sm:max-w-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-5 py-4 font-medium">Return No.</th>
                  <th className="px-5 py-4 font-medium">Order No.</th>
                  <th className="px-5 py-4 font-medium">Customer</th>
                  <th className="px-5 py-4 font-medium">Returned Item</th>
                  <th className="px-5 py-4 font-medium">Return Date</th>
                  <th className="px-5 py-4 font-medium">Quantity</th>
                  <th className="px-5 py-4 font-medium">Return Amount</th>
                  <th className="px-5 py-4 font-medium">Status</th>
                  <th className="px-5 py-4 text-center font-medium">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-10 text-center text-gray-500">
                      Loading sales returns...
                    </td>
                  </tr>
                ) : filteredReturns.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-10 text-center text-gray-500">
                      No sales returns found.
                    </td>
                  </tr>
                ) : (
                  filteredReturns.map((record) => {
                    const relatedOrder = orders.find((order) =>
                      order.details.some(
                        (detail) =>
                          detail.order_detail_id === record.Order_Detail_ID
                      )
                    );

                    const relatedDetail = relatedOrder?.details.find(
                      (detail) =>
                        detail.order_detail_id === record.Order_Detail_ID
                    );

                    const customer = relatedOrder
                      ? customerMap.get(relatedOrder.customer_id)
                      : undefined;

                    const item = relatedDetail
                      ? itemMap.get(relatedDetail.IM_ID)
                      : undefined;

                    const adjustment = record.adjustment;

                    return (
                      <tr key={record.return_id} className="align-top hover:bg-gray-50">
                        <td className="px-5 py-4 font-medium">
                          RET-{String(record.return_id).padStart(4, "0")}
                        </td>

                        <td className="px-5 py-4">
                          {relatedOrder
                            ? `SO-${String(relatedOrder.order_id).padStart(4, "0")}`
                            : "—"}
                        </td>

                        <td className="px-5 py-4">
                          {customer?.name ?? "Unknown customer"}
                        </td>

                        <td className="px-5 py-4">
                          {item?.Item_Name ?? `Item #${relatedDetail?.IM_ID ?? "—"}`}
                          {item?.SKU && (
                            <p className="mt-1 text-xs text-gray-500">
                              {item.SKU}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          {formatReturnDate(record.return_date)}
                        </td>

                        <td className="px-5 py-4">
                          {record.quantity}
                          {adjustment && (
                            <p className="mt-1 text-xs text-gray-500">
                              Accepted: {adjustment.accepted_quantity}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4 font-medium">
                          {money(record.return_amount ?? 0)}
                          {adjustment && (
                            <p className="mt-1 text-xs text-gray-500">
                              Adjusted: {money(adjustment.adjusted_amount)}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusClass(record.status)}`}
                          >
                            {record.status}
                          </span>

                          {adjustment && (
                            <p className="mt-2 text-xs text-gray-500">
                              Refund: {adjustment.refund_status}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex flex-col items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedReturn(record)}
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs font-medium hover:bg-gray-100"
                            >
                              View Details
                            </button>

                            {adjustment?.refund_status === "Pending" && (
                              <button
                                type="button"
                                onClick={() => openRefundForm(record)}
                                className="w-full rounded-md bg-gray-900 px-3 py-2 text-xs font-medium text-white hover:bg-gray-700"
                              >
                                Process Refund
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">Create Sales Return</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Record an item returned by a customer.
                </p>
              </div>

              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="text-gray-500 hover:text-gray-900"
                aria-label="Close form"
              >
                ×
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Sales Order Item
                </label>

                <select
                  value={orderDetailId}
                  onChange={(e) => {
                    setOrderDetailId(e.target.value);
                    setQuantity("1");
                    setReturnAmount("");
                  }}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                >
                  <option value="">Select order item</option>

                  {availableDetails.map((detail) => {
                    const item = itemMap.get(detail.IM_ID);

                    return (
                      <option
                        key={detail.order_detail_id}
                        value={detail.order_detail_id}
                      >
                        SO-{String(detail.order_id).padStart(4, "0")}
                        {" — "}
                        {item?.Item_Name ?? `Item #${detail.IM_ID}`}
                        {" — "}
                        {detail.remaining} remaining
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedDetail && (
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-sm text-gray-500">Selected Item</p>

                  <p className="mt-1 font-semibold">
                    {itemMap.get(selectedDetail.IM_ID)?.Item_Name ??
                      `Item #${selectedDetail.IM_ID}`}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-gray-500">Ordered Quantity</p>
                      <p className="font-medium">{selectedDetail.quantity}</p>
                    </div>

                    <div>
                      <p className="text-gray-500">Remaining Quantity</p>
                      <p className="font-medium">{selectedDetail.remaining}</p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-gray-500">
                    Invoice: SI-{String(selectedInvoice?.invoice_id).padStart(4, "0")}
                  </p>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Return Quantity
                </label>

                <input
                  type="number"
                  min="1"
                  max={selectedDetail?.remaining ?? 1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Return Date
                </label>

                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Reason for Return
                </label>

                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  placeholder="Enter the reason for returning the item..."
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Return Amount (Optional)
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={returnAmount}
                  onChange={(e) => setReturnAmount(e.target.value)}
                  placeholder="Leave blank for automatic calculation"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />

                <p className="mt-2 text-xs text-gray-500">
                  Estimated amount: {money(calculatedAmount)}.
                  Leave blank to let the backend calculate it.
                </p>
              </div>

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-200 pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => void handleCreateReturn()}
                  disabled={saving || availableDetails.length === 0}
                  className="rounded-lg bg-gray-900 px-5 py-3 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Create Return"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedReturn && !showRefundForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">
                  Return Details — RET-{String(selectedReturn.return_id).padStart(4, "0")}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Return request, inspection, adjustment, and refund information.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedReturn(null)}
                className="text-gray-500 hover:text-gray-900"
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            <div className="space-y-5">
              <section className="rounded-lg border border-gray-200 p-4">
                <h3 className="mb-3 font-semibold">Return Request</h3>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Invoice No.</p>
                    <p className="mt-1 font-medium">
                      SI-{String(selectedReturn.invoice_id).padStart(4, "0")}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500">Return Date</p>
                    <p className="mt-1 font-medium">
                      {formatReturnDate(selectedReturn.return_date)}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500">Requested Quantity</p>
                    <p className="mt-1 font-medium">{selectedReturn.quantity}</p>
                  </div>

                  <div>
                    <p className="text-gray-500">Return Amount</p>
                    <p className="mt-1 font-medium">
                      {money(selectedReturn.return_amount ?? 0)}
                    </p>
                  </div>

                  <div className="col-span-2">
                    <p className="text-gray-500">Reason</p>
                    <p className="mt-1 font-medium">
                      {selectedReturn.reason || "No reason provided"}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500">Return Status</p>
                    <span className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusClass(selectedReturn.status)}`}>
                      {selectedReturn.status}
                    </span>
                  </div>
                </div>
              </section>

              <section className="rounded-lg border border-gray-200 p-4">
                <h3 className="mb-3 font-semibold">Inventory Inspection</h3>

                {selectedReturn.adjustment ? (
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">Accepted Quantity</p>
                      <p className="mt-1 font-medium">
                        {selectedReturn.adjustment.accepted_quantity}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-500">Item Condition</p>
                      <p className="mt-1 font-medium">
                        {selectedReturn.adjustment.item_condition}
                      </p>
                    </div>

                    <div className="col-span-2">
                      <p className="text-gray-500">Inspection Remarks</p>
                      <p className="mt-1 font-medium">
                        {selectedReturn.adjustment.inspection_remarks ||
                          "No inspection remarks"}
                      </p>
                    </div>

                    <div className="col-span-2">
                      <p className="text-gray-500">Inspected At</p>
                      <p className="mt-1 font-medium">
                        {formatDateTime(selectedReturn.adjustment.processed_at)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    Waiting for Inventory inspection.
                  </p>
                )}
              </section>

              <section className="rounded-lg border border-gray-200 p-4">
                <h3 className="mb-3 font-semibold">Financial Adjustment</h3>

                {selectedReturn.adjustment ? (
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">Adjusted Amount</p>
                      <p className="mt-1 font-semibold">
                        {money(selectedReturn.adjustment.adjusted_amount)}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-500">AR Reduction</p>
                      <p className="mt-1 font-semibold">
                        {money(selectedReturn.adjustment.ar_reduction_amount)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    Financial adjustment will appear after Inventory inspection.
                  </p>
                )}
              </section>

              <section className="rounded-lg border border-gray-200 p-4">
                <h3 className="mb-3 font-semibold">Refund Details</h3>

                {selectedReturn.adjustment ? (
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">Refund Amount</p>
                      <p className="mt-1 font-semibold">
                        {money(selectedReturn.adjustment.refund_amount)}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-500">Refund Status</p>
                      <span className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusClass(selectedReturn.adjustment.refund_status)}`}>
                        {selectedReturn.adjustment.refund_status}
                      </span>
                    </div>

                    <div>
                      <p className="text-gray-500">Refund Method</p>
                      <p className="mt-1 font-medium">
                        {selectedReturn.adjustment.refund_method || "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-500">Reference Number</p>
                      <p className="mt-1 font-medium">
                        {selectedReturn.adjustment.refund_reference || "—"}
                      </p>
                    </div>

                    <div className="col-span-2">
                      <p className="text-gray-500">Refund Date</p>
                      <p className="mt-1 font-medium">
                        {formatDateTime(selectedReturn.adjustment.refunded_at)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    Refund details will appear after inspection.
                  </p>
                )}
              </section>

              <div className="flex justify-end gap-3 border-t border-gray-200 pt-5">
                {selectedReturn.adjustment?.refund_status === "Pending" && (
                  <button
                    type="button"
                    onClick={() => openRefundForm(selectedReturn)}
                    className="rounded-lg bg-gray-900 px-5 py-3 text-sm font-medium text-white hover:bg-gray-700"
                  >
                    Process Refund
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedReturn(null)}
                  className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium hover:bg-gray-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showRefundForm && selectedReturn?.adjustment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">Process Customer Refund</h2>
                <p className="mt-1 text-sm text-gray-500">
                  RET-{String(selectedReturn.return_id).padStart(4, "0")}
                </p>
              </div>

              <button
                type="button"
                onClick={closeRefundForm}
                disabled={processingRefund}
                className="text-gray-500 hover:text-gray-900"
                aria-label="Close refund form"
              >
                ×
              </button>
            </div>

            <div className="space-y-5">
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Refund Amount</p>
                <p className="mt-1 text-2xl font-semibold">
                  {money(selectedReturn.adjustment.refund_amount)}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Record this only after the customer has actually received the refund.
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Refund Method
                </label>

                <select
                  value={refundMethod}
                  onChange={(e) =>
                    setRefundMethod(
                      e.target.value as SalesReturnRefundMethod
                    )
                  }
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                >
                  <option value="Cash">Cash</option>
                  <option value="E-Wallet">E-Wallet</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  {refundMethod === "E-Wallet"
                    ? "E-Wallet Transaction Reference"
                    : "Reference Number (Optional)"}
                </label>

                <input
                  type="text"
                  value={refundReference}
                  onChange={(e) => setRefundReference(e.target.value)}
                  required={refundMethod === "E-Wallet"}
                  maxLength={100}
                  placeholder={
                    refundMethod === "E-Wallet"
                      ? "Enter transaction reference"
                      : "Optional reference number"
                  }
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />

                {refundMethod === "E-Wallet" && (
                  <p className="mt-2 text-xs text-gray-500">
                    An E-Wallet transaction reference is required.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Actual Refund Date and Time
                </label>

                <input
                  type="datetime-local"
                  value={refundedAt}
                  onChange={(e) => setRefundedAt(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />
              </div>

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-200 pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={closeRefundForm}
                  disabled={processingRefund}
                  className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => void handleProcessRefund()}
                  disabled={
                    processingRefund ||
                    !refundedAt ||
                    (refundMethod === "E-Wallet" &&
                      !refundReference.trim())
                  }
                  className="rounded-lg bg-gray-900 px-5 py-3 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {processingRefund ? "Processing..." : "Confirm Refund"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
