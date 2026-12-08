import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { addDays, dday, isIsoDate, todayIso, type IsoDate } from '../lib/dates';
import { weekDays } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { clearDraft, loadDraft } from '../lib/drafts';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { backend, BackendError } from '../services';
import { DeleteSheet, DraftArticle, NewsArticle, type DraftInput } from '../components/diary/DayArticle';
import { BottomNav, NewsHeader, weekdayOf, type PaperTab } from '../components/paper';
import { draftRequested, longLabel, useEntriesByDate } from './diaryShared';
import type { BoardData, Nav, Session } from '../App';
import type { Receipt } from '../data';
import './DiaryScreen.css';

/*
 * 일기면 — 하루 = 신문 한 면 (기획서 5장·6-1, 2026-12-03), 주소 /diary/2026-12-02
 * - 머리: 신문 제호(The UriDuri Times · 이중선 · 제N호 발행 줄) → 요일 색인(지금 날은 굵은 밑줄) (2026-12-05)
 * - 그날의 기사 글(NewsArticle)이 쓴 순서대로. 기사 사이는 점선 절취선
 * - 빈 곳이나 하단 쓰기를 누르면 그 자리에 빈 기사 글 틀(DraftArticle). 발행하면 프린터에서 밀려 나온다
 * - 일기면은 꾸미지 않는다 (꾸미기는 스티커 다이어리에서만)
 * - 내 기사 글을 꾹 누르면 수정하기 · 삭제하기 (2026-12-08). 수정은 그 자리에서 쓰는 틀로, 삭제는 지우기 시트로
 * - 좌우로 밀면 날짜가 아니라 하단 메뉴 탭으로: → 밀면 홈 (쓰는 중에는 쉰다). 날짜는 ‹ › 단추와 요일 줄로
 */

/** 이 안을 누르면 글쓰기를 열지 않는다 */
const INTERACTIVE = 'button, a, input, textarea, select, label, [role="button"], .art';
const EN_DAY = { SUN: 'SUNDAY', MON: 'MONDAY', TUE: 'TUESDAY', WED: 'WEDNESDAY', THU: 'THURSDAY', FRI: 'FRIDAY', SAT: 'SATURDAY' } as const;
const EN_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const PRINT_MS = 2600; // .anim-unroll 2200ms + 잠깐 머무름

export function DiaryDayScreen({ session, board, nav, onPublished, date }: {
  session: Session;
  board: BoardData;
  nav: Nav;
  /** 기사 글 상세는 없앴다 (2026-12-08). 예전 연결을 위해 받기만 한다 */
  onOpen?: (r: Receipt) => void;
  /** 발행·반응 뒤 기사 글 목록을 다시 불러온다 */
  onPublished: () => Promise<void>;
  date: string;
}) {
  const me = session.user!.id;
  const room = session.room!;
  const partner = room.members.find((m) => m.id !== me);
  const self = room.members.find((m) => m.id === me) ?? { id: me, nickname: session.profile?.nickname ?? '', gender: session.profile?.gender };
  const today = todayIso();
  const iso: IsoDate = isIsoDate(date) ? date : today;
  const [start] = useState(getWeekStart);
  const days = useMemo(() => weekDays(iso, start), [iso, start]);
  const thisWeek = useMemo(() => new Set(weekDays(today, start)), [today, start]);
  const list = useEntriesByDate(board).get(iso) ?? [];

  // ── 빈 기사 글 틀 ──
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<false | 'alone' | 'error'>(false);
  const [printingId, setPrintingId] = useState<string>();
  const sessionId = useRef('');
  const canPublish = iso <= today;
  const startSession = () => {
    // 사용 기록 (R12): '작성 시작'
    sessionId.current = crypto.randomUUID();
    void backend.logEvent('compose_open', { sessionId: sessionId.current }).catch(() => undefined);
  };
  useEffect(() => {
    setFailed(false);
    // 하단 쓰기로 왔거나, 이날 저장만 해 둔 글이 있으면 틀을 펼친다
    const d = loadDraft(room.id, me, iso);
    const want = draftRequested() || !!(d.memo.trim() || d.body.trim());
    setDrafting(want);
    if (want) startSession();
  }, [iso, room.id, me]);

  const openDraft = () => {
    if (drafting) {
      document.querySelector('.art--draft')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    setFailed(false);
    setDrafting(true);
    startSession();
  };
  const publish = async (input: DraftInput) => {
    if (!input.photo) return;
    setSending(true);
    setFailed(false);
    try {
      const out = await backend.publishReceipt({
        date: iso, dateSource: 'manual', memo: input.memo, body: input.body, fiveW: input.fiveW, photo: input.photo, sessionId: sessionId.current,
      });
      clearDraft(room.id, me, iso);
      await onPublished();
      setDrafting(false);
      setPrintingId(out.id);
    } catch (e) {
      setFailed(e instanceof BackendError && e.code === 'alone' ? 'alone' : 'error'); // 쓴 내용은 틀 안에 그대로
    } finally {
      setSending(false);
    }
  };
  useEffect(() => {
    if (!printingId) return;
    document.getElementById(`dart-${printingId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const t = window.setTimeout(() => setPrintingId(undefined), PRINT_MS);
    return () => window.clearTimeout(t);
  }, [printingId]);

  // ── 꾹 누르기 메뉴: 수정하기 · 삭제하기 ──
  const [editId, setEditId] = useState<string>();
  const [editSending, setEditSending] = useState(false);
  const [editFailed, setEditFailed] = useState<false | 'error'>(false);
  const [delId, setDelId] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const [delFailed, setDelFailed] = useState(false);
  useEffect(() => { setEditId(undefined); setDelId(undefined); }, [iso]);
  const saveEdit = async (r: Receipt, input: DraftInput) => {
    const rec = board.records.find((x) => x.id === r.id);
    if (!rec) return;
    setEditSending(true);
    setEditFailed(false);
    try {
      await backend.updateReceipt(r.id, {
        date: rec.date, dateSource: rec.dateSource, memo: input.memo, place: rec.place, mood: rec.mood,
        body: input.body, fiveW: input.fiveW ?? rec.fiveW, photo: input.photo,
      });
      await onPublished();
      setEditId(undefined);
    } catch {
      setEditFailed('error'); // 고친 내용은 틀 안에 그대로
    } finally {
      setEditSending(false);
    }
  };
  const removeArticle = async () => {
    if (!delId) return;
    setDeleting(true);
    setDelFailed(false);
    try {
      await backend.deleteReceipt(delId);
      await onPublished();
      setDelId(undefined);
    } catch {
      setDelFailed(true);
    } finally {
      setDeleting(false);
    }
  };

  const busyRef = useRef(false);
  busyRef.current = drafting || !!editId;

  // ── 넘기기: 다음 날 / 전날 (단추·요일 줄) ──
  const goDay = (n: -1 | 1) => {
    if (busyRef.current) return;
    slideTo(n > 0 ? 'next' : 'prev', () => nav({ name: 'diaryDay', date: addDays(iso, n) }, { replace: true }));
  };
  const pickDay = (d: IsoDate) => {
    if (d === iso) return;
    slideTo(d > iso ? 'next' : 'prev', () => nav({ name: 'diaryDay', date: d }, { replace: true }));
  };
  const rootRef = useRef<HTMLDivElement>(null);
  // 밀면 날짜가 아니라 화면 전체가 하단 메뉴 앞 칸(홈)으로 (2026-12-07). 오늘의 기록이 마지막 칸이라 ← 밀기는 없다
  useSwipe(rootRef, { onRight: () => { if (!busyRef.current) slideTo('prev', () => nav({ name: 'news' })); } });

  const tab = (t: PaperTab) => {
    if (t === 'calendar') slideTo('prev', () => nav({ name: 'calendar' }));
    if (t === 'home') slideTo('prev', () => nav({ name: 'news' }));
    if (t === 'today' && iso !== today) slideTo(iso < today ? 'next' : 'prev', () => nav({ name: 'diaryDay', date: today }, { replace: true }));
  };

  const wd = weekdayOf(iso);
  const [, mm, dd] = iso.split('-').map(Number);
  const loading = board.status === 'loading' && !board.records.length;

  const onPageTap = (e: MouseEvent<HTMLDivElement>) => {
    if (loading || drafting) return;
    if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
    openDraft();
  };

  return (
    <div ref={rootRef} className={`diary dday${drafting ? ' is-writing' : ''}`}>
      {/* 머리: 신문 제호 (2026-12-05 사용자 요청 — 'Diary / 우리 일기' 면 제목 대신 홈과 같은 제호로 신문임이 바로 보이게) */}
      <NewsHeader
        names={[session.profile?.nickname ?? '', ...(partner ? [partner.nickname] : [])]}
        dplus={dday(room.anniversary, iso)}
        back={<button type="button" className="dmast__back" onClick={() => slideTo('prev', () => nav({ name: 'calendar' }))}>‹ 캘린더</button>}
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

      <div className="dday__scroll" onClick={onPageTap}>
        <div className="dday__article" aria-label={longLabel(iso)}>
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
                  {editId === r.id ? (
                    <DraftArticle
                      iso={r.date}
                      roomId={room.id}
                      me={me}
                      partnerName={partner?.nickname}
                      canPublish
                      sending={editSending}
                      failed={editFailed}
                      onPublish={(input) => void saveEdit(r, input)}
                      onClose={() => { setEditId(undefined); setEditFailed(false); }}
                      editing={{ no: r.no, memo: r.memo, body: r.body, fiveW: r.fiveW, photoSrc: r.photo.src }}
                    />
                  ) : (
                    <NewsArticle
                      r={r}
                      me={me}
                      self={self}
                      partner={partner}
                      printing={printingId === r.id}
                      canPick={thisWeek.has(r.date)}
                      onChanged={onPublished}
                      onEdit={() => { setDrafting(false); setEditFailed(false); setEditId(r.id); }}
                      onDelete={() => { setDelFailed(false); setDelId(r.id); }}
                    />
                  )}
                </div>
              ))}

              {drafting && (
                <>
                  {list.length > 0 && <div className="dart-cut" aria-hidden="true" />}
                  <DraftArticle
                    iso={iso}
                    roomId={room.id}
                    me={me}
                    author={session.profile?.nickname ?? ''}
                    dplus={dday(room.anniversary, iso)}
                    partnerName={partner?.nickname}
                    canPublish={canPublish}
                    sending={sending}
                    failed={failed}
                    onPublish={publish}
                    onClose={() => setDrafting(false)}
                  />
                </>
              )}

              {list.length > 0 && !drafting && (
                <button type="button" className="dday__empty dday__empty-btn dday__more" onClick={openDraft}>
                  + 기사 글 더 쓰기
                </button>
              )}
              {!list.length && !drafting && (
                <button type="button" className="dday__empty dday__empty-btn dday__empty-btn--center" onClick={openDraft}>
                  <span>아직 기사 글이 없는 날이에요</span>
                  <span className="dday__empty-hint">눌러서 쓰기</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="dday__foot">
        <button type="button" className="dday__footbtn" onClick={() => goDay(-1)} aria-label={`전날, ${longLabel(addDays(iso, -1))}`}>‹ {Number(addDays(iso, -1).slice(8))}일 {weekdayOf(addDays(iso, -1))}</button>
        <span className="dday__footmid" aria-hidden="true">{mm}.{String(dd).padStart(2, '0')}</span>
        <button type="button" className="dday__footbtn" onClick={() => goDay(1)} aria-label={`다음 날, ${longLabel(addDays(iso, 1))}`}>{Number(addDays(iso, 1).slice(8))}일 {weekdayOf(addDays(iso, 1))} ›</button>
      </div>

      {/* 일기면은 어느 날이든 '오늘의 기록' 칸이 선택된 채로 — 날짜를 넘겨도 메뉴 선택이 풀리지 않게 (2026-12-03 사용자 요청) */}
      {!drafting && !editId && <BottomNav current="today" onNavigate={tab} />}
      {delId && <DeleteSheet deleting={deleting} failed={delFailed} onKeep={() => setDelId(undefined)} onDelete={() => void removeArticle()} />}
    </div>
  );
}
