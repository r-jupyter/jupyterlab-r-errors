import type { IErrorData } from '../data';
import { search, searchWords, splitWords } from '../search';
import { lines } from '../tree';

import errors from './fixtures/errors.json';

const framesOf = (name: string) =>
  (errors as unknown as Record<string, IErrorData>)[name].frames;
const find = (name: string, query: string) =>
  search(framesOf(name), searchWords(query));

describe('search', () => {
  it('finds frames by package, function and place', () => {
    const frames = framesOf('ggplot');
    const base = frames.filter(
      ({ namespace, call }) => namespace === 'base' || /base/i.test(call)
    );
    expect(base.length).toBeGreaterThan(0);
    expect(find('ggplot', 'base').matches.size).toBe(base.length);
    expect(find('ggplot', 'EVAL_aes').matches.size).toBeGreaterThan(0);
    expect(find('recursion', 'line 1').matches.size).toBeGreaterThan(0);
  });

  it('wants all the words', () => {
    const { matches } = find('ggplot', 'ggplot2 by_layer');
    expect(matches.size).toBeGreaterThan(0);
    expect(matches.size).toBeLessThan(find('ggplot', 'ggplot2').matches.size);
    expect(find('ggplot', 'by_layer nothing').matches.size).toBe(0);
  });

  it('looks in hidden frames too', () => {
    const hidden = framesOf('ggplot').find(({ visible }) => !visible)!;
    const { matches } = find('ggplot', hidden.call.split('(')[0]);
    expect(matches).toContain(String(framesOf('ggplot').indexOf(hidden)));
  });

  it('keeps the frames that lead to what it finds, and no others', () => {
    const { tree, keep, matches } = find('recursion', 'stop');
    const shown = lines(tree, keep, keep).map(({ node }) => node);
    expect(shown.map(({ frame }) => frame!.call.split('(')[0])).toEqual([
      'r',
      'r',
      'stop'
    ]);
    expect(matches.size).toBe(1);
  });

  it('splits a text at the words, whatever they have', () => {
    expect(splitWords('f(x) + F(x)', ['f(x)'])).toEqual([
      '',
      'f(x)',
      ' + ',
      'F(x)',
      ''
    ]);
    expect(splitWords('summarise', ['sum', 'summarise'])[1]).toBe('summarise');
    expect(splitWords('a', [])).toEqual(['a']);
  });
});
