import { renderBacktrace } from '../backtrace';
import type { IErrorData } from '../data';

import deep from './fixtures/deep.json';
import errors from './fixtures/errors.json';

const error = (name: string) =>
  (errors as unknown as Record<string, IErrorData>)[name];

let node: HTMLElement;
const render = (data: IErrorData) => {
  node = renderBacktrace(data);
  document.body.replaceChildren(node);
};
const items = () =>
  Array.from(node.querySelectorAll<HTMLElement>('.jp-RErrors-frame'));
const item = (text: string) =>
  items().find(({ textContent }) => textContent!.includes(text))!;
const button = (name: string) =>
  node.querySelector<HTMLButtonElement>(`.jp-RErrors-${name}`)!;
const click = (target: Element, init: MouseEventInit = {}) =>
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }));
const caret = (text: string) => item(text).querySelector('.jp-RErrors-caret')!;
const press = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init
  });
  document.activeElement!.dispatchEvent(event);
  return event;
};
const focused = () => document.activeElement!.textContent;

describe('the strip', () => {
  const backtrace = () =>
    node.querySelector<HTMLElement>('.jp-RErrors-backtrace')!;
  const splitter = () =>
    node.querySelector<HTMLElement>('.jp-RErrors-splitter')!;
  const share = () => splitter().getAttribute('aria-valuenow');

  it('opens and minimizes the backtrace', () => {
    render(error('ggplot'));
    const { frames } = error('ggplot');
    expect(backtrace().hidden).toBe(true);
    expect(splitter().hidden).toBe(true);
    expect(button('toggle').title).toBe(
      `Show the backtrace (${frames.length} frames)`
    );
    button('toggle').click();
    expect(backtrace().hidden).toBe(false);
    expect(splitter().hidden).toBe(false);
    expect(button('toggle').getAttribute('aria-expanded')).toBe('true');
    button('toggle').click();
    expect(backtrace().hidden).toBe(true);
  });

  it('works with the keyboard, before the notebook', () => {
    render(error('rethrow'));
    button('toggle').focus();
    expect(press('Enter').defaultPrevented).toBe(true);
    expect(backtrace().hidden).toBe(false);
    press(' ');
    expect(backtrace().hidden).toBe(true);
  });

  it('is resized within bounds, and the next one opens as wide', () => {
    render(error('rethrow'));
    button('toggle').click();
    expect(share()).toBe('50');
    splitter().focus();
    press('ArrowLeft');
    expect(share()).toBe('55');
    for (let i = 0; i < 20; i++) {
      press('ArrowRight');
    }
    expect(share()).toBe('20');

    render(error('ggplot'));
    button('toggle').click();
    expect(share()).toBe('20');
    splitter().dispatchEvent(new MouseEvent('dblclick'));
    expect(share()).toBe('50');
  });
});

describe('the tree, with the mouse', () => {
  it('folds and unfolds a frame', () => {
    render(error('rethrow'));
    expect(items()).toHaveLength(3);
    expect(item('try_fetch').textContent).toContain('5 frames');
    click(caret('try_fetch'));
    expect(items()).toHaveLength(5);
    expect(item('try_fetch').getAttribute('aria-expanded')).toBe('true');
    click(caret('try_fetch'));
    expect(items()).toHaveLength(3);
  });

  it('unfolds everything below, with Alt', () => {
    render(error('rethrow'));
    click(caret('try_fetch'), { altKey: true });
    expect(items()).toHaveLength(8);
  });

  it('unfolds all, and goes back to the error', () => {
    render(error('rethrow'));
    expect(button('unfoldAll').hidden).toBe(false);
    expect(button('foldBack').hidden).toBe(true);
    button('unfoldAll').click();
    expect(items()).toHaveLength(8);
    expect(button('unfoldAll').hidden).toBe(true);
    // The button that had the focus is gone: the other one takes it.
    expect(document.activeElement).toBe(button('foldBack'));
    button('foldBack').click();
    expect(items()).toHaveLength(3);
    expect(button('foldBack').hidden).toBe(true);

    render(error('base nested'));
    expect(button('unfoldAll').hidden).toBe(true);
    expect(button('showHidden').hidden).toBe(true);
  });

  it('shows hidden frames, faded, and keeps what is open', () => {
    render(error('ggplot'));
    click(caret('try_fetch'));
    const before = items().length;
    expect(button('showHidden').title).toBe('Show 3 hidden frames');
    button('showHidden').click();
    expect(node.querySelectorAll('.jp-mod-hidden')).toHaveLength(3);
    expect(items()).toHaveLength(before + 3);
    expect(button('showHidden').title).toBe('Hide 3 hidden frames');
    button('showHidden').click();
    expect(items()).toHaveLength(before);
  });

  it('shows a call whole, and on one line again', () => {
    render(error('ggplot'));
    const call = () => item('try_fetch').querySelector('.jp-RErrors-call')!;
    expect(call().textContent).toMatch(/ …$/);
    click(call());
    expect(call().textContent).toContain('\n');
    expect(items()).toHaveLength(12);
    click(call());
    expect(call().textContent).toMatch(/ …$/);
  });

  it('has the repeated calls in one line', () => {
    render(error('recursion'));
    const repeats = item('59 more calls of r()');
    click(repeats.querySelector('.jp-RErrors-repeats')!);
    expect(items()).toHaveLength(63);
  });

  it('says how many frames the kernel left out', () => {
    render(deep as unknown as IErrorData);
    expect(node.querySelector('.jp-RErrors-omitted')!.textContent).toBe(
      '… 102 frames omitted'
    );
    button('unfoldAll').click();
    expect(
      items().filter(line => !line.classList.contains('jp-mod-repeats'))
    ).toHaveLength(200);
  });
});

describe('the tree, with the keyboard', () => {
  it('is one stop for Tab, at the error', () => {
    render(error('rethrow'));
    const stops = items().filter(({ tabIndex }) => tabIndex === 0);
    expect(stops.map(({ textContent }) => textContent)).toEqual([
      expect.stringContaining('g()')
    ]);
  });

  it('moves, folds and unfolds', () => {
    render(error('rethrow'));
    items()[0].focus();
    press('ArrowDown');
    expect(focused()).toContain('try_fetch');
    press('ArrowRight');
    expect(items()).toHaveLength(5);
    expect(focused()).toContain('try_fetch');
    press('ArrowRight');
    expect(focused()).toContain('tryCatch');
    press('ArrowLeft');
    expect(focused()).toContain('try_fetch');
    press('ArrowLeft');
    expect(items()).toHaveLength(3);
    press('Enter');
    expect(item('try_fetch').classList).toContain('jp-mod-whole');
    press('End');
    expect(focused()).toContain('g()');
    press('ArrowDown');
    expect(focused()).toContain('g()');
    press('Home');
    expect(focused()).toContain('f()');
  });

  it('goes to the code with Space', () => {
    render(error('rethrow'));
    const clicked: (string | null)[] = [];
    node.addEventListener('click', event =>
      clicked.push((event.target as HTMLElement).textContent)
    );
    items()[0].focus();
    expect(press(' ').defaultPrevented).toBe(true);
    expect(clicked).toEqual([expect.stringMatching(/^In \[\d+\], line \d+$/)]);
    expect(items()).toHaveLength(3);
  });

  it('keeps the focus on the nearest line when its own is folded', () => {
    render(error('rethrow'));
    items()[2].focus();
    click(caret('f()'));
    expect(items()).toHaveLength(1);
    expect(focused()).toContain('f()');
  });

  it('takes its keys only, and only while it has the focus', () => {
    render(error('rethrow'));
    const heard: string[] = [];
    const listen = (event: KeyboardEvent) => heard.push(event.key);
    document.addEventListener('keydown', listen, true);
    items()[0].focus();
    expect(press('ArrowDown').defaultPrevented).toBe(true);
    press('Enter', { shiftKey: true });
    press('a');
    expect(heard).toEqual(['Enter', 'a']);
    (document.activeElement as HTMLElement).blur();
    press('ArrowDown');
    expect(heard).toEqual(['Enter', 'a', 'ArrowDown']);
    document.removeEventListener('keydown', listen, true);
  });
});

describe('the search', () => {
  const field = () =>
    node.querySelector<HTMLInputElement>('.jp-RErrors-field')!;
  const count = () => node.querySelector('.jp-RErrors-count')!.textContent;
  const type = (text: string) => {
    field().value = text;
    field().dispatchEvent(new Event('input', { bubbles: true }));
  };
  const start = (name: string) => {
    render(error(name));
    button('toggle').click();
    button('search').click();
  };

  it('is for long backtraces', () => {
    render(error('rethrow'));
    expect(button('search').hidden).toBe(true);
    render(error('ggplot'));
    expect(button('search').hidden).toBe(false);
    expect(field().hidden).toBe(true);
    button('search').click();
    expect(document.activeElement).toBe(field());
  });

  it('filters, counts and marks', () => {
    start('recursion');
    const total = error('recursion').frames.length;
    type('stop');
    expect(count()).toBe(`1 of ${total}`);
    expect(items()).toHaveLength(3);
    expect(node.querySelectorAll('.jp-mod-context')).toHaveLength(2);
    expect(node.querySelector('mark')!.textContent).toBe('stop');
    expect(button('unfoldAll').hidden).toBe(true);
    type('nothing has this');
    expect(count()).toBe(`0 of ${total}`);
    expect(items()).toHaveLength(0);
    type('');
    expect(count()).toBe('');
    expect(items()).toHaveLength(4);
  });

  it('closes with Escape, as it was', () => {
    start('ggplot');
    const before = items().map(({ textContent }) => textContent);
    type('trycatch');
    expect(press('Escape').defaultPrevented).toBe(true);
    expect(field().hidden).toBe(true);
    expect(document.activeElement).toBe(button('search'));
    expect(items().map(({ textContent }) => textContent)).toEqual(before);
    expect(button('unfoldAll').hidden).toBe(false);
  });

  it('keeps the frame that the user went to in view', () => {
    start('ggplot');
    type('tryCatchOne');
    press('ArrowDown');
    expect(focused()).toContain('tryCatchOne');
    press('Escape');
    expect(focused()).toContain('tryCatchOne');
    expect(node.querySelector('mark')).toBeNull();
    expect(items().length).toBeGreaterThan(12);
  });

  it('shows hidden frames, after going to one', () => {
    start('ggplot');
    const hidden = error('ggplot').frames.find(({ visible }) => !visible)!;
    type(hidden.call.split('(')[0]);
    const target = node.querySelector<HTMLElement>(
      '.jp-mod-hidden:not(.jp-mod-context)'
    )!;
    const { key } = target.dataset;
    target.focus();
    press('Escape');
    expect((document.activeElement as HTMLElement).dataset.key).toBe(key);
    expect(button('showHidden').title).toContain('Hide');
  });

  it('goes back to the field from the first line', () => {
    start('recursion');
    type('stop');
    press('Enter');
    press('Home');
    press('ArrowUp');
    expect(document.activeElement).toBe(field());
  });

  it('keeps what is typed from the notebook', () => {
    start('ggplot');
    const heard: string[] = [];
    const listen = (event: KeyboardEvent) => heard.push(event.key);
    document.addEventListener('keydown', listen, true);
    expect(press('d').defaultPrevented).toBe(false);
    press('D', { shiftKey: true });
    press('a', { ctrlKey: true });
    expect(heard).toEqual([]);
    press('s', { ctrlKey: true });
    expect(heard).toEqual(['s']);
    document.removeEventListener('keydown', listen, true);
  });
});
