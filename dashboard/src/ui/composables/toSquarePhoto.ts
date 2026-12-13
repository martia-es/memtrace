const SIZE = 256;

/** Recorta la imagen al cuadrado central y la reduce antes de subirla. */
export async function toSquarePhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(side, SIZE);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  // fondo blanco: las transparencias de un PNG saldrían negras en JPEG
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("could not encode image"))), "image/jpeg", 0.85));
}
