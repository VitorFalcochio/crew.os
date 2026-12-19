"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";

const AREAS = ["Gestão / Direção", "Financeiro", "Compras", "Atendimento", "Comercial", "Marketing", "Tecnologia", "Outra"];

export function WaitlistForm() {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string }>();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setStatus(undefined);
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      // `source` é o identificador histórico da origem dos cadastros; mantido para não quebrar os filtros do painel.
      const response = await fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: values.name, email: values.email, company: values.company || "", role: values.role || "", source: "site-crewos", website: values.website || "" }) });
      const result = await response.json() as { created?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível concluir o cadastro.");
      form.reset();
      setStatus({ type: "success", message: result.created === false ? "Seu cadastro já estava na lista e foi atualizado." : "Cadastro confirmado! Você está na lista de acesso antecipado da Afterme." });
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "Não foi possível concluir o cadastro." });
    } finally { setPending(false); }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <div>
        <p className="am-auth__eyebrow am-auth__kicker">Lista de espera</p>
        <h2>Entre na lista</h2>
      </div>
      <p>Avisamos por e-mail quando abrirmos os próximos acessos.</p>
      <div className="am-auth__honeypot" aria-hidden="true"><label htmlFor="website">Site</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
      <label className="am-auth__field"><span>Seu nome</span><input className="am-auth__input" name="name" required minLength={2} maxLength={100} autoComplete="name" placeholder="Como podemos te chamar?" /></label>
      <label className="am-auth__field"><span>Melhor e-mail</span><input className="am-auth__input" name="email" required type="email" maxLength={254} autoComplete="email" placeholder="voce@empresa.com" /></label>
      <div className="am-auth__row">
        <label className="am-auth__field"><span>Empresa <small>opcional</small></span><input className="am-auth__input" name="company" maxLength={120} autoComplete="organization" placeholder="Sua empresa" /></label>
        <label className="am-auth__field"><span>Sua área <small>opcional</small></span><select className="am-auth__input" name="role" defaultValue=""><option value="">Selecione</option>{AREAS.map((area) => <option key={area}>{area}</option>)}</select></label>
      </div>
      <label className="am-auth__check"><input type="checkbox" required /><span>Quero receber novidades e convites da Afterme.</span></label>
      <button type="submit" className="am-auth__submit" disabled={pending}>{pending ? "Confirmando..." : "Quero entrar na lista"} <ArrowRight size={18} aria-hidden="true" /></button>
      {status && (
        <div className="am-auth__alert" data-tone={status.type} role="status">
          {status.type === "success" ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}
          {status.message}
        </div>
      )}
      <p className="am-auth__footnote">Sem spam. Seus dados só serão usados para comunicações da Afterme.</p>
    </form>
  );
}
