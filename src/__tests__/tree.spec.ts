/**
 * The rules of the tree, on the errors that the kernel published for code that
 * uses base R, rlang, dplyr, purrr and ggplot2 (fixtures/errors.json).
 */

import type { IErrorData, IFrame } from '../data';
import {
  allNodes,
  buildTree,
  hiddenFrames,
  lines,
  openAtFirst,
  openPath
} from '../tree';

import errors from './fixtures/errors.json';

const framesOf = (name: string): IFrame[] =>
  (errors as unknown as Record<string, IErrorData>)[name].frames;

/** The tree as text, as it shows at first. */
const drawn = (frames: IFrame[], hidden = false): string[] => {
  const tree = buildTree(frames, hidden);
  return lines(tree, openAtFirst(tree)).map(({ node, depth, open }) => {
    const mark = open === null ? ' ' : open ? '▾' : '▸';
    const text = node.frame
      ? node.frame.call.split(/[(\n]/)[0]
      : `${node.size} × ${node.repeats}`;
    const size = open === false && node.frame ? ` +${node.size}` : '';
    return `${'  '.repeat(depth)}${mark} ${text}${size}`;
  });
};

const frame = (call: string, parent: number, more = {}): IFrame => ({
  call,
  parent,
  namespace: null,
  scope: null,
  visible: true,
  error: false,
  location: null,
  ...more
});

describe('what shows at first', () => {
  it('has few lines, for real errors', () => {
    const counts = Object.keys(errors).map(name => [
      name,
      framesOf(name).length,
      drawn(framesOf(name)).length
    ]);
    expect(counts).toEqual([
      ['base nested', 4, 4],
      ['tryCatch+finally', 6, 5],
      ['rethrow', 8, 3],
      ['lapply', 4, 4],
      ['dplyr mutate', 11, 5],
      ['dplyr missing col', 11, 4],
      ['purrr map', 15, 7],
      ['recursion', 62, 4],
      ['lm', 7, 5],
      ['ggplot', 20, 12],
      ['across', 13, 3],
      ['suppress', 7, 4]
    ]);
  });

  it('is the way to the error, with the rest folded', () => {
    expect(drawn(framesOf('rethrow'))).toEqual([
      '▾ f',
      '  ▸ rlang::try_fetch +5',
      '    g'
    ]);
  });

  it('is the way to the last frame when the error is on a hidden one', () => {
    expect(framesOf('ggplot').filter(f => f.error && f.visible)).toEqual([]);
    const text = drawn(framesOf('ggplot'));
    expect(text.slice(0, 2)).toEqual(['  print', '▾ `print.ggplot2::ggplot`']);
    expect(text).toContain('      ▸ try_fetch +5');
    expect(text[text.length - 1].trim()).toBe('FUN');
  });

  it('has the first and the last call of a function by itself', () => {
    expect(drawn(framesOf('recursion'))).toEqual([
      '▾ r',
      '  ▸ 59 × r()',
      '  ▾ r',
      '      stop'
    ]);
  });
});

describe('the tree', () => {
  it('has every frame once', () => {
    for (const name of Object.keys(errors)) {
      const frames = framesOf(name);
      const keys = allNodes(buildTree(frames, true))
        .filter(node => node.frame)
        .map(node => Number(node.key))
        .sort((a, b) => a - b);
      expect(keys).toEqual(frames.map((_, i) => i));
    }
  });

  it('leaves out hidden frames, and moves up what is below them', () => {
    const frames = [
      frame('a()', 0),
      frame('b()', 1, { visible: false }),
      frame('c()', 2, { error: true })
    ];
    expect(hiddenFrames(frames)).toBe(1);
    expect(drawn(frames)).toEqual(['▾ a', '    c']);
    expect(drawn(frames, true)).toEqual(['▾ a', '  ▾ b', '      c']);
  });

  it('shows hidden frames when there is nothing else', () => {
    const frames = [frame('a()', 0, { visible: false })];
    expect(hiddenFrames(frames)).toBe(0);
    expect(drawn(frames)).toEqual(['  a']);
  });

  it('keeps what else repeated calls have below them', () => {
    const frames = [
      frame('f(4)', 0),
      frame('f(3)', 1),
      frame('g()', 2),
      frame('f(2)', 2),
      frame('f(1)', 4, { error: true })
    ];
    const tree = buildTree(frames);
    const open = new Set(allNodes(tree).map(node => node.key));
    expect(
      lines(tree, open).map(({ node, depth }) => [
        depth,
        node.frame?.call ?? node.repeats
      ])
    ).toEqual([
      [0, 'f(4)'],
      [1, 'f()'],
      [2, 'f(3)'],
      [3, 'g()'],
      [2, 'f(2)'],
      [1, 'f(1)']
    ]);
    // Frames, without the line that stands for them.
    expect(tree[0].size).toBe(4);
  });

  it('opens the way to any frame', () => {
    const tree = buildTree(framesOf('recursion'));
    const open = new Set<string>();
    const node = allNodes(tree).find(({ key }) => key === '30')!;
    openPath(node, open);
    expect(lines(tree, open).some(line => line.node === node)).toBe(true);
  });

  it('has the place of each line among those next to it', () => {
    const tree = buildTree([frame('a()', 0), frame('b()', 0)]);
    expect(
      lines(tree, new Set()).map(line => [line.position, line.siblings])
    ).toEqual([
      [1, 2],
      [2, 2]
    ]);
  });
});
