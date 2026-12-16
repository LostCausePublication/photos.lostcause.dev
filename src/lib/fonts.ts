const pending = new Map<string, Promise<void>>();

export function ensureFont(family: string, weight: number): Promise<void> {
  const key = `${weight} ${family}`;
  let job = pending.get(key);
  if (!job) {
    job = document.fonts.load(`${weight} 48px "${family}"`).then(() => undefined);
    pending.set(key, job);
  }
  return job;
}
