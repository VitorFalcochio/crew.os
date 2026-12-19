import { AuthFrame } from "@/components/auth/auth-frame";

/** Login, cadastro e senha: formulário à esquerda, a equipe à direita (visual Afterme). */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return <AuthFrame>{children}</AuthFrame>;
}
