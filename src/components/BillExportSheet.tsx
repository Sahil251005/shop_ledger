import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { Bill } from "../lib/types";
import { exportBillsCsv, exportBillsPdf, exportSingleBillPdf } from "../lib/exports";
import { cn, formatDate, money, startOfMonth, todayKey } from "../lib/utils";
import { Button, Field, Input, Select, Sheet, useToast } from "./ui";

type Scope = "all" | "range" | "month" | "bill";
type Format = "pdf" | "csv";

export function BillExportPanel({
  bills,
  title,
  defaultScope = "range",
  onDone,
}: {
  bills: Bill[];
  title?: string;
  defaultScope?: Scope;
  onDone?: () => void;
}) {
  const { t, settings } = useApp();
  const { push } = useToast();
  const [format, setFormat] = useState<Format>("pdf");
  const [scope, setScope] = useState<Scope>(defaultScope);
  const [from, setFrom] = useState(todayKey(startOfMonth()));
  const [to, setTo] = useState(todayKey());
  const [month, setMonth] = useState(todayKey().slice(0, 7));
  const [billId, setBillId] = useState("");
  const [busy, setBusy] = useState(false);

  const sortedBills = useMemo(
    () => [...bills].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [bills],
  );

  useEffect(() => {
    setBillId((prev) =>
      sortedBills.some((b) => b.id === prev) ? prev : sortedBills[0]?.id ?? "",
    );
  }, [sortedBills]);

  const selected = useMemo(() => {
    if (scope === "bill") return sortedBills.filter((b) => b.id === billId);
    if (scope === "month")
      return sortedBills.filter((b) => b.created_at.slice(0, 7) === month);
    if (scope === "range")
      return sortedBills.filter((b) => {
        const day = b.created_at.slice(0, 10);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      });
    return sortedBills;
  }, [sortedBills, scope, billId, month, from, to]);

  const selectedTotal = selected.reduce((s, b) => s + b.total_amount, 0);

  async function generate() {
    if (!selected.length) {
      push(t("noBillsToExport"), "error");
      return;
    }
    const scopeKey =
      scope === "bill"
        ? selected[0]?.bill_number ?? "bill"
        : scope === "month"
          ? month
          : scope === "range"
            ? `${from || "start"}-to-${to || "today"}`
            : "all-time";
    const base = title ? `${title}-bills-${scopeKey}` : `bills-${scopeKey}`;
    const subtitle =
      scope === "bill"
        ? selected[0]?.bill_number
        : scope === "month"
          ? month
          : scope === "range"
            ? `${from || "…"} → ${to || "…"}`
            : t("allBills");

    setBusy(true);
    try {
      if (format === "pdf") {
        if (scope === "bill") {
          await exportSingleBillPdf(selected[0].id, settings);
        } else {
          await exportBillsPdf({
            bills: selected,
            settings,
            title: t("billSummary"),
            subtitle,
            filename: base,
          });
        }
      } else {
        await exportBillsCsv(selected, base);
      }
      push(t("exported"));
      onDone?.();
    } catch {
      push(t("exportFailed"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="text-[12px] leading-relaxed text-muted">{t("exportBillsDesc")}</p>

      <div className="mt-4">
        <p className="mb-2 text-[12.5px] font-semibold text-muted">{t("exportFormat")}</p>
        <div className="grid grid-cols-2 gap-2.5">
          {(
            [
              { key: "pdf", label: t("exportPdf"), icon: FileText },
              { key: "csv", label: t("exportCsv"), icon: FileSpreadsheet },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setFormat(key)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl border py-3 text-[13px] font-semibold",
                format === key
                  ? "border-brand bg-mint-soft text-brand-dark"
                  : "border-hair bg-surface text-muted",
              )}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-[12.5px] font-semibold text-muted">{t("exportScope")}</p>
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {(
            [
              ["all", t("allTime")],
              ["range", t("dateRange")],
              ["month", t("month")],
              ["bill", t("particularBill")],
            ] as Array<[Scope, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setScope(key)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold",
                scope === key
                  ? "bg-brand text-white"
                  : "border border-hair bg-surface text-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {scope === "range" && (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Field label={t("fromDate")}>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t("toDate")}>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
      )}

      {scope === "month" && (
        <div className="mt-3">
          <Field label={t("month")}>
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </Field>
        </div>
      )}

      {scope === "bill" && (
        <div className="mt-3">
          <Field label={t("selectBill")}>
            <Select value={billId} onChange={(e) => setBillId(e.target.value)}>
              {sortedBills.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bill_number} · {formatDate(b.created_at)} · {money(b.total_amount)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between rounded-xl bg-band px-4 py-3">
        <div>
          <p className="text-[11px] text-muted">{t("billsCount")}</p>
          <p className="text-[15px] font-bold text-ink tnum">{selected.length}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-muted">{t("total")}</p>
          <p className="text-[15px] font-bold text-ink tnum">{money(selectedTotal)}</p>
        </div>
      </div>

      <Button full className="mt-4" onClick={generate} loading={busy} disabled={selected.length === 0}>
        <Download className="h-4 w-4" /> {busy ? t("generating") : t("export")}
      </Button>
    </>
  );
}

export function BillExportSheet({
  open,
  onClose,
  bills,
  title,
  defaultScope = "range",
}: {
  open: boolean;
  onClose: () => void;
  bills: Bill[];
  title?: string;
  defaultScope?: Scope;
}) {
  const { t } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title={t("exportBills")}>
      <BillExportPanel
        key={open ? "open" : "closed"}
        bills={bills}
        title={title}
        defaultScope={defaultScope}
        onDone={onClose}
      />
    </Sheet>
  );
}
