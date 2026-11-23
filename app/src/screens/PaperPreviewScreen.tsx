import { useMemo, useState, type ReactNode } from 'react';
import type { Receipt } from '../data';
import {
  Badge,
  BottomNav,
  CheckStrip,
  DayCell,
  DayLabel,
  DECOR_PRESETS,
  MaskingTape,
  NewsHeader,
  Polaroid,
  WEEKDAYS,
  type DayEntry,
  type PaperTab,
} from '../components/paper';
import { HomeFeed, HomeSkeleton, type HomeItem } from './NewsScreen';
import './PaperPreviewScreen.css';

/*
 * 종이 신문 공통 컴포넌트 미리보기 — 개발 모드에서만 열리는 임시 화면, 주소 /dev/paper (배포 빌드에는 안 들어감)
 * 실제 데이터 없이 예시 글로 여러 상태를 한 화면에 늘어놓는다. 화면 작업(3단계)이 끝나면 지워도 된다.
 */

const SHORT_ME = '퇴근길에 붕어빵 사 갔더니 엄청 좋아했다.';
const SHORT_YOU = '오늘 날씨 진짜 좋았지! 다음엔 한강 가자';
const LONG =
  '아침부터 비가 와서 계획했던 피크닉은 못 갔지만, 대신 동네 작은 카페에 들어가서 창가 자리에 앉았다.\n' +
  '빗소리 들으면서 서로 요즘 회사 이야기, 이번 겨울에 가고 싶은 곳 이야기를 한참 했다. ' +
  '돌아오는 길에는 우산 하나를 같이 썼는데 한쪽 어깨가 다 젖어서 둘 다 웃었다. ' +
  '집에 와서는 따뜻한 코코아를 만들어 마시고 영화 한 편을 끝까지 다 봤다. 이런 날도 좋다.';

const me = (id: string, text: string, photo?: DayEntry['photo']): DayEntry => ({ id, text, author: 'me', authorName: '나', photo });
const you = (id: string, text: string, photo?: DayEntry['photo']): DayEntry => ({ id, text, author: 'partner', authorName: '두리', photo });

/** 예시 사진: 원본 크기(w×h) 비율의 그림. 색은 토큰 값을 읽어서 쓴다 (실제 사진 대신) */
function samplePhoto(w: number, h: number): string {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  const r = Math.min(w, h) / 3;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="100%" height="100%" fill="${v('--color-photo-border')}"/>` +
    `<circle cx="${w / 2}" cy="${h / 2}" r="${r}" fill="${v('--color-pink')}"/>` +
    `<text x="50%" y="${h / 2 + r * 0.15}" font-size="${r * 0.4}" text-anchor="middle" fill="${v('--color-ink-muted')}">${w}×${h}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** 홈 예시 기록 하나 — src를 비우면 "사진을 못 불러온" 상태 */
function homeItem(id: string, author: 'me' | 'partner', date: string, memo: string, w: number, h: number, opts: { place?: string; broken?: boolean } = {}): HomeItem {
  const name = author === 'me' ? '나' : '두리';
  const r: Receipt = {
    id, no: id, date, memo, place: opts.place, author: name, authorId: author, dplus: 1, stamps: [], isNew: false,
    photo: { from: '', to: '', emoji: '', label: `${name}의 ${date} 사진`, src: opts.broken ? undefined : samplePhoto(w, h) },
  };
  return { r, w, h };
}

/** 홈 예시 목록은 3개만 — 사진 비율 가로 4:3(800×600) · 1:1 · 세로 3:4 */
const LONG_MEMO = '비 오는 날 우산 하나 같이 쓰고 걷다가 둘 다 어깨가 다 젖었는데 그래도 웃겼던 하루였어 고마워 정말로';

export function PaperPreviewScreen() {
  const [tab, setTab] = useState<PaperTab>('news');
  const [opened, setOpened] = useState('');
  const home = useMemo(() => ({
    cover: homeItem('c1', 'partner', '2026-11-24', '다음에 또 가자!', 1200, 900, { place: 'Seongsu' }),
    rest: [
      homeItem('h1', 'me', '2026-11-24', '성수에서 소금빵 먹었다 (가로 4:3)', 800, 600),
      homeItem('h2', 'partner', '2026-11-22', LONG_MEMO + ' (정사각 1:1)', 600, 600),
      homeItem('h3', 'me', '2026-11-20', '퇴근길 붕어빵 (세로 3:4)', 600, 800),
    ],
    single: homeItem('s1', 'me', '2026-11-26', '하나뿐인 기록', 900, 1200, { place: '한강' }),
    broken: homeItem('b1', 'me', '2026-11-26', '대표 사진을 못 불러옴', 900, 1200, { broken: true }),
  }), []);
  const homeProps = {
    authorOf: (r: Receipt) => r.authorId as 'me' | 'partner',
    onOpen: (r: Receipt) => setOpened(`기록 ${r.id} 열기 (상세)`),
    onAlbum: () => setOpened('대표 사진 → 사진첩'),
    onEditCover: () => setOpened('연필 → 대표 사진 고르기(/cover)'),
    onAll: () => setOpened('→ 화살표 → 영수증 보드(/board)'),
  };

  return (
    <main className="paper-preview">
      <h1 className="paper-preview__title">공통 컴포넌트 미리보기</h1>
      <p className="paper-preview__note">개발 모드 전용 · 예시 데이터 · 사진은 사진 자리(pink)로 보여요</p>

      <Section title="홈 — 대표 사진 + 우리의 또 다른 기록 (누르면 아래에 표시)">
        {opened && <p className="paper-preview__note" role="status">{opened}</p>}
        <div className="news paper-preview__home">
          <HomeFeed cover={home.cover} rest={home.rest} {...homeProps} />
        </div>
        <p className="paper-preview__note">대표 사진 하나뿐일 때 (목록 빔)</p>
        <div className="news paper-preview__home">
          <HomeFeed cover={home.single} rest={[]} {...homeProps} />
        </div>
        <p className="paper-preview__note">기록이 하나도 없을 때 (정지된 틀)</p>
        <div className="news paper-preview__home">
          <HomeSkeleton mode="empty" onWrite={() => setOpened('오늘 글 쓰기 → 영수증 발행(/new)')} />
        </div>
        <p className="paper-preview__note">불러오는 중 (깜빡이는 틀)</p>
        <div className="news paper-preview__home">
          <HomeSkeleton mode="loading" />
        </div>
        <p className="paper-preview__note">대표 사진을 못 불러올 때</p>
        <div className="news paper-preview__home">
          <HomeFeed cover={home.broken} rest={[]} {...homeProps} />
        </div>
      </Section>

      <Section title="신문 헤더">
        <NewsHeader issueNo={12} dateText="2026. 11. 23" month={11} week={4} mastheadAs="p" onSettings={() => setOpened('설정 아이콘을 눌렀어요')} />
      </Section>

      <Section title="요일 라벨">
        <div className="paper-preview__row">
          {WEEKDAYS.map((d) => <DayLabel key={d} day={d} />)}
        </div>
      </Section>

      <Section title="요일 칸 — 2열 그리드 (누르면 아래에 표시)">
        {opened && <p className="paper-preview__note" role="status">{opened}</p>}
        <div className="paper-preview__grid">
          <DayCell day="MON" dateText="11.23" dateLabel="11월 23일 월요일 · 빈 칸" entries={[]} />
          <DayCell day="TUE" dateText="11.24" dateLabel="11월 24일 화요일 · 나만 씀" entries={[me('a', SHORT_ME)]} onOpen={(id) => setOpened(`글 ${id} 열기`)} />
          <DayCell day="WED" dateText="11.25" dateLabel="11월 25일 수요일 · 상대만 씀" entries={[you('b', SHORT_YOU)]} onOpen={(id) => setOpened(`글 ${id} 열기`)} />
          <DayCell day="THU" dateText="11.26" dateLabel="11월 26일 목요일 · 둘 다 씀" entries={[me('c', SHORT_ME), you('d', SHORT_YOU)]} onOpen={(id) => setOpened(`글 ${id} 열기`)} />
          <DayCell day="FRI" dateText="11.27" dateLabel="11월 27일 금요일 · 사진 있는 날(두 칸)" wide entries={[me('e', SHORT_ME, { alt: '나의 11월 27일 사진' }), you('f', SHORT_YOU)]} onOpen={(id) => setOpened(`글 ${id} 열기`)} />
          <DayCell day="SAT" dateText="11.28" dateLabel="11월 28일 토요일 · 주말, 긴 글" highlight entries={[you('g', LONG)]} onOpen={(id) => setOpened(`글 ${id} 열기`)} />
          <DayCell day="SUN" dateText="11.29" dateLabel="11월 29일 일요일 · 주말 빈 칸" highlight entries={[]} />
          <DayCell day="MON" dateText="11.30" dateLabel="11월 30일 월요일 · 긴 글, 사진, 두 칸" wide entries={[me('h', LONG, { alt: '나의 11월 30일 사진' })]} onOpen={(id) => setOpened(`글 ${id} 열기`)} />
        </div>
      </Section>

      <Section title="요일 칸 — 장식 프리셋 (정해진 자리에 자동으로)">
        <div className="paper-preview__grid">
          {DECOR_PRESETS.map((p) => (
            <DayCell key={p.id} day="TUE" dateText={p.name} dateLabel={`장식: ${p.name}`} decor={p.id} entries={[me(`dec-${p.id}`, SHORT_ME)]} />
          ))}
        </div>
      </Section>

      <Section title="폴라로이드 (-3° · 0° · 4°, 테이프, 글씨, 누르기)">
        <div className="paper-preview__row paper-preview__row--photos">
          <Polaroid alt="예시 사진 1" tilt={-3} width={96} />
          <Polaroid alt="예시 사진 2" tilt={0} width={96} tape="top" />
          <Polaroid alt="예시 사진 3" tilt={4} width={96} tape="top-right" caption="11.23 성수" />
          <Polaroid alt="예시 사진 4" tilt={9} width={96} tape="top-left" onClick={() => setOpened('사진첩 열기')} clickLabel="사진첩 열기" />
        </div>
        <p className="paper-preview__note">마지막은 기울기 9°를 넣어도 4°로 막혀요 · 누르면 단추</p>
      </Section>

      <Section title="마스킹테이프">
        <div className="paper-preview__row paper-preview__row--photos">
          <span className="paper-preview__card"><MaskingTape corner="top-left" />왼쪽 위</span>
          <span className="paper-preview__card"><MaskingTape corner="top" />가운데</span>
          <span className="paper-preview__card"><MaskingTape corner="top-right" />오른쪽 위</span>
        </div>
      </Section>

      <Section title="체크 띠 (12 · 14px)">
        <CheckStrip height={12} />
        <div className="h-3" />
        <CheckStrip height={14} />
      </Section>

      <Section title="배지">
        <div className="paper-preview__row">
          <Badge>D+413</Badge>
          <Badge tone="outline">이번 주 6편</Badge>
        </div>
      </Section>

      <Section title="하단 메뉴 (눌러서 바꿔 보기)">
        <BottomNav current={tab} onNavigate={setTab} fixed={false} />
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="paper-preview__section">
      <h2 className="paper-preview__h2">{title}</h2>
      {children}
    </section>
  );
}
