import type { SpanNodeDto } from "@contract";
import { spanIo, type IoBlock } from "./span-io";

/**
 * The conversation of a trace as ordered message blocks: the root span's own input/output when it has them, otherwise
 * everything the spans below it exchanged, depth first. Shared by the review screen and the trace's Conversation tab.
 */
export function traceThread(roots: SpanNodeDto[]): IoBlock[] {
  const root = roots[0];
  if (!root) return [];
  const io = spanIo(root);
  // a root that only records plain text (`memtrace.input` / `memtrace.output`) says what the user asked and what the agent answered
  const plain = (blocks: IoBlock[], role: IoBlock["role"]) => blocks.map((b): IoBlock => (b.role === "other" && !b.structured ? { ...b, role } : b));
  if (io.input.length || io.output.length) return io.ordered ?? [...plain(io.input, "user"), ...plain(io.output, "assistant")];

  const blocks: IoBlock[] = [];
  const collect = (node: SpanNodeDto) => {
    const nodeIo = spanIo(node);
    // a span that carries the whole conversation in order (Pydantic AI `all_messages`) already contains what its model
    // and tool spans exchanged: reading them too would repeat every message
    if (nodeIo.ordered) {
      blocks.push(...nodeIo.ordered);
      return;
    }
    blocks.push(...(nodeIo.ordered ?? [...nodeIo.input, ...nodeIo.output]));
    for (const child of node.children ?? []) collect(child);
  };
  for (const rootNode of roots) collect(rootNode);
  return blocks;
}
