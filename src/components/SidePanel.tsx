import { useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  Download,
  HelpCircle,
  LogOut,
  Moon,
  ReceiptText,
  RefreshCw,
  Settings,
  Sun,
  Store,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { cn, initials } from "../lib/utils";
import { ConfirmDialog, useToast } from "./ui";

export type PanelDest =
  | "bill"
  | "stock"
  | "customers"
  | "sales"
  | "profit"
  | "settings"
  | "export"
  | "help";

type Item = {
  key: PanelDest;
  icon: typeof ReceiptText;
  label: string;
};

export function SidePanel({
  open,
  onClose,
  role,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  role: "owner" | "customer";
  onNavigate: (dest: PanelDest) => void;
}) {
  const { t, settings, session, signOut, deleteAccount, theme, toggleTheme } = useApp();
  const { push } = useToast();

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAccountOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const items: Item[] =
    role === "owner"
      ? [
          { key: "bill", icon: ReceiptText, label: t("navBill") },
          { key: "stock", icon: Boxes, label: t("navStock") },
          { key: "customers", icon: Users, label: t("navCustomers") },
          { key: "sales", icon: BarChart3, label: t("navSales") },
          { key: "profit", icon: TrendingUp, label: t("navProfit") },
          { key: "export", icon: Download, label: t("exportBills") },
          { key: "settings", icon: Settings, label: t("shopSettings") },
          { key: "help", icon: HelpCircle, label: t("howToUse") },
        ]
      : [
          { key: "bill", icon: ReceiptText, label: t("myBills") },
          { key: "help", icon: HelpCircle, label: t("howToUse") },
        ];

  const name =
    role === "owner" ? settings.shop_name : session?.full_name || t("customerLabel");

  return (
    <div className="fixed inset-0 z-[90] mx-auto max-w-[430px]">
      <button
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-scrim/30"
      />
      <aside className="animate-slide-in-left absolute inset-y-0 left-0 flex w-[300px] max-w-[84%] flex-col rounded-r-3xl bg-surface pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-xl">
        <div className="px-4 pb-3 pt-4">
          <button
            onClick={() => setAccountOpen((v) => !v)}
            aria-expanded={accountOpen}
            className="flex w-full items-center gap-2.5 rounded-2xl p-1 text-left active:bg-band"
          >
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand text-[14px] font-extrabold text-white">
              {initials(name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold leading-tight text-ink">{name}</p>
              <p className="truncate text-[10.5px] leading-tight text-muted">
                {role === "owner" ? t("owner") : t("customer")}
              </p>
            </div>
            <ChevronRight
              className={cn(
                "h-4 w-4 shrink-0 text-muted transition",
                accountOpen && "rotate-90",
              )}
            />
          </button>

          {accountOpen && (
            <div className="animate-fade-up mt-2 rounded-2xl bg-band p-3">
              {session?.email && (
                <p className="truncate text-[11px] text-muted">{session.email}</p>
              )}
              <button
                onClick={() => {
                  onClose();
                  void signOut();
                }}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-surface px-3 py-2 text-[12px] font-semibold text-ink active:bg-hair"
              >
                <RefreshCw className="h-3.5 w-3.5" /> {t("switchAccount")}
              </button>
              <p className="mt-2 text-center text-[10.5px] leading-relaxed text-muted">
                {t("switchAccountDesc")}
              </p>
            </div>
          )}
        </div>

        <div className="mx-4 h-px bg-hair" />

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 no-scrollbar">
          {items.map(({ key, icon: Icon, label }) => (
            <button
              key={key}
              onClick={() => {
                onClose();
                onNavigate(key);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left active:bg-band"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mint-soft text-brand-dark">
                <Icon className="h-4 w-4" />
              </span>
              <span className="flex-1 text-[12.5px] font-semibold text-ink">{label}</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
            </button>
          ))}

          <button
            onClick={toggleTheme}
            role="switch"
            aria-checked={theme === "dark"}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left active:bg-band"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-band text-muted">
              {theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </span>
            <span className="flex-1 text-[12.5px] font-semibold text-ink">{t("darkMode")}</span>
            <span
              className={cn(
                "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                theme === "dark" ? "bg-brand" : "bg-hair",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all",
                  theme === "dark" ? "left-[18px]" : "left-0.5",
                )}
              />
            </span>
          </button>

          <div className="my-2 h-px bg-hair" />

          <button
            onClick={() => {
              onClose();
              void signOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left active:bg-band"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-band text-muted">
              <LogOut className="h-4 w-4" />
            </span>
            <span className="flex-1 text-[12.5px] font-semibold text-ink">{t("signOut")}</span>
          </button>
          <button
            onClick={() => setDeleteConfirmOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left active:bg-danger-soft"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-danger-soft text-danger">
              <Trash2 className="h-4 w-4" />
            </span>
            <span className="flex-1 text-[12.5px] font-semibold text-danger">{t("deleteAccount")}</span>
          </button>
        </nav>

        <div className="flex items-center gap-2 border-t border-hair px-4 py-2.5 text-[10px] text-muted">
          <Store className="h-3 w-3" />
          {t("appName")}
        </div>

        <ConfirmDialog
          open={deleteConfirmOpen}
          title={t("deleteAccount")}
          desc={t("deleteAccountDesc")}
          confirmLabel={t("deleteAccountConfirm")}
          cancelLabel={t("cancel")}
          onCancel={() => setDeleteConfirmOpen(false)}
          onConfirm={async () => {
            setDeleteConfirmOpen(false);
            onClose();
            const res = await deleteAccount();
            if (res.error) {
              push(res.error, "error");
            } else {
              push(t("accountDeleted"));
            }
          }}
        />
      </aside>
    </div>
  );
}
