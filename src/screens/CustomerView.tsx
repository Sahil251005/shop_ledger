import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ReceiptText,
  ChevronRight,
  ShoppingBag,
  Wallet,
  QrCode,
  MessageCircle,
  CheckCircle2,
  Phone,
  IndianRupee,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { db } from "../lib/db";
import type { PaymentMode } from "../lib/types";
import { useBills, type BillWithItems } from "../lib/hooks";
import { cn, formatDate, formatDateTime, money, round2 } from "../lib/utils";
import { Badge, Button, Divider, EmptyState, Sheet } from "../components/ui";
import { UpiQrModal } from "../components/UpiQrModal";

export default function CustomerView({
  tab,
}: {
  tab: "bills" | "account";
}) {
  const { t, session, settings, signOut } = useApp();
  const [detail, setDetail] = useState<BillWithItems | null>(null);
  const [qrAmount, setQrAmount] = useState(0);
  const [qrOpen, setQrOpen] = useState(false);

  const myCustomer = useLiveQuery(async () => {
    if (!session) return null;
    return (await db.customers.where("user_id").equals(session.userId).first()) ?? null;
  }, [session?.userId]);

  const allBills = useBills();

  const myBills = useMemo(() => {
    if (!myCustomer) return [];
    return (allBills ?? []).filter((b) => b.customer_id === myCustomer.id);
  }, [allBills, myCustomer]);

  const totals = useMemo(() => {
    const billed = round2(myBills.reduce((s, b) => s + b.total_amount, 0));
    const paid = round2(myBills.reduce((s, b) => s + b.paid_amount, 0));
    return { billed, paid, due: round2(Math.max(0, billed - paid)) };
  }, [myBills]);

  const payments = useLiveQuery(async () => {
    if (!myBills.length) return [];
    const ids = myBills.map((b) => b.id);
    const rows = await db.payment_history.where("bill_id").anyOf(ids).toArray();
    return rows.sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  }, [myBills.map((b) => b.id).join(",")]);

  if (!myCustomer) {
    return (
      <div className="px-5 pt-4">
        <div className="rounded-2xl border border-hair bg-surface">
          <EmptyState
            icon={<ShoppingBag className="h-7 w-7" />}
            title={t("noBillsTitle")}
            desc="Your shop will link your account to your bills. Sign in with the email your shop has on file."
          />
        </div>
        <Button variant="outline" full className="mt-3" onClick={() => void signOut()}>
          {t("signOut")}
        </Button>
      </div>
    );
  }

  return (
    <div className="pb-4">
      {tab === "bills" ? (
        <>
          <div className="px-5 pt-4">
            <div className="relative overflow-hidden rounded-2xl bg-brand px-5 py-4 text-white">
              <p className="text-[11.5px] text-white/75">{t("outstandingBalance")}</p>
              <p className="mt-0.5 text-[30px] font-extrabold tracking-tight tnum">
                {money(totals.due)}
              </p>
              <div className="mt-2 flex items-center gap-3 border-t border-white/20 pt-2 text-[11px] text-white/80">
                <span>{t("totalSpent")} {money(totals.billed)}</span>
                <span>{t("paidToDate")} {money(totals.paid)}</span>
              </div>
              {totals.due > 0 && (
                <button
                  onClick={() => {
                    setQrAmount(totals.due);
                    setQrOpen(true);
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-surface py-3 text-[13px] font-bold text-brand-dark active:bg-mint"
                >
                  <QrCode className="h-4 w-4" /> {t("payNow")} · {money(totals.due)}
                </button>
              )}
            </div>
          </div>

          {totals.due > 0 && (
            <div className="mx-4 mt-2 rounded-xl bg-amber-soft px-3 py-2 text-[11.5px] font-medium text-amber">
              {t("outstandingBalance")} · {settings.shop_name}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between px-5">
            <p className="text-[13px] font-bold text-ink">{t("myBills")}</p>
            <span className="text-[11.5px] text-muted">{myBills.length} {t("bills")}</span>
          </div>

          <div className="mt-2 px-5">
            {myBills.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-hair bg-surface">
                <EmptyState
                  icon={<ReceiptText className="h-7 w-7" />}
                  title={t("noBillsTitle")}
                  desc={t("noBillsDesc")}
                />
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
                {myBills.map((b, i) => (
                  <button
                    key={b.id}
                    onClick={() => setDetail(b)}
                    className={cn(
                      "flex w-full items-center gap-3 px-3 py-3 text-left active:bg-band",
                      i > 0 && "border-t border-hair",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-full",
                        b.due > 0 ? "bg-danger-soft text-danger" : "bg-mint-soft text-brand",
                      )}
                    >
                      {b.due > 0 ? <Wallet className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[13px] font-semibold text-ink">{b.bill_number}</p>
                        {b.due > 0 ? (
                          <Badge tone="red">{t("due")}</Badge>
                        ) : (
                          <Badge tone="green">{t("statusPaid")}</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted">
                        {formatDate(b.created_at)} · {b.items.length} {t("items")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[13px] font-bold text-ink tnum">{money(b.total_amount)}</p>
                      {b.due > 0 && (
                        <p className="text-[10.5px] font-medium text-danger tnum">
                          {money(b.due)} {t("due")}
                        </p>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <AccountTab totals={totals} payments={payments ?? []} />
      )}

      <BillSheet
        bill={detail}
        onClose={() => setDetail(null)}
        onQr={(amt) => {
          setQrAmount(amt);
          setQrOpen(true);
        }}
      />
      <UpiQrModal open={qrOpen} onClose={() => setQrOpen(false)} amount={qrAmount} />
    </div>
  );
}

function AccountTab({
  totals,
  payments,
}: {
  totals: { billed: number; paid: number; due: number };
  payments: Array<{ id: string; amount: number; paid_at: string; payment_mode: string }>;
}) {
  const { t, settings, session, signOut } = useApp();
  const shopPhoneReady = settings.phone.replace(/[^\d]/g, "").length >= 10;
  const shopUpiReady = settings.upi_id.trim().includes("@");
  return (
    <div className="space-y-3 px-5 pt-4">
      <div className="rounded-2xl border border-hair bg-surface p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-mint text-[16px] font-bold text-brand-dark">
            {(session?.full_name ?? "C").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold text-ink">{session?.full_name}</p>
            <p className="truncate text-[12px] text-muted">{session?.email}</p>
          </div>
        </div>
        <Divider className="my-3" />
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div>
            <p className="text-[10.5px] text-muted">{t("totalSpent")}</p>
            <p className="text-[13px] font-bold text-ink tnum">{money(totals.billed)}</p>
          </div>
          <div>
            <p className="text-[10.5px] text-muted">{t("paidToDate")}</p>
            <p className="text-[13px] font-bold text-brand-dark tnum">{money(totals.paid)}</p>
          </div>
          <div>
            <p className="text-[10.5px] text-muted">{t("dueAmount")}</p>
            <p className="text-[13px] font-bold text-danger tnum">{money(totals.due)}</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-hair bg-surface p-4">
        <p className="mb-2 text-[13px] font-semibold text-ink">{t("shopContact")}</p>
        <p className="text-[13px] font-bold text-ink">{settings.shop_name}</p>
        {shopPhoneReady && (
          <p className="text-[12px] text-muted tnum">+{settings.phone}</p>
        )}
        {shopUpiReady && (
          <p className="text-[12px] text-muted tnum">{settings.upi_id}</p>
        )}
        <div className="mt-3 flex gap-2.5">
          <Button
            variant="soft"
            size="sm"
            className="flex-1"
            disabled={!shopPhoneReady}
            onClick={() => (window.location.href = `tel:+${settings.phone}`)}
          >
            <Phone className="h-3.5 w-3.5" /> {t("callCustomer")}
          </Button>
          <Button
            variant="soft"
            size="sm"
            className="flex-1"
            disabled={!shopPhoneReady}
            onClick={() =>
              window.open(
                `https://wa.me/${settings.phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(
                  `${t("reminderText")} ${settings.shop_name}`,
                )}`,
                "_blank",
              )
            }
          >
            <MessageCircle className="h-3.5 w-3.5" /> {t("whatsapp")}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-hair bg-surface">
        <p className="px-5 pt-4 text-[13px] font-semibold text-ink">{t("paymentHistory")}</p>
        {payments.length === 0 ? (
          <EmptyState icon={<Wallet className="h-6 w-6" />} title={t("noData")} />
        ) : (
          <div className="mt-1">
            {payments.map((p, i) => (
              <div
                key={p.id}
                className={cn("flex items-center gap-3 px-5 py-3", i > 0 && "border-t border-hair")}
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-mint-soft text-brand">
                  <IndianRupee className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-ink tnum">{money(p.amount)}</p>
                  <p className="text-[11px] text-muted">{formatDateTime(p.paid_at)}</p>
                </div>
                <Badge tone="green">{t(p.payment_mode as PaymentMode)}</Badge>
              </div>
            ))}
          </div>
        )}
      </div>

      <Button variant="outline" full onClick={() => void signOut()}>
        {t("signOut")}
      </Button>
    </div>
  );
}

function BillSheet({
  bill,
  onClose,
  onQr,
}: {
  bill: BillWithItems | null;
  onClose: () => void;
  onQr: (amount: number) => void;
}) {
  const { t, settings } = useApp();
  const shopUpiReady = settings.upi_id.trim().includes("@");
  return (
    <Sheet open={bill != null} onClose={onClose} title={t("billDetails")}>
      {bill && (
        <div>
          <div className="flex items-center justify-between rounded-2xl bg-band px-4 py-3">
            <div>
              <p className="text-[12.5px] font-semibold text-ink">{bill.bill_number}</p>
              <p className="text-[11px] text-muted">{formatDate(bill.created_at)}</p>
            </div>
            <div className="text-right">
              <p className="text-[18px] font-extrabold text-ink tnum">{money(bill.total_amount)}</p>
              {bill.due > 0 ? (
                <Badge tone="red">{t("due")} {money(bill.due)}</Badge>
              ) : (
                <Badge tone="green">{t("statusPaid")}</Badge>
              )}
            </div>
          </div>

          <p className="mb-1.5 mt-3 text-[12px] font-semibold text-muted">{t("itemsInBill")}</p>
          <div className="overflow-hidden rounded-xl border border-hair">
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
            <div className="flex justify-between">
              <span className="text-[12px] text-muted">{t("subtotal")}</span>
              <span className="text-[12.5px] font-medium text-ink tnum">{money(bill.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[12px] text-muted">{t("discount")}</span>
              <span className="text-[12.5px] font-medium text-ink tnum">− {money(bill.discount_amount)}</span>
            </div>
            <Divider />
            <div className="flex justify-between">
              <span className="text-[12.5px] font-semibold text-ink">{t("totalPayable")}</span>
              <span className="text-[13px] font-bold text-ink tnum">{money(bill.total_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[12px] text-muted">{t("paid")}</span>
              <span className="text-[12.5px] font-semibold text-brand-dark tnum">
                {money(bill.paid_amount)}
              </span>
            </div>
            {bill.due > 0 && (
              <div className="flex justify-between">
                <span className="text-[12px] font-semibold text-danger">{t("due")}</span>
                <span className="text-[13px] font-bold text-danger tnum">{money(bill.due)}</span>
              </div>
            )}
          </div>

          {bill.due > 0 ? (
            shopUpiReady ? (
              <Button full className="mt-3" onClick={() => onQr(bill.due)}>
                <QrCode className="h-4 w-4" /> {t("upiPay")} · {money(bill.due)}
              </Button>
            ) : (
              <p className="mt-3 text-center text-[11.5px] text-muted">{t("upiNotSet")}</p>
            )
          ) : (
            <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-mint-soft py-3 text-[12.5px] font-semibold text-brand-dark">
              <CheckCircle2 className="h-4 w-4" /> {t("allClear")}
            </div>
          )}
          <p className="mt-3 text-center text-[11px] text-muted">
            {t("payTo")} {settings.shop_name}
            {shopUpiReady ? ` · ${settings.upi_id}` : ""}
          </p>
        </div>
      )}
    </Sheet>
  );
}
