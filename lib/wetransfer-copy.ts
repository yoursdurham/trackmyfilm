/**
 * Plain text staff paste into a WeTransfer title.
 * `Audra Madrigal-ETSY-2710` — full name, a hyphen, the order number as stored.
 * A missing name copies the order number alone.
 */
export function weTransferCopyText(
  customerName: string | null | undefined,
  orderNumber: string | null | undefined,
): string {
  const name = customerName?.trim() ?? "";
  const number = orderNumber?.trim() ?? "";
  if (!number) return "";
  if (!name) return number;
  return `${name}-${number}`;
}
