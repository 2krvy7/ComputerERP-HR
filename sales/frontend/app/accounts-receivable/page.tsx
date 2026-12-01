"use client";

import AccountsReceivablePanel from "../../components/billing-collections/AccountsReceivablePanel";

export default function AccountsReceivablePage() {
  return (
    <main className="min-h-full bg-white p-5 text-slate-800 md:p-8">
      <div className="mx-auto max-w-7xl">
        <AccountsReceivablePanel />
      </div>
    </main>
  );
}