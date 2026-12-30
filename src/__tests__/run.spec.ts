import { renderSpan } from '../render';
import { isCall, linkRunCode } from '../run';

describe('linkRunCode', () => {
  it('links the code to run, and nothing else', () => {
    const panel = document.createElement('div');
    panel.append(
      renderSpan({ text: 'pkg::f("<a>")', classes: ['run'] }),
      renderSpan({ text: 'click here', classes: ['run'] }),
      renderSpan({ text: 'g()', classes: ['code'] })
    );
    const before = panel.textContent;
    linkRunCode(panel);
    const links = panel.querySelectorAll('a');
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('href')).toBe('x-r-run:pkg::f("<a>")');
    expect(links[0].closest('code.jp-RErrors-run')).not.toBeNull();
    expect(panel.textContent).toBe(before);
  });
});

describe('a link with a text', () => {
  it('runs its code, not its text', () => {
    const panel = document.createElement('div');
    panel.append(
      renderSpan({ text: 'Create one', classes: ['run'], code: 'pkg::f("a")' }),
      renderSpan({ text: 'f()', classes: ['run'], code: 'pkg::f()' })
    );
    linkRunCode(panel);
    const links = Array.from(panel.querySelectorAll('a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      'x-r-run:pkg::f("a")',
      'x-r-run:pkg::f()'
    ]);
    expect(panel.textContent).toBe('Create onef()');
  });
});

describe('isCall', () => {
  it('tells calls from words', () => {
    for (const text of ['f()', 'a.b::c_d(1, "x")', 'a:::b()', 'f(\n1)']) {
      expect(isCall(text)).toBe(true);
    }
    for (const text of ['Go', 'click here', 'a - b()', 'pkg::f', '']) {
      expect(isCall(text)).toBe(false);
    }
  });
});
