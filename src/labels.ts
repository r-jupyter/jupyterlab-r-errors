/**
 * How calls and places read, in the panel.
 */

import type { IFrame, ILocation } from './data';
import { element } from './dom';

/** Where code is: "In [12], line 3" for a cell, "file.R:3" for a file. */
export function locationText(location: ILocation | null): string {
  if (!location) {
    return '';
  }
  if (location.cell !== undefined) {
    return `In [${location.cell}], line ${location.line}`;
  }
  if (location.file) {
    const name = location.file.split(/[\\/]/).pop();
    return `${name}:${location.line}`;
  }
  return '';
}

/** Where code is, as src/goto.ts finds it again, or null when it isn't known. */
export function locationNode(location: ILocation | null): HTMLElement | null {
  const text = locationText(location);
  if (!location || !text) {
    return null;
  }
  const node = element('span', 'jp-RErrors-location', text);
  const { cell, file, line, column } = location;
  if (cell !== undefined) {
    node.dataset.cell = String(cell);
  } else {
    node.dataset.file = file;
    node.title = file ?? '';
  }
  node.dataset.line = String(line);
  node.dataset.column = String(column ?? 1);
  return node;
}

/** A frame's call as rlang labels it: "pkg::f()", "pkg (local) f()". */
export function frameLabel(frame: IFrame): string {
  const { call, namespace, scope } = frame;
  if (!namespace || !scope || scope === 'global' || call.includes('::')) {
    return call;
  }
  if (scope === '::' || scope === ':::') {
    return `${namespace}${scope}${call}`;
  }
  if (scope === 'local') {
    return `${namespace} (local) ${call}`;
  }
  return call;
}

/**
 * The function of a call, as rlang names it in headers: `f()` for
 * `f(x, y)`. Other calls, such as those of anonymous functions, are kept.
 */
export function callName(call: string): string {
  const match = /^((?:[A-Za-z.][\w.]*:::?)?[A-Za-z.][\w.]*)\(/.exec(call);
  return match ? `${match[1]}()` : call;
}
