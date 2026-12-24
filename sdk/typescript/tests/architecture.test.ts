/**
 * Hexagonal dependency rule, the same one `sdk/python/tests/test_architecture.py` enforces.
 *
 * Layers (inside → outside): `domain` ← `ports` ← `application` ← `adapters`. The composition root (`dependencyContainer.ts`)
 * and the folders of the functions the user calls (`adapters/inbound/prompts/`, `mem/`..., which pick the default adapter for
 * the user) are the only places that choose concrete adapters.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const TECHNOLOGIES = ["@opentelemetry", "@langchain", "@openai"];
const FORBIDDEN: Record<string, string[]> = {
  domain: [...TECHNOLOGIES, "ports", "application", "adapters", "dependencyContainer"],
  ports: [...TECHNOLOGIES, "application", "adapters", "dependencyContainer"],
  application: [...TECHNOLOGIES, "adapters", "dependencyContainer"],
  "adapters/inbound": ["@opentelemetry", "adapters/outbound", "dependencyContainer"],
  "adapters/outbound": ["adapters/inbound", "dependencyContainer"],
};
const TOPICS = ["evaluation", "feedback", "lessons", "mem", "pii", "prompts", "redteam", "security"].map((t) => `adapters/inbound/${t}/`);

const files = (folder: string): string[] => readdirSync(folder).flatMap((name) => {
  const path = join(folder, name);
  return statSync(path).isDirectory() ? files(path) : [path];
});
const sources = files(ROOT).map((path) => ({
  name: relative(ROOT, path).split("\\").join("/"),
  ast: ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.ES2022, true),
}));

/** Imported modules; relative ones as a path from `src/`. */
function imports({ name, ast }: (typeof sources)[number]): string[] {
  return ast.statements.flatMap((node) => {
    if (!(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) || !node.moduleSpecifier) return [];
    const target = (node.moduleSpecifier as ts.StringLiteral).text;
    return [target.startsWith(".") ? posix.join(posix.dirname(name), target).replace(/\.js$/, "") : target];
  });
}

function nodes<T extends ts.Node>(root: ts.Node, is: (node: ts.Node) => node is T): T[] {
  const found: T[] = [];
  const visit = (node: ts.Node) => { if (is(node)) found.push(node); ts.forEachChild(node, visit); };
  visit(root);
  return found;
}

describe("architecture", () => {
  it("layers respect the dependency rule", () => {
    const violations = sources.flatMap((source) => {
      const [layer, banned] = Object.entries(FORBIDDEN).find(([l]) => source.name.startsWith(`${l}/`)) ?? [];
      if (!layer || !banned || TOPICS.some((t) => source.name.startsWith(t))) return [];
      return imports(source).filter((m) => banned.some((b) => m === b || m.startsWith(`${b}/`))).map((m) => `${source.name} imports ${m}`);
    });
    expect(violations).toEqual([]);
  });

  it("the source root has only the four layers, the public index and the container", () => {
    expect(readdirSync(ROOT).sort()).toEqual(["adapters", "application", "dependencyContainer.ts", "domain", "index.ts", "ports"]);
  });

  it("layer roots have no loose modules", () => {
    const allowed = ["application/settings.ts"];
    const loose = sources.map((s) => s.name)
      .filter((n) => /^(application|adapters\/inbound|adapters\/outbound)\/[^/]+$/.test(n) && !allowed.includes(n));
    expect(loose).toEqual([]);
  });

  it("index files of inbound adapters only re-export", () => {
    const offenders = sources.filter((s) => s.name.startsWith("adapters/inbound/") && s.name.endsWith("/index.ts"))
      .filter((s) => s.ast.statements.some((node) => !ts.isExportDeclaration(node))).map((s) => s.name);
    expect(offenders).toEqual([]);
  });

  it("every class with all the methods of a port says it implements it", () => {
    const methods = (members: ts.NodeArray<ts.ClassElement | ts.TypeElement>) => members
      .filter((m) => ts.isMethodDeclaration(m) || ts.isMethodSignature(m)).map((m) => m.name!.getText());
    const ports = sources.filter((s) => s.name.startsWith("ports/")).flatMap((s) => nodes(s.ast, ts.isInterfaceDeclaration))
      .map((node) => ({ name: node.name.text, required: methods(node.members) })).filter((p) => p.required.length > 0);
    expect(ports.length).toBeGreaterThan(8);
    const offenders = sources.filter((s) => /^(adapters|application)\//.test(s.name)).flatMap((s) =>
      nodes(s.ast, ts.isClassDeclaration).flatMap((node) => {
        const own = methods(node.members);
        const declared = (node.heritageClauses ?? []).flatMap((c) => c.types.map((t) => t.expression.getText()));
        // one-method ports are too common a shape to guess (`fetch`, `save`)
        return ports.filter((p) => p.required.length >= 2 && p.required.every((m) => own.includes(m)) && !declared.includes(p.name))
          .map((p) => `${s.name}: ${node.name?.text} implements ${p.name} without saying so`);
      }));
    expect(offenders).toEqual([]);
  });

  it("no module in application/ or adapters/ is over 250 lines", () => {
    const long = sources.filter((s) => /^(adapters|application)\//.test(s.name) && s.ast.text.split("\n").length > 251).map((s) => s.name);
    expect(long).toEqual([]);
  });
});
