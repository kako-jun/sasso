import { describe, it, expect, vi } from 'vitest';
import { buildRegisterOptions } from './pwaRegisterOptions';

describe('buildRegisterOptions', () => {
  it('onNeedReload は no-op（組み込み reload を抑止し、flow に一本化）', () => {
    const opts = buildRegisterOptions({ onNeedRefresh: vi.fn() });
    expect(typeof opts.onNeedReload).toBe('function');
    expect(opts.onNeedReload()).toBeUndefined();
  });
  it('onNeedRefresh は flow のものがそのまま渡る', () => {
    const f = vi.fn();
    expect(buildRegisterOptions({ onNeedRefresh: f }).onNeedRefresh).toBe(f);
  });
});
