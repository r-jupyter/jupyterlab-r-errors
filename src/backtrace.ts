/**
 * The backtrace of a panel: a strip at first, which opens a tree of the frames
 * that can be resized. Only the way to the error is open in the tree at first.
 */

import type { IErrorData } from './data';
import { element } from './dom';
import type { Icon } from './icons';
import { icon } from './icons';
import { frameLabel, locationNode } from './labels';
import type { IFound } from './search';
import { SEARCH_FROM, search, searchWords, splitWords } from './search';
import type { ILine, INode } from './tree';
import {
  allNodes,
  buildTree,
  hiddenFrames,
  lines,
  openAtFirst,
  openPath
} from './tree';

/** The depth after which the indentation stops growing. */
const MAX_INDENT = 10;

/** The share of the panel that the backtrace takes, in percent. */
const SHARE = { default: 50, min: 20, max: 80, step: 5 };

/** The share last chosen: the next backtrace to open takes it too. */
let lastShare = SHARE.default;

function plural(n: number, one: string): string {
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}

function button(name: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', `jp-RErrors-button jp-RErrors-${name}`);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** What a button shows, and says in its tooltip and to screen readers. */
function setButton(node: HTMLButtonElement, name: Icon, label: string): void {
  node.replaceChildren(icon(name));
  node.title = label;
  node.setAttribute('aria-label', label);
}

/** A text, in which the words of a search are marked. */
function marked(node: HTMLElement, text: string, words: string[]): void {
  splitWords(text, words).forEach((part, i) =>
    node.append(i % 2 ? element('mark', 'jp-RErrors-found', part) : part)
  );
}

/** A search under way. */
interface ISearch extends IFound {
  words: string[];
  /** What is open in what it finds: all of it, at first. */
  open: Set<string>;
  /** The line that Tab went to before the search. */
  before: string | null;
  /** The line that the user went to, to come back to. */
  visited: string | null;
}

class Backtrace {
  constructor(private readonly _data: IErrorData) {
    this.node = element('div', 'jp-RErrors-side');
    this._backtrace = element('div', 'jp-RErrors-backtrace');
    this._toggle = button('toggle', () => this._show(this._backtrace.hidden));
    this._splitter = this._createSplitter();
    const header = element('div', 'jp-RErrors-backtraceHeader');
    this._unfoldAll = button('unfoldAll', () => {
      this._open = new Set(allNodes(this._tree).map(node => node.key));
      this._draw();
      this._foldBack.focus();
    });
    setButton(this._unfoldAll, 'unfoldAll', 'Unfold all');
    this._foldBack = button('foldBack', () => {
      this._open = openAtFirst(this._tree);
      this._draw();
      this._unfoldAll.focus();
    });
    setButton(this._foldBack, 'foldBack', 'Fold to the error');
    this._showHidden = button('showHidden', () => {
      this._hidden = !this._hidden;
      this._tree = buildTree(this._data.frames, this._hidden);
      // What the user opened stays so, and the way to the error is seen.
      openAtFirst(this._tree).forEach(key => this._open.add(key));
      this._draw();
    });
    this._searchButton = button('search', () =>
      this._field.hidden ? this._openSearch() : this._closeSearch()
    );
    this._searchButton.hidden = _data.frames.length < SEARCH_FROM;
    this._field = this._createField();
    this._count = element('span', 'jp-RErrors-count');
    this._count.setAttribute('role', 'status');
    this._showField(false);
    header.append(
      element('span', undefined, 'Backtrace'),
      this._searchButton,
      this._field,
      this._count,
      this._unfoldAll,
      this._foldBack,
      this._showHidden
    );

    this._list = element('ul', 'jp-RErrors-frames');
    this._list.setAttribute('role', 'tree');
    this._list.setAttribute('aria-label', 'Backtrace');
    this._list.addEventListener('click', event => this._onClick(event));
    this.node.addEventListener('focusin', event => this._onFocus(event));

    this._tree = buildTree(_data.frames);
    this._open = openAtFirst(this._tree);
    this._backtrace.append(header, this._list);
    const omitted = _data.frames_omitted ?? 0;
    if (omitted > 0) {
      this._backtrace.append(
        element(
          'div',
          'jp-RErrors-omitted',
          `… ${plural(omitted, 'frame')} omitted`
        )
      );
    }
    this._draw();
    // The button stays where it is, at the edge: a second click undoes the
    // first.
    this.node.append(this._splitter, this._backtrace, this._toggle);
    this._show(false);
  }

  readonly node: HTMLElement;

  /** Opens the backtrace, or leaves its strip only. */
  private _show(open: boolean): void {
    this._backtrace.hidden = !open;
    this._splitter.hidden = !open;
    this.node.classList.toggle('jp-mod-open', open);
    const { frames, frames_omitted } = this._data;
    const count = plural(frames.length + (frames_omitted ?? 0), 'frame');
    setButton(
      this._toggle,
      open ? 'minimize' : 'show',
      open ? 'Minimize the backtrace' : `Show the backtrace (${count})`
    );
    this._toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      this._resize(lastShare);
    }
  }

  private _resize(share: number): void {
    this._share = Math.min(SHARE.max, Math.max(SHARE.min, share));
    lastShare = this._share;
    this.node.style.setProperty('--jp-rerrors-share', `${this._share}%`);
    this._splitter.setAttribute(
      'aria-valuenow',
      String(Math.round(this._share))
    );
  }

  /** The border of the backtrace, which resizes it. */
  private _createSplitter(): HTMLElement {
    const node = element('div', 'jp-RErrors-splitter');
    node.tabIndex = 0;
    node.title = 'Drag to resize, double-click to reset';
    node.setAttribute('role', 'separator');
    node.setAttribute('aria-orientation', 'vertical');
    node.setAttribute('aria-label', 'Width of the backtrace');
    node.setAttribute('aria-valuemin', String(SHARE.min));
    node.setAttribute('aria-valuemax', String(SHARE.max));

    node.addEventListener('pointerdown', event => {
      if (event.button !== 0) {
        return;
      }
      // Not a selection of text.
      event.preventDefault();
      const { clientX } = event;
      const share = this._share;
      // What the shares are of: the panel, without its padding.
      const total = (100 * this.node.getBoundingClientRect().width) / share;
      const move = (to: PointerEvent) =>
        this._resize(share + (100 * (clientX - to.clientX)) / total);
      const stop = () => {
        node.removeEventListener('pointermove', move);
        node.removeEventListener('lostpointercapture', stop);
      };
      node.addEventListener('pointermove', move);
      // Comes when the button is released, or the drag is interrupted.
      node.addEventListener('lostpointercapture', stop);
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener('dblclick', () => this._resize(SHARE.default));
    return node;
  }

  private _createField(): HTMLInputElement {
    const node = element('input', 'jp-RErrors-field');
    node.type = 'text';
    node.placeholder = 'Function, package or file';
    node.spellcheck = false;
    node.autocomplete = 'off';
    node.setAttribute('role', 'searchbox');
    node.setAttribute('aria-label', 'Search the frames');
    node.addEventListener('input', () => this._find());
    return node;
  }

  private _showField(show: boolean): void {
    this._field.hidden = !show;
    this._count.hidden = !show;
    this._searchButton.setAttribute('aria-expanded', String(show));
    setButton(
      this._searchButton,
      'search',
      show ? 'Close the search' : 'Search the frames'
    );
  }

  private _openSearch(): void {
    this._showField(true);
    this._field.focus();
  }

  /** Shows what matches the field, or everything when it is empty. */
  private _find(): void {
    const before = this._search ? this._search.before : this._current;
    const words = searchWords(this._field.value);
    if (words.length) {
      const found = search(this._data.frames, words);
      this._search = {
        ...found,
        words,
        open: new Set(found.keep),
        before,
        visited: null
      };
      this._current = found.matches.values().next().value ?? null;
      this._count.textContent = `${found.matches.size} of ${this._data.frames.length}`;
    } else {
      this._search = null;
      this._current = before;
      this._count.textContent = '';
    }
    this._draw();
  }

  /**
   * Goes back to the whole tree. The frame the user went to stays in view,
   * with the way to it open: a search is also a way to go somewhere.
   */
  private _closeSearch(): void {
    const inTree = this._list.contains(document.activeElement);
    const visited = this._search?.visited ?? null;
    if (this._search) {
      const { before, tree } = this._search;
      this._search = null;
      this._current = visited ?? before;
      const frame = allNodes(tree).find(({ key }) => key === visited)?.frame;
      if (frame && !frame.visible && !this._hidden) {
        this._hidden = true;
        this._tree = buildTree(this._data.frames, true);
        openAtFirst(this._tree).forEach(key => this._open.add(key));
      }
      const node = allNodes(this._tree).find(({ key }) => key === visited);
      if (node) {
        openPath(node, this._open);
      }
    }
    this._field.value = '';
    this._count.textContent = '';
    this._showField(false);
    this._draw();
    if (!inTree) {
      this._searchButton.focus();
    }
  }

  private _draw(): void {
    const tree = this._search?.tree ?? this._tree;
    const focused = this._list.contains(document.activeElement);
    this._lines = this._search
      ? lines(tree, this._search.open, this._search.keep)
      : lines(tree, this._open);
    // The line that Tab goes to: the same one, or the nearest that shows.
    let node = allNodes(tree).find(({ key }) => key === this._current);
    while (node && !this._lines.some(line => line.node === node)) {
      node = node.parent ?? undefined;
    }
    const current =
      node ??
      this._lines.filter(line => line.node.frame?.error).pop()?.node ??
      this._lines[0]?.node;
    this._current = current?.key ?? null;
    this._list.replaceChildren(...this._lines.map(line => this._item(line)));
    if (focused) {
      this._focus(this._current);
    }

    if (this._search) {
      // These are about the whole tree.
      this._unfoldAll.hidden = true;
      this._foldBack.hidden = true;
      this._showHidden.hidden = true;
      return;
    }
    const parents = allNodes(this._tree).filter(({ children }) =>
      Boolean(children.length)
    );
    const first = openAtFirst(this._tree);
    this._unfoldAll.hidden = parents.every(({ key }) => this._open.has(key));
    this._foldBack.hidden = parents.every(
      ({ key }) => this._open.has(key) === first.has(key)
    );
    const hidden = hiddenFrames(this._data.frames);
    this._showHidden.hidden = hidden === 0;
    setButton(
      this._showHidden,
      this._hidden ? 'eye' : 'eyeOff',
      `${this._hidden ? 'Hide' : 'Show'} ${plural(hidden, 'hidden frame')}`
    );
  }

  private _item(line: ILine): HTMLElement {
    const { node, depth, open } = line;
    const { frame } = node;
    const item = element('li', 'jp-RErrors-frame');
    item.dataset.key = node.key;
    item.tabIndex = node.key === this._current ? 0 : -1;
    item.setAttribute('role', 'treeitem');
    item.setAttribute('aria-level', String(depth + 1));
    item.setAttribute('aria-posinset', String(line.position));
    item.setAttribute('aria-setsize', String(line.siblings));
    if (open !== null) {
      item.setAttribute('aria-expanded', String(open));
    }
    item.style.setProperty(
      '--jp-rerrors-depth',
      String(Math.min(depth, MAX_INDENT))
    );
    const caret = element('span', 'jp-RErrors-caret');
    if (open !== null) {
      caret.appendChild(icon('caret'));
    }
    item.appendChild(caret);

    if (!frame) {
      item.classList.add('jp-mod-repeats');
      const calls = node.children.length;
      item.appendChild(
        element(
          'span',
          'jp-RErrors-repeats',
          `${calls} more calls of ${node.repeats}`
        )
      );
      return item;
    }

    item.classList.toggle('jp-mod-error', frame.error);
    item.classList.toggle('jp-mod-hidden', !frame.visible);
    const words = this._search?.words ?? [];
    item.classList.toggle(
      'jp-mod-context',
      Boolean(this._search && !this._search.matches.has(node.key))
    );
    // One line per frame, until it is asked for whole: the kernel sends calls
    // whole, on several lines when R deparses them so.
    const label = frameLabel(frame);
    const whole = this._whole.has(node.key);
    item.classList.toggle('jp-mod-whole', whole);
    const [first, ...rest] = label.split('\n');
    const call = element('code', 'jp-RErrors-call');
    marked(
      call,
      whole || !rest.length ? label : `${first.replace(/\s+$/, '')} …`,
      words
    );
    if (!whole) {
      call.title = label;
    }
    item.appendChild(call);
    if (open === false) {
      item.appendChild(
        element('span', 'jp-RErrors-size', plural(node.size, 'frame'))
      );
    }
    const place = locationNode(frame.location);
    if (place) {
      const where = place.textContent ?? '';
      place.textContent = '';
      marked(place, where, words);
      item.appendChild(place);
    }
    return item;
  }

  /** The line of an event. */
  private _lineAt(target: EventTarget | null): ILine | undefined {
    const item =
      target instanceof Element
        ? target.closest<HTMLElement>('.jp-RErrors-frame')
        : null;
    return this._lines.find(line => line.node.key === item?.dataset.key);
  }

  private _onClick(event: MouseEvent): void {
    const line = this._lineAt(event.target);
    if (!line || !(event.target instanceof Element)) {
      return;
    }
    const { node } = line;
    // Selecting the text of a call, to copy it, isn't a click on it.
    if (!(window.getSelection()?.isCollapsed ?? true)) {
      return;
    }
    if (event.target.closest('.jp-RErrors-call')) {
      this._current = node.key;
      this._toggleWhole(node);
    } else if (
      event.target.closest(
        '.jp-RErrors-caret, .jp-RErrors-size, .jp-RErrors-repeats'
      )
    ) {
      this._current = node.key;
      this._setOpen(node, !line.open, event.altKey);
    }
  }

  private _setOpen(node: INode, open: boolean, below = false): void {
    const all = this._search?.open ?? this._open;
    for (const { key } of below ? allNodes([node]) : [node]) {
      if (open) {
        all.add(key);
      } else {
        all.delete(key);
      }
    }
    this._draw();
  }

  private _toggleWhole(node: INode): void {
    if (!this._whole.delete(node.key)) {
      this._whole.add(node.key);
    }
    this._draw();
  }

  /** Moves the focus to a line. */
  private _focus(key: string | null): void {
    const item = Array.from(this._list.children).find(
      child => (child as HTMLElement).dataset.key === key
    ) as HTMLElement | undefined;
    item?.focus({ preventScroll: false });
  }

  /**
   * Follows the focus, and takes the keys of the backtrace while it is there. The
   * notebook listens to keys from the document, before they come to outputs:
   * these are taken on the window, before that. Others are the notebook's.
   */
  private _onFocus(event: FocusEvent): void {
    const line = this._lineAt(event.target);
    if (line) {
      this._current = line.node.key;
      if (this._search) {
        this._search.visited = this._current;
      }
      for (const item of Array.from(this._list.children) as HTMLElement[]) {
        item.tabIndex = item.dataset.key === this._current ? 0 : -1;
      }
    }
    // Once, even if it is there already.
    window.addEventListener('keydown', this._onKey, true);
  }

  private readonly _onKey = (event: KeyboardEvent): void => {
    const active = document.activeElement;
    if (!active || !this.node.contains(active)) {
      window.removeEventListener('keydown', this._onKey, true);
      return;
    }
    if (active === this._field) {
      this._onFieldKey(event);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const keys = this._list.contains(active)
      ? this._treeKeys()
      : active === this._splitter
        ? {
            ArrowLeft: () => this._resize(this._share + SHARE.step),
            ArrowRight: () => this._resize(this._share - SHARE.step)
          }
        : active instanceof HTMLButtonElement
          ? { Enter: () => active.click(), ' ': () => active.click() }
          : {};
    const action = Object.entries(keys).find(([key]) => key === event.key);
    if (action) {
      event.preventDefault();
      event.stopImmediatePropagation();
      action[1]();
    }
  };

  /**
   * The field has what is typed in it, which would be shortcuts of the notebook:
   * "dd" deletes the cell. Others with Ctrl or Cmd are the notebook's, but
   * those that edit text.
   */
  private _onFieldKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && !/^[acvxyz]$/i.test(event.key)) {
      return;
    }
    event.stopImmediatePropagation();
    if (event.isComposing) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this._closeSearch();
    } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
      event.preventDefault();
      this._focus(this._current);
    }
  }

  private _treeKeys(): Record<string, () => void> {
    const index = this._lines.findIndex(
      line => line.node.key === this._current
    );
    const line = this._lines[index];
    if (!line) {
      return {};
    }
    const { node, open } = line;
    const go = (to: ILine | undefined) => this._focus(to?.node.key ?? null);
    return {
      ArrowDown: () => go(this._lines[index + 1]),
      ArrowUp: () => {
        if (index === 0 && !this._field.hidden) {
          this._field.focus();
        } else {
          go(this._lines[index - 1]);
        }
      },
      Home: () => go(this._lines[0]),
      End: () => go(this._lines[this._lines.length - 1]),
      ArrowRight: () => {
        if (open === false) {
          this._setOpen(node, true);
        } else if (open) {
          go(this._lines[index + 1]);
        }
      },
      ArrowLeft: () => {
        if (open) {
          this._setOpen(node, false);
        } else if (node.parent) {
          this._focus(node.parent.key);
        }
      },
      // To the code, where the places are links (src/goto.ts).
      ' ': () =>
        this._list
          .querySelector<HTMLElement>(
            `[data-key="${node.key}"] > .jp-RErrors-location`
          )
          ?.click(),
      ...(this._field.hidden ? {} : { Escape: () => this._closeSearch() }),
      Enter: () => {
        if (node.frame) {
          this._toggleWhole(node);
        } else {
          this._setOpen(node, !open);
        }
      }
    };
  }

  private _tree: INode[];
  private _open: Set<string>;
  private _lines: ILine[] = [];
  /** The line that has the focus, or gets it from Tab. */
  private _current: string | null = null;
  /** The calls that show whole. */
  private readonly _whole = new Set<string>();
  private _hidden = false;
  private _search: ISearch | null = null;
  private readonly _searchButton: HTMLButtonElement;
  private readonly _field: HTMLInputElement;
  private readonly _count: HTMLElement;
  private _share = SHARE.default;
  private readonly _backtrace: HTMLElement;
  private readonly _toggle: HTMLButtonElement;
  private readonly _splitter: HTMLElement;
  private readonly _list: HTMLUListElement;
  private readonly _unfoldAll: HTMLButtonElement;
  private readonly _foldBack: HTMLButtonElement;
  private readonly _showHidden: HTMLButtonElement;
}

/** The backtrace of an error, which has frames, minimized. */
export function renderBacktrace(data: IErrorData): HTMLElement {
  return new Backtrace(data).node;
}
