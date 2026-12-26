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
  Minus,
  PackagePlus,
  LayoutGrid,
  List,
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
import { presetFor } from "../lib/storeTypes";

interface VariantDraft {
  id?: string;
  label: string;
  unit: string;
  barcode: string;
  price: string;
  buying_price: string;
  stock: string;
}

export default function StockScreen() {
  const { t } = useApp();
  const { push } = useToast();
  const products = useProducts();
  const purchases = usePurchases();

  const [tab, setTab] = useState<"stock" | "history">("stock");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [query, setQuery] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | "month" | "date">("all");
  const [selectedDate, setSelectedDate] = useState("");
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
        (p.category ?? "").toLowerCase().includes(q) ||
        p.variants.some(
          (v) =>
            v.label.toLowerCase().includes(q) ||
            (v.barcode ?? "").toLowerCase().includes(q),
        ),
    );
  }, [products, query]);

  const filteredPurchases = useMemo(() => {
    const list = purchases ?? [];
    return list.filter((p) => {
      const pDate = p.purchased_at.slice(0, 10);
      if (historyFilter === "date" && selectedDate) {
        return pDate === selectedDate;
      }
      if (historyFilter === "month") {
        const now = new Date();
        const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        return pDate.startsWith(curMonth);
      }
      return true;
    });
  }, [purchases, historyFilter, selectedDate]);

  const stockValue = useMemo(
    () =>
      (products ?? []).reduce(
        (sum, p) => sum + p.variants.reduce((s, v) => s + v.stock_qty * v.buying_price, 0),
        0,
      ),
    [products],
  );

  const purchaseAmountTotal = useMemo(
    () =>
      filteredPurchases.reduce((sum, p) => sum + p.qty_added * p.unit_cost, 0),
    [filteredPurchases],
  );

  return (
    <div className="pb-4">
      <div className="px-5 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[12px] font-medium text-muted">
              {tab === "stock" ? t("totalStockValue") : t("totalPurchaseAmount")}
            </p>
            <p className="text-[24px] font-extrabold tracking-tight text-ink tnum">
              {tab === "stock" ? money(stockValue) : money(purchaseAmountTotal)}
            </p>
          </div>
          <Button size="sm" onClick={() => {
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
            tab === "stock" ? "bg-surface text-ink shadow-sm" : "text-muted",
          )}
        >
          <Package className="h-3.5 w-3.5" /> {t("navStock")}
        </button>
        <button
          onClick={() => setTab("history")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-semibold",
            tab === "history" ? "bg-surface text-ink shadow-sm" : "text-muted",
          )}
        >
          <History className="h-3.5 w-3.5" /> {t("purchaseHistory")}
        </button>
      </div>

      {tab === "stock" ? (
        <>
          <div className="px-5 pt-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchStock")}
                className="h-10 w-full rounded-full border border-hair bg-surface pl-10 pr-4 text-[13.5px] outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between px-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t("allProducts")}
            </p>
            <div className="flex items-center rounded-full bg-band p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setView("grid")}
                className={cn(
                  "grid h-7 w-8 place-items-center rounded-full transition",
                  view === "grid" ? "bg-surface text-ink shadow-sm" : "text-muted",
                )}
                aria-label={t("allProducts")}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setView("list")}
                className={cn(
                  "grid h-7 w-8 place-items-center rounded-full transition",
                  view === "list" ? "bg-surface text-ink shadow-sm" : "text-muted",
                )}
                aria-label={t("allProducts")}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-2 px-5">
            {products === undefined ? (
              <SkeletonList />
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-hair bg-surface">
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
            ) : view === "grid" ? (
              <div className="grid grid-cols-2 gap-3">
                {filtered.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onEdit={() => {
                      setEditProduct(p);
                      setSheetOpen(true);
                    }}
                    onStockEdit={() => setStockEdit(p)}
                  />
                ))}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
                {filtered.map((p, i) => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    first={i === 0}
                    onEdit={() => {
                      setEditProduct(p);
                      setSheetOpen(true);
                    }}
                    onStockEdit={() => setStockEdit(p)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="mt-3 px-5 space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              onClick={() => {
                setHistoryFilter("all");
                setSelectedDate("");
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition",
                historyFilter === "all" ? "bg-brand text-white" : "bg-surface text-muted border border-hair",
              )}
            >
              {t("allTime")}
            </button>
            <button
              onClick={() => {
                setHistoryFilter("month");
                setSelectedDate("");
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition",
                historyFilter === "month" ? "bg-brand text-white" : "bg-surface text-muted border border-hair",
              )}
            >
              {t("thisMonth")}
            </button>
            <div className="flex items-center gap-1 rounded-full border border-hair bg-surface px-3 py-1">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setHistoryFilter("date");
                }}
                className="bg-transparent text-[11.5px] font-semibold text-ink outline-none"
              />
              {selectedDate && (
                <button
                  onClick={() => {
                    setSelectedDate("");
                    setHistoryFilter("all");
                  }}
                  className="text-[10px] font-bold text-muted"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {purchases === undefined ? (
            <SkeletonList />
          ) : filteredPurchases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-hair bg-surface">
              <EmptyState
                icon={<History className="h-7 w-7" />}
                title={t("noPurchases")}
                desc={t("purchaseHistory")}
              />
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
              {filteredPurchases.map((p, i) => (
                <div
                  key={p.id}
                  className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-hair")}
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
                  <div className="text-right">
                    <p className="text-[12.5px] font-bold text-brand-dark tnum">
                      {money(p.qty_added * p.unit_cost)}
                    </p>
                    <p className="text-[10.5px] text-muted tnum">
                      +{p.qty_added} qty
                    </p>
                  </div>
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
        className="h-14 w-14 shrink-0 rounded-2xl object-cover bg-band"
        loading="lazy"
      />
    );
  }
  return (
    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-mint text-[14px] font-bold text-brand-dark">
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

function stockTextTone(product: ProductWithVariants) {
  const anyZero = product.variants.some((v) => v.stock_qty <= 0);
  const anyLow = product.variants.some((v) => v.stock_qty > 0 && v.stock_qty < 10);
  if (product.totalStock <= 0 || anyZero) return "text-danger";
  if (anyLow) return "text-amber";
  return "text-ink";
}

function VariantInfo({ product }: { product: ProductWithVariants }) {
  const list = product.variants.slice(0, 4);
  const extra = product.variants.length - list.length;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {list.map((v) => {
        const zero = v.stock_qty <= 0;
        const low = v.stock_qty > 0 && v.stock_qty < 10;
        return (
          <span
            key={v.id}
            className="inline-flex max-w-full items-center gap-1 rounded-md bg-band px-1.5 py-0.5 text-[9.5px] font-semibold"
          >
            <span className="truncate text-ink">{v.label}</span>
            <span
              className={cn(
                "shrink-0 tnum",
                zero ? "text-danger" : low ? "text-amber" : "text-muted",
              )}
            >
              {v.stock_qty}
            </span>
          </span>
        );
      })}
      {extra > 0 && (
        <span className="self-center text-[9.5px] font-semibold text-muted">+{extra}</span>
      )}
    </div>
  );
}

function ProductCard({
  product,
  onEdit,
  onStockEdit,
}: {
  product: ProductWithVariants;
  onEdit: () => void;
  onStockEdit: () => void;
}) {
  const { t } = useApp();
  const tone = stockTextTone(product);
  const priceFrom = product.variants.length
    ? Math.min(...product.variants.map((v) => v.price))
    : 0;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-hair bg-surface">
      <div className="relative aspect-square w-full bg-swatch">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-mint text-[20px] font-bold text-brand-dark">
            {product.name.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="absolute right-1.5 top-1.5 flex flex-col gap-1">
          <button
            onClick={onStockEdit}
            className="grid h-7 w-7 place-items-center rounded-full bg-surface/95 text-muted shadow-sm active:bg-band"
            aria-label={t("restock")}
          >
            <PackagePlus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onEdit}
            className="grid h-7 w-7 place-items-center rounded-full bg-surface/95 text-muted shadow-sm active:bg-band"
            aria-label={t("edit")}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col px-2 py-1.5">
        <p className="truncate text-[12px] font-semibold leading-tight text-ink">
          {product.name}
        </p>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-[12.5px] font-extrabold tracking-tight text-ink tnum">
            {money(priceFrom)}
            {product.variants.length > 1 && (
              <span className="ml-1 text-[9.5px] font-medium text-muted">+</span>
            )}
          </span>
          <span className={cn("leading-none tnum", tone)}>
            <span className="text-[14px] font-extrabold">{product.totalStock}</span>
            <span className="ml-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-muted">
              {t("stockLeft")}
            </span>
          </span>
        </div>
        <VariantInfo product={product} />
      </div>
    </div>
  );
}

function ProductRow({
  product,
  first,
  onEdit,
  onStockEdit,
}: {
  product: ProductWithVariants;
  first: boolean;
  onEdit: () => void;
  onStockEdit: () => void;
}) {
  const { t } = useApp();
  const tone = stockTextTone(product);
  const priceFrom = product.variants.length
    ? Math.min(...product.variants.map((v) => v.price))
    : 0;
  return (
    <div className={cn(!first && "border-t border-hair")}>
      <div className="flex items-center gap-2.5 px-3 py-1.5">
        <Thumb src={product.image_url} name={product.name} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{product.name}</p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-[12.5px] font-extrabold tracking-tight text-ink tnum">
                  {money(priceFrom)}
                  {product.variants.length > 1 && (
                    <span className="ml-1 text-[9.5px] font-medium text-muted">+</span>
                  )}
                </span>
                <span className={cn("leading-none tnum", tone)}>
                  <span className="text-[15px] font-extrabold">{product.totalStock}</span>
                  <span className="ml-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted">
                    {t("stockLeft")}
                  </span>
                </span>
              </div>
            </div>
            <div className="flex shrink-0 gap-1">
              <button
                onClick={onStockEdit}
                className="grid h-7 w-7 place-items-center rounded-full bg-band text-muted active:bg-hair"
                aria-label={t("restock")}
              >
                <PackagePlus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={onEdit}
                className="grid h-7 w-7 place-items-center rounded-full bg-band text-muted active:bg-hair"
                aria-label={t("edit")}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <VariantInfo product={product} />
        </div>
      </div>
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="overflow-hidden rounded-2xl border border-hair bg-surface">
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn("flex gap-3 p-3", i > 0 && "border-t border-hair")}>
          <div className="h-14 w-14 animate-pulse rounded-2xl bg-band" />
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
  const { t, settings } = useApp();
  const { push } = useToast();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const preset = presetFor(settings.store_type);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [usage, setUsage] = useState("");
  const [active, setActive] = useState(true);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setHydratedFor(null);
      return;
    }
    const key = product?.id ?? "new";
    if (key === hydratedFor) return;
    setHydratedFor(key);
    setName(product?.name ?? "");
    setCategory(product?.category ?? preset.categories[0] ?? "General");
    setImage(product?.image_url ?? null);
    setUsage(product?.usage_instructions ?? "");
    setActive(product?.is_active ?? true);
    setVariants(
      product
        ? product.variants.map((v) => ({
            id: v.id,
            label: v.label,
            unit: v.unit ?? preset.defaultUnit,
            barcode: v.barcode ?? "",
            price: String(v.price),
            buying_price: String(v.buying_price ?? 0),
            stock: String(v.stock_qty),
          }))
        : [
            {
              label: "",
              unit: preset.defaultUnit,
              barcode: "",
              price: "",
              buying_price: "",
              stock: "",
            },
          ],
    );
  }, [open, hydratedFor, product]);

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
    setVariants((prev) => [
      ...prev,
      {
        label: "",
        unit: prev[0]?.unit ?? preset.defaultUnit,
        barcode: "",
        price: "",
        buying_price: "",
        stock: "",
      },
    ]);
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
        category: category.trim() || preset.categories[0] || "General",
        image_url: image,
        usage_instructions: usage.trim(),
        is_active: active,
        variants: cleanVariants.map((v) => ({
          id: v.id,
          label: v.label.trim(),
          unit: v.unit || preset.defaultUnit,
          barcode: v.barcode.trim() || null,
          price: Number(v.price) || 0,
          buying_price: Number(v.buying_price) || 0,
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
        <div className="flex gap-2.5">
          {product && (
            <Button variant="danger" onClick={() => onDelete(product)} className="px-5">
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
                className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-surface text-danger shadow"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <button
              onClick={() => cameraRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-full bg-mint px-3 py-2 text-[12px] font-semibold text-brand-dark active:bg-mint-active"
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

        <div>
          <Field label={t("category")}>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder={t("categoryPlaceholder")}
            />
          </Field>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {preset.categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                  category.trim().toLowerCase() === c.toLowerCase()
                    ? "border-brand bg-mint text-brand-dark"
                    : "border-hair bg-surface text-muted",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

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
          <div className="space-y-2.5">
            {variants.map((v, idx) => (
              <div key={idx} className="rounded-xl border border-hair p-2.5">
                <div className="flex items-center gap-2.5">
                  <Input
                    value={v.label}
                    onChange={(e) => updateVariant(idx, { label: e.target.value })}
                    placeholder={t("variantLabel")}
                    className="h-9 text-[13px]"
                  />
                  {variants.length > 1 && (
                    <button
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-danger-soft text-danger"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2.5">
                  <select
                    value={v.unit}
                    onChange={(e) => updateVariant(idx, { unit: e.target.value })}
                    className="h-9 w-full rounded-xl border border-hair bg-surface px-3 text-[13px] text-ink outline-none"
                  >
                    {preset.units.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <Input
                    value={v.barcode}
                    onChange={(e) => updateVariant(idx, { barcode: e.target.value })}
                    placeholder={t("barcode")}
                    className="h-9 text-[13px]"
                  />
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2.5">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-muted">
                      ₹
                    </span>
                    <Input
                      value={v.buying_price}
                      onChange={(e) => updateVariant(idx, { buying_price: e.target.value.replace(/[^\d.]/g, "") })}
                      inputMode="decimal"
                      placeholder={t("buyingPrice")}
                      className="h-9 pl-7 text-[13px]"
                    />
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-muted">
                      ₹
                    </span>
                    <Input
                      value={v.price}
                      onChange={(e) => updateVariant(idx, { price: e.target.value.replace(/[^\d.]/g, "") })}
                      inputMode="decimal"
                      placeholder={t("sellingPrice")}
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

        <label className="flex items-center justify-between rounded-xl bg-band px-4 py-3">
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
                "absolute top-0.5 h-5 w-5 rounded-full bg-surface transition-transform",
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
        <div className="flex gap-2.5">
          <Button variant="outline" full onClick={() => product && onPurchase(product)}>
            <PackagePlus className="h-4 w-4" /> {t("logPurchase")}
          </Button>
          <Button full onClick={saveAll}>
            {t("save")}
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        {product?.variants.map((v) => (
          <div key={v.id} className="rounded-xl border border-hair p-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink">{v.label}</span>
              <span className="text-[12px] text-muted tnum">{money(v.price)}</span>
            </div>
            <div className="mt-2 flex items-center gap-2.5">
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
                    : "border-hair bg-surface text-muted",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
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
