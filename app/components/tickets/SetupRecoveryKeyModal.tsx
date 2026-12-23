"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useStellarWallet } from "@/hooks/useStellarWallet";
import { stellarAddressError } from "@/lib/stellarAddress";

const CONTRACT_ID = process.env.NEXT_PUBLIC_ZICKET_EVENT_CONTRACT_ID;

export function SetupRecoveryKeyModal({ ticketId, isOpen, onClose, contractId = CONTRACT_ID, onSuccess }: {
  ticketId: string; isOpen: boolean; onClose: () => void; contractId?: string;
  onSuccess?: (txHash: string) => void;
}) {
  const { publicKey, connect, setRecoveryKey } = useStellarWallet();
  const [recoveryKey, setRecoveryKeyInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    const validation = stellarAddressError(recoveryKey, { label: "recovery public key" });
    if (validation) { setError(validation); return; }
    if (!contractId) { setError("Ticket recovery isn't configured yet — the event contract address is missing."); return; }
    setPending(true); setError(null);
    try {
      const wallet = publicKey ? undefined : await connect("freighter");
      const hash = await setRecoveryKey({ contractId, ticketId, recoveryKey: recoveryKey.trim(), wallet });
      setTxHash(hash); onSuccess?.(hash);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not set recovery key. Please try again."); }
    finally { setPending(false); }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[92vw] sm:max-w-[460px] rounded-2xl p-6">
        <DialogTitle className="text-2xl font-bold">Setup Ticket Recovery</DialogTitle>
        <DialogDescription className="text-sm">
          Set an Ed25519 recovery public key (a secondary wallet you control) that can recover this ticket if you lose access.
        </DialogDescription>
        <label className="mt-4 block text-sm font-medium" htmlFor="recovery-key">Recovery public key</label>
        <input id="recovery-key" value={recoveryKey} onChange={(e) => setRecoveryKeyInput(e.target.value)}
          placeholder="G..." autoComplete="off" spellCheck={false}
          className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-mono text-sm" />
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
        {txHash && <p role="status" className="mt-2 break-all text-sm text-green-700">Recovery key submitted: {txHash}</p>}
        <button type="button" disabled={pending} onClick={submit}
          className="mt-5 w-full rounded-full bg-[#6917AF] py-3.5 font-bold text-white disabled:opacity-60">
          {pending ? "Setting recovery key…" : publicKey ? "Set recovery key" : "Connect wallet and set recovery key"}
        </button>
      </DialogContent>
    </Dialog>
  );
}
