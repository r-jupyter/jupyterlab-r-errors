/**
 * The data the kernel publishes for an uncaught R error, version 1 of
 * application/vnd.r-jupyter.error+json (docs/design.md).
 */

export const MIME_TYPE = 'application/vnd.r-jupyter.error+json';

export const COMM_TARGET = 'r-jupyter.errors';

/** The versions of the data format this extension renders. */
export const FORMATS = [1];

export interface ISpan {
  text: string;
  classes?: string[];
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

/** Whether `data` is error data of a version this extension renders. */
export function isErrorData(data: unknown): data is IErrorData {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const value = data as Partial<IErrorData>;
  return (
    typeof value.version === 'number' &&
    FORMATS.includes(value.version) &&
    Array.isArray(value.conditions) &&
    Array.isArray(value.frames)
  );
}
