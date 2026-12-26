import { useEffect, useState } from "react";
import { Check, ChevronDown, Globe, Hash, Phone, Store } from "lucide-react";
import { useApp } from "../context/AppContext";
import { isValidUpiId } from "../lib/receipt";
import { cn } from "../lib/utils";
import { Button, Field, Input, Select, useToast } from "../components/ui";
import { STORE_TYPE_LIST, storeTypeLabel } from "../lib/storeTypes";
import type { StoreType } from "../lib/types";

export default function ShopSettingsScreen({ onBack }: { onBack: () => void }) {
  const { t, settings, saveSettings, lang, setLang } = useApp();
  const { push } = useToast();
  const [shopName, setShopName] = useState(settings.shop_name);
  const [upiId, setUpiId] = useState(settings.upi_id);
  const [phone, setPhone] = useState(settings.phone);
  const [prefix, setPrefix] = useState(settings.bill_prefix);
  const [defaultLang, setDefaultLang] = useState(settings.default_lang);
  const [storeType, setStoreType] = useState<StoreType>(settings.store_type ?? "general");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setShopName(settings.shop_name);
    setUpiId(settings.upi_id);
    setPhone(settings.phone);
    setPrefix(settings.bill_prefix);
    setDefaultLang(settings.default_lang);
    setStoreType(settings.store_type ?? "general");
  }, [settings.shop_name, settings.upi_id, settings.phone, settings.bill_prefix, settings.default_lang, settings.store_type]);

  async function save() {
    const trimmedUpi = upiId.trim();
    if (trimmedUpi && !isValidUpiId(trimmedUpi)) {
      push(t("invalidUpi"), "error");
      return;
    }
    setBusy(true);
    await saveSettings({
      shop_name: shopName.trim() || settings.shop_name,
      upi_id: trimmedUpi,
      phone: phone.trim(),
      bill_prefix: prefix.trim() || settings.bill_prefix,
      default_lang: defaultLang,
      store_type: storeType,
    });
    setBusy(false);
    push(t("settingsSaved"));
  }

  return (
    <div className="px-5 pb-6 pt-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          aria-label={t("back")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-hair bg-surface text-ink active:bg-band"
        >
          <ChevronDown className="h-4 w-4 rotate-90" />
        </button>
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-muted">{t("menu")}</p>
          <h1 className="truncate text-[20px] font-extrabold tracking-tight text-ink">
            {t("shopSettings")}
          </h1>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div className="rounded-2xl border border-hair bg-surface p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-brand-dark">
              <Store className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-ink">{t("shopName")}</p>
              <p className="text-[11px] text-muted">{t("shopSettings")}</p>
            </div>
          </div>
          <div className="space-y-3">
            <Field label={t("shopName")}>
              <Input value={shopName} onChange={(e) => setShopName(e.target.value)} />
            </Field>
            <Field label={t("upiId")} hint="example@ybl">
              <Input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@bank"
              />
            </Field>
            {!upiId.trim() && <p className="text-[11.5px] text-muted">{t("upiNotSet")}</p>}
            <Field label={t("phone")}>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                placeholder="919834224045"
              />
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={t("billPrefix")}>
                <Input value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} />
              </Field>
              <Field label={t("defaultLanguage")}>
                <Select
                  value={defaultLang}
                  onChange={(e) => setDefaultLang(e.target.value as "en" | "mr")}
                >
                  <option value="en">English</option>
                  <option value="mr">मराठी</option>
                </Select>
              </Field>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-hair bg-surface p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-brand-dark">
              <Store className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-ink">{t("storeType")}</p>
              <p className="text-[11px] text-muted">{t("storeTypeHint")}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STORE_TYPE_LIST.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setStoreType(type)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[11.5px] font-semibold",
                  storeType === type
                    ? "border-brand bg-mint text-brand-dark"
                    : "border-hair bg-surface text-muted",
                )}
              >
                {storeTypeLabel(type, lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-hair bg-surface p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-brand-dark">
              <Globe className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-ink">{t("language")}</p>
              <p className="text-[11px] text-muted">{t("defaultLanguage")}</p>
            </div>
          </div>
          <div className="flex gap-2.5">
            {(["en", "mr"] as const).map((l) => (
              <button
                key={l}
                onClick={() => {
                  setLang(l);
                  setDefaultLang(l);
                }}
                className={cn(
                  "flex-1 rounded-full py-3 text-[13px] font-semibold",
                  lang === l ? "bg-brand text-white" : "bg-band text-muted",
                )}
              >
                {l === "en" ? "English" : "मराठी"}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-hair bg-band px-5 py-3">
          <div className="flex items-center gap-2.5 text-[11.5px] text-muted">
            <Hash className="h-3.5 w-3.5" />
            {t("billNo")}: {prefix}-0001
          </div>
          <div className="mt-1 flex items-center gap-2.5 text-[11.5px] text-muted">
            <Phone className="h-3.5 w-3.5" />
            {t("whatsapp")}: +{phone}
          </div>
        </div>

        <Button full onClick={save} loading={busy}>
          <Check className="h-4 w-4" /> {t("saveSettings")}
        </Button>
      </div>
    </div>
  );
}
