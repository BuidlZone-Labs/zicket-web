import { StrKey } from "@stellar/stellar-sdk";

/** True only for a checksum-valid Stellar Ed25519 public key (G...). */
export function isValidStellarPublicKey(value: string): boolean {
  const v = value.trim();
  return v.startsWith("G") && StrKey.isValidEd25519PublicKey(v);
}

export function stellarAddressError(
  value: string,
  opts: { selfAddress?: string | null; label?: string } = {},
): string | null {
  const v = value.trim();
  const label = opts.label ?? "address";
  if (!v) return `Enter a Stellar ${label}.`;
  if (!isValidStellarPublicKey(v))
    return `Enter a valid Stellar public key (G...) for the ${label}.`;
  if (opts.selfAddress && v === opts.selfAddress)
    return "You cannot transfer a ticket to yourself.";
  return null;
}
