/**
 * Markdown básico de los bloques de texto: subtítulos, listas, párrafos, negrita, cursiva y enlaces.
 * Devuelve un árbol, nunca HTML: lo que no se reconoce se queda como texto.
 */

export type Inline = { type: "text"; text: string } | { type: "bold" | "italic"; text: string } | { type: "link"; text: string; href: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; content: Inline[] }
  | { type: "paragraph"; content: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] };

const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_(?![A-Za-z0-9])|\[([^\]]+)\]\(([^)\s]+)\)/g;
const SAFE_URL = /^(https?:\/\/|mailto:)/i;

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE)) {
    // `get_air_quality` no es cursiva: el guion bajo solo cuenta al empezar una palabra
    if (m[3] !== undefined && /[A-Za-z0-9]/.test(line[m.index - 1] ?? "")) continue;
    if (m.index > last) out.push({ type: "text", text: line.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ type: "bold", text: m[1] });
    else if (m[2] !== undefined || m[3] !== undefined) out.push({ type: "italic", text: (m[2] ?? m[3])! });
    else if (SAFE_URL.test(m[5]!)) out.push({ type: "link", text: m[4]!, href: m[5]! });
    else out.push({ type: "text", text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ type: "text", text: line.slice(last) });
  return out;
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let open = false; // el párrafo o la lista anterior admite la línea siguiente
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const item = /^(?:([-*])|(\d+)\.)\s+(.*)$/.exec(line);
    const previous = blocks.at(-1);
    if (!line) open = false;
    else if (heading) {
      blocks.push({ type: "heading", level: heading[1]!.length as 1 | 2 | 3, content: parseInline(heading[2]!) });
      open = false;
    } else if (item) {
      const ordered = item[2] !== undefined;
      if (open && previous?.type === "list" && previous.ordered === ordered) previous.items.push(parseInline(item[3]!));
      else blocks.push({ type: "list", ordered, items: [parseInline(item[3]!)] });
      open = true;
    } else {
      if (open && previous?.type === "paragraph") previous.content.push({ type: "text", text: " " }, ...parseInline(line));
      else blocks.push({ type: "paragraph", content: parseInline(line) });
      open = true;
    }
  }
  return blocks;
}
