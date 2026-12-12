import { render, type PromptVersion } from "../../domain/prompt.js";

export type Key = [name: string, tag: string | undefined, version: number | undefined];

/** What a handle needs from whoever created it. */
export interface HandleOwner {
  /** The version to use in this request and whether it comes from a playground override (ADR-071). */
  effective(handle: PromptHandle): [PromptVersion, boolean];
  noteUse(version: PromptVersion, playground: boolean): void;
}

export class PromptHandle {
  /** @internal */ failures = 0;
  /** @internal */ warned = false;

  /** @internal */
  constructor(
    private readonly owner: HandleOwner,
    /** @internal */ readonly key: Key,
    /** @internal */ public current: PromptVersion,
    /** @internal */ public etag: string | null,
    /** @internal */ public nextCheck: number,
  ) {}

  get name(): string { return this.key[0]; }
  /** The tag this handle follows; `undefined` when it is pinned to a version. */
  get tag(): string | undefined { return this.key[1]; }
  /** Number of the version in use now (0 = the local `default`, MemTrace was not reachable). */
  get version(): number { return this.current.version; }
  /** The raw text in use now, with its `{{variables}}`. */
  get content(): string { return this.current.content; }
  get variables(): string[] { return this.current.variables; }

  /**
   * The text of the version in use, with `{{name}}` replaced by `String(values[name])`. Throws `MissingVariableError` if a
   * variable is not given. Also stamps the prompt name and version on the current step, which links a trace to its version.
   */
  compile(values: Record<string, unknown> = {}): string {
    const [current, playground] = this.owner.effective(this); // one read: a refresh in the middle cannot mix two versions
    const text = render(current, values);
    this.owner.noteUse(current, playground);
    return text;
  }

  /** A function that returns `compile(values)` each time it is called, for frameworks that take the prompt as a function. */
  asCallable(values: Record<string, unknown> = {}): () => string {
    return () => this.compile(values);
  }

  toString(): string {
    return `<PromptHandle ${this.name} ${this.tag ? `tag=${this.tag}` : `version=${this.key[2]}`} -> v${this.version}>`;
  }
}
