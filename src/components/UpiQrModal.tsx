import { useMemo } from "react";
import { QRCodeSVG } from "qrcode.react";
import { X, Copy, Check, MessageCircle } from "lucide-react";
import { useApp } from "../context/AppContext";
import { buildUpiRequest, upiUri, whatsappUrl } from "../lib/receipt";
import { money } from "../lib/utils";
import { Button, Sheet, useToast } from "./ui";

export function UpiQrModal({
  open,
  onClose,
  amount,
  title,
  items,
  phone,
}: {
  open: boolean;
  onClose: () => void;
  amount: number;
  title?: string;
  items?: Array<{ name: string; label?: string; qty: number }>;
  phone?: string | null;
}) {
  const { settings, t } = useApp();
  const { push } = useToast();
  const uri = useMemo(() => upiUri(settings, amount), [settings, amount]);

  return (
    <Sheet open={open} onClose={onClose} title={title ?? t("upiQr")}>
      <div className="flex flex-col items-center pb-2">
        <p className="text-[12.5px] font-medium text-muted">{t("scanToPay")}</p>
        <p className="mt-1 text-[30px] font-extrabold tracking-tight text-ink tnum">
          {money(amount)}
        </p>

        <div className="mt-5 rounded-3xl border border-hair bg-white p-4">
          <QRCodeSVG value={uri} size={188} level="M" marginSize={0} fgColor="#0F172A" />
        </div>

        <p className="mt-4 text-[13px] font-semibold text-ink">{settings.shop_name}</p>
        <p className="text-[12px] text-muted tnum">{settings.upi_id}</p>
        <p className="mt-3 rounded-full bg-mint-soft px-3 py-1.5 text-[11.5px] font-medium text-brand-dark">
          {t("scanQr")}
        </p>

        <div className="mt-5 flex w-full gap-2">
          <Button
            variant="outline"
            full
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(uri);
                push(t("copied"));
              } catch {
                push(uri, "info");
              }
            }}
          >
            <Copy className="h-4 w-4" /> {t("copy")}
          </Button>
          <Button full onClick={() => window.open(uri, "_blank")}>
            <Check className="h-4 w-4" /> {t("openUpiApp")}
          </Button>
        </div>

        {phone && (
          <Button
            variant="soft"
            full
            className="mt-2"
            onClick={() => {
              const text = buildUpiRequest(settings, items ?? [], amount);
              window.open(whatsappUrl(phone, text), "_blank");
            }}
          >
            <MessageCircle className="h-4 w-4" /> {t("shareWhatsApp")}
          </Button>
        )}

        <button
          onClick={onClose}
          className="mt-3 flex items-center gap-1 text-[12px] font-medium text-muted"
        >
          <X className="h-3.5 w-3.5" /> {t("close")}
        </button>
      </div>
    </Sheet>
  );
}
