// 홈 — 이번 주 1면 (prd v7 6-1, dev/uriduri/prompts/01-홈.md, 시안 screens/Home.tsx)
// 보여 주기만 한다. 1면을 고르는 일은 Dear Diary에서 한다. 신문이라 각지게(2px), 선으로 나눈다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNav } from '../../components/v7/nav';
import { BottomNav, Busy, Dateline, Icon, IconButton, Masthead, NAV_CLEARANCE, Photo, PrimaryButton, Screen, Status } from '../../components/v7/ui';
import { todayIso } from '../../lib/dates';
import { datelineEn, mondayOf } from '../../lib/diary';
import { homePage, type HomePage } from '../../lib/home';
import { useSwipe } from '../../lib/useSwipe';
import { backend, type Entry, type Member } from '../../services';
import { flash } from './diaryFlash';

export function HomeScreen({ partner }: { partner?: Member }) {
  const nav = useNav();
  const alone = !partner;

  /* 오늘·이번 주: 다른 앱에서 돌아오거나 자정을 넘기면 다시 잰다 (다음 주 월요일이면 새 주) */
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const tick = () => setToday(todayIso());
    const onVis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVis);
    const id = window.setInterval(tick, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(id);
    };
  }, []);
  const monday = mondayOf(today);

  /* ───────── 데이터: Dear Diary의 이번 주 기록을 읽기만 한다 ───────── */
  const [page, setPage] = useState<HomePage<Entry> | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  // 늦게 온 지난주 응답이 새 주(월요일 0시 넘김)를 덮지 않게, 지금 보는 주의 응답만 받는다
  const mondayRef = useRef(monday);
  mondayRef.current = monday;
  const reload = useCallback(async () => {
    try {
      const week = await backend.listWeek(monday);
      if (mondayRef.current !== monday) return;
      setPage(homePage(week, monday));
      setLoadErr(false);
    } catch {
      if (mondayRef.current === monday) setLoadErr(true);
    }
  }, [monday]);
  useEffect(() => {
    setPage(null);
    void reload();
  }, [reload]);
  // 상대(다른 창)가 새로 올리거나 1면이 바뀌면 다시 그린다
  useEffect(() => backend.onChange(() => void reload()), [reload]);

  /* 사진 주소 */
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!page) return;
    for (const e of [page.front, ...page.others.map((o) => o.entry)]) {
      if (!e) continue;
      const k = `${e.photoPath}@${e.updatedAt}`;
      if (urls[k]) continue;
      backend
        .entryPhotoUrl(e.photoPath)
        .then((u) => setUrls((o) => ({ ...o, [k]: u })))
        .catch(() => {}); // 못 부르면 photo-empty 자리
    }
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  const photoOf = (e: Entry) => urls[`${e.photoPath}@${e.updatedAt}`];

  const loading = !alone && !page && !loadErr;
  const [status, setStatus] = useState<string | undefined>();
  useEffect(() => {
    if (loading) setStatus('불러오는 중');
    else setStatus((s) => (s === '불러오는 중' ? undefined : s));
  }, [loading]);
  useEffect(() => {
    if (!alone) setStatus((s) => (s?.startsWith('초대 링크') ? undefined : s)); // 상대가 들어오면 초대 알림은 지운다
  }, [alone]);

  /* ───────── 동작 ───────── */
  const openFront = (e: Entry) => {
    flash.setShow(e.id); // 그날 Dear Diary에서 그 카드가 보이게
    nav({ name: 'diaryDay', date: e.date });
  };
  const openDay = (e: Entry) => nav({ name: 'diaryDay', date: e.date });

  // 오른쪽으로 밀면 캘린더. 왼쪽은 아무 일 없음. 세로 스크롤과 헷갈리지 않게 가로로 충분히 밀었을 때만 (useSwipe)
  const rootRef = useRef<HTMLDivElement>(null);
  useSwipe(rootRef, { onRight: () => nav({ name: 'calendar' }) });

  // 초대 링크는 혼자일 때 미리 받아 둔다: 공유 창은 누른 직후에만 열려서, 누른 뒤 기다리면 막힐 수 있다
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!alone) return;
    let off = false;
    backend
      .currentInvite()
      .then(async (inv) => inv ?? (await backend.newInvite()))
      .then((inv) => !off && setInviteUrl(`${window.location.origin}/i/${inv.token}`))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [alone]);
  const [inviting, setInviting] = useState(false);
  const say = (text: string) => {
    // 같은 글이 또 와도 다시 읽어 주게 한 번 비우고 넣는다
    setStatus(undefined);
    window.setTimeout(() => setStatus(text), 50);
  };
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      say('초대 링크를 복사했어요');
    } catch {
      // 복사를 막은 브라우저: 예전 화면처럼 링크를 보여 주고 직접 복사하게 한다 (AuthScreens copyInvite)
      window.prompt('아래 링크를 길게 눌러 복사해 주세요', url);
    }
  };
  const sendInvite = async () => {
    setInviting(true);
    try {
      const url = inviteUrl ?? `${window.location.origin}/i/${((await backend.currentInvite()) ?? (await backend.newInvite())).token}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: '우리두리', url });
        } catch (err) {
          // 사용자가 닫은 것은 그대로, 공유가 막혔으면 복사로
          if ((err as Error)?.name !== 'AbortError') await copy(url);
        }
      } else await copy(url);
    } catch {
      say('초대 링크를 보내지 못했어요');
    } finally {
      setInviting(false);
    }
  };

  const front = page?.front ?? null;
  const others = page?.others ?? [];
  const emptyBox = 'flex aspect-[4/3] w-full items-center justify-center rounded-paper border border-dashed border-ink-soft text-label text-ink-soft';

  return (
    <div ref={rootRef} className="h-full">
      <Screen>
        <Masthead title="The UriDuri Times" right={<IconButton icon="gear" label="설정" onClick={() => nav({ name: 'settings' })} />} />
        <Dateline text={datelineEn(today)} />
        <div className="mx-4 border-t border-ink" />

        <main className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4 ${NAV_CLEARANCE}`} aria-busy={loading || undefined}>
          <Status text={status} />

          {alone && (
            <div className="flex flex-col gap-4">
              <div className={emptyBox}>아직 혼자예요</div>
              <PrimaryButton onClick={() => void sendInvite()} busy={inviting}>
                초대 링크 보내기
              </PrimaryButton>
            </div>
          )}

          {loading && (
            <div className="flex flex-col">
              <Busy className="aspect-[4/3] w-full rounded-paper" />
              <Busy className="mt-3 h-6 w-3/4" />
              <Busy className="mt-2 h-24 w-full" />
            </div>
          )}

          {!alone && loadErr && !page && (
            <div className="flex flex-col items-center gap-2 pt-8">
              <p role="alert" className="m-0 text-label text-seal-ink">
                불러오지 못했어요
              </p>
              <button type="button" onClick={() => void reload()} className="flex h-11 cursor-pointer items-center rounded-full bg-paper-fill px-5 text-label font-semibold">
                다시 불러오기
              </button>
            </div>
          )}

          {!alone && page && front && (
            <article className="relative">
              <Photo src={photoOf(front)} className="aspect-[4/3] w-full rounded-paper" />
              <h2 className="mt-3 mb-0 font-serif text-title font-bold break-words [text-wrap:balance]">{front.title}</h2>
              {front.body && <p className="clamp-4 mt-2 mb-0 text-content tracking-[0.03em] break-words whitespace-pre-line">{front.body}</p>}
              {/* 기사 전체를 누를 수 있게: 버튼이 기사 위를 덮고, 제목은 버튼 밖에 둔다 */}
              <button
                type="button"
                aria-label={`${front.title} 이어서 읽기`}
                onClick={() => openFront(front)}
                className="flex h-11 w-full cursor-pointer items-center justify-end gap-1 text-label font-semibold after:absolute after:inset-0"
              >
                이어서 읽기 <Icon name="arrow" size={16} />
              </button>
            </article>
          )}

          {!alone && page && !front && <div className={emptyBox}>아직 1면이 없어요</div>}

          <div className="min-h-6 flex-1" />

          {!alone && page && others.length > 0 && (
            <section aria-labelledby="other-week">
              <div className="border-t border-ink" />
              <h2 id="other-week" className="mt-2 mb-0 text-meta font-semibold tracking-[0.08em]">
                이번 주 다른 기사
              </h2>
              <ul className="m-0 list-none p-0">
                {others.map((a, i) => (
                  <li key={a.entry.id} className={i > 0 ? 'border-t border-dashed border-ink-soft' : ''}>
                    <button type="button" onClick={() => openDay(a.entry)} className="flex h-14 w-full cursor-pointer items-center gap-3 text-left">
                      <Photo src={photoOf(a.entry)} className="h-10 w-10 shrink-0 rounded-paper" />
                      <span className="min-w-0 flex-1 truncate text-content font-semibold">{a.entry.title}</span>
                      <span className="flex shrink-0 items-center gap-2 text-small text-ink-soft tnum">
                        <span className="flex items-center gap-0.5">
                          <Icon name="heart" size={14} />
                          <span className="sr-only">하트</span>
                          {a.hearts}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Icon name="reply" size={14} />
                          <span className="sr-only">답글</span>
                          {a.replies}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
        <BottomNav active="home" />
      </Screen>
    </div>
  );
}
