import Image from "next/image";
import { Building2, Plug, Users, Webhook } from "lucide-react";

const LOGOS: Record<string, string> = {
  whatsapp: "whatsapp.svg",
  "google-drive": "google-drive.svg",
  drive: "google-drive.svg",
  gmail: "gmail.svg",
  "google-calendar": "google-calendar.svg",
  calendar: "google-calendar.svg",
  "conta-azul": "conta-azul-simbolo.webp",
  omie: "omie.png",
  asaas: "asaas.ico",
  hubspot: "hubspot.svg",
  n8n: "n8n.svg",
};

/** Decorative marks: the adjacent integration name provides the accessible label. */
export function IntegrationLogo({ provider, id }: { provider?: string; id: string }) {
  const key = provider || id;

  if (key === "google-workspace") {
    return <span className="am-settings__logo-pair">
      <Image src="/brand/integrations/gmail.svg" alt="" width={20} height={20} />
      <Image src="/brand/integrations/google-calendar.svg" alt="" width={20} height={20} />
    </span>;
  }

  const logo = LOGOS[key];
  if (logo) return <Image src={`/brand/integrations/${logo}`} alt="" width={26} height={26} unoptimized className="am-settings__logo" />;

  const Icon = key === "erp" ? Building2 : key === "crm" ? Users : key === "webhook" ? Webhook : Plug;
  const color = key === "erp" ? "#2563eb" : key === "crm" ? "#7c3aed" : undefined;
  return <Icon size={24} strokeWidth={1.8} style={{ color }} />;
}
