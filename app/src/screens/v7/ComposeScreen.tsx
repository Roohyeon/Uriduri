// 새 기록 (v7) — 사진과 제목이 있어야 올릴 수 있다. 하단 메뉴는 숨는다.
// 기준: prd v7 6-2, 핸드오프 5·7장, 시안 design/uriduri/ui/src/screens/Compose.tsx, 02-Dear-Diary 5장
import { useEffect, useRef, useState } from 'react';
import { backend, peekView, putView, type DiaryWeek, type PreparedPhoto } from '../../services';
import { isHeic, preparePhoto } from '../../services/photos';
import { todayIso } from '../../lib/dates';
import { clampDay, DIARY_LIMITS, isValidTitle, mondayOf } from '../../lib/diary';
import { countChars } from '../../lib/text';
import { useNav } from '../../components/v7/nav';
import { Dialog, Icon, IconButton, Photo, PrimaryButton, Screen, SoftButton, Status } from '../../components/v7/ui';
import { flash } from './diaryFlash';

export function ComposeScreen({ date: wanted }: { date: string }) {
  const nav = useNav();
  // 열 때 보고 있던 날의 기록이 된다. 지난 날도 된다 (2026-12-14 사용자 결정). 오늘 뒤의 날·틀린 날짜는 오늘로
  const [date] = useState(() => clampDay(wanted, todayIso()));
  // 사진: 고르자마자 원본으로 미리 보여 주고, 줄이는 일(job)은 뒤에서 한다 → 올리기를 누를 때 기다림이 짧다 (2026-12-14)
  const [photo, setPhoto] = useState<{ job: Promise<PreparedPhoto>; url: string } | null>(null);
  const [progress, setProgress] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [photoErr, setPhotoErr] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  // 주소의 날짜가 틀렸거나 오늘 뒤면 고친 주소로 바꿔 둔다 (Dear Diary와 같게)
  useEffect(() => {
    if (date !== wanted) nav({ name: 'compose', date }, { replace: true });
  }, [date, wanted, nav]);
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  const ready = !!photo && isValidTitle(title) && countChars(body) <= DIARY_LIMITS.body;
  const dirty = !!photo || title.trim() !== '' || body.trim() !== '';

  const backToDiary = () => {
    if (flash.fromDiary()) {
      flash.setFromDiary(false);
      window.history.back();
    } else nav({ name: 'diaryDay', date }, { replace: true });
  };

  const send = async () => {
    if (!photo || !ready) return;
    setSending(true);
    setFailed(false);
    setProgress(0);
    try {
      const p = await photo.job; // 아직 줄이는 중이면 끝날 때까지 (0~10%)
      setProgress(10);
      const e = await backend.addEntry({ date, title, body, photo: p, onProgress: (pct) => setProgress(10 + Math.round(pct * 0.9)) });
      setProgress(100);
      // 기억해 둔 그 주에도 넣어 두어, 돌아가면 새 카드가 바로 보이게 (2026-12-16)
      const week = peekView<DiaryWeek>('week', mondayOf(date));
      if (week && !week.entries.some((x) => x.id === e.id)) putView('week', mondayOf(date), { ...week, entries: [...week.entries, e] });
      flash.setPosted(e.id);
      backToDiary();
    } catch {
      setFailed(true); // 쓴 내용은 그대로 남는다
      setSending(false);
    }
  };

  return (
    <Screen>
      <header className="shrink-0">
        <div className="relative flex h-[52px] items-center justify-center">
          <div className="absolute top-1/2 left-1 -translate-y-1/2">
            <IconButton icon="back" label="뒤로" onClick={() => (dirty && !sending ? setAskLeave(true) : backToDiary())} />
          </div>
          <h1 className="m-0 font-serif text-title font-bold outline-none">새 기록</h1>
        </div>
        <div className="mx-4 border-t border-ink" />
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4">
        {photo ? (
          /* 사진이 있으면 사진 전체가 "사진 바꾸기" 버튼 (2026-12-11 사용자 결정) */
          <button type="button" aria-label="사진 바꾸기" onClick={() => file.current?.click()} className="block w-full shrink-0 cursor-pointer rounded-card">
            <Photo src={photo.url} className="aspect-square w-full rounded-card" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => file.current?.click()}
            aria-label="사진 고르기"
            className="flex aspect-square w-full shrink-0 cursor-pointer items-center justify-center rounded-card border border-dashed border-ink-soft text-ink-soft"
          >
            <Icon name="camera" size={28} />
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*,.heic,.heif"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setPhotoErr(false);
            const job = preparePhoto(f); // 줄이고 다시 그려 위치 정보를 지운다
            const entry = { job, url: URL.createObjectURL(f) };
            setPhoto(entry);
            job.then(
              async (p) => {
                // 브라우저가 원본을 못 보여 주는 사진(갤럭시 HEIC 등)은 바꾼 사진으로 미리 보기
                if (!(await isHeic(f))) return;
                const url = URL.createObjectURL(p.blob);
                setPhoto((cur) => (cur === entry ? { job, url } : (URL.revokeObjectURL(url), cur)));
              },
              () => {
                setPhotoErr(true);
                setPhoto((cur) => (cur === entry ? null : cur));
              },
            );
          }}
        />
        {photoErr && (
          <p role="alert" className="m-0 mt-2 text-label text-seal-ink">
            이 사진은 열 수 없어요. 다른 사진을 골라 주세요
          </p>
        )}

        <label className="sr-only" htmlFor="c-title">
          제목
        </label>
        <textarea
          id="c-title"
          value={title}
          maxLength={DIARY_LIMITS.title}
          onChange={(e) => setTitle(e.target.value.replace(/[\r\n]/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          placeholder="제목"
          rows={1}
          className="field field-line mt-4 min-h-11 w-full shrink-0 resize-none border-b border-ink bg-transparent py-2.5 font-serif text-input font-bold break-words [field-sizing:content] placeholder:font-sans placeholder:font-normal placeholder:text-ink-soft"
        />
        <label className="sr-only" htmlFor="c-body">
          내용
        </label>
        <textarea
          id="c-body"
          value={body}
          maxLength={DIARY_LIMITS.body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="내용 (안 써도 돼요)"
          rows={5}
          className="field field-box mt-3 min-h-[120px] w-full flex-1 resize-none bg-transparent text-input placeholder:text-ink-soft"
        />
      </main>

      <footer className="shrink-0 px-4 pt-2 pb-safe">
        {failed && (
          <p role="alert" className="m-0 mb-2 text-center text-label text-seal-ink">
            올리지 못했어요. 다시 눌러 주세요
          </p>
        )}
        <Status text={sending ? '올리는 중' : undefined} />
        {sending ? (
          /* 올리는 중: 버튼이 왼쪽부터 차오르고 도는 표시와 0~100% (2026-12-14 사용자 요청) */
          <div
            role="progressbar"
            aria-label="올리는 중"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="relative flex h-12 w-full items-center justify-center overflow-hidden rounded-full bg-ink/35 text-body font-semibold text-paper"
          >
            <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-ink transition-[width] duration-200" style={{ width: `${progress}%` }} />
            <span className="relative flex items-center gap-2 tnum">
              <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-paper/40 border-t-paper motion-reduce:animate-none" />
              올리는 중 {progress}%
            </span>
          </div>
        ) : (
          <PrimaryButton disabled={!ready} onClick={() => void send()}>
            올리기
          </PrimaryButton>
        )}
      </footer>

      {askLeave && (
        <Dialog title="쓴 내용을 버릴까요?">
          <SoftButton onClick={() => setAskLeave(false)}>취소</SoftButton>
          <PrimaryButton onClick={backToDiary}>버리기</PrimaryButton>
        </Dialog>
      )}
    </Screen>
  );
}
