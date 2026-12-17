"use client";

import { useState } from "react";
import Link from "next/link";
import { useDemo } from "@/features/demo/demo-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { currency } from "@/lib/utils";
import { chatHref } from "@/features/shell/navigation";

const categories = ["Recomendados", "Financeiro", "Comercial", "Atendimento", "Marketing", "Construção civil"] as const;
type Category = typeof categories[number];

/** Catálogo de funcionários (antes /store, que redireciona para cá). */
export default function CatalogPage() {
  const { employees, hireEmployee } = useDemo();
  const [category, setCategory] = useState<Category>("Recomendados");
  const displayed = category === "Recomendados" ? employees : category === "Construção civil" ? employees.filter((employee) => ["ana", "carlos", "fiscal"].includes(employee.id)) : employees.filter((employee) => employee.department === category);
  return <><PageHeader eyebrow="Catálogo" title="Contrate um funcionário digital" description="Funcionários digitais preparados para funções e segmentos específicos. Adicione, configure permissões e comece a delegar." />
    <div className="filters">{categories.map((item) => <button key={item} className={`filter ${category === item ? "active" : ""}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
    {displayed.length ? <section className="employee-grid">{displayed.map((employee) => <article className="card store-card" key={employee.id}><div className="employee-top"><Avatar initials={employee.initials} color={employee.color} size="lg" /><div className="employee-title"><h3>{employee.name} · {employee.role}</h3><p>{employee.department} · {employee.level}</p></div></div><p className="description">{employee.description}</p><div className="skill-list" style={{ marginBottom: 16 }}>{employee.skills.slice(0, 3).map((skill) => <span className="skill" key={skill}>{skill}</span>)}</div><div className="store-card-footer"><div className="price"><strong>{currency(employee.monthlyPrice)}</strong><small> / mês</small></div>{employee.hired ? <Link href={chatHref(employee)} className="button button-secondary button-sm">Conversar com {employee.name}</Link> : <Button size="sm" onClick={() => hireEmployee(employee.id)}>Adicionar à equipe</Button>}</div></article>)}</section> : <article className="card"><EmptyState title="Nenhum especialista nesta categoria" description="Novos funcionários digitais serão adicionados em breve." /></article>}
  </>;
}
