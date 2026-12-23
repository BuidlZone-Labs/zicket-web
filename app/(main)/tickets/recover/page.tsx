"use client";
import { useState } from "react";
import Link from "next/link";
import { RecoverTicketModal } from "@/app/components/tickets/RecoverTicketModal";

export default function RecoverTicketPage() {
  const [open, setOpen] = useState(true);
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">Recover a ticket</h1>
      <p className="mt-2 text-sm text-[#5C6170]">
        Use the Ed25519 recovery key you set up for a ticket to reclaim it to a wallet you control.
      </p>
      <button type="button" onClick={() => setOpen(true)}
        className="mt-6 rounded-full bg-[#6917AF] px-6 py-3.5 font-bold text-white">
        Recover ticket
      </button>
      <div className="mt-4">
        <Link href="/tickets" className="text-sm font-semibold">Back to my tickets</Link>
      </div>
      <RecoverTicketModal isOpen={open} onClose={() => setOpen(false)} />
    </div>
  );
}
