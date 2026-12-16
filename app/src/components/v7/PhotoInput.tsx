// 사진 고르는 칸 (새 기록·기록 고치기가 함께 쓴다). 부르는 쪽은 ref.current.open()만 한다.
// 안드로이드 크롬은 사진 고르기를 열면 앨범만 보여 주고 카메라가 없다 → 먼저 [카메라] [앨범]을 고르게 한다 (2026-12-16).
// 아이폰은 휴대폰이 스스로 카메라·앨범을 물어보므로 그대로 둔다.
import { useImperativeHandle, useRef, useState, type ChangeEvent, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { MenuSheet } from './ui';

export type PhotoInputHandle = { open: () => void };
const isAndroid = () => /Android/i.test(navigator.userAgent);

export function PhotoInput({ handle, onPick }: { handle: Ref<PhotoInputHandle>; onPick: (f: File) => void }) {
  const album = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  // 판은 화면 틀에 붙인다 (고치는 카드는 스크롤 안에 있어서)
  const [frame, setFrame] = useState<Element | null>(null);
  useImperativeHandle(handle, () => ({
    open: () => {
      const screen = album.current?.closest('.frame-clip');
      if (isAndroid() && screen) setFrame(screen);
      else album.current?.click();
    },
  }));
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // 같은 사진을 다시 골라도 되게
    if (f) onPick(f);
  };
  const choose = (input: HTMLInputElement | null) => {
    input?.click();
    setFrame(null);
  };
  return (
    <>
      <input ref={album} type="file" accept="image/*,.heic,.heif" hidden onChange={pick} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      {frame &&
        createPortal(
          <MenuSheet
            label="사진 넣기"
            rows={[
              { label: '카메라', onClick: () => choose(camera.current) },
              { label: '앨범', onClick: () => choose(album.current) },
            ]}
            onClose={() => setFrame(null)}
          />,
          frame,
        )}
    </>
  );
}
