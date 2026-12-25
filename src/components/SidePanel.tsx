import { useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  Download,
  HelpCircle,
  LogOut,
  ReceiptText,
  Store,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { cn, initials } from "../lib/utils";
import { ConfirmDialog, useToast } from "./ui";

export type PanelDest = "bill" | "stock" | "customers" | "sales" | "profit" | "export" | "help";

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
  const { t, settings, session, signOut, deleteAccount } = useApp();
  const { push } = useToast();

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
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
        className="absolute inset-0 bg-ink/30"
      />
      <aside className="animate-slide-in-left absolute inset-y-0 left-0 flex w-[300px] max-w-[84%] flex-col rounded-r-3xl bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-xl">
        <div className="flex items-start justify-between px-5 pb-4 pt-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand text-[15px] font-extrabold text-white">
              {initials(name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-bold leading-tight text-ink">{name}</p>
              <p className="truncate text-[11.5px] leading-tight text-muted">
                {role === "owner" ? t("owner") : t("customer")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-band text-muted active:bg-hair"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-5 h-px bg-hair" />

        <nav className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar">
          {items.map(({ key, icon: Icon, label }) => (
            <button
              key={key}
              onClick={() => {
                onClose();
                onNavigate(key);
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left active:bg-band",
                key === "help" && "mt-2",
              )}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-soft text-brand-dark">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="flex-1 text-[13.5px] font-semibold text-ink">{label}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
            </button>
          ))}
        </nav>

        <div className="border-t border-hair px-3 py-3">
          <button
            onClick={() => {
              onClose();
              void signOut();
            }}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[13px] font-semibold text-ink active:bg-band"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-band text-muted">
              <LogOut className="h-[18px] w-[18px]" />
            </span>
            {t("signOut")}
          </button>
          <button
            onClick={() => setDeleteConfirmOpen(true)}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[13px] font-semibold text-danger active:bg-[#fef2f2]"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#fef2f2] text-danger">
              <Trash2 className="h-[18px] w-[18px]" />
            </span>
            {t("deleteAccount")}
          </button>
        </div>

        <div className="flex items-center gap-2 border-t border-hair px-5 py-3 text-[11px] text-muted">
          <Store className="h-3.5 w-3.5" />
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
