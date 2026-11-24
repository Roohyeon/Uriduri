import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type ReactNode, type Ref } from 'react';
import { hashId, MOOD_NAMES, MOODS, type Mood, type Receipt } from '../../data';
import { MoodFace } from '../MoodFace';
import { Stamp } from '../Receipt';
import { LIMITS, clip, countChars, isValidText } from '../../lib/text';
import { preparePhoto } from '../../services/photos';
import type { PreparedPhoto } from '../../services';

/*
 * 일기면 기사 = 영수증 한 장 (2026-11-24 대표 결정: 시안 A안 — work/주간다이어리/시안/영수증일기합치기.html)
 * - 일기면 틀(날짜줄 → 제목 → 바이라인)은 그대로, 영수증의 좋은 점(테이프 폴라로이드, 점선 정보 줄, No.번호, 도장)만 가져온다
 * - 내 첫 기사 아래에는 손글씨 일기 본문(DiaryNote)
 * - 일기면에서 바로 쓰는 빈 기사 틀(DraftArticle) → 발행하면 프린터에서 밀려 나오는 애니메이션(printing)
 */

/** 오후 3:20 */
export const clock = (ms: number) => {
  if (!ms) return '';
  const d = new Date(ms);
  const h = d.getHours();
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const dotDate = (iso: string) => iso.split('-').join('.');

/** 점선으로 이어지는 영수증 정보 줄: 장소 ······ 망원시장 */
function InfoLine({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="dart__line">
      <dt>{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** 손글씨 일기 본문 — 글에 맞춰 높이가 늘어나는 글 칸 */
export function DiaryNote({ value, onChange, label, placeholder, autoFocus, onFocus, onBlur, noteRef }: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
  autoFocus?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  noteRef?: Ref<HTMLTextAreaElement>;
}) {
  const own = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  useEffect(() => { if (autoFocus) own.current?.focus(); }, [autoFocus]);
  return (
    <textarea
      ref={(el) => {
        own.current = el;
        if (typeof noteRef === 'function') noteRef(el);
        else if (noteRef) (noteRef as { current: HTMLTextAreaElement | null }).current = el;
      }}
      className="dday__notetext"
      value={value}
      rows={2}
      aria-label={label}
      placeholder={placeholder}
      onFocus={onFocus}
      onBlur={onBlur}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** 영수증 한 장 = 기사 한 편 */
export function ReceiptArticle({ r, mine, createdAt, onOpen, printing, children }: {
  r: Receipt;
  mine: boolean;
  createdAt: number;
  onOpen: () => void;
  /** 방금 발행: 프린터에서 밀려 나온다 */
  printing?: boolean;
  /** 사진·정보 줄 아래 (내 일기 본문) */
  children?: ReactNode;
}) {
  const tilt = [-1.4, 1.1, -0.7][hashId(r.id) % 3];
  const who = mine ? '나' : r.author;
  const body = (
    <article className={`dart${mine ? '' : ' is-partner'}`} aria-label={`${who}의 영수증 No.${r.no}`}>
      <p className="dart__kicker">
        <span>{clock(createdAt)}</span>
        <span>No.{r.no}</span>
      </p>
      <h2 className="dart__headline">
        <button type="button" className="dday__link" onClick={onOpen}>{r.memo || r.place || '영수증'}</button>
      </h2>
      <p className="dday__byline">글 · {who}</p>
      <figure className="dart__pola" style={{ transform: `rotate(${tilt}deg)` }}>
        <span className="dart__tape tape" aria-hidden="true" />
        <button type="button" className="dday__photo" aria-label={`${r.photo.label || '사진'}, 영수증 보기`} onClick={onOpen}>
          {r.photo.src ? <img src={r.photo.src} alt="" /> : <span className="dart__noimg" aria-hidden="true" />}
        </button>
        <figcaption className="dart__date">{dotDate(r.date)}</figcaption>
        {r.stamps.map((s) => (
          <span
            key={s.by}
            className="dart__stamp"
            style={{ left: `${Math.min(85, Math.max(15, s.x))}%`, top: `${Math.min(80, Math.max(20, s.y))}%` }}
          >
            <Stamp mark={s} size={62} />
          </span>
        ))}
      </figure>
      {(r.place || r.mood) && (
        <dl className="dart__lines">
          {r.place && <InfoLine k="장소">{r.place}</InfoLine>}
          {r.mood && <InfoLine k="기분"><MoodFace mood={r.mood} size={18} /></InfoLine>}
        </dl>
      )}
      {children}
    </article>
  );
  if (!printing) return body;
  // 영수증을 열 때와 같은 프린터: 검은 홀더 → 종이가 끊어서 밀려 나온다 (index.css .printer / .anim-unroll)
  return (
    <div className="dart-print">
      <div aria-hidden="true" className="printer dart-print__holder"><div className="paper-roll absolute inset-0" /></div>
      <div className="dart-print__mouth">
        <div className="anim-unroll dart-print__paper">{body}</div>
      </div>
    </div>
  );
}

export type DraftInput = { memo: string; place?: string; mood?: Mood; photo: PreparedPhoto };

/** 일기면에서 바로 쓰는 빈 기사 틀: 제목 → 사진 액자 → 장소·기분 → (일기 본문) */
export function DraftArticle({ kicker, canPublish: allowPublish, sending, failed, onPublish, onClose, note }: {
  kicker: string;
  /** 오늘 이후 날짜면 false — 발행 없이 일기만 */
  canPublish: boolean;
  sending: boolean;
  failed: false | 'alone' | 'error';
  onPublish: (input: DraftInput) => void;
  onClose: () => void;
  /** 내 영수증이 아직 없는 날이면 일기 본문 칸 */
  note?: ReactNode;
}) {
  const [memo, setMemo] = useState('');
  const [place, setPlace] = useState('');
  const [mood, setMood] = useState<Mood>();
  const [photo, setPhoto] = useState<{ prepared: PreparedPhoto; src: string }>();
  const [preparing, setPreparing] = useState(false);
  const [photoErr, setPhotoErr] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); titleRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.src); }, [photo]);

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setPreparing(true);
    setPhotoErr(false);
    try {
      const prepared = await preparePhoto(f);
      setPhoto({ prepared, src: URL.createObjectURL(prepared.blob) });
    } catch {
      setPhotoErr(true);
    } finally {
      setPreparing(false);
    }
  };

  const ready = allowPublish && !!photo && isValidText(memo, LIMITS.memo) && !sending && !preparing;
  const publish = () => {
    if (!ready || !photo) return;
    onPublish({ memo, place: place.trim() || undefined, mood, photo: photo.prepared });
  };

  return (
    <article className="dart dart--draft" aria-label="새 기사 쓰기">
      <p className="dart__kicker"><span>{kicker}</span><span>No.—</span></p>
      <label className="sr-only" htmlFor="draft-memo">한 줄 제목</label>
      <input
        id="draft-memo"
        ref={titleRef}
        className="dart__title-input"
        autoComplete="off"
        placeholder="오늘을 한 줄로"
        value={memo}
        onChange={(e) => setMemo(clip(e.target.value, LIMITS.memo))}
      />
      <p className="dart__count" aria-hidden="true">{countChars(memo)}/{LIMITS.memo}</p>

      {allowPublish && (
        <>
          <input ref={fileRef} type="file" accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onPick} />
          <figure className="dart__pola dart__pola--draft">
            <span className="dart__tape tape" aria-hidden="true" />
            <button
              type="button"
              className="dart__pick"
              aria-label={photo ? '사진 바꾸기' : '사진 고르기'}
              aria-busy={preparing}
              disabled={preparing || sending}
              onClick={() => fileRef.current?.click()}
            >
              {photo ? <img src={photo.src} alt="" /> : (
                <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.4" /><path d="M19 2.5v4M17 4.5h4" />
                </svg>
              )}
            </button>
          </figure>
          {photoErr && <p className="dart__err" role="alert">이 사진은 열 수 없어요. 다른 사진을 골라 주세요.</p>}
          <dl className="dart__lines">
            <InfoLine k="장소">
              <input
                className="dart__line-input"
                aria-label="장소"
                autoComplete="off"
                placeholder="어디서?"
                value={place}
                onChange={(e) => setPlace(clip(e.target.value, LIMITS.place))}
              />
            </InfoLine>
            <InfoLine k="기분">
              <span className="dart__moods" role="group" aria-label="기분">
                {MOODS.map((m) => (
                  <button key={m} type="button" className="dart__mood" aria-pressed={mood === m} aria-label={MOOD_NAMES[m]} onClick={() => setMood(mood === m ? undefined : m)}>
                    <MoodFace mood={m} size={18} label={false} />
                  </button>
                ))}
              </span>
            </InfoLine>
          </dl>
        </>
      )}

      {note}

      {failed && (
        <p className="dart__err" role="alert">
          {failed === 'alone' ? '상대가 방에 들어오면 발행할 수 있어요. 쓴 일기는 그대로 남아요.' : '발행하지 못했어요. 쓴 내용은 그대로 있어요. 다시 눌러 주세요.'}
        </p>
      )}
      <div className="dart__bar">
        <button type="button" className="dart__keep" onClick={onClose} disabled={sending}>일기로만 두기</button>
        {allowPublish && (
          <button type="button" className="dart__publish" disabled={!ready} aria-busy={sending} onClick={publish}>
            {sending ? '발행하는 중…' : '발행'}
          </button>
        )}
      </div>
    </article>
  );
}
