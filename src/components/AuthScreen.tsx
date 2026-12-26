import { useState } from "react";
import { useApp } from "../context/AppContext";
import { Button, Field, Input, useToast } from "./ui";
import { Store, Mail, Lock, UserRound, Phone } from "lucide-react";
import type { Role, StoreType } from "../lib/types";
import { cn } from "../lib/utils";
import { STORE_TYPE_LIST, storeTypeLabel } from "../lib/storeTypes";

export default function AuthScreen() {
  const { t, signIn, signUp, lang } = useApp();
  const { push } = useToast();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [role, setRole] = useState<Role>("owner");
  const [storeType, setStoreType] = useState<StoreType>("grocery");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const title = mode === "signin" ? t("signIn") : t("signUp");
  const sub = mode === "signin" ? t("welcomeSub") : t("createSub");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!email || !password || (mode === "signup" && !fullName)) {
      setErr(t("required"));
      return;
    }
    setBusy(true);
    const res =
      mode === "signin"
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password, fullName.trim(), phone.trim(), role, storeType);
    setBusy(false);
    if (res.error) {
      setErr(res.error);
      push(res.error, "error");
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-surface">
      <div className="absolute right-4 top-4 z-10">
        <LangToggle />
      </div>

      <div className="flex flex-1 flex-col px-6 pt-14 pb-8">
        <div className="mb-8 flex flex-col items-start">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="mt-5 text-[26px] font-extrabold leading-tight tracking-tight text-ink">
            {title}
          </h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{sub}</p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3.5">
          {mode === "signup" && (
            <div className="grid grid-cols-2 gap-2">
              <RolePill
                active={role === "owner"}
                onClick={() => setRole("owner")}
                label={t("owner")}
                icon={<Store className="h-4 w-4" />}
              />
              <RolePill
                active={role === "customer"}
                onClick={() => setRole("customer")}
                label={t("customer")}
                icon={<UserRound className="h-4 w-4" />}
              />
            </div>
          )}

          {mode === "signup" && role === "owner" && (
            <Field label={t("storeType")}>
              <div className="flex flex-wrap gap-1.5">
                {STORE_TYPE_LIST.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setStoreType(type)}
                    className={cn(
                      "rounded-full border px-2.5 py-1.5 text-[11px] font-semibold",
                      storeType === type
                        ? "border-brand bg-mint text-brand-dark"
                        : "border-hair bg-surface text-muted",
                    )}
                  >
                    {storeTypeLabel(type, lang)}
                  </button>
                ))}
              </div>
            </Field>
          )}

          {mode === "signup" && (
            <Field label={t("fullName")}>
              <div className="relative">
                <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  className="pl-10"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ramesh Patil"
                  autoComplete="name"
                />
              </div>
            </Field>
          )}

          <Field label={t("email")}>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                className="pl-10"
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@shop.com"
                autoComplete="email"
              />
            </div>
          </Field>

          <Field label={t("password")}>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                className="pl-10"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
            </div>
          </Field>

          {mode === "signup" && (
            <Field label={`${t("phone")} (${t("optional")})`}>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  className="pl-10"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98220 11223"
                  autoComplete="tel"
                />
              </div>
            </Field>
          )}

          {err && (
            <p className="rounded-xl bg-danger-soft px-3 py-2 text-[12.5px] font-medium text-danger">
              {err}
            </p>
          )}

          <Button type="submit" size="lg" full loading={busy} className="mt-1">
            {busy ? t("loading") : title}
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[13px] text-muted">
          {mode === "signin" ? t("noAccount") : t("haveAccount")}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setErr(null);
            }}
            className="font-semibold text-brand"
          >
            {mode === "signin" ? t("signUp") : t("signIn")}
          </button>
        </div>

        <div className="mt-auto pt-8">
          <div className="mb-4 h-px w-full bg-hair" />
          <p className="text-center text-[11.5px] leading-relaxed text-muted">{t("offlineNote")}</p>
        </div>
      </div>

      <div className="border-t border-hair px-6 py-3 text-center">
        <p className="text-[11px] text-muted">{t("tagline")}</p>
      </div>
    </div>
  );
}

function RolePill({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center justify-center gap-2 rounded-xl border py-2.5 text-[13px] font-semibold transition",
        active
          ? "border-brand bg-mint text-brand-dark"
          : "border-hair bg-surface text-muted",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function LangToggle() {
  const { lang, setLang } = useApp();
  return (
    <div className="flex items-center rounded-full bg-band p-0.5 text-[11px] font-bold">
      {(["en", "mr"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={cn(
            "rounded-full px-2.5 py-1 transition",
            lang === l ? "bg-surface text-ink shadow-sm" : "text-muted",
          )}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export { LangToggle };
