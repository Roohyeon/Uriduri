/** 파일 앞 12바이트로 HEIC/HEIF인지: 4~7이 'ftyp', 8~11이 HEIC/HEIF 상표 (갤럭시·아이폰 '고효율 사진') */
export function heicHead(head: Uint8Array): boolean {
  if (head.length < 12) return false;
  const s = String.fromCharCode(...head.slice(4, 12));
  return s.startsWith('ftyp') && ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(s.slice(4));
}
