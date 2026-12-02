"use client";

import { useEffect, useState, type FormEvent } from "react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import {
  Badge,
  ConfirmDialog,
  DataList,
  Field,
  FormError,
  ItemCell,
  Modal,
  Toast,
  btnDanger,
  btnPrimary,
  btnSecondary,
  errorDetail,
  inputCls,
  peso,
  useApiList,
  useToast,
  type Column,
} from "@/components/erp-ui";

interface Item {
  IM_ID: number;
  SKU: string;
  Item_Name: string;
  Description: string | null;
  Category: string | null;
  Brand: string | null;
  ItemType: string | null;
  unit_of_measure: string | null;
  Price: number | null;
  status: string | null;
}

const initialFormData = {
  sku: "",
  item_name: "",
  description: "",
  category: "",
  brand: "",
  item_type: "",
  unit_of_measure: "",
  price: "",
  status: "Active",
};

type TypeFilter = "All" | "Raw" | "Finished";
const typeLabels: Record<TypeFilter, string> = {
  All: "All Items",
  Raw: "Raw Materials",
  Finished: "Finished Goods",
};

type ConfirmState = {
  title: string;
  message: string;
  onConfirm: () => Promise<void>;
} | null;

export default function ItemsPage() {
  const items = useApiList<Item>(
    "/item_master/",
    "Unable to load items. Please check your backend."
  );
  const { toast, notify } = useToast();

  // Search + type filter (the Dashboard links here with ?type=Raw or ?type=Finished)
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState<TypeFilter>("All");

  useEffect(() => {
    const type = new URLSearchParams(window.location.search).get("type");
    setSelectedType(type === "Raw" || type === "Finished" ? type : "All");
  }, []);

  // Add / edit pop-up
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState(initialFormData);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [confirm, setConfirm] = useState<ConfirmState>(null);

  // Active items first; inactive ones go down. Newest first inside each group.
  const sorted = [...items.data].sort(
    (a, b) =>
      Number((a.status ?? "Active") !== "Active") - Number((b.status ?? "Active") !== "Active") ||
      b.IM_ID - a.IM_ID
  );

  const search = searchTerm.trim().toLowerCase();
  const filtered = sorted.filter((item) => {
    const matchesSearch = [item.SKU, item.Item_Name, item.Category, item.Brand]
      .join(" ")
      .toLowerCase()
      .includes(search);
    return matchesSearch && (selectedType === "All" || item.ItemType === selectedType);
  });

  const counts: Record<TypeFilter, number> = {
    All: items.data.length,
    Raw: items.data.filter((i) => i.ItemType === "Raw").length,
    Finished: items.data.filter((i) => i.ItemType === "Finished").length,
  };

  // Suggestions so category / brand are typed the same way every time
  const categories = [...new Set(items.data.map((i) => i.Category).filter(Boolean))] as string[];
  const brands = [...new Set(items.data.map((i) => i.Brand).filter(Boolean))] as string[];

  function openAdd() {
    setEditingId(null);
    setFormData({ ...initialFormData, item_type: selectedType === "All" ? "" : selectedType });
    setFormError("");
    setShowForm(true);
  }

  function openEdit(item: Item) {
    setEditingId(item.IM_ID);
    setFormData({
      sku: item.SKU,
      item_name: item.Item_Name,
      description: item.Description ?? "",
      category: item.Category ?? "",
      brand: item.Brand ?? "",
      item_type: item.ItemType ?? "",
      unit_of_measure: item.unit_of_measure ?? "",
      price: item.Price === null ? "" : String(item.Price),
      status: item.status ?? "Active",
    });
    setFormError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormData(initialFormData);
    setFormError("");
  }

  async function saveItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    const isEditing = editingId !== null;

    try {
      const response = await apiFetch(isEditing ? `/item_master/${editingId}` : "/item_master/", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          price: formData.price === "" ? null : Number(formData.price),
          item_type: formData.item_type || null,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorDetail(data, "Unable to save item."));

      notify(isEditing ? "Item updated." : "Item added.");
      closeForm();
      await items.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save item.");
    } finally {
      setSaving(false);
    }
  }

  function askDelete(item: Item) {
    setConfirm({
      title: `Delete ${item.Item_Name}?`,
      message:
        "This cannot be undone. An item that already has stock or order history cannot be deleted. Set its status to Inactive instead.",
      onConfirm: async () => {
        const response = await apiFetch(`/item_master/${item.IM_ID}`, { method: "DELETE" });
        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw new Error(errorDetail(data, "Failed to delete item."));
        }
        notify("Item deleted.");
        setConfirm(null);
        await items.reload();
      },
    });
  }

  const columns: Column<Item>[] = [
    { header: "Item", primary: true, cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    {
      header: "Actions",
      action: true,
      cell: (r) => (
        <div className="flex gap-2 [&>button]:flex-1 md:[&>button]:flex-none">
          <button type="button" className={btnSecondary} onClick={() => openEdit(r)}>
            Edit
          </button>
          <button type="button" className={btnDanger} onClick={() => askDelete(r)}>
            Delete
          </button>
        </div>
      ),
    },
    {
      header: "Type",
      cell: (r) =>
        r.ItemType ? (
          <Badge tone={r.ItemType === "Raw" ? "blue" : "green"}>
            {r.ItemType === "Raw" ? "Raw Material" : r.ItemType === "Finished" ? "Finished Good" : r.ItemType}
          </Badge>
        ) : (
          "-"
        ),
    },
    { header: "Category", cell: (r) => r.Category || "-" },
    { header: "Brand", cell: (r) => r.Brand || "-" },
    { header: "Unit", cell: (r) => r.unit_of_measure || "-" },
    { header: "Price", cell: (r) => (r.Price == null ? "-" : peso(r.Price)) },
    {
      header: "Status",
      cell: (r) => <Badge tone={(r.status ?? "Active") === "Active" ? "green" : "gray"}>{r.status || "Active"}</Badge>,
    },
  ];

  const set = (field: keyof typeof initialFormData) => (value: string) =>
    setFormData((previous) => ({ ...previous, [field]: value }));

  return (
    <DashboardLayout title="Item Master" description="">
      <div className="flex h-full min-h-0 flex-col gap-3">
        {/* Toolbar: search + add on one row, filters under it */}
        <div className="shrink-0 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              aria-label="Search items"
              placeholder="Search by SKU, item name, category or brand..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputCls} sm:flex-1`}
            />
            <button type="button" className={btnPrimary} onClick={openAdd}>
              + Add Item
            </button>
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {(Object.keys(typeLabels) as TypeFilter[]).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={selectedType === type}
                onClick={() => setSelectedType(type)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-5 text-sm font-semibold transition-colors ${
                  selectedType === type
                    ? "border-[#365f68] bg-[#365f68] text-white"
                    : "border-[#B9CDD2] bg-white text-[#2B4D55] hover:bg-[#F2F7F8]"
                }`}
              >
                {typeLabels[type]} <span className="ml-1 opacity-80">{counts[type]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* List (paging resets whenever the search or filter changes) */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DataList
            key={`${selectedType}|${search}`}
            rows={filtered}
            columns={columns}
            rowKey={(r) => r.IM_ID}
            loading={items.loading}
            error={items.error}
            emptyText="No items found."
          />
        </div>
      </div>

      {/* Add / edit pop-up */}
      {showForm && (
        <Modal
          title={editingId !== null ? "Edit Item" : "Add New Item"}
          subtitle={editingId !== null ? `Item ID #${editingId}` : "Enter the item information below."}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={closeForm}>
                Cancel
              </button>
              {/* Submits the form below, so the browser's required-field checks still run */}
              <button type="submit" form="item-form" className={btnPrimary} disabled={saving}>
                {saving ? "Saving..." : editingId !== null ? "Update Item" : "Save Item"}
              </button>
            </>
          }
        >
          <form id="item-form" onSubmit={saveItem} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="SKU *">
              <input type="text" required placeholder="Enter SKU" value={formData.sku} onChange={(e) => set("sku")(e.target.value)} className={inputCls} />
            </Field>

            <Field label="Item name *">
              <input type="text" required placeholder="Enter item name" value={formData.item_name} onChange={(e) => set("item_name")(e.target.value)} className={inputCls} />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Description">
                <input type="text" placeholder="Enter description" value={formData.description} onChange={(e) => set("description")(e.target.value)} className={inputCls} />
              </Field>
            </div>

            <Field label="Category">
              <input type="text" list="item-categories" placeholder="Enter category" value={formData.category} onChange={(e) => set("category")(e.target.value)} className={inputCls} />
              <datalist id="item-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>

            <Field label="Brand">
              <input type="text" list="item-brands" placeholder="Enter brand" value={formData.brand} onChange={(e) => set("brand")(e.target.value)} className={inputCls} />
              <datalist id="item-brands">
                {brands.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </Field>

            <Field label="Item type">
              <select value={formData.item_type} onChange={(e) => set("item_type")(e.target.value)} className={inputCls}>
                <option value="">Select item type</option>
                <option value="Raw">Raw</option>
                <option value="Finished">Finished</option>
              </select>
            </Field>

            <Field label="Unit of measure">
              <input type="text" placeholder="e.g. pcs, box, unit" value={formData.unit_of_measure} onChange={(e) => set("unit_of_measure")(e.target.value)} className={inputCls} />
            </Field>

            <Field label="Price">
              <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="Enter price" value={formData.price} onChange={(e) => set("price")(e.target.value)} className={inputCls} />
            </Field>

            <Field label="Status">
              <select value={formData.status} onChange={(e) => set("status")(e.target.value)} className={inputCls}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </Field>

            {formError && (
              <div className="sm:col-span-2">
                <FormError>{formError}</FormError>
              </div>
            )}
          </form>
        </Modal>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel="Delete item"
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}

      <Toast toast={toast} />
    </DashboardLayout>
  );
}
