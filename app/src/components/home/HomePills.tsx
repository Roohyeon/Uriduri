import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { backend, type HomeItem, type HomeListKind } from '../../services';
import { LIMITS, clip, isValidText } from '../../lib/text';
import { Sheet } from '../ui';

/*
 * 우리의 할 일 · 버킷리스트 알약 (기획서 6-4 ③)
 * - 한 flex 줄: [우리의 할 일 +] 항목들 [버킷리스트 +] 항목들. 넘치면 줄바꿈. 화면을 바꾸는 메뉴가 아니다
 * - 톡 = 완료(✓, 색이 빠지고 줄이 그어짐) ↔ 되돌리기. 꾹 = 고치기·지우기. 이름 알약 톡 = 새 항목 (최대 20자)
 * - 목록마다 안 한 것이 앞, 완료한 것이 뒤. 완료는 최근 3개만, 나머지는 접힌다
 */

const LISTS: { kind: HomeListKind; name: string }[] = [
  { kind: 'todo', name: '우리의 할 일' },
  { kind: 'bucket', name: '버킷리스트' },
];
const HOLD_MS = 450;
const DONE_SHOWN = 3;

/** kind를 주면 그 목록 하나만 (홈에 더한 블록 하나 = 목록 하나) */
export function HomePills({ kind: only }: { kind?: HomeListKind } = {}) {
  const lists = only ? LISTS.filter((l) => l.kind === only) : LISTS;
  const [items, setItems] = useState<HomeItem[]>([]);
  const [adding, setAdding] = useState<HomeListKind | null>(null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<HomeItem | null>(null);
  const [open, setOpen] = useState<Record<HomeListKind, boolean>>({ todo: false, bucket: false });
  const [err, setErr] = useState('');

  const reload = useCallback(async () => {
    try { setItems(await backend.listHomeItems()); } catch { setErr('할 일을 불러오지 못했어요.'); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (fn: () => Promise<unknown>) => {
    setErr('');
    try { await fn(); await reload(); } catch { setErr('저장하지 못했어요. 다시 눌러 주세요.'); }
  };
  const add = async () => {
    if (!adding || !isValidText(text, LIMITS.homeItem)) { setAdding(null); setText(''); return; }
    const k = adding;
    await run(() => backend.addHomeItem(k, text));
    setText('');
    // 이어서 더 쓸 수 있게 칸은 열어 둔다
  };

  // 꾹 누르기 → 고치기·지우기. 톡 → 완료
  const hold = useRef<{ id: string; timer: number; fired: boolean } | null>(null);
  const down = (it: HomeItem) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    hold.current = { id: it.id, fired: false, timer: window.setTimeout(() => { if (hold.current) { hold.current.fired = true; setEditing(it); } }, HOLD_MS) };
  };
  const cancel = () => { if (hold.current) window.clearTimeout(hold.current.timer); };
  const tap = (it: HomeItem) => {
    const h = hold.current;
    cancel();
    hold.current = null;
    if (h?.fired) return;
    void run(() => backend.updateHomeItem(it.id, { done: !it.done }));
  };

  return (
    <section className="home-pills" aria-label={lists.map((l) => l.name).join('과 ')}>
      <ul className="home-pills__row">
        {lists.map(({ kind, name }) => {
          const mine = items.filter((x) => x.kind === kind);
          const todo = mine.filter((x) => !x.done).sort((a, b) => a.createdAt - b.createdAt);
          const done = mine.filter((x) => x.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
          const shownDone = open[kind] ? done : done.slice(0, DONE_SHOWN);
          const folded = done.length - shownDone.length;
          return [
            // 이름 알약 안에 + (2026-12-03 사용자 요청: 연한 회색 파스텔, + 를 알약 안으로)
            <li key={`${kind}-name`}>
              <button type="button" className="pill pill--name" aria-label={`${name}에 더하기`} onClick={() => { setAdding(kind); setText(''); }}>
                {name}<span className="pill__plus" aria-hidden="true">+</span>
              </button>
            </li>,
            ...[...todo, ...shownDone].map((it) => (
              <li key={it.id}>
                <button
                  type="button"
                  className={`pill pill--item${it.done ? ' is-done' : ''}`}
                  aria-pressed={it.done}
                  aria-label={`${it.text}, ${name}${it.done ? ', 완료' : ''}. 꾹 누르면 고치기`}
                  onPointerDown={down(it)}
                  onPointerUp={() => tap(it)}
                  onPointerLeave={cancel}
                  onPointerCancel={cancel}
                  onContextMenu={(e) => { e.preventDefault(); cancel(); setEditing(it); }}
                  // 키보드·화면 읽기로 누른 것 (손가락·마우스는 위의 pointer로 처리)
                  onClick={(e) => { if (e.detail === 0) void run(() => backend.updateHomeItem(it.id, { done: !it.done })); }}
                >
                  {it.done && <span aria-hidden="true">✓ </span>}
                  {it.text}
                </button>
              </li>
            )),
            folded > 0 && (
              <li key={`${kind}-more`}>
                <button type="button" className="pill pill--more" onClick={() => setOpen((o) => ({ ...o, [kind]: true }))}>완료 {folded}개 더</button>
              </li>
            ),
            adding === kind && (
              <li key={`${kind}-add`}>
                <span className="pill pill--input">
                  <input
                    autoFocus
                    aria-label={`${name}에 더할 항목 (최대 ${LIMITS.homeItem}자)`}
                    value={text}
                    size={Math.max(4, [...text].length + 1)}
                    onChange={(e) => setText(clip(e.target.value, LIMITS.homeItem))}
                    onKeyDown={(e) => { if (e.key === 'Enter') void add(); if (e.key === 'Escape') { setAdding(null); setText(''); } }}
                    onBlur={() => void add().then(() => setAdding(null))}
                  />
                </span>
              </li>
            ),
          ];
        })}
      </ul>
      {err && <p className="home-pills__err" role="alert">{err}</p>}
      {editing && <EditSheet item={editing} onClose={() => setEditing(null)} onSave={(t) => run(() => backend.updateHomeItem(editing.id, { text: t })).then(() => setEditing(null))} onDelete={() => run(() => backend.deleteHomeItem(editing.id)).then(() => setEditing(null))} />}
    </section>
  );
}

function EditSheet({ item, onClose, onSave, onDelete }: { item: HomeItem; onClose: () => void; onSave: (t: string) => void; onDelete: () => void }) {
  const [t, setT] = useState(item.text);
  return (
    <Sheet title={item.kind === 'todo' ? '할 일 고치기' : '버킷리스트 고치기'} onClose={onClose}>
      <label className="stamp-sheet__label" htmlFor="home-item-edit">항목 (최대 {LIMITS.homeItem}자)</label>
      <input id="home-item-edit" className="stamp-sheet__input" autoComplete="off" value={t} onChange={(e) => setT(clip(e.target.value, LIMITS.homeItem))} onKeyDown={(e) => { if (e.key === 'Enter' && isValidText(t, LIMITS.homeItem)) onSave(t); }} />
      <button type="button" className="news-primary" disabled={!isValidText(t, LIMITS.homeItem)} onClick={() => onSave(t)}>저장</button>
      <button type="button" className="art__textbtn" onClick={onDelete}>지우기</button>
    </Sheet>
  );
}
