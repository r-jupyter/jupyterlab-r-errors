/**
 * Rendering of R errors from their data: the message on the left, the
 * backtrace on the right.
 */

import { renderBacktrace } from './backtrace';
import type {
  BulletType,
  IBullet,
  ICondition,
  IErrorData,
  ISpan
} from './data';
import { element } from './dom';
import { callName, locationText } from './labels';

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
