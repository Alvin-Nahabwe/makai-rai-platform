import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestError } from '../../../instrumentation';

/** D-430: `onRequestError` prints one APP_ERROR line on the Node.js runtime, nothing on the edge, and never throws. */

let errorLog: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const ctx = { routePath: '/orgs/[slug]/dashboard', routeType: 'render' };

describe('onRequestError', () => {
  it('prints the server line once on the node runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    await onRequestError(Object.assign(new TypeError('secret a@b.org'), { digest: '9' }), {}, ctx);
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledWith('APP_ERROR kind=server route=/orgs/[slug]/dashboard type=render digest=none name=TypeError');
  });

  it('prints nothing on the edge runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge');
    await onRequestError(new Error('x'), {}, ctx);
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('never throws, even when printing throws', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    errorLog.mockImplementation(() => { throw new Error('stderr closed'); });
    await expect(onRequestError(new Error('x'), {}, ctx)).resolves.toBeUndefined();
  });
});
