import { useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  TrendingUp,
  TrendingDown,
  Wallet,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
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
type ProfitMode = "net" | "gross";

export default function ProfitScreen() {
  const { t } = useApp();
  const bills = useBills();
  const expenses = useExpenses();
  const costs = useVariantCosts();

  const [range, setRange] = useState<Range>("month");
  const [mode, setMode] = useState<ProfitMode>("net");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [view, setView] = useState<"profit" | "all" | "add">("profit");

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

  const loading = bills === undefined || expenses === undefined || costs === undefined;

  if (view === "add") {
    return (
      <AddExpensePage
        netProfit={metrics.net}
        isDateInPeriod={inRange}
        onBack={() => setView("profit")}
        onSaved={() => setView("profit")}
      />
    );
  }

  if (view === "all") {
    return (
      <AllExpensesPage
        expenses={expenses ?? []}
        onBack={() => setView("profit")}
      />
    );
  }

  const headline = mode === "net" ? metrics.net : metrics.gross;

  return (
    <div className="pb-4">
      <div className="px-5 pt-4">
        <p className="text-[12px] font-medium text-muted">
          {mode === "net" ? t("netProfit") : t("grossProfit")}
        </p>
        <p
          className={cn(
            "text-[26px] font-extrabold tracking-tight tnum",
            headline >= 0 ? "text-ink" : "text-danger",
          )}
        >
          {money(headline)}
        </p>
        <p className="mt-0.5 text-[11.5px] text-muted">
          {mode === "net" ? t("netHint") : t("profitHint")}
        </p>
      </div>

      <div className="mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1 no-scrollbar">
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
              range === key ? "bg-brand text-white" : "bg-surface text-muted border border-hair",
            )}
          >
            {label}
          </button>
        ))}
        <span className="mx-0.5 h-5 w-px shrink-0 self-center bg-hair" />
        <div className="flex shrink-0 items-center rounded-full border border-hair bg-surface p-0.5">
          {(
            [
              ["net", t("netProfit")],
              ["gross", t("grossProfit")],
            ] as Array<[ProfitMode, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                mode === key ? "bg-mint text-brand-dark" : "text-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {range === "custom" && (
        <div className="mt-2 grid grid-cols-2 gap-2.5 px-5">
          <Field label={t("fromDate")}>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t("toDate")}>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
      )}

      {loading ? (
        <div className="mt-3 px-5">
          <div className="h-32 animate-pulse rounded-2xl bg-surface" />
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2.5 px-5">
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

          <div className="mt-2 mx-5 rounded-xl border border-hair bg-surface px-4 py-3.5">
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

          <div className="mt-4 px-5">
            <h3 className="text-[13px] font-bold text-ink">{t("totalExpenses")}</h3>

            <button
              onClick={() => setView("add")}
              className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-brand/25 bg-mint-soft px-4 py-4 text-left active:bg-mint"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-white">
                <Plus className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-ink">{t("addExpense")}</p>
                <p className="text-[11px] leading-relaxed text-muted">{t("addExpenseDesc")}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-brand-dark" />
            </button>

            {range === "all" ? (
              <button
                onClick={() => setView("all")}
                className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-hair bg-surface px-4 py-4 text-left active:bg-band"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mint-soft text-brand">
                  <Wallet className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-ink">{t("allExpenses")}</p>
                  <p className="text-[11px] text-muted tnum">
                    {metrics.expenseList.length} {t("expensesLabel")} ·{" "}
                    {money(metrics.totalExpenses)}
                  </p>
                </div>
                <span className="flex items-center gap-1 text-[11.5px] font-semibold text-brand-dark">
                  {t("viewAllExpenses")}
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ) : (
              <ExpenseList expenses={metrics.expenseList} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ExpenseForm({
  netProfit,
  isDateInPeriod,
  onSaved,
}: {
  netProfit: number;
  isDateInPeriod?: (dateStr: string) => boolean;
  onSaved?: () => void;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayKey());
  const [busy, setBusy] = useState(false);

  const previewAmount = Number(amount) || 0;
  const expenseInPeriod = isDateInPeriod ? isDateInPeriod(date || todayKey()) : true;
  const previewBefore = netProfit;
  const previewAfter = round2(previewBefore - (expenseInPeriod ? previewAmount : 0));

  async function submit() {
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
    onSaved?.();
  }

  return (
    <div className="mt-2 space-y-2.5 rounded-2xl border border-hair bg-surface p-3">
      <div className="grid grid-cols-2 gap-2.5">
        <Field label={t("expenseAmount")}>
          <Input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            placeholder="0"
          />
        </Field>
        <Field label={t("expenseDate")}>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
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
        <div className="rounded-xl border border-hair bg-band px-4 py-3">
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
          {!expenseInPeriod && (
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-amber">
              {t("expenseOutsidePeriod")}
            </p>
          )}
        </div>
      )}

      <Button full onClick={submit} loading={busy}>
        <Plus className="h-4 w-4" /> {t("addExpense")}
      </Button>
    </div>
  );
}

function ExpenseList({ expenses }: { expenses: Expense[] }) {
  const { t } = useApp();
  const { push } = useToast();
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const sorted = [...expenses].sort(
    (a, b) =>
      b.expense_date.localeCompare(a.expense_date) ||
      b.updated_at.localeCompare(a.updated_at),
  );

  return (
    <>
      <div className="mt-3 overflow-hidden rounded-2xl border border-hair bg-surface">
        {sorted.length === 0 ? (
          <EmptyState icon={<Wallet className="h-7 w-7" />} title={t("noExpenses")} />
        ) : (
          sorted.map((e, i) => (
            <div
              key={e.id}
              className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-hair")}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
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
              <p className="shrink-0 text-[12.5px] font-bold text-danger tnum">{money(e.amount)}</p>
              <button
                onClick={() => setDeleteTarget(e)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-danger-soft text-danger"
                aria-label={t("deleteExpense")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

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
    </>
  );
}

function AddExpensePage({
  netProfit,
  isDateInPeriod,
  onBack,
  onSaved,
}: {
  netProfit: number;
  isDateInPeriod: (dateStr: string) => boolean;
  onBack: () => void;
  onSaved: () => void;
}) {
  const { t } = useApp();

  return (
    <div className="pb-8">
      <div className="flex items-center gap-3 px-5 pt-4">
        <button
          onClick={onBack}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-hair bg-surface"
          aria-label={t("back")}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h2 className="text-[18px] font-bold text-ink">{t("addExpense")}</h2>
          <p className="text-[11.5px] text-muted">{t("addExpenseDesc")}</p>
        </div>
      </div>

      <div className="mt-4 px-5">
        <ExpenseForm
          netProfit={netProfit}
          isDateInPeriod={isDateInPeriod}
          onSaved={onSaved}
        />
      </div>
    </div>
  );
}

function AllExpensesPage({
  expenses,
  onBack,
}: {
  expenses: Expense[];
  onBack: () => void;
}) {
  const { t } = useApp();
  const total = expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="pb-8">
      <div className="flex items-center gap-3 px-5 pt-4">
        <button
          onClick={onBack}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-hair bg-surface"
          aria-label={t("back")}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold text-ink">{t("allExpenses")}</h2>
          <p className="text-[11.5px] text-muted tnum">
            {expenses.length} {t("expensesLabel")} · {money(total)}
          </p>
        </div>
      </div>

      <div className="mt-4 px-5">
        <ExpenseList expenses={expenses} />
      </div>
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
    <div className="rounded-xl border border-hair bg-surface px-4 py-3">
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
