import { Geist, Manrope, IBM_Plex_Mono } from "next/font/google";
export const geist = Geist({ subsets: ["latin"], variable: "--am-font-geist", display: "swap" });
export const manrope = Manrope({ subsets: ["latin"], variable: "--am-font-manrope", display: "swap" });
export const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--am-font-plex", display: "swap", preload: false });
export const aftermeFontVariables =   `${geist.variable} ${manrope.variable} ${plexMono.variable}`;
