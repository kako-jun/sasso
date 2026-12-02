import { useEffect } from 'react';
import { markUpdateActivity, setUpdateBusy } from '../utils/pwaUpdate';

export interface UseUpdateBusyOptions {
  /** false: 放置されても busy を解除しない（Battle ルーム参加中）。既定 true（5分操作なしで解除）。 */
  idleRelease?: boolean;
}

const ACTIVITY_EVENTS = ['keydown', 'pointerdown', 'touchstart'] as const;

/**
 * 「今は PWA 更新の reload を適用しないで」を宣言する。
 * busy=true の間は main.tsx の更新フローが defer し、false（またはアンマウント）で解除される。
 * idleRelease（既定）の場合、最後の操作から一定時間が経つと defer は自動解除される。
 */
export function useUpdateBusy(
  source: string,
  busy: boolean,
  options: UseUpdateBusyOptions = {}
): void {
  const idleRelease = options.idleRelease ?? true;
  useEffect(() => {
    setUpdateBusy(source, busy, { idleRelease });
    if (!busy || !idleRelease) return () => setUpdateBusy(source, false);
    const onActivity = () => markUpdateActivity();
    for (const ev of ACTIVITY_EVENTS) window.addEventListener(ev, onActivity, { passive: true });
    return () => {
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, onActivity);
      setUpdateBusy(source, false);
    };
  }, [source, busy, idleRelease]);
}
