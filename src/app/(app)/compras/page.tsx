import { redirect } from "next/navigation";

/** A área de Compras virou a conversa com o Carlos. */
export default function PurchasingRedirect() {
  redirect("/chat/carlos");
}
