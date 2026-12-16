import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";

/**
 * Tipografia da Afterme.
 * - Geist: interface e textos (neutra, precisa, ótima em tamanhos pequenos).
 * - Instrument Serif: só em títulos de destaque do site comercial; dá o toque humano/editorial.
 * - Geist Mono: códigos, IDs e valores técnicos.
 * Carregadas apenas onde o design system é usado (hoje, só a página /design-system).
 */
export const geist = Geist({ subsets: ["latin"], variable: "--am-font-geist", display: "swap" });
export const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--am-font-geist-mono", display: "swap" });
export const instrumentSerif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--am-font-instrument", display: "swap" });

export const aftermeFontVariables = `${geist.variable} ${geistMono.variable} ${instrumentSerif.variable}`;
