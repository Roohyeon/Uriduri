// 사진 준비 (R4, D20): 촬영 날짜 읽기 → 긴 변 1600px JPEG로 다시 그리기 (HEIC 포함)
// 2026-12-14: 올리기가 느리다는 사용자 요청으로 2048px·0.85 → 1600px·0.82 (파일 크기 약 절반, 휴대폰 화면에서는 차이 없음)
// 다시 그린 JPEG에는 촬영 정보(위치 등)가 남지 않는다 (02-plan 1장 "저장하지 않는 것")
import { exifToIso, type IsoDate } from '../lib/dates';
import type { PreparedPhoto } from './types';

export const MAX_SIDE = 1600;
export const JPEG_QUALITY = 0.82;

/** 촬영 날짜. 없거나 읽지 못하면 undefined → 화면이 오늘 날짜로 채운다 */
export async function readTakenDate(file: Blob): Promise<IsoDate | undefined> {
  try {
    const { default: exifr } = await import('exifr');
    const tags = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate'] });
    return exifToIso(tags?.DateTimeOriginal ?? tags?.CreateDate);
  } catch {
    return undefined;
  }
}

const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);

async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

/** 큰 사진은 처음부터 줄여서 읽는다(빠름). 그렇게 못 하는 브라우저는 다 읽은 뒤 줄인다 */
async function decodeSmall(blob: Blob): Promise<ImageBitmap> {
  const full = await decode(blob);
  const scale = Math.min(1, MAX_SIDE / Math.max(full.width, full.height));
  if (scale === 1) return full;
  const w = Math.round(full.width * scale);
  const h = Math.round(full.height * scale);
  try {
    const small = await createImageBitmap(full, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
    full.close();
    return small;
  } catch {
    return full;
  }
}

/** 줄이고 JPEG로 바꾼다. 브라우저가 HEIC를 못 그리면 그때만 heic2any를 불러온다 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  let bmp: ImageBitmap;
  try {
    bmp = await decodeSmall(file);
  } catch (e) {
    if (!isHeic(file)) throw e;
    const { default: heic2any } = await import('heic2any');
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: JPEG_QUALITY });
    bmp = await decode(Array.isArray(out) ? out[0] : out);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', JPEG_QUALITY),
  );
  return { blob, w, h };
}

/**
 * 꾸미기 사진: 배경이 투명한 그림(PNG·WebP·GIF, 예: 아이폰에서 오려 낸 누끼)은 투명한 그대로 PNG로 줄여 저장하고,
 * 나머지는 기사 사진처럼 JPEG로 (기획서 6-6). cutout: 투명 그대로 저장했는지
 */
export async function prepareDecorPhoto(file: Blob): Promise<PreparedPhoto & { cutout: boolean }> {
  if (!/image\/(png|webp|gif)/i.test(file.type)) {
    const named = file instanceof File ? file : new File([file], 'photo', { type: file.type });
    return { ...(await preparePhoto(named)), cutout: false };
  }
  const bmp = await decode(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
  return { blob, w, h, cutout: true };
}
