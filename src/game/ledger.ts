import type { Bargain } from './shards';

export const LEDGER_KEY = 'riftbound.witness.v1';
export const ACCOUNTS = [
  {
    seal: 'I counted forty children through the gate. I gave the last one my cloak. She said it smelled of smoke.',
    wear: 'The King ordered me to bar the gate. When the knocking stopped, I told him every soul was safe inside.',
  },
  {
    seal: 'We rang the low bell to guide the boats. Through the flood I heard children singing the notes back to us.',
    wear: 'He sent divers to cut the bell ropes. By dawn the boats had turned back. No one was to leave the keep.',
  },
  {
    seal: 'A child brought me a cloak too heavy for her shoulders. In its lining, sewn in gold, I found the names of the missing.',
    wear: 'He asked me to strike their names from the roll. I took up a needle instead. The old gatekeeper never noticed.',
  },
] as const;

// Two independent bits per bearer. Reading an account twice changes nothing.
export function discoveries(bargains: readonly Bargain[]) {
  return bargains.reduce((bits, choice, i) =>
    bits | ((choice === 'seal' ? 1 : choice === 'wear' ? 2 : 0) << (2 * i)), 0);
}

export function readLedger(): number {
  try {
    const n = Number(window.localStorage.getItem(LEDGER_KEY));
    return Number.isInteger(n) && n >= 0 && n < 64 ? n : 0;
  } catch {
    return 0;
  }
}

export function recordLedger(bargains: readonly Bargain[]) {
  const before = readLedger();
  const after = before | discoveries(bargains);
  if (after === before) return true;
  try {
    window.localStorage.setItem(LEDGER_KEY, String(after));
    return true;
  } catch {
    return false;
  }
}
