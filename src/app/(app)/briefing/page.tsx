import { redirect } from "next/navigation";

/** Briefing saiu do produto (só dados de exemplo); volta como relatório na conversa. */
export default function BriefingRedirect() {
  redirect("/chat");
}
