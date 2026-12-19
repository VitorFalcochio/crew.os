import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { MotionSystem } from "@/components/motion/motion-system";
import { aftermeFontVariables } from "@/design-system/fonts";
import { themeScript } from "@/lib/theme";
import { ChatSessionBoundary } from "@/features/conversation/chat-session-boundary";
import "./globals.css";
import "@/components/layout/product-theme.css";
import "@/components/finance/ana-finance-workspace.css";

export const metadata: Metadata = { icons: { icon: "/icon.svg", apple: "/brand/afterme-app-icon.png" }, title: { default: "Afterme", template: "%s · Afterme" }, description: "Funcionários digitais com inteligência artificial para a sua empresa." };
export const viewport: Viewport = { themeColor: "#F5F3ED", colorScheme: "light dark" };


export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR" className={aftermeFontVariables} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body>{children}<ChatSessionBoundary /><MotionSystem /><Toaster theme="system" position="top-right" toastOptions={{ className: "toast-custom" }} /></body></html>;
}
