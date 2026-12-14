import { useState } from 'react';
import { devSim, localPerson, resetAllLocal, resetLocalPerson, switchLocalPerson } from '../services/local';

/**
 * 로컬 모드 전용 개발 도구 (묶음 5에서 없어짐).
 * - 한 브라우저에서 두 사람(A, B)을 번갈아 흉내 내서 초대·NEW·도장을 확인한다.
 * - 꼬였을 때: 지금 사람만 초기화 / 전부 초기화
 */
export function DevPersonSwitch({ partnerName, place = 'bottom' }: { partnerName?: string; place?: 'top' | 'bottom' | 'top-right' }) {
  const p = localPerson();
  const [open, setOpen] = useState(false);
  // v7 확인용: 올리기 실패 흉내, 느린 연결 흉내 (불러오는 중·올리는 중 상태)
  const [fail, setFail] = useState(devSim.fail() === 'publish');
  const [slow, setSlow] = useState(devSim.slow() > 0);
  const [loginFail, setLoginFail] = useState(devSim.fail() === 'signin');
  const other = p === 'A' ? 'B' : 'A';
  // 혼자인 방의 초대 링크를 상대(B) 사람으로 새 탭에서 연다: 휴대폰에서 링크를 누른 것과 같다
  const inviteToken = open ? devSim.myInviteToken() : null;
  const item = 'block min-h-11 w-full px-3 text-left text-sm hover:bg-counter';
  return (
    <div
      className={`fixed z-[70] flex text-xs ${place === 'top-right' ? 'right-2 items-end' : 'left-2'} ${place === 'bottom' ? 'flex-col' : 'flex-col-reverse'}`}
      style={place === 'bottom' ? { bottom: 'calc(0.5rem + env(safe-area-inset-bottom))' } : { top: '0.5rem' }}
    >
      {open && (
        <div role="menu" aria-label="개발용 도구" className="my-2 w-64 overflow-hidden rounded-sm border border-edge bg-paper shadow-paper">
          <button type="button" role="menuitem" className={item} onClick={() => { switchLocalPerson(); window.location.assign('/'); }}>
            {partnerName ? `${partnerName}(${other})` : `사람 ${other}`}(으)로 바꾸기
          </button>
          {inviteToken && (
            <button type="button" role="menuitem" className={item} onClick={() => { window.open(`/i/${inviteToken}?as=${other}`, '_blank'); setOpen(false); }}>
              초대 링크를 사람 {other}로 열기(새 탭)
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              if (!window.confirm(`사람 ${p}의 계정(카카오·구글)과 방 참여를 모두 지울까요? 방에 아무도 안 남으면 방도 지워져요.`)) return;
              void resetLocalPerson().then(() => window.location.assign('/'));
            }}
          >
            지금 사람({p}) 초기화
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${item} text-seal-ink`}
            onClick={() => {
              if (!window.confirm('A·B 모두, 이 브라우저에 저장된 우리두리 데이터를 전부 지울까요?')) return;
              void resetAllLocal().then(() => window.location.assign('/'));
            }}
          >
            전부 초기화
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={fail} className={item} onClick={() => { devSim.setFail(fail ? null : 'publish'); setFail(!fail); setLoginFail(false); }}>
            올리기 실패 흉내 {fail ? '켜짐' : '꺼짐'}
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={loginFail} className={item} onClick={() => { devSim.setFail(loginFail ? null : 'signin'); setLoginFail(!loginFail); setFail(false); }}>
            로그인 실패 흉내 {loginFail ? '켜짐' : '꺼짐'}
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={slow} className={item} onClick={() => { devSim.setSlow(slow ? 0 : 1500); setSlow(!slow); }}>
            느린 연결 흉내(1.5초) {slow ? '켜짐' : '꺼짐'}
          </button>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="min-h-11 rounded-full border border-dashed border-edge bg-paper/90 px-3 text-fade hover:bg-counter"
      >
        개발용 · 지금 {p} {open ? '▾' : '▸'}
      </button>
    </div>
  );
}
