
"use client";

import { useState, type FormEvent } from "react";
import type {
  Customer,
  CustomerCreate,
} from "../../types/customer";

type ContactType = "mobile" | "landline";

type CustomerFormProps = {
  initialData?: Customer | null;
  loading: boolean;
  onSubmit: (data: CustomerCreate) => Promise<void>;
  onCancel: () => void;
};

function getInitialContact(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value).replace(/\D/g, "").slice(0, 15);
  }

  if (Array.isArray(value)) {
    const firstContact = value.find(
      (item) =>
        typeof item === "string" || typeof item === "number"
    );

    return firstContact === undefined
      ? ""
      : String(firstContact).replace(/\D/g, "").slice(0, 15);
  }

  if (value && typeof value === "object") {
    const contactObject = value as Record<string, unknown>;

    const contactValue =
      contactObject.contact ??
      contactObject.contact_number ??
      contactObject.phone ??
      contactObject.phone_number ??
      contactObject.mobile ??
      contactObject.landline ??
      contactObject.number ??
      contactObject.value;

    return getInitialContact(contactValue);
  }

  return "";
}

function getInitialContactType(value: unknown): ContactType {
  if (typeof value === "string") {
    const normalized = value.toLowerCase();

    if (normalized.includes("landline")) {
      return "landline";
    }
  }

  return "mobile";
}

function splitCustomerName(name: string) {
  const trimmedName = name.trim();

  if (!trimmedName) {
    return { firstName: "", lastName: "" };
  }

  if (trimmedName.includes(",")) {
    const [lastName, ...firstNameParts] = trimmedName.split(",");

    return {
      firstName: firstNameParts.join(",").trim(),
      lastName: lastName.trim(),
    };
  }

  const parts = trimmedName.split(/\s+/);

  if (parts.length === 1) {
    return {
      firstName: parts[0],
      lastName: "",
    };
  }

  return {
    firstName: parts.slice(0, -1).join(" "),
    lastName: parts[parts.length - 1],
  };
}

export default function CustomerForm({
  initialData,
  loading,
  onSubmit,
  onCancel,
}: CustomerFormProps) {
  const initialName = splitCustomerName(initialData?.name ?? "");

  const [firstName, setFirstName] = useState(initialName.firstName);
  const [lastName, setLastName] = useState(initialName.lastName);

  const [contactType, setContactType] = useState<ContactType>(
    getInitialContactType(
      (initialData as Customer & { contact_type?: string } | null)
        ?.contact_type
    )
  );

  const [formData, setFormData] = useState<CustomerCreate>({
    name: initialData?.name ?? "",
    email: initialData?.email ?? "",
    contact: getInitialContact(initialData?.contact),
    address: initialData?.address ?? "",
    customer_type: initialData?.customer_type ?? "Individual",
  });

  function handleChange(
    field: keyof CustomerCreate,
    value: string
  ) {
    const sanitizedValue =
      field === "contact"
        ? value.replace(/\D/g, "").slice(0, 15)
        : value;

    setFormData((previous) => ({
      ...previous,
      [field]: sanitizedValue,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

    const payload = {
      ...formData,
      name: fullName,
      email: formData.email?.trim() || null,
      contact: formData.contact?.replace(/\D/g, "") || null,
      address: formData.address?.trim() || null,
      contact_type: contactType,
    };

    await onSubmit(payload);
  }

  const inputClass =
    "mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:py-2.5 sm:text-sm";

  return (
    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
      <div className="grid grid-cols-2 gap-3">
  <div>
    <label className="text-sm font-semibold text-slate-700">
      First Name *
    </label>
    <input
      required
      maxLength={75}
      className={inputClass}
      placeholder="Enter first name"
      value={firstName}
      onChange={(event) => setFirstName(event.target.value)}
    />
  </div>

  <div>
    <label className="text-sm font-semibold text-slate-700">
      Last Name *
    </label>
    <input
      required
      maxLength={75}
      className={inputClass}
      placeholder="Enter last name"
      value={lastName}
      onChange={(event) => setLastName(event.target.value)}
    />
  </div>
</div>

      <div>
        <label className="text-sm font-semibold text-slate-700">
          Customer Type *
        </label>
        <select
          required
          className={inputClass}
          value={formData.customer_type}
          onChange={(event) =>
            handleChange("customer_type", event.target.value)
          }
        >
          <option value="Individual">Individual</option>
          <option value="Business">Business</option>
        </select>
      </div>

      <div>
        <label className="text-sm font-semibold text-slate-700">
          Email Address
        </label>
        <input
          type="email"
          maxLength={255}
          className={inputClass}
          placeholder="customer@email.com"
          value={formData.email ?? ""}
          onChange={(event) =>
            handleChange("email", event.target.value)
          }
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-semibold text-slate-700">
          Contact Information
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-500">
              Contact Type
            </label>
            <select
              className={inputClass}
              value={contactType}
              onChange={(event) =>
                setContactType(event.target.value as ContactType)
              }
            >
              <option value="mobile">Contact Number</option>
              <option value="landline">Landline</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-500">
              Contact Number
            </label>
            <input
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={15}
              className={inputClass}
              placeholder="Enter digits only"
              value={formData.contact ?? ""}
              onChange={(event) =>
                handleChange("contact", event.target.value)
              }
            />
          </div>
        </div>
      </div>

      <div>
        <label className="text-sm font-semibold text-slate-700">
          Address
        </label>
        <textarea
          maxLength={255}
          rows={3}
          className={`${inputClass} resize-y`}
          placeholder="Enter complete address"
          value={formData.address ?? ""}
          onChange={(event) =>
            handleChange("address", event.target.value)
          }
        />
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end sm:gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:w-auto sm:py-2.5"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={
            loading ||
            !firstName.trim() ||
            !lastName.trim()
          }
          className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:py-2.5"
        >
          {loading
            ? "Saving..."
            : initialData
              ? "Update Customer"
              : "Save Customer"}
        </button>
      </div>
    </form>
  );
}
