// 육하원칙 쓰기 (기획서 6-2) — 6칸에 채운 것만 정해 둔 문장 틀에 넣어 기사체 초안을 만든다. 순수 함수, 기기 안에서만.
// 테스트: tests/fiveW.test.ts
import type { FiveW } from '../services/types.ts';

export const FIVE_W_FIELDS: { key: keyof FiveW; label: string; placeholder: string }[] = [
  { key: 'when', label: '언제', placeholder: '12월 2일 저녁' },
  { key: 'where', label: '어디서', placeholder: '망원시장' },
  { key: 'who', label: '누구랑', placeholder: '도윤' },
  { key: 'what', label: '무엇을', placeholder: '떡볶이를 먹었다' },
  { key: 'how', label: '어떻게', placeholder: '줄을 서서 기다렸다' },
  { key: 'why', label: '왜', placeholder: '추운 날이라 따뜻한 게 당겼다' },
];

/** 그 시각의 때: 아침(5~10시) · 낮(11~16시) · 저녁(17~20시) · 밤 */
export function partOfDay(hour: number): string {
  if (hour >= 5 && hour < 11) return '아침';
  if (hour >= 11 && hour < 17) return '낮';
  if (hour >= 17 && hour < 21) return '저녁';
  return '밤';
}

/** 미리 채우는 칸: 언제(그날 날짜 + 때), 누구랑(상대 닉네임) */
export function prefillFiveW(iso: string, hour: number, partner?: string): FiveW {
  const [, m, d] = iso.split('-').map(Number);
  return { when: `${m}월 ${d}일 ${partOfDay(hour)}`, ...(partner ? { who: partner } : {}) };
}

/** 받침이 있으면 true (한글이 아니면 false) */
function hasFinal(word: string): boolean {
  const c = word.trim().slice(-1).charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
}
const wa = (w: string) => `${w}${hasFinal(w) ? '과' : '와'}`;
const eseo = (w: string) => `${w}에서`;
/** 문장 끝: 마침표·물음표·느낌표가 없으면 마침표 */
const end = (s: string) => (/[.!?…~]$/.test(s) ? s : `${s}.`);
/** 끝의 '다.'·'다' 를 떼어 '~기 때문이다'에 붙인다: '당겼다' → '당겼기' */
const because = (s: string) => {
  const t = s.replace(/[.!?…~]+$/, '').trim();
  return /다$/.test(t) ? `${t.slice(0, -1)}기 때문이다.` : `${t} 때문이다.`;
};

const clean = (f: FiveW): Required<FiveW> => ({
  when: f.when?.trim() ?? '', where: f.where?.trim() ?? '', who: f.who?.trim() ?? '',
  what: f.what?.trim() ?? '', how: f.how?.trim() ?? '', why: f.why?.trim() ?? '',
});

/** 채운 칸이 하나라도 있는지 */
export const hasFiveW = (f: FiveW | undefined) => !!f && Object.values(clean(f)).some(Boolean);

/**
 * 기사체 초안. variant로 문장 틀을 바꿔 매번 같은 문장이 되지 않게 한다 (화면은 Date.now() 등으로 고른다).
 * 예: "12월 2일 저녁, 망원시장에서 도윤과 떡볶이를 먹었다. 줄을 서서 기다렸다. 추운 날이라 따뜻한 게 당겼기 때문이다."
 */
export function composeArticle(f: FiveW, variant = 0): string {
  const { when, where, who, what, how, why } = clean(f);
  const v = Math.abs(Math.floor(variant)) % 3;
  const parts: string[] = [];

  // 첫 문장: 언제 · 어디서 · 누구랑 · 무엇을
  const place = where ? eseo(where) : '';
  const with_ = who ? (v === 1 ? `${wa(who)} 함께` : wa(who)) : '';
  if (v === 2 && when && (where || who || what)) {
    parts.push(end(`${when}이었다`));
    const rest = [place, with_, what].filter(Boolean).join(' ');
    if (rest) parts.push(end(what ? rest : `${rest} 있었다`));
  } else {
    const head = [when ? `${when},` : '', place, with_, what].filter(Boolean).join(' ');
    if (head) parts.push(end(what ? head : `${head.replace(/,$/, '')} 만났다`));
  }
  if (how) parts.push(end(how));
  if (why) parts.push(v === 1 ? end(`${why.replace(/[.!?…~]+$/, '')}서 더 좋았다`) : because(why));
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
