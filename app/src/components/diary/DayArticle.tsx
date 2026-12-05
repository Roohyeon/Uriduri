import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { STAMP_EXAMPLES, STAMP_MAX, type Receipt, type StampMark, type StampShape } from '../../data';
import { LIMITS, clip, countChars, isValidText } from '../../lib/text';
import { composeArticle, FIVE_W_FIELDS, hasFiveW, prefillFiveW } from '../../lib/fiveW';
import { loadDraft, saveDraft, type Draft } from '../../lib/drafts';
import { pickState } from '../../lib/cover';
import { preparePhoto } from '../../services/photos';
import { backend, type FiveW, type Gender, type Member, type PreparedPhoto } from '../../services';
import { SHAPE_NAMES, Stamp } from '../Receipt';
import { Sheet } from '../ui';
import { WEEKDAY_KO, weekdayOf } from '../paper/types';
import './article.css';

/*
 * 기사 글 (기획서 6-1 ~ 6-4, design.md 5장, 2026-12-03)
 * 위에서 아래로: 찜 하트(오른쪽 끝) → 바이라인(No. … D+) → 날짜줄(오른쪽 끝 작성자 닉네임) → 제목 → 대표 사진(4:3)
 *   → 내용 → (발행 뒤) 점선 → 반응 칸(답글·엠보싱 도장) → 대표화면으로 지정하기
 * - 상자로 감싸지 않는다. 내 글과 상대 글 모두 ink
 * - NewsArticle: 발행한 기사 글 (일기면·기사 글 상세)
 * - DraftArticle: 쓰는 중인 기사 글 (일기면에서 새로 쓰기, 상세에서 고치기). 반응 칸은 없다
 */

/** 12월 2일 화요일 */
export const longKo = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일 ${WEEKDAY_KO[weekdayOf(iso)]}`;
};
/** 받침에 맞는 이/가 */
export const iGa = (name: string) => {
  const c = name.trim().slice(-1).charCodeAt(0);
  return `${name}${c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? '이' : '가'}`;
};

/* ───────── 작은 조각 ───────── */

/** 닉네임 알약: 여자 pill-pink, 남자 pill-blue, 모르면 ink 테두리 (design.md 5장) */
export function NickPill({ name, gender }: { name: string; gender?: Gender }) {
  return <span className={`nick-pill${gender ? ` nick-pill--${gender}` : ''}`}>{name}</span>;
}

export function HeartGlyph({ filled, size = 22 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M12 19.5s-7.5-4.6-7.5-10A4 4 0 0 1 12 7a4 4 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10Z" />
    </svg>
  );
}

function CameraGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.4" />
    </svg>
  );
}

/** 바이라인: 왼쪽 끝 No.번호 · 오른쪽 끝 그날 D+ */
function Byline({ no, dplus, onOpen }: { no: string; dplus: number; onOpen?: () => void }) {
  const inner = (
    <>
      <span>No.{no}</span>
      <span>D+{dplus}</span>
    </>
  );
  return onOpen ? (
    <button type="button" className="art__byline" onClick={onOpen} aria-label={`No.${no}, D+${dplus}, 기사 글 크게 보기`}>{inner}</button>
  ) : (
    <p className="art__byline">{inner}</p>
  );
}

/** 날짜줄: 왼쪽 날짜 · 오른쪽 끝 작성자 닉네임 */
export function Dateline({ iso, author }: { iso: string; author: string }) {
  return (
    <p className="art__dateline">
      <span>{longKo(iso)}</span>
      <span><span className="sr-only">글 </span>{author}</span>
    </p>
  );
}

/** 글에 맞춰 높이가 늘어나는 글 칸 */
function AutoText({ value, onChange, label, placeholder, className, maxLength }: {
  value: string; onChange: (v: string) => void; label: string; placeholder?: string; className: string; maxLength: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      className={className}
      value={value}
      rows={1}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => onChange(clip(e.target.value, maxLength))}
    />
  );
}

/* ───────── 발행한 기사 글 ───────── */

export function NewsArticle({ r, me, partner, onOpen, printing, canPick, onChanged, big = false }: {
  r: Receipt;
  me: string;
  partner?: Member;
  /** 바이라인 누르기 → 기사 글 상세 */
  onOpen?: () => void;
  /** 방금 발행: 프린터에서 밀려 나온다 */
  printing?: boolean;
  /** 이번 주 기사 글이면 대표화면으로 지정하기 단추를 보인다 */
  canPick: boolean;
  /** 찜·반응·대표 지정을 저장한 뒤 */
  onChanged: () => void | Promise<void>;
  /** 상세 화면: 제목을 h1로 */
  big?: boolean;
}) {
  const mine = r.authorId === me;
  const likedNow = r.likes.some((l) => l.userId === me);
  const [liked, setLiked] = useState(likedNow);
  useEffect(() => setLiked(likedNow), [likedNow]);
  const [picks, setPicks] = useState(r.picks);
  useEffect(() => setPicks(r.picks), [r.picks]);
  const [err, setErr] = useState('');

  const like = async () => {
    setLiked(!liked);
    try { await backend.toggleLike(r.id); await onChanged(); } catch { setLiked(liked); setErr('찜하지 못했어요. 다시 눌러 주세요.'); }
  };
  const pick = async () => {
    const prev = picks;
    setPicks(prev.some((p) => p.userId === me) ? prev.filter((p) => p.userId !== me) : [...prev, { userId: me, at: Date.now() }]);
    try { await backend.togglePick(r.id); await onChanged(); } catch { setPicks(prev); setErr('저장하지 못했어요. 다시 눌러 주세요.'); }
  };

  const Title = big ? 'h1' : 'h2';
  const body = (
    <article className="art" aria-label={`${r.author}의 기사 글 No.${r.no}`}>
      <div className="art__top">
        <button type="button" className="art__heart" aria-pressed={liked} aria-label="찜하기" onClick={like}>
          <HeartGlyph filled={liked} />
        </button>
      </div>
      <Byline no={r.no} dplus={r.dplus} onOpen={onOpen} />
      <Dateline iso={r.date} author={r.author} />
      <Title className="art__title">{r.memo}</Title>
      <figure className="art__hero">
        {onOpen ? (
          <button type="button" className="art__photo" aria-label={`${r.photo.label || '사진'}, 기사 글 크게 보기`} onClick={onOpen}>
            {r.photo.src ? <img src={r.photo.src} alt="" /> : <span className="art__noimg" aria-hidden="true" />}
          </button>
        ) : (
          <div className="art__photo">{r.photo.src ? <img src={r.photo.src} alt={r.photo.label} /> : <span className="art__noimg" role="img" aria-label={r.photo.label} />}</div>
        )}
        {/* 사진 설명 줄 — 실제 신문의 사진 크레딧처럼 (design.md 5장) */}
        {/* 신문 사진 설명처럼 ▲ 날짜 · 사진 찍은 사람 (2026-12-05) */}
        {r.photo.src && <figcaption className="art__cap">▲ {longKo(r.date)} · 사진 {r.author}</figcaption>}
      </figure>
      {r.body && <p className="art__body">{r.body}</p>}

      <Reaction r={r} me={me} mine={mine} partner={partner} onChanged={onChanged} />

      {canPick && <PickButton state={pickState(picks, me, partner?.id)} partnerName={partner?.nickname ?? '상대'} onPress={pick} />}
      {err && <p className="art__err" role="alert">{err}</p>}
    </article>
  );
  if (!printing) return body;
  // 프린터에서 "밀고 → 멈춤"을 되풀이하며 밀려 나온다 (index.css .printer / .anim-unroll)
  return (
    <div className="dart-print">
      <div aria-hidden="true" className="printer dart-print__holder"><div className="paper-roll absolute inset-0" /></div>
      <div className="dart-print__mouth">
        <div className="anim-unroll dart-print__paper">{body}</div>
      </div>
    </div>
  );
}

/** 대표화면으로 지정하기 (기획서 6-4 표) — 주 행동이 아니라 테두리 알약 */
function PickButton({ state, partnerName, onPress }: { state: ReturnType<typeof pickState>; partnerName: string; onPress: () => void }) {
  return (
    <div className="art__pick">
      {state === 'theirs' && <p className="art__pick-note">{iGa(partnerName)} 대표로 고르고 싶어 해요</p>}
      <button
        type="button"
        className={`art__pick-btn${state === 'both' ? ' is-on' : ''}`}
        aria-pressed={state === 'mine' || state === 'both'}
        onClick={onPress}
      >
        {state === 'both' ? '이번 주 1면' : state === 'mine' ? '상대 확인을 기다려요' : '대표화면으로 지정하기'}
      </button>
    </div>
  );
}

/* ───────── 반응 칸 (기획서 6-3) ───────── */

function Reaction({ r, me, mine, partner, onChanged }: { r: Receipt; me: string; mine: boolean; partner?: Member; onChanged: () => void | Promise<void> }) {
  // 반응을 남길 수 있는 사람 = 작성자가 아닌 사람(상대)
  const reactor = mine ? partner?.id : me;
  const reply = r.replies.find((x) => x.by === reactor);
  const stamp = r.stamps.find((s) => s.by === reactor);
  const [draft, setDraft] = useState(reply?.text ?? '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stampOpen, setStampOpen] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (!editing) setDraft(reply?.text ?? ''); }, [reply?.text, editing]);

  const saveReply = async (text: string) => {
    setSaving(true);
    setErr('');
    try {
      await backend.setReply(r.id, text);
      setEditing(false);
      await onChanged();
    } catch {
      setErr('답글을 남기지 못했어요. 다시 눌러 주세요.');
    } finally {
      setSaving(false);
    }
  };
  const saveStamp = async (next: { shape: StampShape; label: string } | null) => {
    setErr('');
    try {
      if (next) {
        await backend.setStamp(r.id, { shape: next.shape, label: next.label, rot: Math.round(Math.random() * 16 - 8), x: 80, y: 80 });
        setPressed(true);
      } else await backend.removeStamp(r.id);
      setStampOpen(false);
      await onChanged();
    } catch {
      setErr('도장을 찍지 못했어요. 다시 눌러 주세요.');
    }
  };

  const empty = !reply && !stamp;
  return (
    <section className="art__react" aria-label="반응">
      {mine ? (
        // 작성자 화면: 상대가 남긴 것만 보인다
        empty ? <p className="art__react-empty">상대방이 아직 글을 안 적었어요</p> : reply && <ReplyLine name={reply.byName} gender={reply.gender} text={reply.text} />
      ) : reply && !editing ? (
        <div className="art__reply-wrap">
          <ReplyLine name={reply.byName} gender={reply.gender} text={reply.text} />
          <button type="button" className="art__textbtn" onClick={() => setEditing(true)}>고치기</button>
        </div>
      ) : (
        <div className="art__reply-form">
          <AutoText className="art__reply-input" value={draft} onChange={setDraft} label="답글" placeholder="한마디 남기기" maxLength={LIMITS.reply} />
          <div className="art__reply-bar">
            <span className="art__count" aria-hidden="true">{countChars(draft)}/{LIMITS.reply}</span>
            {editing && reply && <button type="button" className="art__textbtn" onClick={() => void saveReply('')} disabled={saving}>지우기</button>}
            {editing && <button type="button" className="art__textbtn" onClick={() => setEditing(false)}>그대로 두기</button>}
            <button type="button" className="art__line-pill" disabled={!isValidText(draft, LIMITS.reply) || saving} aria-busy={saving} onClick={() => void saveReply(draft)}>
              남기기
            </button>
          </div>
        </div>
      )}

      <div className="art__stamp-row">
        {!mine && !stamp && <button type="button" className="art__line-pill" onClick={() => setStampOpen(true)}>도장 찍기</button>}
        {stamp && (
          mine ? (
            <span className={`art__stamp${pressed ? ' is-pressing' : ''}`}><Stamp mark={stamp} size={64} ink={false} /></span>
          ) : (
            <button type="button" className={`art__stamp${pressed ? ' is-pressing' : ''}`} aria-label={`내 도장: ${stamp.label}, 바꾸기`} onClick={() => setStampOpen(true)} onAnimationEnd={() => setPressed(false)}>
              <Stamp mark={stamp} size={64} ink={false} />
            </button>
          )
        )}
      </div>
      {err && <p className="art__err" role="alert">{err}</p>}
      {stampOpen && <StampSheet current={stamp} onClose={() => setStampOpen(false)} onSave={saveStamp} />}
    </section>
  );
}

function ReplyLine({ name, gender, text }: { name: string; gender?: Gender; text: string }) {
  return (
    <p className="art__reply">
      <NickPill name={name} gender={gender} />
      <span className="sr-only">의 답글: </span>
      <span className="art__reply-text">{text}</span>
    </p>
  );
}

/** 도장 고르기: 모양 3종 + 직접 쓰는 문구(최대 6자), 예시 문구는 접었다 펴는 목록 */
export function StampSheet({ current, onClose, onSave }: {
  current?: StampMark;
  onClose: () => void;
  onSave: (v: { shape: StampShape; label: string } | null) => void;
}) {
  const [shape, setShape] = useState<StampShape>(current?.shape ?? 'circle');
  const [label, setLabel] = useState(current?.label ?? '');
  const ok = isValidText(label, STAMP_MAX);
  return (
    <Sheet title="도장 찍기" onClose={onClose}>
      <fieldset className="stamp-sheet__shapes">
        <legend className="stamp-sheet__label">모양</legend>
        {(Object.keys(SHAPE_NAMES) as StampShape[]).map((k) => (
          <button key={k} type="button" className="stamp-sheet__shape" aria-pressed={shape === k} onClick={() => setShape(k)}>
            <Stamp mark={{ by: '', shape: k, label: '', rot: 0, x: 0, y: 0 }} size={44} ink={false} />
            <span>{SHAPE_NAMES[k]}</span>
          </button>
        ))}
      </fieldset>
      <label className="stamp-sheet__label" htmlFor="stamp-label">문구</label>
      <div className="stamp-sheet__row">
        <input
          id="stamp-label"
          className="stamp-sheet__input"
          autoComplete="off"
          placeholder="예: 또 가자!"
          value={label}
          onChange={(e) => setLabel(clip(e.target.value, STAMP_MAX))}
          onKeyDown={(e) => { if (e.key === 'Enter' && ok) onSave({ shape, label: label.trim() }); }}
        />
        <span className="art__count" aria-hidden="true">{countChars(label)}/{STAMP_MAX}</span>
      </div>
      <details className="stamp-sheet__ex">
        <summary>문구 예시 보기</summary>
        <div className="stamp-sheet__chips">
          {STAMP_EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="art__line-pill" aria-pressed={label === ex} onClick={() => setLabel(ex)}>{ex}</button>
          ))}
        </div>
      </details>
      <button type="button" className="news-primary" disabled={!ok} onClick={() => onSave({ shape, label: label.trim() })}>
        {current ? '도장 다시 찍기' : '도장 찍기'}
      </button>
      {current && <button type="button" className="art__textbtn" onClick={() => onSave(null)}>내 도장 지우기</button>}
    </Sheet>
  );
}

/* ───────── 쓰는 중인 기사 글 ───────── */

export type DraftInput = { memo: string; body: string; fiveW?: FiveW; photo?: PreparedPhoto };

export function DraftArticle({ iso, roomId, me, author, dplus, partnerName, canPublish, sending, failed, onPublish, onClose, editing }: {
  iso: string;
  roomId: string;
  me: string;
  /** 날짜줄 오른쪽 끝: 내 닉네임 */
  author: string;
  dplus: number;
  /** 육하원칙 '누구랑' 미리 채우기 */
  partnerName?: string;
  /** 오늘 이후 날짜면 false — 써서 저장만 하고 발행은 그날부터 */
  canPublish: boolean;
  sending: boolean;
  failed: false | 'alone' | 'error';
  onPublish: (input: DraftInput) => void;
  onClose: () => void;
  /** 발행한 기사 글 고치기 (사진은 바꿀 때만) */
  editing?: { no: string; memo: string; body?: string; fiveW?: FiveW; photoSrc?: string };
}) {
  const [d, setD] = useState<Draft>(() =>
    editing ? { memo: editing.memo, body: editing.body ?? '', fiveW: editing.fiveW ?? {}, mode: 'free' } : loadDraft(roomId, me, iso),
  );
  // 쓰는 대로 이 기기에 남긴다 (고치는 중에는 남기지 않는다)
  useEffect(() => { if (!editing) saveDraft(roomId, me, iso, d); }, [d, editing, roomId, me, iso]);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  const [photo, setPhoto] = useState<{ prepared: PreparedPhoto; src: string }>();
  const [preparing, setPreparing] = useState(false);
  const [photoErr, setPhotoErr] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.src); }, [photo]);
  // 틀이 열리면 보이게만 하고, 커서는 어느 칸에도 두지 않는다 (기획서 6-1)
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => { rootRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);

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

  const hasPhoto = !!photo || !!editing?.photoSrc;
  const ready = canPublish && hasPhoto && isValidText(d.memo, LIMITS.memo) && !sending && !preparing;
  const publish = () => {
    if (!ready) return;
    onPublish({ memo: d.memo, body: d.body, fiveW: hasFiveW(d.fiveW) ? d.fiveW : undefined, photo: photo?.prepared });
  };
  const shownSrc = photo?.src ?? editing?.photoSrc;

  return (
    <article ref={rootRef} className="art art--draft" aria-label={editing ? '기사 글 고치기' : '새 기사 글 쓰기'}>
      <div className="art__top"><span className="art__heart is-ghost" aria-hidden="true"><HeartGlyph filled={false} /></span></div>
      <Byline no={editing?.no ?? '—'} dplus={dplus} />
      <Dateline iso={iso} author={author} />
      <label className="sr-only" htmlFor={`draft-memo-${iso}`}>기사 제목 (최대 {LIMITS.memo}자)</label>
      <AutoTitle id={`draft-memo-${iso}`} value={d.memo} onChange={(memo) => set({ memo })} />
      <p className="art__count art__count--title" aria-hidden="true">{countChars(d.memo)}/{LIMITS.memo}</p>

      <input ref={fileRef} type="file" accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onPick} />
      <figure className="art__hero">
        <button
          type="button"
          className="art__pick-photo"
          aria-label={shownSrc ? '사진 바꾸기' : '사진 고르기'}
          aria-busy={preparing}
          disabled={preparing || sending}
          onClick={() => fileRef.current?.click()}
        >
          {shownSrc ? <img src={shownSrc} alt="" /> : <CameraGlyph />}
        </button>
      </figure>
      {photoErr && <p className="art__err" role="alert">이 사진은 열 수 없어요. 다른 사진을 골라 주세요.</p>}

      <ContentField
        iso={iso}
        partnerName={partnerName}
        draft={d}
        onChange={set}
      />

      {failed && (
        <p className="art__err" role="alert">
          {failed === 'alone' ? '상대가 방에 들어오면 발행할 수 있어요. 쓴 내용은 그대로 남아요.' : '발행하지 못했어요. 쓴 내용은 그대로 있어요. 다시 눌러 주세요.'}
        </p>
      )}
      <div className="art__bar">
        <button type="button" className="news-primary" disabled={!ready} aria-busy={sending} onClick={publish}>
          {sending ? (editing ? '저장하는 중…' : '발행하는 중…') : editing ? '고친 내용 저장' : canPublish ? '발행' : '발행은 그날부터'}
        </button>
        <button type="button" className="art__textbtn" onClick={onClose} disabled={sending}>{editing ? '그대로 두기' : '닫기'}</button>
      </div>
    </article>
  );
}

/** 제목 칸: 한 줄처럼 보이되 길면 줄을 바꿔 보여 준다 (Enter는 막는다) */
function AutoTitle({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      id={id}
      ref={ref}
      rows={1}
      className="art__title art__title-input"
      autoComplete="off"
      placeholder="기사 제목 한 줄"
      value={value}
      onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
      onChange={(e) => onChange(clip(e.target.value.replace(/\n/g, ' '), LIMITS.memo))}
    />
  );
}

/** 내용 칸: 자유 입력 ↔ 육하원칙 6칸 (기획서 6-2) */
function ContentField({ iso, partnerName, draft, onChange }: {
  iso: string;
  partnerName?: string;
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const fiveW = draft.mode === 'fiveW';
  const [ask, setAsk] = useState<string | null>(null); // 덮어쓰기 전에 묻기
  const toggle = () => {
    if (fiveW) { onChange({ mode: 'free' }); return; }
    // 처음 열 때 언제·누구랑을 미리 채운다 (이미 쓴 칸은 그대로)
    const pre = prefillFiveW(iso, new Date().getHours(), partnerName);
    onChange({ mode: 'fiveW', fiveW: { ...pre, ...Object.fromEntries(Object.entries(draft.fiveW).filter(([, v]) => v?.trim())) } });
  };
  const make = () => {
    const text = composeArticle(draft.fiveW, Date.now() % 3);
    if (!text) return;
    if (draft.body.trim()) { setAsk(text); return; }
    onChange({ body: clip(text, LIMITS.body), mode: 'free' });
  };
  return (
    <div className={`art__content${fiveW ? ' is-fivew' : ''}`}>
      {fiveW ? (
        <div className="fivew" id={`fivew-${iso}`}>
          {FIVE_W_FIELDS.map((f) => (
            <label key={f.key} className="fivew__row">
              <span className="fivew__label">{f.label}</span>
              <input
                className="fivew__input"
                autoComplete="off"
                placeholder={f.placeholder}
                value={draft.fiveW[f.key] ?? ''}
                onChange={(e) => onChange({ fiveW: { ...draft.fiveW, [f.key]: clip(e.target.value, 40) } })}
              />
            </label>
          ))}
          {ask ? (
            <div className="fivew__ask" role="group" aria-label="이미 쓴 내용을 바꿀까요?">
              <p>이미 쓴 내용을 이 초안으로 바꿀까요?</p>
              <button type="button" className="art__line-pill" onClick={() => { onChange({ body: clip(ask, LIMITS.body), mode: 'free' }); setAsk(null); }}>바꾸기</button>
              <button type="button" className="art__textbtn" onClick={() => setAsk(null)}>그대로 두기</button>
            </div>
          ) : (
            <button type="button" className="art__line-pill fivew__make" disabled={!hasFiveW(draft.fiveW)} onClick={make}>기사로 만들기</button>
          )}
        </div>
      ) : (
        <AutoText className="art__body art__body-input" value={draft.body} onChange={(body) => onChange({ body })} label="내용" placeholder="기록할 내용을 적어주세요" maxLength={LIMITS.body} />
      )}
      <div className="art__content-foot">
        <button type="button" className={`art__fivew-btn${fiveW ? ' is-on' : ''}`} aria-expanded={fiveW} aria-controls={fiveW ? `fivew-${iso}` : undefined} onClick={toggle}>
          육하원칙
        </button>
      </div>
    </div>
  );
}
