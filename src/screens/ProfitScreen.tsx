import { useMemo, useState } from "react";
import { Plus, Trash2, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { useApp } from "../context/AppContext";
import { useBills, useExpenses, useVariantCosts } from "../lib/hooks";
import { deleteExpense, saveExpense } from "../lib/actions";
import type { Expense } from "../lib/types";
import { cn, formatDate, isThisMonth, money, round2, todayKey } from "../lib/utils";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  useToast,
} from "../components/ui";

type Range = "all" | "month" | "custom";

export default function ProfitScreen() {
  const { t } = useApp();
  const { push } = useToast();
  const bills = useBills();
  const expenses = useExpenses();
  const costs = useVariantCosts();

  const [range, setRange] = useState<Range>("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayKey());
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const inRange = (dateStr: string) => {
    const day = dateStr.slice(0, 10);
    if (range === "month") return isThisMonth(dateStr);
    if (range === "custom") {
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    }
    return true;
  };

  const metrics = useMemo(() => {
    const costMap = costs ?? new Map<string, number>();
    let revenue = 0;
    let cost = 0;
    let discount = 0;
    let items = 0;

    for (const bill of bills ?? []) {
      if (!inRange(bill.created_at)) continue;
      discount += bill.discount_amount;
      for (const it of bill.items) {
        revenue += it.line_total;
        cost += it.qty * (it.variant_id ? costMap.get(it.variant_id) ?? 0 : 0);
        items += it.qty;
      }
    }

    const expenseList = (expenses ?? []).filter((e) => inRange(e.expense_date));
    const totalExpenses = expenseList.reduce((s, e) => s + e.amount, 0);
    const gross = revenue - discount - cost;

    return {
      revenue: round2(revenue),
      cost: round2(cost),
      discount: round2(discount),
      gross: round2(gross),
      totalExpenses: round2(totalExpenses),
      net: round2(gross - totalExpenses),
      items,
      expenseList,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bills, expenses, costs, range, from, to]);

  const previewAmount = Number(amount) || 0;
  const expenseInRange = inRange(date || todayKey());
  const previewBefore = metrics.net;
  const previewAfter = round2(
    previewBefore - (expenseInRange ? previewAmount : 0),
  );

  async function submitExpense() {
    const value = Number(amount);
    if (!value || value <= 0) {
      push(t("required"), "error");
      return;
    }
    setBusy(true);
    await saveExpense({
      amount: value,
      category,
      note,
      date: date || undefined,
      profitBefore: previewBefore,
      profitAfter: previewAfter,
    });
    setBusy(false);
    setAmount("");
    setNote("");
    setCategory("");
    push(t("expenseSaved"));
  }

  const loading = bills === undefined || expenses === undefined || costs === undefined;

  return (
    <div className="pb-4">
      <div className="px-4 pt-3">
        <p className="text-[12px] font-medium text-muted">{t("netProfit")}</p>
        <p
          className={cn(
            "text-[26px] font-extrabold tracking-tight tnum",
            metrics.net >= 0 ? "text-ink" : "text-danger",
          )}
        >
          {money(metrics.net)}
        </p>
        <p className="mt-0.5 text-[11.5px] text-muted">{t("profitHint")}</p>
      </div>

      <div className="mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 no-scrollbar">
        {(
          [
            ["all", t("allTime")],
            ["month", t("thisMonth")],
            ["custom", t("custom")],
          ] as Array<[Range, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setRange(key)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold",
              range === key ? "bg-brand text-white" : "bg-white text-muted border border-hair",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {range === "custom" && (
        <div className="mt-2 grid grid-cols-2 gap-2 px-4">
          <Field label={t("fromDate")}>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t("toDate")}>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
      )}

      {loading ? (
        <div className="mt-3 px-4">
          <div className="h-32 animate-pulse rounded-2xl bg-white" />
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 px-4">
            <MetricCard
              label={t("grossProfit")}
              value={money(metrics.gross)}
              icon={<TrendingUp className="h-4 w-4" />}
              tone={metrics.gross >= 0 ? "green" : "red"}
            />
            <MetricCard
              label={t("totalExpenses")}
              value={money(metrics.totalExpenses)}
              icon={<TrendingDown className="h-4 w-4" />}
              tone="red"
            />
          </div>

          <div className="mt-2 mx-4 rounded-xl border border-hair bg-white px-3.5 py-2.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-muted">{t("revenue")}</span>
              <span className="font-semibold text-ink tnum">{money(metrics.revenue)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[12px]">
              <span className="text-muted">{t("discount")}</span>
              <span className="font-semibold text-danger tnum">− {money(metrics.discount)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[12px]">
              <span className="text-muted">{t("costOfGoods")}</span>
              <span className="font-semibold text-danger tnum">− {money(metrics.cost)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-hair pt-1.5 text-[12px]">
              <span className="font-semibold text-ink">{t("qty")}</span>
              <span className="font-bold text-ink tnum">{metrics.items}</span>
            </div>
          </div>

          <div className="mt-4 px-4">
            <h3 className="text-[13px] font-bold text-ink">{t("totalExpenses")}</h3>

            <div className="mt-2 space-y-2.5 rounded-2xl border border-hair bg-white p-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label={t("expenseAmount")}>
                  <Input
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                    inputMode="decimal"
                    placeholder="0"
                  />
                </Field>
                <Field label={t("expenseDate")}>
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </Field>
              </div>
              <Field label={t("expenseCategory")}>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={t("expenseCategoryPlaceholder")}
                />
              </Field>
              <Field label={`${t("expenseNote")} (${t("optional")})`}>
                <Input value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>

              {previewAmount > 0 && (
                <div className="rounded-xl border border-hair bg-band px-3 py-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">
                    {t("expensePreviewTitle")}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[12.5px]">
                    <span className="text-muted">{t("profitBefore")}</span>
                    <span className="font-semibold text-ink tnum">{money(previewBefore)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[12.5px]">
                    <span className="text-muted">{t("profitAfter")}</span>
                    <span
                      className={cn(
                        "font-bold tnum",
                        previewAfter >= 0 ? "text-brand-dark" : "text-danger",
                      )}
                    >
                      {money(previewAfter)}
                    </span>
                  </div>
                  {!expenseInRange && (
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-amber">
                      {t("expenseOutsidePeriod")}
                    </p>
                  )}
                </div>
              )}

              <Button full onClick={submitExpense} loading={busy}>
                <Plus className="h-4 w-4" /> {t("addExpense")}
              </Button>
            </div>

            <div className="mt-3 overflow-hidden rounded-2xl border border-hair bg-white">
              {metrics.expenseList.length === 0 ? (
                <EmptyState
                  icon={<Wallet className="h-7 w-7" />}
                  title={t("noExpenses")}
                />
              ) : (
                metrics.expenseList.map((e, i) => (
                  <div
                    key={e.id}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5",
                      i > 0 && "border-t border-hair",
                    )}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#fef2f2] text-danger">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{e.category}</p>
                      <p className="truncate text-[11px] text-muted">
                        {formatDate(e.expense_date)}
                        {e.note ? ` · ${e.note}` : ""}
                      </p>
                      {e.profit_before != null && e.profit_after != null && (
                        <p className="truncate text-[10px] text-muted tnum">
                          {t("profitBefore")} {money(e.profit_before)} → {t("profitAfter")}{" "}
                          {money(e.profit_after)}
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 text-[12.5px] font-bold text-danger tnum">
                      {money(e.amount)}
                    </p>
                    <button
                      onClick={() => setDeleteTarget(e)}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fef2f2] text-danger"
                      aria-label={t("deleteExpense")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        title={t("deleteExpense")}
        desc={t("confirmDeleteExpense")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteExpense(deleteTarget.id);
            push(t("expenseDeleted"));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone: "green" | "red";
}) {
  return (
    <div className="rounded-xl border border-hair bg-white px-3 py-2.5">
      <div
        className={cn(
          "flex items-center gap-1.5 text-[10.5px] font-semibold",
          tone === "green" ? "text-brand-dark" : "text-danger",
        )}
      >
        {icon}
        {label}
      </div>
      <p
        className={cn(
          "mt-1 text-[16px] font-extrabold tnum",
          tone === "green" ? "text-brand-dark" : "text-danger",
        )}
      >
        {value}
      </p>
    </div>
  );
}
