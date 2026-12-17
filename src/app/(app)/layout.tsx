import type { Metadata } from "next";
import { DemoProvider } from "@/features/demo/demo-provider";
import { AppShell } from "@/components/shell/app-shell";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { AuthenticationError, OrganizationAccessError, requireOrganization } from "@/lib/auth/session";

// `absolute`: o layout raiz ainda usa o modelo "%s · CrewOS" (landing). O título por rota é aplicado pelo AppShell.
export const metadata: Metadata = { title: { absolute: "Afterme", template: "%s · Afterme" } };

export default async function ProductLayout({ children }: { children: React.ReactNode }) {
  if (isSupabaseConfigured()) {
    try { await requireOrganization(); }
    catch (error) {
      if (error instanceof AuthenticationError) redirect("/acesso");
      if (error instanceof OrganizationAccessError) redirect("/onboarding");
      throw error;
    }
  }
  return <DemoProvider><AppShell>{children}</AppShell></DemoProvider>;
}
