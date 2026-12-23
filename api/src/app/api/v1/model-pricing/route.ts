import { limitAnonymous } from "@/adapters/inbound/http/rate-limit";
import { getHandlers } from "@/dependency-container";

export const dynamic = "force-dynamic";

export const GET = async (request: Request) => (await limitAnonymous(request)) ?? getHandlers().modelPricing(request);
