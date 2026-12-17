import { redirect } from "next/navigation";

/** Rota antiga do catálogo: preservada como redirecionamento. */
export default function StoreRedirect() {
  redirect("/catalogo");
}
