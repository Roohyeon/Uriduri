// 배포(Vercel)에서 빌드하기 전에 public/config.js를 만든다 (04-server.md 2단계 6번).
// Vercel 환경 변수 URIDURI_SUPABASE_URL·URIDURI_SUPABASE_ANON_KEY(공개용 값)가 있을 때만 쓴다.
// URIDURI_VAPID_PUBLIC_KEY(알림용 공개 키)는 있으면 같이 넣는다.
// 값이 없으면(내 컴퓨터) 아무것도 하지 않는다 — 내 컴퓨터의 config.js는 손으로 둔다. config.js는 git 제외.
import { writeFileSync } from 'node:fs';

const url = process.env.URIDURI_SUPABASE_URL?.trim();
const key = process.env.URIDURI_SUPABASE_ANON_KEY?.trim();
const vapid = process.env.URIDURI_VAPID_PUBLIC_KEY?.trim();
if (!url || !key) {
  console.log('[config] 환경 변수 없음 — public/config.js를 그대로 둔다');
} else {
  const out = `// 빌드할 때 scripts/write-config.mjs가 만든 파일 (공개용 값만)\nwindow.APP_CONFIG = ${JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key, ...(vapid ? { VAPID_PUBLIC_KEY: vapid } : {}) }, null, 2)};\n`;
  writeFileSync(new URL('../public/config.js', import.meta.url), out);
  console.log('[config] public/config.js를 만들었다');
}
