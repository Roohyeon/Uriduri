import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DayLabel } from './DayLabel';
import { Polaroid } from './Polaroid';
import { MaskingTape } from './MaskingTape';
import { CheckStrip } from './CheckStrip';
import { HeartIcon } from './icons';
import type { DayEntry, DecorPreset, Weekday } from './types';

/**
 * 요일 칸: 점선 테두리 + 요일 라벨 + 손글씨 글.
 * 상태
 * - 빈 칸: entries가 비면 안내 문구 (emptyText)
 * - 사진 없음: entry.photo가 없으면 글만. 사진이 있으면 폴라로이드 (넓은 칸에서는 사진 왼쪽, 글 오른쪽)
 * - 긴 글: clampLines 줄을 넘으면 접고 "더 보기" / "접기"
 * - 쓴 사람: 나 = ink, 상대 = partner 색 손글씨. 이름표 대신 화면 읽기용 글만 붙인다
 * - 장식(decor): 정해진 자리에 자동으로 붙는다 — 테이프 왼쪽 위 · 하트 라벨 오른쪽 위 · 빈 폴라로이드 오른쪽 위 · 체크 띠 맨 아래
 *   (장식 저장은 이번 작업에서 기기 안 localStorage에만 → 상대에게는 안 보임. types.ts DecorPreset 참고)
 * 칸 배치(두 칸 너비·주말 강조)는 wide·highlight로 화면이 정한다.
 */
export function DayCell({
  day,
  dateText,
  dateLabel,
  entries,
  highlight = false,
  wide = false,
  decor,
  clampLines = 4,
  emptyText = '아직 아무도 쓰지 않은 날이에요',
  onOpen,
  openLabel = '자세히 보기',
}: {
  day: Weekday;
  /** 라벨 옆 작은 날짜 (예: '11.23') */
  dateText?: string;
  /** 칸 이름 (화면 읽기, 예: '11월 23일 월요일') */
  dateLabel: string;
  entries: DayEntry[];
  /** 강조 칸 배경 (주말) */
  highlight?: boolean;
  /** 두 칸 너비 (사진 있는 날). 2열 그리드 안에서 grid-column: span 2 */
  wide?: boolean;
  decor?: DecorPreset;
  /** 이 줄 수를 넘으면 접는다 */
  clampLines?: number;
  emptyText?: string;
  /** 글을 누르면 (예: 영수증 상세로) */
  onOpen?: (entryId: string) => void;
  /** 글 단추의 화면 읽기 설명 뒤에 붙는 말 */
  openLabel?: string;
}) {
  const cls = ['day-cell', highlight && 'day-cell--highlight', wide && 'day-cell--wide', decor && `day-cell--decor-${decor}`].filter(Boolean).join(' ');
  return (
    <section className={cls} aria-label={dateLabel}>
      {decor === 'tape' && <MaskingTape corner="top-left" />}
      {decor === 'heart' && (
        <span className="day-cell__heart" aria-hidden="true"><HeartIcon /></span>
      )}
      {decor === 'polaroid' && (
        <span className="day-cell__mini-polaroid" aria-hidden="true"><Polaroid alt="" width={34} tilt={4} /></span>
      )}
      <div className="day-cell__head">
        <DayLabel day={day} />
        {dateText && <span className="day-cell__date" aria-hidden="true">{dateText}</span>}
      </div>
      {entries.length === 0 ? (
        <p className="day-cell__empty">{emptyText}</p>
      ) : (
        <ul className="day-cell__entries">
          {entries.map((e) => (
            <Entry key={e.id} entry={e} clampLines={clampLines} onOpen={onOpen} openLabel={openLabel} />
          ))}
        </ul>
      )}
      {decor === 'check' && <div className="day-cell__check"><CheckStrip height={12} /></div>}
    </section>
  );
}

function Entry({ entry, clampLines, onOpen, openLabel }: { entry: DayEntry; clampLines: number; onOpen?: (id: string) => void; openLabel: string }) {
  const textId = useId();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  // 접힌 상태에서 넘치는지 잰다 — 폭이 바뀔 때, 글꼴을 다 받았을 때 다시
  const measure = useCallback(() => {
    const el = textRef.current;
    if (!el || open) return;
    setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [open]);
  useLayoutEffect(measure, [measure, entry.text]);
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    let alive = true;
    void document.fonts?.ready.then(() => { if (alive) measure(); });
    return () => { alive = false; ro.disconnect(); };
  }, [measure]);

  const who = entry.author === 'me' ? '나' : entry.authorName;
  const text = (
    <p ref={textRef} id={textId} className="day-entry__text" style={{ '--clamp': clampLines } as CSSProperties}>
      <span className="sr-only">{who}의 글: </span>
      {entry.text}
    </p>
  );

  return (
    <li className={`day-entry day-entry--${entry.author}${entry.photo ? ' day-entry--photo' : ''}${open ? ' day-entry--open' : ''}`}>
      {entry.photo && (
        <div className="day-entry__photo">
          <Polaroid src={entry.photo.src} alt={entry.photo.alt} tilt={entry.author === 'me' ? -2 : 3} width={112} tape="top" />
        </div>
      )}
      <div className="day-entry__body">
        {onOpen ? (
          <button type="button" className="day-entry__open" onClick={() => onOpen(entry.id)}>
            {text}
            <span className="sr-only"> {openLabel}</span>
          </button>
        ) : text}
        {(overflows || open) && (
          <button type="button" className="day-entry__more" aria-expanded={open} aria-controls={textId} onClick={() => setOpen((v) => !v)}>
            {open ? '접기' : '더 보기'}
          </button>
        )}
      </div>
    </li>
  );
}
