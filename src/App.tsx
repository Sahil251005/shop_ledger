import { useState } from "react";
import { useApp } from "./context/AppContext";
import { Header, OfflineBanner } from "./components/Header";
import { BottomNav, CustomerTabs, type Tab } from "./components/BottomNav";
import { ToastProvider } from "./components/ui";
import AuthScreen from "./components/AuthScreen";
import BillScreen from "./screens/BillScreen";
import StockScreen from "./screens/StockScreen";
import CustomersScreen from "./screens/CustomersScreen";
import SalesScreen from "./screens/SalesScreen";
import CustomerView from "./screens/CustomerView";
import { Store } from "lucide-react";

function Shell() {
  const { loading, session, t } = useApp();
  const [tab, setTab] = useState<Tab>("bill");
  const [customerTab, setCustomerTab] = useState<"bills" | "account">("bills");

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-white">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white animate-pulse-soft">
          <Store className="h-7 w-7" />
        </div>
        <p className="text-[13px] font-medium text-muted">{t("loading")}</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-white">
        <AuthScreen />
      </div>
    );
  }

  if (session.role === "customer") {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-band">
        <Header />
        <OfflineBanner />
        <main className="pb-[76px]">
          <CustomerView tab={customerTab} />
        </main>
        <CustomerTabs active={customerTab} onChange={setCustomerTab} />
        <SyncHidden />
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-band">
      <Header />
      <OfflineBanner />
      <main className="pb-[76px]">
        <div key={tab} className="animate-fade-up">
          {tab === "bill" && <BillScreen />}
          {tab === "stock" && <StockScreen />}
          {tab === "customers" && <CustomersScreen />}
          {tab === "sales" && <SalesScreen />}
        </div>
      </main>
      <BottomNav active={tab} onChange={setTab} />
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
