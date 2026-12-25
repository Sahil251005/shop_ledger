import { ArrowLeft } from "lucide-react";
import { useApp } from "../context/AppContext";
import { useBills } from "../lib/hooks";
import { BillExportPanel } from "../components/BillExportSheet";

export default function ExportScreen({ onBack }: { onBack: () => void }) {
  const { t } = useApp();
  const bills = useBills();

  return (
    <div className="px-5 pt-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-hair bg-surface text-ink active:bg-band"
          aria-label={t("back")}
        >
          <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-muted">{t("menu")}</p>
          <h1 className="truncate text-[20px] font-extrabold tracking-tight text-ink">
            {t("exportBills")}
          </h1>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-hair bg-surface p-4">
        {bills === undefined ? (
          <div className="space-y-3">
            <div className="h-10 animate-pulse rounded-xl bg-band" />
            <div className="h-24 animate-pulse rounded-xl bg-band" />
            <div className="h-12 animate-pulse rounded-xl bg-band" />
          </div>
        ) : (
          <BillExportPanel bills={bills} defaultScope="all" onDone={onBack} />
        )}
      </div>
    </div>
  );
}
