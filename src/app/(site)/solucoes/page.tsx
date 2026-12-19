import { SolutionsIndex } from "@/components/landing/solution-pages";
import { solutionMetadata } from "@/features/landing/solution-metadata";

export const metadata = solutionMetadata("Soluções para a sua empresa", "Explore as soluções da Afterme para financeiro, compras, atendimento, marketing, vendas e fiscal. Conheça a equipe digital e participe do acesso antecipado.", "/solucoes");

export default function Page() { return <SolutionsIndex />; }
