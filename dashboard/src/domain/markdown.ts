/**
 * Markdown básico: subtítulos, listas, párrafos, citas, tablas, bloques de código, negrita, cursiva, `código` y enlaces.
 * También entiende un puñado de etiquetas HTML inofensivas (b, strong, i, em, code, br, ul, ol, li, p) sin atributos.
 * Devuelve un árbol, nunca HTML: lo que no se reconoce (scripts, atributos…) se queda como texto.
 */

export type Inline = { type: "text"; text: string } | { type: "bold" | "italic"; text: string } | { type: "link"; text: string; href: string } | { type: "code"; text: string } | { type: "br" };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; content: Inline[] }
  | { type: "paragraph"; content: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "quote"; content: Inline[] }
  | { type: "code"; text: string }
  | { type: "table"; header: Inline[][]; rows: Inline[][][] };

const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_(?![A-Za-z0-9])|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|<(b|strong|i|em|code)>([^<]*)<\/\7>|(<br\s*\/?>)/gi;
const SAFE_URL = /^(https?:\/\/|mailto:)/i;

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE)) {
    // `get_air_quality` no es cursiva: el guion bajo solo cuenta al empezar una palabra
    if (m[3] !== undefined && /[A-Za-z0-9]/.test(line[m.index - 1] ?? "")) continue;
    if (m.index > last) out.push({ type: "text", text: line.slice(last, m.index) });
    if (m[6] !== undefined) out.push({ type: "code", text: m[6] });
    else if (m[7] !== undefined) {
      const tag = m[7].toLowerCase();
      out.push(tag === "code" ? { type: "code", text: m[8]! } : { type: tag === "b" || tag === "strong" ? "bold" : "italic", text: m[8]! });
    } else if (m[9] !== undefined) out.push({ type: "br" });
    else if (m[1] !== undefined) out.push({ type: "bold", text: m[1] });
    else if (m[2] !== undefined || m[3] !== undefined) out.push({ type: "italic", text: (m[2] ?? m[3])! });
    else if (SAFE_URL.test(m[5]!)) out.push({ type: "link", text: m[4]!, href: m[5]! });
    else out.push({ type: "text", text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ type: "text", text: line.slice(last) });
  return out;
}

const FENCE = /^\s*```/;
const TABLE_SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/;
const cells = (line: string): Inline[][] => line.replace(/^\||\|$/g, "").split("|").map((c) => parseInline(c.trim()));

/** `breaks`: un salto de línea dentro de un párrafo se conserva (chat) en vez de unirse con un espacio (informes). */
export function parseMarkdown(source: string, options: { breaks?: boolean } = {}): MarkdownBlock[] {
  const joint: Inline = options.breaks ? { type: "br" } : { type: "text", text: " " };
  const blocks: MarkdownBlock[] = [];
  const lines = source.split("\n");
  let open = false; // el párrafo, la lista o la cita anterior admite la línea siguiente
  let htmlOrdered = false; // dentro de un <ol>
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]!.trim();
    if (FENCE.test(line)) {
      const code: string[] = [];
      while (++i < lines.length && !FENCE.test(lines[i]!)) code.push(lines[i]!);
      blocks.push({ type: "code", text: code.join("\n") });
      open = false;
      continue;
    }
    // HTML de bloque sin atributos: <ul>/<ol>/<p> solo organizan; <li> y <p> se leen como lista y párrafo
    const wrapper = /^<(\/?)(ul|ol|p)>$/i.exec(line);
    if (wrapper) {
      if (wrapper[2]!.toLowerCase() !== "p") htmlOrdered = !wrapper[1] && wrapper[2]!.toLowerCase() === "ol";
      open = false;
      continue;
    }
    const li = /^<li>(.*)<\/li>$/i.exec(line);
    const p = /^<p>(.*)<\/p>$/i.exec(line);
    if (li) line = `${htmlOrdered ? "1." : "-"} ${li[1]}`;
    else if (p) line = p[1]!;
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const item = /^(?:([-*])|(\d+)\.)\s+(.*)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    const previous = blocks.at(-1);
    if (!line) open = false;
    else if (line.startsWith("|") && TABLE_SEPARATOR.test(lines[i + 1]?.trim() ?? "")) {
      const table: MarkdownBlock = { type: "table", header: cells(line), rows: [] };
      for (i += 2; i < lines.length && lines[i]!.trim().startsWith("|"); i++) table.rows.push(cells(lines[i]!.trim()));
      i--;
      blocks.push(table);
      open = false;
    } else if (heading) {
      blocks.push({ type: "heading", level: heading[1]!.length as 1 | 2 | 3, content: parseInline(heading[2]!) });
      open = false;
    } else if (item) {
      const ordered = item[2] !== undefined;
      if (open && previous?.type === "list" && previous.ordered === ordered) previous.items.push(parseInline(item[3]!));
      else blocks.push({ type: "list", ordered, items: [parseInline(item[3]!)] });
      open = true;
    } else if (quote) {
      if (open && previous?.type === "quote") previous.content.push(joint, ...parseInline(quote[1]!));
      else blocks.push({ type: "quote", content: parseInline(quote[1]!) });
      open = true;
    } else {
      if (open && previous?.type === "paragraph") previous.content.push(joint, ...parseInline(line));
      else blocks.push({ type: "paragraph", content: parseInline(line) });
      open = true;
    }
  }
  return blocks;
}
