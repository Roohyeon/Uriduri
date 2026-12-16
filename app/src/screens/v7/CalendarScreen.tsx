// 캘린더 — 위는 지난 기록(달력), 아래는 다가올 일(둘의 할 일) (prd v7 6-3, dev/uriduri/prompts/03-캘린더.md, 시안 screens/Calendar.tsx)
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNav } from "../../components/v7/nav";
import {
  BottomNav,
  Busy,
  Dialog,
  Icon,
  MainHeader,
  MenuSheet,
  NAV_CLEARANCE,
  NamePill,
  NewMark,
  Photo,
  PrimaryButton,
  Screen,
  Sheet,
  SoftButton,
  Status,
} from "../../components/v7/ui";
import {
  BAND_MAX,
  TODO_MAX,
  isValidTimes,
  shiftHour,
  addMonths,
  dayCellName,
  entriesByDay,
  firstDay,
  lastDay,
  monthBounds,
  monthCells,
  monthOf,
  monthTitleEn,
  moreOn,
  todoBands,
  todoDateText,
  todoEnd,
  todoGroups,
  todoTimeText,
  type YearMonth,
} from "../../lib/calendar";
import { useNewMarks } from "../../lib/useNewMarks";
import { todayIso, toIso, type IsoDate } from "../../lib/dates";
import { getCalendarStart, weekHeads } from "../../lib/calendarStart";
import { clip, countChars, isValidText } from "../../lib/text";
import { useSwipe } from "../../lib/useSwipe";
import { backend, peekView, putView, type Entry, type Todo, type TodoMore } from "../../services";
import type { Who } from "./DiaryScreen";

/** 보던 달은 이 화면의 기록(history.state)에 둔다: 뒤로 가기로 돌아오면 그 달, 다른 탭에서 하단 메뉴로 새로 들어오면 이번 달 */
const savedYm = (): YearMonth | null =>
  (window.history.state as { calYm?: YearMonth } | null)?.calYm ?? null;

type Ui =
  | { kind: "none" }
  | { kind: "add" }
  | { kind: "menu"; id: string }
  | { kind: "edit"; id: string }
  | { kind: "delete"; id: string };

export function CalendarScreen({
  who,
  roomCreatedAt,
}: {
  who: Who;
  roomCreatedAt?: number;
}) {
  const nav = useNav();
  // 화면을 켜 둔 채 날이 바뀌어도 오늘이 따라오게 (홈과 같게)
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const tick = () => setToday(todayIso());
    const onVis = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVis);
    const id = window.setInterval(tick, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(id);
    };
  }, []);
  const thisYm = monthOf(today);
  const firstYm = roomCreatedAt
    ? monthOf(toIso(new Date(roomCreatedAt)))
    : thisYm;
  const { min, max } = monthBounds(firstYm, today);
  const [ym, setYmRaw] = useState<YearMonth>(() => {
    const v = savedYm();
    return v && v >= min && v <= max ? v : thisYm;
  });
  const setYm = (v: YearMonth) => {
    window.history.replaceState(
      { ...(window.history.state ?? {}), calYm: v },
      "",
    );
    setYmRaw(v);
  };
  const move = (n: number) => {
    const next = addMonths(ym, n);
    if (next >= min && next <= max) setYm(next);
  };

  /* ───────── 데이터: 기록은 읽기만, 할 일은 이 화면에서 ───────── */
  const [entries, setEntries] = useState<Record<YearMonth, Entry[]>>({});
  // 지난번에 본 것은 바로 (2026-12-16)
  const [todos, setTodos] = useState<Todo[] | null>(() => peekView<Todo[]>("todos") ?? null);
  // 불러오기 실패는 그 달에만 (다른 달로 넘어가면 새로 불러오는 중)
  const [errYm, setErrYm] = useState<YearMonth | null>(null);
  const loadErr = errYm === ym;
  const ymRef = useRef(ym);
  ymRef.current = ym;
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const want = ymRef.current;
    const n = ++seq.current;
    try {
      const [es, ts] = await Promise.all([
        backend.listEntries(firstDay(want), lastDay(want)),
        backend.listTodos(),
      ]);
      putView("month", want, es, want === monthOf(todayIso()));
      if (n === seq.current) putView("todos", "", ts, true);
      setEntries((o) => ({ ...o, [want]: es }));
      // 할 일은 마지막으로 부른 것만 (먼저 부른 느린 응답이 방금 바꾼 체크를 되돌리지 않게)
      if (n === seq.current) setTodos(ts);
      setErrYm((e) => (e === want ? null : e));
    } catch {
      if (n === seq.current) setErrYm(want);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [ym, reload]);
  // 상대(다른 창)가 기록을 올리거나 할 일을 바꾸면 다시 그린다
  useEffect(() => backend.onChange(() => void reload()), [reload]);
  // 다른 앱에서 돌아오면 다시 읽는다 (상대가 방금 숨긴 일정은 서버가 알려 주지 않는다, 2026-12-16)
  useEffect(() => {
    const onVis = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [reload]);

  const monthEntries = entries[ym] ?? peekView<Entry[]>("month", ym);
  const loading = !monthEntries || !todos;
  const days = useMemo(() => entriesByDay(monthEntries ?? []), [monthEntries]);
  // 지난달 이전의 못 한 일을 여기서 끝내면, 이 달을 보는 동안은 끝낸 일로 남긴다 (잘못 눌러도 되돌릴 수 있게)
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setKept(new Set()), [ym]);
  const groups = useMemo(
    () => todoGroups(todos ?? [], ym, today, who.me, kept),
    [todos, ym, today, who.me, kept],
  );
  const fresh = useNewMarks(who.me, ym, groups.partner);

  /* 칸 사진 */
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    for (const { first: e } of days.values()) {
      const k = `${e.photoPath}@${e.updatedAt}`;
      if (urls[k]) continue;
      backend
        .entryPhotoUrl(e.photoPath, e.updatedAt)
        .then((u) => setUrls((o) => ({ ...o, [k]: u })))
        .catch(() => {}); // 못 부르면 photo-empty 자리
    }
  }, [days]); // eslint-disable-line react-hooks/exhaustive-deps
  const photoOf = (e: Entry) =>
    urls[`${e.photoPath}@${e.updatedAt}`] ??
    backend.peekEntryPhotoUrl(e.photoPath, e.updatedAt);

  /* ───────── 알림 ───────── */
  const [status, setStatus] = useState<string | undefined>();
  useEffect(() => {
    if (loading && !loadErr) setStatus("불러오는 중");
    else setStatus((s) => (s === "불러오는 중" ? undefined : s));
  }, [loading, loadErr]);
  const say = (text: string) => {
    setStatus(undefined);
    window.setTimeout(() => setStatus(text), 50);
  };
  // 체크·지우기 저장이 실패하면 하단 메뉴 위에 4초 (Dear Diary와 같게)
  const [saveErr, setSaveErr] = useState(0);
  const errTimer = useRef<number | undefined>(undefined);
  const showSaveErr = () => {
    setSaveErr((n) => n + 1);
    window.clearTimeout(errTimer.current);
    errTimer.current = window.setTimeout(() => setSaveErr(0), 4000);
  };
  useEffect(() => () => window.clearTimeout(errTimer.current), []);

  /* ───────── 할 일 동작 (적은 사람만) ───────── */
  const [ui, setUi] = useState<Ui>({ kind: "none" });
  const close = () => setUi({ kind: "none" });
  const toggle = async (t: Todo) => {
    if (!t.done) setKept((k) => new Set(k).add(t.id));
    setTodos(
      (l) => l?.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) ?? l,
    ); // 바로 바뀌어 보이게
    try {
      await backend.updateTodo(t.id, { done: !t.done });
    } catch {
      showSaveErr();
    }
    await reload();
  };
  const setHidden = async (t: Todo) => {
    close();
    try {
      await backend.updateTodo(t.id, { hidden: !t.hidden });
      say(t.hidden ? "상대에게 보여요" : "상대에게 숨겼어요");
    } catch {
      showSaveErr();
    }
    await reload();
  };
  const addRef = useRef<HTMLButtonElement>(null);
  const remove = async (id: string) => {
    close();
    try {
      await backend.deleteTodo(id);
      say("지웠어요");
    } catch {
      showSaveErr();
    }
    await reload();
    // 지운 줄에 있던 포커스는 [+]로
    window.setTimeout(() => {
      const a = document.activeElement;
      if (!a || a === document.body) addRef.current?.focus();
    }, 0);
  };
  const editing =
    ui.kind === "menu" || ui.kind === "edit" || ui.kind === "delete"
      ? todos?.find((t) => t.id === ui.id)
      : undefined;

  // 달력을 좌우로 밀면 달만 바뀐다 (세로 스크롤은 그대로)
  const gridRef = useRef<HTMLDivElement>(null);
  useSwipe(gridRef, { onLeft: () => move(1), onRight: () => move(-1) });
  // 달력 밖(달 이름 줄·할 일 목록)에서 왼쪽으로 밀면 홈으로. 홈에서 오른쪽으로 밀면 캘린더의 반대 (2026-12-15 사용자 요청)
  const mainRef = useRef<HTMLElement>(null);
  useSwipe(mainRef, { onLeft: () => nav({ name: "news" }), from: (t) => !gridRef.current?.contains(t) });

  const cells = monthCells(ym, getCalendarStart());
  // 칸 아래 일정 글자 (2026-12-16 대표 요청): 주마다 조각. 연속 일정은 띠로 이어진다
  const bands = useMemo(() => todoBands(todos ?? [], cells), [todos, cells.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const todoById = useMemo(() => new Map((todos ?? []).map((t) => [t.id, t])), [todos]);
  const namesOn = (row: number, col: number) =>
    bands.filter((b) => b.row === row && b.from <= col && col <= b.to).map((b) => todoById.get(b.id)!.text);
  const canEdit = (t: Todo) => t.authorId === who.me || !!t.shared;
  const isThisMonth = ym === thisYm;
  const [y, m] = ym.split("-").map(Number);

  return (
    <Screen>
      <MainHeader title="Calendar">
        {/* < 달 > 은 가운데, [오늘]은 오른쪽 끝 (2026-12-14 사용자 요청) */}
        <div className="flex flex-1 items-center justify-center">
          <div className="flex items-center">
            <button
              type="button"
              aria-label="지난달"
              disabled={ym <= min}
              onClick={() => move(-1)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center disabled:cursor-default disabled:opacity-35"
            >
              <Icon name="back" size={20} />
            </button>
            <h2
              lang="en"
              aria-live="polite"
              className="m-0 font-serif text-title font-bold"
            >
              {monthTitleEn(ym)}
            </h2>
            <button
              type="button"
              aria-label="다음 달"
              disabled={ym >= max}
              onClick={() => move(1)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center disabled:cursor-default disabled:opacity-35"
            >
              <Icon name="next" size={20} />
            </button>
          </div>
          {!isThisMonth && (
            <button
              type="button"
              onClick={() => setYm(thisYm)}
              className="absolute top-1/2 right-4 flex h-11 -translate-y-1/2 cursor-pointer items-center"
            >
              <span className="flex h-7 items-center rounded-full bg-paper-fill px-3 text-label font-semibold">
                오늘
              </span>
            </button>
          )}
        </div>
      </MainHeader>
      <main
        ref={mainRef}
        className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-4 ${NAV_CLEARANCE} [&>*]:shrink-0`}
        aria-busy={loading || undefined}
      >
        <Status text={status} />
        {loadErr && loading && (
          <div className="flex flex-col items-center gap-2 pb-4">
            <p role="alert" className="m-0 text-label text-seal-ink">
              불러오지 못했어요
            </p>
            <button
              type="button"
              onClick={() => void reload()}
              className="flex h-11 cursor-pointer items-center rounded-full bg-paper-fill px-5 text-label font-semibold"
            >
              다시 불러오기
            </button>
          </div>
        )}

        <div
          ref={gridRef}
          role="group"
          aria-label={`${y}년 ${m}월 달력`}
          className="flex flex-col gap-1"
        >
          <div aria-hidden="true" lang="en" className="grid grid-cols-7 gap-1">
            {weekHeads(getCalendarStart()).map((w) => (
              <span
                key={w}
                className="py-1 text-center text-tiny font-semibold text-ink-soft"
              >
                {w}
              </span>
            ))}
          </div>
          {Array.from({ length: cells.length / 7 }, (_, r) => (
            /* 한 주: 정사각 날짜 칸 아래로 일정 글자가 쌓인다. 누르는 자리(버튼)는 글자까지 덮는다 (2026-12-16 대표 요청) */
            <div key={r} className="relative">
              <div className="absolute inset-0 grid grid-cols-7 gap-1">
                {cells.slice(r * 7, r * 7 + 7).map((iso, i) => {
                  if (!iso) return <span key={i} aria-hidden="true" />;
                  if (loading)
                    return (
                      <Busy key={i} className="aspect-square rounded-photo" />
                    );
                  const day = days.get(iso);
                  const n = day?.count ?? 0;
                  const future = iso > today;
                  const isToday = iso === today;
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-disabled={future || undefined}
                      aria-label={dayCellName(iso, n, namesOn(r, i), today)}
                      aria-current={isToday ? "date" : undefined}
                      onClick={() =>
                        !future && nav({ name: "diaryDay", date: iso })
                      }
                      className="flex h-full min-w-0 cursor-pointer flex-col justify-start rounded-photo aria-disabled:cursor-default"
                    >
                      <span className="relative block aspect-square w-full shrink-0 overflow-hidden rounded-photo">
                        {day && (
                          <Photo
                            src={photoOf(day.first)}
                            className="absolute inset-0"
                          />
                        )}
                        {/* 날짜 글자: 왼쪽 위, 동그라미 배경 없이. 사진 위에서는 흰 글자 + 그림자 (2026-12-14 사용자 결정 A).
                            오늘은 굵게 */}
                        <span
                          className={`absolute top-0.5 left-0.5 flex h-[18px] min-w-[18px] items-center justify-center px-1 text-tiny tnum ${future ? "opacity-35" : ""} ${isToday || n ? "font-bold" : ""} ${n ? "text-paper" : ""}`}
                          style={n ? { textShadow: "0 1px 3px rgba(0,0,0,.75), 0 0 1px rgba(0,0,0,.9)" } : undefined}
                        >
                          {+iso.slice(8, 10)}
                        </span>
                        {/* 기록이 있는 날의 점. 사진 위 점은 밝은 사진에서도 보이게 얇은 진한 테두리 (핸드오프 9장).
                            할 일 점은 칸 아래 글자로 바뀌었다 (2026-12-16) */}
                        {n > 0 && (
                          <span aria-hidden="true" className="absolute inset-x-0 bottom-1 flex justify-center">
                            <span className="h-1 w-1 rounded-full bg-card ring-[1.5px] ring-ink/75" />
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div aria-hidden="true" className="pointer-events-none relative">
                {/* 날짜 칸 높이만큼 자리 */}
                <div className="grid grid-cols-7 gap-1">
                  <span className="aspect-square" />
                </div>
                {!loading && (
                  <div className="grid grid-cols-7 items-start gap-x-1 gap-y-0.5 pt-0.5 pb-1">
                    {bands
                      .filter((b) => b.row === r && b.lane < BAND_MAX)
                      .map((b) => {
                        const t = todoById.get(b.id)!;
                        const gender = t.authorId === who.me ? who.meGender : who.partner?.gender;
                        return (
                          <span
                            key={b.id}
                            className={`clamp-2 px-[3px] py-px text-[9px] leading-[12px] font-bold tracking-[-0.02em] break-all ${gender === "male" ? "bg-pill-blue" : "bg-pill-pink"} ${b.openLeft ? "" : "rounded-l-[4px]"} ${b.openRight ? "" : "rounded-r-[4px]"} ${t.done ? "line-through" : ""}`}
                            style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.lane + 1 }}
                          >
                            {t.text}
                          </span>
                        );
                      })}
                    {/* 하루 세 개를 넘으면 나머지는 +n개 (2026-12-16 대표 요청) */}
                    {[0, 1, 2, 3, 4, 5, 6].map((c) => {
                      const n = moreOn(bands, r, c);
                      return n ? (
                        <span
                          key={`more-${c}`}
                          className="px-[3px] text-[9px] leading-[12px] font-bold"
                          style={{ gridColumn: c + 1, gridRow: BAND_MAX + 1 }}
                        >
                          +{n}개
                        </span>
                      ) : null;
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {!loading && (
          <section aria-labelledby="todo-title" className="mt-6">
            <div className="border-t border-ink" />
            <div className="flex items-center justify-between">
              <h2
                id="todo-title"
                lang="en"
                className="m-0 text-meta font-semibold tracking-[0.08em]"
              >
                TO DO
              </h2>
              <button
                ref={addRef}
                type="button"
                aria-label="할 일 더하기"
                onClick={() => setUi({ kind: "add" })}
                className="-mr-3 flex h-11 w-11 cursor-pointer items-center justify-center"
              >
                <Icon name="plus" size={20} />
              </button>
            </div>
            <TodoGroup
              name={who.meName}
              gender={who.meGender}
              list={groups.mine}
              ym={ym}
              today={today}
              mine
              canEdit={canEdit}
              onToggle={(t) => void toggle(t)}
              onEdit={(t) => setUi({ kind: "menu", id: t.id })}
            />
            <TodoGroup
              name={who.partner?.nickname ?? "상대"}
              gender={who.partner?.gender}
              list={groups.partner}
              fresh={fresh}
              ym={ym}
              today={today}
              canEdit={canEdit}
              onToggle={(t) => void toggle(t)}
              onEdit={(t) => setUi({ kind: "menu", id: t.id })}
            />
          </section>
        )}
      </main>

      <div
        role="alert"
        data-dim
        className="pointer-events-none absolute right-4 bottom-[calc(100px+env(safe-area-inset-bottom))] left-4 z-40 flex justify-center"
      >
        {saveErr > 0 && (
          <p
            key={saveErr}
            className="m-0 rounded-full bg-card px-4 py-2 text-label font-semibold text-seal-ink shadow-card"
          >
            저장하지 못했어요. 다시 해 주세요
          </p>
        )}
      </div>
      <BottomNav active="calendar" />

      {ui.kind === "add" && (
        <TodoSheet
          today={today}
          gender={who.meGender}
          onClose={close}
          canShare
          onSave={async (text, date, more) => {
            await backend.addTodo(text, date, more);
            close();
            say("할 일을 적었어요");
            await reload();
          }}
        />
      )}
      {ui.kind === "menu" && editing && (
        <MenuSheet
          label="할 일 메뉴"
          rows={[
            { label: "수정", onClick: () => setUi({ kind: "edit", id: editing.id }) },
            // 내가 적은 일만. 공통이어도 숨길 수 있고, 숨기기가 이긴다 (2026-12-16 대표 결정: 상대에게만 안 보임)
            ...(editing.authorId === who.me
              ? [{ label: editing.hidden ? "상대에게 보이기" : "상대에게 숨기기", onClick: () => void setHidden(editing) }]
              : []),
            { label: "삭제", onClick: () => setUi({ kind: "delete", id: editing.id }) },
          ]}
          onClose={close}
        />
      )}
      {ui.kind === "edit" && editing && (
        <TodoSheet
          edit={editing}
          today={today}
          gender={editing.authorId === who.me ? who.meGender : who.partner?.gender}
          onClose={close}
          onBack={close}
          canShare={editing.authorId === who.me}
          onSave={async (text, date, more) => {
            await backend.updateTodo(editing.id, { text, date, ...more });
            close();
            say("고쳤어요");
            await reload();
          }}
        />
      )}
      {ui.kind === "delete" && editing && (
        /* 할 일 지우기 확인: 기록과 같은 확인 창 (임시 규칙, 2차 리뷰 3.3.4) */
        <Dialog title="삭제할까요?">
          <SoftButton onClick={close}>취소</SoftButton>
          <PrimaryButton onClick={() => void remove(editing.id)}>
            삭제
          </PrimaryButton>
        </Dialog>
      )}
    </Screen>
  );
}

/* ---------- 할 일 묶음: 머리에 닉네임 알약 ---------- */
function TodoGroup({
  name,
  gender,
  list,
  ym,
  today,
  mine = false,
  fresh,
  canEdit,
  onToggle,
  onEdit,
}: {
  name: string;
  gender?: "female" | "male";
  list: Todo[];
  ym: YearMonth;
  today: IsoDate;
  mine?: boolean;
  /** NEW를 붙일 것 (상대가 새로 적은 것) */
  fresh?: ReadonlySet<string>;
  /** 적은 사람, 또는 공통이면 둘 다 (2026-12-15) */
  canEdit: (t: Todo) => boolean;
  onToggle?: (t: Todo) => void;
  onEdit?: (t: Todo) => void;
}) {
  if (!list.length) return null;
  return (
    <div className="mt-2" role="group" aria-label={`${name}의 할 일`}>
      <NamePill who={gender} name={name} />
      <ul className="m-0 mt-1 list-none p-0">
        {list.map((t, i) => {
          const date = todoDateText(t, ym, today);
          const time = todoTimeText(t);
          const can = canEdit(t);
          const box = (
            <span
              aria-hidden="true"
              className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] ${t.done ? "border-ink bg-ink text-paper" : mine || can ? "border-ink" : "border-ink-soft"}`}
            >
              {t.done && <Icon name="check" size={12} />}
            </span>
          );
          const body = (
            <>
              <span className="min-w-0 flex-1 break-words">
                {t.text}
                {fresh?.has(t.id) && <NewMark className="ml-1 -translate-y-1.5 align-middle" />}
              </span>
              {/* 공통: 날짜 왼쪽에 (2026-12-15 대표 결정) */}
              {t.shared && (
                <span className="shrink-0 rounded-full border border-together px-1.5 text-tiny font-semibold text-together no-underline">
                  공통
                </span>
              )}
              {t.hidden && (
                <span className="shrink-0 text-ink-soft">
                  <Icon name="eyeOff" size={16} />
                </span>
              )}
              <span
                className={`shrink-0 text-right text-small tnum ${date.late || t.done ? "text-ink-soft" : "font-semibold"}`}
              >
                {date.text}
                {time && <span className="block text-meta font-normal tracking-normal text-ink-soft">{time}</span>}
              </span>
            </>
          );
          const line = `flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-content ${t.done ? "text-ink-soft line-through" : ""}`;
          return (
            <li
              key={t.id}
              className={`flex min-h-11 items-center gap-1 ${i === 0 ? "" : "border-t border-dashed border-line-soft"}`}
            >
              {can ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={t.done}
                  aria-label={`${t.text} 끝냄`}
                  onClick={() => onToggle?.(t)}
                  className="-ml-3 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center"
                >
                  {box}
                </button>
              ) : (
                /* 상대 할 일(공통 아님)은 보기만: 체크칸도 버튼이 아니다 */
                <span className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center">
                  {box}
                  <span className="sr-only">{t.done ? "끝냄" : "아직"}</span>
                </span>
              )}
              {can ? (
                <button
                  type="button"
                  aria-label={`${fresh?.has(t.id) ? "새로 적음, " : ""}${t.text}${t.shared ? ", 공통" : ""}${t.hidden ? ", 상대에게 숨김" : ""}, ${date.text}${time ? ` ${time}` : ""}, 메뉴`}
                  onClick={() => onEdit?.(t)}
                  className={`cursor-pointer ${line}`}
                >
                  {body}
                </button>
              ) : (
                <span className={line}>{body}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- 할 일 판 (새로 적기와 수정이 같은 판, 2026-12-16 대표 요청): 한 줄(30자) → 시작·종료 → 종일 → 공통·숨기기 → [저장] ---------- */
const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const dayText = (iso: IsoDate) =>
  `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일 (${WEEKDAY[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;

function TodoSheet({
  edit,
  today,
  gender,
  canShare,
  onClose,
  onBack,
  onSave,
}: {
  edit?: Todo;
  today: IsoDate;
  /** 적은 사람: 작은 달력의 기간 색을 닉네임 알약과 같게 */
  gender?: "female" | "male";
  /** 공통·숨기기 켜고 끄기: 새 할 일과 내가 적은 할 일만 */
  canShare: boolean;
  onClose: () => void;
  /** 수정일 때만: 저장 옆 [이전] → 저장하지 않고 캘린더로 (2026-12-16 대표 요청) */
  onBack?: () => void;
  onSave: (text: string, date: IsoDate, more: TodoMore) => Promise<void>;
}) {
  const [text, setText] = useState(edit?.text ?? "");
  const [start, setStart] = useState<IsoDate>(edit?.date ?? today);
  const [end, setEnd] = useState<IsoDate>(edit ? todoEnd(edit) : today);
  const [allDay, setAllDay] = useState(!edit?.startTime);
  const [from, setFrom] = useState(edit?.startTime ?? "09:00");
  const [to, setTo] = useState(edit?.endTime ?? "10:00");
  const [shared, setShared] = useState(!!edit?.shared);
  const [hidden, setHidden] = useState(!!edit?.hidden);
  const [picking, setPicking] = useState<false | "start" | "end">(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  // 하루짜리에서 끝 시간이 시작보다 앞서지 않게 나머지 하나를 맞춘다
  const fixTimes = (s: IsoDate, e: IsoDate) => {
    if (s === e && to < from) setTo(shiftHour(from, 1));
  };
  // 시작을 고르면 이어서 종료를 고른다. 종료를 시작보다 앞으로 고르면 그날이 새 시작
  const pickDay = (d: IsoDate) => {
    if (picking === "end" && d >= start) {
      setEnd(d);
      fixTimes(start, d);
      return;
    }
    const e = picking === "start" && end > d ? end : d;
    setStart(d);
    setEnd(e);
    fixTimes(d, e);
    setPicking("end");
  };

  const ok = isValidText(text, TODO_MAX) && (allDay || isValidTimes(start, end, from, to));
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      await onSave(text.trim(), start, {
        endDate: end > start ? end : null,
        startTime: allDay ? null : from,
        endTime: allDay ? null : to,
        ...(canShare ? { shared, hidden } : {}),
      });
    } catch {
      setErr(true);
      setBusy(false);
    }
  };

  /* 점선 네모 두 개 + 글자 앞 아이콘 (2026-12-16 대표 선택) */
  const BOX = "mt-4 rounded-[3px] border border-dashed border-ink-soft px-3.5 py-0.5";
  const row = (which: "start" | "end") => {
    const name = which === "start" ? "시작" : "종료";
    const day = which === "start" ? start : end;
    const on = picking === which;
    return (
      <div className="flex min-h-[50px] items-center">
        <span className="w-[31px] shrink-0">{which === "start" && <Icon name="calendar" size={21} />}</span>
        <span className="flex-1 text-body font-semibold">{name}</span>
        <button
          type="button"
          aria-expanded={on}
          aria-label={`${name} 날짜 ${dayText(day)}, 바꾸기`}
          onClick={() => setPicking(on ? false : which)}
          className={`flex h-11 cursor-pointer items-center text-body whitespace-nowrap tnum ${on ? "font-bold underline underline-offset-4" : "font-medium"}`}
        >
          {dayText(day)}
        </button>
        {!allDay && (
          <input
            type="time"
            aria-label={`${name} 시간`}
            value={which === "start" ? from : to}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              if (which === "start") {
                setFrom(v);
                if (start === end && to < v) setTo(shiftHour(v, 1));
              } else {
                setTo(v);
                if (start === end && v < from) setFrom(shiftHour(v, -1));
              }
            }}
            // 컴퓨터에서도 글자를 누르면 시간 고르기가 열리게 (휴대폰은 원래 열린다)
            onClick={(e) => {
              try {
                e.currentTarget.showPicker();
              } catch {
                /* 지원하지 않으면 직접 적는다 */
              }
            }}
            className="field -mr-[7px] ml-3 h-11 min-w-0 cursor-pointer bg-transparent text-right text-input font-medium tnum [&::-webkit-calendar-picker-indicator]:hidden"
          />
        )}
      </div>
    );
  };
  /* 공통 · 상대에게 숨기기: 할 일 목록과 같은 체크칸. 둘 다 켤 수 있고, 그때는 숨기기가 이긴다 (2026-12-16 대표 결정) */
  const check = (label: string, on: boolean, onClick: () => void) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className="flex min-h-[50px] w-full cursor-pointer items-center text-left text-body font-semibold"
    >
      <span className="flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border-[1.5px] border-ink ${on ? "bg-ink text-paper" : ""}`}
      >
        {on && <Icon name="check" size={12} />}
      </span>
    </button>
  );

  return (
    <Sheet
      label="할 일"
      onClose={onClose}
      className="max-h-[94%] pb-safe"
    >
      <div className="min-h-0 overflow-y-auto px-4">
        <h2 className="mt-1 mb-4 text-body font-semibold">할 일</h2>
        <div className="field-line flex items-center gap-2 border-b border-ink">
          <label className="sr-only" htmlFor="todo-text">
            할 일
          </label>
          <input
            id="todo-text"
            value={text}
            // 새 할 일은 판이 열리면 바로 쓸 수 있게
            autoFocus={!edit}
            enterKeyHint="done"
            // 키보드의 완료(Enter)로도 저장. 한글을 조합하는 중의 Enter는 넘긴다
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void save();
              }
            }}
            autoComplete="off"
            onChange={(e) => {
              setText(clip(e.target.value.replace(/[\r\n]/g, ""), TODO_MAX));
              setErr(false);
            }}
            className="field h-11 min-w-0 flex-1 bg-transparent text-input"
          />
          <span className="text-tiny font-semibold text-ink-soft tnum">
            {countChars(text)}/{TODO_MAX}
          </span>
        </div>
        <div className={BOX}>
          {/* 달력은 종일 위에. 종료를 골라도 닫히지 않고, 날짜를 다시 누르면 닫힌다 (2026-12-16 대표 요청) */}
          {picking && (
            <MiniMonth
              key={picking}
              today={today}
              min={edit && edit.date < today ? edit.date : today}
              value={picking === "start" ? start : end}
              from={start}
              to={end}
              gender={gender}
              onPick={pickDay}
            />
          )}
          <button
            type="button"
            role="switch"
            aria-checked={allDay}
            onClick={() => setAllDay((v) => !v)}
            className="flex min-h-[50px] w-full cursor-pointer items-center text-left text-body font-semibold"
          >
            <span className="w-[31px] shrink-0">
              <Icon name="clock" size={21} />
            </span>
            <span className="flex-1">종일</span>
            <span
              aria-hidden="true"
              className={`flex h-7 w-[46px] items-center rounded-full p-0.5 transition-colors ${allDay ? "bg-ink" : "bg-rule"}`}
            >
              <span className={`h-6 w-6 rounded-full bg-card transition-transform ${allDay ? "translate-x-[18px]" : ""}`} />
            </span>
          </button>
          {row("start")}
          {row("end")}
        </div>
        {canShare && (
          <div className={BOX}>
            {check("공통", shared, () => {
              setShared((v) => !v);
            })}
            {check("상대에게 숨기기", hidden, () => {
              setHidden((v) => !v);
            })}
          </div>
        )}
        {err && (
          <p role="alert" className="m-0 mt-4 text-label text-seal-ink">
            저장하지 못했어요. 다시 해 주세요
          </p>
        )}
        <div className="mt-4 mb-4 flex gap-2">
          {onBack && <SoftButton onClick={onBack}>이전</SoftButton>}
          <PrimaryButton disabled={!ok} busy={busy} onClick={save}>
            저장
          </PrimaryButton>
        </div>
      </div>
    </Sheet>
  );
}

function MiniMonth({
  today,
  min,
  value,
  from,
  to,
  gender,
  onPick,
}: {
  today: IsoDate;
  /** 고를 수 있는 첫날 (오늘. 지난 일을 고칠 때는 그 시작 날) */
  min: IsoDate;
  /** 처음에 보여 줄 달의 날 */
  value: IsoDate;
  /** 고른 기간: 적은 사람의 닉네임 알약 색으로 이어서 칠한다 (2026-12-16 대표 선택) */
  from: IsoDate;
  to: IsoDate;
  gender?: "female" | "male";
  onPick: (d: IsoDate) => void;
}) {
  const thisYm = monthOf(min);
  const lastYm = addMonths(monthOf(today), 1);
  const [ym, setYm] = useState<YearMonth>(
    value >= min && monthOf(value) <= lastYm
      ? monthOf(value)
      : thisYm,
  );
  const cells = monthCells(ym, getCalendarStart());
  return (
    <div className="pb-2">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="지난달"
          disabled={ym <= thisYm}
          onClick={() => setYm(addMonths(ym, -1))}
          className="flex h-11 w-11 cursor-pointer items-center justify-center disabled:cursor-default disabled:opacity-35"
        >
          <Icon name="back" size={18} />
        </button>
        <p
          lang="en"
          aria-live="polite"
          className="m-0 font-serif text-body font-bold"
        >
          {monthTitleEn(ym)}
        </p>
        <button
          type="button"
          aria-label="다음 달"
          disabled={ym >= lastYm}
          onClick={() => setYm(addMonths(ym, 1))}
          className="flex h-11 w-11 cursor-pointer items-center justify-center disabled:cursor-default disabled:opacity-35"
        >
          <Icon name="next" size={18} />
        </button>
      </div>
      <div aria-hidden="true" lang="en" className="grid grid-cols-7">
        {weekHeads(getCalendarStart()).map((w) => (
          <span
            key={w}
            className="py-1 text-center text-tiny font-semibold text-ink-soft"
          >
            {w}
          </span>
        ))}
      </div>
      <div role="group" aria-label="날짜 고르기" className="grid grid-cols-7">
        {cells.map((iso, i) => {
          if (!iso) return <span key={i} aria-hidden="true" />;
          const past = iso < min;
          const inside = iso >= from && iso <= to;
          return (
            <button
              key={i}
              type="button"
              disabled={past}
              aria-pressed={inside}
              aria-label={dayCellName(iso, 0, [], today)}
              onClick={() => onPick(iso)}
              className="relative flex h-10 cursor-pointer items-center justify-center disabled:cursor-default"
            >
              {inside && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 h-7 ${gender === "male" ? "bg-pill-blue" : "bg-pill-pink"} ${iso === from ? "left-1.5 rounded-l-full" : "left-0"} ${iso === to ? "right-1.5 rounded-r-full" : "right-0"}`}
                />
              )}
              <span
                className={`relative text-label tnum ${past ? "opacity-35" : ""} ${inside ? "font-bold" : ""}`}
              >
                {+iso.slice(8, 10)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
