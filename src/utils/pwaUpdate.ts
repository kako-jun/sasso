// PWA 更新検知（3min / mypace 方式）の純粋な判定ロジックと「更新を待たせるべきか」のレジストリ。
//
// DOM操作・SW登録（registerSW / overlay / reload）は src/main.tsx 側の責務。
// ここは「reload してよいか」を判定する純関数と、アプリ側が「今は更新を適用しないで」と
// 宣言するための小さなレジストリのみを持つ（単体テスト可能にするため I/O を持たない）。

/** reloadループ防止のクールダウン（ミリ秒）。 */
export const UPDATE_COOLDOWN_MS = 10_000;

/** 直近のSW更新時刻（sessionStorage）を保持するキー。 */
export const SW_UPDATE_STORAGE_KEY = 'sasso-sw-update-time';

/** defer判定のポーリング間隔（ミリ秒）。 */
export const DEFER_CHECK_INTERVAL_MS = 3_000;

/** テキスト入力中が続いても強制的に更新を進めるまでの最大defer時間（ミリ秒）。 */
export const MAX_DEFER_MS = 60_000;

/** 直近のクールダウン期間内に既に更新を適用済みか。未来時刻（時計巻き戻し）は無効扱い（false）。 */
export function isUpdateCooldownActive(
  lastUpdatedAt: number | null,
  now: number,
  durationMs: number = UPDATE_COOLDOWN_MS
): boolean {
  if (lastUpdatedAt === null) return false;
  const elapsed = now - lastUpdatedAt;
  return elapsed >= 0 && elapsed < durationMs;
}

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'radio',
  'submit',
  'reset',
  'image',
  'file',
  'range',
  'color',
]);

/** 渡された要素がテキスト編集中（input/textarea/contentEditable）か。 */
export function isEditingElement(el: Element | null): boolean {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') {
    // checkbox / button 等はテキスト入力ではないので defer 対象にしない（type 不明は text 扱い）
    const type = String((el as HTMLInputElement).type ?? 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

/**
 * 更新の適用を待つべきか（true=まだ待つ、false=進めてよい）。
 * - busy（ゲーム進行中・対戦中・計算機の入力途中）: 上限なしで待つ。プレイ中に強制reloadしない。
 * - テキスト入力欄フォーカス中: deferredMs が maxDeferMs に達するまで待つ（無限defer防止）。
 */
export function shouldContinueDeferring(
  el: Element | null,
  busy: boolean,
  deferredMs: number,
  maxDeferMs: number = MAX_DEFER_MS
): boolean {
  if (busy) return true;
  return isEditingElement(el) && deferredMs < maxDeferMs;
}

/** 新しい onNeedRefresh が更新フローを開始してよいか（既に進行中なら false）。 */
export function canStartUpdateFlow(isApplying: boolean): boolean {
  return !isApplying;
}

// ---- busy レジストリ ----
// 画面側（React）が source ごとに「更新を適用してほしくない」状態を登録する。
// 既定では「最後の操作から IDLE_RELEASE_MS 経過したら busy を解除（アイドル解除）」する。
// 結果表示・入力途中・ゲーム画面を放置されても、更新が永久に当たらなくならないようにするため。
// idleRelease=false の source（Battle ルーム参加中）は対戦中断を避けるため上限なし。

/** 最後の操作からこの時間が経つと idleRelease な busy を無効扱いにする（ミリ秒）。 */
export const IDLE_RELEASE_MS = 5 * 60_000;

interface BusyEntry {
  idleRelease: boolean;
}

// 注意: lastActivityAt はモジュール共有（source 別ではない）。Battle と単独ゲームは同時にマウントされない前提。
// 「操作が無い」ことしか見ないため、入力を伴わず画面を見つめるだけ（予測を眺める等）の5分でも解除され、更新が適用されうる。
const busySources = new Map<string, BusyEntry>();
let lastActivityAt = Date.now();

/** ユーザー操作があったことを記録する（アイドル解除の起点）。 */
export function markUpdateActivity(now: number = Date.now()): void {
  lastActivityAt = now;
}

export interface SetUpdateBusyOptions {
  /** true（既定）: 最後の操作から IDLE_RELEASE_MS 経過で解除。false: 上限なし。 */
  idleRelease?: boolean;
  /** テスト用の現在時刻。 */
  now?: number;
}

export function setUpdateBusy(
  source: string,
  busy: boolean,
  options: SetUpdateBusyOptions = {}
): void {
  if (!busy) {
    busySources.delete(source);
    return;
  }
  // busy になった瞬間は「操作の直後」とみなす（idle 起点をリセット）
  if (!busySources.has(source)) markUpdateActivity(options.now);
  busySources.set(source, { idleRelease: options.idleRelease ?? true });
}

export function isUpdateBusy(now: number = Date.now()): boolean {
  for (const entry of busySources.values()) {
    if (!entry.idleRelease) return true;
    if (now - lastActivityAt < IDLE_RELEASE_MS) return true;
  }
  return false;
}

/** テスト用。 */
export function resetUpdateBusy(): void {
  busySources.clear();
  lastActivityAt = Date.now();
}
