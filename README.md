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
| Dear Diary | 그날 기록 올리기(사진·제목·내용), 하트·답글(기록을 열면 보여요), 1면 제안 |
| 캘린더 | 사진 달력과 둘의 할 일. 달력 칸에 적은 사람 색으로 일정이 보이고, 날짜를 누르면 그날 Dear Diary |
| 설정 | 닉네임·성별·사귄 날, 초대 링크, 한 주 시작 요일, 알림, 로그아웃, 방 지우기, 탈퇴 |
| 처음 들어오기 | 소개 → 닉네임 → 성별 → 사귄 날 → 카카오 로그인 → 방 만들기·초대 |

**할 일:** 하루나 여러 날, 종일이나 시간을 정해 적어요. **공통**은 둘 다 고칠 수 있고, **상대에게 숨기기**는 상대 화면에만 안 보여요.

**NEW 표시:** 상대가 새로 적은 할 일과 기록에 붙고, 한 번 보고 나가면 사라져요.

**화면 넘기기:** 홈에서 왼쪽으로 밀면 오늘 Dear Diary, 오른쪽으로 밀면 캘린더예요.

## 알림

앱이 꺼져 있어도 휴대폰으로 와요. 설정에서 **휴대폰마다 따로** 켜요.

- **오는 때:** 상대가 기록을 올렸을 때, 내 기록에 하트나 답글을 남겼을 때, 1면을 제안하거나 받아 줬을 때, 할 일을 새로 적었을 때(숨긴 할 일은 빼고).
- 누가 무엇을 했는지 한 줄만 보여요. 제목과 내용은 넣지 않아요.
- **아이폰**은 홈 화면에 추가한 앱에서만 켤 수 있어요. 카카오톡 안에서 연 화면에서는 켤 수 없어요.
- **로그아웃**하면 그 휴대폰의 알림은 꺼져요.
- 보낸 기록은 Supabase > Edge Functions > `notify` > Logs에서 봐요.

## 데이터 (Supabase)

- **모든 기록은 Supabase 서버**에 저장돼요. 두 사람이 각자 휴대폰에서 같은 방을 봐요.
- 로그인은 **카카오**(구글은 나중에 연결).
- 사진은 비공개 저장소에 두고, 볼 때만 잠깐 열리는 주소로 보여 줘요.
- 보안 규칙(RLS): 같은 방 사람만 읽고, 내 것만 고치고 지울 수 있어요. 공통 할 일은 둘 다 고치고, 숨긴 할 일은 상대가 읽을 수 없어요.
- 방은 **두 사람까지**예요. 초대 링크로만 들어오고, 링크는 24시간 안에 한 번만 쓸 수 있어요.
- 상대가 바꾼 것은 새로고침 없이 바로 보여요(Realtime).
- 표·규칙은 [`app/supabase/migrations/`](app/supabase/migrations/)에 있어요. `0001`부터 `0007`까지 순서대로 SQL Editor에서 실행해요.
- 한 번 본 내용은 그 휴대폰에 잠깐 남겨 두어 다음에 바로 보여 줘요. 로그아웃하면 지워요.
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
- 알림용 비밀 키(`VAPID_PRIVATE_KEY`)는 Supabase > Edge Functions > Secrets에만 넣어요. 공개 키 `VAPID_PUBLIC_KEY`도 같은 곳에 넣어요. 알림을 보내는 함수는 `app/supabase/functions/notify`이고, 고치면 Supabase에 따로 올려야 해요.

## 기술

React 18 · Vite 6 · TypeScript · Tailwind CSS 4 · Supabase · Vercel · 테스트는 Node 내장 `node --test`

## 폴더

```
app/
  src/screens/v7/    지금 화면 (홈 · Dear Diary · 캘린더 · 설정 · 처음 들어오기)
  src/services/      데이터 (supabase.ts 서버 · localV7.ts 기기 안)
  src/lib/           날짜·1면·할 일·NEW 규칙 (테스트 있음)
  public/sw.js       알림을 받아 보여 주는 파일
  supabase/functions/notify/  알림 보내는 서버 함수
  supabase/migrations/  서버 표와 보안 규칙
docs/screenshots/    README 화면 사진
planning/uriduri/prd.md   기획서
```
