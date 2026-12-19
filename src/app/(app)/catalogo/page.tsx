import { redirect } from "next/navigation";

/** Contratação encerrada em 2026-12-18: todos os funcionários já estão na equipe. Links antigos caem na conversa. */
export default function CatalogRedirect() {
  redirect("/chat");
}
