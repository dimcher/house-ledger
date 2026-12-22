import { MAX_RECEIPT_BYTES, RECEIPT_TYPES } from '../shared/model';
import type { PendingReceipt } from './outboxStore';

const MAX_SIDE = 2200;
const JPEG_QUALITY = 0.82;

function drawScaled(image: ImageBitmap): HTMLCanvasElement {
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
}

async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file);
    const jpeg = await toJpeg(drawScaled(image));
    image.close();
    return jpeg && jpeg.size < file.size ? jpeg : file;
  } catch {
    return file;
  }
}

function checkFile(file: Blob, filename: string): void {
  if (!RECEIPT_TYPES.includes(file.type)) throw new Error(`${filename}: only photos and PDF files work`);
  if (file.size > MAX_RECEIPT_BYTES) throw new Error(`${filename}: the file is over 15 MB`);
}

export async function prepareReceipt(file: File): Promise<PendingReceipt> {
  const content = file.type.startsWith('image/') ? await shrinkPhoto(file) : file;
  checkFile(content, file.name);
  return {
    id: crypto.randomUUID(),
    filename: content === file ? file.name : file.name.replace(/\.\w+$/, '') + '.jpg',
    contentType: content.type,
    bytes: await content.arrayBuffer(),
  };
}
