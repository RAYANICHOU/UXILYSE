const MAX_WIDTH = 960;
const JPEG_QUALITY = 0.68;
const MAX_BYTES = 12 * 1024 * 1024;
// 380k ≈ -40% tokens vision vs 620k, qualité suffisante pour audit UX.
const TARGET_BLOB = 380_000;

export type CompressedImage = {
  name: string;
  mime: "image/jpeg";
  dataBase64: string;
  previewUrl: string;
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Lecture impossible"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

async function loadSource(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  close: () => void;
}> {
  try {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      close: () => bitmap.close(),
    };
  } catch {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image illisible. Utilisez PNG, JPG ou WebP."));
      image.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      close: () => URL.revokeObjectURL(url),
    };
  }
}

async function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (next) => (next ? resolve(next) : reject(new Error("Compression impossible"))),
      "image/jpeg",
      quality,
    );
  });
}

export async function compressImage(file: File): Promise<CompressedImage> {
  if (file.size > MAX_BYTES) {
    throw new Error("Cette image est trop lourde (12 Mo max).");
  }
  if (!isImageFile(file) && !file.type.startsWith("image/")) {
    throw new Error("Ajoutez une image PNG, JPG ou WebP.");
  }

  const source = await loadSource(file);
  try {
    if (source.width < 8 || source.height < 8) {
      throw new Error("Cette image est trop petite pour être analysée.");
    }
    const scale = Math.min(1, MAX_WIDTH / source.width, 1600 / source.height);
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Compression impossible");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    source.draw(ctx, width, height);

    let quality = JPEG_QUALITY;
    let blob = await canvasToJpeg(canvas, quality);
    while (blob.size > TARGET_BLOB && quality > 0.45) {
      quality -= 0.08;
      blob = await canvasToJpeg(canvas, quality);
    }

    const dataBase64 = await blobToBase64(blob);
    return {
      name: file.name.replace(/\.[^.]+$/, "") + ".jpg",
      mime: "image/jpeg",
      dataBase64,
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    source.close();
  }
}

export function isImageFile(file: File) {
  if (/^image\/(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.type)) return true;
  return /\.(png|jpe?g|jpg|webp|gif|bmp)$/i.test(file.name);
}
