import { redirect } from "next/navigation";

export default function AutonomyRedirect() {
  redirect("/configuracoes?tab=operacao");
}
