import { redirect } from "next/navigation";

/** Rotinas agora é uma seção de Configurações. */
export default function RoutinesRedirect() {
  redirect("/configuracoes?tab=rotinas");
}
