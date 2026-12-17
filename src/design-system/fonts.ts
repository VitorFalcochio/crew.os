import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";

/**
 * Tipografia da Afterme.
 * - Geist: interface e textos (neutra, precisa, ótima em tamanhos pequenos).
 * - Instrument Serif: só em títulos de destaque do site comercial; dá o toque humano/editorial.
 * - Geist Mono: códigos, IDs e valores técnicos.
 * Carregadas no layout raiz: Geist é a fonte de todo o produto; as outras só são baixadas quando usadas.
 */
export const geist = Geist({ subsets: ["latin"], variable: "--am-font-geist", display: "swap" });
export const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--am-font-geist-mono", display: "swap", preload: false });
export const instrumentSerif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--am-font-instrument", display: "swap", preload: false });

export const aftermeFontVariables = `${geist.variable} ${geistMono.variable} ${instrumentSerif.variable}`;
