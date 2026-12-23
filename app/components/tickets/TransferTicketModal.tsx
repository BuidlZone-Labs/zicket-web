"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useStellarWallet } from "@/hooks/useStellarWallet";
import { stellarAddressError } from "@/lib/stellarAddress";

const CONTRACT_ID = process.env.NEXT_PUBLIC_ZICKET_EVENT_CONTRACT_ID;

export function TransferTicketModal({ ticketId, isOpen, onClose, contractId = CONTRACT_ID, onSuccess }: {
  ticketId: string; isOpen: boolean; onClose: () => void; contractId?: string;
  onSuccess?: (txHash: string) => void;
}) {
  const { publicKey, connect, transferTicket } = useStellarWallet();
  const [recipient, setRecipient] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    const validation = stellarAddressError(recipient, { selfAddress: publicKey, label: "recipient address" });
    if (validation) { setError(validation); return; }
    if (!contractId) { setError("Ticket transfers aren't configured yet — the event contract address is missing."); return; }
    setPending(true); setError(null);
    try {
      const wallet = publicKey ? undefined : await connect("freighter");
      const self = wallet?.publicKey ?? publicKey;
      const selfError = stellarAddressError(recipient, { selfAddress: self, label: "recipient address" });
      if (selfError) { setError(selfError); return; }
      const hash = await transferTicket({ contractId, ticketId, recipient: recipient.trim(), wallet });
      setTxHash(hash); onSuccess?.(hash);
    } catch (e) { setError(e instanceof Error ? e.message : "Transfer failed. Please try again."); }
    finally { setPending(false); }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[92vw] sm:max-w-[460px] rounded-2xl p-6">
        <DialogTitle className="text-2xl font-bold">Transfer Ticket</DialogTitle>
        <DialogDescription className="text-sm">Send this ticket to another Stellar account. This cannot be undone.</DialogDescription>
        <label className="mt-4 block text-sm font-medium" htmlFor="transfer-recipient">Recipient Stellar address</label>
        <input id="transfer-recipient" value={recipient} onChange={(e) => setRecipient(e.target.value)}
          placeholder="G..." autoComplete="off" spellCheck={false}
          className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-mono text-sm" />
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
        {txHash && <p role="status" className="mt-2 break-all text-sm text-green-700">Transfer submitted: {txHash}</p>}
        <button type="button" disabled={pending} onClick={submit}
          className="mt-5 w-full rounded-full bg-[#6917AF] py-3.5 font-bold text-white disabled:opacity-60">
          {pending ? "Transferring…" : publicKey ? "Transfer ticket" : "Connect wallet and transfer"}
        </button>
      </DialogContent>
    </Dialog>
  );
}
