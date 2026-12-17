import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InteractiveUIPrototype } from "./prototype";

export const metadata: Metadata = {
  title: "Protótipo Interactive UI · Afterme",
  robots: { index: false, follow: false },
};

/**
 * Protótipo isolado da Afterme Interactive UI (docs/architecture/INTERACTIVE_UI.md).
 * Só em desenvolvimento, sem DemoProvider, sem backend e com dados ilustrativos.
 */
export default function InteractiveUIPrototypePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <InteractiveUIPrototype />;
}
