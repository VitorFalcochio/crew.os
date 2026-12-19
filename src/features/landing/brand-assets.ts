import { ART_ASSETS } from "./art-assets";

export interface BrandImage {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export const BRAND_ASSETS: {
  
  teamGroup?: BrandImage;
  
  teamGroupClosing?: BrandImage;
  
  teamOffice?: BrandImage;
  
  lucasArmsCrossed?: BrandImage;
  sofiaTablet?: BrandImage;
} = {
  teamOffice: ART_ASSETS.teamOffice,
  lucasArmsCrossed: { src: "/brand/mascot/neutral.webp", width: 900, height: 985, alt: "Mascote institucional da Afterme." },
  sofiaTablet: { src: "/brand/mascot/complete.webp", width: 900, height: 822, alt: "Mascote institucional apresentando uma entrega." },
  teamGroup: ART_ASSETS.teamOffice,
};
