"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, X } from "lucide-react";
import { IconButton } from "@/design-system/components/button";
import { StatusBadge } from "@/design-system/components/badge";
import { CharacterPortrait } from "@/design-system/components/character";
import { REQUIREMENT_LABEL, isReady, missingRequirement, skillsFor, type ChatCapabilities } from "@/features/skills/registry";
import { employeeWorkspace } from "@/features/shell/navigation";
import type { Activity, Employee, Task } from "@/types/domain";

const FINISHED: Task["status"][] = ["concluída", "cancelada"];

/**
 * Painel de contexto do funcionário (fechado por padrão). Só dados reais: habilidades do
 * registro com o estado do servidor agora, tarefas e atividades do estado atual, e os caminhos para as páginas
 * que continuam existindo (área de trabalho do departamento, perfil completo, configurações).
 */
export function ContextPanel({ employee, tasks, activities, capabilities, onClose }: { employee: Employee; tasks: Task[]; activities: Activity[]; capabilities: ChatCapabilities; onClose: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const skills = skillsFor(employee);
  const groups = [
    { title: "Funcionam agora", items: skills.filter((skill) => isReady(skill, capabilities)).map((skill) => ({ skill, note: skill.description })) },
    { title: "Precisam de configuração", items: skills.filter((skill) => skill.stage === "active" && !isReady(skill, capabilities)).map((skill) => ({ skill, note: REQUIREMENT_LABEL[missingRequirement(skill, capabilities)!] })) },
    { title: "Dependem de novas integrações", items: skills.filter((skill) => skill.stage === "planned").map((skill) => ({ skill, note: skill.missing ?? "" })) },
  ].filter((group) => group.items.length > 0);
  const active = tasks.filter((task) => task.employeeId === employee.id && !FINISHED.includes(task.status)).slice(0, 6);
  const recent = activities.filter((activity) => activity.employeeId === employee.id).slice(0, 5);
  const workspace = employeeWorkspace(employee);

  useEffect(() => { headingRef.current?.focus(); }, []);

  return (
    <aside
      className="am-chat-context" id="am-chat-context" aria-labelledby="am-chat-context-title"
      onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
    >
      <header className="am-chat-context__head">
        <h2 id="am-chat-context-title" ref={headingRef} tabIndex={-1}>Contexto</h2>
        <IconButton size="sm" label="Fechar contexto" icon={<X size={15} />} onClick={onClose} />
      </header>

      <div className="am-chat-context__who">
        <CharacterPortrait name={employee.name} size="xl" pose="portrait" employeeStatus={employee.status} />
        <div><strong>{employee.name}</strong><span>{employee.role}</span><StatusBadge status={employee.status} /></div>
      </div>

      <section className="am-chat-context__section" aria-labelledby="ctx-habilidades">
        <h3 id="ctx-habilidades">Habilidades na conversa</h3>
        {groups.length === 0 && <p className="am-chat-context__hint">Nenhuma habilidade registrada.</p>}
        {groups.map((group, index) => (
          <details key={group.title} open={index === 0}>
            <summary>{group.title} <span>{group.items.length}</span></summary>
            <ul>{group.items.map(({ skill, note }) => <li key={skill.id}>{skill.title}<small>{note}</small></li>)}</ul>
          </details>
        ))}
      </section>

      <section className="am-chat-context__section" aria-labelledby="ctx-andamento">
        <h3 id="ctx-andamento">Em andamento</h3>
        {active.length === 0 ? <p className="am-chat-context__hint">Nenhuma tarefa em andamento.</p> : (
          <ul className="am-chat-context__list">
            {active.map((task) => <li key={task.id}><span>{task.title}</span><StatusBadge status={task.status} /></li>)}
          </ul>
        )}
      </section>

      <section className="am-chat-context__section" aria-labelledby="ctx-atividades">
        <h3 id="ctx-atividades">Atividades recentes</h3>
        {recent.length === 0 ? <p className="am-chat-context__hint">Nenhuma atividade registrada.</p> : (
          <ul className="am-chat-context__list">
            {recent.map((activity) => <li key={activity.id}><span>{activity.title}<small>{activity.description}</small></span></li>)}
          </ul>
        )}
      </section>

      <section className="am-chat-context__section am-chat-context__links" aria-labelledby="ctx-abrir">
        <h3 id="ctx-abrir">Abrir</h3>
        {workspace && <Link href={workspace}>Área de trabalho · {employee.department} <ArrowUpRight size={13} aria-hidden="true" /></Link>}
        <Link href={`/equipe/${encodeURIComponent(employee.id)}`}>Perfil completo, memória e ferramentas <ArrowUpRight size={13} aria-hidden="true" /></Link>
        <Link href="/configuracoes?tab=operacao">Autonomia e permissões <ArrowUpRight size={13} aria-hidden="true" /></Link>
        <Link href="/configuracoes?tab=rotinas">Rotinas <ArrowUpRight size={13} aria-hidden="true" /></Link>
      </section>
    </aside>
  );
}
