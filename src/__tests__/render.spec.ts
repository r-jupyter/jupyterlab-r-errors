/**
 * The panel, rendered from data the xeus-r kernel published for real
 * errors (fixtures/).
 */

import { IErrorData, isErrorData } from '../data';
import { callName, frameLabel, locationText } from '../labels';
import { PANEL_CLASS, renderError } from '../render';

import base from './fixtures/base.json';
import cliMarkup from './fixtures/cli-markup.json';
import deep from './fixtures/deep.json';
import rlangChain from './fixtures/rlang-chain.json';

const fixture = (data: unknown): IErrorData => {
  expect(isErrorData(data)).toBe(true);
  return data as IErrorData;
};

const texts = (node: Element, selector: string): string[] =>
  Array.from(node.querySelectorAll(selector)).map(n => n.textContent ?? '');

describe('isErrorData', () => {
  it('accepts the versions this extension renders, only', () => {
    expect(isErrorData(base)).toBe(true);
    expect(isErrorData({ ...base, version: 2 })).toBe(false);
    expect(isErrorData(null)).toBe(false);
    expect(isErrorData('error')).toBe(false);
  });

  // The panel hides the error's text: data that makes no readable panel
  // is not rendered, and the text shows.
  it('refuses data that makes no readable panel', () => {
    const condition = base.conditions[0];
    expect(isErrorData({ ...base, conditions: [], frames: [] })).toBe(false);
    expect(
      isErrorData({ ...base, conditions: [{ ...condition, message: [] }] })
    ).toBe(false);
    expect(
      isErrorData({
        ...base,
        conditions: [{ ...condition, message: [{ text: '  ' }] }]
      })
    ).toBe(false);
    expect(
      isErrorData({ ...base, conditions: [{ ...condition, bullets: [{}] }] })
    ).toBe(false);
    expect(isErrorData({ ...base, frames: [{ call: 'f()' }] })).toBe(false);
    expect(
      isErrorData({ ...base, frames: [{ ...base.frames[0], parent: 2 }] })
    ).toBe(false);
  });

  it('accepts every fixture the kernel published', () => {
    for (const data of [base, cliMarkup, deep, rlangChain]) {
      expect(isErrorData(data)).toBe(true);
    }
  });
});

describe('renderError', () => {
  it('shows a base error as a console does, with its backtrace', () => {
    const node = renderError(fixture(base));

    expect(node.classList.contains(PANEL_CLASS)).toBe(true);
    expect(texts(node, '.jp-RErrors-header')[0]).toMatch(/^Error in g\(\):/);
    expect(texts(node, '.jp-RErrors-text')).toEqual(['boom']);
    expect(texts(node, '.jp-RErrors-frames .jp-RErrors-call')).toEqual([
      'f(1)',
      'g(x)',
      'base::stop("boom")'
    ]);
  });

  it("keeps cli's markup as elements, and its bullets' types", () => {
    const node = renderError(fixture(cliMarkup));

    const text = node.querySelector('.jp-RErrors-text')!;
    expect(text.textContent).toBe("Can't use x with mean.");
    expect(texts(text, 'code.jp-RErrors-arg')).toEqual(['x']);
    expect(texts(text, 'code.jp-RErrors-fn')).toEqual(['mean']);

    const bullets = Array.from(node.querySelectorAll('.jp-RErrors-bullet'));
    expect(bullets.map(b => (b as HTMLElement).dataset.type)).toEqual([
      'info',
      'warning'
    ]);
    expect(texts(bullets[0], 'code.jp-RErrors-val')).toEqual(['a', 'b']);

    const link = node.querySelector('a.jp-RErrors-url') as HTMLAnchorElement;
    expect(link.href).toBe('https://cli.r-lib.org/');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('shows a chain with each error under its own header', () => {
    const node = renderError(fixture(rlangChain));

    const headers = texts(node, '.jp-RErrors-header');
    expect(headers[0].startsWith('Error in outer():')).toBe(true);
    expect(headers[1].startsWith('Caused by error in inner():')).toBe(true);
    expect(texts(node, '.jp-RErrors-text')).toEqual([
      'Outer failed.',
      "Can't do it."
    ]);
  });

  it('leaves the backtrace out when there are no frames', () => {
    const node = renderError({ ...fixture(base), frames: [] });
    expect(node.querySelector('.jp-RErrors-backtrace')).toBeNull();
  });
});

describe('callName', () => {
  it('names the function, as rlang does in headers', () => {
    expect(callName('summarise(group_by(mtcars, cyl), m = 1)')).toBe(
      'summarise()'
    );
    expect(callName('dplyr::mutate(df, y = 1)')).toBe('dplyr::mutate()');
    expect(callName('(function(x) x)(1)')).toBe('(function(x) x)(1)');
  });
});

describe('labels', () => {
  it('names package functions as rlang does', () => {
    const frame = { parent: 0, visible: true, error: false, location: null };
    expect(
      frameLabel({ ...frame, call: 'f()', namespace: 'pkg', scope: '::' })
    ).toBe('pkg::f()');
    expect(
      frameLabel({ ...frame, call: 'f()', namespace: 'pkg', scope: 'local' })
    ).toBe('pkg (local) f()');
    expect(
      frameLabel({ ...frame, call: 'f()', namespace: null, scope: 'global' })
    ).toBe('f()');
  });

  it('locates code in a cell or a file', () => {
    expect(locationText({ cell: 12, line: 3, column: 1 })).toBe(
      'In [12], line 3'
    );
    expect(locationText({ file: '/tmp/a/script.R', line: 4, column: 2 })).toBe(
      'script.R:4'
    );
    expect(locationText(null)).toBe('');
  });
});
