// Dear Diary (v7) — 하루 한 장. 그날 기록을 쓰고, 상대 기록에 반응한다.
// 기준: prd v7 6-2, 핸드오프 4·5·7·8장, 시안 design/uriduri/ui/src/screens/Diary.tsx, dev/uriduri/prompts/02-Dear-Diary.md
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { backend, type DiaryWeek, type Entry, type Gender, type Member, type PreparedPhoto, type Reply } from '../../services';
import { preparePhoto } from '../../services/photos';
import { todayIso, type IsoDate } from '../../lib/dates';
import { clampDay, datelineEn, dayCellLabel, dayThread, fmtTime, isValidReply, isValidTitle, mondayOf, weekDays, DIARY_LIMITS, WEEK_EN } from '../../lib/diary';
import { addDays } from '../../lib/dates';
import { countChars } from '../../lib/text';
import { useSwipe } from '../../lib/useSwipe';
import { useNav } from '../../components/v7/nav';
import { BottomNav, Busy, Dateline, Dialog, Icon, Masthead, NAV_CLEARANCE, Photo, PrimaryButton, Screen, Sheet, SoftButton, Status } from '../../components/v7/ui';
import { flash } from './diaryFlash';

export type Who = { me: string; meName: string; meGender?: Gender; partner?: Member };

type Ui =
  | { kind: 'none' }
  | { kind: 'sheet'; id: string }
  | { kind: 'menu'; id: string }
  | { kind: 'delete'; id: string }
  | { kind: 'replyMenu'; id: string }
  | { kind: 'deleteReply'; id: string };

export function DiaryScreen({ date, who }: { date: string; who: Who }) {
  const nav = useNav();
  const today = todayIso();
  const picked = clampDay(date, today);
  const thisMonday = mondayOf(today);

  // 주소의 날짜가 틀렸거나 오늘 뒤면 고친 주소로 바꿔 둔다
  useEffect(() => {
    if (picked !== date) nav({ name: 'diaryDay', date: picked }, { replace: true });
  }, [picked, date, nav]);

  /* 보고 있는 주. 시안처럼 주를 넘겨도 고른 날은 그대로 둔다(02-Dear-Diary 4장, 기록에 적음) */
  const [ws, setWs] = useState(() => mondayOf(picked));
  useEffect(() => setWs(mondayOf(picked)), [picked]);

  /* ───────── 데이터 ───────── */
  const [weeks, setWeeks] = useState<Record<IsoDate, DiaryWeek>>({});
  const [loadErr, setLoadErr] = useState(false);
  const want = useMemo(() => [...new Set([mondayOf(picked), ws])], [picked, ws]);
  const wantRef = useRef(want);
  wantRef.current = want;
  const reload = useCallback(async (mondays: IsoDate[] = wantRef.current) => {
    try {
      const got = await Promise.all(mondays.map((m) => backend.listWeek(m)));
      setWeeks((old) => {
        const next = { ...old };
        mondays.forEach((m, i) => (next[m] = got[i]));
        return next;
      });
      setLoadErr(false);
    } catch {
      setLoadErr(true);
    }
  }, []);
  useEffect(() => {
    void reload(want);
  }, [want, reload]);
  // 상대(다른 창)가 저장하면 새로 고침 없이 다시 그린다
  useEffect(() => backend.onChange(() => void reload()), [reload]);

  const dayWeek = weeks[mondayOf(picked)];
  const loading = !dayWeek;
  const dayEntries = useMemo(() => (dayWeek?.entries ?? []).filter((e) => e.date === picked), [dayWeek, picked]);
  const thread = useMemo(() => dayThread(dayEntries, dayWeek?.replies ?? []), [dayEntries, dayWeek]);
  const entryById = (id: string): Entry | undefined => Object.values(weeks).flatMap((w) => w.entries).find((e) => e.id === id);

  /* 사진 주소 */
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    for (const e of dayEntries) {
      const k = `${e.photoPath}@${e.updatedAt}`;
      if (urls[k]) continue;
      backend
        .entryPhotoUrl(e.photoPath)
        .then((u) => setUrls((o) => ({ ...o, [k]: u })))
        .catch(() => {});
    }
  }, [dayEntries]); // eslint-disable-line react-hooks/exhaustive-deps
  const photoOf = (e: Entry) => urls[`${e.photoPath}@${e.updatedAt}`];

  /* ───────── 화면 상태 ───────── */
  const [ui, setUi] = useState<Ui>({ kind: 'none' });
  const close = () => setUi({ kind: 'none' });
  const [editing, setEditing] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyEdit, setReplyEdit] = useState<string | null>(null); // 고치는 내 답글
  const [replyText, setReplyText] = useState(''); // 하트를 눌러도 남는다 (화면 위쪽에 둔다)
  const [replyErr, setReplyErr] = useState(false);
  const [status, setStatus] = useState<string | undefined>();
  const [posted] = useState(() => flash.peekPosted());
  useEffect(() => flash.clearPosted(), []);
  const writing = !!replyTo || !!editing;

  useEffect(() => {
    if (loading) setStatus('불러오는 중');
    else if (posted) setStatus('올렸어요');
    else setStatus((s) => (s === '불러오는 중' ? undefined : s));
  }, [loading, posted]);

  // 대화 맨 아래(새 카드·답글 입력줄)가 보이게. 홈 1면에서 왔으면 처음 한 번은 그 카드가 보이게 (01-홈 4장)
  const scrollRef = useRef<HTMLElement>(null);
  const [showId] = useState(() => flash.peekShow());
  useEffect(() => flash.clearShow(), []);
  const shown = useRef(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || loading) return;
    const card = showId && !shown.current ? el.querySelector<HTMLElement>(`[data-entry="${showId}"]`) : null;
    if (card) {
      shown.current = true;
      el.scrollTop += card.getBoundingClientRect().top - el.getBoundingClientRect().top - 16;
    } else el.scrollTop = el.scrollHeight;
  }, [loading, picked, replyTo, showId]);

  const pick = (d: IsoDate) => nav({ name: 'diaryDay', date: d });
  const moveWeek = (n: number) => setWs((w) => {
    const next = addDays(w, n * 7);
    return next > thisMonday ? w : next;
  });
  const stripRef = useRef<HTMLDivElement>(null);
  useSwipe(stripRef, { onLeft: () => moveWeek(1), onRight: () => moveWeek(-1), lock: true });

  const nameOf = (userId: string) => (userId === who.me ? who.meName : who.partner?.id === userId ? who.partner.nickname : '상대');
  const heartsOf = (id: string) => (dayWeek?.hearts ?? []).filter((h) => h.entryId === id);
  const repliesOf = (id: string) => (dayWeek?.replies ?? []).filter((r) => r.entryId === id).sort((a, b) => a.at - b.at);
  const proposalOf = (id: string) => (dayWeek?.proposals ?? []).find((p) => p.entryId === id);
  const isFront = (id: string) => dayWeek?.front?.entryId === id;

  /* ───────── 동작 ───────── */
  // 하트·1면·지우기 저장이 실패하면 하단 메뉴 위에 오류 한 줄을 4초 보여 준다 (2026-12-14 사용자 요청)
  // saveErr: 0이면 숨김, 실패할 때마다 1씩 늘려 같은 글이라도 새로 그려 다시 읽어 준다
  const [saveErr, setSaveErr] = useState(0);
  const errTimer = useRef<number | undefined>(undefined);
  const showSaveErr = () => {
    setSaveErr((n) => n + 1);
    window.clearTimeout(errTimer.current);
    errTimer.current = window.setTimeout(() => setSaveErr(0), 4000);
  };
  useEffect(() => () => window.clearTimeout(errTimer.current), []);
  const run = async (job: () => Promise<unknown>, done?: string) => {
    try {
      await job();
      if (done) setStatus(done);
    } catch {
      showSaveErr();
    }
    await reload();
  };
  const toggleHeart = (id: string) => {
    // 바로 바뀌어 보이게 먼저 그린다
    setWeeks((old) => {
      const m = mondayOf(picked);
      const w = old[m];
      if (!w) return old;
      const on = w.hearts.some((h) => h.entryId === id && h.userId === who.me);
      const hearts = on ? w.hearts.filter((h) => !(h.entryId === id && h.userId === who.me)) : [...w.hearts, { entryId: id, userId: who.me, at: Date.now() }];
      return { ...old, [m]: { ...w, hearts } };
    });
    void run(() => backend.toggleHeart(id));
  };
  const openReply = (entryId: string) => {
    if (replyTo !== entryId) {
      setReplyText('');
      setReplyEdit(null);
    }
    setReplyErr(false);
    setReplyTo(entryId);
    close();
  };
  const sendReply = async (entryId: string, text: string, editId: string | null) => {
    if (!isValidReply(text)) return false;
    try {
      if (editId) await backend.updateReply(editId, text);
      else await backend.addReply(entryId, text);
      setStatus(editId ? '답글을 고쳤어요' : '답글을 남겼어요');
      await reload();
      return true;
    } catch {
      return false;
    }
  };
  const propose = (id: string) => run(() => backend.proposeFront(id), '1면으로 요청했어요');
  const answerFront = (id: string, yes: boolean) => run(() => backend.answerFront(id, yes), yes ? '이번 주 1면이 됐어요' : undefined);

  const uiEntry = ui.kind === 'sheet' || ui.kind === 'menu' || ui.kind === 'delete' ? entryById(ui.id) : undefined;
  const uiReply = ui.kind === 'replyMenu' || ui.kind === 'deleteReply' ? dayWeek?.replies.find((r) => r.id === ui.id) : undefined;
  const replyEntry = replyTo ? entryById(replyTo) : undefined;

  const card = (e: Entry) => {
    const mine = e.authorId === who.me;
    const prop = proposalOf(e.id);
    const common = {
      entry: e,
      photo: photoOf(e),
      name: nameOf(e.authorId),
      front: isFront(e.id),
      ask: prop && prop.proposedBy !== who.me ? { onNo: () => answerFront(e.id, false), onYes: () => answerFront(e.id, true) } : undefined,
      lifted: posted === e.id,
      onOpen: () => setUi({ kind: 'sheet', id: e.id }),
    };
    if (mine && editing === e.id)
      return (
        <EditCard
          key={e.id}
          entry={e}
          photo={photoOf(e)}
          name={who.meName}
          onCancel={() => setEditing(null)}
          onSave={async (patch) => {
            await backend.updateEntry(e.id, patch);
            setEditing(null);
            setStatus('고쳤어요');
            await reload();
          }}
        />
      );
    if (mine)
      return (
        <MineCard
          key={e.id}
          {...common}
          replies={repliesOf(e.id).length}
          onReply={() => openReply(e.id)}
          onMenu={() => setUi({ kind: 'menu', id: e.id })}
        />
      );
    return (
      <PartnerCard
        key={e.id}
        {...common}
        replies={repliesOf(e.id).length}
        requested={!!prop && prop.proposedBy === who.me}
        onReply={() => openReply(e.id)}
        onFront={() => void propose(e.id)}
      />
    );
  };

  return (
    <Screen>
      <Masthead title="Dear Diary" />
      <div className="flex items-center justify-between pr-1">
        <Dateline text={datelineEn(picked)} />
        <div className="flex shrink-0">
          <button type="button" aria-label="지난주" onClick={() => moveWeek(-1)} className="flex h-11 w-11 cursor-pointer items-center justify-center">
            <Icon name="back" size={20} />
          </button>
          <button
            type="button"
            aria-label="다음 주"
            disabled={ws >= thisMonday}
            onClick={() => moveWeek(1)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center disabled:cursor-default disabled:opacity-35"
          >
            <Icon name="next" size={20} />
          </button>
        </div>
      </div>
      <div ref={stripRef}>
        <WeekStrip start={ws} picked={picked} today={today} days={new Set((weeks[ws]?.entries ?? []).map((e) => e.date))} onPick={pick} />
      </div>
      <div className="mx-4 border-t border-ink" />

      <main ref={scrollRef} className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4 ${writing ? 'pb-4' : NAV_CLEARANCE}`} aria-busy={loading || undefined}>
        <Status text={status} />
        {loading && !loadErr && (
          <div className="flex flex-col gap-3">
            <Busy className="h-56 w-3/4 rounded-card" />
            <Busy className="ml-auto h-56 w-3/4 rounded-card" />
          </div>
        )}
        {loadErr && loading && (
          <div className="flex flex-col items-center gap-2 pt-8">
            <p role="alert" className="m-0 text-label text-seal-ink">
              불러오지 못했어요
            </p>
            <button type="button" onClick={() => void reload()} className="flex h-11 cursor-pointer items-center rounded-full bg-paper-fill px-5 text-label font-semibold">
              다시 불러오기
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3">
          {thread.map((t) =>
            t.kind === 'entry' ? (
              card(t.entry)
            ) : (
              <Bubble
                key={t.reply.id}
                reply={t.reply}
                name={nameOf(t.reply.authorId)}
                mine={t.reply.authorId === who.me}
                to={entryById(t.reply.entryId)?.title}
                onMenu={() => setUi({ kind: 'replyMenu', id: t.reply.id })}
              />
            ),
          )}
        </div>

        <div className="min-h-4 flex-1" />

        {replyEntry ? (
          <ReplyBar
            title={replyEntry.title}
            liked={heartsOf(replyEntry.id).some((h) => h.userId === who.me)}
            hearts={heartsOf(replyEntry.id).length}
            onHeart={() => toggleHeart(replyEntry.id)}
            text={replyText}
            editing={!!replyEdit}
            error={replyErr}
            onText={(v) => {
              setReplyText(v);
              setReplyErr(false);
            }}
            onClose={() => {
              setReplyTo(null);
              setReplyEdit(null);
              setReplyText('');
            }}
            onSend={async () => {
              const ok = await sendReply(replyEntry.id, replyText, replyEdit);
              if (ok) {
                setReplyText('');
                setReplyTo(null);
                setReplyEdit(null);
              } else setReplyErr(true);
            }}
          />
        ) : editing || loading ? null : (
          /* 지난 날에도 쓸 수 있다: 보고 있던 날의 기록이 된다 (2026-12-14 사용자 결정). 지난 날은 '이날 기록 남기기' */
          <button
            type="button"
            onClick={() => {
              flash.setFromDiary(true);
              nav({ name: 'compose', date: picked });
            }}
            className="mt-4 flex h-12 w-full shrink-0 cursor-pointer items-center rounded-full bg-card pr-1 pl-5 shadow-card"
          >
            <span className="flex-1 text-left text-content text-ink-soft">{picked === today ? '오늘 기록 남기기' : '이날 기록 남기기'}</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-paper">
              <Icon name="plus" size={20} />
            </span>
          </button>
        )}
      </main>

      {/* 저장 실패 알림: 미리 두고 글만 바꾼다. 읽기 판이 열려 있어도 보이고 읽히게 판 위(z-40), inert 제외(data-dim) */}
      <div role="alert" data-dim className="pointer-events-none absolute right-4 bottom-[calc(172px+env(safe-area-inset-bottom))] left-4 z-40 flex justify-center">
        {saveErr > 0 && <p key={saveErr} className="m-0 rounded-full bg-card px-4 py-2 text-label font-semibold text-seal-ink shadow-card">저장하지 못했어요. 다시 해 주세요</p>}
      </div>
      {!writing && <BottomNav active="diary" />}

      {ui.kind === 'sheet' && uiEntry && (
        <ReadSheet
          entry={uiEntry}
          photo={photoOf(uiEntry)}
          name={nameOf(uiEntry.authorId)}
          front={isFront(uiEntry.id)}
          liked={heartsOf(uiEntry.id).some((h) => h.userId === who.me)}
          hearts={heartsOf(uiEntry.id).length}
          replies={repliesOf(uiEntry.id)}
          nameOf={nameOf}
          me={who.me}
          onHeart={() => toggleHeart(uiEntry.id)}
          onSend={(text) => sendReply(uiEntry.id, text, null)}
          onClose={close}
        />
      )}
      {ui.kind === 'menu' && uiEntry && (
        <MenuSheet
          label="기록 메뉴"
          rows={[
            {
              label: '고치기',
              onClick: () => {
                setEditing(uiEntry.id);
                setReplyTo(null);
                close();
              },
            },
            ...(isFront(uiEntry.id)
              ? []
              : [
                  proposalOf(uiEntry.id)
                    ? { label: proposalOf(uiEntry.id)!.proposedBy === who.me ? '1면 요청함' : '1면 요청 받음', disabled: true }
                    : {
                        label: '1면으로',
                        onClick: () => {
                          void propose(uiEntry.id);
                          close();
                        },
                      },
                ]),
            { label: '지우기', onClick: () => setUi({ kind: 'delete', id: uiEntry.id }) },
          ]}
          onClose={close}
        />
      )}
      {ui.kind === 'delete' && uiEntry && (
        <Dialog title="지울까요?">
          <SoftButton onClick={close}>취소</SoftButton>
          <PrimaryButton
            onClick={() => {
              const id = uiEntry.id;
              close();
              void run(() => backend.deleteEntry(id), '지웠어요');
            }}
          >
            지우기
          </PrimaryButton>
        </Dialog>
      )}
      {ui.kind === 'replyMenu' && uiReply && (
        <MenuSheet
          label="답글 메뉴"
          rows={[
            {
              label: '고치기',
              onClick: () => {
                setReplyTo(uiReply.entryId);
                setReplyEdit(uiReply.id);
                setReplyText(uiReply.text);
                setReplyErr(false);
                close();
              },
            },
            { label: '지우기', onClick: () => setUi({ kind: 'deleteReply', id: uiReply.id }) },
          ]}
          onClose={close}
        />
      )}
      {ui.kind === 'deleteReply' && uiReply && (
        <Dialog title="답글을 지울까요?">
          <SoftButton onClick={close}>취소</SoftButton>
          <PrimaryButton
            onClick={() => {
              const id = uiReply.id;
              close();
              void run(() => backend.deleteReply(id), '지웠어요');
            }}
          >
            지우기
          </PrimaryButton>
        </Dialog>
      )}
    </Screen>
  );
}

/* ---------- 한 주 줄 ---------- */
function WeekStrip({ start, picked, today, days, onPick }: { start: IsoDate; picked: IsoDate; today: IsoDate; days: Set<IsoDate>; onPick: (d: IsoDate) => void }) {
  return (
    <div role="group" aria-label="한 주" className="grid grid-cols-7 gap-1 px-4 pb-2">
      {weekDays(start).map((d, i) => {
        const rec = days.has(d);
        const on = d === picked;
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            aria-current={d === today ? 'date' : undefined}
            aria-label={dayCellLabel(d, rec)}
            disabled={d > today}
            onClick={() => onPick(d)}
            className={`relative flex h-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-photo disabled:cursor-default disabled:opacity-35 ${on ? 'bg-ink text-paper' : ''}`}
          >
            <span lang="en" className="text-tiny font-semibold">
              {WEEK_EN[i]}
            </span>
            <span className="text-small font-semibold tnum">{Number(d.slice(8))}</span>
            {/* 점은 글자 흐름 밖(아래 여백)에 둬서, 점이 있든 없든 요일·날짜가 칸 가운데에 온다 */}
            <span aria-hidden="true" className={`absolute bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${rec ? (on ? 'bg-paper' : 'bg-ink') : 'bg-transparent'}`} />
          </button>
        );
      })}
    </div>
  );
}

/* ---------- 카드 ---------- */
type CardProps = {
  entry: Entry;
  photo?: string;
  name: string;
  front: boolean;
  ask?: { onNo: () => void; onYes: () => void };
  lifted: boolean;
  onOpen: () => void;
};

function FrontLabel() {
  return (
    <span lang="en" className="text-meta font-semibold tracking-[0.08em]">
      FRONT PAGE
    </span>
  );
}

/* 1면 요청 받음 띠: 알림 글과 버튼을 나눈다 (role="status"로 감싸지 않는다, 2차 접근성) */
function AskBand({ onNo, onYes }: { onNo: () => void; onYes: () => void }) {
  return (
    <div className="mb-2 flex items-center gap-1 rounded-card bg-ink py-1 pr-1 pl-3 text-paper">
      <p className="m-0 flex-1 text-label font-semibold">1면으로 할까요?</p>
      <button type="button" onClick={onNo} className="flex h-11 cursor-pointer items-center px-2 text-label font-semibold focus-visible:outline-paper">
        아니요
      </button>
      <button type="button" onClick={onYes} className="flex h-11 cursor-pointer items-center focus-visible:outline-paper">
        <span className="flex h-7 items-center rounded-full bg-card px-3 text-label font-semibold text-ink">좋아요</span>
      </button>
    </div>
  );
}

/* 카드 전체를 누르면 크게 보기. 제목은 버튼 밖에 두고, 버튼이 카드 위를 덮는다. 꾹 누르기(내 카드)는 메뉴 지름길 */
function OpenCard({ entry, photo, className, onOpen, onLongPress }: { entry: Entry; photo?: string; className: string; onOpen: () => void; onLongPress?: () => void }) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <div className={`relative flex flex-col rounded-card p-2 ${className}`}>
      <CardBody entry={entry} photo={photo} />
      <button
        type="button"
        onClick={() => {
          if (fired.current) {
            fired.current = false;
            return;
          }
          onOpen();
        }}
        onPointerDown={(e) => {
          if (!onLongPress) return;
          fired.current = false;
          start.current = { x: e.clientX, y: e.clientY };
          timer.current = window.setTimeout(() => {
            fired.current = true;
            onLongPress();
          }, 500);
        }}
        onPointerMove={(e) => {
          if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => onLongPress && e.preventDefault()}
        aria-label={`${entry.title} 크게 보기`}
        className="absolute inset-0 cursor-pointer rounded-card [-webkit-touch-callout:none]"
      />
    </div>
  );
}

function MineCard({ entry, photo, name, front, ask, lifted, onOpen, replies, onReply, onMenu }: CardProps & { replies: number; onReply: () => void; onMenu: () => void }) {
  return (
    <article data-entry={entry.id} className="ml-[25%] flex flex-col" aria-label={`${name}의 기록`}>
      {front && <div className="flex justify-end"><FrontLabel /></div>}
      <div className="flex items-center justify-end gap-1">
        <button type="button" aria-label="더보기" aria-haspopup="dialog" onClick={onMenu} className="flex h-11 w-11 cursor-pointer items-center justify-center text-ink-soft">
          <Icon name="more" />
        </button>
        <span className="text-tiny font-semibold text-ink-soft">{lifted ? '방금' : fmtTime(entry.createdAt)}</span>
        <span className="text-label font-semibold">{name}</span>
      </div>
      {ask && <AskBand {...ask} />}
      <OpenCard entry={entry} photo={photo} onOpen={onOpen} onLongPress={onMenu} className={`bg-paper-deep ${lifted ? 'shadow-lift' : 'shadow-card'}`} />
      {/* 하트는 답글 줄 왼쪽으로 옮겼다 (2026-12-14 사용자 요청). 내 기록에도 답글을 쓴다 */}
      <div className="flex items-center justify-end">
        <button type="button" aria-label={`답글 ${replies}`} onClick={onReply} className="flex h-11 min-w-11 cursor-pointer items-center justify-end gap-1 pl-2 text-small tnum">
          <Icon name="reply" />
          {replies}
        </button>
      </div>
    </article>
  );
}

function PartnerCard({
  entry,
  photo,
  name,
  front,
  ask,
  lifted,
  onOpen,
  replies,
  requested,
  onReply,
  onFront,
}: CardProps & { replies: number; requested: boolean; onReply: () => void; onFront: () => void }) {
  return (
    <article data-entry={entry.id} className="mr-[25%] flex flex-col" aria-label={`${name}의 기록`}>
      {front && <FrontLabel />}
      <div className="flex h-11 items-center gap-1">
        <span className="text-label font-semibold">{name}</span>
        <span className="text-tiny font-semibold text-ink-soft">{fmtTime(entry.createdAt)}</span>
      </div>
      {ask && <AskBand {...ask} />}
      <OpenCard entry={entry} photo={photo} onOpen={onOpen} className={`bg-card ${lifted ? 'shadow-lift' : 'shadow-card'}`} />
      <div className="flex items-center gap-1">
        <button type="button" aria-label={`답글 ${replies}`} onClick={onReply} className="flex h-11 min-w-11 cursor-pointer items-center gap-1 pr-2 text-small tnum">
          <Icon name="reply" />
          {replies}
        </button>
        {!front && !ask && (
          /* 누른 뒤에는 '요청함'으로 바뀌고 꺼진다 (임시 규칙, 2차 리뷰) */
          <button type="button" disabled={requested} onClick={onFront} className="ml-auto flex h-11 cursor-pointer items-center disabled:cursor-default">
            <span className={`flex h-7 items-center rounded-full border px-3 text-label ${requested ? 'border-ink-soft/80 text-ink-soft' : 'border-ink'}`}>{requested ? '요청함' : '1면으로'}</span>
          </button>
        )}
      </div>
    </article>
  );
}

function EditCard({ entry, photo, name, onCancel, onSave }: { entry: Entry; photo?: string; name: string; onCancel: () => void; onSave: (p: { title: string; body?: string; photo?: PreparedPhoto }) => Promise<void> }) {
  const [title, setTitle] = useState(entry.title);
  const [body, setBody] = useState(entry.body ?? '');
  const [next, setNext] = useState<{ photo: PreparedPhoto; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => () => {
    if (next) URL.revokeObjectURL(next.url);
  }, [next]);
  return (
    <article className="ml-[25%] flex flex-col" aria-label="기록 고치기">
      <div className="flex h-11 items-center justify-end gap-1">
        <span className="text-tiny font-semibold text-ink-soft">{fmtTime(entry.createdAt)}</span>
        <span className="text-label font-semibold">{name}</span>
      </div>
      <div className="flex flex-col rounded-card bg-card p-2 shadow-lift">
        {/* 사진을 누르면 다른 사진으로 바꾼다 */}
        <button type="button" aria-label="사진 바꾸기" onClick={() => file.current?.click()} className="block w-full cursor-pointer rounded-photo">
          <Photo src={next?.url ?? photo} className="aspect-square w-full rounded-photo" />
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const p = await preparePhoto(f);
              setNext({ photo: p, url: URL.createObjectURL(p.blob) });
            } catch {
              setErr(true);
            }
          }}
        />
        {/* 보이는 레이블이 없다 → placeholder를 남기고 sr-only 레이블 (임시 규칙, 2차 3.3.2) */}
        <label className="sr-only" htmlFor={`ed-title-${entry.id}`}>
          제목
        </label>
        <textarea
          id={`ed-title-${entry.id}`}
          value={title}
          maxLength={DIARY_LIMITS.title}
          onChange={(e) => setTitle(e.target.value.replace(/[\r\n]/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          placeholder="제목"
          rows={1}
          className="field field-line mt-2 min-h-11 w-full resize-none border-b border-ink bg-transparent py-2.5 font-serif text-input font-bold break-words [field-sizing:content] placeholder:font-sans placeholder:font-normal placeholder:text-ink-soft"
        />
        <label className="sr-only" htmlFor={`ed-body-${entry.id}`}>
          내용
        </label>
        <textarea
          id={`ed-body-${entry.id}`}
          value={body}
          maxLength={DIARY_LIMITS.body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="내용 (안 써도 돼요)"
          rows={3}
          className="field field-box mt-2 min-h-[72px] w-full resize-none bg-transparent text-input break-words [field-sizing:content] placeholder:text-ink-soft"
        />
      </div>
      {err && (
        <p role="alert" className="m-0 mt-2 text-right text-label text-seal-ink">
          저장하지 못했어요. 다시 눌러 주세요
        </p>
      )}
      <div className="mt-2 flex items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className="flex h-11 cursor-pointer items-center px-3 text-label font-semibold">
          취소
        </button>
        <button
          type="button"
          disabled={!isValidTitle(title) || countChars(body) > DIARY_LIMITS.body || busy}
          aria-busy={busy || undefined}
          onClick={async () => {
            setBusy(true);
            setErr(false);
            try {
              await onSave({ title, body, photo: next?.photo });
            } catch {
              setErr(true);
              setBusy(false);
            }
          }}
          className="flex h-11 cursor-pointer items-center rounded-full bg-ink px-5 text-label font-semibold text-paper disabled:cursor-default disabled:opacity-35"
        >
          저장
        </button>
      </div>
    </article>
  );
}

/* ---------- 답글 ---------- */
function ReplyBar({ title, liked, hearts, onHeart, text, editing, error, onText, onClose, onSend }: { title: string; liked: boolean; hearts: number; onHeart: () => void; text: string; editing: boolean; error: boolean; onText: (v: string) => void; onClose: () => void; onSend: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  return (
    <div className="mt-4 flex shrink-0 flex-col rounded-card bg-card px-3 pt-1 pb-2 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-tiny font-semibold text-ink-soft">
          {title} 기사에 {editing ? '답글 고치기' : '답글'}
        </span>
        <button type="button" aria-label="답글 그만 쓰기" onClick={onClose} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-end">
          <Icon name="close" size={18} />
        </button>
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
      >
        <HeartButton liked={liked} hearts={hearts} onClick={onHeart} />
        <label className="sr-only" htmlFor="reply-in">
          답글
        </label>
        <input
          ref={input}
          id="reply-in"
          maxLength={DIARY_LIMITS.reply}
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder="한 줄 답글"
          enterKeyHint="send"
          autoComplete="off"
          className="field field-box h-11 min-w-0 flex-1 bg-transparent text-input placeholder:text-ink-soft"
        />
        <span className="text-tiny font-semibold text-ink-soft tnum">
          {countChars(text)}/{DIARY_LIMITS.reply}
        </span>
        <button
          type="submit"
          aria-label="보내기"
          disabled={!isValidReply(text)}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink text-paper disabled:cursor-default disabled:opacity-35"
        >
          <Icon name="up" size={20} />
        </button>
      </form>
      {error && (
        <p role="alert" className="m-0 mt-1 text-label text-seal-ink">
          보내지 못했어요. 다시 눌러 주세요
        </p>
      )}
    </div>
  );
}

function MenuSheet({ label, rows, onClose }: { label: string; rows: { label: string; onClick?: () => void; disabled?: boolean }[]; onClose: () => void }) {
  return (
    <Sheet label={label} onClose={onClose} className="pb-safe">
      <ul className="m-0 list-none px-4 py-0">
        {rows.map((r, i) => (
          <li key={r.label} className={i > 0 ? 'border-t border-line-soft' : ''}>
            <button type="button" disabled={r.disabled} onClick={r.onClick} className="flex h-14 w-full cursor-pointer items-center text-body font-semibold disabled:cursor-default disabled:opacity-35">
              {r.label}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function ReadSheet({
  entry,
  photo,
  name,
  front,
  liked,
  hearts,
  replies,
  nameOf,
  me,
  onHeart,
  onSend,
  onClose,
}: {
  entry: Entry;
  photo?: string;
  name: string;
  front: boolean;
  liked: boolean;
  hearts: number;
  replies: Reply[];
  nameOf: (id: string) => string;
  me: string;
  onHeart: () => void;
  onSend: (text: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [err, setErr] = useState(false);
  const [full, setFull] = useState(false);
  return (
    <Sheet label={entry.title} onClose={onClose} top={96}>
      {full && photo && <PhotoViewer src={photo} label={entry.title} onClose={() => setFull(false)} />}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {front && <FrontLabel />}
        <div className="flex h-8 items-center gap-1">
          <span className="text-label font-semibold">{name}</span>
          <span className="text-tiny font-semibold text-ink-soft">{fmtTime(entry.createdAt)}</span>
        </div>
        {/* 1:1로 보이고, 한 번 더 누르면 원본 비율 그대로 크게 (2026-12-14 사용자 요청) */}
        <button type="button" aria-label="원본 사진 보기" onClick={() => setFull(true)} className="block w-full cursor-zoom-in rounded-card">
          <Photo src={photo} label={entry.title} className="aspect-square w-full rounded-card" />
        </button>
        <h2 className="mt-3 mb-0 font-serif text-masthead leading-[1.3] font-bold break-words [text-wrap:balance]">{entry.title}</h2>
        {entry.body && <p className="mt-2 mb-0 text-content tracking-[0.03em] break-words whitespace-pre-line">{entry.body}</p>}
        <div className="mt-4 border-t border-dashed border-ink-soft" />
        <div className="flex items-center gap-1">
          <span className="flex h-11 items-center gap-1 pr-2 text-small tnum">
            <Icon name="reply" />
            <span className="sr-only">답글</span>
            {replies.length}
          </span>
        </div>
        <div className="mt-1 flex flex-col gap-2">
          {replies.map((r) => (
            <Bubble key={r.id} reply={r} name={nameOf(r.authorId)} mine={r.authorId === me} inSheet />
          ))}
        </div>
      </div>
      {/* 내 기록에도 답글·하트 (2026-12-14 사용자 요청). 하트는 답글 줄 왼쪽 */}
      <form
        className="pb-safe flex shrink-0 flex-col border-t border-line-soft px-4 pt-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onSend(text)) setText('');
          else setErr(true);
        }}
      >
        {err && (
          <p role="alert" className="m-0 mb-1 text-label text-seal-ink">
            보내지 못했어요. 다시 눌러 주세요
          </p>
        )}
        <div className="flex items-center gap-2">
          <HeartButton liked={liked} hearts={hearts} onClick={onHeart} />
          <label className="sr-only" htmlFor="sheet-reply">
            답글
          </label>
          <input
            id="sheet-reply"
            maxLength={DIARY_LIMITS.reply}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setErr(false);
            }}
            placeholder="한 줄 답글"
            enterKeyHint="send"
            autoComplete="off"
            className="field field-box h-11 min-w-0 flex-1 rounded-full border border-ink-soft/80 bg-paper-deep px-4 text-input placeholder:text-ink-soft"
          />
          <button
            type="submit"
            aria-label="보내기"
            disabled={!isValidReply(text)}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink text-paper disabled:cursor-default disabled:opacity-35"
          >
            <Icon name="up" size={20} />
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function CardBody({ entry, photo }: { entry: Entry; photo?: string }) {
  return (
    <>
      {/* 카드 사진 대체 텍스트: 기록 제목 (임시 규칙, 2차 접근성 1.1.1) */}
      <Photo src={photo} label={entry.title} className="aspect-square w-full rounded-photo" />
      <h2 className="mt-2 mb-0 font-serif text-title font-bold break-words [text-wrap:balance]">{entry.title}</h2>
      {entry.body && <p className="clamp-2 mt-1 mb-0 text-content tracking-[0.03em] break-words">{entry.body}</p>}
    </>
  );
}

/* 답글 말풍선: 쓴 사람 쪽에 붙는다. 내 답글은 눌러서 고치기·지우기 (임시 규칙: 답글 메뉴 판) */
function Bubble({ reply, name, mine, to, inSheet, onMenu }: { reply: Reply; name: string; mine: boolean; to?: string; inSheet?: boolean; onMenu?: () => void }): ReactNode {
  const text = <span className={`block rounded-card px-3 py-2 text-left text-content [overflow-wrap:anywhere] ${mine ? 'bg-paper-deep' : 'bg-card shadow-card'}`}>{reply.text}</span>;
  return (
    <div role="group" className={`flex max-w-[75%] flex-col ${mine ? 'items-end self-end' : 'items-start self-start'}`} aria-label={`${name}의 답글`}>
      {!inSheet && to && <span className="mb-1 max-w-full truncate text-tiny font-semibold text-ink-soft">{to} 기사에</span>}
      {mine && onMenu ? (
        <button type="button" aria-haspopup="dialog" aria-label={`내 답글 ${reply.text}, 고치기·지우기`} onClick={onMenu} className="max-w-full cursor-pointer rounded-card">
          {text}
        </button>
      ) : (
        <p className="m-0 max-w-full">{text}</p>
      )}
      <span className="mt-1 text-tiny font-semibold text-ink-soft">
        {name} · {fmtTime(reply.at)}
      </span>
    </div>
  );
}

/* 하트: 답글 줄 왼쪽 (2026-12-14 사용자 요청). 숫자는 두 사람이 누른 수 */
function HeartButton({ liked, hearts, onClick }: { liked: boolean; hearts: number; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={liked} aria-label={`하트 ${hearts}`} onClick={onClick} className="flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1 text-small tnum">
      <Icon name="heart" filled={liked} />
      {hearts > 0 && hearts}
    </button>
  );
}

/* 원본 사진: 자르지 않고 화면에 맞춰 보여 준다. 아무 데나 누르면 닫힌다 */
function PhotoViewer({ src, label, onClose }: { src: string; label: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // 판(Sheet) 안에서 그리면 판의 움직임에 묶이므로 화면 맨 위(body)에 그린다
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${label} 원본 사진`} className="fixed inset-0 z-[80] flex items-center justify-center" style={{ background: '#000' }} onClick={onClose}>
      <img src={src} alt={label} className="max-h-full max-w-full object-contain" draggable={false} />
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="absolute top-[calc(8px+env(safe-area-inset-top))] right-2 flex h-11 w-11 cursor-pointer items-center justify-center"
        style={{ color: '#fff' }}
      >
        <Icon name="close" size={22} />
      </button>
    </div>,
    document.body,
  );
}
