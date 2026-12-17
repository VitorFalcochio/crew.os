import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatFirstPrototype, type PrototypeView } from "./prototype";

export const metadata: Metadata = {
  title: "Protótipo Chat First · Afterme",
  robots: { index: false, follow: false },
};

const VIEWS: PrototypeView[] = ["nova", "conversa", "pendencias"];

/**
 * Protótipo visual isolado da experiência Chat First (docs/design/CHAT_FIRST_STRATEGY.md).
 * Só em desenvolvimento, sem DemoProvider, sem chamadas ao backend e com dados ilustrativos.
 * `?tela=nova|conversa|pendencias` e `?contexto=0|1` abrem um estado específico (capturas).
 */
export default async function ChatFirstPrototypePage({ searchParams }: { searchParams: Promise<{ tela?: string; contexto?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const query = await searchParams;
  const view = VIEWS.includes(query.tela as PrototypeView) ? (query.tela as PrototypeView) : "nova";
  return <ChatFirstPrototype initialView={view} initialPanel={query.contexto !== "0"} />;
}
