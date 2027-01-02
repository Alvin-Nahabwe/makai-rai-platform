const LOAD_MS = 10_000;

/** Fetches code that a page loads on demand; fails when it does not come in ten seconds. `name` is the error's name in the client error reports. */
export async function inTime<M>(load: () => Promise<M>, name: string): Promise<M> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('the code did not load in time'), { name })), LOAD_MS); });
  try { return await Promise.race([load(), late]); } finally { clearTimeout(timer); }
}
