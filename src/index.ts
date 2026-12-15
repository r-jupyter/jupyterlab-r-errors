import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { ISessionContext } from '@jupyterlab/apputils';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker } from '@jupyterlab/notebook';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';
import { IRenderMime } from '@jupyterlab/rendermime-interfaces';
import { Kernel } from '@jupyterlab/services';
import { Widget } from '@lumino/widgets';

import { COMM_TARGET, FORMATS, isErrorData, MIME_TYPE } from './data';
import { renderError } from './render';

/**
 * Renders application/vnd.r-jupyter.error+json. The CSS hides the error
 * output that follows a rendered panel; data of a version this extension
 * does not know renders nothing, and leaves the error output alone.
 */
class RenderedRError extends Widget implements IRenderMime.IRenderer {
  async renderModel(model: IRenderMime.IMimeModel): Promise<void> {
    const data = model.data[MIME_TYPE];
    this.node.replaceChildren();
    if (isErrorData(data)) {
      this.node.appendChild(renderError(data));
    }
  }
}

const rendererFactory: IRenderMime.IRendererFactory = {
  safe: true,
  mimeTypes: [MIME_TYPE],
  defaultRank: 50,
  createRenderer: () => new RenderedRError()
};

/**
 * Asks an R kernel for the data of its errors, over a comm to the
 * r-jupyter.errors target. A kernel without the target closes the comm,
 * and its errors show as text.
 */
async function openComm(kernel: Kernel.IKernelConnection): Promise<void> {
  const info = await kernel.info;
  if (info.language_info.name.toLowerCase() !== 'r') {
    return;
  }

  const comm = kernel.createComm(COMM_TARGET);
  comm.open({ version: Math.max(...FORMATS) });
}

/**
 * Opens the comm for the kernel of a notebook or console, and again after
 * each restart or change of kernel.
 */
function watch(sessionContext: ISessionContext): void {
  let restarting = false;
  let watched: Kernel.IKernelConnection | null = null;

  const onStatus = (
    kernel: Kernel.IKernelConnection,
    status: Kernel.Status
  ) => {
    if (status === 'restarting' || status === 'autorestarting') {
      restarting = true;
    } else if (status === 'idle' && restarting) {
      restarting = false;
      void openComm(kernel).catch(console.warn);
    }
  };

  const connect = () => {
    const kernel = sessionContext.session?.kernel ?? null;
    if (kernel === watched) {
      return;
    }
    watched?.statusChanged.disconnect(onStatus);
    watched = kernel;
    if (kernel) {
      kernel.statusChanged.connect(onStatus);
      void openComm(kernel).catch(console.warn);
    }
  };

  sessionContext.kernelChanged.connect(connect);
  void sessionContext.ready.then(connect);
}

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

    notebooks?.forEach(panel => watch(panel.sessionContext));
    notebooks?.widgetAdded.connect((_, panel) => watch(panel.sessionContext));
    consoles?.forEach(panel => watch(panel.sessionContext));
    consoles?.widgetAdded.connect((_, panel) => watch(panel.sessionContext));
  }
};

export default plugin;
