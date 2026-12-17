import { redirect } from "next/navigation";

/** A área de Atendimento virou a conversa com a Sofia. */
export default function SupportRedirect() {
  redirect("/chat/sofia");
}
