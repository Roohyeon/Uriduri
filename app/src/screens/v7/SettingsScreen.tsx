// 설정 (prd v7 6-5, dev/uriduri/prompts/04-설정.md, 시안 screens/Settings.tsx)
// 옅은 종이 바탕 위 둥근 흰 상자 묶음. 제호 아래 선 없음. 하단 메뉴 없음.
// ME(닉네임·성별) · US(사귄 날, 혼자면 초대 링크) · ACCOUNT(로그인 방식·로그아웃) · 맨 아래 작게 방 지우기·탈퇴
import { useEffect, useState, type ReactNode } from 'react';
import { settingsBack, useNav } from '../../components/v7/nav';
import { DateWheel, GenderPicker } from '../../components/v7/pickers';
import { DangerButton, Dialog, IconButton, PrimaryButton, Screen, Sheet, SoftButton, Status } from '../../components/v7/ui';
import { useInviteShare } from '../../components/v7/useInviteShare';
import { todayIso } from '../../lib/dates';
import { CALENDAR_START_NAMES, getCalendarStart, setCalendarStart, type CalendarStart } from '../../lib/calendarStart';
import { deleteConfirmed, isoToYmd, sinceText, ymdToIso, type Ymd } from '../../lib/settings';
import { clip, countChars, isValidText, LIMITS } from '../../lib/text';
import { disablePush, enablePush, pushOn, pushSupport } from '../../services/push';
import { backend, clearPending, forgetProvider, PROVIDER_NAMES, type Gender, type Profile, type RoomInfo, type User } from '../../services';

const GENDER_NAMES: Record<Gender, string> = { female: '여자', male: '남자' };
type Open = 'nick' | 'gender' | 'since' | 'weekStart' | 'logout' | 'deleteRoom' | 'leave' | null;

export function SettingsScreen({ user, profile, room, onChanged }: { user: User; profile: Profile; room: RoomInfo; onChanged: () => Promise<unknown> }) {
  const nav = useNav();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const alone = room.members.length < 2; // 상대가 들어오면 초대 링크 줄이 없다
  const [weekStart, setWeekStartState] = useState<CalendarStart>(getCalendarStart);

  const [status, setStatus] = useState<string | undefined>();
  const say = (text: string) => {
    // 같은 글이 또 와도 다시 읽어 주게 한 번 비우고 넣는다
    setStatus(undefined);
    window.setTimeout(() => setStatus(text), 50);
  };
  const { sendInvite, inviting } = useInviteShare(alone, say);

  /** 판에서 저장: 저장한 뒤 사람·방 정보를 다시 읽어 홈·Dear Diary·캘린더 알약이 바로 바뀌게. 상대 창은 storage 이벤트로 */
  const saveThen = async (fn: () => Promise<void>) => {
    await fn();
    await onChanged();
    close();
  };

  const logout = async () => {
    await backend.signOut();
    await onChanged();
    nav({ name: 'login' }, { replace: true });
  };

  return (
    <Screen bg="bg-paper-deep">
      <header className="relative flex shrink-0 items-center justify-center bg-paper pt-3.5 pb-3">
        <div className="absolute top-1/2 left-1 -translate-y-1/2">
          <IconButton icon="back" label="뒤로" onClick={() => settingsBack.back(nav)} />
        </div>
        <h1 lang="en" translate="no" className="m-0 font-masthead text-masthead font-bold outline-none">
          Settings
        </h1>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-safe">
        <Status text={status} />
        <Group label="ME">
          <Row name="닉네임" value={profile.nickname} onClick={() => setOpen('nick')} />
          <Row name="성별" value={profile.gender ? GENDER_NAMES[profile.gender] : undefined} onClick={() => setOpen('gender')} />
        </Group>
        <Group label="US">
          <Row name="사귄 날" value={sinceText(room.anniversary)} onClick={() => setOpen('since')} />
          {alone && (
            <div className="flex h-14 items-center px-4">
              <span className="flex-1 text-body">초대 링크</span>
              <button type="button" aria-label="초대 링크 보내기" aria-busy={inviting || undefined} disabled={inviting} onClick={() => void sendInvite()} className="flex h-11 cursor-pointer items-center disabled:cursor-default">
                <span className={`flex h-7 items-center rounded-full bg-ink px-3 text-label font-semibold text-paper ${inviting ? 'opacity-35' : ''}`}>보내기</span>
              </button>
            </div>
          )}
        </Group>
        {/* 달력 한 주 시작 요일 (2026-12-14 사용자 요청). 이 기기에만 */}
        <Group label="CALENDAR">
          <Row name="한 주 시작" value={CALENDAR_START_NAMES[weekStart]} onClick={() => setOpen('weekStart')} />
        </Group>
        {/* 알림 (2026-12-15 대표 결정, prd 6-3-1). 이 휴대폰에만. 켤 수 없는 브라우저(또는 서버 준비 전)에는 줄이 없다 */}
        <PushGroup />
        <Group label="ACCOUNT">
          {/* 누를 수 없는 줄: 버튼이 아닌 글자 (2차 리뷰) */}
          <div className="flex h-14 items-center px-4">
            <span className="flex-1 text-body">로그인 방식</span>
            <span className="text-body text-ink-soft">{PROVIDER_NAMES[user.provider]}</span>
          </div>
          <Row name="로그아웃" onClick={() => setOpen('logout')} />
        </Group>
        <div className="mt-8 mb-6 flex flex-col items-start px-4">
          <button type="button" onClick={() => setOpen('deleteRoom')} className="flex min-h-11 cursor-pointer items-center text-label text-ink-soft">
            방 지우기
          </button>
          <button type="button" onClick={() => setOpen('leave')} className="flex min-h-11 min-w-11 cursor-pointer items-center text-label text-ink-soft">
            탈퇴
          </button>
        </div>
      </main>

      {open === 'nick' && <NickSheet initial={profile.nickname} onClose={close} onSave={(v) => saveThen(() => backend.saveNickname(v))} />}
      {open === 'gender' && <GenderSheet initial={profile.gender ?? 'female'} onClose={close} onSave={(g) => saveThen(() => backend.saveGender(g))} />}
      {open === 'since' && <SinceSheet initial={room.anniversary} onClose={close} onSave={(d) => saveThen(() => backend.setAnniversary(d))} />}
      {open === 'weekStart' && (
        <WeekStartSheet
          initial={weekStart}
          onClose={close}
          onSave={(v) => {
            setCalendarStart(v);
            setWeekStartState(v);
            close();
          }}
        />
      )}
      {open === 'logout' && (
        <Dialog title="로그아웃할까요?">
          <SoftButton onClick={close}>취소</SoftButton>
          <PrimaryButton onClick={() => void logout()}>로그아웃</PrimaryButton>
        </Dialog>
      )}
      {open === 'deleteRoom' && (
        <DeleteRoomSheet
          onClose={close}
          onDelete={async (typed) => {
            // 방을 지우면 로그아웃까지. 계정은 남는다. 상대의 로그인도 끊긴다(services/local.ts deleteRoom)
            await backend.deleteRoom(typed);
            await logout();
          }}
        />
      )}
      {/* 탈퇴 (2026-12-14 사용자 결정): 방이 있어도 여기서 바로. 확인 창의 빨간 [탈퇴]를 눌러야 된다.
          방·두 사람의 기록·사진·할 일과 내 계정이 지워지고 상대도 로그인 화면으로 간다. 시안의 '먼저 방을 지워야 해요'는 쓰지 않는다 */}
      {open === 'leave' && <LeaveDialog onClose={close} onLeft={onChanged} />}
    </Screen>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 lang="en" translate="no" className="m-0 mb-2 px-4 text-meta font-semibold tracking-[0.08em] text-ink-soft">
        {label}
      </h2>
      <div className="overflow-hidden rounded-sheet bg-card shadow-box [&>*+*]:border-t [&>*+*]:border-line-soft">{children}</div>
    </section>
  );
}

function PushGroup() {
  const support = pushSupport();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<'denied' | 'fail' | null>(null);
  useEffect(() => {
    if (support === 'ok') void pushOn().then(setOn, () => setOn(false));
  }, [support]);
  if (support === 'no') return null;
  const flip = async () => {
    if (busy || on === null) return;
    setBusy(true);
    setErr(null);
    try {
      if (on) {
        await disablePush();
        setOn(false);
      } else if ((await enablePush()) === 'on') setOn(true);
      else setErr('denied');
    } catch {
      setErr('fail');
    }
    setBusy(false);
  };
  return (
    <Group label="NOTIFICATIONS">
      {support === 'needInstall' ? (
        /* 아이폰은 홈 화면에 추가한 앱에서만 켤 수 있다 (안내 문구 예외, 2026-12-15 대표 결정) */
        <div className="flex min-h-14 items-center gap-3 px-4 py-2 opacity-50">
          <span className="shrink-0 text-body">알림</span>
          <span className="min-w-0 flex-1 text-right text-label text-ink-soft">홈 화면에 추가하면 켤 수 있어요</span>
        </div>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={!!on}
          aria-busy={busy || undefined}
          disabled={on === null || busy}
          onClick={() => void flip()}
          className="flex h-14 w-full cursor-pointer items-center gap-2 px-4 text-left disabled:cursor-default"
        >
          <span className="flex-1 text-body">알림</span>
          <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-ink' : 'bg-line-soft'} ${busy ? 'opacity-50' : ''}`}>
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-card shadow-card transition-[left] ${on ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </button>
      )}
      {err && (
        <p role="alert" className="m-0 px-4 py-3 text-label text-seal-ink">
          {err === 'denied' ? '휴대폰 설정에서 우리두리 알림을 허락해 주세요' : '저장하지 못했어요. 다시 해 주세요'}
        </p>
      )}
    </Group>
  );
}

function Row({ name, value, onClick }: { name: string; value?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-14 w-full cursor-pointer items-center gap-2 px-4 text-left">
      <span className="shrink-0 text-body">{name}</span>
      {value && <span className="min-w-0 flex-1 truncate text-right text-body text-ink-soft tnum">{value}</span>}
      {value && (
        <span aria-hidden="true" className="-ml-1 text-body text-ink-soft">
          ›
        </span>
      )}
    </button>
  );
}

/** 판 공통: 저장 중·실패 */
function useSave<T>(onSave: (v: T) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const run = async (v: T) => {
    if (busy) return;
    setBusy(true);
    setErr(false);
    try {
      await onSave(v);
    } catch {
      setErr(true);
      setBusy(false);
    }
  };
  return { busy, err, run, clearErr: () => setErr(false) };
}

function SaveError({ show, text = '저장하지 못했어요. 다시 해 주세요' }: { show: boolean; text?: string }) {
  return show ? (
    <p role="alert" className="m-0 mt-4 text-label text-seal-ink">
      {text}
    </p>
  ) : null;
}

function NickSheet({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (v: string) => Promise<void> }) {
  const [v, setV] = useState(initial);
  const { busy, err, run, clearErr } = useSave(onSave);
  const ok = isValidText(v, LIMITS.nickname);
  const save = () => ok && void run(v.trim());
  return (
    <Sheet label="닉네임" onClose={onClose} className="px-4 pb-safe">
      <h2 className="mt-1 mb-4 text-body font-semibold">닉네임</h2>
      <div className="field-line flex items-center border-b border-ink">
        <label className="sr-only" htmlFor="st-nick">
          닉네임
        </label>
        <input
          id="st-nick"
          name="nickname"
          autoComplete="nickname"
          spellCheck={false}
          enterKeyHint="done"
          value={v}
          onChange={(e) => {
            setV(clip(e.target.value, LIMITS.nickname));
            clearErr();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              save();
            }
          }}
          className="field h-11 min-w-0 flex-1 bg-transparent text-input"
        />
        <span className="text-tiny font-semibold text-ink-soft tnum">
          {countChars(v)}/{LIMITS.nickname}
        </span>
      </div>
      <SaveError show={err} />
      <PrimaryButton className="mt-6 mb-4" disabled={!ok} busy={busy} onClick={save}>
        저장
      </PrimaryButton>
    </Sheet>
  );
}

function GenderSheet({ initial, onClose, onSave }: { initial: Gender; onClose: () => void; onSave: (g: Gender) => Promise<void> }) {
  const [g, setG] = useState<Gender>(initial);
  const { busy, err, run, clearErr } = useSave(onSave);
  return (
    <Sheet label="성별" onClose={onClose} className="px-4 pb-safe">
      <h2 className="mt-1 mb-4 text-body font-semibold">성별</h2>
      <GenderPicker
        value={g}
        onChange={(x) => {
          setG(x);
          clearErr();
        }}
      />
      <SaveError show={err} />
      <PrimaryButton className="mt-6 mb-4" busy={busy} onClick={() => void run(g)}>
        저장
      </PrimaryButton>
    </Sheet>
  );
}

function WeekStartSheet({ initial, onClose, onSave }: { initial: CalendarStart; onClose: () => void; onSave: (v: CalendarStart) => void }) {
  const [v, setV] = useState<CalendarStart>(initial);
  const opt = (id: CalendarStart) => (
    <button
      type="button"
      role="radio"
      aria-checked={v === id}
      onClick={() => setV(id)}
      className={`flex h-12 flex-1 cursor-pointer items-center justify-center rounded-full text-body font-semibold ${v === id ? 'bg-ink text-paper' : 'border border-ink-soft/80 bg-paper-fill'}`}
    >
      {CALENDAR_START_NAMES[id]}
    </button>
  );
  return (
    <Sheet label="한 주 시작" onClose={onClose} className="px-4 pb-safe">
      <h2 className="mt-1 mb-4 text-body font-semibold">한 주 시작</h2>
      <div role="radiogroup" aria-label="한 주 시작" className="flex gap-2">
        {opt('sun')}
        {opt('mon')}
      </div>
      <PrimaryButton className="mt-6 mb-4" onClick={() => onSave(v)}>
        저장
      </PrimaryButton>
    </Sheet>
  );
}

function SinceSheet({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (iso: string) => Promise<void> }) {
  const [today] = useState(todayIso);
  const [v, setV] = useState<Ymd>(() => isoToYmd(initial));
  const { busy, err, run, clearErr } = useSave(onSave);
  return (
    <Sheet label="사귄 날" onClose={onClose} className="px-4 pb-safe">
      <h2 className="mt-1 mb-4 text-body font-semibold">사귄 날</h2>
      <DateWheel
        initial={v}
        today={today}
        onChange={(x) => {
          setV(x);
          clearErr();
        }}
      />
      <SaveError show={err} />
      <PrimaryButton className="mt-6 mb-4" busy={busy} onClick={() => void run(ymdToIso(v))}>
        저장
      </PrimaryButton>
    </Sheet>
  );
}

function DeleteRoomSheet({ onClose, onDelete }: { onClose: () => void; onDelete: (typed: string) => Promise<void> }) {
  const [v, setV] = useState('');
  const { busy, err, run, clearErr } = useSave(onDelete);
  const ok = deleteConfirmed(v);
  return (
    <Sheet label="방을 지울까요?" onClose={onClose} className="px-4 pb-safe">
      <h2 className="mt-1 mb-2 text-body font-semibold">방을 지울까요?</h2>
      <p className="m-0 mb-4 text-label text-ink-soft">두 사람의 기록과 사진이 모두 사라지고 되돌릴 수 없어요.</p>
      {/* 적을 말은 입력칸 안 흐린 글씨로만 (시안 그대로, 2026-12-14 사용자 결정). 화면 읽기용 레이블은 따로 */}
      <label htmlFor="st-del" className="sr-only">
        삭제라고 적어 주세요
      </label>
      <input
        id="st-del"
        name="delete-confirm"
        autoComplete="off"
        spellCheck={false}
        placeholder="삭제라고 적어 주세요"
        value={v}
        onChange={(e) => {
          setV(e.target.value);
          clearErr();
        }}
        className="field field-line h-11 w-full border-b border-ink bg-transparent text-input placeholder:text-ink-soft"
      />
      <SaveError show={err} text="지우지 못했어요. 다시 해 주세요" />
      <div className="mt-6 mb-4">
        <DangerButton disabled={!ok} busy={busy} onClick={() => void run(v.trim())}>
          지우기
        </DangerButton>
      </div>
    </Sheet>
  );
}

function LeaveDialog({ onClose, onLeft }: { onClose: () => void; onLeft: () => Promise<unknown> }) {
  const nav = useNav();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const leave = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await backend.deleteAccount();
      if (res !== 'ok') throw new Error(res);
      // 다음엔 처음부터: 이 기기에 남은 로그인 전 값과 지난 로그인 방식도 잊는다
      clearPending();
      forgetProvider();
      await onLeft();
      nav({ name: 'intro' }, { replace: true });
    } catch {
      setErr('탈퇴하지 못했어요. 다시 해 주세요');
      setBusy(false);
    }
  };
  return (
    <Dialog title="방과 기록을 모두 지우고 탈퇴할까요?" error={err}>
      <SoftButton onClick={onClose}>취소</SoftButton>
      <DangerButton busy={busy} onClick={() => void leave()}>
        탈퇴
      </DangerButton>
    </Dialog>
  );
}
