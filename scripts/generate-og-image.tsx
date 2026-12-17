/**
 * Gera public/brand/og-afterme.png, a imagem de compartilhamento do site (1200×630).
 *
 * É um arquivo estático, e não a rota `opengraph-image` do Next, de propósito: o proxy de sessão
 * só deixa passar sem login as rotas públicas da autenticação, mas ignora arquivos .png. Assim a
 * imagem funciona para quem recebe o link sem mexer na autenticação.
 *
 * Uso: npx tsx scripts/generate-og-image.tsx
 * Só tipografia e monograma: os personagens entram quando a foto institucional da equipe chegar.
 */
import { writeFile } from "node:fs/promises";
import { ImageResponse } from "next/og";

const INK = "#1a1a18";
const EMBER = "#c2461a";

async function main() {
  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 80px", background: "#ffffff", color: INK }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {/* Monograma provisório do design system (AftermeMark), em escala 2×. */}
          <svg width="48" height="48" viewBox="0 0 24 24">
            <rect width="24" height="24" rx="7" fill={INK} />
            <path d="M15.6 16.4V11.3a3.6 3.6 0 1 0-1.05 2.55" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="18.6" cy="16.4" r="1.6" fill={EMBER} />
          </svg>
          <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: -1.5 }}>afterme</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 84, fontWeight: 600, letterSpacing: -3.5, lineHeight: 1.02 }}>Você pode parar.</div>
          <div style={{ fontSize: 84, fontWeight: 600, letterSpacing: -3.5, lineHeight: 1.02, color: "#9c3717" }}>O trabalho continua.</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#5a5a55" }}>
          <span>Funcionários digitais para a sua empresa</span>
          <span>Acesso antecipado</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
  await writeFile("public/brand/og-afterme.png", Buffer.from(await image.arrayBuffer()));
  console.log("public/brand/og-afterme.png gerado");
}

main();
