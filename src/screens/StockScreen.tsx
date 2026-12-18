import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Search,
  Camera,
  ImagePlus,
  Trash2,
  Pencil,
  Package,
  History,
  X,
  AlertTriangle,
  Minus,
  PackagePlus,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { useProducts, usePurchases, type ProductWithVariants } from "../lib/hooks";
import type { ProductVariant } from "../lib/types";
import { cn, formatDate, money } from "../lib/utils";
import {
  Button,
  ConfirmDialog,
  Divider,
  EmptyState,
  Field,
  Input,
  Sheet,
  Textarea,
  useToast,
} from "../components/ui";
import { addPurchase, deleteProduct, saveProduct, setVariantStock } from "../lib/actions";
import { compressImage } from "../lib/image";

interface VariantDraft {
  id?: string;
  label: string;
  price: string;
  stock: string;
}

export default function StockScreen() {
  const { t } = useApp();
  const { push } = useToast();
  const products = useProducts();
  const purchases = usePurchases();

  const [tab, setTab] = useState<"stock" | "history">("stock");
  const [query, setQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<ProductWithVariants | null>(null);
  const [purchaseProduct, setPurchaseProduct] = useState<ProductWithVariants | null>(null);
  const [stockEdit, setStockEdit] = useState<ProductWithVariants | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductWithVariants | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products ?? [];
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.variants.some((v) => v.label.toLowerCase().includes(q)),
    );
  }, [products, query]);

  const stockValue = useMemo(
    () =>
      (products ?? []).reduce(
        (sum, p) => sum + p.variants.reduce((s, v) => s + v.stock_qty * v.price, 0),
        0,
      ),
    [products],
  );

  return (
    <div className="pb-4">
      <div className="px-4 pt-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[12px] font-medium text-muted">{t("totalStockValue")}</p>
            <p className="text-[24px] font-extrabold tracking-tight text-ink tnum">
              {money(stockValue)}
            </p>
          </div>
          <Button size="sm" onClick={() => {
            console.log("Add product clicked");
            setEditProduct(null);
            setSheetOpen(true);
          }}>
            <Plus className="h-4 w-4" /> {t("addProduct")}
          </Button>
        </div>
      </div>

      <div className="mx-4 mt-3 flex rounded-full bg-band p-0.5">
        <button
          onClick={() => setTab("stock")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-semibold",
            tab === "stock" ? "bg-white text-ink shadow-sm" : "text-muted",
          )}
        >
          <Package className="h-3.5 w-3.5" /> {t("navStock")}
        </button>
        <button
          onClick={() => setTab("history")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-semibold",
            tab === "history" ? "bg-white text-ink shadow-sm" : "text-muted",
          )}
        >
          <History className="h-3.5 w-3.5" /> {t("purchaseHistory")}
        </button>
      </div>

      {tab === "stock" ? (
        <>
          <div className="px-4 pt-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchStock")}
                className="h-10 w-full rounded-full border border-hair bg-white pl-10 pr-4 text-[13.5px] outline-none"
              />
            </div>
          </div>

          <div className="mt-3 px-4">
            {products === undefined ? (
              <SkeletonList />
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-hair bg-white">
                <EmptyState
                  icon={<Package className="h-7 w-7" />}
                  title={t("noProductsTitle")}
                  desc={t("noProductsDesc")}
                  action={
                    <Button onClick={() => { setEditProduct(null); setSheetOpen(true); }}>
                      <Plus className="h-4 w-4" /> {t("addProduct")}
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-hair bg-white">
                {filtered.map((p, i) => (
                  <div key={p.id} className={cn(i > 0 && "border-t border-hair")}>
                    <div className="flex items-start gap-3 px-3 py-3">
                      <Thumb src={p.image_url} name={p.name} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold text-ink">{p.name}</p>
                            <p className="text-[11px] text-muted">
                              {p.variants.length} {t("variants")} · {p.totalStock} {t("stockLeft")}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <button
                              onClick={() => setStockEdit(p)}
                              className="grid h-7 w-7 place-items-center rounded-full bg-band text-muted active:bg-hair"
                              aria-label={t("restock")}
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setEditProduct(p);
                                setSheetOpen(true);
                              }}
                              className="grid h-7 w-7 place-items-center rounded-full bg-band text-muted active:bg-hair"
                              aria-label={t("edit")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {p.variants.map((v) => (
                            <span
                              key={v.id}
                              className={cn(
                                "flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                                v.stock_qty <= 0
                                  ? "border-[#fde68a] bg-[#fffbeb] text-amber"
                                  : v.stock_qty <= 3
                                    ? "border-[#fde68a] bg-[#fffbeb] text-amber"
                                    : "border-hair bg-band text-ink",
                              )}
                            >
                              {v.stock_qty <= 3 && <AlertTriangle className="h-2.5 w-2.5" />}
                              {v.label}
                              <span className="text-muted tnum">{money(v.price)}</span>
                              <span className="font-bold tnum">×{v.stock_qty}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="mt-3 px-4">
          {purchases === undefined ? (
            <SkeletonList />
          ) : purchases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-hair bg-white">
              <EmptyState
                icon={<History className="h-7 w-7" />}
                title={t("noPurchases")}
                desc={t("purchaseHistory")}
              />
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-hair bg-white">
              {purchases.map((p, i) => (
                <div
                  key={p.id}
                  className={cn("flex items-center gap-3 px-3 py-2.5", i > 0 && "border-t border-hair")}
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-mint-soft text-brand">
                    <PackagePlus className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">
                      {p.productName}
                      {p.variantLabel ? ` · ${p.variantLabel}` : ""}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {formatDate(p.purchased_at)} · {money(p.unit_cost)} × {p.qty_added}
                    </p>
                  </div>
                  <p className="text-[12.5px] font-bold text-brand-dark tnum">
                    +{p.qty_added}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ProductSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        product={editProduct}
        onDelete={(p) => {
          setSheetOpen(false);
          setDeleteTarget(p);
        }}
      />

      <StockEditSheet
        product={stockEdit}
        onClose={() => setStockEdit(null)}
        onPurchase={(p) => {
          setStockEdit(null);
          setPurchaseProduct(p);
        }}
      />

      <PurchaseSheet
        product={purchaseProduct}
        onClose={() => setPurchaseProduct(null)}
      />

      <ConfirmDialog
        open={deleteTarget != null}
        title={t("deleteProduct")}
        desc={t("confirmDelete")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteProduct(deleteTarget.id);
            push(t("deleted"));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

function Thumb({ src, name }: { src: string | null; name: string }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className="h-11 w-11 shrink-0 rounded-xl object-cover bg-band"
        loading="lazy"
      />
    );
  }
  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-mint text-[12px] font-bold text-brand-dark">
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="overflow-hidden rounded-2xl border border-hair bg-white">
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn("flex gap-3 p-3", i > 0 && "border-t border-hair")}>
          <div className="h-11 w-11 animate-pulse rounded-xl bg-band" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-3 w-2/3 animate-pulse rounded bg-band" />
            <div className="h-2.5 w-1/3 animate-pulse rounded bg-band" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ProductSheet({
  open,
  onClose,
  product,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  product: ProductWithVariants | null;
  onDelete: (p: ProductWithVariants) => void;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [usage, setUsage] = useState("");
  const [active, setActive] = useState(true);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);

  const key = open ? (product?.id ?? "new") : null;
  useEffect(() => {
    if (!key || key === hydratedFor) return;
    setHydratedFor(key);
    setName(product?.name ?? "");
    setImage(product?.image_url ?? null);
    setUsage(product?.usage_instructions ?? "");
    setActive(product?.is_active ?? true);
    setVariants(
      product
        ? product.variants.map((v) => ({
            id: v.id,
            label: v.label,
            price: String(v.price),
            stock: String(v.stock_qty),
          }))
        : [{ label: "", price: "", stock: "" }],
    );
  }, [key, hydratedFor, product]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImage(file, { maxWidth: 600, quality: 0.7 });
      setImage(compressed);
      push(t("imageOffline"), "info");
    } catch {
      push("Image error", "error");
    } finally {
      setBusy(false);
    }
  }

  function addVariantRow() {
    setVariants((prev) => [...prev, { label: "", price: "", stock: "" }]);
  }

  function updateVariant(idx: number, patch: Partial<VariantDraft>) {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  }

  async function submit() {
    if (!name.trim()) {
      push(t("required"), "error");
      return;
    }
    const cleanVariants = variants.filter((v) => v.label.trim() && v.price !== "");
    if (!cleanVariants.length) {
      push(t("variantRequired"), "error");
      return;
    }
    setBusy(true);
    await saveProduct(
      {
        name: name.trim(),
        image_url: image,
        usage_instructions: usage.trim(),
        is_active: active,
        variants: cleanVariants.map((v) => ({
          id: v.id,
          label: v.label.trim(),
          price: Number(v.price) || 0,
          stock_qty: Number(v.stock) || 0,
        })),
      },
      product?.id,
    );
    setBusy(false);
    push(t("productSaved"));
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={product ? t("editProduct") : t("addProduct")}
      footer={
        <div className="flex gap-2">
          {product && (
            <Button variant="danger" onClick={() => onDelete(product)} className="px-4">
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          <Button full onClick={submit} loading={busy}>
            {t("saveProduct")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            {image ? (
              <img
                src={image}
                alt="Product"
                className="h-20 w-20 rounded-2xl object-cover bg-band"
              />
            ) : (
              <div className="grid h-20 w-20 place-items-center rounded-2xl bg-mint-soft text-brand">
                <Camera className="h-7 w-7" />
              </div>
            )}
            {image && (
              <button
                onClick={() => setImage(null)}
                className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-white text-danger shadow"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <button
              onClick={() => cameraRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-full bg-mint px-3 py-2 text-[12px] font-semibold text-brand-dark active:bg-[#c9f5d8]"
            >
              <Camera className="h-3.5 w-3.5" /> {t("capturePhoto")}
            </button>
            <button
              onClick={() => galleryRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-full bg-band px-3 py-2 text-[12px] font-semibold text-muted active:bg-hair"
            >
              <ImagePlus className="h-3.5 w-3.5" /> {t("chooseGallery")}
            </button>
          </div>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />

        <Field label={t("productName")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sunflower Oil" />
        </Field>

        <Field label={`${t("usageInstructions")} (${t("optional")})`}>
          <Textarea
            value={usage}
            onChange={(e) => setUsage(e.target.value)}
            placeholder="Store in a cool, dry place."
          />
        </Field>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-muted">{t("variants")}</span>
            <button onClick={addVariantRow} className="text-[12px] font-semibold text-brand">
              + {t("addVariant")}
            </button>
          </div>
          <div className="space-y-2">
            {variants.map((v, idx) => (
              <div key={idx} className="rounded-xl border border-hair p-2.5">
                <div className="flex items-center gap-2">
                  <Input
                    value={v.label}
                    onChange={(e) => updateVariant(idx, { label: e.target.value })}
                    placeholder={t("variantLabel")}
                    className="h-9 text-[13px]"
                  />
                  {variants.length > 1 && (
                    <button
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fef2f2] text-danger"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-muted">
                      ₹
                    </span>
                    <Input
                      value={v.price}
                      onChange={(e) => updateVariant(idx, { price: e.target.value.replace(/[^\d.]/g, "") })}
                      inputMode="decimal"
                      placeholder={t("variantPrice")}
                      className="h-9 pl-7 text-[13px]"
                    />
                  </div>
                  <Input
                    value={v.stock}
                    onChange={(e) => updateVariant(idx, { stock: e.target.value.replace(/[^\d]/g, "") })}
                    inputMode="numeric"
                    placeholder={t("stockQty")}
                    className="h-9 text-[13px]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between rounded-xl bg-band px-3 py-2.5">
          <span className="text-[12.5px] font-semibold text-ink">
            {active ? t("active") : t("inactive")}
          </span>
          <button
            type="button"
            onClick={() => setActive((v) => !v)}
            className={cn(
              "relative h-6 w-11 rounded-full transition",
              active ? "bg-brand" : "bg-hair",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform",
                active ? "translate-x-[22px]" : "translate-x-0.5",
              )}
            />
          </button>
        </label>
      </div>
    </Sheet>
  );
}

function StockEditSheet({
  product,
  onClose,
  onPurchase,
}: {
  product: ProductWithVariants | null;
  onClose: () => void;
  onPurchase: (p: ProductWithVariants) => void;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!product || product.id === hydratedFor) return;
    setHydratedFor(product.id);
    setDraft(Object.fromEntries(product.variants.map((v) => [v.id, String(v.stock_qty)])));
  }, [product, hydratedFor]);

  async function saveAll() {
    if (!product) return;
    for (const v of product.variants) {
      const val = Number(draft[v.id]);
      if (!Number.isNaN(val)) await setVariantStock(v.id, val);
    }
    push(t("stockUpdated"));
    onClose();
  }

  return (
    <Sheet
      open={product != null}
      onClose={onClose}
      title={product?.name ?? ""}
      footer={
        <div className="flex gap-2">
          <Button variant="outline" full onClick={() => product && onPurchase(product)}>
            <PackagePlus className="h-4 w-4" /> {t("logPurchase")}
          </Button>
          <Button full onClick={saveAll}>
            {t("save")}
          </Button>
        </div>
      }
    >
      <div className="space-y-2">
        {product?.variants.map((v) => (
          <div key={v.id} className="rounded-xl border border-hair p-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink">{v.label}</span>
              <span className="text-[12px] text-muted tnum">{money(v.price)}</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    [v.id]: String(Math.max(0, (Number(d[v.id]) || 0) - 1)),
                  }))
                }
                className="grid h-9 w-9 place-items-center rounded-full border border-hair"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                value={draft[v.id] ?? ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [v.id]: e.target.value.replace(/[^\d]/g, "") }))
                }
                inputMode="numeric"
                className="h-9 flex-1 rounded-lg border border-hair text-center text-[15px] font-bold text-ink outline-none tnum"
              />
              <button
                onClick={() =>
                  setDraft((d) => ({ ...d, [v.id]: String((Number(d[v.id]) || 0) + 1) }))
                }
                className="grid h-9 w-9 place-items-center rounded-full border border-hair"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
        {product && product.variants.length === 0 && (
          <p className="py-6 text-center text-[13px] text-muted">{t("variantRequired")}</p>
        )}
      </div>
    </Sheet>
  );
}

function PurchaseSheet({
  product,
  onClose,
}: {
  product: ProductWithVariants | null;
  onClose: () => void;
}) {
  const { t } = useApp();
  const { push } = useToast();
  const [variantId, setVariantId] = useState<string>("");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [note, setNote] = useState("");
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!product || product.id === hydratedFor) return;
    setHydratedFor(product.id);
    setVariantId(product.variants[0]?.id ?? "");
    setQty("");
    setCost(product.variants[0] ? String(product.variants[0].price) : "");
    setNote("");
  }, [product, hydratedFor]);

  async function submit() {
    if (!product) return;
    if (!qty || Number(qty) <= 0) {
      push(t("required"), "error");
      return;
    }
    await addPurchase({
      productId: product.id,
      variantId: variantId || null,
      qty: Number(qty),
      unitCost: Number(cost) || 0,
      supplierNote: note,
    });
    push(t("purchaseSaved"));
    onClose();
  }

  return (
    <Sheet
      open={product != null}
      onClose={onClose}
      title={t("logPurchase")}
      footer={
        <Button full onClick={submit}>
          {t("save")}
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="rounded-xl bg-mint-soft px-3 py-2 text-[12.5px] font-semibold text-brand-dark">
          {t("purchaseFor")}: {product?.name}
        </p>
        <Field label={t("variant")}>
          <div className="flex flex-wrap gap-1.5">
            {(product?.variants ?? []).map((v: ProductVariant) => (
              <button
                key={v.id}
                onClick={() => setVariantId(v.id)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[12px] font-semibold",
                  variantId === v.id
                    ? "border-brand bg-mint text-brand-dark"
                    : "border-hair bg-white text-muted",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("qtyAdded")}>
            <Input
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ""))}
              inputMode="numeric"
              placeholder="24"
            />
          </Field>
          <Field label={t("unitCost")}>
            <Input
              value={cost}
              onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ""))}
              inputMode="decimal"
              placeholder="0"
            />
          </Field>
        </div>
        <Field label={`${t("supplierNote")} (${t("optional")})`}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sai Distributors" />
        </Field>
        <Divider />
        <p className="text-[11.5px] text-muted">
          {t("purchaseHistory")} · {t("total")} {money((Number(qty) || 0) * (Number(cost) || 0))}
        </p>
      </div>
    </Sheet>
  );
}

export { Thumb as ProductThumb };
