/** `similarity`: how close in meaning output and expected output are, by comparing their embeddings. */
import { evaluator } from "./basic.js";
import { asText } from "./text.js";
import type { EmbeddingClient, Evaluator } from "../../ports/outbound/evaluation.js";

function cosine(a: number[], b: number[]): number {
  const dot = (x: number[], y: number[]) => x.reduce((sum, v, i) => sum + v * (y[i] ?? 0), 0);
  const norm = Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b));
  if (a.length !== b.length || norm === 0) throw new Error("the embedding client returned vectors that cannot be compared");
  return dot(a, b) / norm;
}

/**
 * Cosine similarity of the two embeddings, from 0 to 1. One `client.embed` call per item. Items without `expectedOutput`
 * get no score. An empty output scores 0 without calling the client.
 */
export function similarity({ client }: { client: EmbeddingClient }): Evaluator {
  return evaluator("similarity", async ({ output, expectedOutput }) => {
    if (expectedOutput === undefined || expectedOutput === null) return [];
    const texts = [asText(output), asText(expectedOutput)];
    let value = 0;
    if (texts.every((t) => t.trim())) {
      const [actual, expected] = await client.embed({ texts });
      value = Math.min(1, Math.max(0, cosine(actual ?? [], expected ?? [])));
    }
    return [{ name: "similarity", value, dataType: "numeric" }];
  });
}
