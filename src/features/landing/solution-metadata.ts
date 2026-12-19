import type { Metadata } from "next";

export function solutionMetadata(title: string, description: string, path: string): Metadata {
  const fullTitle = `${title} · Afterme`;
  const image = { url: "/brand/og-afterme.png", width: 1200, height: 630, alt: fullTitle };
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
    title: { absolute: fullTitle }, description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "pt_BR", siteName: "Afterme", title: fullTitle, description, url: path, images: [image] },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [image] },
  };
}
