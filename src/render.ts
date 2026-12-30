/**
 * Rendering of R errors from their data: the message on the left, the
 * backtrace on the right.
 */

import {
  BulletType,
  IBullet,
  ICondition,
  IErrorData,
  IFrame,
  ILocation,
  ISpan
} from './data';

/** The class of the panel's root. */
export const PANEL_CLASS = 'jp-RErrors';

const SYMBOLS: Record<BulletType, string> = {
  info: 'ℹ',
  cross: '✖',
  tick: '✔',
  bullet: '•',
  warning: '!',
  arrow: '→',
  indent: '',
  text: ''
};

// cli's classes shown as code.
const CODE_CLASSES = new Set([
  'arg',
  'cls',
  'code',
  'envvar',
  'field',
  'file',
  'fn',
  'fun',
  'key',
  'kbd',
  'obj_type_friendly',
  'path',
  'pkg',
  'run',
  'topic',
  'type',
  'val',
  'var'
]);

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function isWebLink(text: string): boolean {
  return /^https?:\/\//.test(text);
}

/** A span of text, styled after its innermost cli class. */
export function renderSpan(span: ISpan): Node {
  const classes = span.classes ?? [];
  const cls = classes[classes.length - 1];

  if (!cls) {
    return document.createTextNode(span.text);
  }

  let node: HTMLElement;
  if ((cls === 'url' || cls === 'href') && isWebLink(span.text)) {
    const link = element('a', undefined, span.text);
    link.href = span.text;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    node = link;
  } else if (cls === 'emph') {
    node = element('em', undefined, span.text);
  } else if (cls === 'strong') {
    node = element('strong', undefined, span.text);
  } else if (CODE_CLASSES.has(cls)) {
    node = element('code', undefined, span.text);
  } else {
    node = element('span', undefined, span.text);
  }

  node.classList.add(`jp-RErrors-${cls}`);
  if (cls === 'run' && typeof span.code === 'string') {
    node.dataset.code = span.code;
  }
  return node;
}

function renderText(spans: ISpan[], className: string): HTMLElement {
  const node = element('div', className);
  for (const span of spans) {
    node.appendChild(renderSpan(span));
  }
  return node;
}

function renderBullets(bullets: IBullet[], className: string): HTMLElement {
  const list = element('ul', className);
  for (const bullet of bullets) {
    const item = element('li', 'jp-RErrors-bullet');
    item.dataset.type = bullet.type;
    item.appendChild(
      element('span', 'jp-RErrors-symbol', SYMBOLS[bullet.type] ?? '')
    );
    item.appendChild(renderText(bullet.text, 'jp-RErrors-bulletText'));
    list.appendChild(item);
  }
  return list;
}

/** The line a console shows before a condition's message. */
export function conditionHeader(
  condition: ICondition,
  parent: boolean
): Node[] {
  const prefix = parent ? 'Caused by error' : 'Error';
  if (!condition.call) {
    return [document.createTextNode(`${prefix}:`)];
  }
  return [
    document.createTextNode(`${prefix} in `),
    element('code', undefined, callName(condition.call)),
    document.createTextNode(':')
  ];
}

function renderCondition(condition: ICondition, parent: boolean): HTMLElement {
  const node = element('div', 'jp-RErrors-condition');

  const header = element('div', 'jp-RErrors-header');
  header.append(...conditionHeader(condition, parent));
  const where = locationText(condition.location);
  if (where) {
    header.appendChild(element('span', 'jp-RErrors-location', where));
  }
  node.appendChild(header);

  node.appendChild(renderText(condition.message, 'jp-RErrors-text'));

  if (condition.bullets.length) {
    node.appendChild(renderBullets(condition.bullets, 'jp-RErrors-bullets'));
  }
  if (condition.footer.length) {
    node.appendChild(renderBullets(condition.footer, 'jp-RErrors-footer'));
  }

  return node;
}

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

/** The indexes (0-based) of the frames from the top to the error. */
export function branch(frames: IFrame[]): number[] {
  let i = -1;
  for (let k = frames.length - 1; k >= 0; k--) {
    if (frames[k].error) {
      i = k;
      break;
    }
  }
  if (i < 0) {
    i = frames.length - 1;
  }

  // A frame's earlier siblings are on the stack too, such as the generic
  // that dispatched to a method: rlang shows them, as one level.
  const path: number[] = [];
  while (i >= 0) {
    path.unshift(i);
    let j = i - 1;
    while (j >= 0 && frames[j].parent === frames[i].parent) {
      path.unshift(j);
      j--;
    }
    i = frames[i].parent - 1;
  }
  return path.filter(k => frames[k].visible);
}

/**
 * The function of a call, as rlang names it in headers: `f()` for
 * `f(x, y)`. Other calls, such as those of anonymous functions, are kept.
 */
export function callName(call: string): string {
  const match = /^((?:[A-Za-z.][\w.]*:::?)?[A-Za-z.][\w.]*)\(/.exec(call);
  return match ? `${match[1]}()` : call;
}

function depths(frames: IFrame[]): number[] {
  const out: number[] = [];
  frames.forEach((frame, i) => {
    out[i] = frame.parent > 0 ? out[frame.parent - 1] + 1 : 0;
  });
  return out;
}

function renderFrame(frame: IFrame, depth: number): HTMLElement {
  const item = element('li', 'jp-RErrors-frame');
  if (frame.error) {
    item.classList.add('jp-mod-error');
  }
  if (!frame.visible) {
    item.classList.add('jp-mod-hidden');
  }
  item.style.setProperty('--jp-rerrors-depth', String(depth));
  // One line per frame: the kernel sends calls whole, on several lines
  // when R deparses them so. The whole call shows on hover.
  const label = frameLabel(frame);
  const lines = label.split('\n');
  const call = element(
    'code',
    'jp-RErrors-call',
    lines.length > 1 ? `${lines[0].replace(/\s+$/, '')} …` : label
  );
  call.title = label;
  item.appendChild(call);
  const where = locationText(frame.location);
  if (where) {
    item.appendChild(element('span', 'jp-RErrors-location', where));
  }
  return item;
}

function renderBacktrace(data: IErrorData): HTMLElement {
  const frames = data.frames;
  const node = element('div', 'jp-RErrors-backtrace');

  const header = element('div', 'jp-RErrors-backtraceHeader', 'Backtrace');
  const toggle = element('button', 'jp-RErrors-toggle');
  toggle.type = 'button';
  header.appendChild(toggle);
  node.appendChild(header);

  const short = element('ol', 'jp-RErrors-frames');
  for (const i of branch(frames)) {
    short.appendChild(renderFrame(frames[i], 0));
  }

  const full = element('ol', 'jp-RErrors-frames jp-mod-tree');
  const depth = depths(frames);
  frames.forEach((frame, i) => full.appendChild(renderFrame(frame, depth[i])));
  if ((data.frames_omitted ?? 0) > 0) {
    full.appendChild(
      element(
        'li',
        'jp-RErrors-omitted',
        `… ${data.frames_omitted ?? 0} frames omitted`
      )
    );
  }

  // The toggle only when the full trace shows more than the branch.
  const total = frames.length + (data.frames_omitted ?? 0);
  if (short.childElementCount === total) {
    toggle.hidden = true;
  }

  let expanded = false;
  const update = () => {
    short.hidden = expanded;
    full.hidden = !expanded;
    toggle.textContent = expanded
      ? 'Show the branch'
      : `Show all ${total} frames`;
  };
  toggle.addEventListener('click', () => {
    expanded = !expanded;
    update();
  });
  update();

  node.append(short, full);
  return node;
}

/** An error as text, when its panel can't be drawn. */
export function renderPlainText(text: string): HTMLElement {
  return element('pre', 'jp-RErrors-plainText', text);
}

/** The panel of an R error. */
export function renderError(data: IErrorData): HTMLElement {
  const node = element('div', PANEL_CLASS);

  const message = element('div', 'jp-RErrors-message');
  data.conditions.forEach((condition, i) =>
    message.appendChild(renderCondition(condition, i > 0))
  );
  node.appendChild(message);

  if (data.frames.length) {
    node.appendChild(renderBacktrace(data));
  }

  return node;
}
