import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  UserRound,
  ChevronRight,
  CheckCircle2,
  Percent,
  MessageCircle,
  QrCode,
  IndianRupee,
  AlertTriangle,
  ScanBarcode,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { useCustomers, useProducts, type ProductWithVariants } from "../lib/hooks";
import type { CartLine, Customer, PaymentMode, PaymentStatus, ProductVariant } from "../lib/types";
import { cn, money, round2 } from "../lib/utils";
import { Badge, Button, Divider, EmptyState, Input, Sheet, useToast } from "../components/ui";
import { UpiQrModal } from "../components/UpiQrModal";
import { recordPayment, saveBill, saveCustomer } from "../lib/actions";
import { useFrequentItems } from "../lib/frequent";
import { buildWhatsAppReceipt, hasUpiId, whatsappUrl } from "../lib/receipt";
import { db } from "../lib/db";

export default function BillScreen() {
  const { t, settings } = useApp();
  const { push } = useToast();
  const products = useProducts();
  const customers = useCustomers();
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState("");
  const [status, setStatus] = useState<PaymentStatus>("paid");
  const [mode, setMode] = useState<PaymentMode>("cash");

  const [customerSheet, setCustomerSheet] = useState(false);
  const [savedBillId, setSavedBillId] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrAmount, setQrAmount] = useState(0);
  const [qrItems, setQrItems] = useState<Array<{ name: string; label?: string; qty: number }>>([]);
  const [qrPhone, setQrPhone] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const selectedCustomer = useMemo(
    () => customers?.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  );

  const subtotal = round2(lines.reduce((s, l) => s + l.variant.price * l.qty, 0));
  const discountNum = Math.min(Math.max(0, Number(discount) || 0), subtotal);
  const total = round2(subtotal - discountNum);
  const enteredPaid = Math.min(Math.max(0, Number(paid) || 0), total);
  const effectivePaid =
    status === "paid" ? total : status === "unpaid" ? 0 : enteredPaid;
  const due = round2(total - effectivePaid);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products ?? [];
    if (!q) return list.slice(0, 40);
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q) ||
        p.variants.some(
          (v) =>
            v.label.toLowerCase().includes(q) ||
            (v.barcode ?? "").toLowerCase().includes(q),
        ),
    );
  }, [products, query]);

  function addByBarcode(code: string) {
    const trimmed = code.trim();
    if (!trimmed) return;
    for (const p of products ?? []) {
      const v = p.variants.find((x) => (x.barcode ?? "") === trimmed);
      if (v) {
        addLine(p, v);
        setScanOpen(false);
        return;
      }
    }
    push(t("barcodeNotFound"), "error");
  }

  function addLine(product: ProductWithVariants, variant: ProductVariant) {
    setLines((prev) => {
      const existing = prev.find((l) => l.variant.id === variant.id);
      if (existing) {
        return prev.map((l) =>
          l.variant.id === variant.id ? { ...l, qty: l.qty + 1 } : l,
        );
      }
      return [
        ...prev,
        {
          key: variant.id,
          product,
          variant,
          qty: 1,
        },
      ];
    });
  }

  function changeQty(key: string, delta: number) {
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, qty: Math.max(0, l.qty + delta) } : l))
        .filter((l) => l.qty > 0),
    );
  }

  function clearBill() {
    setLines([]);
    setDiscount("");
    setPaid("");
    setCustomerId(null);
    setStatus("paid");
    setMode("cash");
    setQuery("");
  }

  async function handleSave() {
    if (!lines.length) {
      push(t("cartEmptyShort"), "error");
      return;
    }
    const payAmount = effectivePaid;
    const bill = await saveBill({
      settings,
      customerId,
      lines,
      discount: discountNum,
      paidAmount: payAmount,
      paymentMode: mode,
    });
    setSavedBillId(bill.id);
    clearBill();
  }

  const showReceipt = savedBillId != null;

  return (
    <div className="flex flex-col pb-4">
      <SummaryStrip
        onAddFrequent={(productId, variantId) => {
          const prod = products?.find((p) => p.id === productId);
          const v = prod?.variants.find((x) => x.id === variantId);
          if (prod && v) addLine(prod, v);
        }}
      />

      <div className="px-5 pt-4">
        <SearchBar query={query} setQuery={setQuery} onScan={() => setScanOpen(true)} />
      </div>

      {query.trim() !== "" && (
        <div className="mt-2 px-5">
          <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
            {results.length === 0 ? (
              <p className="px-5 py-6 text-center text-[13px] text-muted">{t("noProducts")}</p>
            ) : (
              results.slice(0, 12).map((p, i) => (
                <div key={p.id} className={cn(i > 0 && "border-t border-hair")}>
                  <div className="flex items-center gap-3 px-4 py-3">
                    <Thumb src={p.image_url} name={p.name} />
                    <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">
                      {p.name}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-3 pb-2.5">
                    {p.variants.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          addLine(p, v);
                          setQuery("");
                        }}
                        className={cn(
                          "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold",
                          v.stock_qty <= 0
                            ? "border-warn-line bg-amber-soft text-amber"
                            : "border-hair bg-band text-ink",
                        )}
                      >
                        {v.label}
                        <span className="text-muted tnum">{money(v.price)}</span>
                        {v.stock_qty <= 0 && <AlertTriangle className="h-3 w-3" />}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <div className="mt-3 px-5">
        <button
          onClick={() => setCustomerSheet(true)}
          className="flex w-full items-center gap-3 rounded-2xl border border-hair bg-surface px-4 py-3 active:bg-band"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-brand-dark">
            <UserRound className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block text-[13.5px] font-semibold text-ink">
              {selectedCustomer ? selectedCustomer.name : t("walkIn")}
            </span>
            <span className="block truncate text-[11.5px] text-muted">
              {selectedCustomer?.phone || t("addCustomerFirst")}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted" />
        </button>
      </div>

      <div className="mt-3 px-5">
        <div className="flex items-center justify-between px-1 pb-1.5">
          <p className="text-[12px] font-bold uppercase tracking-wide text-muted">
            {t("cart")} · {lines.reduce((s, l) => s + l.qty, 0)} {t("items")}
          </p>
          {lines.length > 0 && (
            <button onClick={clearBill} className="text-[11.5px] font-semibold text-danger">
              {t("clearCart")}
            </button>
          )}
        </div>

        {lines.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-hair bg-surface">
            <EmptyState
              icon={<Search className="h-7 w-7" />}
              title={t("emptyCart")}
              desc={t("emptyCartDesc")}
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
            {lines.map((l, i) => (
              <div key={l.key}>
                {i > 0 && <Divider />}
                <div className="flex items-center gap-3 px-4 py-3">
                  <Thumb src={l.product.image_url} name={l.product.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-ink">
                      {l.product.name}
                    </p>
                    <p className="text-[11.5px] text-muted">
                      {l.variant.label} · {money(l.variant.price)}
                    </p>
                    {l.variant.stock_qty - l.qty <= 0 && (
                      <Badge tone="amber" className="mt-1">
                        <AlertTriangle className="h-3 w-3" /> {t("zeroStock")}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <QtyBtn onClick={() => changeQty(l.key, -1)}>
                      <Minus className="h-3.5 w-3.5" />
                    </QtyBtn>
                    <span className="w-6 text-center text-[13.5px] font-bold text-ink tnum">
                      {l.qty}
                    </span>
                    <QtyBtn onClick={() => changeQty(l.key, 1)}>
                      <Plus className="h-3.5 w-3.5" />
                    </QtyBtn>
                  </div>
                  <p className="w-[66px] text-right text-[13.5px] font-bold text-ink tnum">
                    {money(l.variant.price * l.qty)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {lines.length > 0 && (
        <div className="mt-3 space-y-3 px-5">
          <div className="rounded-2xl border border-hair bg-surface px-3 py-1">
            <div className="flex items-center justify-between py-3">
              <span className="text-[12.5px] text-muted">{t("subtotal")}</span>
              <span className="text-[13.5px] font-semibold text-ink tnum">{money(subtotal)}</span>
            </div>
            <Divider />
            <div className="flex items-center justify-between py-3">
              <span className="flex items-center gap-1.5 text-[12.5px] text-muted">
                <Percent className="h-3.5 w-3.5" /> {t("discount")} (₹)
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-band px-2 py-1">
                <IndianRupee className="h-3 w-3 text-muted" />
                <input
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ""))}
                  inputMode="decimal"
                  placeholder="0"
                  className="w-16 bg-transparent text-right text-[13px] font-semibold text-ink tnum outline-none"
                />
              </div>
            </div>
            <Divider />
            <div className="flex items-center justify-between py-3">
              <span className="text-[13px] font-bold text-ink">{t("totalPayable")}</span>
              <span className="text-[16px] font-extrabold text-brand-dark tnum">
                {money(total)}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-hair bg-surface px-4 py-3">
            <div className="flex gap-1.5">
              {(["paid", "partial", "unpaid"] as PaymentStatus[]).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setStatus(s);
                    if (s === "paid") setPaid(String(total));
                    if (s === "unpaid") {
                      setPaid("");
                      setMode("cash");
                    }
                  }}
                  className={cn(
                    "flex-1 rounded-full py-2 text-[12px] font-semibold transition",
                    status === s
                      ? s === "paid"
                        ? "bg-brand text-white"
                        : s === "partial"
                          ? "bg-amber-soft text-amber"
                          : "bg-danger-soft text-danger"
                      : "bg-band text-muted",
                  )}
                >
                  {s === "paid" ? t("statusPaid") : s === "partial" ? t("statusPartial") : t("statusUnpaid")}
                </button>
              ))}
            </div>

            {status !== "unpaid" && (
              <div className="mt-2.5 flex items-center gap-2.5">
                <div className="flex flex-1 items-center gap-1 rounded-xl border border-hair px-2.5 py-2">
                  <IndianRupee className="h-3.5 w-3.5 text-muted" />
                  <input
                    value={status === "paid" ? total : paid}
                    disabled={status === "paid"}
                    onChange={(e) => setPaid(e.target.value.replace(/[^\d.]/g, ""))}
                    inputMode="decimal"
                    placeholder="0"
                    className="w-full bg-transparent text-[14px] font-semibold text-ink tnum outline-none disabled:text-muted"
                  />
                </div>
                <div className="flex items-center gap-1 rounded-xl bg-band p-1">
                  {(["cash", "upi"] as PaymentMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        setMode(m);
                        if (m === "upi" && lines.length > 0) {
                          if (!hasUpiId(settings)) {
                            push(t("upiNotSet"), "info");
                            return;
                          }
                          setQrAmount(due > 0 ? due : total);
                          setQrItems(
                            lines.map((l) => ({
                              name: l.product.name,
                              label: l.variant.label,
                              qty: l.qty,
                            })),
                          );
                          setQrPhone(selectedCustomer?.phone ?? null);
                          setQrOpen(true);
                        }
                      }}
                      className={cn(
                        "rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize",
                        mode === m ? "bg-surface text-ink shadow-sm" : "text-muted",
                      )}
                    >
                      {t(m)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {due > 0 && status !== "unpaid" && (
              <div className="mt-2 flex items-center justify-between rounded-xl bg-danger-soft px-3 py-2">
                <span className="text-[11.5px] font-medium text-danger">{t("due")}</span>
                <span className="text-[13px] font-bold text-danger tnum">{money(due)}</span>
              </div>
            )}

            {due > 0 && (
              <div className="mt-2 flex items-center justify-between rounded-xl bg-band px-3 py-2">
                <span className="text-[11.5px] font-medium text-muted">{t("amountDue")}</span>
                <button
                  onClick={() => {
                    if (!hasUpiId(settings)) {
                      push(t("upiNotSet"), "info");
                      return;
                    }
                    setQrAmount(due);
                    setQrItems(
                      lines.map((l) => ({
                        name: l.product.name,
                        label: l.variant.label,
                        qty: l.qty,
                      })),
                    );
                    setQrPhone(selectedCustomer?.phone ?? null);
                    setQrOpen(true);
                  }}
                  className="flex items-center gap-1 text-[12px] font-semibold text-brand-dark"
                >
                  <QrCode className="h-3.5 w-3.5" /> {t("upiQr")}
                </button>
              </div>
            )}
          </div>

          <Button size="lg" full onClick={handleSave} className="mb-1">
            <CheckCircle2 className="h-4 w-4" /> {t("saveBill")} · {money(total)}
          </Button>
        </div>
      )}

      {lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(74px+env(safe-area-inset-bottom))] z-20 mx-auto w-full max-w-[430px] px-4">
          <div className="flex items-center gap-3 rounded-2xl border border-hair bg-surface/95 px-3.5 py-2.5 shadow-lg backdrop-blur">
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-medium text-muted">
                {lines.reduce((s, l) => s + l.qty, 0)} {t("items")}
              </p>
              <p className="text-[16px] font-extrabold leading-tight text-ink tnum">{money(total)}</p>
            </div>
            <Button size="sm" onClick={handleSave}>
              <CheckCircle2 className="h-4 w-4" /> {t("saveBill")}
            </Button>
          </div>
        </div>
      )}

      <CustomerSheet
        open={customerSheet}
        onClose={() => setCustomerSheet(false)}
        customers={customers ?? []}
        selectedId={customerId}
        onSelect={(id) => {
          setCustomerId(id);
          setCustomerSheet(false);
        }}
      />

      <ReceiptSheet
        open={showReceipt}
        onClose={() => setSavedBillId(null)}
        billId={savedBillId}
        onQr={(amount, items, phone) => {
          setQrAmount(amount);
          setQrItems(items);
          setQrPhone(phone);
          setQrOpen(true);
        }}
        onDone={() => setSavedBillId(null)}
      />

      <BarcodeScanner
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onDetected={addByBarcode}
      />

      <UpiQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        amount={qrAmount}
        items={qrItems}
        phone={qrPhone}
      />

      <div className="h-2" />
      {lines.length > 0 && <div className="h-16" />}
    </div>
  );
}

function SummaryStrip({
  onAddFrequent,
}: {
  onAddFrequent: (productId: string, variantId: string) => void;
}) {
  const { t } = useApp();
  const frequentList = useFrequentItems();
  if (!frequentList || frequentList.length === 0) return null;

  return (
    <div className="px-5 pt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
        {t("frequentItems")}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {frequentList.map((item) => {
          const src = item.product?.image_url ?? null;
          const stock = item.variant.stock_qty;
          const stockTone =
            stock <= 0
              ? "text-danger"
              : stock < 10
                ? "text-amber"
                : "text-muted";
          return (
            <button
              key={item.variant.id}
              onClick={() => onAddFrequent(item.productId, item.variant.id)}
              className="flex flex-col overflow-hidden rounded-xl border border-hair bg-surface text-left active:bg-band"
            >
              <div className="relative h-[72px] w-full bg-swatch">
                {src ? (
                  <img
                    src={src}
                    alt={item.productName}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center bg-mint text-[15px] font-bold text-brand-dark">
                    {item.productName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                {stock <= 0 ? (
                  <span className="absolute left-1 top-1 rounded-full bg-danger-soft px-1.5 py-0.5 text-[8.5px] font-bold text-danger">
                    {t("outOfStock")}
                  </span>
                ) : stock < 10 ? (
                  <span className="absolute left-1 top-1 rounded-full bg-amber-soft px-1.5 py-0.5 text-[8.5px] font-bold text-amber">
                    {t("lowStock")}
                  </span>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col px-2 py-1.5">
                <p className="truncate text-[11.5px] font-semibold leading-tight text-ink">
                  {item.productName}
                </p>
                <div className="mt-0.5 flex items-baseline justify-between gap-1">
                  <span className="text-[12.5px] font-extrabold tracking-tight text-ink tnum">
                    {money(item.variant.price)}
                  </span>
                  <span className="truncate text-[9.5px] font-medium text-muted">
                    {item.variant.label}
                  </span>
                </div>
                <p className={cn("text-[9.5px] font-semibold tnum", stockTone)}>
                  {stock} {t("stockLeft")}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SearchBar({
  query,
  setQuery,
  onScan,
}: {
  query: string;
  setQuery: (v: string) => void;
  onScan: () => void;
}) {
  const { t } = useApp();
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("searchProducts")}
        className="h-11 w-full rounded-full border border-hair bg-surface pl-10 pr-12 text-[14px] text-ink placeholder:text-muted/70 focus:border-brand/40"
      />
      <button
        type="button"
        onClick={onScan}
        aria-label={t("scanBarcode")}
        className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-mint text-brand-dark active:bg-mint-active"
      >
        <ScanBarcode className="h-4 w-4" />
      </button>
    </div>
  );
}

function BarcodeScanner({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const { t } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const detectedRef = useRef(onDetected);
  detectedRef.current = onDetected;
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    let cancelled = false;
    let stream: MediaStream | null = null;
    let raf = 0;
    type DetectorCtor = new (opts?: unknown) => {
      detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
    };
    const Detector = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

    async function start() {
      if (!Detector || !navigator.mediaDevices?.getUserMedia) {
        setError(t("scannerUnsupported"));
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (cancelled) return;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const detector = new Detector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"],
        });
        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length) {
              detectedRef.current(codes[0].rawValue);
              stream?.getTracks().forEach((tr) => tr.stop());
              return;
            }
          } catch {
            /* ignore a bad frame and keep scanning */
          }
          raf = requestAnimationFrame(() => void tick());
        };
        raf = requestAnimationFrame(() => void tick());
      } catch {
        setError(t("scannerUnsupported"));
      }
    }
    void start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [open, t]);

  return (
    <Sheet open={open} onClose={onClose} title={t("scanBarcode")}>
      <div className="space-y-3">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-scrim">
          <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-8 rounded-xl border-2 border-white/70" />
        </div>
        {error && <p className="text-center text-[12px] text-muted">{error}</p>}
        <p className="text-center text-[11.5px] text-muted">{t("barcodePlaceholder")}</p>
        <div className="flex gap-2">
          <Input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            inputMode="numeric"
            placeholder={t("barcodePlaceholder")}
          />
          <Button
            onClick={() => {
              onDetected(manual);
              setManual("");
            }}
          >
            <Plus className="h-4 w-4" /> {t("add")}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function Thumb({ src, name }: { src: string | null; name: string }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className="h-10 w-10 shrink-0 rounded-xl object-cover bg-band"
        loading="lazy"
      />
    );
  }
  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint text-[12px] font-bold text-brand-dark">
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

function QtyBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="grid h-7 w-7 place-items-center rounded-full border border-hair bg-surface text-ink active:bg-band"
    >
      {children}
    </button>
  );
}

function CustomerSheet({
  open,
  onClose,
  customers,
  selectedId,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  customers: Customer[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [query, setQuery] = useState("");
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      (c.phone ?? "").includes(query),
  );

  async function create() {
    if (!name.trim()) return;
    const c = await saveCustomer({ name: name.trim(), phone: phone.trim(), notes: "" });
    push(t("customerSaved"));
    setName("");
    setPhone("");
    setCreating(false);
    onSelect(c.id);
  }

  async function selectWalkInWithDetails() {
    if (!walkInName.trim()) {
      onSelect(null);
      onClose();
      return;
    }
    const c = await saveCustomer({
      name: walkInName.trim(),
      phone: walkInPhone.trim(),
      notes: "Walk-in",
    });
    push(t("customerSaved"));
    setWalkInName("");
    setWalkInPhone("");
    onSelect(c.id);
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("selectCustomer")}>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          className="h-10 w-full rounded-full border border-hair bg-surface pl-10 pr-4 text-[13.5px] outline-none"
        />
      </div>

      <div className="mb-3 rounded-2xl border border-hair bg-band p-3 space-y-2.5">
        <p className="text-[12px] font-bold text-ink">{t("walkIn")}</p>
        <Input
          value={walkInName}
          onChange={(e) => setWalkInName(e.target.value)}
          placeholder={t("customerName") + " (Optional)"}
        />
        <Input
          value={walkInPhone}
          onChange={(e) => setWalkInPhone(e.target.value)}
          placeholder={t("customerPhone") + " (Optional)"}
          inputMode="tel"
        />
        <Button size="sm" full onClick={selectWalkInWithDetails}>
          {t("save")} / {t("walkIn")}
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-hair bg-surface">
        {filtered.length === 0 ? (
          <p className="px-3 py-5 text-center text-[12.5px] text-muted">{t("noCustomersTitle")}</p>
        ) : (
          filtered.map((c, i) => (
            <button
              key={c.id}
              onClick={() => {
                onSelect(c.id);
                onClose();
              }}
              className={cn(
                "flex w-full items-center gap-3 px-4 py-3 active:bg-band",
                i > 0 && "border-t border-hair",
              )}
            >
              <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-[12px] font-bold text-brand-dark">
                {c.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[13.5px] font-semibold text-ink">
                  {c.name}
                </span>
                <span className="block text-[11.5px] text-muted tnum">{c.phone}</span>
              </span>
              {selectedId === c.id && <CheckCircle2 className="h-4 w-4 text-brand" />}
            </button>
          ))
        )}
      </div>

      {creating ? (
        <div className="mt-3 space-y-2 rounded-xl border border-hair bg-band p-3">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("customerName")}
            autoFocus
          />
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t("customerPhone")}
            inputMode="tel"
          />
          <div className="flex gap-2.5">
            <Button variant="outline" full onClick={() => setCreating(false)}>
              {t("cancel")}
            </Button>
            <Button full onClick={create}>
              {t("save")}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="soft"
          full
          className="mt-3"
          onClick={() => setCreating(true)}
        >
          <Plus className="h-4 w-4" /> {t("quickCreate")}
        </Button>
      )}
    </Sheet>
  );
}

function ReceiptSheet({
  open,
  onClose,
  billId,
  onQr,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  billId: string | null;
  onQr: (amount: number, items: Array<{ name: string; label?: string; qty: number }>, phone: string | null) => void;
  onDone: () => void;
}) {
  const { t, settings } = useApp();
  const { push } = useToast();
  const [bill, setBill] = useState<{
    number: string;
    createdAt: string;
    total: number;
    paid: number;
    due: number;
    items: Array<{ name: string; label: string | null; qty: number; price: number; line: number }>;
    customerId: string | null;
    customerPhone: string | null;
  } | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !billId || loaded === billId) return;
    setLoaded(billId);
    void (async () => {
      const b = await db.bills.get(billId);
      if (!b) return;
      const items = await db.bill_items.where("bill_id").equals(billId).toArray();
      let customerPhone: string | null = null;
      if (b.customer_id) {
        const cust = await db.customers.get(b.customer_id);
        customerPhone = cust?.phone ?? null;
      }
      setBill({
        number: b.bill_number,
        createdAt: b.created_at,
        total: b.total_amount,
        paid: b.paid_amount,
        due: round2(Math.max(0, b.total_amount - b.paid_amount)),
        items: items.map((it) => ({
          name: it.product_name,
          label: it.variant_label,
          qty: it.qty,
          price: it.unit_price,
          line: it.line_total,
        })),
        customerId: b.customer_id,
        customerPhone,
      });
    })();
  }, [open, billId, loaded]);

  async function share() {
    if (!bill) return;
    const text = buildWhatsAppReceipt({
      settings,
      bill: {
        bill_number: bill.number,
        created_at: bill.createdAt,
        total_amount: bill.total,
        paid_amount: bill.paid,
      },
      items: bill.items.map((i) => ({
        product_name: i.name,
        variant_label: i.label,
        qty: i.qty,
        unit_price: i.price,
        line_total: i.line,
      })),
      due: bill.due,
    });
    const url = whatsappUrl(bill.customerPhone ?? "", text);
    if (!url) {
      push(t("addCustomerPhone"), "info");
      return;
    }
    window.open(url, "_blank");
  }

  async function collect() {
    if (!bill || bill.due <= 0) return;
    await recordPayment({
      billId: billId,
      customerId: bill.customerId,
      amount: bill.due,
      mode: "upi",
      note: "Settled after bill",
    });
    push(t("paymentCollected"));
    onDone();
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("billSaved")}>
      {bill && (
        <div>
          <div className="mb-4 flex flex-col items-center rounded-2xl bg-mint-soft py-5">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-brand text-white">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <p className="mt-2 text-[12px] text-muted">{bill.number}</p>
            <p className="text-[28px] font-extrabold text-ink tnum">{money(bill.total)}</p>
          </div>

          <div className="overflow-hidden rounded-xl border border-hair">
            {bill.items.map((it, i) => (
              <div
                key={i}
                className={cn("flex items-start justify-between gap-2.5 px-4 py-3", i > 0 && "border-t border-hair")}
              >
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold text-ink">{it.name}</p>
                  <p className="text-[11px] text-muted tnum">
                    {it.label} · {it.qty} × {money(it.price)}
                  </p>
                </div>
                <p className="text-[12.5px] font-semibold text-ink tnum">{money(it.line)}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl bg-band px-3 py-2 text-[12px]">
            <span className="text-muted">
              {t("paid")} {money(bill.paid)}
            </span>
            <span className={cn("font-semibold", bill.due > 0 ? "text-danger" : "text-brand-dark")}>
              {bill.due > 0 ? `${t("due")} ${money(bill.due)}` : t("statusPaid")}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            <Button full disabled={!bill.customerPhone} onClick={share}>
              <MessageCircle className="h-4 w-4" /> {t("shareWhatsApp")}
            </Button>
            {!bill.customerPhone && (
              <p className="text-center text-[11.5px] text-muted">{t("addCustomerPhone")}</p>
            )}
            {bill.due > 0 && hasUpiId(settings) && (
              <Button
                variant="soft"
                full
                onClick={() =>
                  onQr(
                    bill.due,
                    bill.items.map((i) => ({ name: i.name, label: i.label ?? undefined, qty: i.qty })),
                    bill.customerPhone,
                  )
                }
              >
                <QrCode className="h-4 w-4" /> {t("upiQr")} · {money(bill.due)}
              </Button>
            )}
            {bill.due > 0 && !hasUpiId(settings) && (
              <p className="text-center text-[11.5px] text-muted">{t("upiNotSet")}</p>
            )}
            {bill.due > 0 && (
              <Button variant="outline" full onClick={collect}>
                {t("collectPayment")}
              </Button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
