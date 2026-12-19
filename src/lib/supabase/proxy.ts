import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, isDemoModeAllowed, isSupabaseConfigured } from "./config";
import { DEV_ACCESS_COOKIE, isDevAccessEnabled, isValidDevAccessCookie } from "@/lib/auth/dev-access";

const publicRoutes = ["/acesso", "/lista-de-espera", "/login", "/cadastro", "/recuperar", "/nova-senha", "/termos", "/privacidade", "/auth/callback", "/api/internal/", "/api/webhooks/"];
// Páginas comerciais públicas; não libera rotas da aplicação ou da API.
const isSolutionPath = (path: string) => path === "/solucoes" || path.startsWith("/solucoes/");

const isPublicPath = (path: string) => path === "/" || isSolutionPath(path) || publicRoutes.some((route) => path.startsWith(route)) || path.startsWith("/_next") || path.includes(".");

async function guardDevAccess(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const authenticated = await isValidDevAccessCookie(request.cookies.get(DEV_ACCESS_COOKIE)?.value);
  if (authenticated && path === "/acesso") return NextResponse.redirect(new URL("/central", request.url));
  if (authenticated || isPublicPath(path)) return NextResponse.next({ request });
  if (path.startsWith("/api/")) return NextResponse.json({ error: "Autenticação necessária" }, { status: 401 });
  const target = request.nextUrl.clone();
  target.pathname = "/acesso";
  target.search = "";
  target.searchParams.set("next", path);
  return NextResponse.redirect(target);
}

export async function updateSession(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    if (request.nextUrl.pathname === "/api/waitlist" && ["POST", "OPTIONS"].includes(request.method)) return NextResponse.next({ request });
    // Acesso local (AFTERME_ACCESS_PASSWORD): as rotas do produto exigem o cookie gravado pelo /acesso.
    if (isDevAccessEnabled()) return guardDevAccess(request);
    if (isDemoModeAllowed()) return NextResponse.next({ request });

    const path = request.nextUrl.pathname;
    if (path === "/" || isSolutionPath(path) || path === "/acesso" || path.startsWith("/lista-de-espera") || path === "/termos" || path === "/privacidade" || path.startsWith("/_next") || path.includes(".")) {
      return NextResponse.next({ request });
    }

    if (path.startsWith("/api/")) {
      return NextResponse.json({ error: "CrewOS não configurado para operação" }, { status: 503 });
    }

    return new NextResponse("CrewOS não configurado para operação. Configure o Supabase ou autorize explicitamente o modo demo.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseConfig();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const authenticated = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublicWaitlistSubmission = path === "/api/waitlist" && ["POST", "OPTIONS"].includes(request.method);
  const isPublic = path === "/" || isSolutionPath(path) || isPublicWaitlistSubmission || publicRoutes.some((route) => path.startsWith(route));
  const isProtected = !isPublic && !path.startsWith("/_next") && !path.includes(".");
  if (!authenticated && isProtected) {
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Autenticação necessária" }, { status: 401 });
    const target = request.nextUrl.clone();
    target.pathname = "/acesso";
    target.searchParams.set("next", path);
    return NextResponse.redirect(target);
  }
  if (authenticated && ["/acesso", "/login", "/cadastro"].includes(path)) return NextResponse.redirect(new URL("/central", request.url));
  return response;
}
