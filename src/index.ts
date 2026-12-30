import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import type { ISessionContext } from '@jupyterlab/apputils';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker } from '@jupyterlab/notebook';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';
import { IRenderMime } from '@jupyterlab/rendermime-interfaces';
import type { IDisposable } from '@lumino/disposable';
import type { Message } from '@lumino/messaging';
import { Widget } from '@lumino/widgets';

import { CapabilityAnnouncer } from './capabilities';
import { watch } from './comm';
import {
  COMM_TARGET,
  FORMATS,
  isErrorData,
  isStandalone,
  MIME_TYPE
} from './data';
import type { IErrorData } from './data';
import { linkPlaces } from './goto';
import { renderError, renderPlainText } from './render';
import { replaceErrorOutput } from './replace';
import { linkRunCode, RUN_PLUGIN } from './run';

/** The panel of an error, or null when it can't be drawn. */
function drawPanel(data: IErrorData, runLinks: boolean): HTMLElement | null {
  try {
    const panel = renderError(data);
    if (runLinks) {
      linkRunCode(panel);
    }
    return panel;
  } catch (reason) {
    console.warn(`${MIME_TYPE}: could not draw the panel`, reason);
    return null;
  }
}

/**
 * Renders application/vnd.r-jupyter.error+json, in place of the error output
 * that follows it. Data that this extension can't draw, as those of a version
 * it does not know, leave the error output alone, and show as the text that
 * comes with them, if any.
 */
class RenderedRError extends Widget implements IRenderMime.IRenderer {
  /** `runLinks` tells whether something handles links that run code. */
  constructor(
    private readonly _runLinks: () => boolean,
    private readonly _link: (source: Widget) => void
  ) {
    super();
  }

  async renderModel(model: IRenderMime.IMimeModel): Promise<void> {
    const data = model.data[MIME_TYPE];
    // The error's text shows until there is a panel to replace it.
    this._data = null;
    this._replace();
    this.node.replaceChildren();
    const panel = isErrorData(data) ? drawPanel(data, this._runLinks()) : null;
    if (isErrorData(data) && panel !== null) {
      this.node.appendChild(panel);
      this._data = isStandalone(model.metadata) ? null : data;
      this._replace();
      return;
    }
    // The kernel's own data have no text: the error output has it.
    const text = model.data['text/plain'];
    if (typeof text === 'string' && text !== '') {
      this.node.appendChild(renderPlainText(text));
    }
  }

  dispose(): void {
    this._replaced?.dispose();
    this._replaced = null;
    super.dispose();
  }

  protected onAfterAttach(msg: Message): void {
    super.onAfterAttach(msg);
    this._replace();
  }

  protected onBeforeDetach(msg: Message): void {
    this._replaced?.dispose();
    this._replaced = null;
    super.onBeforeDetach(msg);
  }

  /** Once rendered and in an output area, whichever comes last. */
  private _replace(): void {
    if (this.isAttached) {
      this._link(this);
    }
    this._replaced?.dispose();
    this._replaced =
      this._data !== null && this.isAttached
        ? replaceErrorOutput(this, this._data)
        : null;
  }

  /** The error whose text the panel replaces. */
  private _data: IErrorData | null = null;
  private _replaced: IDisposable | null = null;
}

const rendererFactory = (
  runLinks: () => boolean,
  link: (source: Widget) => void
): IRenderMime.IRendererFactory => ({
  safe: true,
  mimeTypes: [MIME_TYPE],
  defaultRank: 50,
  createRenderer: () => new RenderedRError(runLinks, link)
});

const plugin: JupyterFrontEndPlugin<void> = {
  id: '@r-jupyter/jupyterlab-errors:plugin',
  description: 'JupyterLab extension to display R errors and their backtraces',
  autoStart: true,
  requires: [IRenderMimeRegistry],
  optional: [INotebookTracker, IConsoleTracker],
  activate: (
    app: JupyterFrontEnd,
    rendermime: IRenderMimeRegistry,
    notebooks: INotebookTracker | null,
    consoles: IConsoleTracker | null
  ) => {
    console.log(
      'JupyterLab extension @r-jupyter/jupyterlab-errors is activated!'
    );

    rendermime.addFactory(
      rendererFactory(
        () => app.hasPlugin(RUN_PLUGIN),
        source => linkPlaces(app, notebooks, source)
      )
    );

    // R code, such as the jupyter package, can tell that errors show as
    // panels. The comm stays the handshake with the kernel.
    const announcer = new CapabilityAnnouncer({
      [COMM_TARGET]: { protocols: FORMATS }
    });
    const follow = (sessionContext: ISessionContext) => {
      watch(sessionContext);
      announcer.watch(sessionContext);
    };

    notebooks?.forEach(panel => follow(panel.sessionContext));
    notebooks?.widgetAdded.connect((_, panel) => follow(panel.sessionContext));
    consoles?.forEach(panel => follow(panel.sessionContext));
    consoles?.widgetAdded.connect((_, panel) => follow(panel.sessionContext));
  }
};

export default plugin;
