import { z } from "zod";
import type { EnvironmentCheck } from "@/application/approved-scope-service";
import type { ApprovedScope } from "@/domain/approved-scope";

const name = z.string().trim().min(1).max(200);

export const approveScopeBody = z.object({
  environment: name,
  prompts: z.array(z.object({ name, version: z.number().int().positive() })).default([]),
  models: z.array(name).default([]),
  connections: z.array(z.object({ kind: z.enum(["tool", "mcp_server", "agent"]), name, via: name.nullable().default(null) })).default([]),
  evaluationRunId: z.string().uuid().nullable().default(null),
  note: z.string().default(""),
});

export function toScopeDto(s: ApprovedScope) {
  return {
    id: s.id,
    ...s.content,
    environment: s.environment,
    hash: s.hash,
    status: s.mutatedAt ? ("mutated" as const) : ("valid" as const),
    mutatedAt: s.mutatedAt,
    mutationReason: s.mutationReason,
    supersededAt: s.supersededAt,
  };
}

export function toCheckDto({ scope, ...check }: EnvironmentCheck) {
  return { ...check, environment: scope.environment, scopeId: scope.id, scopeHash: scope.hash, approvedBy: scope.content.approvedBy, approvedAt: scope.content.approvedAt };
}
