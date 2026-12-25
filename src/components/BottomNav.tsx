import { useApp } from "../context/AppContext";
import { ReceiptText, Boxes, Users, BarChart3, UserRound } from "lucide-react";
import { cn } from "../lib/utils";

export type Tab = "bill" | "stock" | "customers" | "sales";

const tabs: Array<{ key: Tab; icon: typeof ReceiptText; label: "navBill" | "navStock" | "navCustomers" | "navSales" }> = [
  { key: "bill", icon: ReceiptText, label: "navBill" },
  { key: "stock", icon: Boxes, label: "navStock" },
  { key: "customers", icon: Users, label: "navCustomers" },
  { key: "sales", icon: BarChart3, label: "navSales" },
];

export function BottomNav({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  const { t } = useApp();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[430px] border-t border-hair bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-4">
        {tabs.map(({ key, icon: Icon, label }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              onClick={() => onChange(key)}
              className="flex flex-col items-center justify-center gap-1.5 py-3"
            >
              <span
                className={cn(
                  "grid h-8 w-12 place-items-center rounded-full transition-colors",
                  isActive ? "bg-mint text-brand-dark" : "text-muted",
                )}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.4 : 2} />
              </span>
              <span
                className={cn(
                  "text-[10.5px] font-semibold",
                  isActive ? "text-brand-dark" : "text-muted",
                )}
              >
                {t(label)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function CustomerTabs({
  active,
  onChange,
}: {
  active: "bills" | "account";
  onChange: (t: "bills" | "account") => void;
}) {
  const { t } = useApp();
  const items = [
    { key: "bills" as const, icon: ReceiptText, label: t("myBills") },
    { key: "account" as const, icon: UserRound, label: t("myAccount") },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[430px] border-t border-hair bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-2">
        {items.map(({ key, icon: Icon, label }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              onClick={() => onChange(key)}
              className="flex flex-col items-center justify-center gap-1.5 py-3"
            >
              <span
                className={cn(
                  "grid h-8 w-12 place-items-center rounded-full transition-colors",
                  isActive ? "bg-mint text-brand-dark" : "text-muted",
                )}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.4 : 2} />
              </span>
              <span
                className={cn(
                  "text-[10.5px] font-semibold",
                  isActive ? "text-brand-dark" : "text-muted",
                )}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
