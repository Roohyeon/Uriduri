// v7 화면이 화면을 옮길 때 쓰는 함수. App이 넣어 준다.
import { createContext, useContext } from 'react';
import type { Route } from '../../lib/route';

export type Nav = (r: Route, opts?: { replace?: boolean }) => void;
export const NavContext = createContext<Nav>(() => {});
export const useNav = () => useContext(NavContext);

/** 설정을 연 화면으로 돌아가기 (2026-12-16: 톱니바퀴가 세 화면에 다 있다). 주소로 바로 열었으면 홈으로 */
let fromApp = false;
export const settingsBack = {
  open: (nav: Nav) => {
    fromApp = true;
    nav({ name: 'settings' });
  },
  back: (nav: Nav) => {
    if (fromApp) window.history.back();
    else nav({ name: 'news' });
    fromApp = false;
  },
};
