import { z } from "zod";
import { ValidationError } from "@/domain/errors";

export const createOrganizationBody = z.object({ name: z.string().trim().min(1).max(200) });

export const createExperimentBody = z.object({
  name: z.string().trim().min(1).max(200),
  serviceName: z.string().trim().min(1).max(200),
  /** ficha del agente (ADR-054): todo opcional; el dueño es quien lo crea */
  description: z.string().trim().max(2000).default(""),
});

export const addMemberBody = z.object({
  email: z.string().trim().email(),
  role: z.string().trim().min(1).max(64),
});

export const identityClaimBody = z.object({ groupsClaim: z.string().trim().min(1).max(200) });

export const mappingBody = z.object({
  externalGroup: z.string().trim().min(1).max(500),
  experimentId: z.string().uuid().nullable(),
  role: z.string().trim().min(1).max(64),
});

export const createPartnershipBody = z.object({ partnerOrganizationId: z.string().uuid() });

export const partnerGrantBody = z.object({
  email: z.string().trim().email(),
  role: z.string().trim().min(1).max(64),
  /** null = todos los experimentos de la organización */
  experimentId: z.string().uuid().nullable().default(null),
});

export const addOrgAdminBody = z.object({
  email: z.string().trim().email(),
});

const hexColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Must be a hex color like #1c1f23")
  .nullable();
const displayMode = z.enum(["bubble", "dock", "fullscreen"]);

export const organizationThemeBody = z
  .object({
    accentColor: hexColor,
    radiusPreset: z.enum(["sharp", "soft", "round"]).nullable(),
    secondaryColor: hexColor.default(null),
    fontPreset: z.enum(["system", "serif", "humanist"]).nullable().default(null),
    assistantName: z.string().trim().max(40).nullable().default(null),
    assistantDefaultMode: displayMode.nullable().default(null),
    assistantAllowedModes: z.array(displayMode).min(1).nullable().default(null),
    welcomeMessage: z.string().trim().max(200).nullable().default(null),
    chartPreset: z.enum(["accessible", "sober"]).nullable().default(null),
  })
  .refine((t) => !t.assistantDefaultMode || !t.assistantAllowedModes || t.assistantAllowedModes.includes(t.assistantDefaultMode), {
    message: "The default assistant mode must be one of the allowed modes",
    path: ["assistantDefaultMode"],
  });

/** Valida la query string de la petición; un parámetro inválido es un 400 con el motivo por campo, no un 500. */
export function parseQueryOrThrow<T>(schema: z.ZodType<T>, request: Request): T {
  const result = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) fields[issue.path.join(".") || "_"] = issue.message;
    throw new ValidationError("Invalid query parameters", fields);
  }
  return result.data;
}

export async function parseJsonOrThrow<T>(schema: z.ZodType<T>, request: Request): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ValidationError("Invalid JSON body");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) fields[issue.path.join(".") || "_"] = issue.message;
    throw new ValidationError("Invalid request body", fields);
  }
  return result.data;
}

/** Un objeto JSON cualquiera: el dominio valida los campos y dice cuál falla (ADR-086). */
export const looseObjectBody = z.record(z.string(), z.unknown());

/** Plazo de retención de un nivel de riesgo (ADR-102). El rango y el suelo del AI Act los valida el dominio; `confirmLowering` confirma que se borrarán datos. */
export const levelRetentionBody = z.object({ days: z.number(), confirmLowering: z.boolean().default(false) });

/** Decisión sobre qué entrada de Arena es un modelo del catálogo (ADR-025). Las entradas se validan contra el leaderboard en el servicio. */
const arenaName = z.string().trim().min(1).max(300);
export const modelMatchBody = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("confirm"), arenaName }),
  z.object({ decision: z.literal("reject"), arenaNames: z.array(arenaName).min(1).max(50) }),
  z.object({ decision: z.literal("no_equivalent") }),
]);

export const userPreferencesBody = z.object({
  assistantMode: displayMode.nullable(),
});
