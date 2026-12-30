import type { ItemKind } from '../../lib/edit';

export type Mode = 'select' | 'retype' | 'text' | 'highlight' | 'underline' | 'strike' | 'ink' | 'erase' | 'tick' | 'cross' | 'dot' | 'date' | 'cover' | 'box' | 'oval' | 'line' | 'arrow';
/** Modes that add something. */
export type MakeMode = Exclude<Mode, 'select' | 'retype' | 'erase'>;
/** These follow the words on the page. */
export type WordMode = 'highlight' | 'underline' | 'strike';
export const isWordMode = (mode: Mode): mode is WordMode => mode === 'highlight' || mode === 'underline' || mode === 'strike';
/** Usually wanted several at a time, so the tool stays in hand. Anything else is placed, then adjusted. */
export const REPEATS = new Set<Mode>(['highlight', 'underline', 'strike', 'ink', 'tick', 'cross', 'dot']);

/** What new items look like. */
export interface Style {
  color: string;
  highlight: string;
  /** Line thickness, in points. */
  width: number;
  /** Text size, in points. */
  size: number;
  bold: boolean;
  fill: boolean;
}
export const START: Style = { color: '#171a29', highlight: '#ffe14d', width: 2, size: 16, bold: false, fill: false };

export const COLORS = [
  { value: '#171a29', label: 'Black' }, { value: '#1d4fc4', label: 'Blue' }, { value: '#d02a1e', label: 'Red' },
  { value: '#15803d', label: 'Green' }, { value: '#e07b00', label: 'Orange' }, { value: '#ffffff', label: 'White' },
];
export const HIGHLIGHTS = [
  { value: '#ffe14d', label: 'Yellow' }, { value: '#a8f0a0', label: 'Green' }, { value: '#ffb3d1', label: 'Pink' }, { value: '#a5d8ff', label: 'Light blue' },
];

export const KIND_NAMES: Record<ItemKind, string> = {
  text: 'Text', highlight: 'Highlight', underline: 'Underline', strike: 'Strikethrough', tick: 'Tick', cross: 'Cross',
  box: 'Box', oval: 'Oval', line: 'Line', ink: 'Drawing', image: 'Picture',
};
