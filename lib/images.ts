import sharp from "sharp";

export async function processUploadedPhotos(
  files: File[],
  opts: { min: number; max: number },
): Promise<{ data: Buffer; mime: string }[]> {
  if (files.length < opts.min || files.length > opts.max || files.some((p) => p.size > 2_000_000)) {
    throw new Error(
      opts.min === 0
        ? `Envie até ${opts.max} imagens, de até 2 MB cada.`
        : `Envie de ${opts.min} a ${opts.max} imagens, de até 2 MB cada.`,
    );
  }
  if (!files.length) return [];

  return Promise.all(
    files.map(async (photo) => {
      const data = Buffer.from(await photo.arrayBuffer());
      try {
        const pipeline = sharp(data, { limitInputPixels: 25000000, failOn: "error" });
        const { format, pages } = await pipeline.metadata();
        if (!format || !["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1) {
          throw new Error("Formato de imagem inválido.");
        }
        return {
          data: await pipeline
            .autoOrient()
            .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
            .webp({ quality: 85 })
            .toBuffer(),
          mime: "image/webp",
        };
      } catch {
        throw new Error("Use fotografias estáticas JPEG, PNG ou WebP válidas, de até 25 megapixels.");
      }
    }),
  );
}
