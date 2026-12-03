import { useMemo, useState } from 'react';
import type { Receipt } from '../../data';
import { addDays, todayIso, type IsoDate } from '../../lib/dates';
import { weekDays } from '../../lib/news';
import { getWeekStart } from '../../lib/weekStartPref';
import { weekdayOf, WEEKDAY_KO } from '../paper';

/*
 * 편성표 블록 (기획서 6-4 ④) — 홈에 더하는 블록. 한 주 7일을 하루 한 줄로
 * - 한 줄 = 하루: 요일·날짜 | 정사각 사진 | 제목 1줄 · 내용 1줄(넘치면 …) · 쓴 사람
 * - 같은 날 여러 편이면 먼저 발행한 것 + 사진 옆 +N. 없는 날은 "(비어 있음)"
 * - 오늘 줄은 줄 전체 paper-highlight. ‹ › 로 지난주·다음 주, 줄을 누르면 그날 일기면
 */
export function ScheduleBlock({ byDate, onOpenDay }: { byDate: Map<IsoDate, Receipt[]>; onOpenDay: (iso: IsoDate) => void }) {
  const today = todayIso();
  const [start] = useState(getWeekStart);
  const [anchor, setAnchor] = useState(today);
  const days = useMemo(() => weekDays(anchor, start), [anchor, start]);
  const short = (iso: IsoDate) => iso.slice(5).replace('-', '.');

  return (
    <section className="sched" aria-label="편성표">
      <div className="sched__head">
        <h2 className="sched__title">편성표</h2>
        <div className="sched__nav">
          <button type="button" className="sched__navbtn" aria-label="지난주" onClick={() => setAnchor(addDays(days[0], -7))}>‹</button>
          <span className="sched__range">{short(days[0])} – {short(days[6])}</span>
          <button type="button" className="sched__navbtn" aria-label="다음 주" onClick={() => setAnchor(addDays(days[0], 7))}>›</button>
        </div>
      </div>
      <ul className="sched__list">
        {days.map((iso) => {
          const list = byDate.get(iso) ?? [];
          const first = list[0];
          const wd = weekdayOf(iso);
          const isToday = iso === today;
          return (
            <li key={iso} className={isToday ? 'is-today' : undefined}>
              <button
                type="button"
                className="sched__row"
                aria-label={`${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일 ${WEEKDAY_KO[wd]}${isToday ? ', 오늘' : ''}, ${first ? `${first.memo}, ${first.author}${list.length > 1 ? `, 외 ${list.length - 1}편` : ''}` : '비어 있음'}, 일기면 열기`}
                onClick={() => onOpenDay(iso)}
              >
                <span className="sched__day" aria-hidden="true">
                  <span className="sched__dayname">{wd}</span>
                  <span className="sched__daynum">{Number(iso.slice(8))}</span>
                </span>
                <span className="sched__thumb" aria-hidden="true">
                  {first?.photo.src && <img src={first.photo.src} alt="" />}
                  {list.length > 1 && <span className="sched__more">+{list.length - 1}</span>}
                </span>
                <span className="sched__body" aria-hidden="true">
                  {first ? (
                    <>
                      <span className="sched__line sched__line--title">{first.memo}</span>
                      {first.body && <span className="sched__line">{first.body.replace(/\s+/g, ' ')}</span>}
                      <span className="sched__who">{first.author}</span>
                    </>
                  ) : (
                    <span className="sched__line sched__line--empty">(비어 있음)</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
