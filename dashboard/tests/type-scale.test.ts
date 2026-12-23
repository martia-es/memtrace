import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FONT } from "../src/ui/type-scale";

const root = join(__dirname, "../src");
const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => /\.(vue|css|ts)$/.test(f));
const read = (f: string) => readFileSync(join(root, f), "utf8");

describe("escala tipográfica", () => {
  it("no hay tamaños de letra escritos a mano", () => {
    const raw = /font-size:\s*[1-9][\d.]*(px|r?em|pt)|(?<![-a-z])font:\s*(\d{3} )?[\d.]+px|fontSize:\s*\d/;
    expect(files.filter((f) => raw.test(read(f)))).toEqual([]);
  });

  it("los gráficos usan las mismas cifras que las variables CSS", () => {
    const css = read("styles/app.css");
    for (const [name, px] of Object.entries(FONT)) expect(css).toContain(`--mt-fs-${name}: ${px}px;`);
  });

  it("cada regla de martia con tamaño de letra está llevada a la escala", () => {
    const lib = readFileSync(join(__dirname, "../node_modules/@martia_es/css/dist/components.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const ours = read("styles/martia-type.css");
    const missing = [...lib.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, , body]) => /(?<![-a-z])font(-size)?:\s*(\d{3} )?[1-9][\d.]*px/.test(body!))
      .flatMap(([, selectors]) => selectors!.split(",").map((s) => s.trim()))
      .filter((s) => !ours.includes(`${s} {`) && !ours.includes(`${s},`));
    expect(missing).toEqual([]);
  });
});
