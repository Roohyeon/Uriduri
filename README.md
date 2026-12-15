# 우리두리 (Uriduri)

**오늘 하루를 사진 한 장으로 남기고, 서로 하트와 답글을 주고받는 커플 앱.**
겉모습은 두 사람만의 신문이에요. 말과 흐름은 누구나 바로 알 수 있게 쉽게 만들었어요.

- 사이트: https://uriduri-gamma.vercel.app
- 기획서: [`planning/uriduri/prd.md`](planning/uriduri/prd.md) (v7)

| 소개 | 로그인 | 홈 |
|---|---|---|
| <img src="docs/screenshots/1-intro.jpg" width="220" alt="앱 소개 화면"> | <img src="docs/screenshots/2-login.jpg" width="220" alt="로그인 화면"> | <img src="docs/screenshots/3-home.jpg" width="220" alt="홈 화면, 이번 주 1면"> |
| **Dear Diary** | **캘린더** | **설정** |
| <img src="docs/screenshots/4-diary.jpg" width="220" alt="Dear Diary 화면"> | <img src="docs/screenshots/5-calendar.jpg" width="220" alt="캘린더와 할 일"> | <img src="docs/screenshots/6-settings.jpg" width="220" alt="설정 화면"> |

## 화면

| 화면 | 하는 일 |
|---|---|
| 홈 | 이번 주 1면(둘이 함께 고른 기록)과 이번 주 다른 기사 |
| Dear Diary | 그날 기록 올리기(사진·제목·내용), 하트·답글, 1면 제안 |
| 캘린더 | 사진 달력, 날짜를 누르면 그날 Dear Diary, 둘의 할 일 |
| 설정 | 닉네임·성별·사귄 날, 초대 링크, 로그아웃, 방 지우기, 탈퇴 |
| 처음 들어오기 | 소개 → 닉네임 → 성별 → 사귄 날 → 카카오 로그인 → 방 만들기·초대 |

## 데이터 (Supabase)

- **모든 기록은 Supabase 서버**에 저장돼요. 두 사람이 각자 휴대폰에서 같은 방을 봐요.
- 로그인은 **카카오**(구글은 나중에 연결).
- 사진은 비공개 저장소에 두고, 볼 때만 잠깐 열리는 주소로 보여 줘요.
- 보안 규칙(RLS): 같은 방 사람만 읽고, 내 것만 고치고 지울 수 있어요.
- 상대가 바꾼 것은 새로고침 없이 바로 보여요(Realtime).
- 표·규칙은 [`app/supabase/migrations/`](app/supabase/migrations/)에 있어요. 순서대로 SQL Editor에서 실행해요.
- `config.js`가 비어 있으면 서버 없이 이 기기 안에만 저장돼요(개발용).

## 실행하기

Node.js 22.6 이상이 필요해요.

```bash
cd app
npm install
npm run dev      # 개발 서버
npm test         # 테스트
npm run build    # 빌드
```

**키 넣기:** `app/public/config.example.js`를 `config.js`로 복사하고 **공개용 키만** 넣어요.
배포(Vercel)에서는 환경 변수 `URIDURI_SUPABASE_URL`, `URIDURI_SUPABASE_ANON_KEY`, `URIDURI_VAPID_PUBLIC_KEY`(알림용 공개 키)로 빌드할 때 자동으로 만들어요.

- `config.js`는 git에 올리지 않아요.
- 비밀 키(service_role)는 코드·git 어디에도 두지 않아요.
- 카카오·구글 로그인 키는 Supabase 관리 화면에만 넣어요.
- 알림용 비밀 키(`VAPID_PRIVATE_KEY`)는 Supabase > Edge Functions > Secrets에만 넣어요. 알림을 보내는 함수는 `app/supabase/functions/notify`.

## 기술

React 18 · Vite 6 · TypeScript · Tailwind CSS 4 · Supabase · Vercel · 테스트는 Node 내장 `node --test`

## 폴더

```
app/
  src/screens/v7/    지금 화면 (홈 · Dear Diary · 캘린더 · 설정 · 처음 들어오기)
  src/services/      데이터 (supabase.ts 서버 · localV7.ts 기기 안)
  src/lib/           날짜·1면·할 일 규칙 (테스트 있음)
  supabase/migrations/  서버 표와 보안 규칙
docs/screenshots/    README 화면 사진
planning/uriduri/prd.md   기획서
```
