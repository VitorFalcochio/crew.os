import { redirect } from "next/navigation";

/** A equipe está na barra lateral; o perfil de cada funcionário continua em /equipe/[id]. */
export default function TeamRedirect() {
  redirect("/chat");
}
