import type { BrandImage } from "./brand-assets";
/** Original institutional mascot assets; individual employees use geometric identities. */
export const ART_ASSETS = {
 teamOffice: { src: "/brand/mascot/hero.webp", width: 1536, height: 1024, alt: "O mascote escultórico da Afterme trabalha com um tablet em um ambiente de luz natural e formas curvas." },
 anaReview: { src: "/brand/mascot/tablet.webp", width: 900, height: 985, alt: "Mascote institucional da Afterme com tablet." },
 carlosQuotes: { src: "/brand/mascot/documents.webp", width: 900, height: 985, alt: "Mascote institucional organizando documentos." },
 juliaCampaign: { src: "/brand/mascot/thinking.webp", width: 900, height: 985, alt: "Mascote institucional em uma pausa para pensar." },
} satisfies Record<string, BrandImage>;
