import type { Bill, BillItem, ShopSettings } from "./types";
import { money } from "./utils";

interface ReceiptInput {
  settings: ShopSettings;
  bill: Pick<Bill, "bill_number" | "created_at" | "total_amount" | "paid_amount">;
  items: Array<Pick<BillItem, "product_name" | "variant_label" | "qty" | "unit_price" | "line_total">>;
  due: number;
}

export function isValidUpiId(value: string): boolean {
  const v = value.trim();
  return /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z0-9.\-_]{2,}$/.test(v);
}

export function hasUpiId(settings: ShopSettings): boolean {
  return isValidUpiId(settings.upi_id);
}

export function buildWhatsAppReceipt({ settings, bill, items, due }: ReceiptInput): string {
  const lines: string[] = [];
  lines.push(`*${settings.shop_name}*`);
  lines.push(`Bill No: ${bill.bill_number}`);
  lines.push(`Date: ${new Date(bill.created_at).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })}`);
  lines.push("");
  for (const it of items) {
    const label = it.variant_label ? ` (${it.variant_label})` : "";
    lines.push(`• ${it.product_name}${label}`);
    lines.push(`  ${it.qty} × ${money(it.unit_price)} = ${money(it.line_total)}`);
  }
  lines.push("");
  lines.push(`*Total Payable: ${money(bill.total_amount)}*`);
  lines.push(`Paid: ${money(bill.paid_amount)}`);
  lines.push(`Balance Due: ${money(due)}`);
  if (due > 0 && hasUpiId(settings)) {
    lines.push("");
    lines.push(`Pay via UPI: ${settings.upi_id.trim()}`);
  }
  lines.push("");
  lines.push("Thank you for shopping with us!");
  return lines.join("\n");
}

export function buildUpiRequest(
  settings: ShopSettings,
  items: Array<{ name: string; label?: string; qty: number }>,
  amount: number,
): string {
  const lines: string[] = [`*${settings.shop_name}*`, ""];
  for (const it of items) {
    lines.push(`• ${it.qty} × ${it.name}${it.label ? ` (${it.label})` : ""}`);
  }
  lines.push("");
  lines.push(`*Total: ${money(amount)}*`);
  lines.push(`Pay via UPI: ${settings.upi_id.trim()}`);
  lines.push(upiUri(settings, amount));
  return lines.join("\n");
}

export function whatsappUrl(phone: string, text: string): string {
  const clean = (phone ?? "").replace(/[^\d]/g, "");
  if (clean.length < 10) return "";
  const target = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`;
}

export function upiUri(settings: ShopSettings, amount: number): string {
  return `upi://pay?pa=${settings.upi_id.trim()}&pn=${encodeURIComponent(
    settings.shop_name,
  )}&am=${amount.toFixed(2)}&cu=INR`;
}

export function openExternal(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}
