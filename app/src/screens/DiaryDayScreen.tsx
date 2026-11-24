import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type MutableRefObject } from 'react';
import type { Receipt } from '../data';
import { addDays, dday, isIsoDate, todayIso, type IsoDate } from '../lib/dates';
import { weekDays } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { backend, BackendError } from '../services';
import { useToast } from '../components/ui';
import { DecorBoard, type DecorApi } from '../components/diary/DecorBoard';
import { CameraIcon, StickerIcon, useDecorSheets, WidgetIcon } from '../components/diary/DecorTools';
import { DiaryNote, DraftArticle, ReceiptArticle, type DraftInput } from '../components/diary/DayArticle';
import { BottomNav, weekdayOf, type PaperTab } from '../components/paper';
import { DiaryMasthead, loadNote, longLabel, noteKey, rememberDiaryWeek, saveNote, draftRequested, useEntriesByDate } from './DiaryScreen';
import type { BoardData, Nav, Session } from '../App';
import './DiaryScreen.css';

/*
 * 다이어리 일기면 — 하루 = 신문 한 면, 영수증 한 장 = 기사 한 편 (2026-11-24 대표 결정: 시안 A안), 주소 /diary/2026-11-23
 * - 편성표(/diary)에서 줄을 누르면 온다. 왼쪽 위 '‹ 이번 주'로 돌아간다
 * - 머리: 이중선 → 'Diary' 면 제목 → 요일 색인(신문 목차처럼 세로선, 지금 날은 굵은 밑줄)
 * - 기사(components/diary/DayArticle.tsx): 시각·No.번호 → 한 줄 메모가 제목 → 바이라인 → 테이프 폴라로이드(도장)
 *   → 점선 정보 줄(장소·기분) → 내 첫 기사 아래에 손글씨 일기 본문. 기사 사이는 ✂ 절취선
 * - 쓰기: 빈 곳을 터치하거나 연필 → 그 자리에 빈 기사 틀. 제목·사진·장소·기분·일기를 채워 '발행'하면
 *   영수증이 되어 프린터에서 밀려 나온다(영수증을 열 때와 같은 애니메이션). '일기로만 두기'는 일기 글만 남긴다
 * - 일기 글은 날짜별로 이 기기(localStorage)에 저장 — 영수증과는 따로
 * - 꾸미기: 기사 위 한 겹(DecorBoard, 날짜별 저장). 스티커·사진·위젯 단추는 머리 오른쪽
 * - ← 밀면 다음 날, → 밀면 전날 (꾸미는 중·쓰는 중에는 쉰다). 아래 쪽번호 줄도 같은 일
 */

/** 이 안을 누르면 글쓰기를 열지 않는다 (단추·사진·꾸미기 조각·글 칸·기사 틀) */
const INTERACTIVE = 'button, a, input, textarea, select, label, [role="button"], .decor, .decor-layer *, .dart--draft';
const EN_DAY = { SUN: 'SUNDAY', MON: 'MONDAY', TUE: 'TUESDAY', WED: 'WEDNESDAY', THU: 'THURSDAY', FRI: 'FRIDAY', SAT: 'SATURDAY' } as const;
const EN_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const PRINT_MS = 2600; // .anim-unroll 2200ms + 잠깐 머무름

export function DiaryDayScreen({ session, board, nav, onOpen, onPublished, date }: {
  session: Session;
  board: BoardData;
  nav: Nav;
  onOpen: (r: Receipt) => void;
  /** 일기면에서 발행한 뒤 영수증 목록을 다시 불러온다 */
  onPublished: () => Promise<void>;
  date: string;
}) {
  const me = session.user!.id;
  const room = session.room!;
  const today = todayIso();
  const iso: IsoDate = isIsoDate(date) ? date : today;
  const [start] = useState(getWeekStart);
  const days = useMemo(() => weekDays(iso, start), [iso, start]);
  const list = useEntriesByDate(board).get(iso) ?? [];
  const myFirst = list.find((r) => r.authorId === me);
  useEffect(() => rememberDiaryWeek(iso), [iso]); // 편성표로 돌아가면 이 주를 보여 준다

  // ── 꾸미기 ──
  const [toast, showToast] = useToast(5000, 'calc(var(--nav-clearance) + 16px)');
  const [editing, setEditing] = useState(false);
  const decorApi = useRef<DecorApi | null>(null) as MutableRefObject<DecorApi | null>;
  const suggestions = useMemo(() => [...new Set(board.receipts.map((r) => r.memo.trim()).filter(Boolean))].slice(0, 5), [board.receipts]);
  const decor = useDecorSheets({ roomId: room.id, me, today: iso, dplus: dday(room.anniversary, iso), suggestions, api: decorApi, showToast });

  // ── 일기 글 (날짜별, 이 기기) ──
  const nKey = noteKey(room.id, iso);
  const [note, setNote] = useState(() => loadNote(nKey));
  const [noteFocus, setNoteFocus] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false); // 내 기사 아래 빈 일기 칸을 연 상태
  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  const onNoteChange = (text: string) => {
    setNote(text);
    saveNote(nKey, text);
  };

  // ── 빈 기사 틀 (일기면에서 바로 쓰기 → 발행) ──
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<false | 'alone' | 'error'>(false);
  const [printingId, setPrintingId] = useState<string>();
  const sessionId = useRef('');
  const canPublish = iso <= today; // 작성 화면과 같이 오늘 이후 날짜에는 발행하지 않는다
  const canPublishRef = useRef(canPublish);
  canPublishRef.current = canPublish;
  useEffect(() => {
    setNote(loadNote(nKey));
    setNoteOpen(false);
    setFailed(false);
    // 다른 화면의 하단 연필로 왔으면 바로 빈 기사 틀
    const want = draftRequested() && canPublishRef.current; // 지우지 않는다: 개발 모드에서 두 번 돌아도 같은 값
    setDrafting(want);
    if (want) {
      sessionId.current = crypto.randomUUID();
      void backend.logEvent('compose_open', { sessionId: sessionId.current }).catch(() => undefined);
    }
  }, [nKey]);

  const openDraft = () => {
    if (drafting) return;
    setFailed(false);
    setDrafting(true);
    // 사용 기록 (R12): 작성 화면과 같은 '작성 시작' 기록
    sessionId.current = crypto.randomUUID();
    void backend.logEvent('compose_open', { sessionId: sessionId.current }).catch(() => undefined);
  };
  const publish = async (input: DraftInput) => {
    setSending(true);
    setFailed(false);
    try {
      const out = await backend.publishReceipt({
        date: iso, dateSource: 'manual', memo: input.memo, place: input.place, mood: input.mood, photo: input.photo, sessionId: sessionId.current,
      });
      await onPublished();
      setDrafting(false);
      setPrintingId(out.id);
    } catch (e) {
      setFailed(e instanceof BackendError && e.code === 'alone' ? 'alone' : 'error'); // 쓴 내용은 틀 안에 그대로
    } finally {
      setSending(false);
    }
  };
  // 방금 발행한 기사로 화면을 옮기고, 다 나오면 프린터를 치운다
  useEffect(() => {
    if (!printingId) return;
    document.getElementById(`dart-${printingId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const t = window.setTimeout(() => setPrintingId(undefined), PRINT_MS);
    return () => window.clearTimeout(t);
  }, [printingId]);

  // ── 화면 높이에 맞추기: 기사가 하나면 사진 높이 = 남는 높이 (최소 120px, 최대 원래 크기) ──
  const fit = list.length === 1 && !drafting;
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    if (!fit) { sc.style.removeProperty('--fit-photo-h'); return; }
    const measure = () => {
      const img = sc.querySelector<HTMLElement>('.is-fit .dart__pola .dday__photo img, .is-fit .dart__noimg');
      const art = sc.querySelector<HTMLElement>('.dday__article');
      if (!img || !art) return;
      const full = (sc.clientWidth * 0.88 - 14) * 0.75; // 넓이 88% 폴라로이드 안 사진(4:3)
      // 기사 칸은 화면 높이만큼 늘어나 있으니, 실제 내용 끝(마지막 줄 아래)까지로 잰다
      const last = art.lastElementChild as HTMLElement | null;
      const content = last ? last.getBoundingClientRect().bottom - art.getBoundingClientRect().top + 10 : art.offsetHeight;
      const others = content - img.offsetHeight; // 사진 말고 나머지 높이
      const h = Math.max(72, Math.min(full, sc.clientHeight - others - 2));
      if (Math.abs(h - img.offsetHeight) > 1) sc.style.setProperty('--fit-photo-h', `${Math.floor(h)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sc);
    const art = sc.querySelector('.dday__article');
    if (art) ro.observe(art);
    return () => ro.disconnect();
  }, [fit, note, printingId, list.length]);

  const writing = drafting || noteFocus;
  const busyRef = useRef(false);
  busyRef.current = editing || writing;

  // ── 넘기기: 다음 날 ← / → 전날, 편성표로 ──
  const goDay = (n: -1 | 1) => {
    if (busyRef.current) return;
    slideTo(n > 0 ? 'next' : 'prev', () => nav({ name: 'diaryDay', date: addDays(iso, n) }, { replace: true }));
  };
  const pickDay = (d: IsoDate) => {
    if (d === iso) return;
    slideTo(d > iso ? 'next' : 'prev', () => nav({ name: 'diaryDay', date: d }, { replace: true }));
  };
  const back = () => slideTo('prev', () => nav({ name: 'diary' }));
  const rootRef = useRef<HTMLDivElement>(null);
  useSwipe(rootRef, { onLeft: () => goDay(1), onRight: () => goDay(-1) });

  const tab = (t: PaperTab) => {
    if (t === 'news') slideTo('prev', () => nav({ name: 'news' }));
    if (t === 'diary') back();
    if (t === 'write') openDraft(); // 작성 화면으로 가지 않고 이 날짜에 빈 기사 틀
  };

  const wd = weekdayOf(iso);
  const [, mm, dd] = iso.split('-').map(Number);
  const loading = board.status === 'loading' && !board.records.length;

  // 빈 곳 터치: 내 기사가 있으면 그 아래 일기 칸, 없으면 빈 기사 틀
  const onPageTap = (e: MouseEvent<HTMLDivElement>) => {
    if (editing || loading || drafting) return;
    if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
    if (myFirst || note) {
      setNoteOpen(true);
      noteRef.current?.focus();
      return;
    }
    openDraft();
  };
  const placeholder = iso === today ? '오늘 이야기를 적어 보세요' : '이날 이야기를 적어 보세요';
  const noteField = (autoFocus = false) => (
    <div className="dday__note">
      <DiaryNote
        noteRef={noteRef}
        value={note}
        onChange={onNoteChange}
        label={`${longLabel(iso)} 일기`}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onFocus={() => setNoteFocus(true)}
        onBlur={() => { setNoteFocus(false); if (!note.trim()) setNoteOpen(false); }}
      />
    </div>
  );

  return (
    <div ref={rootRef} className={`diary dday${editing ? ' is-decor-editing' : ''}${writing ? ' is-writing' : ''}`}>
      <DiaryMasthead
        title="Diary"
        sub="우리 일기면"
        meta={
          <>
            <button type="button" className="dmast__back" onClick={back}>‹ 이번 주</button>
            <span className="dmast__tools" role="group" aria-label={`${longLabel(iso)} 꾸미기`}>
              <button type="button" className="dmast__tool" aria-label="스티커 붙이기" title="스티커" onClick={() => decor.setOpen({ kind: 'stickers' })}><StickerIcon /></button>
              <button type="button" className="dmast__tool" aria-label="사진 찍어 붙이기" title="사진" onClick={() => decor.setOpen({ kind: 'camera' })}><CameraIcon size={22} /></button>
              <button type="button" className="dmast__tool" aria-label="위젯 붙이기" title="위젯" onClick={() => decor.setOpen({ kind: 'widgets' })}><WidgetIcon /></button>
            </span>
          </>
        }
      />

      <nav className="dday__index" aria-label="요일">
        {days.map((d) => (
          <button
            key={d}
            type="button"
            className="dday__indexbtn"
            aria-label={`${longLabel(d)}${d === today ? ', 오늘' : ''}`}
            aria-current={d === iso ? 'page' : undefined}
            onClick={() => pickDay(d)}
          >
            <span className="dday__indexname">{weekdayOf(d)}</span>
            <span className="dday__indexnum">{Number(d.slice(8))}</span>
          </button>
        ))}
      </nav>

      <div ref={scrollRef} className="dday__scroll" onClick={onPageTap}>
        <DecorBoard
          key={iso}
          roomId={room.id}
          scope={`day.${iso}`}
          className="day-decor"
          me={me}
          covered={false}
          ready={!loading}
          widgets={NO_WIDGETS}
          api={decorApi}
          onEditingChange={setEditing}
          onEditPiece={decor.editPiece}
          onOpenPhoto={() => nav({ name: 'album' })}
          onFillFrame={decor.fillFrame}
          onChangeStyle={decor.changeStyle}
        >
          {/* 기사가 하나뿐이면 사진 크기를 줄여 화면 높이에 딱 맞춘다 (2026-11-24 대표 요청) */}
          <div className={`dday__article${fit ? ' is-fit' : ''}`} aria-label={longLabel(iso)}>
            <p className="dday__dateline">
              {EN_DAY[wd]} · {EN_MON[mm - 1]} {dd}{iso === today ? ' · 오늘' : ''}
            </p>
            {loading ? (
              <p className="dday__empty" aria-busy="true">일기면을 불러오고 있어요</p>
            ) : (
              <>
                {list.map((r, i) => (
                  <div key={r.id} id={`dart-${r.id}`} className="dart-slot">
                    {i > 0 && <div className="dart-cut" aria-hidden="true" />}
                    <ReceiptArticle r={r} mine={r.authorId === me} createdAt={r.createdAt} onOpen={() => onOpen(r)} printing={printingId === r.id}>
                      {r === myFirst && (note || noteOpen || noteFocus) ? noteField(noteOpen && !note) : null}
                    </ReceiptArticle>
                  </div>
                ))}

                {/* 내 영수증이 없는 날의 일기 글 */}
                {!myFirst && !drafting && (note || noteOpen || noteFocus) && (
                  <>
                    {list.length > 0 && <div className="dart-cut" aria-hidden="true" />}
                    <section className="dart dart--note" aria-label="나의 일기">
                      <p className="dart__kicker"><span>일기 · 나</span></p>
                      {noteField(noteOpen && !note)}
                    </section>
                  </>
                )}

                {drafting && (
                  <>
                    {list.length > 0 && <div className="dart-cut" aria-hidden="true" />}
                    <DraftArticle
                      kicker={iso === today ? '오늘' : `${mm}월 ${dd}일`}
                      canPublish={canPublish}
                      sending={sending}
                      failed={failed}
                      onPublish={publish}
                      onClose={() => setDrafting(false)}
                      note={!myFirst ? noteField() : undefined}
                    />
                  </>
                )}

                {!list.length && !note && !drafting && !noteOpen && <p className="dday__empty">아직 영수증이 없는 날이에요</p>}
              </>
            )}
          </div>
        </DecorBoard>
      </div>

      <div className="dday__foot">
        <button type="button" className="dday__footbtn" onClick={() => goDay(-1)} aria-label={`전날, ${longLabel(addDays(iso, -1))}`}>‹ {Number(addDays(iso, -1).slice(8))}일 {weekdayOf(addDays(iso, -1))}</button>
        <span className="dday__footmid" aria-hidden="true">{mm}.{String(dd).padStart(2, '0')}</span>
        <button type="button" className="dday__footbtn" onClick={() => goDay(1)} aria-label={`다음 날, ${longLabel(addDays(iso, 1))}`}>{Number(addDays(iso, 1).slice(8))}일 {weekdayOf(addDays(iso, 1))} ›</button>
      </div>

      {!editing && !writing && <BottomNav current="diary" onNavigate={tab} />}
      {decor.sheets}
      {toast}
    </div>
  );
}

const NO_WIDGETS: never[] = [];
