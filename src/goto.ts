/**
 * Places in the panel lead to the code: a cell of the notebook, or a file.
 */

import type { JupyterFrontEnd } from '@jupyterlab/application';
import { PageConfig } from '@jupyterlab/coreutils';
import type { INotebookTracker, NotebookPanel } from '@jupyterlab/notebook';
import { NotebookActions } from '@jupyterlab/notebook';
import type { Widget } from '@lumino/widgets';

import type { ILocation } from './data';
import { element } from './dom';
import { findCell, serverPath } from './places';

/** The class of the panel's root when its places are links. */
export const LINKS_CLASS = 'jp-mod-links';

type Cell = NotebookPanel['content']['widgets'][number];
type Editor = NonNullable<Cell['editor']>;

/** The place that a node of the panel shows (src/render.ts). */
function placeOf(node: HTMLElement): ILocation | null {
  const { cell, file, line, column } = node.dataset;
  if (line === undefined || (cell === undefined && file === undefined)) {
    return null;
  }
  return {
    ...(cell === undefined ? { file } : { cell: Number(cell) }),
    line: Number(line),
    column: Number(column)
  };
}

/** Puts the cursor at a place, and shows for a moment which line it is. */
function showLine(editor: Editor, { line, column }: ILocation): void {
  const last = editor.lineCount - 1;
  const at = Math.max(0, Math.min(line - 1, last));
  const length = editor.getLine(at)?.length ?? 0;
  const position = {
    line: at,
    column: Math.max(0, Math.min(column - 1, length))
  };
  editor.focus();
  editor.setCursorPosition(position);
  editor.revealPosition(position);
  requestAnimationFrame(() => {
    const node = editor.host.querySelectorAll('.cm-line');
    const { top } = editor.getCoordinateForPosition(position) ?? {};
    // By where it is: the editor draws only the lines in view.
    const shown = Array.from(node).find(item => {
      const box = item.getBoundingClientRect();
      return top !== undefined && box.top <= top + 2 && top + 2 < box.bottom;
    });
    shown?.animate?.([{ backgroundColor: 'rgb(255 179 0 / 45%)' }, {}], {
      duration: 1500,
      easing: 'ease-in'
    });
  });
}

async function goToCell(
  panel: NotebookPanel,
  source: Widget,
  place: ILocation
): Promise<string | null> {
  const notebook = panel.content;
  const { widgets } = notebook;
  const index = findCell(
    widgets.map(({ model }) =>
      model.type === 'code'
        ? ((model as unknown as { executionCount: number | null })
            .executionCount ?? null)
        : null
    ),
    place.cell!,
    widgets.findIndex(({ node }) => node.contains(source.node))
  );
  const cell = widgets[index];
  if (!cell) {
    return 'no longer in the notebook';
  }
  if (cell.isHidden) {
    NotebookActions.expandParent(cell, notebook);
  }
  cell.inputHidden = false;
  notebook.deselectAll();
  notebook.activeCellIndex = index;
  // A cell far from view has no editor until it is there.
  await notebook.scrollToCell(cell, 'smart');
  await cell.ready;
  if (!cell.editor) {
    return null;
  }
  notebook.mode = 'edit';
  showLine(cell.editor, place);
  return (cell.model as unknown as { isDirty?: boolean }).isDirty
    ? 'edited since it ran'
    : null;
}

async function goToFile(
  app: JupyterFrontEnd,
  folder: string,
  place: ILocation
): Promise<string | null> {
  const path = serverPath(
    place.file!,
    folder,
    PageConfig.getOption('serverRoot')
  );
  if (path === null) {
    return 'not in the file browser';
  }
  try {
    await app.serviceManager.contents.get(path, { content: false });
  } catch {
    return 'not found';
  }
  const widget = (await app.commands.execute('docmanager:open', {
    path,
    factory: 'Editor'
  })) as
    | {
        context?: { ready: Promise<void> };
        content?: { editor?: Editor };
      }
    | undefined;
  await widget?.context?.ready;
  if (widget?.content?.editor) {
    showLine(widget.content.editor, place);
  }
  return null;
}

/**
 * Makes links of the places in a panel, which is in a notebook. Returns
 * whether it is in one.
 */
export function linkPlaces(
  app: JupyterFrontEnd,
  notebooks: INotebookTracker | null,
  source: Widget
): boolean {
  const panel = notebooks?.find(({ node }) => node.contains(source.node));
  const root = source.node.firstElementChild;
  if (!panel || !(root instanceof HTMLElement)) {
    return false;
  }
  if (root.classList.contains(LINKS_CLASS)) {
    return true;
  }
  root.classList.add(LINKS_CLASS);
  const go = async (node: HTMLElement): Promise<void> => {
    const place = placeOf(node);
    if (!place) {
      return;
    }
    const slash = panel.context.path.lastIndexOf('/');
    // Drives, such as "RTC:", aren't for R.
    const folder = panel.context.path.slice(0, Math.max(0, slash));
    const problem =
      place.cell !== undefined
        ? await goToCell(panel, source, place)
        : await goToFile(app, folder.replace(/^[^/:]+:/, ''), place);
    node.querySelector('.jp-RErrors-problem')?.remove();
    if (problem) {
      node.append(element('span', 'jp-RErrors-problem', ` (${problem})`));
    }
  };
  // On the root: the tree draws its lines again.
  root.addEventListener('click', event => {
    const node =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('.jp-RErrors-location')
        : null;
    // Selecting the text, to copy it, isn't a click on it.
    if (node && (window.getSelection()?.isCollapsed ?? true)) {
      void go(node).catch(console.warn);
    }
  });
  // In the tree, a key of the line does it (src/backtrace.ts).
  for (const node of Array.from(
    root.querySelectorAll<HTMLElement>(
      '.jp-RErrors-message .jp-RErrors-location'
    )
  )) {
    node.tabIndex = 0;
    node.setAttribute('role', 'link');
    // The notebook listens to keys from the document: before it.
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.key === 'Enter' || event.key === ' ') &&
        !(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        node.click();
      }
    };
    node.addEventListener('focus', () =>
      window.addEventListener('keydown', onKey, true)
    );
    node.addEventListener('blur', () =>
      window.removeEventListener('keydown', onKey, true)
    );
  }
  return true;
}
