import { redirect } from "next/navigation";

/** A Central de pendências saiu: decisões, falhas e conexões aparecem na conversa. Links antigos caem na geral. */
export default async function PendingRedirect({ searchParams }: { searchParams: Promise<{ revisar?: string | string[] }> }) {
  const { revisar } = await searchParams;
  if (typeof revisar === "string") redirect(`/chat/geral?revisar=${encodeURIComponent(revisar)}`);
  redirect("/chat/geral");
}
