/**
 * The data the kernel publishes for an uncaught R error, version 1 of
 * application/vnd.r-jupyter.error+json (docs/design.md).
 */

export const MIME_TYPE = 'application/vnd.r-jupyter.error+json';

/**
 * Whether a panel comes without an error output, as its metadata say: that of
 * an error that code caught, or asked to see again.
 */
export function isStandalone(metadata: unknown): boolean {
  const fields = isObject(metadata) ? metadata[MIME_TYPE] : undefined;
  return isObject(fields) && fields.standalone === true;
}

export const COMM_TARGET = 'r-jupyter.errors';

/** The versions of the data format this extension renders. */
export const FORMATS = [1];

export interface ISpan {
  text: string;
  classes?: string[];
  /** The code of `{.run [text](code)}`, from xeus-r later than 1.1.0. */
  code?: string;
}

export type BulletType =
  | 'info'
  | 'cross'
  | 'tick'
  | 'bullet'
  | 'warning'
  | 'arrow'
  | 'indent'
  | 'text';

export interface IBullet {
  type: BulletType;
  text: ISpan[];
}

export interface ILocation {
  cell?: number;
  file?: string;
  line: number;
  column: number;
}

export interface ICondition {
  class: string[];
  call: string | null;
  location: ILocation | null;
  message: ISpan[];
  bullets: IBullet[];
  footer: IBullet[];
}

export interface IFrame {
  call: string;
  parent: number;
  namespace: string | null;
  scope: string | null;
  visible: boolean;
  error: boolean;
  location: ILocation | null;
}

export interface IErrorData {
  version: number;
  ename: string;
  evalue: string;
  conditions: ICondition[];
  frames: IFrame[];
  frames_omitted: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSpans(value: unknown): value is ISpan[] {
  return (
    Array.isArray(value) &&
    value.every(span => isObject(span) && typeof span.text === 'string')
  );
}

function isBullets(value: unknown): value is IBullet[] {
  return (
    Array.isArray(value) &&
    value.every(
      bullet =>
        isObject(bullet) &&
        typeof bullet.type === 'string' &&
        isSpans(bullet.text)
    )
  );
}

function isCondition(value: unknown): value is ICondition {
  return (
    isObject(value) &&
    (value.call === null || typeof value.call === 'string') &&
    isSpans(value.message) &&
    isBullets(value.bullets) &&
    isBullets(value.footer)
  );
}

function isFrame(value: unknown): value is IFrame {
  return (
    isObject(value) &&
    typeof value.call === 'string' &&
    typeof value.parent === 'number' &&
    Number.isInteger(value.parent) &&
    value.parent >= 0
  );
}

/**
 * Whether `data` is error data of a version this extension renders, and
 * makes a readable panel: the panel hides the error's text. Otherwise the
 * extension renders nothing, and the text shows.
 */
export function isErrorData(data: unknown): data is IErrorData {
  if (!isObject(data)) {
    return false;
  }
  const { version, conditions, frames } = data;
  if (typeof version !== 'number' || !FORMATS.includes(version)) {
    return false;
  }
  if (!Array.isArray(conditions) || !conditions.every(isCondition)) {
    return false;
  }
  if (!Array.isArray(frames) || !frames.every(isFrame)) {
    return false;
  }
  // A frame's parent comes before it.
  if (!frames.every((frame, i) => frame.parent <= i)) {
    return false;
  }
  // The first condition is the error itself: without words, there is
  // nothing to read.
  const first = conditions[0];
  return (
    first !== undefined && first.message.some(span => span.text.trim() !== '')
  );
}
