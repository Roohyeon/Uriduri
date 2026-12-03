import { createContext, useContext, type ReactNode } from 'react';
import type { Receipt } from '../../data';
import { addDays, dday, type IsoDate } from '../../lib/dates';
import { weekDays } from '../../lib/news';
import { getWeekStart } from '../../lib/weekStartPref';
import { WEEKDAYS, weekdayOf } from '../paper/types';
import type { ArticleLook, BubbleShape, CalLook, CalMark, QuoteTpl, TailDir } from './pieces';

/*
 * 스티커 다이어리 조각 그리기 (기획서 6-6, design.md 6장)
 * - 말풍선 6가지 · 인용글 템플릿 7가지 · 기사 스티커 3가지 모양 · 캘린더 스티커 3가지 모양
 * - 말풍선 테두리·인용 왼쪽 선·출처 줄은 두 사람 모두 ink
 * - 기사·캘린더 스티커는 붙인 뒤에도 기사 글을 따라 바뀐다 → 기사 글 목록은 context로 받는다
 */

export type NotebookData = { receipts: Receipt[]; anniversary: IsoDate };
export const NotebookDataCtx = createContext<NotebookData>({ receipts: [], anniversary: '2026-01-01' });

/* ───── 말풍선 ───── */
export function BubbleBody({ shape, text, tail }: { shape: BubbleShape; text: string; tail: TailDir }) {
  return (
    <span className={`nb-bubble nb-bubble--${shape} nb-tail--${tail}`}>
      <span className="nb-bubble__text">{text}</span>
      {shape === 'cloud' ? (
        <span className="nb-bubble__dots" aria-hidden="true"><i /><i /><i /></span>
      ) : (
        <span className="nb-bubble__tail" aria-hidden="true" />
      )}
    </span>
  );
}

/* ───── 인용글 ───── */
export function QuoteBody({ tpl, text, source }: { tpl: QuoteTpl; text: string; source: string }) {
  return (
    <span className={`nb-quote nb-quote--${tpl}`}>
      {tpl === 'marks' && <span className="nb-quote__mark" aria-hidden="true">“</span>}
      <span className="nb-quote__text">{text || ' '}</span>
      {tpl === 'marks' && <span className="nb-quote__mark nb-quote__mark--end" aria-hidden="true">”</span>}
      {source && <span className="nb-quote__src">— {source}</span>}
      {tpl === 'book' && <span className="nb-quote__page" aria-hidden="true">p.{(text.length * 7) % 300 + 12}</span>}
    </span>
  );
}

/* ───── 기사 스티커 ───── */
export function ArticleSticker({ receiptId, look }: { receiptId: string; look: ArticleLook }) {
  const { receipts } = useContext(NotebookDataCtx);
  const r = receipts.find((x) => x.id === receiptId);
  if (!r) return <span className="nb-art nb-art--gone">지워진 기사예요</span>;
  const [y, m, d] = r.date.split('-');
  if (look === 'receipt') {
    return (
      <span className="nb-art nb-art--receipt">
        <span className="nb-art__rhead">[ 우리두리 ]</span>
        <span className="nb-art__rrow"><span>No.</span><span>{r.no}</span></span>
        <span className="nb-art__rrow"><span>DATE</span><span>{y}.{m}.{d}</span></span>
        <span className="nb-art__rrule" />
        <span className="nb-art__rtitle">{r.memo}</span>
        <span className="nb-art__rrule" />
        <span className="nb-art__rrow nb-art__rtotal"><span>TOTAL</span><span>D+{r.dplus}</span></span>
      </span>
    );
  }
  if (look === 'photo') {
    return (
      <span className="nb-art nb-art--photo">
        {r.photo.src ? <img src={r.photo.src} alt="" /> : <span className="nb-art__noimg" />}
        <span className="nb-art__cap">{Number(m)}.{Number(d)}</span>
      </span>
    );
  }
  return (
    <span className="nb-art nb-art--clip">
      {r.photo.src ? <img src={r.photo.src} alt="" /> : <span className="nb-art__noimg" />}
      <span className="nb-art__title">{r.memo}</span>
      <span className="nb-art__date">{y}.{m}.{d} · {r.author}</span>
    </span>
  );
}

/* ───── 캘린더 스티커 ───── */
const markFor = (mark: CalMark | undefined, iso: IsoDate) => (mark?.date === iso ? mark.shape : undefined);

export function CalSticker({ look, date, mark }: { look: CalLook; date: IsoDate; mark?: CalMark }) {
  const { receipts, anniversary } = useContext(NotebookDataCtx);
  const has = new Set(receipts.map((r) => r.date));
  const start = getWeekStart();
  const heads = start === 'sun' ? WEEKDAYS : [...WEEKDAYS.slice(1), WEEKDAYS[0]];
  const [y, m, d] = date.split('-').map(Number);

  if (look === 'day') {
    return (
      <span className="nb-cal nb-cal--day">
        <span className="nb-cal__rings" aria-hidden="true" />
        <span className="nb-cal__ym">{y}. {m}</span>
        <span className={`nb-cal__big${markFor(mark, date) ? ` is-${mark!.shape}` : ''}`}>{d}</span>
        <span className="nb-cal__wd">{weekdayOf(date)}</span>
        <span className="nb-cal__dd">D+{dday(anniversary, date)}</span>
      </span>
    );
  }
  const cell = (iso: IsoDate): ReactNode => {
    const mk = markFor(mark, iso);
    return (
      <span key={iso} className={`nb-cal__cell${mk ? ` is-${mk}` : ''}`}>
        {Number(iso.slice(8))}
        {has.has(iso) && <i className="nb-cal__dot" />}
      </span>
    );
  };
  if (look === 'week') {
    return (
      <span className="nb-cal nb-cal--week">
        <span className="nb-cal__head">{heads.map((w) => <span key={w}>{w[0]}</span>)}</span>
        <span className="nb-cal__row">{weekDays(date, start).map(cell)}</span>
      </span>
    );
  }
  const first = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const sun0 = WEEKDAYS.indexOf(weekdayOf(first));
  const lead = start === 'sun' ? sun0 : (sun0 + 6) % 7;
  return (
    <span className="nb-cal nb-cal--month">
      <span className="nb-cal__title">{m}월</span>
      <span className="nb-cal__head">{heads.map((w) => <span key={w}>{w[0]}</span>)}</span>
      <span className="nb-cal__grid">
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: days }, (_, i) => cell(addDays(first, i)))}
      </span>
    </span>
  );
}
