
export type SalesReturnStatus =
  | "Accepted"
  | "Rejected"
  | "Completed";

export type SalesReturnItemCondition =
  | "Good"
  | "Damaged"
  | "Defective";

export type SalesReturnRefundStatus =
  | "Pending"
  | "Completed"
  | "Not Required";

export type SalesReturnRefundMethod =
  | "Cash"
  | "E-Wallet";

export interface SalesReturnAdjustment {
  adjustment_id: number;
  return_id: number;
  accepted_quantity: number;
  item_condition: SalesReturnItemCondition;
  inspection_remarks: string | null;
  adjusted_amount: string | number;
  ar_reduction_amount: string | number;
  refund_amount: string | number;
  refund_status: SalesReturnRefundStatus;
  refund_method: SalesReturnRefundMethod | null;
  refund_reference: string | null;
  refunded_at: string | null;
  processed_at: string;
}

export interface SalesReturn {
  return_id: number;
  Order_Detail_ID: number;
  invoice_id: number;
  return_date: string;
  quantity: number;
  reason: string | null;
  return_amount: string | number | null;
  status: SalesReturnStatus;
  adjustment: SalesReturnAdjustment | null;
}

export interface SalesReturnCreate {
  Order_Detail_ID: number;
  invoice_id: number;
  return_date: string;
  quantity: number;
  reason: string | null;
  return_amount?: number | null;
}

export interface SalesReturnRefund {
  refund_method: SalesReturnRefundMethod;
  refund_reference: string | null;
  refunded_at: string;
}
