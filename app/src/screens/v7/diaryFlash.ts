// Dear Diary ↔ 새 기록 사이에 잠깐 넘기는 값 (주소에 남길 필요가 없는 것)
let justPosted: string | null = null;
let cameFromDiary = false;
let showEntry: string | null = null;

/** 새 기록을 올린 뒤: Dear Diary가 그 카드를 띄워 보이고 "올렸어요"를 알린다 */
export const flash = {
  setPosted: (id: string) => {
    justPosted = id;
  },
  /** 읽기만 한다 (개발 모드는 처음 값을 두 번 만들어서, 읽으면서 지우면 두 번째가 비어 버린다) */
  peekPosted: (): string | null => justPosted,
  clearPosted: () => {
    justPosted = null;
  },
  /** Dear Diary에서 새 기록을 열었는지 (뒤로 갈 때 기록을 쌓지 않고 되돌아가려고) */
  setFromDiary: (v: boolean) => {
    cameFromDiary = v;
  },
  fromDiary: () => cameFromDiary,
  /** 홈 1면을 누르고 왔을 때: Dear Diary가 그 카드가 보이게 스크롤한다 (01-홈 4장) */
  setShow: (id: string) => {
    showEntry = id;
  },
  peekShow: (): string | null => showEntry,
  clearShow: () => {
    showEntry = null;
  },
};
