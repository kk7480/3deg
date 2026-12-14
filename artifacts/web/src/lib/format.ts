import { format } from "date-fns";

export function formatCurrency(cents: number | undefined | null) {
  if (cents == null) return "$0";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatDate(isoString: string | undefined | null) {
  if (!isoString) return "";
  return format(new Date(isoString), "MMM d, yyyy");
}

export function formatTime(isoString: string | undefined | null) {
  if (!isoString) return "";
  return format(new Date(isoString), "HH:mm");
}