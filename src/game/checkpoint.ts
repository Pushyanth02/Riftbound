import { parseSave, type SaveData } from './run';

const CURRENT = 'riftbound.save.v4';
const OLD = 'riftbound.save';

export function readCheckpoint(): SaveData | null {
  try {
    const raw = window.localStorage.getItem(CURRENT) ?? window.localStorage.getItem(OLD);
    return raw ? parseSave(raw) : null;
  } catch {
    return null;
  }
}

export function writeCheckpoint(data: SaveData | null): boolean {
  try {
    // A tombstone prevents a completed run from resurrecting the pre-v4 backup.
    const raw = data ? JSON.stringify(data) : '';
    if (data && !parseSave(raw)) return false;
    window.localStorage.setItem(CURRENT, raw);
    return true;
  } catch {
    return false;
  }
}
