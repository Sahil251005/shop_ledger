import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Settings,
  ReceiptText,
  ChevronDown,
  Trash2,
  MessageCircle,
  QrCode,
  IndianRupee,
  Store,
  Globe,
  Hash,
  Phone,
  Check,
  TrendingUp,
  Download,
  FileText,
  FileSpreadsheet,
} from "lucide-react";
import { Avatar } from "../components/ui";
import { useApp } from "../context/AppContext";
import { useBills, type BillWithItems } from "../lib/hooks";
import type { PaymentStatus } from "../lib/types";
import { cn, formatDate, isThisMonth, isToday, money, round2 } from "../lib/utils";
import {
  Badge,
  Button,
  ConfirmDialog,
  Divider,
  EmptyState,
  Field,
  Input,
  Select,
  Sheet,
  useToast,
} from "../components/ui";
import { deleteBill, recordPayment } from "../lib/actions";
import { UpiQrModal } from "../components/UpiQrModal";
import { buildWhatsAppReceipt, hasUpiId, isValidUpiId, whatsappUrl } from "../lib/receipt";
import { exportBillsCsv, exportSingleBillPdf } from "../lib/exports";
import { BillExportSheet } from "../components/BillExportSheet";
import ProfitScreen from "./ProfitScreen";

type Filter = "all" | "today" | "month" | "unpaid";
export type SalesTab = "history" | "profit" | "settings";

export default function SalesScreen({
  tab: controlledTab,
  onTabChange,
}: { tab?: SalesTab; onTabChange?: (tab: SalesTab) => void } = {}) {
  const { t, settings, saveSettings, lang, setLang } = useApp();
  const { push } = useToast();
  const bills = useBills();
  const [localTab, setLocalTab] = useState<SalesTab>("history");
  const tab = controlledTab ?? localTab;
  const setTab = onTabChange ?? setLocalTab;
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<BillWithItems | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BillWithItems | null>(null);
  const [qrAmount, setQrAmount] = useState(0);
  const [qrPhone, setQrPhone] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (bills ?? []).filter((b) => {
      if (filter === "today" && !isToday(b.created_at)) return false;
      if (filter === "month" && !isThisMonth(b.created_at)) return false;
      if (filter === "unpaid" && b.payment_status === "paid") return false;
      if (q) {
        const cust = b.customer?.name?.toLowerCase() ?? "";
        if (!b.bill_number.toLowerCase().includes(q) && !cust.includes(q)) return false;
      }
      return true;
    });
  }, [bills, filter, query]);

  const totals = useMemo(() => {
    const sales = round2(filtered.reduce((s, b) => s + b.total_amount, 0));
    const collected = round2(filtered.reduce((s, b) => s + b.paid_amount, 0));
    const pending = round2(filtered.reduce((s, b) => s + b.due, 0));
    return { sales, collected, pending, count: filtered.length };
  }, [filtered]);

  if (tab === "settings") {
    return (
      <SettingsTab
        onBack={() => setTab("history")}
        settings={settings}
        saveSettings={saveSettings}
        lang={lang}
        setLang={setLang}
      />
    );
  }

  if (tab === "profit") {
    return (
      <div className="pb-4">
        <SalesTabs tab={tab} onChange={setTab} />
        <ProfitScreen />
      </div>
    );
  }

  return (
    <div className="pb-4">
      <div className="px-5 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[12px] font-medium text-muted">{t("titleSales")}</p>
            <p className="text-[24px] font-extrabold tracking-tight text-ink tnum">
              {money(totals.sales)}
            </p>
          </div>
          <button
            onClick={() => setExportOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-hair bg-white px-3.5 py-2 text-[12px] font-semibold text-ink active:bg-band"
          >
            <Download className="h-3.5 w-3.5" /> {t("export")}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          <Stat label={t("billsCount")} value={String(totals.count)} />
          <Stat label={t("collected")} value={money(totals.collected)} tone="green" />
          <Stat label={t("pending")} value={money(totals.pending)} tone="red" />
        </div>
        <SalesTabs tab={tab} onChange={setTab} />
      </div>

      <div className="px-5 pt-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchBills")}
            className="h-10 w-full rounded-full border border-hair bg-white pl-10 pr-4 text-[13.5px] outline-none"
          />
        </div>
      </div>

      <div className="mt-2 flex gap-1.5 overflow-x-auto px-5 pb-1 no-scrollbar">
        {([
          ["all", t("all")],
          ["today", t("today")],
          ["month", t("thisMonth")],
          ["unpaid", t("statusUnpaid")],
        ] as Array<[Filter, string]>).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold",
              filter === key ? "bg-brand text-white" : "bg-white text-muted border border-hair",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-2 px-5">
        {bills === undefined ? (
          <div className="h-40 animate-pulse rounded-2xl bg-white" />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-hair bg-white">
            <EmptyState
              icon={<ReceiptText className="h-7 w-7" />}
              title={t("noSalesTitle")}
              desc={t("noSalesDesc")}
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-hair bg-white">
            {filtered.map((b, i) => (
              <button
                key={b.id}
                onClick={() => setDetail(b)}
                className={cn(
                  "flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-band",
                  i > 0 && "border-t border-hair",
                )}
              >
                <Avatar name={b.customer?.name ?? t("walkIn")} size={36} tone="slate" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <p className="truncate text-[13.5px] font-bold text-ink">
                      {b.customer?.name ?? t("walkIn")}
                    </p>
                    <StatusBadge status={b.payment_status} />
                  </div>
                  <p className="truncate text-[11px] text-muted">
                    {formatDate(b.created_at)} · {b.items.length} {t("items")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[13px] font-bold text-ink tnum">{money(b.total_amount)}</p>
                  {b.due > 0 && (
                    <p className="text-[10.5px] font-medium text-danger tnum">
                      {t("due")} {money(b.due)}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <BillDetailSheet
        bill={detail}
        onClose={() => setDetail(null)}
        onDelete={(b) => {
          setDetail(null);
          setDeleteTarget(b);
        }}
        onQr={(amt, phone) => {
          setQrAmount(amt);
          setQrPhone(phone ?? null);
          setQrOpen(true);
        }}
      />

      <ConfirmDialog
        open={deleteTarget != null}
        title={t("deleteBill")}
        desc={t("confirmDeleteBill")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteBill(deleteTarget.id);
            push(t("billDeleted"));
          }
          setDeleteTarget(null);
        }}
      />

      <UpiQrModal open={qrOpen} onClose={() => setQrOpen(false)} amount={qrAmount} phone={qrPhone} />

      <BillExportSheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        bills={bills ?? []}
      />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "green" | "red" }) {
  return (
    <div className="rounded-xl bg-white border border-hair px-2.5 py-2">
      <p className="text-[10.5px] text-muted">{label}</p>
      <p
        className={cn(
          "text-[13px] font-bold tnum",
          tone === "green" ? "text-brand-dark" : tone === "red" ? "text-danger" : "text-ink",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function SalesTabs({ tab, onChange }: { tab: SalesTab; onChange: (tab: SalesTab) => void }) {
  const { t } = useApp();
  const items: Array<{ key: SalesTab; label: string; icon: React.ReactNode }> = [
    { key: "history", label: t("historyTab"), icon: <ReceiptText className="h-3.5 w-3.5" /> },
    { key: "profit", label: t("profitTab"), icon: <TrendingUp className="h-3.5 w-3.5" /> },
    { key: "settings", label: t("settingsTab"), icon: <Settings className="h-3.5 w-3.5" /> },
  ];
  return (
    <div className="mx-4 mt-3 flex rounded-full bg-band p-0.5">
      {items.map((item) => (
        <button
          key={item.key}
          onClick={() => onChange(item.key)}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-semibold",
            tab === item.key ? "bg-white text-ink shadow-sm" : "text-muted",
          )}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}

function StatusBadge({ status }: { status: PaymentStatus }) {
  const { t } = useApp();
  if (status === "paid") return <Badge tone="green">{t("statusPaid")}</Badge>;
  if (status === "partial") return <Badge tone="amber">{t("statusPartial")}</Badge>;
  return <Badge tone="red">{t("statusUnpaid")}</Badge>;
}

export function BillDetailSheet({
  bill,
  onClose,
  onDelete,
  onQr,
}: {
  bill: BillWithItems | null;
  onClose: () => void;
  onDelete: (b: BillWithItems) => void;
  onQr: (amount: number, phone?: string | null) => void;
}) {
  const { t, settings } = useApp();
  const { push } = useToast();

  async function share() {
    if (!bill) return;
    const text = buildWhatsAppReceipt({
      settings,
      bill,
      items: bill.items,
      due: bill.due,
    });
    const phone = bill.customer?.phone || "";
    const url = whatsappUrl(phone, text);
    if (!url) {
      push(t("addCustomerPhone"), "info");
      return;
    }
    window.open(url, "_blank");
  }

  async function downloadPdf() {
    if (!bill) return;
    try {
      await exportSingleBillPdf(bill.id, settings);
      push(t("exported"));
    } catch {
      push(t("exportFailed"), "error");
    }
  }

  async function downloadCsv() {
    if (!bill) return;
    try {
      await exportBillsCsv([bill], `bill-${bill.bill_number}`);
      push(t("exported"));
    } catch {
      push(t("exportFailed"), "error");
    }
  }

  async function collect() {
    if (!bill || bill.due <= 0) return;
    await recordPayment({
      billId: bill.id,
      customerId: bill.customer_id,
      amount: bill.due,
      mode: "cash",
      note: "Collected from sales history",
    });
    push(t("paymentCollected"));
    onClose();
  }

  return (
    <Sheet open={bill != null} onClose={onClose} title={bill?.bill_number ?? ""}>
      {bill && (
        <div>
          <div className="flex items-center justify-between rounded-2xl bg-band px-4 py-3">
            <div>
              <p className="text-[12px] text-muted">{bill.customer?.name ?? t("walkIn")}</p>
              <p className="text-[11px] text-muted">{formatDate(bill.created_at)}</p>
            </div>
            <div className="text-right">
              <p className="text-[18px] font-extrabold text-ink tnum">{money(bill.total_amount)}</p>
              <StatusBadge status={bill.payment_status} />
            </div>
          </div>

          <div className="mt-3 overflow-hidden rounded-xl border border-hair">
            {bill.items.map((it, i) => (
              <div
                key={it.id}
                className={cn("flex items-start justify-between gap-2.5 px-4 py-3", i > 0 && "border-t border-hair")}
              >
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold text-ink">{it.product_name}</p>
                  <p className="text-[11px] text-muted tnum">
                    {it.variant_label} · {it.qty} × {money(it.unit_price)}
                  </p>
                </div>
                <p className="text-[12.5px] font-semibold text-ink tnum">{money(it.line_total)}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1.5 rounded-xl border border-hair px-4 py-3">
            <Row label={t("subtotal")} value={money(bill.subtotal)} />
            <Row label={t("discount")} value={`− ${money(bill.discount_amount)}`} />
            <Divider />
            <Row label={t("totalPayable")} value={money(bill.total_amount)} bold />
            <Row label={t("paid")} value={money(bill.paid_amount)} tone="green" />
            {bill.due > 0 && <Row label={t("due")} value={money(bill.due)} tone="red" bold />}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Button variant="soft" onClick={share} disabled={!bill.customer?.phone}>
              <MessageCircle className="h-4 w-4" /> {t("share")}
            </Button>
            {bill.due > 0 && hasUpiId(settings) ? (
              <Button onClick={() => onQr(bill.due, bill.customer?.phone ?? null)}>
                <QrCode className="h-4 w-4" /> {t("upiQr")}
              </Button>
            ) : (
              <Button variant="outline" onClick={onClose}>
                {t("close")}
              </Button>
            )}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <Button variant="outline" onClick={downloadPdf}>
              <FileText className="h-4 w-4" /> PDF
            </Button>
            <Button variant="outline" onClick={downloadCsv}>
              <FileSpreadsheet className="h-4 w-4" /> CSV
            </Button>
          </div>

          {!bill.customer?.phone && (
            <p className="mt-2 text-center text-[11.5px] text-muted">{t("addCustomerPhone")}</p>
          )}

          {bill.due > 0 && (
            <Button variant="outline" full className="mt-2" onClick={collect}>
              <IndianRupee className="h-4 w-4" /> {t("collectPayment")} · {money(bill.due)}
            </Button>
          )}

          <button
            onClick={() => onDelete(bill)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 py-2 text-[12px] font-semibold text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" /> {t("deleteBill")}
          </button>
        </div>
      )}
    </Sheet>
  );
}

function Row({
  label,
  value,
  bold,
  tone,
}: {
  label: string;
  value: string;
  bold?: boolean;
  tone?: "green" | "red";
}) {
  return (
    <div className="flex items-center justify-between">
      <span className={cn("text-[12px]", bold ? "font-semibold text-ink" : "text-muted")}>{label}</span>
      <span
        className={cn(
          "text-[12.5px] tnum",
          bold ? "font-bold" : "font-medium",
          tone === "green" ? "text-brand-dark" : tone === "red" ? "text-danger" : "text-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function SettingsTab({
  onBack,
  settings,
  saveSettings,
  lang,
  setLang,
}: {
  onBack: () => void;
  settings: ReturnType<typeof useApp>["settings"];
  saveSettings: ReturnType<typeof useApp>["saveSettings"];
  lang: ReturnType<typeof useApp>["lang"];
  setLang: ReturnType<typeof useApp>["setLang"];
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [shopName, setShopName] = useState(settings.shop_name);
  const [upiId, setUpiId] = useState(settings.upi_id);
  const [phone, setPhone] = useState(settings.phone);
  const [prefix, setPrefix] = useState(settings.bill_prefix);
  const [defaultLang, setDefaultLang] = useState(settings.default_lang);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setShopName(settings.shop_name);
    setUpiId(settings.upi_id);
    setPhone(settings.phone);
    setPrefix(settings.bill_prefix);
    setDefaultLang(settings.default_lang);
  }, [settings.shop_name, settings.upi_id, settings.phone, settings.bill_prefix, settings.default_lang]);

  async function save() {
    const trimmedUpi = upiId.trim();
    if (trimmedUpi && !isValidUpiId(trimmedUpi)) {
      push(t("invalidUpi"), "error");
      return;
    }
    setBusy(true);
    await saveSettings({
      shop_name: shopName.trim() || settings.shop_name,
      upi_id: trimmedUpi,
      phone: phone.trim(),
      bill_prefix: prefix.trim() || settings.bill_prefix,
      default_lang: defaultLang,
    });
    setBusy(false);
    push(t("settingsSaved"));
  }

  return (
    <div className="pb-6">
      <div className="flex items-center gap-2.5 px-5 pt-4">
        <button onClick={onBack} className="grid h-9 w-9 place-items-center rounded-full bg-white border border-hair">
          <ChevronDown className="h-4 w-4 rotate-90" />
        </button>
        <h2 className="text-[17px] font-bold text-ink">{t("shopSettings")}</h2>
      </div>

      <div className="mt-3 space-y-3 px-5">
        <div className="rounded-2xl border border-hair bg-white p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-brand-dark">
              <Store className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-ink">{t("shopName")}</p>
              <p className="text-[11px] text-muted">{t("shopSettings")}</p>
            </div>
          </div>
          <div className="space-y-3">
            <Field label={t("shopName")}>
              <Input value={shopName} onChange={(e) => setShopName(e.target.value)} />
            </Field>
            <Field label={t("upiId")} hint="example@ybl">
              <Input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@bank"
              />
            </Field>
            {!upiId.trim() && (
              <p className="text-[11.5px] text-muted">{t("upiNotSet")}</p>
            )}
            <Field label={t("phone")}>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                placeholder="919834224045"
              />
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={t("billPrefix")}>
                <Input value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} />
              </Field>
              <Field label={t("defaultLanguage")}>
                <Select
                  value={defaultLang}
                  onChange={(e) => setDefaultLang(e.target.value as "en" | "mr")}
                >
                  <option value="en">English</option>
                  <option value="mr">मराठी</option>
                </Select>
              </Field>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-hair bg-white p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-brand-dark">
              <Globe className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-ink">{t("language")}</p>
              <p className="text-[11px] text-muted">{t("defaultLanguage")}</p>
            </div>
          </div>
          <div className="flex gap-2.5">
            {(["en", "mr"] as const).map((l) => (
              <button
                key={l}
                onClick={() => {
                  setLang(l);
                  setDefaultLang(l);
                }}
                className={cn(
                  "flex-1 rounded-full py-3 text-[13px] font-semibold",
                  lang === l ? "bg-brand text-white" : "bg-band text-muted",
                )}
              >
                {l === "en" ? "English" : "मराठी"}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-hair bg-band px-5 py-3">
          <div className="flex items-center gap-2.5 text-[11.5px] text-muted">
            <Hash className="h-3.5 w-3.5" />
            {t("billNo")}: {prefix}-0001
          </div>
          <div className="mt-1 flex items-center gap-2.5 text-[11.5px] text-muted">
            <Phone className="h-3.5 w-3.5" />
            {t("whatsapp")}: +{phone}
          </div>
        </div>

        <Button full onClick={save} loading={busy}>
          <Check className="h-4 w-4" /> {t("saveSettings")}
        </Button>
      </div>
    </div>
  );
}
