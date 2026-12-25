import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { X, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { cn, initials } from "../lib/utils";

/* ------------------------------- Button ------------------------------- */
type BtnVariant = "primary" | "soft" | "ghost" | "outline" | "danger" | "amber";
type BtnSize = "sm" | "md" | "lg";

export function Button({
  children,
  variant = "primary",
  size = "md",
  className,
  full,
  loading,
  ...rest
}: {
  children: ReactNode;
  variant?: BtnVariant;
  size?: BtnSize;
  className?: string;
  full?: boolean;
  loading?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const variants: Record<BtnVariant, string> = {
    primary: "bg-brand text-white active:bg-brand-dark",
    soft: "bg-mint text-brand-dark active:bg-mint-active",
    ghost: "bg-transparent text-ink active:bg-band",
    outline: "bg-surface text-ink border border-hair active:bg-band",
    danger: "bg-danger-soft text-danger active:bg-danger-soft-strong",
    amber: "bg-amber-soft text-amber active:bg-amber-soft-strong",
  };
  const sizes: Record<BtnSize, string> = {
    sm: "h-10 px-4 text-[13px]",
    md: "h-12 px-5 text-[14px]",
    lg: "h-12 px-6 text-[15px]",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors select-none",
        "disabled:opacity-50 disabled:pointer-events-none",
        variants[variant],
        sizes[size],
        full && "w-full",
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

/* -------------------------------- Field ------------------------------- */
export function Field({
  label,
  hint,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      {label && (
        <span className="mb-2 block text-[12.5px] font-semibold text-muted">{label}</span>
      )}
      {children}
      {hint && <span className="mt-1.5 block text-[11.5px] text-muted">{hint}</span>}
    </label>
  );
}

const inputBase =
  "w-full rounded-xl border border-hair bg-surface px-4 text-[15px] text-ink placeholder:text-muted/60 focus:border-brand/50 focus:ring-2 focus:ring-brand/15 transition";

export function Input({
  className,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn(inputBase, "h-12", className)} />;
}

export function Textarea({
  className,
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn(inputBase, "py-2.5 min-h-[80px]", className)} />;
}

export function Select({
  className,
  children,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cn(inputBase, "h-12 appearance-none pr-10", className)}>
      {children}
    </select>
  );
}

/* -------------------------------- Sheet ------------------------------- */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      <button
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-scrim/30"
      />
      <div
        className={cn(
          "animate-sheet relative w-full max-w-[430px] max-h-[92dvh] rounded-t-3xl bg-surface flex flex-col",
          wide && "max-w-[480px]",
        )}
      >
        <div className="flex items-center justify-between px-6 pt-4 pb-2 shrink-0">
          <div className="mx-auto absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-hair" />
          <h2 className="mt-2 text-[16px] font-bold text-ink">{title}</h2>
          <button
            onClick={onClose}
            className="mt-1 grid h-8 w-8 place-items-center rounded-full bg-band text-muted active:bg-hair"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 pb-6 no-scrollbar">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-hair px-6 py-4 pb-[max(16px,env(safe-area-inset-bottom))] bg-surface rounded-b-3xl">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------ EmptyState ---------------------------- */
export function EmptyState({
  icon,
  title,
  desc,
  action,
}: {
  icon: ReactNode;
  title: string;
  desc?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-10 py-20 text-center">
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-3xl bg-mint-soft text-brand">
        {icon}
      </div>
      <p className="text-[15px] font-bold text-ink">{title}</p>
      {desc && <p className="mt-2 max-w-[280px] text-[13px] leading-relaxed text-muted">{desc}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ------------------------------- Badge -------------------------------- */
type Tone = "green" | "amber" | "red" | "slate" | "brand";
const toneMap: Record<Tone, string> = {
  green: "bg-mint text-brand-dark",
  amber: "bg-amber-soft text-amber",
  red: "bg-danger-soft text-danger",
  slate: "bg-band text-muted",
  brand: "bg-brand text-white",
};

export function Badge({
  children,
  tone = "slate",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        toneMap[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------- Avatar ------------------------------- */
export function Avatar({
  name,
  src,
  size = 40,
  tone = "green",
}: {
  name: string;
  src?: string | null;
  size?: number;
  tone?: "green" | "amber" | "slate";
}) {
  const bg =
    tone === "amber" ? "bg-amber-soft-strong text-amber" : tone === "slate" ? "bg-band text-muted" : "bg-mint text-brand-dark";
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full object-cover bg-band"
        loading="lazy"
      />
    );
  }
  return (
    <div
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={cn("grid shrink-0 place-items-center rounded-full font-bold", bg)}
    >
      {initials(name)}
    </div>
  );
}

/* ------------------------------ Divider ------------------------------- */
export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-hair", className)} />;
}

/* ------------------------------- Toast -------------------------------- */
type Toast = { id: number; msg: string; tone: "success" | "error" | "info" };
const ToastCtx = createContext<{ push: (msg: string, tone?: Toast["tone"]) => void }>({
  push: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);

  const push = useCallback((msg: string, tone: Toast["tone"] = "success") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, msg, tone }]);
    setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== id)), 2600);
  }, []);

  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[100px] z-[60] flex flex-col items-center gap-2.5 px-6">
        {items.map((it) => (
          <div
            key={it.id}
            className={cn(
              "animate-fade-up pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold text-white",
              it.tone === "success" && "bg-brand",
              it.tone === "error" && "bg-danger",
              it.tone === "info" && "bg-scrim",
            )}
          >
            {it.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : it.tone === "error" ? (
              <AlertCircle className="h-4 w-4" />
            ) : null}
            {it.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

/* --------------------------- ConfirmDialog ---------------------------- */
export function ConfirmDialog({
  open,
  title,
  desc,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  desc?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center px-7">
      <button className="absolute inset-0 bg-scrim/35" onClick={onCancel} aria-label="Close" />
      <div className="animate-fade-up relative w-full max-w-[340px] rounded-2xl bg-surface p-6">
        <p className="text-[16px] font-bold text-ink">{title}</p>
        {desc && <p className="mt-2 text-[13px] leading-relaxed text-muted">{desc}</p>}
        <div className="mt-6 flex gap-2.5">
          <Button variant="outline" full onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant="danger" full onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
