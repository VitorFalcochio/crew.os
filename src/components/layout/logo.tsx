import { Logo as BrandLogo, AftermeMark } from "@/design-system/components/identity";
export function Logo({ iconOnly = false }: { iconOnly?: boolean }) { return iconOnly ? <AftermeMark size={32} title="Afterme" /> : <BrandLogo />; }
