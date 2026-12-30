/**
 * The icons of the backtrace, drawn with the colour of the text around them.
 */

const PATHS = {
  /** Points right, and down when the frame is open (style/base.css). */
  caret: '<path d="M6 4l4 4-4 4z" fill="currentColor"/>',
  unfoldAll: '<path d="M4.5 6L8 2.5 11.5 6M4.5 10L8 13.5l3.5-3.5"/>',
  foldBack: '<path d="M4.5 2.5L8 6l3.5-3.5M4.5 13.5L8 10l3.5 3.5"/>',
  search: '<circle cx="7" cy="7" r="4"/><path d="M10 10l3.5 3.5"/>',
  show: '<path d="M10 3.5L5.5 8l4.5 4.5"/>',
  minimize: '<path d="M6 3.5L10.5 8 6 12.5"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  eyeOff:
    '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M3 13.5l10-11"/>'
};

export type Icon = keyof typeof PATHS;

/** An icon. It says nothing to screen readers: what it is on has a label. */
export function icon(name: Icon): HTMLElement {
  const node = document.createElement('span');
  node.className = 'jp-RErrors-icon';
  node.dataset.icon = name;
  node.setAttribute('aria-hidden', 'true');
  // Constant: nothing of the error's data is in it.
  node.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return node;
}
