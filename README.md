# 우리두리 (Uriduri)

**오늘 하루를 기록하면, 서로 어땠는지 주고받을 수 있는 커플 앱.**

사소한 일상을 쉽게 나누는 것이 목적이에요. 쓰는 것도, 반응하는 것도 몇 번 누르면 끝나요.
겉모습은 두 사람만의 신문이지만, 말과 흐름은 누구나 바로 알 수 있게 쉽게 만들었어요.

기획서: [`planning/uriduri/prd.md`](planning/uriduri/prd.md) (v7, 지금 기준)

---

## 화면 (1차)

| 화면 | 하는 일 | 상태 |
|---|---|---|
| 홈 | 이번 주 1면(둘이 함께 고른 기록 하나)과 이번 주 다른 기록 | 완성 |
| Dear Diary | 그날 기록 올리기(사진 + 제목 + 내용), 하트·답글, 1면 제안 | 완성 |
| 캘린더 | 달마다 사진 달력, 날짜를 누르면 그날 Dear Diary, 둘의 할 일 | 완성 |
| 설정 | 닉네임·성별·사귄 날 고치기, 초대 링크, 로그아웃, 방 지우기 | 완성 |
| 처음 들어오는 길 | 랜딩 · 온보딩 · 처음 설정 · 로그인 · 초대 | 예전(v6) 화면, v7로 바꾸는 중 |

- 하단 메뉴는 **캘린더 · 홈 · Dear Diary** 세 개예요. 설정은 홈 오른쪽 위 톱니바퀴로 들어가요.
- 홈에서 오른쪽으로 밀면 캘린더로 가요. 모든 밀기에는 같은 일을 하는 버튼이 있어요.
- 폰 세로 화면(폭 320~430px), 최신 아이폰 Safari와 안드로이드 Chrome을 기준으로 만들었어요.

## 기술

- React 18 + Vite 6 + TypeScript + Tailwind CSS 4
- 글꼴: Playfair Display · Noto Serif KR · Pretendard (패키지로 넣음, 외부 CDN 없음)
- 테스트: Node 내장 테스트(`node --test`). 날짜·주 계산, 1면 규칙, 할 일 정렬 같은 규칙은 `app/src/lib/`의 함수로 빼서 `app/tests/`에서 확인해요.
- 배포: Vercel (`app/vercel.json`)

## 데이터는 어디에

- **기록·답글·하트·1면·할 일·사람·방은 이 기기 안에 저장해요** (localStorage / IndexedDB).
  서버로 옮기는 일은 앱이 거의 완성된 뒤 한 번에 할 예정이에요.
- **사진만 Supabase Storage**(비공개 버킷 + 서명된 주소)에 올려요. 설정이 비어 있으면 사진도 이 브라우저(IndexedDB)에 저장돼요.
- 화면은 `app/src/services/index.ts`의 `backend`만 불러요. 나중에 서버 구현으로 바꿔 끼울 수 있게 화면에서 저장소를 직접 만지지 않아요.

## 실행하기

Node.js 22.6 이상이 필요해요.

```bash
cd app
npm install
npm run dev      # 개발 서버 (http://localhost:5173)
npm test         # 테스트
npm run build    # 빌드 (타입 검사 + 번들)
```

### 키 넣기 (사진을 Supabase에 올릴 때만)

`app/public/config.example.js`를 같은 폴더에 `config.js`로 복사하고 **공개용 키만** 채워요.

```js
window.APP_CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
};
```

- `config.js`는 git에 올라가지 않아요.
- 비밀 키(service_role 등)는 코드·git 어디에도 넣지 않아요.
- 카카오·구글 로그인 키는 Supabase 관리 화면(Authentication > Providers)에만 넣어요.

## 개발할 때 쓰는 도구

실제 상대가 없어서 한 브라우저에서 두 사람을 흉내 내요. 개발 모드에서만 보여요.

| 도구 | 쓰는 법 |
|---|---|
| 사람 바꾸기 (A·B) | 화면 구석의 `개발용 · 지금 A` 버튼. 창(탭)마다 사람이 따로 고정돼요 |
| 창마다 사람 정하기 | 주소 끝에 `?as=A` 또는 `?as=B` |
| 상대 들어오게 하기 | A의 초대 링크를 B 창에서 열기 |
| 실패·느린 연결 흉내 | 같은 개발용 버튼 안에 있어요 |
| 테스트 데이터 지우기 | 주소 끝에 `?reset=all` |

다른 창에서 바뀐 것은 새로 고침 없이 바로 다시 그려져요. 상대 화면이 바로 바뀌는지는 창 두 개로 확인해요.

## 폴더

```
app/
  public/            config.example.js (키 예시)
  src/
    App.tsx          주소에 맞는 화면 고르기, 로그인·방 상태에 따라 갈 곳 정하기
    screens/v7/      홈 · Dear Diary · 새 기록 · 캘린더 · 설정 (지금 화면)
    screens/         예전(v6) 화면. 지우지 않고 주소·메뉴에서만 뺐어요
    components/v7/   공통 부품 (제호, 버튼, 하단 메뉴, 아래 판, 가운데 창, 휠 등)
    lib/             날짜·주·1면·할 일 같은 규칙 (테스트 있음)
    services/        데이터 (기기 안 구현 local.ts · localV7.ts, 사진 entryPhotos.ts)
  tests/             규칙 테스트
planning/uriduri/prd.md   기획서
```

## 지키는 것

- 아이콘 버튼마다 화면 낭독용 이름, 누르는 곳 44px 이상, 글자 대비 4.5:1 이상, 움직임 줄이기 설정을 따라요.
- 판·창이 열리면 뒤 화면은 막고, 닫으면 초점을 연 자리로 돌려줘요.
- 요일은 `MON`~`SUN`, 월요일 시작이에요.
- 예전(v6) 코드는 지우지 않아요. 나중에 다시 넣을 수 있게 남겨 둬요.
