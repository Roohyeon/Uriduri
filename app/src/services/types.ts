// 화면이 부르는 데이터 함수의 모양 (02-plan 3장).
// 묶음 2~4는 로컬 구현(local.ts), 묶음 5에서 같은 모양으로 Supabase 구현을 끼운다.
import type { Mood, StampShape } from '../data';
import type { IsoDate } from '../lib/dates';
import type { InviteStatus } from '../lib/invite';

export type Provider = 'kakao' | 'google';
export const PROVIDER_NAMES: Record<Provider, string> = { kakao: '카카오', google: '구글' };

export type User = { id: string; provider: Provider };
/** 성별 — 답글·찜 목록 닉네임 알약 색에만 쓴다 (기획서 6-9) */
export type Gender = 'female' | 'male';
export type Profile = { id: string; nickname: string; gender?: Gender; roomDeletedNotice: boolean };
export type Member = { id: string; nickname: string; gender?: Gender };
export type RoomInfo = {
  id: string;
  createdBy: string;
  anniversary: IsoDate;
  joinNoticeSeen: boolean;
  members: Member[];
  /** 방을 만든 시각 (캘린더 처음 달). 예전 방은 만든 사람이 들어온 시각 */
  createdAt?: number;
};

export type DateSource = 'exif' | 'today' | 'manual';

export type StampRec = { userId: string; shape: StampShape; label: string; rot: number; x: number; y: number };

/** 육하원칙 6칸 (기획서 6-2). 모두 선택 */
export type FiveW = { when?: string; where?: string; who?: string; what?: string; how?: string; why?: string };
/** 반응 칸의 답글 (기획서 6-3): 상대만, 기사 글 하나에 1개, 최대 100자 */
export type ReplyRec = { userId: string; text: string; at: number };
/** 대표화면으로 지정하기 (기획서 6-4): 누른 사람과 누른 시각 */
export type PickRec = { userId: string; at: number };

export type ReceiptRec = {
  id: string;
  roomId: string;
  authorId: string;
  no: number;
  date: IsoDate;
  dateSource: DateSource;
  memo: string;
  place?: string;
  mood?: Mood;
  photoPath: string;
  photoW: number;
  photoH: number;
  createdAt: number;
  updatedAt: number;
  stamps: StampRec[];
  /** 내용 칸 (예전 일기 본문을 합침, 2026-12-03) */
  body?: string;
  /** 육하원칙 6칸에 쓴 것 — 자유 입력으로 돌아가도 남는다 */
  fiveW?: FiveW;
  replies: ReplyRec[];
  /** 찜한 사람과 시각 (찜 목록은 최근 찜한 순) */
  likes: PickRec[];
  picks: PickRec[];
};

/** 보드 위 자리 (두 사람이 함께 씀 — 임시 Q23) */
export type Position = { x: number; y: number; rot: number; z: number };

export type PreparedPhoto = { blob: Blob; w: number; h: number };

export type ReceiptInput = {
  date: IsoDate;
  dateSource: DateSource;
  memo: string;
  place?: string;
  mood?: Mood;
  body?: string;
  fiveW?: FiveW;
  /** 새 발행은 필수, 수정은 사진을 바꿀 때만 */
  photo?: PreparedPhoto;
};

/** 홈 알약: 우리의 할 일 · 버킷리스트 (기획서 6-4 ③) */
export type HomeListKind = 'todo' | 'bucket';
export type HomeItem = { id: string; kind: HomeListKind; text: string; done: boolean; doneAt?: number; createdAt: number; by: string };

/** 사용 기록 (R12): 작성 화면 열기 · 발행 완료 · 이미지 저장/공유 버튼 누름 */
export type EventKind = 'compose_open' | 'publish' | 'image_save' | 'image_share';
export type EventRec = { kind: EventKind; userId: string; at: number; sessionId?: string; receiptId?: string };

/** 도장 찍기 입력 — 찍는 사람은 로그인한 나 */
export type StampInput = Omit<StampRec, 'userId'>;

export type PeekResult = {
  status: InviteStatus;
  creatorNickname?: string;
  /** status가 other_room일 때만: 내 방이 없다고 치면 이 링크 상태, 내 방에 나 혼자인지 (prd 6-4, 2026-12-15) */
  ifFree?: InviteStatus;
  alone?: boolean;
};
export type Invite = { token: string; expiresAt: number };

export interface Backend extends BackendV7 {
  readonly mode: 'local' | 'supabase';

  // 로그인 (R1)
  getUser(): Promise<User | null>;
  signIn(provider: Provider): Promise<void>;
  signOut(): Promise<void>;

  // 사람 (D30)
  getProfile(): Promise<Profile | null>;
  saveNickname(nickname: string): Promise<void>;
  saveGender(gender: Gender): Promise<void>;
  clearRoomDeletedNotice(): Promise<void>;

  // 방·초대 (R2, R3, D25, D31, D37~D39)
  getMyRoom(): Promise<RoomInfo | null>;
  createRoom(anniversary: IsoDate): Promise<Invite>;
  currentInvite(): Promise<Invite | null>;
  newInvite(): Promise<Invite>;
  peekInvite(token: string): Promise<PeekResult>;
  acceptInvite(token: string): Promise<PeekResult>;
  /** 둘이 각자 방을 만들었을 때: 나 혼자인 내 방(기록·사진 포함)을 지우고 이 링크의 방으로 들어간다.
      내 방에 상대가 있거나 링크를 못 쓰면 아무것도 지우지 않고 그 상태를 돌려준다 (prd 6-4, 2026-12-15) */
  switchRoomByInvite(token: string): Promise<PeekResult>;
  setAnniversary(date: IsoDate): Promise<void>;
  markJoinNoticeSeen(): Promise<void>;

  // 영수증 (R4, R5, R7)
  listReceipts(): Promise<ReceiptRec[]>;
  listReads(): Promise<string[]>;
  markRead(receiptId: string): Promise<void>;
  listPositions(): Promise<Record<string, Position>>;
  savePosition(receiptId: string, pos: Position): Promise<void>;
  /** sessionId: 작성 화면을 열 때 만든 작성 회차 ID (R12) */
  publishReceipt(input: ReceiptInput & { photo: PreparedPhoto; sessionId?: string }): Promise<ReceiptRec>;
  updateReceipt(id: string, input: ReceiptInput): Promise<ReceiptRec>;
  deleteReceipt(id: string): Promise<void>;

  // 도장 (R6, D32, D34, D35): 상대 영수증에만, 한 사람당 영수증 하나에 1개(다시 찍으면 바뀜, 임시 Q12)
  setStamp(receiptId: string, stamp: StampInput): Promise<StampRec>;
  /** 내 도장만 지울 수 있다 */
  removeStamp(receiptId: string): Promise<void>;

  // 내용 칸 (작성자만): 발행 뒤에도 고칠 수 있다
  saveBody(receiptId: string, body: string, fiveW?: FiveW): Promise<void>;

  // 반응 칸 답글 (기획서 6-3): 상대 기사 글에만. 빈 글이면 지운다
  setReply(receiptId: string, text: string): Promise<void>;

  // 찜 (각자) · 대표화면으로 지정하기 (각자 눌러 둘 다면 1면)
  toggleLike(receiptId: string): Promise<boolean>;
  togglePick(receiptId: string): Promise<boolean>;

  // 홈 알약 (할 일 · 버킷리스트)
  listHomeItems(): Promise<HomeItem[]>;
  addHomeItem(kind: HomeListKind, text: string): Promise<HomeItem>;
  updateHomeItem(id: string, patch: { text?: string; done?: boolean }): Promise<void>;
  deleteHomeItem(id: string): Promise<void>;

  // 사용 기록 (R12) — 실패해도 화면 동작은 막지 않는다
  logEvent(kind: EventKind, extra?: { sessionId?: string; receiptId?: string }): Promise<void>;

  // 방 삭제 (R13): confirm이 '삭제'일 때만. 사진 → 방 순서, 상대에게 "방이 삭제되었어요" 표시
  deleteRoom(confirm: string): Promise<void>;

  // 탈퇴: 계정 정보와 사용 기록을 지우고 로그아웃 [임시 Q18].
  // v7 (2026-12-14 사용자 결정): 방이 있으면 방도 같이 지운다(방 지우기와 같음, 상대도 로그인 화면). 'has_room'은 예전 화면용으로 남김
  deleteAccount(): Promise<'ok' | 'has_room'>;
  deleteAccount(): Promise<'ok' | 'has_room'>;

  // 사진 (R10) — 화면에 붙일 수 있는 주소, 백업용 파일
  photoUrl(path: string): Promise<string>;
  photoBlob(path: string): Promise<Blob>;
}

/** 실패를 화면에 알릴 때 쓰는 오류 */
export class BackendError extends Error {
  constructor(public code: string, message = code) {
    super(message);
  }
}

/* ───────────────────────── v7 (2026-12-11, prd v7 6-2·6-3) ─────────────────────────
 * 기록 entry · 하트 heart · 답글 reply · 1면 front · 할 일 todo.
 * 지금은 기기 안(local) 구현만. 서버로 옮길 때 같은 모양으로 바꿔 끼운다. 사진만 지금 Supabase Storage(설정이 있을 때).
 */

/** 기록 하나: 사진 1장(필수) + 제목(필수) + 내용(선택). 하루에 여러 개 */
export type Entry = {
  id: string;
  roomId: string;
  authorId: string;
  /** 그날 */
  date: IsoDate;
  /** 올린 시각 */
  createdAt: number;
  updatedAt: number;
  photoPath: string;
  photoW: number;
  photoH: number;
  title: string;
  body?: string;
};
/** 하트: 상대 기록에만, 한 사람당 하나 */
export type Heart = { entryId: string; userId: string; at: number };
/** 답글: 한 줄 100자. 내 기록에는 상대만, 상대 기록에는 나만 */
export type Reply = { id: string; entryId: string; authorId: string; text: string; at: number; updatedAt?: number };
/** 1면 제안: 다른 한 사람이 좋아요 하면 그 주 1면 */
export type FrontProposal = { entryId: string; proposedBy: string; week: IsoDate; at: number };
/** 그 주 1면 (주 = 월요일 날짜) */
export type Front = { week: IsoDate; entryId: string; at: number };
/** 할 일: 적은 사람만 체크·고치기·지우기 */
/** endDate: 연속 일정의 끝나는 날(없으면 하루). shared: 공통 — 둘 다 체크·고치기·지우기 (2026-12-15) */
/** startTime·endTime: 'HH:MM', 없으면 종일. hidden: 상대에게만 안 보임 (2026-12-16) */
export type Todo = { id: string; roomId: string; authorId: string; text: string; date: IsoDate; endDate?: IsoDate; startTime?: string; endTime?: string; shared?: boolean; hidden?: boolean; done: boolean; doneAt?: number; createdAt: number };
export type TodoMore = { endDate?: IsoDate | null; startTime?: string | null; endTime?: string | null; shared?: boolean; hidden?: boolean };

/** 한 주(월~일)의 기록과 딸린 것 */
export type DiaryWeek = {
  entries: Entry[];
  hearts: Heart[];
  replies: Reply[];
  proposals: FrontProposal[];
  front: Front | null;
};

/** onProgress: 사진 올리기 진행 0~100 (화면의 "올리는 중 N%") */
export type EntryInput = { date: IsoDate; title: string; body?: string; photo: PreparedPhoto; onProgress?: (pct: number) => void };
export type EntryPatch = { title: string; body?: string; photo?: PreparedPhoto };

/** v7 함수. Backend에 더한다 (예전 함수는 그대로) */
export interface BackendV7 {
  /** 그 주(월요일) 기록·하트·답글·1면 제안·1면 */
  listWeek(monday: IsoDate): Promise<DiaryWeek>;
  /** 기간 안의 기록 (캘린더용) */
  listEntries(from: IsoDate, to: IsoDate): Promise<Entry[]>;
  addEntry(input: EntryInput): Promise<Entry>;
  /** 내 기록만 */
  updateEntry(id: string, patch: EntryPatch): Promise<Entry>;
  /** 내 기록만. 하트·답글·1면 제안·1면도 같이 지운다 */
  deleteEntry(id: string): Promise<void>;
  /** 내 기록·상대 기록 모두. 켜졌으면 true */
  toggleHeart(entryId: string): Promise<boolean>;
  addReply(entryId: string, text: string): Promise<Reply>;
  /** 내 답글만 */
  updateReply(id: string, text: string): Promise<void>;
  deleteReply(id: string): Promise<void>;
  /** 1면으로 제안 (누구 기록이든) */
  proposeFront(entryId: string): Promise<void>;
  /** 제안에 답하기 (제안한 사람이 아닌 사람만) */
  answerFront(entryId: string, yes: boolean): Promise<void>;
  /** 그 주 1면 */
  getFront(monday: IsoDate): Promise<Front | null>;
  /** version: 고친 시각(updatedAt). 사진을 바꾸면 새 주소를 받게 */
  entryPhotoUrl(path: string, version?: number): Promise<string>;
  /** 이미 아는 사진 주소면 바로 (2026-12-16) */
  peekEntryPhotoUrl(path: string, version?: number): string | undefined;

  /** 데이터가 바뀌면 부른다 (기기 안 구현: 다른 창에서 저장했을 때). 돌려준 함수로 그만 듣는다 */
  onChange(cb: () => void): () => void;

  listTodos(): Promise<Todo[]>;
  addTodo(text: string, date: IsoDate, more?: TodoMore): Promise<Todo>;
  updateTodo(id: string, patch: { text?: string; date?: IsoDate; done?: boolean } & TodoMore): Promise<void>;
  deleteTodo(id: string): Promise<void>;
}
