import type { IOutputAreaModel, OutputArea } from '@jupyterlab/outputarea';
import type { IOutputModel } from '@jupyterlab/rendermime';
import type { IDisposable } from '@lumino/disposable';
import { DisposableDelegate } from '@lumino/disposable';
import type { Widget } from '@lumino/widgets';

import type { IErrorData } from './data';

/** The class of an output that a panel replaces, which the CSS hides. */
export const REPLACED_CLASS = 'jp-RErrors-replaced';

/**
 * Whether an output is the text of the error that `data` describes. The
 * kernel gives both the same name and message. Anything else that follows a
 * panel is kept, such as messages and warnings.
 *
 * Panels that come without an error output say so, and don't get here: the
 * error that follows one can have the same name and message.
 */
export function isErrorOutput(
  data: IErrorData,
  output: Pick<IOutputModel, 'type' | 'toJSON'> | undefined
): boolean {
  if (output?.type !== 'error') {
    return false;
  }
  const { ename, evalue } = output.toJSON();
  return ename === data.ename && evalue === data.evalue;
}

/**
 * The output area a widget is in, and the output of the area it is. By what
 * it has rather than its class, which the extension would need to share with
 * JupyterLab.
 */
function findOutput(widget: Widget): [OutputArea, Widget] | null {
  let output = widget;
  for (let area = widget.parent; area !== null; area = area.parent) {
    const { model, widgets } = area as unknown as Partial<OutputArea>;
    if (
      widgets?.includes(output) &&
      typeof (model as Partial<IOutputAreaModel> | undefined)?.get ===
        'function'
    ) {
      return [area as OutputArea, output];
    }
    output = area;
  }
  return null;
}

/**
 * Hides the text of the error that a panel shows, when it is the output that
 * follows the panel, now or once it arrives. Disposing the result shows it
 * again.
 */
export function replaceErrorOutput(
  panel: Widget,
  data: IErrorData
): IDisposable {
  const found = findOutput(panel);
  if (found === null) {
    return new DisposableDelegate(() => {});
  }
  const [area, output] = found;
  let replaced: Widget | undefined;

  const update = () => {
    const index = area.widgets.indexOf(output);
    const next =
      index >= 0 && isErrorOutput(data, area.model.get(index + 1))
        ? area.widgets[index + 1]
        : undefined;
    if (next !== replaced) {
      replaced?.removeClass(REPLACED_CLASS);
      next?.addClass(REPLACED_CLASS);
      replaced = next;
    }
  };

  area.model.changed.connect(update);
  update();
  return new DisposableDelegate(() => {
    area.model.changed.disconnect(update);
    replaced?.removeClass(REPLACED_CLASS);
  });
}
