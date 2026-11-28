import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";

const intlProxy = createMiddleware(routing);

/**
 * Next 16 renamed `middleware.ts` to `proxy.ts`.
 * Locale routing is handled here; authentication is enforced in the
 * protected route group's server layout.
 */
export function proxy(request: NextRequest) {
  return intlProxy(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
