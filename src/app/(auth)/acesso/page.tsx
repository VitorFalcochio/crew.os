import type { Metadata } from "next";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { loginOwnerWithPassword } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Acesso restrito", description: "Acesso protegido ao painel da Afterme." };

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const query = await searchParams;
  const nextPath = query.next?.startsWith("/") && !query.next.startsWith("//") ? query.next : "/central";
  return (
    <AuthFrame>
      <form action={loginOwnerWithPassword} className="auth-form">
        <h1 className="am-auth__title">Entre no painel</h1>
        <p className="am-auth__lead">Use a senha da empresa para acessar a operação e os funcionários digitais.</p>
        {query.error && <div className="am-auth__alert" data-tone="error" role="alert">{query.error}</div>}
        <input type="hidden" name="next" value={nextPath} />
        <div className="am-auth__field">
          <label className="am-auth__label" htmlFor="owner-password">Senha de acesso</label>
          <input className="am-auth__input" id="owner-password" name="password" type="password" minLength={8} maxLength={128} required autoComplete="current-password" autoFocus placeholder="Digite sua senha" />
        </div>
        <button type="submit" className="am-auth__submit">Entrar <ArrowRight size={18} aria-hidden="true" /></button>
      </form>
      <div className="am-auth__note"><ShieldCheck size={18} aria-hidden="true" /><p><strong>Sessão segura</strong>A senha é validada pelo Supabase e não fica armazenada nesta página.</p></div>
    </AuthFrame>
  );
}
