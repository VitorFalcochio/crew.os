"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { clearChatCache, invalidateChatAccount } from "./chat-cache";

/** Mounted across auth and product routes, including sign-outs from another tab. */
export function ChatSessionBoundary() {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (["/acesso", "/login", "/cadastro", "/recuperar", "/nova-senha", "/auth/callback"].includes(pathname)) clearChatCache();
  }, [pathname]);
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        clearChatCache();
        router.refresh();
      } else if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        invalidateChatAccount(session?.user.id ?? null);
        if (event === "SIGNED_IN") router.refresh();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router]);
  return null;
}
