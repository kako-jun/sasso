import { useEffect } from 'react';
import { setUpdateBusy } from '../utils/pwaUpdate';

/**
 * 「今は PWA 更新の reload を適用しないで」を宣言する。
 * busy=true の間は main.tsx の更新フローが defer し、false（またはアンマウント）で解除される。
 */
export function useUpdateBusy(source: string, busy: boolean): void {
  useEffect(() => {
    setUpdateBusy(source, busy);
    return () => setUpdateBusy(source, false);
  }, [source, busy]);
}
