export interface CompressOptions {
  maxWidth?: number;
  quality?: number;
}

export async function compressImage(
  file: File,
  { maxWidth = 600, quality = 0.7 }: CompressOptions = {},
): Promise<string> {
  const dataUrl = await readFileAsDataURL(file);
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxWidth / (img.width || maxWidth));
  const w = Math.round((img.width || maxWidth) * scale);
  const h = Math.round((img.height || maxWidth) * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, w, h);
  const preferWebp = supportsWebp();
  const out = canvas.toDataURL(preferWebp ? "image/webp" : "image/jpeg", quality);
  return out.startsWith("data:image") ? out : dataUrl;
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

let webpCache: boolean | null = null;
function supportsWebp(): boolean {
  if (webpCache != null) return webpCache;
  try {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    webpCache = c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    webpCache = false;
  }
  return webpCache;
}
