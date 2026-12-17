import { redirect } from "next/navigation";

/**
 * Antiga visão geral. A entrada da área autenticada agora é a experiência Chat First.
 * Login, cadastro e callbacks continuam apontando para /central e chegam aqui, sem
 * alteração na autenticação. O que a visão geral mostrava vive em /chat (delegar),
 * /pendencias (decisões e falhas) e no painel de contexto de cada funcionário.
 */
export default function CentralRedirect() {
  redirect("/chat");
}
