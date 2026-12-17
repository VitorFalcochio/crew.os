import { redirect } from "next/navigation";

/** A área Comercial virou a conversa com o Lucas. */
export default function SalesRedirect() {
  redirect("/chat/lucas");
}
