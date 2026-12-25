import { useState } from "react";
import { useApp } from "./context/AppContext";
import { Header, OfflineBanner } from "./components/Header";
import { BottomNav, CustomerTabs, type Tab } from "./components/BottomNav";
import { SidePanel, type PanelDest } from "./components/SidePanel";
import { ToastProvider } from "./components/ui";
import AuthScreen from "./components/AuthScreen";
import BillScreen from "./screens/BillScreen";
import StockScreen from "./screens/StockScreen";
import CustomersScreen from "./screens/CustomersScreen";
import SalesScreen, { type SalesTab } from "./screens/SalesScreen";
import CustomerView from "./screens/CustomerView";
import ExportScreen from "./screens/ExportScreen";
import ShopSettingsScreen from "./screens/ShopSettingsScreen";
import HelpScreen from "./screens/HelpScreen";
import { Store } from "lucide-react";

type Overlay = "export" | "help" | "settings" | null;

function Shell() {
  const { loading, session, t } = useApp();
  const [tab, setTab] = useState<Tab>("bill");
  const [salesTab, setSalesTab] = useState<SalesTab>("history");
  const [customerTab, setCustomerTab] = useState<"bills" | "account">("bills");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-surface">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white animate-pulse-soft">
          <Store className="h-7 w-7" />
        </div>
        <p className="text-[13px] font-medium text-muted">{t("loading")}</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-surface">
        <AuthScreen />
      </div>
    );
  }

  if (session.role === "customer") {
    function navigate(dest: PanelDest) {
      if (dest === "help") {
        setOverlay("help");
        return;
      }
      setOverlay(null);
      setCustomerTab("bills");
    }

    return (
      <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-band">
        <Header onOpenPanel={() => setPanelOpen(true)} />
        <OfflineBanner />
        <main className="pb-[96px]">
          <div key={overlay ?? customerTab} className="animate-fade-up">
            {overlay === "help" ? (
              <HelpScreen onBack={() => setOverlay(null)} />
            ) : (
              <CustomerView tab={customerTab} />
            )}
          </div>
        </main>
        <CustomerTabs
          active={customerTab}
          onChange={(next) => {
            setOverlay(null);
            setCustomerTab(next);
          }}
        />
        <SidePanel
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
          role="customer"
          onNavigate={navigate}
        />
        <SyncHidden />
      </div>
    );
  }

  function navigate(dest: PanelDest) {
    if (dest === "export" || dest === "help" || dest === "settings") {
      setOverlay(dest);
      return;
    }
    setOverlay(null);
    if (dest === "profit") {
      setTab("sales");
      setSalesTab("profit");
      return;
    }
    setTab(dest);
    if (dest === "sales") setSalesTab("history");
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-band">
      <Header onOpenPanel={() => setPanelOpen(true)} />
      <OfflineBanner />
      <main className="pb-[96px]">
        {overlay === "settings" ? (
          <div className="animate-fade-up">
            <ShopSettingsScreen onBack={() => setOverlay(null)} />
          </div>
        ) : overlay === "export" ? (
          <div className="animate-fade-up">
            <ExportScreen onBack={() => setOverlay(null)} />
          </div>
        ) : overlay === "help" ? (
          <div className="animate-fade-up">
            <HelpScreen onBack={() => setOverlay(null)} />
          </div>
        ) : (
          <div key={tab} className="animate-fade-up">
            {tab === "bill" && <BillScreen />}
            {tab === "stock" && <StockScreen />}
            {tab === "customers" && <CustomersScreen />}
            {tab === "sales" && <SalesScreen tab={salesTab} onTabChange={setSalesTab} />}
          </div>
        )}
      </main>
      <BottomNav
        active={tab}
        onChange={(next) => {
          setOverlay(null);
          setTab(next);
        }}
      />
      <SidePanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        role="owner"
        onNavigate={navigate}
      />
      <SyncHidden />
    </div>
  );
}

function SyncHidden() {
  const { sync } = useApp();
  return <span className="sr-only">{sync.pending}</span>;
}

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  );
}
