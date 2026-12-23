import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { SecretBox } from "@/application/ports/secret-box";
import { CiUnavailableError } from "@/domain/errors";

const NOT_CONFIGURED = "Secrets cannot be stored: MEMTRACE_SECRETS_KEY is missing or is not 32 bytes in base64";

/** AES-256-GCM. Formato `v1:<iv>:<tag>:<cifrado>` en base64; el contexto va como datos autenticados (AAD). */
export class AesSecretBox implements SecretBox {
  private readonly key: Buffer | null;

  constructor(base64Key: string | undefined) {
    const key = Buffer.from(base64Key?.trim() ?? "", "base64");
    this.key = key.length === 32 ? key : null;
  }

  get available(): boolean {
    return this.key !== null;
  }

  seal(plain: string, context: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.requireKey(), iv);
    cipher.setAAD(Buffer.from(context));
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
  }

  open(sealed: string, context: string): string {
    const [version, iv, tag, data] = sealed.split(":");
    try {
      if (version !== "v1" || !iv || !tag || !data) throw new Error("format");
      const decipher = createDecipheriv("aes-256-gcm", this.requireKey(), Buffer.from(iv, "base64"), { authTagLength: 16 });
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(Buffer.from(tag, "base64"));
      return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
    } catch (error) {
      if (error instanceof CiUnavailableError) throw error;
      throw new CiUnavailableError("A stored secret cannot be read with the current MEMTRACE_SECRETS_KEY: save the token again");
    }
  }

  private requireKey(): Buffer {
    if (!this.key) throw new CiUnavailableError(NOT_CONFIGURED);
    return this.key;
  }
}
