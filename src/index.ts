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
import { renderError } from './render';
import { replaceErrorOutput } from './replace';

/**
 * Renders application/vnd.r-jupyter.error+json, in place of the error output
 * that follows it. Data of a version this extension does not know renders
 * nothing, and leaves the error output alone.
 */
class RenderedRError extends Widget implements IRenderMime.IRenderer {
  async renderModel(model: IRenderMime.IMimeModel): Promise<void> {
    const data = model.data[MIME_TYPE];
    // The error's text shows until there is a panel to replace it.
    this._data = null;
    this._replace();
    this.node.replaceChildren();
    if (isErrorData(data)) {
      this.node.appendChild(renderError(data));
      this._data = isStandalone(model.metadata) ? null : data;
      this._replace();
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

const rendererFactory: IRenderMime.IRendererFactory = {
  safe: true,
  mimeTypes: [MIME_TYPE],
  defaultRank: 50,
  createRenderer: () => new RenderedRError()
};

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

    rendermime.addFactory(rendererFactory);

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
