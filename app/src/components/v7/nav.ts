// v7 화면이 화면을 옮길 때 쓰는 함수. App이 넣어 준다.
import { createContext, useContext } from 'react';
import type { Route } from '../../lib/route';

export type Nav = (r: Route, opts?: { replace?: boolean }) => void;
export const NavContext = createContext<Nav>(() => {});
export const useNav = () => useContext(NavContext);
