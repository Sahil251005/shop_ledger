import type { Bill, ShopSettings } from "./types";
import { db } from "./db";
import { downloadText } from "./utils";

export interface ExportPdfOptions {
  bills: Bill[];
  settings: ShopSettings;
  title: string;
  subtitle?: string;
  filename: string;
}

function dueOf(bill: Pick<Bill, "total_amount" | "paid_amount">): number {
  return Math.max(0, bill.total_amount - bill.paid_amount);
}

function sortBills(bills: Bill[]): Bill[] {
  return [...bills].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function csvCell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function pdfMoney(value: number): string {
  return `Rs ${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function pdfDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function safeFilename(name: string): string {
  return name.replace(/[^a-z0-9._-]+/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

export async function exportBillsCsv(bills: Bill[], filename: string): Promise<void> {
  const customerIds = [...new Set(bills.map((b) => b.customer_id).filter((id): id is string => !!id))];
  const customers = customerIds.length
    ? await db.customers.where("id").anyOf(customerIds).toArray()
    : [];
  const names = new Map(customers.map((c) => [c.id, c.name]));
  const phones = new Map(customers.map((c) => [c.id, c.phone ?? ""]));
  const header = [
    "Bill No",
    "Date",
    "Customer",
    "Phone",
    "Subtotal",
    "Discount",
    "Total",
    "Paid",
    "Due",
    "Status",
  ];
  const rows = sortBills(bills).map((b) => [
    b.bill_number,
    b.created_at.slice(0, 10),
    b.customer_id ? names.get(b.customer_id) ?? "" : "Walk-in",
    b.customer_id ? phones.get(b.customer_id) ?? "" : "",
    b.subtotal.toFixed(2),
    b.discount_amount.toFixed(2),
    b.total_amount.toFixed(2),
    b.paid_amount.toFixed(2),
    dueOf(b).toFixed(2),
    b.payment_status,
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
  downloadText(`${safeFilename(filename)}.csv`, `\uFEFF${csv}`);
}

export async function exportBillsPdf({
  bills,
  settings,
  title,
  subtitle,
  filename,
}: ExportPdfOptions): Promise<void> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const sorted = sortBills(bills);
  const customerIds = [
    ...new Set(sorted.map((b) => b.customer_id).filter((id): id is string => !!id)),
  ];
  const customers = customerIds.length
    ? await db.customers.where("id").anyOf(customerIds).toArray()
    : [];
  const customerNames = new Map(customers.map((c) => [c.id, c.name]));
  const total = sorted.reduce((s, b) => s + b.total_amount, 0);
  const paid = sorted.reduce((s, b) => s + b.paid_amount, 0);
  const due = sorted.reduce((s, b) => s + dueOf(b), 0);

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.shop_name || "Shop Ledger", 14, 18);
  doc.setFontSize(12);
  doc.text(title, 14, 26);
  if (subtitle) {
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(subtitle, 14, 32);
  }
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, 14, subtitle ? 38 : 33);

  autoTable(doc, {
    startY: subtitle ? 44 : 39,
    head: [["Bill No", "Date", "Customer", "Total", "Paid", "Due", "Status"]],
    body: sorted.map((b) => [
      b.bill_number,
      pdfDate(b.created_at),
      b.customer_id ? customerNames.get(b.customer_id) ?? "—" : "Walk-in",
      pdfMoney(b.total_amount),
      pdfMoney(b.paid_amount),
      pdfMoney(dueOf(b)),
      b.payment_status,
    ]),
    foot: [[`${sorted.length} bills`, "", "", pdfMoney(total), pdfMoney(paid), pdfMoney(due), ""]],
    styles: { fontSize: 8, cellPadding: 2.5, overflow: "linebreak" },
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [240, 253, 244], textColor: [15, 23, 42], fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 28 },
      1: { cellWidth: 24 },
      2: { cellWidth: 40 },
      3: { cellWidth: 24 },
      4: { cellWidth: 24 },
      5: { cellWidth: 22 },
      6: { cellWidth: 20 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 40;
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Bills: ${sorted.length}`, 14, finalY + 10);
  doc.text(`Total sales: ${pdfMoney(total)}`, 14, finalY + 16);
  doc.text(`Collected: ${pdfMoney(paid)}`, 14, finalY + 22);
  doc.text(`Pending: ${pdfMoney(due)}`, 14, finalY + 28);

  doc.save(`${safeFilename(filename)}.pdf`);
}

export async function exportSingleBillPdf(
  billId: string,
  settings: ShopSettings,
): Promise<void> {
  const bill = await db.bills.get(billId);
  if (!bill) throw new Error("Bill not found");
  const [items, customer] = await Promise.all([
    db.bill_items.where("bill_id").equals(billId).toArray(),
    bill.customer_id ? db.customers.get(bill.customer_id) : Promise.resolve(undefined),
  ]);

  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const due = dueOf(bill);

  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.shop_name || "Shop Ledger", 14, 18);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  if (settings.phone) doc.text(`Phone: ${settings.phone}`, 14, 24);
  if (settings.upi_id) doc.text(`UPI: ${settings.upi_id}`, 14, 29);

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Bill No: ${bill.bill_number}`, 14, 40);
  doc.text(`Date: ${pdfDate(bill.created_at)}`, 14, 46);
  doc.text(`Customer: ${customer?.name ?? "Walk-in"}`, 14, 52);
  if (customer?.phone) doc.text(`Phone: ${customer.phone}`, 14, 58);

  autoTable(doc, {
    startY: customer?.phone ? 64 : 58,
    head: [["Item", "Qty", "Rate", "Amount"]],
    body: items.map((it) => [
      `${it.product_name}${it.variant_label ? ` (${it.variant_label})` : ""}`,
      String(it.qty),
      pdfMoney(it.unit_price),
      pdfMoney(it.line_total),
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 100 },
      1: { cellWidth: 20, halign: "right" },
      2: { cellWidth: 30, halign: "right" },
      3: { cellWidth: 32, halign: "right" },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60;
  const rows: Array<[string, string, boolean?]> = [
    ["Subtotal", pdfMoney(bill.subtotal)],
    ["Discount", `- ${pdfMoney(bill.discount_amount)}`],
    ["Total", pdfMoney(bill.total_amount), true],
    ["Paid", pdfMoney(bill.paid_amount)],
    ["Due", pdfMoney(due), true],
  ];
  let y = finalY + 12;
  for (const [label, value, bold] of rows) {
    doc.setFontSize(bold ? 11 : 10);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(label, 14, y);
    doc.text(value, 196, y, { align: "right" });
    y += 7;
  }

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("Thank you for shopping with us!", 14, y + 6);

  doc.save(`${safeFilename(`bill-${bill.bill_number}`)}.pdf`);
}
