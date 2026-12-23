/** Cifrado de secretos que MemTrace tiene que guardar (tokens de CI). `context` ata el texto cifrado a su dueño. */
export interface SecretBox {
  /** false = el servidor no tiene clave: no se puede guardar ni leer ningún secreto */
  readonly available: boolean;
  seal(plain: string, context: string): string;
  open(sealed: string, context: string): string;
}
