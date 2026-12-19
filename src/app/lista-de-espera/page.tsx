import type { Metadata } from "next";
import { Check } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { WaitlistForm } from "./waitlist-form";

export const metadata: Metadata = { title: "Lista de espera", description: "Entre na lista de acesso antecipado da Afterme e acompanhe a chegada da sua futura equipe digital." };

const PERKS = ["Prioridade nos primeiros acessos", "Bastidores do desenvolvimento", "Convites para testar novas competências"];

function Pitch() {
  return (
    <div className="am-auth__pitch">
      <p className="am-auth__eyebrow">Acesso antecipado</p>
      <h1>Sua próxima equipe <span>começa aqui.</span></h1>
      <p>A Afterme está em desenvolvimento. Entre na lista e acompanhe cada funcionário digital chegar, com você no controle das decisões importantes.</p>
      <ul className="am-auth__proofs">{PERKS.map((perk) => <li key={perk}><Check size={16} aria-hidden="true" />{perk}</li>)}</ul>
    </div>
  );
}

export default function WaitlistPage() {
  return (
    <AuthFrame panel={<Pitch />}>
      <WaitlistForm />
    </AuthFrame>
  );
}
