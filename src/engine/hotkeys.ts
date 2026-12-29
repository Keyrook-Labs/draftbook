import { ROLES, type Role } from './types';

/**
 * DRAFTBOOK stage hotkeys: `1`–`5` lock the coach's ranked calls, `/` jumps to
 * champion search, `Shift`+`1`–`5` filter the pool by role. Pure: the UI passes
 * in the key press and what has focus, so typing, dialogs and browser shortcuts
 * are never taken over.
 */

export interface KeyPress {
  key: string;
  /** Physical key, e.g. `Digit3`, so `Shift`+`3` still reads as 3 on any layout. */
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  /** Auto-repeat from a held key. */
  repeat?: boolean;
  /** Part of an input-method composition. */
  isComposing?: boolean;
}

export interface KeyFocus {
  /** Tag name of the focused element, e.g. `INPUT`. */
  tag?: string;
  /** The focused element is content-editable. */
  editable?: boolean;
  /** A dialog is open. */
  modal?: boolean;
}

export type StageHotkey =
  /** Lock coach recommendation `slot` (0 is the #1 call). */
  | { action: 'lock'; slot: number }
  | { action: 'search' }
  | { action: 'tree' }
  | { action: 'role'; role: Role | null };

/** How many ranked calls the coach lists, and so how many have a hotkey. */
export const COACH_SLOTS = 5;

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isTyping({ tag, editable }: KeyFocus): boolean {
  return !!editable || TYPING_TAGS.has(tag ?? '');
}

/** The number-row or numpad digit of a press. With NumLock off the numpad is navigation, not digits. */
function digitOf({ key, code }: KeyPress): number | null {
  const row = /^Digit(\d)$/.exec(code ?? '');
  if (row) return Number(row[1]);
  return /^\d$/.test(key) ? Number(key) : null;
}

/** What a key press means on the desk, or null to leave it alone. */
export function stageHotkey(press: KeyPress, focus: KeyFocus = {}): StageHotkey | null {
  if (focus.modal || isTyping(focus)) return null;
  if (press.ctrlKey || press.metaKey || press.altKey || press.isComposing) return null;
  if (press.key === '/') return { action: 'search' };
  if (!press.repeat && !press.shiftKey && press.key.toLowerCase() === 't') return { action: 'tree' };
  const digit = digitOf(press);
  if (digit === null || digit > COACH_SLOTS) return null;
  if (digit === 0) return { action: 'role', role: null };
  if (press.shiftKey) return { action: 'role', role: ROLES[digit - 1] };
  // A held key must not draft champion after champion.
  return press.repeat ? null : { action: 'lock', slot: digit - 1 };
}
