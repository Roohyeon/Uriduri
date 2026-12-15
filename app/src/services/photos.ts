// 사진 준비 (R4, D20): 촬영 날짜 읽기 → 긴 변 1600px JPEG로 다시 그리기 (HEIC 포함)
// 2026-12-14: 올리기가 느리다는 사용자 요청으로 2048px·0.85 → 1600px·0.82 (파일 크기 약 절반, 휴대폰 화면에서는 차이 없음)
// 다시 그린 JPEG에는 촬영 정보(위치 등)가 남지 않는다 (02-plan 1장 "저장하지 않는 것")
import { exifToIso, type IsoDate } from '../lib/dates';
import { heicHead } from '../lib/heic';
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

// 2026-12-15: "어떤 폰 사진은 안 올라간다" → 한 가지 방법이 실패하면 다음 방법으로 읽는다.
//   1) createImageBitmap  2) <img>로 읽기(옛 안드로이드·카카오톡 안 브라우저, 아주 큰 사진)  3) HEIC면 heic2any(갤럭시 '고효율 사진' 등)
// HEIC는 이름·종류가 비어 있거나 .jpg로 와도 파일 앞부분(ftyp heic/mif1 …)으로 알아본다.

/** 이름·종류 또는 파일 앞부분으로 HEIC/HEIF인지 */
export async function isHeic(f: Blob): Promise<boolean> {
  if (/image\/hei[cf]/i.test(f.type)) return true;
  if (f instanceof File && /\.hei[cf]$/i.test(f.name)) return true;
  try {
    const head = new Uint8Array(await f.slice(0, 12).arrayBuffer());
    return heicHead(head);
  } catch {
    return false;
  }
}

type Drawable = { src: CanvasImageSource; w: number; h: number; done: () => void };

async function decodeBitmap(blob: Blob): Promise<Drawable> {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  if (!bmp.width || !bmp.height) throw new Error('empty');
  return { src: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close() };
}

/** <img>로 읽기. 요즘 브라우저는 사진의 돌림 정보도 맞춰 그린다 */
async function decodeImg(blob: Blob): Promise<Drawable> {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  try {
    img.src = url;
    if (img.decode) await img.decode();
    else await new Promise<void>((ok, bad) => ((img.onload = () => ok()), (img.onerror = () => bad(new Error('img')))));
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  if (!img.naturalWidth || !img.naturalHeight) {
    URL.revokeObjectURL(url);
    throw new Error('empty');
  }
  return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

async function decodeAny(file: Blob): Promise<Drawable> {
  try {
    return await decodeBitmap(file);
  } catch {
    /* 다음 방법 */
  }
  try {
    return await decodeImg(file);
  } catch (e) {
    if (!(await isHeic(file))) throw e;
  }
  const { default: heic2any } = await import('heic2any');
  const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: JPEG_QUALITY });
  const jpg = Array.isArray(out) ? out[0] : out;
  return decodeBitmap(jpg).catch(() => decodeImg(jpg));
}

/** 줄이고 JPEG로 바꾼다 (긴 변 MAX_SIDE) */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const d = await decodeAny(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(d.w, d.h));
  const w = Math.max(1, Math.round(d.w * scale));
  const h = Math.max(1, Math.round(d.h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  try {
    if (!ctx) throw new Error('canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(d.src, 0, 0, w, h);
  } finally {
    d.done();
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', JPEG_QUALITY),
  );
  return { blob, w, h };
}

async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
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
