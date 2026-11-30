"use client";

import { Fragment, useEffect, useState } from "react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import { Pagination, usePagination } from "@/components/pagination";

const mainTabs = [
  "Upcoming Requests",
  "Procurement",
  "Production",
  "Sales",
] as const;

type MainTab = (typeof mainTabs)[number];

const departmentSections = {
  Procurement: [
    "Purchase Requests",
    "Purchase Orders",
    "Goods Received",
  ],
  Production: [
    "Material Requests",
    "Material Release",
    "Production Updates",
    "Finished Goods Received",
  ],
  Sales: [
    "Sales Orders",
    "Preparing Orders",
    "Sales Returns",
  ],
};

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

type SalesReturnInspectionInput = {
  acceptedQuantity: string;
  warehouseId: string;
  itemCondition: "Good" | "Partial" | "Damaged" | "";
  remarks: string;
  reorderLevel: string;
};

type InspectionInput = {
  quantityReceived: string;
  itemCondition: "Good" | "Partial" | "Damaged" | "";
  remarks: string;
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

const sectionDescriptions: Record<string, string> = {
  "Upcoming Requests":
    "Monitor low-stock Raw Materials and Finished Goods across warehouses and send replenishment requests to the responsible department.",

  "Purchase Requests":
    "Monitor incoming Raw Material requests and purchase requests created by Procurement.",

  "Purchase Orders":
    "View and monitor purchase orders created by Procurement.",

  "Goods Received":
    "Inspect delivered items, record accepted quantities, and process stock in.",

  "Material Requests":
    "View material requests submitted by the Production department.",

  "Material Release":
    "Monitor and record raw materials released from the warehouse.",

  "Production Updates":
    "Monitor production progress and material usage.",

  "Finished Goods Received":
    "Record finished products received from Production into the warehouse.",

  "Sales Orders":
    "View customer orders submitted by the Sales department.",

  "Preparing Orders":
  "Check finished PC stock, prepare accepted customer orders, and release completed preparations to Sales.",

  "Sales Returns":
    "Inspect returned products and record accepted items.",
};

export default function OrdersPage() {
  const [activeDepartment, setActiveDepartment] = useState<MainTab>("Upcoming Requests");
  const [activeSection, setActiveSection] = useState("Upcoming Requests");
  const [purchaseRequestTab, setPurchaseRequestTab] = useState("Incoming Requests");

  // Incoming Requests
  const [incomingRequests, setIncomingRequests] = useState<RestockRequest[]>([]);
  const [incomingLoading, setIncomingLoading] = useState(true);
  const [incomingError, setIncomingError] = useState("");

  // Upcoming Requests
  const [upcomingRequests, setUpcomingRequests] = useState<UpcomingStock[]>([]);
  const [upcomingLoading, setUpcomingLoading] = useState(true);
  const [upcomingError, setUpcomingError] = useState("");
  const [requestQuantities, setRequestQuantities] = useState<Record<number, string>>({});
  const [submittingStock, setSubmittingStock] = useState<number | null>(null);

  // Purchase Requests
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [purchaseRequestsLoading, setPurchaseRequestsLoading] = useState(true);
  const [purchaseRequestsError, setPurchaseRequestsError] = useState("");

  // Purchase Orders
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [purchaseOrdersLoading, setPurchaseOrdersLoading] = useState(true);
  const [purchaseOrdersError, setPurchaseOrdersError] = useState("");

  // Goods Received
  const [goodsReceived, setGoodsReceived] = useState<GoodsReceived[]>([]);
  const [goodsReceivedLoading, setGoodsReceivedLoading] = useState(true);
  const [goodsReceivedError, setGoodsReceivedError] = useState("");
  const [inspectionInputs, setInspectionInputs] = useState<
    Record<number, InspectionInput>>({});

  // Material Requests
  const [materialRequests, setMaterialRequests] = useState<MaterialRequest[]>([]);
  const [materialRequestsLoading, setMaterialRequestsLoading] = useState(true);
  const [materialRequestsError, setMaterialRequestsError] = useState("");

  // Material Releases
  const [materialReleases, setMaterialReleases] = useState<MaterialRelease[]>([]);
  const [materialReleasesLoading, setMaterialReleasesLoading] = useState(true);
  const [materialReleasesError, setMaterialReleasesError] = useState("");
  const [releasingMR, setReleasingMR] = useState<number | null>(null);
  
  // Production Updates
  const [productionUpdates, setProductionUpdates] = useState<ProductionUpdate[]>([]);
  const [productionUpdatesLoading, setProductionUpdatesLoading] = useState(true);
  const [productionUpdatesError, setProductionUpdatesError] = useState("");

  const [finishedGoods, setFinishedGoods] = useState<FinishedGood[]>([]);
  const [finishedGoodsLoading, setFinishedGoodsLoading] = useState(true);
  const [finishedGoodsError, setFinishedGoodsError] = useState("");

  // Sales Orders
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([]);
  const [salesOrdersLoading, setSalesOrdersLoading] = useState(true);
  const [salesOrdersError, setSalesOrdersError] = useState("");
  const [processingSalesOrder, setProcessingSalesOrder] = useState<number | null>(null);
  const [expandedSalesOrder, setExpandedSalesOrder] = useState<number | null>(null);

  // Sales Returns
  const [salesReturns, setSalesReturns] = useState<SalesReturn[]>([]);
  const [salesReturnsLoading, setSalesReturnsLoading] = useState(true);
  const [salesReturnsError, setSalesReturnsError] = useState("");

  const [returnWarehouses, setReturnWarehouses] = useState<ReturnWarehouse[]>([]);
  const [returnInspectionInputs, setReturnInspectionInputs] = useState<Record<number, SalesReturnInspectionInput>>({});
  const [confirmingReturn, setConfirmingReturn] = useState<number | null>(null);

  const [salesReturnHistory, setSalesReturnHistory] = useState<SalesReturnHistory[]>([]);
  const [salesReturnHistoryLoading, setSalesReturnHistoryLoading] = useState(true);
  const [salesReturnHistoryError, setSalesReturnHistoryError] = useState("");

  // Expanded rows
  const [expandedMR, setExpandedMR] = useState<number | null>(null);
  const [expandedRelease, setExpandedRelease] = useState<number | null>(null);

  // Fetch Sales Orders
useEffect(() => {
  const fetchSalesOrders = async () => {
    try {
      const response = await apiFetch("/orders/sales-orders");

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.detail || "Failed to load Sales Orders.");
      }

      const data: SalesOrder[] = await response.json();
      setSalesOrders(data);
    } catch (error) {
      setSalesOrdersError(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setSalesOrdersLoading(false);
    }
  };

  fetchSalesOrders();
}, []);
  
  // Fetch Sales Returns and available warehouses
  useEffect(() => {
    const fetchSalesReturns = async () => {
      try {
        setSalesReturnsLoading(true);
        setSalesReturnsError("");

        const [returnsResponse, warehousesResponse] = await Promise.all([
          apiFetch("/orders/sales-returns"),
          apiFetch("/orders/return-warehouses"),
        ]);

        const returnsData = await returnsResponse.json().catch(() => null);
        const warehousesData = await warehousesResponse.json().catch(() => null);

        if (!returnsResponse.ok) {
          throw new Error(
            returnsData?.detail || "Failed to load Sales Returns."
          );
        }

        if (!warehousesResponse.ok) {
          throw new Error(
            warehousesData?.detail || "Failed to load warehouses."
          );
        }

        setSalesReturns(returnsData || []);
        setReturnWarehouses(warehousesData || []);
      } catch (error) {
        setSalesReturnsError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setSalesReturnsLoading(false);
      }
    };

    fetchSalesReturns();
  }, []);

  // Fetch Sales Returns History
useEffect(() => {
  const fetchSalesReturnHistory = async () => {
    try {
      setSalesReturnHistoryLoading(true);
      setSalesReturnHistoryError("");

      const response = await apiFetch(
        "/orders/sales-returns/history"
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Failed to load Sales Returns History."
        );
      }

      setSalesReturnHistory(data || []);
    } catch (error) {
      setSalesReturnHistoryError(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setSalesReturnHistoryLoading(false);
    }
  };

  fetchSalesReturnHistory();
}, []);

  // Inspection inputs
  const [confirmingGR, setConfirmingGR] =
    useState<number | null>(null);

  const [confirmingProduction, setConfirmingProduction] =
  useState<number | null>(null);

  // Fetch Incoming Requests
  useEffect(() => {
    const fetchIncomingRequests = async () => {
      try {
        const response = await apiFetch(
          "/orders/incoming-requests"
        );

        if (!response.ok) {
          throw new Error("Failed to load incoming requests.");
        }

        const data = await response.json();
        setIncomingRequests(data);
      } catch (error) {
        setIncomingError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setIncomingLoading(false);
      }
    };

    fetchIncomingRequests();
  }, []);

  // Fetch Upcoming Requests
  useEffect(() => {
    const fetchUpcomingRequests = async () => {
      try {
        const response = await apiFetch(
          "/orders/upcoming-requests"
        );

        if (!response.ok) {
          throw new Error("Failed to load upcoming requests.");
        }

        const data = await response.json();
        setUpcomingRequests(data);
      } catch (error) {
        setUpcomingError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setUpcomingLoading(false);
      }
    };

    fetchUpcomingRequests();
  }, []);

  // Fetch Purchase Requests
  useEffect(() => {
    const fetchPurchaseRequests = async () => {
      try {
        const response = await apiFetch(
          "/orders/purchase-requests"
        );

        if (!response.ok) {
          throw new Error("Failed to load purchase requests.");
        }

        const data = await response.json();
        setPurchaseRequests(data);
      } catch (error) {
        setPurchaseRequestsError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setPurchaseRequestsLoading(false);
      }
    };

    fetchPurchaseRequests();
  }, []);

  // Fetch Purchase Orders
  useEffect(() => {
    const fetchPurchaseOrders = async () => {
      try {
        const response = await apiFetch(
          "/orders/purchase-orders"
        );

        if (!response.ok) {
          throw new Error("Failed to load purchase orders.");
        }

        const data = await response.json();
        setPurchaseOrders(data);
      } catch (error) {
        setPurchaseOrdersError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setPurchaseOrdersLoading(false);
      }
    };

    fetchPurchaseOrders();
  }, []);

  // Fetch Goods Received
  useEffect(() => {
    const fetchGoodsReceived = async () => {
      try {
        const response = await apiFetch(
          "/orders/goods-received"
        );

        if (!response.ok) {
          throw new Error("Failed to load goods received records.");
        }

        const data = await response.json();
        setGoodsReceived(data);
      } catch (error) {
        setGoodsReceivedError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setGoodsReceivedLoading(false);
      }
    };

    fetchGoodsReceived();
  }, []);

  // Fetch Production Material Requests
  useEffect(() => {
    const fetchMaterialRequests = async () => {
      try {
        const response = await apiFetch(
          "/orders/material-requests"
        );

        if (!response.ok) {
          const data = await response.json().catch(() => null);

          throw new Error(
            data?.detail || "Failed to load material requests."
          );
        }

        const data: MaterialRequest[] = await response.json();

        setMaterialRequests(data);
      } catch (error) {
        setMaterialRequestsError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setMaterialRequestsLoading(false);
      }
    };

    fetchMaterialRequests();
  }, []);

  // Fetch Material Releases
  useEffect(() => {
    const fetchMaterialReleases = async () => {
      try {
        const response = await apiFetch("/orders/material-releases");

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw new Error(
            data?.detail || "Failed to load material release records."
          );
        }

        const data: MaterialRelease[] = await response.json();
        setMaterialReleases(data);
      } catch (error) {
        setMaterialReleasesError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setMaterialReleasesLoading(false);
      }
    };

    fetchMaterialReleases();
  }, []);

  // Fetch Production Updates
useEffect(() => {
  const fetchProductionUpdates = async () => {
    try {
      const response = await apiFetch("/orders/production-updates");

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Failed to load Production Updates."
        );
      }

      setProductionUpdates(data);
    } catch (error) {
      setProductionUpdatesError(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setProductionUpdatesLoading(false);
    }
  };

  fetchProductionUpdates();
}, []);

// Fetch Finished Goods
useEffect(() => {
  const fetchFinishedGoods = async () => {
    try {
      const response = await apiFetch("/orders/finished-goods");
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Failed to load Finished Goods."
        );
      }

      setFinishedGoods(data);
    } catch (error) {
      setFinishedGoodsError(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setFinishedGoodsLoading(false);
    }
  };

  fetchFinishedGoods();
}, []);

  // Release Production Material Request
  const handleReleaseMaterialRequest = async (request: MaterialRequest) => {
    const allMaterialsReady =
      request.materials.length > 0 &&
      request.materials.every(
        (material) =>
          material.availability_status === "Ready to Release"
      );

    if (!allMaterialsReady) {
      alert(
        "This request cannot be released yet. All materials must be Ready to Release."
      );
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to release all materials for Material Request #${request.MR_ID}?`
    );

    if (!confirmed) return;

    try {
      setReleasingMR(request.MR_ID);

      const response = await apiFetch(
        `/orders/material-requests/${request.MR_ID}/release`,
        {
          method: "POST",
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Failed to release materials."
        );
      }

      alert(data?.message || "Materials released successfully.");

      // Refresh pending Material Requests.
      const requestsResponse = await apiFetch(
        "/orders/material-requests"
      );

      if (requestsResponse.ok) {
        setMaterialRequests(await requestsResponse.json());
      }

      // Refresh Material Release history.
      const releasesResponse = await apiFetch(
        "/orders/material-releases"
      );

      if (releasesResponse.ok) {
        setMaterialReleases(await releasesResponse.json());
      }
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setReleasingMR(null);
    }
  };

// Sales Return Inspection
  const handleSalesReturnInspection = async (returnId: number) => {
    const input = returnInspectionInputs[returnId];

    if (!input) {
      alert("Please complete the inspection form.");
      return;
    }

    const acceptedQuantity = Number(input.acceptedQuantity);

    if (
      input.acceptedQuantity.trim() === "" ||
      !Number.isInteger(acceptedQuantity) ||
      acceptedQuantity < 0
    ) {
      alert("Please enter a valid accepted quantity.");
      return;
    }

    const selectedReturn = salesReturns.find(
      (record) => record.return_id === returnId
    );

    if (!selectedReturn) {
      alert("Sales Return record not found.");
      return;
    }

    if (acceptedQuantity > selectedReturn.quantity) {
      alert("Accepted quantity cannot exceed the returned quantity.");
      return;
    }

    if (!input.warehouseId) {
      alert("Please select a warehouse.");
      return;
    }

    if (!input.itemCondition) {
      alert("Please select the item condition.");
      return;
    }

    const remarks = input.remarks.trim();

    if (
      (acceptedQuantity < selectedReturn.quantity ||
        input.itemCondition === "Partial" ||
        input.itemCondition === "Damaged") &&
      !remarks
    ) {
      alert(
        "Remarks are required for rejected quantities, Partial items, or Damaged items."
      );
      return;
    }

    const payload = {
      accepted_quantity: acceptedQuantity,
      warehouse_id: Number(input.warehouseId),
      item_condition: input.itemCondition,
      remarks: remarks || null,
      ...(input.reorderLevel.trim() !== ""
        ? { reorder_level: Number(input.reorderLevel) }
        : {}),
    };

    if (
      input.reorderLevel.trim() !== "" &&
      (!Number.isInteger(Number(input.reorderLevel)) ||
        Number(input.reorderLevel) < 0)
    ) {
      alert("Please enter a valid reorder level.");
      return;
    }

    try {
      setConfirmingReturn(returnId);

      const response = await apiFetch(
        `/orders/sales-returns/${returnId}/confirm`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Failed to complete Sales Return inspection."
        );
      }

      alert(data?.message || "Sales Return inspection completed.");

      // Refresh Sales Returns History
try {
  const historyResponse = await apiFetch(
    "/orders/sales-returns/history"
  );

  const historyData = await historyResponse.json().catch(() => null);

  if (!historyResponse.ok) {
    throw new Error(
      historyData?.detail || "Unable to refresh Sales Returns History."
    );
  }

  setSalesReturnHistory(historyData || []);
  setSalesReturnHistoryError("");
} catch (error) {
  setSalesReturnHistoryError(
    error instanceof Error
      ? error.message
      : "Unable to refresh Sales Returns History."
  );
}

      // Remove the inspected return from the pending list.
      setSalesReturns((previous) =>
        previous.filter((record) => record.return_id !== returnId)
      );

      // Clear its inspection form.
      setReturnInspectionInputs((previous) => {
        const updated = { ...previous };
        delete updated[returnId];
        return updated;
      });
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setConfirmingReturn(null);
    }
  };

  // Sales Order Actions
const handleSalesOrderAction = async (
  orderId: number,
  action: "accept" | "prepare" | "release"
) => {
  const actionLabels = {
    accept: "accept this Sales Order",
    prepare: "prepare this Sales Order",
    release: "release this PC to Sales",
  };

  const confirmed = window.confirm(
    `Are you sure you want to ${actionLabels[action]}?`
  );

  if (!confirmed) return;

  try {
    setProcessingSalesOrder(orderId);

    const response = await apiFetch(
      `/orders/sales-orders/${orderId}/${action}`,
      {
        method: "POST",
      }
    );

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.detail || `Failed to ${action} Sales Order.`
      );
    }

    alert(data?.message || "Sales Order updated successfully.");

    // Refresh Sales Orders
    const refreshResponse = await apiFetch(
      "/orders/sales-orders"
    );

    const refreshedData = await refreshResponse.json().catch(() => null);

    if (!refreshResponse.ok) {
      throw new Error(
        refreshedData?.detail || "Unable to refresh Sales Orders."
      );
    }

    setSalesOrders(refreshedData);
    setSalesOrdersError("");
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setProcessingSalesOrder(null);
  }
};

  // Change Main Tab
  const handleDepartmentChange = (tab: MainTab) => {
    setActiveDepartment(tab);

    if (tab === "Upcoming Requests") {
      setActiveSection("Upcoming Requests");
    } else {
      setActiveSection(departmentSections[tab][0]);
    }
  };
  
  // Send Restock Request
  const handleSendRestockRequest = async (item: UpcomingStock) => {
    const quantityInput = requestQuantities[item.STOCK_ID];
    const quantity = Number(quantityInput);

    if (
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      alert("Please enter a valid requested quantity.");
      return;
    }

    if (
      item.ItemType !== "Raw" &&
      item.ItemType !== "Finished"
    ) {
      alert("Unsupported item type.");
      return;
    }

    try {
      setSubmittingStock(item.STOCK_ID);

      console.log("Selected item:", {
        STOCK_ID: item.STOCK_ID,
        IM_ID: item.IM_ID,
        Item_Name: item.Item_Name,
        ItemType: item.ItemType,
        quantity: quantity,
      });

      const response = await apiFetch("/orders/restock-requests",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            stock_id: item.STOCK_ID,
            quantity: quantity,
          }),
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Failed to send the restock request."
        );
      }

      alert(
        item.ItemType === "Raw"
          ? "Request sent to Procurement successfully."
          : "Request sent to Production successfully."
      );

      setRequestQuantities((prev) => ({
        ...prev,
        [item.STOCK_ID]: "",
      }));

      // Refresh Upcoming Requests
      const refreshResponse = await apiFetch(
        "/orders/upcoming-requests"
      );

      if (refreshResponse.ok) {
        const refreshedData = await refreshResponse.json();
        setUpcomingRequests(refreshedData);
      }
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setSubmittingStock(null);
    }
  };

  // Calculate Inspection Details
  const updateInspectionInput = (
  grId: number,
  field: keyof InspectionInput,
  value: string
) => {
  setInspectionInputs((previous) => ({
    ...previous,
    [grId]: {
      quantityReceived: previous[grId]?.quantityReceived ?? "",
      itemCondition: previous[grId]?.itemCondition ?? "",
      remarks: previous[grId]?.remarks ?? "",
      [field]: value,
    },
  }));
};
  
// Confirm Goods Received
const handleConfirmStock = async (record: GoodsReceived) => {
  const inspection = inspectionInputs[record.GR_ID];

  if (!inspection) {
    alert("Please complete the inspection details.");
    return;
  }

  const quantityReceived = Number(inspection.quantityReceived);

  if (
    inspection.quantityReceived.trim() === "" ||
    !Number.isInteger(quantityReceived) ||
    quantityReceived < 0 ||
    quantityReceived > record.RequestedQuantity
  ) {
    alert("Please enter a valid received quantity.");
    return;
  }

  if (!inspection.itemCondition) {
    alert("Please select the item condition.");
    return;
  }

  if (
    ["Partial", "Damaged"].includes(inspection.itemCondition) &&
    !inspection.remarks.trim()
  ) {
    alert("Remarks are required for Partial or Damaged items.");
    return;
  }

  try {
    setConfirmingGR(record.GR_ID);

    const response = await apiFetch(
      `/orders/goods-received/${record.GR_ID}/confirm-count`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity_received: quantityReceived,
          item_condition: inspection.itemCondition,
          remarks: inspection.remarks.trim() || null,
        }),
      }
    );

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.detail || "Failed to confirm received stock."
      );
    }

    alert("Goods Received and stock confirmation completed successfully.");

    const refreshResponse = await apiFetch("/orders/goods-received");

    if (refreshResponse.ok) {
      setGoodsReceived(await refreshResponse.json());
    }

    const upcomingResponse = await apiFetch("/orders/upcoming-requests");

    if (upcomingResponse.ok) {
      setUpcomingRequests(await upcomingResponse.json());
    }

    setInspectionInputs((previous) => {
      const updated = { ...previous };
      delete updated[record.GR_ID];
      return updated;
    });
  } catch (error) {
    alert(
      error instanceof Error ? error.message : "Something went wrong."
    );
  } finally {
    setConfirmingGR(null);
  }
};

// Confirm Finished Goods Received
const handleConfirmFinishedGood = async (record: FinishedGood) => {
  const inspection = inspectionInputs[record.Production_ID];

  if (!inspection || inspection.quantityReceived.trim() === "") {
    alert("Please enter the accepted quantity.");
    return;
  }

  const quantityReceived = Number(inspection.quantityReceived);

  if (
    !Number.isInteger(quantityReceived) ||
    quantityReceived < 0 ||
    quantityReceived > record.QuantityProduced
  ) {
    alert(
      `Accepted quantity must be between 0 and ${record.QuantityProduced}.`
    );
    return;
  }

  if (!inspection.itemCondition) {
    alert("Please select the item condition.");
    return;
  }

  if (
    (
      quantityReceived < record.QuantityProduced ||
      inspection.itemCondition === "Partial" ||
      inspection.itemCondition === "Damaged"
    ) &&
    !inspection.remarks.trim()
  ) {
    alert("Please provide remarks for partial or damaged items.");
    return;
  }

  try {
    setConfirmingProduction(record.Production_ID);

    const response = await apiFetch(
      `/orders/finished-goods/${record.Production_ID}/confirm`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          quantity_received: quantityReceived,
          item_condition: inspection.itemCondition,
          remarks: inspection.remarks.trim() || null,
        }),
      }
    );

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.detail || "Failed to confirm Finished Goods."
      );
    }

    alert("Finished Goods inspection confirmed successfully.");

    setInspectionInputs((previous) => {
      const updated = { ...previous };
      delete updated[record.Production_ID];
      return updated;
    });

    const [finishedGoodsResponse, upcomingResponse] = await Promise.all([
      apiFetch("/orders/finished-goods"),
      apiFetch("/orders/upcoming-requests"),
    ]);

    if (finishedGoodsResponse.ok) {
      setFinishedGoods(await finishedGoodsResponse.json());
    }

    if (upcomingResponse.ok) {
      setUpcomingRequests(await upcomingResponse.json());
    }
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setConfirmingProduction(null);
  }
};

  const getInspectionStatusLabel = (record: GoodsReceived) => {
  return record.InspectionStatus;
  };

  const isInspectionCompleted = (record: GoodsReceived) => {
    return record.InspectionStatus === "Stock Confirmed";
  };

  // Only Raw Material requests belong in Procurement.
  const procurementIncomingRequests = incomingRequests.filter(
    (request) => request.ItemType === "Raw"
  );

  // Sales Orders: Show only orders waiting for Inventory acceptance.
const pendingSalesOrders = salesOrders.filter(
  (order) => order.status === "Pending"
);

// Preparing Orders: Show accepted orders that are still being processed.
const preparingSalesOrders = salesOrders.filter(
  (order) =>
    ["Accepted", "Waiting for Stock", "Preparing", "Released to Sales"].includes(
      order.status
    )
);

// Display the correct orders based on the selected Sales tab.
const displayedSalesOrders =
  activeSection === "Sales Orders"
    ? pendingSalesOrders
    : preparingSalesOrders;

  // ---- Paging (5 rows per page; cards 3 per page) ----
  const upcomingPg = usePagination(upcomingRequests, 5);
  const incPg = usePagination(procurementIncomingRequests, 5);
  const prPg = usePagination(purchaseRequests, 5);
  const poPg = usePagination(purchaseOrders, 5);
  const grPg = usePagination(goodsReceived, 6);
  const mrPg = usePagination(materialRequests, 5);
  const relPg = usePagination(materialReleases, 3);
  const puPg = usePagination(productionUpdates, 5);
  const fgPg = usePagination(finishedGoods, 5);
  const soPg = usePagination(displayedSalesOrders, 3);
  const retPg = usePagination(salesReturns, 3);
  const histPg = usePagination(salesReturnHistory, 5);

  // Go back to page 1 when the user switches tab / section.
  useEffect(() => {
    soPg.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  // The pager for whatever list is currently on screen.
  const activePager =
    activeDepartment === "Upcoming Requests"
      ? upcomingPg
      : activeSection === "Purchase Requests"
        ? purchaseRequestTab === "Incoming Requests" ? incPg : prPg
        : activeSection === "Purchase Orders" ? poPg
        : activeSection === "Goods Received" ? grPg
        : activeSection === "Material Requests" ? mrPg
        : activeSection === "Material Release" ? relPg
        : activeSection === "Production Updates" ? puPg
        : activeSection === "Finished Goods Received" ? fgPg
        : activeSection === "Sales Orders" || activeSection === "Preparing Orders" ? soPg
        : null; // Sales Returns pages itself (two lists on that screen)

  return (
    <DashboardLayout
      title="Orders"
      description="Monitor transactions and requests across Upcoming Requests, Procurement, Production, and Sales."
    >
      <div className="space-y-6">

        {/* Main Tabs */}
        <div className="flex flex-wrap gap-3 border-b border-[#DCE7EA] pb-3">
          {mainTabs.map((tab) => (
            <button
              key={tab}
              onClick={() => handleDepartmentChange(tab)}
              className={`rounded-full px-6 py-3 text-sm font-bold transition-colors ${
                activeDepartment === tab
                  ? "bg-[#365f68] text-white"
                  : "bg-[#F2F7F8] text-[#587176] hover:bg-[#DCE7EA]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Department Subtabs */}
        {activeDepartment !== "Upcoming Requests" && (
          <div className="flex flex-wrap gap-2">
            {departmentSections[activeDepartment].map((section) => (
              <button
                key={section}
                onClick={() => setActiveSection(section)}
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                  activeSection === section
                    ? "bg-[#668d98] text-white"
                    : "bg-[#F2F7F8] text-[#587176] hover:bg-[#DCE7EA]"
                }`}
              >
                {section}
              </button>
            ))}
          </div>
        )}

        {/* Content Area */}
        <div className="min-h-[350px] rounded-2xl border border-[#DCE7EA] bg-white p-6">

          {/* Content Heading */}
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#668d98]">
              {activeDepartment === "Upcoming Requests"
                ? "Inventory Monitoring"
                : activeDepartment}
            </p>

            <h2 className="mt-1 text-xl font-bold text-[#1F3338]">
              {activeSection}
            </h2>

            <p className="mt-2 text-sm text-[#587176]">
              {sectionDescriptions[activeSection]}
            </p>
          </div>

          {/* Upcoming Requests */}
          {activeDepartment === "Upcoming Requests" && (
            <div className="overflow-x-auto rounded-xl border border-[#DCE7EA]">
              {upcomingLoading ? (
                <p className="p-8 text-center text-sm text-[#587176]">
                  Loading stock monitoring...
                </p>
              ) : upcomingError ? (
                <p className="p-8 text-center text-sm text-red-600">
                  {upcomingError}
                </p>
              ) : upcomingRequests.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#587176]">
                  No low-stock or approaching-reorder items available.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F2F7F8] text-[#365f68]">
                    <tr>
                      <th className="p-3">Item</th>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Type</th>
                      <th className="p-3">Warehouse</th>
                      <th className="p-3">Available Stock</th>
                      <th className="p-3">Reorder Level</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Request Quantity</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {upcomingPg.pageItems.map((item) => {
                      return (
                      <tr
                        key={item.STOCK_ID}
                        className="border-t border-[#DCE7EA] text-[#1F3338]"
                      >
                        <td className="p-3">{item.Item_Name}</td>

                        <td className="p-3">{item.SKU}</td>

                        <td className="p-3">
                          {item.ItemType === "Raw"
                            ? "Raw Material"
                            : item.ItemType === "Finished"
                              ? "Finished Good"
                              : item.ItemType}
                        </td>

                        <td className="p-3">
                          {item.Warehouse_Name}
                        </td>

                        <td className="p-3">
                          {item.quantity_on_hand}
                        </td>

                        <td className="p-3">
                          {item.reorder_level}
                        </td>

                        <td className="p-3">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              item.stock_status === "Low Stock"
                                ? "bg-red-100 text-red-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >
                            {item.stock_status}
                          </span>
                        </td>

                        <td className="p-3">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={
                              requestQuantities[item.STOCK_ID] ?? ""
                            }
                            onChange={(e) =>
                              setRequestQuantities((prev) => ({
                                ...prev,
                                [item.STOCK_ID]: e.target.value,
                              }))
                            }
                            placeholder="Enter quantity"
                            className="w-36 rounded-lg border border-[#DCE7EA] px-3 py-2 text-sm text-[#1F3338] outline-none focus:border-[#668d98]"
                          />
                        </td>

                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() =>
                              handleSendRestockRequest(item)
                            }
                            disabled={
                              submittingStock === item.STOCK_ID ||
                              !requestQuantities[item.STOCK_ID] ||
                              (item.ItemType !== "Raw" &&
                                item.ItemType !== "Finished")
                            }
                            className="whitespace-nowrap rounded-lg bg-[#365f68] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#24363B] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {submittingStock === item.STOCK_ID
                              ? "Sending..."
                              : item.ItemType === "Raw"
                                ? "Send to Procurement"
                                : item.ItemType === "Finished"
                                  ? "Send to Production"
                                  : "Unsupported Item Type"}
                          </button>
                        </td>
                      </tr>
                       );
                      })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Production - Material Requests */}
{activeDepartment === "Production" &&
  activeSection === "Material Requests" && (
    <div className="space-y-3">

      {materialRequestsLoading ? (
        <p className="p-6 text-center text-sm text-[#587176]">
          Loading Production material requests...
        </p>
      ) : materialRequestsError ? (
        <p className="p-6 text-center text-sm text-red-600">
          {materialRequestsError}
        </p>
      ) : materialRequests.length === 0 ? (
        <p className="p-6 text-center text-sm text-[#587176]">
          No pending material requests available.
        </p>
      ) : (
        mrPg.pageItems.map((request) => {
          const isExpanded = expandedMR === request.MR_ID;

          const allMaterialsReady =
            request.materials.length > 0 &&
            request.materials.every(
              (material) =>
                material.availability_status === "Ready to Release"
            );

          return (
            <div
              key={request.MR_ID}
              className="overflow-hidden rounded-xl border border-[#DCE7EA]"
            >
              {/* Compact Request Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4">

                <button
                  type="button"
                  onClick={() =>
                    setExpandedMR(
                      isExpanded ? null : request.MR_ID
                    )
                  }
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F2F7F8] text-[#365f68]">
                    {isExpanded ? "−" : "+"}
                  </span>

                  <div className="min-w-0">
                    <p className="font-bold text-[#1F3338]">
                      Material Request #{request.MR_ID}
                    </p>

                    <p className="mt-1 text-xs text-[#587176]">
                      Production Order #{request.productionID}
                      {" · "}
                      {request.materials.length} materials
                    </p>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <p className="text-xs text-[#587176]">
                      Required Date
                    </p>
                    <p className="text-sm font-medium text-[#1F3338]">
                      {new Date(
                        request.RequiredDate
                      ).toLocaleDateString()}
                    </p>
                  </div>

                  <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-700">
                    {request.Status}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      handleReleaseMaterialRequest(request);
                    }}
                    disabled={releasingMR === request.MR_ID}
                    className="whitespace-nowrap rounded-lg bg-[#365f68] px-4 py-2 text-xs font-semibold text-white hover:bg-[#24363B] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {releasingMR === request.MR_ID
                      ? "Releasing..."
                      : "Release"}
                  </button>
                </div>
              </div>

              {/* Expanded Details */}
              {isExpanded && (
                <div className="border-t border-[#DCE7EA] bg-[#FAFCFC] p-4">

                  <div className="mb-3 flex flex-wrap gap-4 text-xs text-[#587176]">
                    <p>
                      <span className="font-semibold">Date Requested:</span>{" "}
                      {new Date(
                        request.DateRequested
                      ).toLocaleDateString()}
                    </p>

                    <p>
                      <span className="font-semibold">Required Date:</span>{" "}
                      {new Date(
                        request.RequiredDate
                      ).toLocaleDateString()}
                    </p>
                  </div>

                  {/* Materials Table */}
                  <div className="overflow-x-auto rounded-lg border border-[#DCE7EA] bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F2F7F8] text-[#365f68]">
                        <tr>
                          <th className="p-3">Material</th>
                          <th className="p-3">SKU</th>
                          <th className="p-3">Requested</th>
                          <th className="p-3">Total Available</th>
                          <th className="p-3">Missing</th>
                          <th className="p-3">Availability</th>
                        </tr>
                      </thead>

                      <tbody>
                        {request.materials.map((material) => (
                          <tr
                            key={material.IM_ID}
                            className="border-t border-[#DCE7EA] text-[#1F3338]"
                          >
                            <td className="p-3 font-medium">
                              {material.Item_Name}
                            </td>

                            <td className="p-3">
                              {material.SKU}
                            </td>

                            <td className="p-3">
                              {material.QuantityRequested}
                            </td>

                            <td className="p-3">
                              {material.total_available}
                            </td>

                            <td className="p-3">
                              {material.missing_quantity}
                            </td>

                            <td className="p-3">
                              <span
                                className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${
                                  material.availability_status ===
                                  "Ready to Release"
                                    ? "bg-green-100 text-green-700"
                                    : material.availability_status ===
                                      "Transfer Required"
                                      ? "bg-yellow-100 text-yellow-700"
                                      : "bg-red-100 text-red-700"
                                }`}
                              >
                                {material.availability_status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Warehouse Details */}
                  <div className="mt-4">
                    <h4 className="mb-2 text-xs font-bold text-[#365f68]">
                      Warehouse Stock Details
                    </h4>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {request.materials.map((material) => (
                        <div
                          key={material.IM_ID}
                          className="rounded-lg border border-[#DCE7EA] bg-white p-3"
                        >
                          <p className="mb-2 text-xs font-semibold text-[#1F3338]">
                            {material.Item_Name}
                          </p>

                          {material.warehouses.map((warehouse) => (
                            <div
                              key={warehouse.WH_ID}
                              className="flex justify-between gap-2 py-1 text-xs"
                            >
                              <span className="text-[#587176]">
                                {warehouse.Warehouse_Name}
                              </span>

                              <span className="font-semibold text-[#1F3338]">
                                {warehouse.quantity_on_hand}
                              </span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-[#587176]">
                    {allMaterialsReady
                      ? "All requested materials are ready for release."
                      : "Resolve stock shortages or transfer requirements before releasing."}
                  </p>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  )}

  {/* Production - Production Updates */}
{activeDepartment === "Production" &&
  activeSection === "Production Updates" && (
    <div className="overflow-x-auto rounded-xl border border-[#DCE7EA]">

      {productionUpdatesLoading ? (
        <p className="p-8 text-center text-sm text-[#587176]">
          Loading Production Updates...
        </p>
      ) : productionUpdatesError ? (
        <p className="p-8 text-center text-sm text-red-600">
          {productionUpdatesError}
        </p>
      ) : productionUpdates.length === 0 ? (
        <p className="p-8 text-center text-sm text-[#587176]">
          No production records available.
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F2F7F8] text-[#365f68]">
            <tr>
              <th className="p-3">Production ID</th>
              <th className="p-3">Production Order</th>
              <th className="p-3">Product</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Warehouse</th>
              <th className="p-3">Required</th>
              <th className="p-3">Produced</th>
              <th className="p-3">Start Date</th>
              <th className="p-3">Deadline</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>

          <tbody>
            {puPg.pageItems.map((production) => (
              <tr
                key={production.Production_ID}
                className="border-t border-[#DCE7EA] text-[#1F3338]"
              >
                <td className="p-3">
                  {production.Production_ID}
                </td>

                <td className="p-3">
                  {production.ProductionOrder_ID ?? "-"}
                </td>

                <td className="p-3 font-medium">
                  {production.Item_Name}
                </td>

                <td className="p-3">
                  {production.SKU}
                </td>

                <td className="p-3">
                  {production.Warehouse_Name}
                </td>

                <td className="p-3">
                  {production.QuantityRequired}
                </td>

                <td className="p-3">
                  {production.QuantityProduced}
                </td>

                <td className="p-3">
                  {production.StartDate
                    ? new Date(production.StartDate).toLocaleDateString()
                    : "-"}
                </td>

                <td className="p-3">
                  {production.Deadline
                    ? new Date(production.Deadline).toLocaleDateString()
                    : "-"}
                </td>

                <td className="p-3">
                  <span className="rounded-full bg-[#F2F7F8] px-3 py-1 text-xs font-semibold text-[#365f68]">
                    {production.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )}

{/* Production - Finished Goods Received */}
{activeDepartment === "Production" &&
  activeSection === "Finished Goods Received" && (
    <div className="overflow-x-auto rounded-xl border border-[#DCE7EA]">

      {finishedGoodsLoading ? (
        <p className="p-8 text-center text-sm text-[#587176]">
          Loading Finished Goods...
        </p>
      ) : finishedGoodsError ? (
        <p className="p-8 text-center text-sm text-red-600">
          {finishedGoodsError}
        </p>
      ) : finishedGoods.length === 0 ? (
        <p className="p-8 text-center text-sm text-[#587176]">
          No completed Finished Goods waiting for inspection.
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F2F7F8] text-[#365f68]">
            <tr>
              <th className="p-3">Production ID</th>
              <th className="p-3">Product</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Warehouse</th>
              <th className="p-3">Produced Quantity</th>
              <th className="p-3">Deadline</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>

          <tbody>
            {fgPg.pageItems.map((record) => (
              <Fragment key={record.Production_ID}>
              <tr className="border-t border-[#DCE7EA] text-[#1F3338]">
                <td className="p-3">{record.Production_ID}</td>
                <td className="p-3 font-medium">{record.Item_Name}</td>
                <td className="p-3">{record.SKU}</td>
                <td className="p-3">{record.Warehouse_Name}</td>
                <td className="p-3">{record.QuantityProduced}</td>
                <td className="p-3">
                  {record.Deadline
                    ? new Date(record.Deadline).toLocaleDateString()
                    : "-"}
                </td>
                <td className="p-3">
                  <button
                    onClick={() =>
                      setInspectionInputs((previous) => ({
                        ...previous,
                        [record.Production_ID]: {
                          quantityReceived: String(record.QuantityProduced),
                          itemCondition: "",
                          remarks: "",
                        },
                      }))
                    }
                    className="rounded-lg bg-[#365f68] px-4 py-2 text-xs font-semibold text-white hover:bg-[#294b53]"
                  >
                    Inspect Items
                  </button>
              </td>
              </tr>

              {inspectionInputs[record.Production_ID] && (
                <tr className="border-t border-[#DCE7EA] bg-[#F2F7F8]">
                  <td colSpan={7} className="p-5">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#365f68]">
                          Accepted Quantity
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={record.QuantityProduced}
                          value={inspectionInputs[record.Production_ID].quantityReceived}
                          onChange={(e) =>
                            updateInspectionInput(
                              record.Production_ID,
                              "quantityReceived",
                              e.target.value
                            )
                          }
                          className="w-full rounded-lg border border-[#DCE7EA] bg-white p-2 text-sm"
                        />
                        <p className="mt-1 text-xs text-[#587176]">
                          Maximum: {record.QuantityProduced}
                        </p>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#365f68]">
                          Item Condition
                        </label>
                        <select
                          value={inspectionInputs[record.Production_ID].itemCondition}
                          onChange={(e) =>
                            updateInspectionInput(
                              record.Production_ID,
                              "itemCondition",
                              e.target.value
                            )
                          }
                          className="w-full rounded-lg border border-[#DCE7EA] bg-white p-2 text-sm"
                        >
                          <option value="">Select condition</option>
                          <option value="Good">Good</option>
                          <option value="Partial">Partial</option>
                          <option value="Damaged">Damaged</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#365f68]">
                          Remarks
                        </label>
                        <input
                          type="text"
                          value={inspectionInputs[record.Production_ID].remarks}
                          onChange={(e) =>
                            updateInspectionInput(
                              record.Production_ID,
                              "remarks",
                              e.target.value
                            )
                          }
                          placeholder="Enter remarks if needed"
                          className="w-full rounded-lg border border-[#DCE7EA] bg-white p-2 text-sm"
                        />
                      </div>

                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                      <button
                        onClick={() =>
                          setInspectionInputs((previous) => {
                            const updated = { ...previous };
                            delete updated[record.Production_ID];
                            return updated;
                          })
                        }
                        className="rounded-lg border border-[#DCE7EA] bg-white px-4 py-2 text-xs font-semibold text-[#587176]"
                      >
                        Cancel
                      </button>

                      <button
                        onClick={() => handleConfirmFinishedGood(record)}
                        disabled={confirmingProduction === record.Production_ID}
                        className="rounded-lg bg-[#365f68] px-4 py-2 text-xs font-semibold text-white hover:bg-[#294b53] disabled:opacity-50"
                      >
                        {confirmingProduction === record.Production_ID
                          ? "Confirming..."
                          : "Confirm Inspection"}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )}

          {/* Production - Material Release */}
          {activeDepartment === "Production" &&
            activeSection === "Material Release" && (
              <div className="space-y-5">
                {materialReleasesLoading ? (
                  <p className="p-8 text-center text-sm text-[#587176]">
                    Loading material release records...
                  </p>
                ) : materialReleasesError ? (
                  <p className="p-8 text-center text-sm text-red-600">
                    {materialReleasesError}
                  </p>
                ) : materialReleases.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#587176]">
                    No released material requests available.
                  </p>
                ) : (
                  relPg.pageItems.map((request) => (
                    <div
                      key={request.MR_ID}
                      className="rounded-xl border border-[#DCE7EA] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-[#1F3338]">
                            Material Request #{request.MR_ID}
                          </h3>
                          <p className="mt-1 text-sm text-[#587176]">
                            Production Order #{request.productionID}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            request.Status === "Received"
                              ? "bg-green-100 text-green-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {request.Status}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <p className="text-xs text-[#587176]">Released By</p>
                          <p className="mt-1 text-sm font-medium text-[#1F3338]">
                            {request.ReleasedBy ?? "-"}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#587176]">Release Date</p>
                          <p className="mt-1 text-sm font-medium text-[#1F3338]">
                            {request.ReleasedAt
                              ? new Date(request.ReleasedAt).toLocaleString()
                              : "-"}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#587176]">Received By</p>
                          <p className="mt-1 text-sm font-medium text-[#1F3338]">
                            {request.ReceivedBy ?? "-"}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#587176]">Receipt Date</p>
                          <p className="mt-1 text-sm font-medium text-[#1F3338]">
                            {request.ReceivedAt
                              ? new Date(request.ReceivedAt).toLocaleString()
                              : "-"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 overflow-x-auto rounded-lg border border-[#DCE7EA]">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#F2F7F8] text-[#365f68]">
                            <tr>
                              <th className="p-3">Material</th>
                              <th className="p-3">SKU</th>
                              <th className="p-3">Requested</th>
                              <th className="p-3">Released</th>
                              <th className="p-3">Actual Received</th>
                              <th className="p-3">Warehouse</th>
                            </tr>
                          </thead>
                          <tbody>
                            {request.materials.map((material) => (
                              <tr
                                key={material.IM_ID}
                                className="border-t border-[#DCE7EA] text-[#1F3338]"
                              >
                                <td className="p-3 font-medium">
                                  {material.Item_Name}
                                </td>
                                <td className="p-3">{material.SKU}</td>
                                <td className="p-3">
                                  {material.QuantityRequested}
                                </td>
                                <td className="p-3">
                                  {material.ReleasedQuantity ?? "-"}
                                </td>
                                <td className="p-3">
                                  {material.ActualQuantity ?? "-"}
                                </td>
                                <td className="p-3">
                                  {material.Warehouse_Name ?? "-"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Procurement - Purchase Requests */}
            {activeDepartment === "Procurement" &&
              activeSection === "Purchase Requests" && (
                <div className="space-y-5">

                  {/* Purchase Request Subtabs */}
                  <div className="flex flex-wrap gap-2 border-b border-[#DCE7EA] pb-3">
                    {["Incoming Requests", "Purchase Requests"].map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setPurchaseRequestTab(tab)}
                        className={`rounded-full px-4 py-2 text-sm font-semibold ${
                          purchaseRequestTab === tab
                            ? "border border-[#668d98] bg-[#F2F7F8] text-[#365f68]"
                            : "text-[#587176] hover:bg-[#F2F7F8]"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  {/* Incoming Raw Material Requests */}
                  {purchaseRequestTab === "Incoming Requests" ? (
                    <div className="overflow-x-auto rounded-xl border border-[#DCE7EA]">
                      {incomingLoading ? (
                        <p className="p-8 text-center text-sm text-[#587176]">
                          Loading incoming requests...
                        </p>
                      ) : incomingError ? (
                        <p className="p-8 text-center text-sm text-red-600">
                          {incomingError}
                        </p>
                      ) : procurementIncomingRequests.length === 0 ? (
                        <p className="p-8 text-center text-sm text-[#587176]">
                          No incoming Raw Material requests available.
                        </p>
                      ) : (
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#F2F7F8] text-[#365f68]">
                            <tr>
                              <th className="p-3">Request ID</th>
                              <th className="p-3">Item</th>
                              <th className="p-3">SKU</th>
                              <th className="p-3">Type</th>
                              <th className="p-3">Quantity</th>
                              <th className="p-3">Warehouse</th>
                              <th className="p-3">Approved By</th>
                              <th className="p-3">Status</th>
                            </tr>
                          </thead>

                        <tbody>
                          {incPg.pageItems.map((request) => (
                            <tr
                              key={request.RR_ID}
                              className="border-t border-[#DCE7EA] text-[#1F3338]"
                            >
                              <td className="p-3">{request.RR_ID}</td>
                              <td className="p-3">{request.Item_Name}</td>
                              <td className="p-3">{request.SKU}</td>
                              <td className="p-3">{request.ItemType}</td>
                              <td className="p-3">{request.Quantity}</td>
                              <td className="p-3">
                                {request.Warehouse_Name}
                              </td>
                              <td className="p-3">
                                {request.approved_by ?? "-"}
                              </td>
                              <td className="p-3">{request.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                ) : (
                  /* Purchase Requests */
                  <div className="overflow-x-auto rounded-xl border border-[#DCE7EA]">
                    {purchaseRequestsLoading ? (
                      <p className="p-8 text-center text-sm text-[#587176]">
                        Loading purchase requests...
                      </p>
                    ) : purchaseRequestsError ? (
                      <p className="p-8 text-center text-sm text-red-600">
                        {purchaseRequestsError}
                      </p>
                    ) : purchaseRequests.length === 0 ? (
                      <p className="p-8 text-center text-sm text-[#587176]">
                        No purchase requests available.
                      </p>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead className="bg-[#F2F7F8] text-[#365f68]">
                          <tr>
                            <th className="p-3">PR ID</th>
                            <th className="p-3">Item</th>
                            <th className="p-3">SKU</th>
                            <th className="p-3">Type</th>
                            <th className="p-3">Quantity</th>
                            <th className="p-3">Warehouse</th>
                            <th className="p-3">Date Issued</th>
                            <th className="p-3">Status</th>
                          </tr>
                        </thead>

                        <tbody>
                          {prPg.pageItems.map((request) => (
                            <tr
                              key={request.PR_ID}
                              className="border-t border-[#DCE7EA] text-[#1F3338]"
                            >
                              <td className="p-3">{request.PR_ID}</td>
                              <td className="p-3">{request.Item_Name}</td>
                              <td className="p-3">{request.SKU}</td>
                              <td className="p-3">{request.ItemType}</td>
                              <td className="p-3">{request.QuantityRequested}</td>
                              <td className="p-3">
                                {request.Warehouse_Name}
                              </td>
                              <td className="p-3">
                                {request.DateIssued
                                  ? new Date(
                                      request.DateIssued
                                    ).toLocaleDateString()
                                  : "-"}
                              </td>
                              <td className="p-3">{request.Status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Procurement - Goods Received */}
            {activeDepartment === "Procurement" &&
              activeSection === "Goods Received" && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {goodsReceivedLoading ? (
                    <p className="col-span-full p-8 text-center text-sm text-[#587176]">
                      Loading goods received records...
                    </p>
                  ) : goodsReceivedError ? (
                    <p className="col-span-full p-8 text-center text-sm text-red-600">
                      {goodsReceivedError}
                    </p>
                  ) : goodsReceived.length === 0 ? (
                    <p className="col-span-full p-8 text-center text-sm text-[#587176]">
                      No goods received records available.
                    </p>
                  ) : (
                    grPg.pageItems.map((record) => (
                      <div
                        key={record.GR_ID}
                        className="rounded-xl border border-[#DCE7EA] bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                      >
                        {/* Card Header */}
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-medium text-[#587176]">
                              Goods Received
                            </p>
                            <h3 className="mt-1 text-lg font-bold text-[#1F3338]">
                              GR #{record.GR_ID}
                            </h3>
                          </div>

                          <span className="rounded-full bg-[#F2F7F8] px-3 py-1.5 text-xs font-semibold text-[#365f68]">
                            {getInspectionStatusLabel(record)}
                          </span>
                        </div>

                      {/* Main Information */}
                      <div className="mt-5 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-[#587176]">
                            Supplier
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                            {record.SupplierName}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-[#587176]">
                            Purchase Order
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                            PO #{record.PO_ID}
                          </p>
                        </div>
                      </div>

{/* Quantity Information */}
<div className="mt-5 rounded-xl bg-[#F2F7F8] p-4 space-y-4">
  <div className="flex justify-between">
    <p className="text-xs text-[#587176]">Requested Quantity</p>
    <p className="text-sm font-semibold text-[#1F3338]">
      {record.RequestedQuantity}
    </p>
  </div>

  {!isInspectionCompleted(record) ? (
    <>
      <div>
        <label className="mb-2 block text-xs font-medium text-[#587176]">
          Quantity Received
        </label>
        <input
          type="number"
          min="0"
          max={record.RequestedQuantity}
          value={inspectionInputs[record.GR_ID]?.quantityReceived ?? ""}
          onChange={(e) =>
            updateInspectionInput(
              record.GR_ID,
              "quantityReceived",
              e.target.value
            )
          }
          className="w-full rounded-lg border border-[#DCE7EA] bg-white px-3 py-2 text-sm outline-none focus:border-[#365f68]"
          placeholder="Enter quantity received"
        />
      </div>

      <div>
        <label className="mb-2 block text-xs font-medium text-[#587176]">
          Item Condition
        </label>
        <select
          value={inspectionInputs[record.GR_ID]?.itemCondition ?? ""}
          onChange={(e) =>
            updateInspectionInput(
              record.GR_ID,
              "itemCondition",
              e.target.value
            )
          }
          className="w-full rounded-lg border border-[#DCE7EA] bg-white px-3 py-2 text-sm outline-none focus:border-[#365f68]"
        >
          <option value="">Select condition</option>
          <option value="Good">Good</option>
          <option value="Partial">Partial</option>
          <option value="Damaged">Damaged</option>
        </select>
      </div>

      <div>
        <label className="mb-2 block text-xs font-medium text-[#587176]">
          Remarks
        </label>
        <textarea
          value={inspectionInputs[record.GR_ID]?.remarks ?? ""}
          onChange={(e) =>
            updateInspectionInput(
              record.GR_ID,
              "remarks",
              e.target.value
            )
          }
          rows={3}
          className="w-full rounded-lg border border-[#DCE7EA] bg-white px-3 py-2 text-sm outline-none focus:border-[#365f68]"
          placeholder="Enter remarks if necessary"
        />
      </div>
    </>
  ) : (
    <>
      <div className="flex justify-between">
        <p className="text-xs text-[#587176]">Quantity Received</p>
        <p className="text-sm font-semibold text-[#365f68]">
          {record.QuantityReceived ?? "-"}
        </p>
      </div>

      <div className="flex justify-between">
        <p className="text-xs text-[#587176]">Item Condition</p>
        <p className="text-sm font-semibold text-[#1F3338]">
          {record.ItemCondition ?? "-"}
        </p>
      </div>
    </>
  )}
</div>

                      {/* Confirm Stock */}
                      {!isInspectionCompleted(record) && (
                        <div className="mt-5 border-t border-[#DCE7EA] pt-5">
                          <button
                            type="button"
                            onClick={() => handleConfirmStock(record)}
                            disabled={confirmingGR === record.GR_ID}
                            className="w-full rounded-lg bg-[#365f68] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#24363B] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {confirmingGR === record.GR_ID
                              ? "Processing..."
                              : "Confirm Stock"}
                          </button>
                        </div>
                      )}

                      {/* Received Date */}
                      <div className="mt-4 flex items-center justify-between border-t border-[#DCE7EA] pt-4">
                        <p className="text-xs text-[#587176]">
                          Received Date
                        </p>

                        <p className="text-sm font-medium text-[#1F3338]">
                          {record.ReceivedDate
                            ? new Date(
                                record.ReceivedDate
                              ).toLocaleDateString()
                            : "-"}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

          {/* Procurement - Purchase Orders */}
          {activeDepartment === "Procurement" &&
            activeSection === "Purchase Orders" && (
              <div className="overflow-x-auto rounded-xl border border-[#DCE7EA]">
                {purchaseOrdersLoading ? (
                  <p className="p-8 text-center text-sm text-[#587176]">
                    Loading purchase orders...
                  </p>
                ) : purchaseOrdersError ? (
                  <p className="p-8 text-center text-sm text-red-600">
                    {purchaseOrdersError}
                  </p>
                ) : purchaseOrders.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#587176]">
                    No purchase orders available.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F2F7F8] text-[#365f68]">
                      <tr>
                        <th className="p-3">PO ID</th>
                        <th className="p-3">PR ID</th>
                        <th className="p-3">Supplier</th>
                        <th className="p-3">Quoted Amount</th>
                        <th className="p-3">Total Amount</th>
                        <th className="p-3">Delivery Terms</th>
                        <th className="p-3">Order Date</th>
                      </tr>
                    </thead>

                    <tbody>
                      {poPg.pageItems.map((order) => (
                        <tr
                          key={order.PO_ID}
                          className="border-t border-[#DCE7EA] text-[#1F3338]"
                        >
                          <td className="p-3">{order.PO_ID}</td>
                          <td className="p-3">{order.PR_ID}</td>
                          <td className="p-3">{order.SupplierName}</td>
                          <td className="p-3">
                            ₱{Number(order.QuotedAmount).toLocaleString()}
                          </td>
                          <td className="p-3">
                            ₱{Number(order.Total_Amount).toLocaleString()}
                          </td>
                          <td className="p-3">{order.DeliveryTerms}</td>
                          <td className="p-3">
                            {order.OrderDate
                              ? new Date(
                                  order.OrderDate
                                ).toLocaleDateString()
                              : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

          {/* Sales - Sales Orders */}
{activeDepartment === "Sales" &&
  (activeSection === "Sales Orders" ||
    activeSection === "Preparing Orders") && (
    <div className="space-y-4">

      {salesOrdersLoading ? (
        <p className="rounded-xl bg-[#F2F7F8] p-8 text-center text-sm text-[#587176]">
          Loading Sales Orders...
        </p>
      ) : salesOrdersError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="text-sm text-red-600">
            {salesOrdersError}
          </p>
          <button
            type="button"
            onClick={async () => {
              setSalesOrdersLoading(true);
              setSalesOrdersError("");

              try {
                const response = await apiFetch(
                  "/orders/sales-orders"
                );

                const data = await response.json().catch(() => null);

                if (!response.ok) {
                  throw new Error(
                    data?.detail || "Failed to load Sales Orders."
                  );
                }

                setSalesOrders(data);
              } catch (error) {
                setSalesOrdersError(
                  error instanceof Error
                    ? error.message
                    : "Something went wrong."
                );
              } finally {
                setSalesOrdersLoading(false);
              }
            }}
            className="mt-3 rounded-lg bg-[#365f68] px-4 py-2 text-sm font-semibold text-white"
          >
            Try Again
          </button>
         </div>
      ) : displayedSalesOrders.length === 0 ? (
        <div className="rounded-xl bg-[#F2F7F8] p-8 text-center">
          <h3 className="font-bold text-[#1F3338]">
            {activeSection === "Sales Orders"
              ? "No Pending Sales Orders"
              : "No Orders to Prepare"}
          </h3>

          <p className="mt-2 text-sm text-[#587176]">
            {activeSection === "Sales Orders"
              ? "New Sales Orders waiting for Inventory acceptance will appear here."
              : "Accepted Sales Orders waiting for stock checking, preparation, or release will appear here."}
          </p>
        </div>
      ) : (
        soPg.pageItems.map((order) => (
          <div
            key={order.order_id}
            className="rounded-xl border border-[#DCE7EA] bg-white p-5 shadow-sm">
            {/* Order Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#587176]">
                  Sales Order
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#1F3338]">
                  SO #{order.order_id}
                </h3>
              </div>

              <span className="rounded-full bg-[#F2F7F8] px-3 py-1.5 text-xs font-semibold text-[#365f68]">
                {order.status}
              </span>
            </div>

            {/* Customer Information */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[#587176]">Customer</p>
                <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                  {order.CustomerName}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#587176]">Contact</p>
                <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                  {order.CustomerContact || "-"}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#587176]">Order Date</p>
                <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                  {order.order_date
                    ? new Date(order.order_date).toLocaleDateString()
                    : "-"}
                </p>
              </div>
            </div>

            
            {/* Delivery Information */}
            <div className="mt-4 rounded-xl border border-[#DCE7EA] p-4">
              <h4 className="text-sm font-bold text-[#1F3338]">
                Delivery Information
              </h4>

              {order.delivery_id ? (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-[#587176]">Delivery ID</p>
                    <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                      #{order.delivery_id}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-[#587176]">Delivery Status</p>
                    <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                      {order.delivery_status || "Pending"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-[#587176]">Warehouse ID</p>
                    <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                      {order.delivery_WH_ID ?? "-"}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#587176]">
                  Delivery information will appear once Sales confirms stock reservation.
                </p>
              )}
            </div>

            {/* Order Items */}
            <div className="mt-5 rounded-xl bg-[#F2F7F8] p-4">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-bold text-[#1F3338]">
                  Finished PC Items ({order.items.length})
                </h4>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedSalesOrder(
                      expandedSalesOrder === order.order_id
                        ? null
                        : order.order_id
                    )
                  }
                  className="text-xs font-semibold text-[#365f68] hover:underline"
                >
                  {expandedSalesOrder === order.order_id
                    ? "Hide Items"
                    : "View Items"}
                </button>
              </div>

              {expandedSalesOrder === order.order_id && (
                <div className="mt-4 space-y-3">
                  {order.items.map((item) => (
                    <div
                      key={item.IM_ID}
                      className="rounded-lg border border-[#DCE7EA] bg-white p-3"
                    >
                      <p className="text-sm font-semibold text-[#1F3338]">
                        {item.Item_Name}
                      </p>

                      <div className="mt-2 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                        <div>
                          <p className="text-[#587176]">SKU</p>
                          <p className="mt-1 font-medium text-[#1F3338]">
                            {item.SKU}
                          </p>
                        </div>

                        <div>
                          <p className="text-[#587176]">
                            Requested Quantity
                          </p>
                          <p className="mt-1 font-semibold text-[#1F3338]">
                            {item.QuantityRequested}
                          </p>
                        </div>

                        <div>
                          <p className="text-[#587176]">
                            Available in Warehouse A (Reference)
                          </p>
                          <p className="mt-1 font-semibold text-[#1F3338]">
                            {item.AvailableStock}
                          </p>
                        </div>
                      </div>

                      <p className="mt-3 text-xs font-semibold">
                        {item.AvailableStock >= item.QuantityRequested ? (
                          <span className="text-green-700">
                            Sufficient stock
                          </span>
                        ) : (
                          <span className="text-red-600">
                            Insufficient stock
                          </span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Total */}
            <div className="mt-4 flex justify-between border-t border-[#DCE7EA] pt-4">
              <p className="text-sm text-[#587176]">
                Total Amount
              </p>
              <p className="text-base font-bold text-[#1F3338]">
                ₱{Number(order.total_amount).toLocaleString()}
              </p>
            </div>

            {/* Inventory Actions */}
            <div className="mt-5 flex flex-wrap gap-2 border-t border-[#DCE7EA] pt-5">

              {order.status === "Pending" && (
                <button
                  type="button"
                  onClick={() =>
                    handleSalesOrderAction(order.order_id, "accept")
                  }
                  disabled={processingSalesOrder === order.order_id}
                  className="rounded-lg bg-[#365f68] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#24363B] disabled:opacity-50"
                >
                  {processingSalesOrder === order.order_id
                    ? "Processing..."
                    : "Accept Order"}
                </button>
              )}

              {(order.status === "Accepted" ||
                order.status === "Waiting for Stock") && (
                <button
                  type="button"
                  onClick={() =>
                    handleSalesOrderAction(order.order_id, "prepare")
                  }
                  disabled={processingSalesOrder === order.order_id}
                  className="rounded-lg bg-[#365f68] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#24363B] disabled:opacity-50"
                >
                  {processingSalesOrder === order.order_id
                    ? "Processing..."
                    : "Check Stock / Prepare"}
                </button>
              )}

              {order.status === "Preparing" && (
                <button
                  type="button"
                  onClick={() =>
                    handleSalesOrderAction(order.order_id, "release")
                  }
                  disabled={processingSalesOrder === order.order_id}
                  className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                >
                  {processingSalesOrder === order.order_id
                    ? "Processing..."
                    : "Release to Sales"}
                </button>
              )}

              {order.status === "Waiting for Stock" && (
                <p className="w-full text-xs text-amber-700">
                  Waiting for sufficient Finished Goods stock. Sales will confirm the actual stock reservation.
                </p>
              )}

              {order.status === "Released to Sales" && (
                <p className="text-xs font-semibold text-green-700">
                  PC released to Sales. Waiting for customer pickup completion.
                </p>
              )}

              {order.status === "Completed" && (
                <p className="text-xs font-semibold text-green-700">
                  Sales Order completed.
                </p>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  )}


{/* Sales - Sales Returns */}
{activeDepartment === "Sales" &&
  activeSection === "Sales Returns" && (
    <div className="space-y-4">

      {salesReturnsLoading ? (
        <p className="rounded-xl bg-[#F2F7F8] p-8 text-center text-sm text-[#587176]">
          Loading Sales Returns...
        </p>
      ) : salesReturnsError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="text-sm text-red-600">
            {salesReturnsError}
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 rounded-lg bg-[#365f68] px-4 py-2 text-sm font-semibold text-white"
          >
            Try Again
          </button>
        </div>
      ) : salesReturns.length === 0 ? (
        <div className="rounded-xl bg-[#F2F7F8] p-8 text-center">
          <h3 className="font-bold text-[#1F3338]">
            No Sales Returns for Inspection
          </h3>

          <p className="mt-2 text-sm text-[#587176]">
            Accepted customer returns waiting for Inventory inspection will appear here.
          </p>
        </div>
      ) : (
        retPg.pageItems.map((record) => {
          const input = returnInspectionInputs[record.return_id] || {
            acceptedQuantity: "",
            warehouseId: "",
            itemCondition: "",
            remarks: "",
            reorderLevel: "",
          };
          
        function updateInput<K extends keyof SalesReturnInspectionInput>(
          field: K,
          value: SalesReturnInspectionInput[K]
        ) {
          setReturnInspectionInputs((previous) => ({
            ...previous,
            [record.return_id]: {
              ...input,
              [field]: value,
            },
          }));
        }

          return (
            <div
              key={record.return_id}
              className="rounded-xl border border-[#DCE7EA] bg-white p-5 shadow-sm"
            >
              {/* Return Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#587176]">
                    Sales Return
                  </p>

                  <h3 className="mt-1 text-lg font-bold text-[#1F3338]">
                    Return #{record.return_id}
                  </h3>
                </div>

                <span className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-700">
                  For Inspection
                </span>
              </div>

              {/* Returned Item Information */}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <p className="text-xs text-[#587176]">Item Name</p>
                  <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                    {record.Item_Name}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#587176]">SKU</p>
                  <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                    {record.SKU}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#587176]">Invoice ID</p>
                  <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                    {record.invoice_id}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#587176]">Return Date</p>
                  <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                    {record.return_date
                      ? new Date(record.return_date).toLocaleDateString()
                      : "-"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#587176]">Returned Quantity</p>
                  <p className="mt-1 text-sm font-bold text-[#1F3338]">
                    {record.quantity}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#587176]">Return Amount</p>
                  <p className="mt-1 text-sm font-semibold text-[#1F3338]">
                    ₱{Number(record.return_amount).toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Return Reason */}
              <div className="mt-4 rounded-lg bg-[#F2F7F8] p-3">
                <p className="text-xs font-semibold text-[#587176]">
                  Customer's Return Reason
                </p>

                <p className="mt-1 text-sm text-[#1F3338]">
                  {record.reason || "No reason provided."}
                </p>
              </div>

              {/* Inspection Form */}
              <div className="mt-5 border-t border-[#DCE7EA] pt-5">
                <h4 className="font-bold text-[#1F3338]">
                  Inventory Inspection
                </h4>

                <p className="mt-1 text-xs text-[#587176]">
                  Record the quantity accepted and the condition of the returned item.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">

                  {/* Accepted Quantity */}
                  <div>
                    <label className="text-sm font-semibold text-[#1F3338]">
                      Accepted Quantity
                    </label>

                    <input
                      type="number"
                      min="0"
                      max={record.quantity}
                      value={input.acceptedQuantity}
                      onChange={(e) =>
                        updateInput("acceptedQuantity", e.target.value)
                      }
                      placeholder={`Maximum: ${record.quantity}`}
                      className="mt-1 w-full rounded-lg border border-[#DCE7EA] p-3 text-sm outline-none focus:border-[#365f68]"
                    />

                    <p className="mt-1 text-xs text-[#587176]">
                      Returned quantity: {record.quantity}
                    </p>
                  </div>

                  {/* Item Condition */}
                    <div>
                      <label className="text-sm font-semibold text-[#1F3338]">
                        Item Condition
                      </label>

                      <select
                        value={input.itemCondition}
                        onChange={(e) =>
                          updateInput(
                            "itemCondition",
                            e.target.value as SalesReturnInspectionInput["itemCondition"]
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-[#DCE7EA] bg-white p-3 text-sm outline-none focus:border-[#365f68]"
                      >
                        <option value="">Select Condition</option>
                        <option value="Good">Good</option>
                        <option value="Partial">Partial</option>
                        <option value="Damaged">Damaged</option>
                      </select>
                    </div>

                  {/* Warehouse */}
                  <div>
                    <label className="text-sm font-semibold text-[#1F3338]">
                      Return Warehouse
                    </label>

                    <select
                      value={input.warehouseId}
                      onChange={(e) =>
                        updateInput("warehouseId", e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-[#DCE7EA] bg-white p-3 text-sm outline-none focus:border-[#365f68]"
                    >
                      <option value="">Select Warehouse</option>

                      {returnWarehouses.map((warehouse) => (
                        <option
                          key={warehouse.WH_ID}
                          value={warehouse.WH_ID}
                        >
                          {warehouse.Warehouse_Name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Reorder Level */}
                  <div>
                    <label className="text-sm font-semibold text-[#1F3338]">
                      Reorder Level (Optional)
                    </label>

                    <input
                      type="number"
                      min="0"
                      value={input.reorderLevel}
                      onChange={(e) =>
                        updateInput("reorderLevel", e.target.value)
                      }
                      placeholder="Only if no stock record exists"
                      className="mt-1 w-full rounded-lg border border-[#DCE7EA] p-3 text-sm outline-none focus:border-[#365f68]"
                    />
                  </div>
                </div>

                {/* Remarks */}
                <div className="mt-4">
                  <label className="text-sm font-semibold text-[#1F3338]">
                    Inspection Remarks
                  </label>

                  <textarea
                    rows={3}
                    value={input.remarks}
                    onChange={(e) =>
                      updateInput("remarks", e.target.value)
                    }
                    placeholder="Enter inspection details or reason for rejected quantity..."
                    className="mt-1 w-full rounded-lg border border-[#DCE7EA] p-3 text-sm outline-none focus:border-[#365f68]"
                  />
                </div>

                {/* Submit */}
                <div className="mt-5 flex justify-end border-t border-[#DCE7EA] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      handleSalesReturnInspection(record.return_id)
                    }
                    disabled={confirmingReturn === record.return_id}
                    className="rounded-lg bg-[#365f68] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#24363B] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {confirmingReturn === record.return_id
                      ? "Processing..."
                      : "Complete Inspection"}
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}
      <Pagination pg={retPg} />

        {/* Sales Returns History */}
      <div className="mt-8 space-y-4 border-t border-[#DCE7EA] pt-6">
        <div>
          <h3 className="text-lg font-bold text-[#1F3338]">
            Sales Returns History
          </h3>

          <p className="mt-1 text-sm text-[#587176]">
            View previously inspected customer returns and their accepted
            and rejected quantities.
          </p>
        </div>

        {salesReturnHistoryLoading ? (
          <p className="rounded-xl bg-[#F2F7F8] p-6 text-center text-sm text-[#587176]">
            Loading Sales Returns History...
          </p>
        ) : salesReturnHistoryError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-600">
              {salesReturnHistoryError}
            </p>
          </div>
        ) : salesReturnHistory.length === 0 ? (
          <div className="rounded-xl bg-[#F2F7F8] p-6 text-center">
            <p className="text-sm text-[#587176]">
              No completed return inspections yet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#DCE7EA]">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-[#F2F7F8] text-[#365f68]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Return ID</th>
                  <th className="px-4 py-3 font-semibold">Item</th>
                  <th className="px-4 py-3 font-semibold">SKU</th>
                  <th className="px-4 py-3 font-semibold">Invoice ID</th>
                  <th className="px-4 py-3 font-semibold">Returned</th>
                  <th className="px-4 py-3 font-semibold">Accepted</th>
                  <th className="px-4 py-3 font-semibold">Rejected</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Inspected By</th>
                  <th className="px-4 py-3 font-semibold">Inspection Date</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#DCE7EA]">
                {histPg.pageItems.map((record) => (
                  <tr
                    key={record.LogID}
                    className="hover:bg-[#F8FAFA]"
                  >
                    <td className="px-4 py-3 font-semibold text-[#1F3338]">
                      #{record.Return_ID}
                    </td>

                    <td className="px-4 py-3 text-[#1F3338]">
                      {record.Item_Name}
                    </td>

                    <td className="px-4 py-3 text-[#587176]">
                      {record.SKU}
                    </td>

                    <td className="px-4 py-3 text-[#587176]">
                      {record.invoice_id}
                    </td>

                    <td className="px-4 py-3 font-medium text-[#1F3338]">
                      {record.ReturnedQuantity}
                    </td>

                    <td className="px-4 py-3 font-semibold text-green-700">
                      {record.AcceptedQuantity}
                    </td>

                    <td className="px-4 py-3 font-semibold text-red-600">
                      {record.RejectedQuantity}
                    </td>

                    <td className="px-4 py-3 text-[#1F3338]">
                      {record.Warehouse_Name}
                    </td>

                    <td className="px-4 py-3 text-[#587176]">
                      {record.LoggedBy || "-"}
                    </td>

                    <td className="px-4 py-3 text-[#587176]">
                      {record.LogDate
                        ? new Date(record.LogDate).toLocaleString()
                        : "-"}
                    </td>

                    <td className="max-w-[250px] whitespace-normal px-4 py-3 text-[#587176]">
                      {record.Remarks || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination pg={histPg} />
      </div>
      
    </div>
  )}

          {activePager && <Pagination pg={activePager} />}

          {/* Other Sections */}
            {activeDepartment !== "Upcoming Requests" &&
              !(
                activeDepartment === "Procurement" &&
                (
                  activeSection === "Purchase Requests" ||
                  activeSection === "Purchase Orders" ||
                  activeSection === "Goods Received"
                )
              ) &&
              !(
                activeDepartment === "Production" &&
                (
                  activeSection === "Material Requests" ||
                  activeSection === "Material Release" ||
                  activeSection === "Production Updates" ||
                  activeSection === "Finished Goods Received"
                )
              ) && !(
                activeDepartment === "Sales" &&
                (
                  activeSection === "Sales Orders" ||
                  activeSection === "Preparing Orders" ||
                  activeSection === "Sales Returns")
              ) &&(
              <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl bg-[#F2F7F8] p-8 text-center">
                <h3 className="font-bold text-[#1F3338]">
                  {activeSection}
                </h3>
                <p className="mt-2 text-sm text-[#587176]">
                  No records available.
                </p>
              </div>
            )}

        </div>
      </div>
    </DashboardLayout>
  );
}