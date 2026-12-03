import { useCallback, useEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react';
import type { DecorApi, WidgetDef } from './DecorBoard';
import { LineComposer, ListComposer, StickerPicker, StylePicker, TextComposer, WidgetPicker, type WidgetKind } from './sheets';
import { BubbleComposer, CalComposer, PhotoMenu, QuoteComposer, StickerDrawer } from './notebookSheets';
import type { Receipt } from '../../data';
import { prepareDecorPhoto } from '../../services/photos';
import { CameraSheet } from './CameraSheet';
import { fitPhotos, type ListKind, type Piece } from './pieces';
import { frameStyleOf, type FrameStyle, type ListStyle, type MemoStyle } from './styles';
import { savePhoto, type DiaryPhoto } from '../../services/diaryPhotos';

/*
 * 꾸미기 도구 (2026-11-23, 홈 DeskScreen에서 떼어 냄) — 홈 다이어리 판과 주간 다이어리(/diary)가 같이 쓴다
 * - useDecorSheets: 스티커·글씨·한 줄·위젯(메모장·리스트·포토프레임)·카메라 창을 열고, 고른 것을 DecorBoard에 붙인다
 * - DecorToolbar: 아래 떠 있는 붙이기 탭 (스티커 · + 사진 · 위젯)
 */

/** 붙이기 탭에서 연 창 */
export type Open =
  | { kind: 'stickers' }
  | { kind: 'text'; editing?: Extract<Piece, { type: 'text' }> }
  | { kind: 'line'; editing?: Extract<Piece, { type: 'line' }> }
  | { kind: 'widgets' }
  /** 위젯 스타일 고르기. change: 편집 화면에서 이미 붙인 위젯의 스타일 바꾸기 */
  | { kind: 'style'; widget: WidgetKind; change?: Piece }
  | { kind: 'memo'; style: MemoStyle; editing?: Extract<Piece, { type: 'memo' }> }
  | { kind: 'list'; list: ListKind; style: ListStyle; editing?: Extract<Piece, { type: 'list' }> }
  /** frameId·cell: 포토프레임의 그 칸부터 빈 칸을 채운다 (count장까지) */
  | { kind: 'camera'; frameId?: string; cell?: number; count?: number; toWidget?: boolean }
  /** 스티커 다이어리 (2026-12-03) */
  | { kind: 'photoMenu' }
  | { kind: 'bubble'; editing?: Extract<Piece, { type: 'bubble' }> }
  | { kind: 'quote'; tpl?: Extract<Piece, { type: 'quote' }>['tpl']; editing?: Extract<Piece, { type: 'quote' }> }
  | { kind: 'cal'; editing: Extract<Piece, { type: 'cal' }> }
  | null;

export function useDecorSheets({ roomId, me, meName = '', receipts, today, dplus, suggestions, api, showToast, widgets = [], onReceiptWidget, onPhotosSaved }: {
  roomId: string;
  me: string;
  /** 인용글 출처 줄 기본값 */
  meName?: string;
  /** 있으면 스티커 다이어리 서랍(그림·글씨·기사·캘린더·인용 탭) */
  receipts?: Receipt[];
  today: string;
  dplus: number;
  /** 한 줄 쓰기에서 골라 올 말 */
  suggestions: string[];
  api: MutableRefObject<DecorApi | null>;
  showToast: (msg: string) => void;
  /** 떼어 둔 위젯을 스티커 창에서 다시 붙일 수 있게 (홈) */
  widgets?: WidgetDef[];
  /** 위젯 창의 '영수증'. 없으면 위젯 창에서 영수증을 뺀다 */
  onReceiptWidget?: () => void;
  /** 카메라로 찍어 저장한 뒤 (홈: 사진 위젯에 최근 사진 보이기) */
  onPhotosSaved?: (saved: DiaryPhoto[]) => void | Promise<void>;
}) {
  const [open, setOpen] = useState<Open>(null);
  const close = useCallback(() => setOpen(null), []);

  const editPiece = (p: Piece) => {
    if (p.type === 'text') setOpen({ kind: 'text', editing: p });
    else if (p.type === 'line') setOpen({ kind: 'line', editing: p });
    else if (p.type === 'memo') setOpen({ kind: 'memo', style: p.style, editing: p });
    else if (p.type === 'list') setOpen({ kind: 'list', list: p.kind, style: p.style, editing: p });
    else if (p.type === 'bubble') setOpen({ kind: 'bubble', editing: p });
    else if (p.type === 'quote') setOpen({ kind: 'quote', editing: p });
    else if (p.type === 'cal') setOpen({ kind: 'cal', editing: p });
  };

  /** 앨범·붙여넣기로 고른 그림: 투명 배경은 그대로(누끼), 쪽 가운데에 조금씩 겹쳐 놓는다 */
  const addFiles = async (files: Blob[]) => {
    setOpen(null);
    let n = 0;
    for (const f of files.slice(0, 5)) {
      try {
        const p = await prepareDecorPhoto(f);
        const saved = await savePhoto(roomId, p.blob, p.w, p.h, today);
        api.current?.add({ type: 'photo', photoId: saved.id, date: saved.date, ...(p.cutout ? { cutout: true } : {}) });
        n++;
      } catch { /* 열 수 없는 그림은 건너뛴다 */ }
    }
    showToast(n ? `사진 ${n}장을 붙였어요.` : '이 그림은 열 수 없어요. 다른 그림을 골라 주세요.');
  };

  /** 포토프레임의 빈 칸 → 카메라 (그 칸부터 남은 빈 칸 수만큼 찍을 수 있다) */
  const fillFrame = (frameId: string, cell: number) => {
    const f = api.current?.getPiece(frameId);
    if (!f || f.type !== 'frame') return;
    const count = Math.max(1, f.photos.slice(cell).filter((x) => !x).length);
    setOpen({ kind: 'camera', frameId, cell, count });
  };

  const changeStyle = (p: Piece) => setOpen({ kind: 'style', widget: p.type === 'list' ? p.kind : (p.type as 'memo' | 'frame'), change: p });

  /** 스타일을 골랐을 때: 새로 붙이기(쓰기 창·카메라로) 또는 붙인 위젯의 스타일 바꾸기 */
  const pickStyle = (widget: WidgetKind, style: string, change?: Piece) => {
    const a = api.current;
    if (!a) return;
    if (change) {
      if (change.type === 'frame') a.update(change.id, { style: style as FrameStyle, photos: fitPhotos(change.photos, style as FrameStyle) });
      else if (change.type === 'memo') a.update(change.id, { style: style as MemoStyle });
      else if (change.type === 'list') a.update(change.id, { style: style as ListStyle });
      close();
      return;
    }
    if (widget === 'memo') setOpen({ kind: 'memo', style: style as MemoStyle });
    else if (widget === 'frame') {
      // 빈 액자를 먼저 붙이고 바로 카메라 (닫아도 액자는 남고, 빈 칸을 누르면 다시 찍기)
      const cells = frameStyleOf(style).cells;
      const frameId = a.add({ type: 'frame', style: style as FrameStyle, photos: Array(cells).fill(null), date: today, dplus });
      setOpen({ kind: 'camera', frameId, cell: 0, count: cells });
    } else {
      // 버킷·투두: 고른 디자인을 바로 화면에 붙이고 골라 둔다. 한 번 더 누르면 그 자리에서 쓴다 (2026-11-20 사용자 요청)
      // 버킷리스트는 붙인 해를 제목에 ('2026 버킷리스트')
      const id = a.add({ type: 'list', kind: widget, items: [], style: style as ListStyle, ...(widget === 'bucket' ? { year: new Date().getFullYear() } : {}) });
      a.focus(id);
      close();
    }
  };

  const quoteSource = () => {
    const [, m, d] = today.split('-').map(Number);
    return `${meName}, ${m}.${d}`.replace(/^, /, '');
  };

  const sheets = (
    <>
      {open?.kind === 'stickers' && receipts && (
        <StickerDrawer
          receipts={receipts}
          onClose={close}
          onArt={(art) => { api.current?.add({ type: 'art', art }); close(); }}
          onWrite={() => setOpen({ kind: 'text' })}
          onLine={() => setOpen({ kind: 'line' })}
          onArticle={(receiptId, look) => { api.current?.add({ type: 'article', receiptId, look }); close(); }}
          onCal={(look) => { api.current?.add({ type: 'cal', look, date: today }); close(); }}
          onQuote={(tpl) => setOpen({ kind: 'quote', tpl })}
        />
      )}
      {open?.kind === 'bubble' && (
        <BubbleComposer
          initial={open.editing}
          onClose={close}
          onDone={(v) => {
            if (open.editing) api.current?.update(open.editing.id, v);
            else api.current?.add({ type: 'bubble', ...v, by: me });
            close();
          }}
        />
      )}
      {open?.kind === 'quote' && (
        <QuoteComposer
          initial={open.editing ?? (open.tpl ? { tpl: open.tpl, text: '', source: quoteSource() } : undefined)}
          defaultSource={quoteSource()}
          onClose={close}
          onDone={(v) => {
            if (open.editing) api.current?.update(open.editing.id, v);
            else api.current?.add({ type: 'quote', ...v, by: me });
            close();
          }}
        />
      )}
      {open?.kind === 'cal' && (
        <CalComposer
          initial={open.editing}
          onClose={close}
          onDone={(v) => { api.current?.update(open.editing.id, v); close(); }}
        />
      )}
      {open?.kind === 'photoMenu' && (
        <PhotoMenu onClose={close} onCamera={() => setOpen({ kind: 'camera' })} onFiles={(f) => void addFiles(f)} />
      )}
      {open?.kind === 'stickers' && !receipts && (
        <StickerPicker
          onClose={close}
          hiddenWidgets={widgets.filter((w) => api.current?.hiddenWidgets().includes(w.id))}
          onRestore={(id) => { api.current?.showWidget(id); close(); }}
          onPick={(art) => { api.current?.add({ type: 'art', art }); close(); }}
          onWrite={() => setOpen({ kind: 'text' })}
        />
      )}
      {open?.kind === 'text' && (
        <TextComposer
          initial={open.editing}
          onClose={close}
          onDone={(t) => {
            if (open.editing) api.current?.update(open.editing.id, t);
            else api.current?.add({ type: 'text', ...t });
            close();
          }}
        />
      )}
      {open?.kind === 'line' && (
        <LineComposer
          initial={open.editing?.text}
          suggestions={suggestions}
          onClose={close}
          onDone={(text) => {
            if (open.editing) api.current?.update(open.editing.id, { text });
            else api.current?.add({ type: 'line', text, by: me });
            close();
          }}
        />
      )}
      {open?.kind === 'widgets' && (
        <WidgetPicker
          noReceipt={!onReceiptWidget}
          onClose={close}
          onPick={(k) => {
            if (k !== 'receipt') { setOpen({ kind: 'style', widget: k }); return; }
            close();
            onReceiptWidget?.();
          }}
        />
      )}
      {open?.kind === 'style' && (
        <StylePicker
          kind={open.widget}
          current={open.change && 'style' in open.change ? (open.change.style as string) : undefined}
          onClose={close}
          onBack={open.change ? undefined : () => setOpen({ kind: 'widgets' })}
          onPick={(st) => pickStyle(open.widget, st, open.change)}
        />
      )}
      {open?.kind === 'memo' && (
        <LineComposer
          memo
          initial={open.editing?.text}
          suggestions={suggestions}
          onClose={close}
          onDone={(text) => {
            if (open.editing) api.current?.update(open.editing.id, { text });
            else api.current?.add({ type: 'memo', text, style: open.style });
            close();
          }}
        />
      )}
      {open?.kind === 'list' && (
        <ListComposer
          kind={open.list}
          style={open.style}
          initial={open.editing?.items}
          onClose={close}
          onBack={open.editing ? undefined : () => setOpen({ kind: 'style', widget: open.list })}
          onDone={(items) => {
            if (open.editing) api.current?.update(open.editing.id, { items });
            else api.current?.add({ type: 'list', kind: open.list, items, style: open.style });
            close();
          }}
        />
      )}
      {open?.kind === 'camera' && (
        <CameraSheet
          count={open.count ?? 1}
          onClose={close}
          onDone={async (shots) => {
            const saved = [];
            // 사진 날짜 = 붙이는 장의 날짜 (포토프레임과 같은 규칙. 홈 판에서는 오늘)
            for (const sh of shots) saved.push(await savePhoto(roomId, sh.blob, sh.w, sh.h, today));
            const f = open.frameId ? api.current?.getPiece(open.frameId) : undefined;
            if (f && f.type === 'frame') {
              // 고른 칸부터 빈 칸을 차례로 채운다
              const photos = [...f.photos];
              let k = 0;
              for (let i = open.cell ?? 0; i < photos.length && k < saved.length; i++) if (!photos[i]) photos[i] = saved[k++].id;
              api.current?.update(f.id, { photos });
              showToast(`액자에 사진 ${k}장을 넣었어요.`);
            } else if (open.toWidget) {
              // 사진 위젯의 빈 자리에서 찍었으면 그 자리에 바로 보인다
              showToast('사진을 넣었어요. 사진을 누르면 사진첩에서 볼 수 있어요.');
            } else if (saved[0]) {
              api.current?.add({ type: 'photo', photoId: saved[0].id, date: saved[0].date });
              showToast('사진을 붙였어요. 사진을 누르면 사진첩에서 볼 수 있어요.');
            }
            if (saved.length) await onPhotosSaved?.(saved);
            close();
          }}
        />
      )}
    </>
  );

  return { open, setOpen, close, editPiece, fillFrame, changeStyle, addFiles, sheets };
}

/** 아래 떠 있는 붙이기 탭: 스티커 · + (사진) · 위젯 */
export function DecorToolbar({ onStickers, onCamera, onWidgets, className = '' }: {
  onStickers: () => void; onCamera: () => void; onWidgets: () => void; className?: string;
}) {
  const [addOpen, setAddOpen] = useState(false);
  return (
    <footer className={`diary-footer ${className}`}>
      <nav aria-label="붙이기 도구">
        <ul className="icon-nav">
          <li>
            <button type="button" className="icon-nav__btn" aria-label="스티커 붙이기" title="스티커" onClick={onStickers}>
              <StickerIcon />
            </button>
          </li>
          <li>
            <AddMenu
              open={addOpen}
              setOpen={setAddOpen}
              items={[{ key: 'camera', label: '사진', icon: <CameraIcon size={24} />, run: onCamera }]}
            />
          </li>
          <li>
            <button type="button" className="icon-nav__btn" aria-label="위젯 붙이기" title="위젯" onClick={onWidgets}>
              <WidgetIcon />
            </button>
          </li>
        </ul>
      </nav>
    </footer>
  );
}

/* ───────────────── 가운데 + : 둥글게 펼쳐지는 메뉴 ───────────────── */

type AddItem = { key: string; label: string; icon: ReactNode; run: () => void };

function AddMenu({ open, setOpen, items }: { open: boolean; setOpen: (v: boolean) => void; items: AddItem[] }) {
  const btn = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLDivElement>(null);

  // 열리면 첫 메뉴로 초점. Esc·바깥을 누르면 닫는다
  useEffect(() => {
    if (!open) return;
    first.current?.focus({ preventScroll: true });
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); }
    };
    const down = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', down);
    return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down); };
  }, [open, setOpen]);

  // + 위쪽 부채꼴에 고르게: 왼쪽 위 → 위 → 오른쪽 위
  const spread = 110;
  const angle = (i: number) => (items.length === 1 ? -90 : -90 - spread / 2 + (spread * i) / (items.length - 1));

  return (
    <div ref={wrap} className={`radial ${open ? 'is-open' : ''}`}>
      <ul id="add-menu" className="radial__menu" role="menu" aria-label="붙이기">
        {items.map((it, i) => (
          <li key={it.key} role="none" style={{ '--a': `${angle(i)}deg`, '--i': i } as CSSProperties}>
            <button
              ref={i === 0 ? first : undefined}
              type="button"
              role="menuitem"
              className="radial__item"
              tabIndex={open ? 0 : -1}
              aria-hidden={!open}
              onClick={() => { setOpen(false); it.run(); }}
            >
              <span className="radial__icon">{it.icon}</span>
              <span className="radial__label">{it.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <button
        ref={btn}
        type="button"
        className="icon-nav__btn icon-nav__btn--camera radial__toggle"
        aria-label={open ? '붙이기 메뉴 닫기' : '붙이기 메뉴 열기'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="add-menu"
        onClick={() => setOpen(!open)}
      >
        <PlusIcon />
      </button>
    </div>
  );
}

/* ───────────────── 아이콘 ───────────────── */

export function StickerIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-9-9" /><path d="M12 3v5a4 4 0 0 0 4 4h5z" fill="#f6e39b" />
      <circle cx="7.6" cy="12.6" r="1" fill="currentColor" stroke="none" /><circle cx="10.8" cy="12.6" r="1" fill="currentColor" stroke="none" />
      <path d="M7 16.2c1.3 1.4 3.4 1.4 4.6 0" />
    </svg>
  );
}

export function CameraIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.4" /><path d="M17.6 10.6h.01" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** 포토프레임: 네컷 */
export function FrameIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2.5" width="12" height="19" rx="1.2" /><path d="M8 5h8v3.5H8zM8 10.2h8v3.5H8zM8 15.4h8v3.2H8z" />
    </svg>
  );
}

/** 말풍선 */
export function BubbleIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5h16v10H10l-4.5 3.5V15.5H4z" /><path d="M8 9.5h8M8 12h5" />
    </svg>
  );
}

/** 위젯: 둥근 네모 넷 (휴대폰 홈 화면 위젯 모양) */
export function WidgetIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2.2" fill="#f6e39b" />
      <rect x="13" y="3.5" width="7.5" height="7.5" rx="2.2" />
      <rect x="3.5" y="13" width="7.5" height="7.5" rx="2.2" />
      <rect x="13" y="13" width="7.5" height="7.5" rx="3.75" fill="#f7b3c8" />
    </svg>
  );
}
