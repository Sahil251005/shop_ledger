import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  Phone,
  MessageCircle,
  ChevronRight,
  Users,
  IndianRupee,
  CalendarClock,
  ReceiptText,
  StickyNote,
  ArrowLeft,
  Wallet,
  Download,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  useCustomerBalances,
  useCustomerBills,
  useCustomerNotes,
  useCustomerPayments,
  type CustomerBalance,
  type BillWithItems,
} from "../lib/hooks";
import { db } from "../lib/db";
import { UpiQrModal } from "../components/UpiQrModal";
import { BillExportSheet } from "../components/BillExportSheet";
import { BillDetailSheet } from "./SalesScreen";
import { cn, formatDate, formatDateTime, money, round2 } from "../lib/utils";
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Sheet,
  Textarea,
  useToast,
} from "../components/ui";
import { addCustomerNote, deleteBill, recordPayment, saveCustomer } from "../lib/actions";
import type { Customer, CustomerNote, PaymentMode } from "../lib/types";
import { whatsappUrl } from "../lib/receipt";

export default function CustomersScreen() {
  const { t } = useApp();
  const balances = useCustomerBalances();
  const [query, setQuery] = useState("");
  const [profileId, setProfileId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = balances ?? [];
    if (!q) return list;
    return list.filter(
      (b) =>
        b.customer.name.toLowerCase().includes(q) || (b.customer.phone ?? "").includes(q),
    );
  }, [balances, query]);

  const active = balances?.find((b) => b.customer.id === profileId) ?? null;

  if (active) {
    return (
      <CustomerProfile
        balance={active}
        onBack={() => setProfileId(null)}
      />
    );
  }

  const totalPending = (balances ?? []).reduce((s, b) => s + b.due, 0);

  return (
    <div className="pb-4">
      <div className="px-5 pt-4">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[12px] font-medium text-muted">{t("pendingUdhar")}</p>
            <p className="text-[24px] font-extrabold tracking-tight text-ink tnum">
              {money(totalPending)}
            </p>
            <p className="text-[11.5px] text-muted">
              {balances?.length ?? 0} {t("totalCustomers")}
            </p>
          </div>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> {t("addCustomer")}
          </Button>
        </div>
      </div>

      <div className="px-5 pt-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search")}
            className="h-10 w-full rounded-full border border-hair bg-surface pl-10 pr-4 text-[13.5px] outline-none"
          />
        </div>
      </div>

      <div className="mt-3 px-5">
        {balances === undefined ? (
          <div className="h-40 animate-pulse rounded-2xl bg-surface" />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-hair bg-surface">
            <EmptyState
              icon={<Users className="h-7 w-7" />}
              title={t("noCustomersTitle")}
              desc={t("noCustomersDesc")}
              action={
                <Button onClick={() => setAddOpen(true)}>
                  <Plus className="h-4 w-4" /> {t("addCustomer")}
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
            {filtered.map((b, i) => (
              <button
                key={b.customer.id}
                onClick={() => setProfileId(b.customer.id)}
                className={cn(
                  "flex w-full items-center gap-3 px-3 py-3 text-left active:bg-band",
                  i > 0 && "border-t border-hair",
                )}
              >
                <Avatar name={b.customer.name} size={40} tone={b.due > 0 ? "green" : "slate"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    {b.customer.name}
                  </p>
                  <p className="truncate text-[11.5px] text-muted tnum">
                    {b.customer.phone || "—"} · {b.billCount} {t("bills")}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={cn(
                      "text-[13.5px] font-bold tnum",
                      b.due > 0 ? "text-danger" : "text-brand",
                    )}
                  >
                    {money(b.due)}
                  </p>
                  <p className="text-[10.5px] text-muted">{b.due > 0 ? t("due") : t("noPending")}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </button>
            ))}
          </div>
        )}
      </div>

      <AddCustomerSheet open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}

function CustomerProfile({
  balance,
  onBack,
}: {
  balance: CustomerBalance;
  onBack: () => void;
}) {
  const { t, settings } = useApp();
  const { push } = useToast();
  const [tab, setTab] = useState<"overview" | "payments" | "notes">("overview");
  const [payOpen, setPayOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [selectedNote, setSelectedNote] = useState<CustomerNote | null>(null);

  const customer = balance.customer;
  const bills = useCustomerBills(balance.customerIds) ?? [];
  const payments = useCustomerPayments(balance.customerIds) ?? [];
  const notes = useCustomerNotes(balance.customerIds) ?? [];
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [billDetail, setBillDetail] = useState<BillWithItems | null>(null);
  const [qrAmount, setQrAmount] = useState(0);
  const [qrOpen, setQrOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    if (!selectedBillId) {
      setBillDetail(null);
      return;
    }
    void (async () => {
      const b = await db.bills.get(selectedBillId);
      if (!b) return;
      const items = await db.bill_items.where("bill_id").equals(selectedBillId).toArray();
      const paymentsList = await db.payment_history.where("bill_id").equals(selectedBillId).toArray();
      const cust = await db.customers.get(b.customer_id ?? "");
      const due = round2(Math.max(0, b.total_amount - b.paid_amount));
      setBillDetail({
        ...b,
        due,
        customer: cust ?? null,
        items,
        payments: paymentsList,
      });
    })();
  }, [selectedBillId]);

  const lifetime = balance.billed;
  const monthly = balance.monthlyBilled;

  return (
    <div className="pb-6">
      <div className="bg-brand px-5 pb-5 pt-4 text-white">
        <button onClick={onBack} className="mb-3 flex items-center gap-1 text-[12.5px] text-white/80">
          <ArrowLeft className="h-4 w-4" /> {t("titleCustomers")}
        </button>
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-surface/20 text-[16px] font-bold">
            {customer.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-bold">{customer.name}</p>
            <p className="text-[12px] text-white/75 tnum">{customer.phone || "—"}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-white/75">{t("outstanding")}</p>
            <p className="text-[18px] font-extrabold tnum">{money(balance.due)}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-surface/10 px-3 py-2">
            <p className="text-[10.5px] text-white/70">{t("lifetime")}</p>
            <p className="text-[15px] font-bold tnum">{money(lifetime)}</p>
          </div>
          <div className="rounded-xl bg-surface/10 px-3 py-2">
            <p className="text-[10.5px] text-white/70">{t("monthly")}</p>
            <p className="text-[15px] font-bold tnum">{money(monthly)}</p>
          </div>
        </div>
      </div>

      <div className="px-5 pt-4">
        <div className="flex gap-2.5">
          <Button
            variant="soft"
            size="sm"
            className="flex-1"
            onClick={() => customer.phone && (window.location.href = `tel:${customer.phone}`)}
          >
            <Phone className="h-3.5 w-3.5" /> {t("callCustomer")}
          </Button>
          <Button
            variant="soft"
            size="sm"
            className="flex-1"
            onClick={() => {
              if (!customer.phone) {
                push(t("customerPhone"), "error");
                return;
              }
              const text = `${t("reminderText")} ${settings.shop_name}: ${money(balance.due)}`;
              const url = whatsappUrl(customer.phone, text);
              if (!url) {
                push(t("addCustomerPhone"), "error");
                return;
              }
              window.open(url, "_blank");
            }}
          >
            <MessageCircle className="h-3.5 w-3.5" /> {t("whatsapp")}
          </Button>
          <Button size="sm" className="flex-1" onClick={() => setPayOpen(true)}>
            <IndianRupee className="h-3.5 w-3.5" /> {t("pay")}
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          full
          className="mt-2.5"
          onClick={() => setExportOpen(true)}
        >
          <Download className="h-3.5 w-3.5" /> {t("exportBills")}
        </Button>
      </div>

      <div className="mx-4 mt-3 flex rounded-full bg-band p-0.5">
        {([
          ["overview", t("overview"), ReceiptText],
          ["payments", t("paymentHistory"), Wallet],
          ["notes", t("followUpNotes"), StickyNote],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-semibold",
              tab === key ? "bg-surface text-ink shadow-sm" : "text-muted",
            )}
          >
            <Icon className="h-3 w-3" /> {label}
          </button>
        ))}
      </div>

      <div className="mt-3 px-5">
        {tab === "overview" && (
          <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
            {bills.length === 0 ? (
              <EmptyState icon={<ReceiptText className="h-6 w-6" />} title={t("noBills")} />
            ) : (
              bills.map((b, i) => {
                const due = Math.max(0, b.total_amount - b.paid_amount);
                return (
                  <button
                    key={b.id}
                    onClick={() => setSelectedBillId(b.id)}
                    className={cn(
                      "flex w-full items-center justify-between px-3 py-3 text-left active:bg-band",
                      i > 0 && "border-t border-hair",
                    )}
                  >
                    <div>
                      <p className="text-[14px] font-bold text-ink tnum">
                        {money(b.total_amount)}
                      </p>
                      <p className="text-[11.5px] text-muted">
                        {formatDate(b.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      {due > 0 ? (
                        <span className="text-[12px] font-bold text-danger tnum">
                          {t("due")} {money(due)}
                        </span>
                      ) : (
                        <span className="text-[12px] font-semibold text-brand-dark">
                          {t("statusPaid")}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {tab === "payments" && (
          <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
            {payments.length === 0 ? (
              <EmptyState icon={<Wallet className="h-6 w-6" />} title={t("noData")} />
            ) : (
              payments.map((p, i) => (
                <div
                  key={p.id}
                  className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-hair")}
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-mint-soft text-brand">
                    <IndianRupee className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-ink">{money(p.amount)}</p>
                    <p className="text-[11px] text-muted">
                      {formatDateTime(p.paid_at)} · {t(p.payment_mode)}
                    </p>
                  </div>
                  <Badge tone="green">{t("paid")}</Badge>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "notes" && (
          <div>
            <Button variant="outline" full onClick={() => setNoteOpen(true)} className="mb-2">
              <Plus className="h-4 w-4" /> {t("addNote")}
            </Button>
            <div className="space-y-2.5">
              {notes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-hair bg-surface">
                  <EmptyState icon={<StickyNote className="h-6 w-6" />} title={t("noNotes")} />
                </div>
              ) : (
                notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-stretch gap-2.5 rounded-xl border border-hair bg-surface"
                  >
                    <button
                      onClick={() => setSelectedNote(n)}
                      className="min-w-0 flex-1 px-4 py-3 text-left active:bg-band"
                    >
                      <p className="text-[12.5px] leading-relaxed text-ink">{n.note}</p>
                      <div className="mt-1.5 flex items-center gap-2.5 text-[10.5px] text-muted">
                        <span>{formatDate(n.created_at)}</span>
                        {n.follow_up_date && (
                          <span className="flex items-center gap-1 text-amber">
                            <CalendarClock className="h-3 w-3" /> {formatDate(n.follow_up_date)}
                          </span>
                        )}
                      </div>
                    </button>
                    <button
                      aria-label={t("shareWhatsApp")}
                      onClick={() => {
                        if (!customer.phone) {
                          push(t("customerPhone"), "error");
                          return;
                        }
                        const url = whatsappUrl(customer.phone, noteMessage(n, settings.shop_name, balance.due, customer.name));
                        if (!url) {
                          push(t("addCustomerPhone"), "error");
                          return;
                        }
                        window.open(url, "_blank");
                      }}
                      className="grid w-11 place-items-center rounded-r-xl border-l border-hair text-brand active:bg-mint-soft"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <PaySheet
        open={payOpen}
        onClose={() => setPayOpen(false)}
        customerId={customer.id}
        due={balance.due}
      />
      <NoteSheet open={noteOpen} onClose={() => setNoteOpen(false)} customerId={customer.id} />
      <NoteDetailSheet
        note={selectedNote}
        onClose={() => setSelectedNote(null)}
        customer={customer}
        due={balance.due}
      />
      <BillDetailSheet
        bill={billDetail}
        onClose={() => setSelectedBillId(null)}
        onDelete={async (b: BillWithItems) => {
          await deleteBill(b.id);
          setSelectedBillId(null);
          push(t("billDeleted"));
        }}
        onQr={(amt: number) => {
          setQrAmount(amt);
          setQrOpen(true);
        }}
      />
      <UpiQrModal open={qrOpen} onClose={() => setQrOpen(false)} amount={qrAmount} />

      <BillExportSheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        bills={bills}
        title={customer.name}
        defaultScope="all"
      />
    </div>
  );
}

function PaySheet({
  open,
  onClose,
  customerId,
  due,
}: {
  open: boolean;
  onClose: () => void;
  customerId: string;
  due: number;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<PaymentMode>("cash");
  const [note, setNote] = useState("");

  async function submit() {
    const amt = Number(amount) || 0;
    if (amt <= 0) {
      push(t("required"), "error");
      return;
    }
    await recordPayment({
      billId: null,
      customerId,
      amount: amt,
      mode,
      note,
    });
    push(t("paymentAdded"));
    setAmount("");
    setNote("");
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("recordPayment")}
      footer={
        <Button full onClick={submit}>
          {t("save")}
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="rounded-xl bg-danger-soft px-3 py-2 text-[12px] font-semibold text-danger">
          {t("outstanding")}: {money(due)}
        </div>
        <Field label={t("amount")}>
          <Input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            placeholder="0"
          />
        </Field>
        {due > 0 && (
          <button
            onClick={() => setAmount(String(due))}
            className="text-[11.5px] font-semibold text-brand"
          >
            {t("clearDues")} · {money(due)}
          </button>
        )}
        <Field label={t("paymentMode")}>
          <div className="flex flex-wrap gap-1.5">
            {(["cash", "upi", "card", "other"] as PaymentMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[12px] font-semibold capitalize",
                  mode === m ? "border-brand bg-mint text-brand-dark" : "border-hair bg-surface text-muted",
                )}
              >
                {t(m)}
              </button>
            ))}
          </div>
        </Field>
        <Field label={`${t("notes")} (${t("optional")})`}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

function NoteSheet({
  open,
  onClose,
  customerId,
}: {
  open: boolean;
  onClose: () => void;
  customerId: string;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");

  async function submit() {
    if (!note.trim()) {
      push(t("required"), "error");
      return;
    }
    await addCustomerNote({
      customerId,
      note: note.trim(),
      followUpDate: followUp || null,
    });
    push(t("noteAdded"));
    setNote("");
    setFollowUp("");
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("addNote")}
      footer={
        <Button full onClick={submit}>
          {t("saveNote")}
        </Button>
      }
    >
      <div className="space-y-3">
        <Field label={t("notes")}>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("notePlaceholder")}
          />
        </Field>
        <Field label={`${t("followUpDate")} (${t("optional")})`}>
          <Input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

function noteMessage(note: CustomerNote, shopName: string, due: number, customerName: string): string {
  const lines = [`*${shopName}*`, "", note.note];
  if (note.follow_up_date) {
    lines.push("", `Follow-up: ${formatDate(note.follow_up_date)}`);
  }
  if (due > 0) {
    lines.push("", `Pending: ${money(due)}`);
  }
  lines.push("", `- ${customerName}`);
  return lines.join("\n");
}

function NoteDetailSheet({
  note,
  onClose,
  customer,
  due,
}: {
  note: CustomerNote | null;
  onClose: () => void;
  customer: Customer;
  due: number;
}) {
  const { t, settings } = useApp();
  const { push } = useToast();

  const message = useMemo(
    () => (note ? noteMessage(note, settings.shop_name, due, customer.name) : ""),
    [note, settings.shop_name, due, customer.name],
  );

  return (
    <Sheet open={note != null} onClose={onClose} title={t("followUpNotes")}>
      {note && (
        <div>
          <div className="rounded-2xl border border-hair bg-surface px-3.5 py-3">
            <p className="text-[13px] leading-relaxed text-ink">{note.note}</p>
            <div className="mt-2 flex items-center gap-2.5 text-[10.5px] text-muted">
              <span>{formatDate(note.created_at)}</span>
              {note.follow_up_date && (
                <span className="flex items-center gap-1 text-amber">
                  <CalendarClock className="h-3 w-3" /> {formatDate(note.follow_up_date)}
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            <Button
              full
              onClick={() => {
                if (!customer.phone) {
                  push(t("customerPhone"), "error");
                  return;
                }
                const url = whatsappUrl(customer.phone, message);
                if (!url) {
                  push(t("addCustomerPhone"), "error");
                  return;
                }
                window.open(url, "_blank");
              }}
            >
              <MessageCircle className="h-4 w-4" /> {t("shareWhatsApp")}
            </Button>
            <Button variant="outline" full onClick={onClose}>
              {t("close")}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

export function AddCustomerSheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");

  async function submit() {
    if (!name.trim()) {
      push(t("required"), "error");
      return;
    }
    const c = await saveCustomer({ name: name.trim(), phone: phone.trim(), notes: notes.trim() });
    push(t("customerSaved"));
    setName("");
    setPhone("");
    setNotes("");
    onCreated?.(c.id);
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("addCustomer")}
      footer={
        <Button full onClick={submit}>
          {t("save")}
        </Button>
      }
    >
      <div className="space-y-3">
        <Field label={t("customerName")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ramesh Patil" />
        </Field>
        <Field label={t("customerPhone")}>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            placeholder="98220 11223"
          />
        </Field>
        <Field label={`${t("notes")} (${t("optional")})`}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
