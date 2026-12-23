"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useStellarWallet } from "@/hooks/useStellarWallet";
import { stellarAddressError } from "@/lib/stellarAddress";

const CONTRACT_ID = process.env.NEXT_PUBLIC_ZICKET_EVENT_CONTRACT_ID;

export function RecoverTicketModal({ isOpen, onClose, contractId = CONTRACT_ID, initialTicketId = "", onSuccess }: {
  isOpen: boolean; onClose: () => void; contractId?: string; initialTicketId?: string;
  onSuccess?: (txHash: string) => void;
}) {
  const { publicKey, connect, recoverTicket } = useStellarWallet();
  const [ticketId, setTicketId] = useState(initialTicketId);
  const [newOwner, setNewOwner] = useState("");
  const [signedPayload, setSignedPayload] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    if (!ticketId.trim()) { setError("Enter the ticket ID to recover."); return; }
    if (newOwner.trim()) {
      const v = stellarAddressError(newOwner, { label: "new owner address" });
      if (v) { setError(v); return; }
    }
    if (!signedPayload.trim()) { setError("Paste the signed recovery payload from your recovery key."); return; }
    if (!contractId) { setError("Ticket recovery isn't configured yet — the event contract address is missing."); return; }
    setPending(true); setError(null);
    try {
      const wallet = publicKey ? undefined : await connect("freighter");
      const hash = await recoverTicket({
        contractId, ticketId: ticketId.trim(),
        newOwner: newOwner.trim() || wallet?.publicKey || publicKey || undefined,
        signedPayload: signedPayload.trim(), wallet,
      });
      setTxHash(hash); onSuccess?.(hash);
    } catch (e) { setError(e instanceof Error ? e.message : "Recovery failed. Please try again."); }
    finally { setPending(false); }
  }

  const inputCls = "mt-1.5 w-full rounded-xl border px-3 py-2.5 text-sm";
  return (
    <Dialog open={isOpen} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[92vw] sm:max-w-[460px] rounded-2xl p-6">
        <DialogTitle className="text-2xl font-bold">Recover Ticket</DialogTitle>
        <DialogDescription className="text-sm">
          Reclaim a ticket with the signed payload from the Ed25519 recovery key you set up.
        </DialogDescription>
        <label className="mt-4 block text-sm font-medium" htmlFor="recover-ticket-id">Ticket ID</label>
        <input id="recover-ticket-id" value={ticketId} onChange={(e) => setTicketId(e.target.value)} className={inputCls} />
        <label className="mt-4 block text-sm font-medium" htmlFor="recover-new-owner">New owner address (optional)</label>
        <input id="recover-new-owner" value={newOwner} onChange={(e) => setNewOwner(e.target.value)}
          placeholder="G... (defaults to connected wallet)" autoComplete="off" spellCheck={false} className={`${inputCls} font-mono`} />
        <label className="mt-4 block text-sm font-medium" htmlFor="recover-payload">Signed recovery payload</label>
        <textarea id="recover-payload" value={signedPayload} onChange={(e) => setSignedPayload(e.target.value)}
          rows={3} className={`${inputCls} font-mono`} />
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
        {txHash && <p role="status" className="mt-2 break-all text-sm text-green-700">Recovery submitted: {txHash}</p>}
        <button type="button" disabled={pending} onClick={submit}
          className="mt-5 w-full rounded-full bg-[#6917AF] py-3.5 font-bold text-white disabled:opacity-60">
          {pending ? "Recovering…" : publicKey ? "Recover ticket" : "Connect wallet and recover"}
        </button>
      </DialogContent>
    </Dialog>
  );
}
