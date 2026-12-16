import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "@/domain/markdown";

describe("markdown de la conversación", () => {
  it("lee `código`, negrita y el HTML inofensivo", () => {
    expect(parseInline("usa `hola.txt` y **ya**")).toEqual([
      { type: "text", text: "usa " }, { type: "code", text: "hola.txt" }, { type: "text", text: " y " }, { type: "bold", text: "ya" },
    ]);
    expect(parseInline("<b>a</b><br><i>b</i><code>c</code>").map((p) => p.type)).toEqual(["bold", "br", "italic", "code"]);
  });

  it("deja como texto lo que no es seguro", () => {
    for (const evil of ["<script>alert(1)</script>", '<img src=x onerror="alert(1)">', '<b onclick="x">a</b>']) {
      expect(parseInline(evil).every((p) => p.type === "text")).toBe(true);
    }
  });

  it("lee bloques de código, citas y tablas", () => {
    const blocks = parseMarkdown("```\na **no**\n  b\n```\n> cita\n\n| a | b |\n|---|---|\n| 1 | 2 |");
    expect(blocks.map((b) => b.type)).toEqual(["code", "quote", "table"]);
    expect(blocks[0]).toEqual({ type: "code", text: "a **no**\n  b" });
    expect(blocks[2]).toMatchObject({ type: "table", rows: [[[{ text: "1" }], [{ text: "2" }]]] });
  });

  it("lee listas HTML", () => {
    const [list] = parseMarkdown("<ol>\n<li>uno</li>\n<li>dos</li>\n</ol>");
    expect(list).toMatchObject({ type: "list", ordered: true });
    expect((list as { items: unknown[] }).items).toHaveLength(2);
  });

  it("conserva los saltos de línea solo con breaks", () => {
    expect(parseMarkdown("a\nb", { breaks: true })[0]).toMatchObject({ content: [{ text: "a" }, { type: "br" }, { text: "b" }] });
    expect(parseMarkdown("a\nb")[0]).toMatchObject({ content: [{ text: "a" }, { text: " " }, { text: "b" }] });
  });
});

describe("ConversationThread", () => {
  it("pinta el mensaje del asistente formateado y el HTML peligroso como texto", async () => {
    const { mount } = await import("@vue/test-utils");
    const { Quasar } = await import("quasar");
    const ConversationThread = (await import("@/ui/components/ConversationThread.vue")).default;
    const text = "**Resumen**\n\n- **Problem**: crear `hola.txt`\n1. Uno\n2. Dos\n\n<script>alert(1)</script>";
    const wrapper = mount(ConversationThread, { props: { turns: [{ kind: "assistant", text }] as never }, global: { plugins: [Quasar] } });
    expect(wrapper.find("strong").text()).toBe("Resumen");
    expect(wrapper.find("li code").text()).toBe("hola.txt");
    expect(wrapper.findAll("ol li")).toHaveLength(2);
    expect(wrapper.find("script").exists()).toBe(false);
    expect(wrapper.text()).toContain("<script>alert(1)</script>");
  });
});
