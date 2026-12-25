import { ArrowLeft, Download, Store, TrendingUp, Users } from "lucide-react";
import { useApp } from "../context/AppContext";

type Section = {
  icon: typeof Store;
  title: string;
  steps: string[];
};

export default function HelpScreen({ onBack }: { onBack: () => void }) {
  const { t } = useApp();

  const sections: Section[] = [
    {
      icon: Store,
      title: t("helpOwnerTitle"),
      steps: [t("helpOwner1"), t("helpOwner2"), t("helpOwner3"), t("helpOwner4")],
    },
    {
      icon: Users,
      title: t("helpCustomerTitle"),
      steps: [t("helpCustomer1"), t("helpCustomer2"), t("helpCustomer3")],
    },
    {
      icon: TrendingUp,
      title: t("helpProfitTitle"),
      steps: [t("helpProfit1"), t("helpProfit2"), t("helpProfit3")],
    },
    {
      icon: Download,
      title: t("helpExportTitle"),
      steps: [t("helpExport1"), t("helpExport2"), t("helpExport3")],
    },
  ];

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
          <p className="text-[12px] font-medium text-muted">{t("howToUse")}</p>
          <h1 className="truncate text-[20px] font-extrabold tracking-tight text-ink">
            {t("helpTitle")}
          </h1>
        </div>
      </div>

      <p className="mt-3 text-[12.5px] leading-relaxed text-muted">{t("helpSubtitle")}</p>

      <div className="mt-4 space-y-3">
        {sections.map(({ icon: Icon, title, steps }) => (
          <section
            key={title}
            className="rounded-2xl border border-hair bg-surface p-4"
          >
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-mint-soft text-brand-dark">
                <Icon className="h-[17px] w-[17px]" />
              </span>
              <h2 className="text-[14px] font-bold text-ink">{title}</h2>
            </div>
            <ol className="mt-3 space-y-2.5">
              {steps.map((step, i) => (
                <li key={step} className="flex gap-2.5">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-band text-[10.5px] font-bold text-muted tnum">
                    {i + 1}
                  </span>
                  <span className="text-[12.5px] leading-relaxed text-muted">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
