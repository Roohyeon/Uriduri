// 초대 링크 보내기 (홈 혼자일 때 · 설정 US 줄). 링크는 1회용, 24시간 (lib/invite.ts)
// 휴대폰 공유창이 있으면 공유창, 없거나 막히면 복사, 복사도 막히면 링크를 보여 주는 창.
import { useEffect, useState } from 'react';
import { backend } from '../../services';

const linkOf = (token: string) => `${window.location.origin}/i/${token}`;

/** alone일 때만 링크를 미리 받아 둔다: 공유 창은 누른 직후에만 열려서, 누른 뒤 기다리면 막힐 수 있다 */
export function useInviteShare(alone: boolean, say: (text: string) => void) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!alone) return;
    let off = false;
    backend
      .currentInvite()
      .then(async (inv) => inv ?? (await backend.newInvite()))
      .then((inv) => !off && setUrl(linkOf(inv.token)))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [alone]);

  const [inviting, setInviting] = useState(false);
  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      say('초대 링크를 복사했어요');
    } catch {
      // 복사를 막은 브라우저: 링크를 보여 주고 직접 복사하게 한다
      window.prompt('아래 링크를 길게 눌러 복사해 주세요', link);
    }
  };
  const sendInvite = async () => {
    setInviting(true);
    try {
      let link = url;
      if (!link) link = linkOf(((await backend.currentInvite()) ?? (await backend.newInvite())).token);
      if (navigator.share) {
        try {
          await navigator.share({ title: '우리두리', url: link });
        } catch (err) {
          // 사용자가 닫은 것은 그대로, 공유가 막혔으면 복사로
          if ((err as Error)?.name !== 'AbortError') await copy(link);
        }
      } else await copy(link);
    } catch {
      say('초대 링크를 보내지 못했어요');
    } finally {
      setInviting(false);
    }
  };
  /** [링크 복사] (방이 생겼어요): 공유창 없이 바로 복사 */
  const copyInvite = async () => {
    setInviting(true);
    try {
      const link = url ?? linkOf(((await backend.currentInvite()) ?? (await backend.newInvite())).token);
      await copy(link);
    } catch {
      say('초대 링크를 복사하지 못했어요');
    } finally {
      setInviting(false);
    }
  };
  return { sendInvite, copyInvite, inviting };
}
