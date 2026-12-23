import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

const SELF = "GC4AU3SUIGS3BOPRSM5FNEIXJKPVWYFKKQQ5FL6XGQ3LUSHAQ73N2KL7";
const OTHER = "GAP7542XFKF2JEYHXGFUXP5LH2XTDQXMPIAS4FKPD2LOXVR6I3DJGSNN";

const wallet = {
  publicKey: SELF,
  connect: vi.fn(async () => ({ walletId: "freighter", publicKey: SELF, network: "TESTNET", networkPassphrase: "x" })),
  transferTicket: vi.fn(async () => "tx-transfer"),
  setRecoveryKey: vi.fn(async () => "tx-recovery-key"),
  recoverTicket: vi.fn(async () => "tx-recover"),
};
vi.mock("@/hooks/useStellarWallet", () => ({ useStellarWallet: () => wallet }));

import { TransferTicketModal } from "../TransferTicketModal";
import { SetupRecoveryKeyModal } from "../SetupRecoveryKeyModal";
import { RecoverTicketModal } from "../RecoverTicketModal";
import { TicketDetail } from "../TicketDetail";
import { buildDummyTickets } from "@/lib/dummyEvents/tickets";
import { dummyEvents } from "@/lib/dummyEvents/events";

beforeEach(() => vi.clearAllMocks());

describe("TransferTicketModal", () => {
  it("rejects invalid and self addresses, then transfers to a valid recipient", async () => {
    render(<TransferTicketModal ticketId="tkt-1" contractId="CCONTRACT" isOpen onClose={() => {}} />);
    const input = screen.getByLabelText(/recipient stellar address/i);
    fireEvent.change(input, { target: { value: "not-an-address" } });
    fireEvent.click(screen.getByRole("button", { name: /transfer ticket/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/valid Stellar public key/i);
    expect(wallet.transferTicket).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: SELF } });
    fireEvent.click(screen.getByRole("button", { name: /transfer ticket/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot transfer a ticket to yourself/i);
    expect(wallet.transferTicket).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: OTHER } });
    fireEvent.click(screen.getByRole("button", { name: /transfer ticket/i }));
    await waitFor(() => expect(wallet.transferTicket).toHaveBeenCalledWith(
      expect.objectContaining({ contractId: "CCONTRACT", ticketId: "tkt-1", recipient: OTHER })));
    expect(await screen.findByRole("status")).toHaveTextContent("tx-transfer");
  });
});

describe("SetupRecoveryKeyModal", () => {
  it("validates the recovery key and submits set_recovery_key", async () => {
    render(<SetupRecoveryKeyModal ticketId="tkt-1" contractId="CCONTRACT" isOpen onClose={() => {}} />);
    const input = screen.getByLabelText(/recovery public key/i);
    fireEvent.change(input, { target: { value: "GSHORT" } });
    fireEvent.click(screen.getByRole("button", { name: /set recovery key/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/valid Stellar public key/i);
    fireEvent.change(input, { target: { value: OTHER } });
    fireEvent.click(screen.getByRole("button", { name: /set recovery key/i }));
    await waitFor(() => expect(wallet.setRecoveryKey).toHaveBeenCalledWith(
      expect.objectContaining({ ticketId: "tkt-1", recoveryKey: OTHER })));
  });
});

describe("RecoverTicketModal", () => {
  it("requires a signed payload and submits recover_ticket", async () => {
    render(<RecoverTicketModal contractId="CCONTRACT" isOpen onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/ticket id/i), { target: { value: "tkt-9" } });
    fireEvent.click(screen.getByRole("button", { name: /recover ticket/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/signed recovery payload/i);
    fireEvent.change(screen.getByLabelText(/signed recovery payload/i), { target: { value: "signed-payload" } });
    fireEvent.click(screen.getByRole("button", { name: /recover ticket/i }));
    await waitFor(() => expect(wallet.recoverTicket).toHaveBeenCalledWith(
      expect.objectContaining({ ticketId: "tkt-9", signedPayload: "signed-payload", newOwner: SELF })));
  });
});

describe("TicketDetail actions", () => {
  it("disables transfer with tooltip for non-transferable tickets", () => {
    const ticket = { ...buildDummyTickets()[0], isTransferable: false };
    const event = dummyEvents.find((e) => e.id === ticket.eventId)!;
    render(<TicketDetail ticket={ticket} event={event} />);
    const btn = screen.getByRole("button", { name: /transfer ticket/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("title", expect.stringMatching(/non-transferable/i));
    expect(screen.getByRole("button", { name: /setup ticket recovery/i })).toBeEnabled();
  });
});
