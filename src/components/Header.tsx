import { useApp } from "../context/AppContext";
import { Menu, RefreshCw, Wifi, WifiOff, CloudUpload, Cloud } from "lucide-react";
import { cn, initials } from "../lib/utils";

export function Header({ onOpenPanel }: { onOpenPanel?: () => void }) {
  const { t, settings, session, sync, triggerSync, setLang, lang } = useApp();

  const syncLabel = sync.syncing
    ? `${t("syncSyncing")} (${sync.pending})`
    : !sync.online
      ? t("syncOffline")
      : sync.pending > 0
        ? `${sync.pending} ${t("syncPending")}`
        : t("syncSynced");

  return (
    <header className="sticky top-0 z-30 bg-surface/95 pt-[env(safe-area-inset-top)]">
      <div className="flex h-16 items-center justify-between gap-2 px-5">
        <div className="flex min-w-0 items-center gap-1">
          {onOpenPanel && (
            <button
              onClick={onOpenPanel}
              aria-label={t("menu")}
              className="-ml-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink active:bg-band"
            >
              <Menu className="h-[21px] w-[21px]" strokeWidth={2.2} />
            </button>
          )}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-[13px] font-extrabold text-white">
              {initials(session?.role === "owner" ? settings.shop_name : (session?.full_name || "Customer"))}
            </div>
            <div className="min-w-0 text-left">
              <p className="truncate text-[14.5px] font-bold leading-tight text-ink">
                {session?.role === "owner" ? settings.shop_name : (session?.full_name || t("customerLabel"))}
              </p>
              <p className="truncate text-[11px] leading-tight text-muted">
                {session?.role === "owner" ? t("owner") : settings.shop_name}
              </p>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center rounded-full bg-band p-0.5 text-[10.5px] font-bold">
            {(["en", "mr"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                className={cn(
                  "rounded-full px-2 py-1 transition",
                  lang === l ? "bg-surface text-ink shadow-sm" : "text-muted",
                )}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            onClick={triggerSync}
            className={cn(
              "flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10.5px] font-semibold",
              !sync.online
                ? "bg-amber-soft text-amber"
                : sync.syncing
                  ? "bg-mint text-brand-dark"
                  : "bg-mint-soft text-brand-dark",
            )}
          >
            {!sync.online ? (
              <WifiOff className="h-3 w-3" />
            ) : sync.syncing ? (
              <RefreshCw className="h-3 w-3 animate-spin" />
            ) : sync.pending > 0 ? (
              <CloudUpload className="h-3 w-3" />
            ) : (
              <Cloud className="h-3 w-3" />
            )}
            <span className="max-w-[92px] truncate">{syncLabel}</span>
          </button>
        </div>
      </div>

      <div className="h-px w-full bg-hair" />
    </header>
  );
}

export function OfflineBanner() {
  const { t, sync } = useApp();
  if (sync.online) return null;
  return (
    <div className="flex items-center justify-center gap-1.5 bg-amber-soft px-5 py-2 text-[11.5px] font-medium text-amber">
      <WifiIcon /> {t("offlineBanner")}
    </div>
  );
}

function WifiIcon() {
  return <Wifi className="h-3.5 w-3.5" />;
}
