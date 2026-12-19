import type { Metadata } from "next";
import { DemoProvider } from "@/features/demo/demo-provider";
import { AppShell } from "@/components/shell/app-shell";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { AuthenticationError, OrganizationAccessError, requireOrganization } from "@/lib/auth/session";
import type { ChatPrincipal } from "@/features/conversation/chat-cache";

// `absolute`: o layout raiz ainda usa o modelo "%s · CrewOS" (landing). O título por rota é aplicado pelo AppShell.
export const metadata: Metadata = { title: { absolute: "Afterme", template: "%s · Afterme" } };

export default async function ProductLayout({ children }: { children: React.ReactNode }) {
  let principal: ChatPrincipal | undefined;
  if (isSupabaseConfigured()) {
    try {
      const { user, organizationId } = await requireOrganization();
      principal = { mode: "connected", userId: user.id, organizationId };
    }
    catch (error) {
      if (error instanceof AuthenticationError) redirect("/acesso");
      if (error instanceof OrganizationAccessError) redirect("/onboarding");
      throw error;
    }
  }
  return <DemoProvider key={principal ? `${principal.organizationId}:${principal.userId}` : "local"} principal={principal}><AppShell>{children}</AppShell></DemoProvider>;
}
