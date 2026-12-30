/**
 * Links that run code, through the extension jupyterlab-r-run: it handles their
 * clicks, and defines their URL in its PROTOCOL.md.
 */

/** The plugin that handles the links. */
export const RUN_PLUGIN = '@r-jupyter/jupyterlab-run:plugin';

/**
 * Whether a text is the call of a function, as `fun()` or `pkg::fun()`. The
 * data has only the text of `{.run [text](code)}`, which is not code.
 */
export function isCall(text: string): boolean {
  return /^([A-Za-z][\w.]*:::?)?[A-Za-z.][\w.]*\([^]*\)$/.test(text);
}

/** Makes links of the code that an error says to run, in its panel. */
export function linkRunCode(panel: HTMLElement): void {
  for (const code of Array.from(
    panel.querySelectorAll('code.jp-RErrors-run')
  )) {
    const text = code.textContent ?? '';
    if (isCall(text)) {
      const link = document.createElement('a');
      link.setAttribute('href', `x-r-run:${text}`);
      link.textContent = text;
      code.replaceChildren(link);
    }
  }
}
