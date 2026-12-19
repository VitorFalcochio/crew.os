import { notFound } from "next/navigation";
import { SolutionPage } from "@/components/landing/solution-pages";
import { findSolution, SOLUTIONS } from "@/features/landing/solutions";
import { solutionHref } from "@/features/landing/solution-links";
import { solutionMetadata } from "@/features/landing/solution-metadata";

type Props = { params: Promise<{ segmento: string }> };
export const dynamicParams = false;
export function generateStaticParams() { return SOLUTIONS.map((solution) => ({ segmento: solution.slug })); }

export async function generateMetadata({ params }: Props) {
  const solution = findSolution((await params).segmento);
  if (!solution) notFound();
  return solutionMetadata(solution.seoTitle, solution.description, solutionHref(solution.slug));
}

export default async function Page({ params }: Props) {
  const solution = findSolution((await params).segmento);
  if (!solution) notFound();
  return <SolutionPage solution={solution} />;
}
