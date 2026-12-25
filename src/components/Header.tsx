import { useApp } from "../context/AppContext";
import { ChevronDown, Menu, RefreshCw, Wifi, WifiOff, CloudUpload, Cloud } from "lucide-react";
import { cn, initials } from "../lib/utils";
import { useState } from "react";
import { ConfirmDialog, useToast } from "./ui";

export function Header({ onOpenPanel }: { onOpenPanel?: () => void }) {
  const { t, settings, session, sync, triggerSync, setLang, lang, signOut, deleteAccount } = useApp();
  const { push } = useToast();
  const [menu, setMenu] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const syncLabel = sync.syncing
    ? `${t("syncSyncing")} (${sync.pending})`
    : !sync.online
      ? t("syncOffline")
      : sync.pending > 0
        ? `${sync.pending} ${t("syncPending")}`
        : t("syncSynced");

  return (
    <header className="sticky top-0 z-30 bg-white/95 pt-[env(safe-area-inset-top)]">
      <div className="flex h-16 items-center justify-between px-5">
        <div className="flex min-w-0 items-center gap-1">
          {onOpenPanel && (
            <button
              onClick={onOpenPanel}
              aria-label={t("menu")}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink active:bg-band"
            >
              <Menu className="h-[21px] w-[21px]" strokeWidth={2.2} />
            </button>
          )}
          <button
            onClick={() => setMenu((v) => !v)}
            className="flex min-w-0 items-center gap-2.5"
          >
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-[13px] font-extrabold text-white">
            {initials(session?.role === "owner" ? settings.shop_name : (session?.full_name || "Customer"))}
          </div>
          <div className="min-w-0 text-left">
            <p className="truncate text-[14.5px] font-bold leading-tight text-ink">
              {session?.role === "owner" ? settings.shop_name : (session?.full_name || t("customerLabel"))}
            </p>
            <p className="text-[11px] leading-tight text-muted">
              {session?.role === "owner" ? t("owner") : settings.shop_name}
            </p>
          </div>
          <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted transition", menu && "rotate-180")} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-full bg-band p-0.5 text-[10.5px] font-bold">
            {(["en", "mr"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                className={cn(
                  "rounded-full px-2 py-1 transition",
                  lang === l ? "bg-white text-ink shadow-sm" : "text-muted",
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
                ? "bg-[#fffbeb] text-amber"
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

      {menu && (
        <>
          <button
            aria-label="Close menu"
            onClick={() => setMenu(false)}
            className="fixed inset-0 z-30"
          />
          <div className="animate-fade-up absolute left-4 right-4 top-[66px] z-40 rounded-2xl border border-hair bg-white p-2 shadow-sm">
          <div className="px-4 py-2.5">
            <p className="text-[13px] font-bold text-ink">{session?.full_name}</p>
            <p className="truncate text-[11.5px] text-muted">{session?.email}</p>
            {session?.offline && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#fffbeb] px-2 py-0.5 text-[10.5px] font-semibold text-amber">
                <WifiOff className="h-3 w-3" /> {t("syncOffline")}
              </span>
            )}
          </div>
          <div className="my-1 h-px bg-hair" />
          <div className="flex items-center justify-between px-4 py-2.5">
            <span className="text-[12.5px] text-muted">{t("language")}</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setLang("en")}
                className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", lang === "en" ? "bg-brand text-white" : "bg-band text-muted")}
              >
                EN
              </button>
              <button
                onClick={() => setLang("mr")}
                className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", lang === "mr" ? "bg-brand text-white" : "bg-band text-muted")}
              >
                MR
              </button>
            </div>
          </div>
          <div className="my-1 h-px bg-hair" />
          <button
            onClick={() => {
              setMenu(false);
              void signOut();
            }}
            className="w-full rounded-xl px-4 py-3 text-left text-[13px] font-semibold text-danger active:bg-[#fef2f2]"
          >
            {t("signOut")}
          </button>
          <button
            onClick={() => {
              setMenu(false);
              setDeleteConfirmOpen(true);
            }}
            className="w-full rounded-xl px-4 py-3 text-left text-[13px] font-semibold text-danger active:bg-[#fef2f2]"
          >
            {t("deleteAccount")}
          </button>
        </div>
        </>
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        title={t("deleteAccount")}
        desc={t("deleteAccountDesc")}
        confirmLabel={t("deleteAccountConfirm")}
        cancelLabel={t("cancel")}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={async () => {
          setDeleteConfirmOpen(false);
          const res = await deleteAccount();
          if (res.error) {
            push(res.error, "error");
          } else {
            push(t("accountDeleted"));
          }
        }}
      />

      <div className="h-px w-full bg-hair" />
    </header>
  );
}

export function OfflineBanner() {
  const { t, sync } = useApp();
  if (sync.online) return null;
  return (
    <div className="flex items-center justify-center gap-1.5 bg-[#fffbeb] px-5 py-2 text-[11.5px] font-medium text-amber">
      <WifiIcon /> {t("offlineBanner")}
    </div>
  );
}

function WifiIcon() {
  return <Wifi className="h-3.5 w-3.5" />;
}
