import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "../lib/supabase";
import { db, ensureBaseData, getMeta, setMeta, SHOP_SETTINGS_ID, clearLocalDatabase } from "../lib/db";
import { syncManager, type SyncState } from "../lib/sync";
import { mergeDuplicateCustomers } from "../lib/dedupe";
import type { Lang, LocalSession, Profile, Role, ShopSettings, StoreType, Theme } from "../lib/types";
import { translate, type Dict } from "../lib/i18n";
import { withTimeout } from "../lib/utils";

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: Theme;
  toggleTheme: () => void;
  t: (key: keyof Dict) => string;
  settings: ShopSettings;
  saveSettings: (patch: Partial<ShopSettings>) => Promise<void>;
  session: LocalSession | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    phone: string,
    role: Role,
    storeType: StoreType,
  ) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<{ error: string | null }>;
  sync: SyncState;
  triggerSync: () => void;
  refreshSettings: () => Promise<void>;
  fontsReady: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_SETTINGS: ShopSettings = {
  id: SHOP_SETTINGS_ID,
  owner_id: null,
  shop_name: "My Shop",
  upi_id: "",
  phone: "",
  bill_prefix: "BILL",
  default_lang: "en",
  updated_at: new Date().toISOString(),
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const stored = localStorage.getItem("theme");
      if (stored === "light" || stored === "dark") return stored;
    } catch {
      /* ignore */
    }
    return typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  });
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);
  const [session, setSession] = useState<LocalSession | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sync, setSync] = useState<SyncState>(syncManager.state);

  const t = useCallback((key: keyof Dict) => translate(lang, key), [lang]);

  const toggleTheme = useCallback(() => {
    setThemeState((v) => (v === "dark" ? "light" : "dark"));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
    try {
      localStorage.setItem("theme", theme);
    } catch {
      /* ignore */
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#050505" : "#16A34A");
  }, [theme]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    void setMeta("lang", l);
  }, []);

  const loadSettingsFor = useCallback(async (userId: string, role: Role) => {
    if (role === "owner") {
      // Settings are per owner and keyed by the owner's user id.
      let s = await db.shop_settings.get(userId);
      if (!s) {
        // Adopt the legacy single settings row (pre per-owner version).
        const legacy = await db.shop_settings.get(SHOP_SETTINGS_ID);
        if (legacy) {
          s = { ...legacy, id: userId, owner_id: userId };
          await db.shop_settings.put(s);
          await db.shop_settings.delete(SHOP_SETTINGS_ID);
        }
      }
      if (!s) {
        // Fresh device: fetch this owner's settings from the server.
        try {
          const { data } = await withTimeout(
            Promise.resolve(
              supabase
                .from("shop_settings")
                .select("*")
                .eq("owner_id", userId)
                .limit(1),
            ),
            7000,
          );
          if (data && data[0]) {
            s = { ...(data[0] as ShopSettings), id: userId, owner_id: userId };
            await db.shop_settings.put(s);
          }
        } catch {
          /* offline — fall through to defaults */
        }
      }
      if (!s) {
        s = { ...DEFAULT_SETTINGS, id: userId, owner_id: userId };
        await db.shop_settings.put(s);
      }
      setSettings(s);
      return s;
    }

    // Customer: show the shop owner's settings (single-shop app).
    try {
      const { data } = await withTimeout(
        Promise.resolve(
          supabase
            .from("shop_settings")
            .select("*")
            .not("owner_id", "is", null)
            .limit(1),
        ),
        7000,
      );
      if (data && data[0]) {
        const row = data[0] as ShopSettings;
        await db.shop_settings.put(row);
        setSettings(row);
        return row;
      }
    } catch {
      /* offline — fall back to local copy */
    }
    const local = await db.shop_settings.toCollection().first();
    if (local) setSettings(local);
    return local ?? null;
  }, []);

  const refreshSettings = useCallback(async () => {
    if (!session) return;
    await loadSettingsFor(session.userId, session.role);
  }, [session, loadSettingsFor]);

  const saveSettings = useCallback(
    async (patch: Partial<ShopSettings>) => {
      const isOwner = profile?.role === "owner";
      const next: ShopSettings = {
        ...settings,
        ...patch,
        id: isOwner ? profile.id : settings.id,
        owner_id: isOwner ? profile.id : settings.owner_id,
        updated_at: new Date().toISOString(),
      };
      await db.shop_settings.put(next);
      setSettings(next);
      if (next.owner_id) {
        try {
          await supabase.from("shop_settings").upsert(next);
        } catch {
          /* offline, keep local */
        }
      }
    },
    [profile, settings],
  );

  const fetchServerProfile = useCallback(
    async (userId: string): Promise<{ reachable: boolean; data: Profile | null }> => {
      // Retry a couple of times so a slow mobile network doesn't lock us into
      // the stale cached role. Returns reachable=false only when the server
      // could not be queried at all (offline / timeout / network error).
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const { data, error } = await withTimeout(
            Promise.resolve(
              supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
            ),
            7000,
          );
          if (!error) {
            return { reachable: true, data: (data as Profile | null) ?? null };
          }
          // A real query error (e.g. RLS) — treat as reachable but no data.
          if (attempt === 2) return { reachable: true, data: null };
        } catch {
          /* timeout / offline — back off and retry */
        }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
      return { reachable: false, data: null };
    },
    [],
  );

  const loadProfileFor = useCallback(
    async (userId: string, email: string) => {
      // Best-effort: link a shop customer record to this login by phone.
      // Isolated so an RPC error never blocks reading the real profile/role.
      try {
        await withTimeout(Promise.resolve(supabase.rpc("claim_customer_account")), 5000);
      } catch {
        /* ignore — optional linkage only */
      }

      const cached = (await db.profiles.get(userId)) ?? null;
      const server = await fetchServerProfile(userId);

      let p: Profile | null = null;
      if (server.reachable) {
        // Server answered — it is authoritative (picks up role changes,
        // and also honours a real demotion back to customer).
        p = server.data ?? cached;
        if (server.data) await db.profiles.put(server.data);
      } else {
        // Could not reach the server. Use the cache, but never let a failed
        // fetch downgrade a known owner to customer.
        p = cached;
      }

      // If customer profile lacks full_name, try to pull name from linked customer record
      let displayName = p?.full_name;
      if (!displayName || displayName === email) {
        const linkedCust = await db.customers.where("user_id").equals(userId).first();
        if (linkedCust?.name) {
          displayName = linkedCust.name;
        }
      }

      const role: Role = p?.role ?? "customer";
      setProfile(p);
      setSession({
        userId,
        email,
        role,
        full_name: displayName || email,
        offline: !server.reachable,
      });

      // Load the correct per-owner settings (or the shop's settings for a
      // customer). Owners resolve locally and quickly; customers may need a
      // network round-trip, so don't block the session on it.
      if (role === "owner") {
        await loadSettingsFor(userId, role);
      } else {
        void loadSettingsFor(userId, role);
      }

      // If we couldn't verify the role, retry shortly so a slow network
      // still converges to the correct (owner) view.
      if (!server.reachable && typeof navigator !== "undefined" && navigator.onLine) {
        setTimeout(() => void loadProfileFor(userId, email), 3000);
      }

      return role;
    },
    [fetchServerProfile, loadSettingsFor],
  );

  const boot = useCallback(async () => {
    await ensureBaseData();
    // One-time repair: collapse customer records that were created twice for
    // the same phone number so their bills live under a single customer.
    try {
      const merged = await mergeDuplicateCustomers();
      if (merged > 0) void syncManager.flush();
    } catch {
      /* best-effort cleanup */
    }
    const storedLang = await getMeta<Lang>("lang");
    const existingSettings = await db.shop_settings.toCollection().first();
    const initialLang = storedLang ?? existingSettings?.default_lang ?? "en";
    setLangState(initialLang);
    if (existingSettings) setSettings(existingSettings);

    try {
      const { data } = await withTimeout(supabase.auth.getSession(), 6000);
      const authUser = data.session?.user;
      if (authUser) {
        await loadProfileFor(authUser.id, authUser.email ?? "");
      }
    } catch {
      /* offline: try cached session */
    }

    // Offline owner login has been removed. Clear any legacy session so the
    // app never opens the owner dashboard without a real owner sign-in.
    await db.meta.delete("offline_session");
    setLoading(false);
  }, [loadProfileFor]);

  useEffect(() => {
    void boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    syncManager.start();
    const unsub = syncManager.subscribe(setSync);

    const onOnline = () => {
      syncManager.setOnline(true);
      void syncManager.flush();
    };
    const onOffline = () => syncManager.setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") {
        setSession(null);
        setProfile(null);
      } else if (s?.user) {
        void loadProfileFor(s.user.id, s.user.email ?? "");
      }
    });

    return () => {
      unsub();
      syncManager.stop();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      sub.subscription.unsubscribe();
    };
  }, [loadProfileFor]);

  const applyStoreType = useCallback(async (userId: string, storeType: StoreType) => {
    const current = await db.shop_settings.get(userId);
    const next: ShopSettings = {
      ...(current ?? DEFAULT_SETTINGS),
      id: userId,
      owner_id: userId,
      store_type: storeType,
      updated_at: new Date().toISOString(),
    };
    await db.shop_settings.put(next);
    setSettings(next);
    try {
      await supabase.from("shop_settings").upsert(next);
    } catch {
      /* offline or column not migrated yet — keep local */
    }
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      try {
        const { data, error } = await withTimeout(
          Promise.resolve(supabase.auth.signInWithPassword({ email, password })),
        );
        if (error) return { error: error.message };
        if (data.user) {
          await clearLocalDatabase();
          const role = await loadProfileFor(data.user.id, data.user.email ?? "");
          if (role === "owner") {
            void syncManager.pullOwnerData(data.user.id);
          } else {
            void syncManager.pullCustomerData(data.user.id);
          }
        }
        return { error: null };
      } catch (e) {
        return { error: e instanceof Error ? e.message : "Network error" };
      }
    },
    [loadProfileFor],
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      phone: string,
      role: Role,
      storeType: StoreType = "general",
    ) => {
      try {
        const { data, error } = await withTimeout(
          Promise.resolve(
            supabase.auth.signUp({
              email,
              password,
              options: { data: { full_name: fullName, phone, role, store_type: storeType } },
            }),
          ),
        );
        if (error) return { error: error.message };

        // Supabase's anti-enumeration behavior: signing up with an email that
        // already exists returns a fake user with an empty identities array and
        // no session instead of an error. Reject it and never cache a profile.
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return { error: t("emailAlreadyRegistered") };
        }

        if (data.user) {
          // Persist the chosen role server-side first. The new account's profile
          // row is created by the DB trigger; if a session is already active we
          // also upsert so the role (owner/customer) is guaranteed to stick for
          // every future sign-in. When email confirmation is pending there is no
          // session, so the trigger's raw_user_meta_data.role is the source.
          if (data.session) {
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                const { error: upErr } = await withTimeout(
                  Promise.resolve(
                    supabase
                      .from("profiles")
                      .upsert(
                        { id: data.user.id, role, full_name: fullName, phone },
                        { onConflict: "id" },
                      ),
                  ),
                  7000,
                );
                if (!upErr) break;
              } catch {
                /* retry */
              }
              await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
            }
          }

          // Cache locally for instant/offline display.
          const prof: Profile = {
            id: data.user.id,
            role,
            full_name: fullName,
            phone,
            created_at: new Date().toISOString(),
          };
          await db.profiles.put(prof);

          if (data.session) {
            // Verify the role actually persisted on the server. If the write was
            // lost (e.g. RLS) retry once more; never leave an owner account
            // stuck on the customer page on future sign-ins.
            let serverRole = await loadProfileFor(data.user.id, email);
            if (serverRole !== role) {
              try {
                await supabase
                  .from("profiles")
                  .upsert(
                    { id: data.user.id, role, full_name: fullName, phone },
                    { onConflict: "id" },
                  );
              } catch {
                /* ignore */
              }
              serverRole = await loadProfileFor(data.user.id, email);
            }
            if (serverRole === "owner") {
              void syncManager.pullOwnerData(data.user.id);
            } else {
              void syncManager.pullCustomerData(data.user.id);
            }
          } else {
            // Confirmation pending — show the intended view until first sign-in.
            setProfile(prof);
            setSession({
              userId: data.user.id,
              email,
              role,
              full_name: fullName,
              offline: false,
            });
            if (role === "owner") {
              await loadSettingsFor(data.user.id, role);
            } else {
              void syncManager.pullCustomerData(data.user.id);
            }
          }
        }
        if (data.user && role === "owner") {
          await applyStoreType(data.user.id, storeType);
        }
        return { error: null };
      } catch (e) {
        return { error: e instanceof Error ? e.message : "Network error" };
      }
    },
    [loadProfileFor, applyStoreType, t],
  );

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      /* ignore */
    }
    await clearLocalDatabase();
    setSession(null);
    setProfile(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    try {
      const { error: rpcErr } = await withTimeout(
        Promise.resolve(supabase.rpc("delete_my_account")),
        10000,
      );
      if (rpcErr) {
        console.error("delete_my_account failed:", rpcErr.message);
        return { error: t("deleteAccountFailed") };
      }

      // Confirm the auth user is actually gone before wiping local data.
      const { data: userData, error: userErr } = await withTimeout(
        Promise.resolve(supabase.auth.getUser()),
        10000,
      );
      if (!userErr && userData?.user) {
        console.error("delete_my_account: auth user still exists after RPC");
        return { error: t("deleteAccountFailed") };
      }

      try {
        await supabase.auth.signOut();
      } catch {
        /* ignore */
      }
      try {
        await db.delete();
      } catch {
        /* ignore */
      }
      setSession(null);
      setProfile(null);
      window.location.replace("/");
      return { error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : t("deleteAccountFailed") };
    }
  }, [t]);

  const triggerSync = useCallback(() => {
    void syncManager.flush();
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      lang,
      setLang,
      theme,
      toggleTheme,
      t,
      settings,
      saveSettings,
      session,
      profile,
      loading,
      signIn,
      signUp,
       signOut,
       deleteAccount,
       sync,
       triggerSync,
       refreshSettings,
       fontsReady: true,
     }),
     [
       lang,
       setLang,
       theme,
       toggleTheme,
       t,
       settings,
       saveSettings,
       session,
       profile,
       loading,
       signIn,
       signUp,
       signOut,
       deleteAccount,
       sync,
      triggerSync,
      refreshSettings,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
