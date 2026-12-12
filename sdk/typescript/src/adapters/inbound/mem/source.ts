import type { MemSource } from "../../../ports/outbound/mem.js";
import type { HttpOptions } from "../../outbound/http/client.js";
import { HttpMemSource } from "../../outbound/http/memSource.js";

export type SourceOptions = HttpOptions & { source?: MemSource };

export const openSource = (options: SourceOptions): MemSource => options.source ?? new HttpMemSource(options);
