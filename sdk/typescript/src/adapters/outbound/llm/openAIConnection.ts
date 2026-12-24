const OPENAI_URL = "https://api.openai.com/v1";

export interface OpenAIConnectionOptions {
  apiKey?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

/** POST against an OpenAI-compatible server. Reads `OPENAI_API_KEY` and `OPENAI_BASE_URL`; a key is only required for OpenAI itself. */
export function openAIPost(owner: string, options: OpenAIConnectionOptions): (path: string, body: object) => Promise<unknown> {
  const base = (options.baseUrl || process.env.OPENAI_BASE_URL || OPENAI_URL).replace(/\/+$/, "");
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY ?? "";
  if (!apiKey && base === OPENAI_URL) throw new Error(`${owner} requires an API key or OPENAI_API_KEY`);
  const request = options.fetch ?? fetch;
  return async (path, body) => {
    const response = await request(`${base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`The OpenAI-compatible server answered ${response.status}`);
    return response.json();
  };
}
