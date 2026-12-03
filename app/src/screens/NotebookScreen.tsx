import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { dday, todayIso } from '../lib/dates';
import { clearPageDecor, loadNotebook, newPage, PAGE_BGS, pageHasPieces, saveNotebook, type NotebookPage } from '../lib/notebook';
import { useToast, Sheet } from '../components/ui';
import { DecorBoard, type DecorApi } from '../components/diary/DecorBoard';
import { BubbleIcon, CameraIcon, FrameIcon, StickerIcon, useDecorSheets } from '../components/diary/DecorTools';
import { NotebookDataCtx } from '../components/diary/notebookPieces';
import { WEEKDAY_KO, weekdayOf } from '../components/paper';
import { backend } from '../services';
import { canShareFiles, downloadFile, renderPagePng, shareFile } from '../services/exportImage';
import { toIso } from '../lib/dates';
import type { BoardData, Nav, Session } from '../App';
import './NotebookScreen.css';

/*
 * 스티커 다이어리 (기획서 6-7, design.md 6장, 2026-12-03), 주소 /notebook
 * - 신문 틀 없이 쪽 전체에 스티커를 붙이는 공책. 꾸미기는 여기서만 한다
 * - 여는 길: 캘린더 위쪽 공책 아이콘 / 설정 "밀어서 열 화면"을 다이어리로. 하단 메뉴에는 없다
 * - 쪽: 날짜에 묶이지 않는다. ‹ › 단추로만 넘긴다(손가락으로 밀면 스티커가 움직이므로). [+] 새 쪽
 * - 도구 줄(아이콘만): 스티커 · 카메라 · 포토프레임 · 말풍선. 꾸미는 동안 쪽 넘기기 줄은 숨는다
 * - 쪽 메뉴(⋯): 바탕 고르기 · 이미지로 저장 · 공유 · 쪽 지우기
 */
export function NotebookScreen({ session, board, nav }: { session: Session; board: BoardData; nav: Nav }) {
  const room = session.room!;
  const me = session.user!.id;
  const today = todayIso();
  const [store, setStore] = useState(() => loadNotebook(room.id));
  const idx = Math.max(0, store.pages.findIndex((p) => p.id === store.last));
  const page: NotebookPage = store.pages[store.last ? idx : store.pages.length - 1];
  const at = store.pages.indexOf(page);
  const update = (next: typeof store) => { setStore(next); saveNotebook(room.id, next); };
  const goto = (i: number) => update({ ...store, last: store.pages[i].id });

  const [toast, showToast] = useToast(4000, 'calc(96px + env(safe-area-inset-bottom))');
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [exporting, setExporting] = useState(false);
  const decorApi = useRef<DecorApi | null>(null) as MutableRefObject<DecorApi | null>;
  const boardRef = useRef<HTMLDivElement | null>(null);
  const suggestions = useMemo(() => [...new Set(board.receipts.map((r) => r.memo.trim()).filter(Boolean))].slice(0, 5), [board.receipts]);
  const decor = useDecorSheets({
    roomId: room.id, me, meName: session.profile?.nickname, receipts: board.receipts,
    today, dplus: dday(room.anniversary, today), suggestions, api: decorApi, showToast,
  });

  // 쪽의 빈 곳에서 붙여넣기(꾹 눌러 붙여넣기, 컴퓨터는 Ctrl+V): 복사해 둔 그림을 투명한 그대로
  const addFiles = useRef(decor.addFiles);
  addFiles.current = decor.addFiles;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as Element | null)?.closest?.('input, textarea, [contenteditable]')) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      void addFiles.current(files);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  const created = toIso(new Date(page.createdAt));
  const [, cm, cd] = created.split('-').map(Number);
  const hasPieces = pageHasPieces(room.id, page.id);
  const back = () => (window.history.length > 1 ? window.history.back() : nav({ name: 'calendar' }));

  const exportPage = async (how: 'save' | 'share') => {
    if (!boardRef.current || exporting) return;
    setMenu(false);
    setExporting(true);
    void backend.logEvent(how === 'save' ? 'image_save' : 'image_share').catch(() => undefined);
    try {
      const file = await renderPagePng(boardRef.current, `uriduri-diary-${created}-${at + 1}.png`);
      if (how === 'save') { downloadFile(file); showToast('이미지로 저장했어요'); }
      else await shareFile(file, '우리두리 다이어리');
    } catch {
      showToast(how === 'save' ? '이미지를 만들지 못했어요. 다시 시도해 주세요.' : '공유하지 못했어요. 이미지로 저장해서 보내 주세요.');
    } finally {
      setExporting(false);
    }
  };
  const deletePage = () => {
    clearPageDecor(room.id, page.id);
    const pages = store.pages.filter((p) => p.id !== page.id);
    const next = pages.length ? pages : [newPage()];
    update({ pages: next, last: next[Math.min(at, next.length - 1)].id });
    setConfirmDel(false);
    setMenu(false);
    showToast('쪽을 지웠어요');
  };

  return (
    <NotebookDataCtx.Provider value={{ receipts: board.receipts, anniversary: room.anniversary }}>
      <div className={`nb${editing ? ' is-editing' : ''}`}>
        <header className="nb__head" data-no-export>
          <button type="button" className="nb__iconbtn" aria-label="뒤로" onClick={back}>‹</button>
          <h1 className="sr-only">스티커 다이어리 {at + 1}쪽</h1>
          {!editing && (
            <div className="nb__pager">
              <button type="button" className="nb__iconbtn" aria-label="앞 쪽" disabled={at === 0} onClick={() => goto(at - 1)}>‹</button>
              <span className="nb__pageinfo">{cm}월 {cd}일 ({WEEKDAY_KO[weekdayOf(created)].slice(0, 1)}) · {at + 1}쪽</span>
              <button type="button" className="nb__iconbtn" aria-label="다음 쪽" disabled={at === store.pages.length - 1} onClick={() => goto(at + 1)}>›</button>
            </div>
          )}
          <span className="nb__headtools">
            <button type="button" className="nb__iconbtn" aria-label="새 쪽" onClick={() => { const p = newPage(); update({ pages: [...store.pages, p], last: p.id }); }}>+</button>
            <button type="button" className="nb__iconbtn" aria-label="쪽 메뉴" aria-haspopup="dialog" onClick={() => setMenu(true)}>⋯</button>
          </span>
        </header>

        <div className="nb__paper">
          <DecorBoard
            key={page.id}
            boardRef={boardRef}
            roomId={room.id}
            scope={`page.${page.id}`}
            className={`nb-page nb-page--${page.bg}`}
            me={me}
            covered={false}
            ready={board.status !== 'loading'}
            widgets={NO_WIDGETS}
            api={decorApi}
            onEditingChange={setEditing}
            onEditPiece={decor.editPiece}
            onOpenPhoto={() => undefined}
            onFillFrame={decor.fillFrame}
            onChangeStyle={decor.changeStyle}
            onOpenArticle={(id) => { const r = board.receipts.find((x) => x.id === id); if (r) nav({ name: 'diaryDay', date: r.date }); }}
          >
            <span className="sr-only">{cm}월 {cd}일에 만든 {at + 1}쪽. 꾹 누르면 붙인 것을 옮기고 고칠 수 있어요.</span>
          </DecorBoard>
        </div>

        {!editing && (
          <nav className="nb__tools" aria-label="꾸미기 도구" data-no-export>
            <button type="button" className="nb__tool" aria-label="스티커" onClick={() => decor.setOpen({ kind: 'stickers' })}><StickerIcon /></button>
            <button type="button" className="nb__tool" aria-label="사진" onClick={() => decor.setOpen({ kind: 'photoMenu' })}><CameraIcon size={24} /></button>
            <button type="button" className="nb__tool" aria-label="포토프레임" onClick={() => decor.setOpen({ kind: 'style', widget: 'frame' })}><FrameIcon /></button>
            <button type="button" className="nb__tool" aria-label="말풍선" onClick={() => decor.setOpen({ kind: 'bubble' })}><BubbleIcon /></button>
          </nav>
        )}

        {menu && (
          <Sheet title={`${at + 1}쪽`} onClose={() => setMenu(false)}>
            <fieldset className="nb-field">
              <legend className="stamp-sheet__label">쪽 바탕</legend>
              <div className="nb-chips">
                {PAGE_BGS.map((b) => (
                  <button key={b.id} type="button" className="art__line-pill" aria-pressed={page.bg === b.id} onClick={() => update({ ...store, pages: store.pages.map((p) => (p.id === page.id ? { ...p, bg: b.id } : p)) })}>
                    {b.name}
                  </button>
                ))}
              </div>
            </fieldset>
            <button type="button" className="nb-menurow" disabled={!hasPieces || exporting} onClick={() => void exportPage('save')}>이미지로 저장</button>
            {canShareFiles() && <button type="button" className="nb-menurow" disabled={!hasPieces || exporting} onClick={() => void exportPage('share')}>공유</button>}
            {confirmDel ? (
              <div className="fivew__ask" role="group" aria-label="쪽 지우기 확인">
                <p>이 쪽과 붙인 것을 모두 지울까요? 되돌릴 수 없어요.</p>
                <button type="button" className="art__line-pill" onClick={deletePage}>지우기</button>
                <button type="button" className="art__textbtn" onClick={() => setConfirmDel(false)}>그대로 두기</button>
              </div>
            ) : (
              <button type="button" className="nb-menurow nb-menurow--danger" onClick={() => setConfirmDel(true)}>쪽 지우기</button>
            )}
          </Sheet>
        )}
        {decor.sheets}
        {toast}
      </div>
    </NotebookDataCtx.Provider>
  );
}

const NO_WIDGETS: never[] = [];
