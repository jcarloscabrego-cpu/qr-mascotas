import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

// La página pública /p/... no necesita sesión: no pasa por aquí.
export const config = {
  matcher: ["/admin/:path*", "/login"],
};
