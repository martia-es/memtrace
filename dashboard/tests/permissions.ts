/** Permisos de los roles de serie (ADR-052), para construir sesiones de prueba sin repetirlos. */
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  org_admin: ["org:manage", "experiment:create", "member:manage", "apikey:manage_all", "governance:read", "governance:manage", "prompt:read", "prompt:write", "prompt:promote", "approval:manage", "retention:manage", "audit:read", "lesson:read", "lesson:review", "lesson:approve", "incident:manage"],
  technical: ["experiment:read", "trace:read_technical", "annotation:write", "queue:manage", "queue:curate", "scoreconfig:manage", "dataset:write", "apikey:manage_own", "assistant:manage", "deploy:run", "prompt:read", "prompt:write", "prompt:promote", "prompt:approve", "catalog:manage", "data:export", "alert:manage", "incident:manage", "pricing:manage", "lesson:read", "lesson:review", "lesson:approve"],
  business: ["experiment:read", "annotation:write", "prompt:read", "prompt:approve", "catalog:manage", "lesson:read", "lesson:review"],
  governance: ["governance:read", "governance:manage", "prompt:read", "lesson:read", "incident:manage"],
};
export const permissionsOf = (role: string): string[] => ROLE_PERMISSIONS[role] ?? [];
