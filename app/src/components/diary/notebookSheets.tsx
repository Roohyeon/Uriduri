import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import type { Receipt } from '../../data';
import { todayIso, type IsoDate } from '../../lib/dates';
import { countChars, clip } from '../../lib/text';
import { Sheet } from '../ui';
import {
  ARTICLE_LOOKS, ARTS, ArtBody, BUBBLE_MAX, BUBBLE_SHAPES, CAL_LOOKS, QUOTE_MAX, QUOTE_TPLS, TAIL_DIRS, TAIL_NAMES, fontOf,
  type ArticleLook, type ArtId, type BubbleShape, type CalLook, type CalMark, type QuoteTpl, type TailDir,
} from './pieces';
import { ArticleSticker, BubbleBody, CalSticker, NotebookDataCtx, QuoteBody } from './notebookPieces';

/*
 * 스티커 다이어리 창들 (기획서 6-6, 2026-12-03)
 * - StickerDrawer: 위쪽 탭 5개 — 그림 · 글씨 · 기사 · 캘린더 · 인용
 * - BubbleComposer: 말풍선 모양 6가지 + 글(40자) + 꼬리 방향
 * - QuoteComposer: 인용 템플릿 7가지 + 글(60자) + 출처 줄
 * - CalComposer: 캘린더 스티커 날짜 바꾸기·표시
 * - PhotoMenu: 사진 찍기 / 앨범에서 고르기(최대 5장) / 붙여넣기
 */

type Tab = 'art' | 'text' | 'article' | 'cal' | 'quote';
const TABS: { id: Tab; name: string }[] = [
  { id: 'art', name: '그림' },
  { id: 'text', name: '글씨' },
  { id: 'article', name: '기사' },
  { id: 'cal', name: '캘린더' },
  { id: 'quote', name: '인용' },
];

export function StickerDrawer({ receipts, onClose, onArt, onWrite, onLine, onArticle, onCal, onQuote }: {
  receipts: Receipt[];
  onClose: () => void;
  onArt: (id: ArtId) => void;
  onWrite: () => void;
  onLine: () => void;
  onArticle: (receiptId: string, look: ArticleLook) => void;
  onCal: (look: CalLook) => void;
  onQuote: (tpl: QuoteTpl) => void;
}) {
  const [tab, setTab] = useState<Tab>('art');
  return (
    <Sheet title="스티커" onClose={onClose} className="sheet-box--glass" grabber>
      <div className="nb-tabs" role="tablist" aria-label="스티커 종류">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`nbtab-${t.id}`} aria-selected={tab === t.id} aria-controls={`nbpanel-${t.id}`} className="nb-tab" onClick={() => setTab(t.id)}>
            {t.name}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`nbpanel-${tab}`} aria-labelledby={`nbtab-${tab}`} className="nb-panel">
        {tab === 'art' && (
          <ul className="nb-grid">
            {ARTS.map((a) => (
              <li key={a.id}>
                <button type="button" className="nb-cellbtn" aria-label={a.name} onClick={() => onArt(a.id)}>
                  <span className={`decor ${a.cls} is-placed`} style={{ position: 'static', transform: `rotate(${a.tilt / 2}deg)` }} aria-hidden="true"><ArtBody id={a.id} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {tab === 'text' && (
          <ul className="nb-grid nb-grid--2">
            <li>
              <button type="button" className="nb-cellbtn" onClick={onWrite}>
                <span style={{ fontFamily: fontOf('omiri').family, fontSize: 28 }} aria-hidden="true">글씨</span>
                <span className="nb-cellbtn__name">글씨 스티커</span>
              </button>
            </li>
            <li>
              <button type="button" className="nb-cellbtn" onClick={onLine}>
                <span className="decor--line" style={{ fontSize: 24 }} aria-hidden="true">한 줄</span>
                <span className="nb-cellbtn__name">손글씨 한 줄</span>
              </button>
            </li>
          </ul>
        )}
        {tab === 'article' && <ArticlePicker receipts={receipts} onPick={onArticle} />}
        {tab === 'cal' && (
          <ul className="nb-grid">
            {CAL_LOOKS.map((c) => (
              <li key={c.id}>
                <button type="button" className="nb-cellbtn" onClick={() => onCal(c.id)}>
                  <span className="nb-preview" aria-hidden="true"><CalSticker look={c.id} date={todayIso()} /></span>
                  <span className="nb-cellbtn__name">{c.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {tab === 'quote' && (
          <ul className="nb-grid">
            {QUOTE_TPLS.map((q) => (
              <li key={q.id}>
                <button type="button" className="nb-cellbtn" onClick={() => onQuote(q.id)}>
                  <span className="nb-preview" aria-hidden="true"><QuoteBody tpl={q.id} text="오늘의 한마디" source="" /></span>
                  <span className="nb-cellbtn__name">{q.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** 기사 탭: 발행한 기사 글 최신순, 달로 좁히기 → 고르면 모양 고르기 */
function ArticlePicker({ receipts, onPick }: { receipts: Receipt[]; onPick: (receiptId: string, look: ArticleLook) => void }) {
  const months = useMemo(() => [...new Set(receipts.map((r) => r.date.slice(0, 7)))].sort().reverse(), [receipts]);
  const [month, setMonth] = useState<string>('all');
  const [chosen, setChosen] = useState<Receipt | null>(null);
  const list = useMemo(
    () => [...receipts].filter((r) => month === 'all' || r.date.startsWith(month)).sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1)),
    [receipts, month],
  );
  if (!receipts.length) return <p className="nb-note">아직 발행한 기사 글이 없어요</p>;
  if (chosen) {
    return (
      <div>
        <button type="button" className="art__textbtn" onClick={() => setChosen(null)}>‹ 다른 기사 고르기</button>
        <p className="nb-note">모양 고르기</p>
        <ul className="nb-grid">
          {ARTICLE_LOOKS.map((l) => (
            <li key={l.id}>
              <button type="button" className="nb-cellbtn" onClick={() => onPick(chosen.id, l.id)}>
                <span className="nb-preview nb-preview--art" aria-hidden="true"><ArticleStickerStatic r={chosen} look={l.id} /></span>
                <span className="nb-cellbtn__name">{l.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div>
      <label className="nb-month">
        <span className="sr-only">달 고르기</span>
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="all">전체</option>
          {months.map((m) => <option key={m} value={m}>{Number(m.slice(0, 4))}년 {Number(m.slice(5))}월</option>)}
        </select>
      </label>
      <ul className="nb-artlist">
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" className="nb-artrow" onClick={() => setChosen(r)}>
              <span className="sched__thumb" aria-hidden="true">{r.photo.src && <img src={r.photo.src} alt="" />}</span>
              <span className="sched__body">
                <span className="sched__line sched__line--title">{r.memo}</span>
                <span className="sched__who">{r.date.replace(/-/g, '.')} · {r.author}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 모양 미리 보기: 아직 붙이기 전이라 context 대신 고른 기사 글을 바로 그린다 */
function ArticleStickerStatic({ r, look }: { r: Receipt; look: ArticleLook }) {
  return (
    <ArticleCtxOne r={r}>
      <ArticleSticker receiptId={r.id} look={look} />
    </ArticleCtxOne>
  );
}
function ArticleCtxOne({ r, children }: { r: Receipt; children: ReactNode }) {
  return <NotebookDataCtx.Provider value={{ receipts: [r], anniversary: '2000-01-01' }}>{children}</NotebookDataCtx.Provider>;
}

/** 말풍선 쓰기·고치기 */
export function BubbleComposer({ initial, onDone, onClose }: {
  initial?: { shape: BubbleShape; text: string; tail: TailDir };
  onDone: (v: { shape: BubbleShape; text: string; tail: TailDir }) => void;
  onClose: () => void;
}) {
  const [shape, setShape] = useState<BubbleShape>(initial?.shape ?? 'round');
  const [text, setText] = useState(initial?.text ?? '');
  const [tail, setTail] = useState<TailDir>(initial?.tail ?? 'bottom-left');
  const clean = text.trim();
  return (
    <Sheet title={initial ? '말풍선 고치기' : '말풍선'} onClose={onClose} className="sheet-box--glass" grabber>
      <fieldset className="nb-field">
        <legend className="stamp-sheet__label">모양</legend>
        <div className="nb-grid nb-grid--3">
          {BUBBLE_SHAPES.map((b) => (
            <button key={b.id} type="button" className="nb-cellbtn" aria-pressed={shape === b.id} aria-label={b.name} onClick={() => setShape(b.id)}>
              <span className="nb-preview" aria-hidden="true"><BubbleBody shape={b.id} text="안녕" tail="bottom-left" /></span>
            </button>
          ))}
        </div>
      </fieldset>
      <label className="stamp-sheet__label" htmlFor="bubble-text">한마디 ({countChars(text)}/{BUBBLE_MAX})</label>
      <textarea id="bubble-text" rows={2} className="stamp-sheet__input nb-textarea" value={text} placeholder="무슨 말을 할까?" onChange={(e) => setText(clip(e.target.value, BUBBLE_MAX))} />
      {shape !== 'cloud' && (
        <fieldset className="nb-field">
          <legend className="stamp-sheet__label">꼬리 방향</legend>
          <div className="nb-tails">
            {TAIL_DIRS.map((t) => (
              <button key={t} type="button" className={`nb-tailbtn nb-tailbtn--${t}`} aria-pressed={tail === t} aria-label={TAIL_NAMES[t]} onClick={() => setTail(t)} />
            ))}
            <span className="nb-tails__mid" aria-hidden="true" />
          </div>
        </fieldset>
      )}
      <div className="nb-live" aria-hidden="true"><BubbleBody shape={shape} text={clean || '미리 보기'} tail={tail} /></div>
      <button type="button" className="news-primary" disabled={!clean} onClick={() => onDone({ shape, text: clean, tail })}>{initial ? '고치기' : '붙이기'}</button>
    </Sheet>
  );
}

/** 인용글: 템플릿을 고르고 글은 직접 쓴다. 출처 줄 기본값 = 쓴 사람 닉네임 + 날짜 */
export function QuoteComposer({ initial, defaultSource, onDone, onClose }: {
  initial?: { tpl: QuoteTpl; text: string; source: string };
  defaultSource: string;
  onDone: (v: { tpl: QuoteTpl; text: string; source: string }) => void;
  onClose: () => void;
}) {
  const [tpl, setTpl] = useState<QuoteTpl>(initial?.tpl ?? 'bar');
  const [text, setText] = useState(initial?.text ?? '');
  const [source, setSource] = useState(initial?.source ?? defaultSource);
  const clean = text.trim();
  return (
    <Sheet title={initial ? '인용글 고치기' : '인용글'} onClose={onClose} className="sheet-box--glass" grabber>
      <fieldset className="nb-field">
        <legend className="stamp-sheet__label">템플릿</legend>
        <div className="nb-chips">
          {QUOTE_TPLS.map((q) => <button key={q.id} type="button" className="art__line-pill" aria-pressed={tpl === q.id} onClick={() => setTpl(q.id)}>{q.name}</button>)}
        </div>
      </fieldset>
      <label className="stamp-sheet__label" htmlFor="quote-text">글 ({countChars(text)}/{QUOTE_MAX})</label>
      <textarea id="quote-text" rows={2} className="stamp-sheet__input nb-textarea" value={text} placeholder="남기고 싶은 한 구절" onChange={(e) => setText(clip(e.target.value, QUOTE_MAX))} />
      <label className="stamp-sheet__label" htmlFor="quote-src">출처 줄 (지워도 돼요)</label>
      <input id="quote-src" className="stamp-sheet__input" autoComplete="off" value={source} onChange={(e) => setSource(clip(e.target.value, 20))} />
      <div className="nb-live" aria-hidden="true"><QuoteBody tpl={tpl} text={clean || '미리 보기'} source={source.trim()} /></div>
      <button type="button" className="news-primary" disabled={!clean} onClick={() => onDone({ tpl, text: clean, source: source.trim() })}>{initial ? '고치기' : '붙이기'}</button>
    </Sheet>
  );
}

/** 캘린더 스티커: 모양·날짜 바꾸기, 날짜 하나에 동그라미·하트 */
export function CalComposer({ initial, onDone, onClose }: {
  initial: { look: CalLook; date: IsoDate; mark?: CalMark };
  onDone: (v: { look: CalLook; date: IsoDate; mark?: CalMark }) => void;
  onClose: () => void;
}) {
  const [look, setLook] = useState<CalLook>(initial.look);
  const [date, setDate] = useState<IsoDate>(initial.date);
  const [markDate, setMarkDate] = useState<IsoDate>(initial.mark?.date ?? initial.date);
  const [shape, setShape] = useState<CalMark['shape'] | 'none'>(initial.mark?.shape ?? 'none');
  const mark = shape === 'none' ? undefined : { date: markDate, shape };
  return (
    <Sheet title="캘린더 스티커" onClose={onClose} className="sheet-box--glass" grabber>
      <div className="nb-chips">
        {CAL_LOOKS.map((c) => <button key={c.id} type="button" className="art__line-pill" aria-pressed={look === c.id} onClick={() => setLook(c.id)}>{c.name}</button>)}
      </div>
      <label className="stamp-sheet__label" htmlFor="cal-date">날짜</label>
      <input id="cal-date" type="date" className="stamp-sheet__input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      <fieldset className="nb-field">
        <legend className="stamp-sheet__label">표시 (기념일 등)</legend>
        <div className="nb-chips">
          {(['none', 'circle', 'heart'] as const).map((s) => (
            <button key={s} type="button" className="art__line-pill" aria-pressed={shape === s} onClick={() => setShape(s)}>{s === 'none' ? '없음' : s === 'circle' ? '동그라미' : '하트'}</button>
          ))}
        </div>
        {shape !== 'none' && <input aria-label="표시할 날짜" type="date" className="stamp-sheet__input" value={markDate} onChange={(e) => e.target.value && setMarkDate(e.target.value)} />}
      </fieldset>
      <div className="nb-live" aria-hidden="true"><CalSticker look={look} date={date} mark={mark} /></div>
      <button type="button" className="news-primary" onClick={() => onDone({ look, date, mark })}>저장</button>
    </Sheet>
  );
}

/** 카메라 아이콘 → 사진 찍기 / 앨범에서 고르기(최대 5장) / 붙여넣기(복사해 둔 그림이 있을 때만) */
export function PhotoMenu({ onCamera, onFiles, onClose }: {
  onCamera: () => void;
  onFiles: (files: Blob[]) => void;
  onClose: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteState, setPasteState] = useState<'idle' | 'none' | 'denied'>('idle');
  const canRead = typeof navigator !== 'undefined' && !!navigator.clipboard && 'read' in navigator.clipboard;
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].slice(0, 5);
    e.target.value = '';
    if (files.length) onFiles(files);
  };
  const paste = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const type = it.types.find((t) => t.startsWith('image/'));
        if (type) { onFiles([await it.getType(type)]); return; }
      }
      setPasteState('none');
    } catch {
      setPasteState('denied');
    }
  };
  return (
    <Sheet title="사진 넣기" onClose={onClose} className="sheet-box--glass" grabber>
      <input ref={fileRef} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} />
      <button type="button" className="nb-menurow" onClick={onCamera}>사진 찍기</button>
      <button type="button" className="nb-menurow" onClick={() => fileRef.current?.click()}>앨범에서 고르기 <span className="nb-menurow__note">최대 5장</span></button>
      <button type="button" className="nb-menurow" disabled={!canRead || pasteState === 'none'} onClick={() => void paste()}>
        붙여넣기 <span className="nb-menurow__note">복사해 둔 그림 · 누끼는 투명한 그대로</span>
      </button>
      {pasteState === 'none' && <p className="nb-note" role="status">복사해 둔 그림이 없어요</p>}
      {pasteState === 'denied' && <p className="nb-note" role="status">쪽의 빈 곳을 꾹 눌러 붙여넣기를 눌러 주세요</p>}
    </Sheet>
  );
}
