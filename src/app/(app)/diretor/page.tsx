import { redirect } from "next/navigation";

/** Diretor saiu do produto (só dados de exemplo); volta quando houver orquestração real. */
export default function DirectorRedirect() {
  redirect("/chat");
}
