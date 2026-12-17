import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { MotionSystem } from "@/components/motion/motion-system";
import { aftermeFontVariables } from "@/design-system/fonts";
import { themeScript } from "@/lib/theme";
import "./globals.css";
import "@/components/layout/product-theme.css";
import "@/components/finance/ana-finance-workspace.css";

export const metadata: Metadata = { title: { default: "CrewOS", template: "%s · CrewOS" }, description: "O sistema operacional da força de trabalho digital." };
export const viewport: Viewport = { themeColor: "#0D0E0C", colorScheme: "light dark" };


export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR" className={aftermeFontVariables} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body>{children}<MotionSystem /><Toaster theme="system" position="top-right" toastOptions={{ className: "toast-custom" }} /></body></html>;
}
