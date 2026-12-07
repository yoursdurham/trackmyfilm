import { distinctOrderDateLabel } from "@/lib/dropoff-date";

type Props = {
  orderDate?: string | null;
  dropoffDate?: string | null;
  className?: string;
};

/** Smaller line under a drop-off date when the Squarespace day is different. */
export default function OrderDateNote({
  orderDate,
  dropoffDate,
  className = "text-xs text-slate-500",
}: Props) {
  const label = distinctOrderDateLabel(orderDate, dropoffDate);
  if (!label) return null;
  return <span className={`block ${className}`}>Order date: {label}</span>;
}
