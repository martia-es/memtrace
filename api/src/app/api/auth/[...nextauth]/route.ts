import type { NextRequest } from "next/server";
import { limitAnonymous } from "@/adapters/inbound/http/rate-limit";
import { handlers } from "@/auth";

/**
 * Auth.js, con límite por IP (ADR-092) en lo que sirve para probar credenciales: los POST y la vuelta del proveedor.
 * La consulta de sesión, que el dashboard repite, no cuenta.
 */
export async function GET(request: NextRequest) {
  if (new URL(request.url).pathname.includes("/callback/")) {
    const limited = await limitAnonymous(request);
    if (limited) return limited;
  }
  return handlers.GET(request);
}

export async function POST(request: NextRequest) {
  return (await limitAnonymous(request)) ?? handlers.POST(request);
}
