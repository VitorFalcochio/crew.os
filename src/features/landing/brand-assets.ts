/**
 * Imagens institucionais do site. Os arquivos são entregues pelo fundador; nada é gerado aqui.
 *
 * Para usar uma imagem nova: coloque o WebP em `public/brand/` e registre-o abaixo com as dimensões
 * reais (elas reservam o espaço e evitam layout shift). Enquanto um item estiver ausente, o site
 * mostra uma composição com as artes individuais já entregues e espaços reservados identificados.
 *
 * Retratos e poses de cada personagem ficam no registro do design system
 * (`AFTERME_CHARACTERS` em src/design-system/components/character.tsx).
 */
export interface BrandImage {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export const BRAND_ASSETS: {
  /** Foto institucional com os seis personagens oficiais (hero). Sugestão: public/brand/equipe.webp, ~2400 px de largura. */
  teamGroup?: BrandImage;
  /** Variação da equipe para o convite final. Sem ela, o convite reaproveita `teamGroup`. */
  teamGroupClosing?: BrandImage;
} = {
  // family.png entregue pelo fundador, só convertida para WebP (fundo transparente preservado).
  teamGroup: {
    src: "/brand/equipe.webp",
    width: 1344,
    height: 756,
    alt: "A equipe da Afterme, da esquerda para a direita: Sofia, do atendimento; Lucas, do comercial; Ana, do financeiro; Carlos, de compras; Júlia, do marketing; e Marta, do fiscal e tributário.",
  },
};
