import { ISessionContext } from '@jupyterlab/apputils';
import { Kernel } from '@jupyterlab/services';

import { COMM_TARGET, FORMATS } from './data';

/**
 * Asks the R kernel of a notebook or console for the data of its errors,
 * over a comm to the r-jupyter.errors target, for as long as the view is
 * open. The kernel sends the data while any such comm is open: the comm is
 * closed when the view changes kernel or is closed, and opened again after
 * a restart, which closes the kernel's comms. A kernel without the target
 * closes the comm, and its errors show as text.
 */
export function watch(sessionContext: ISessionContext): void {
  let kernel: Kernel.IKernelConnection | null = null;
  let comm: Kernel.IComm | null = null;
  let restarting = false;
  // Each open or close invalidates the opens still waiting for the
  // kernel's info.
  let generation = 0;

  const close = () => {
    generation++;
    const open = comm;
    comm = null;
    if (open && !open.isDisposed && kernel && !kernel.isDisposed) {
      try {
        open.close();
      } catch (reason) {
        console.warn(reason);
      }
    }
  };

  const open = async () => {
    const current = kernel;
    const ticket = ++generation;
    if (!current) {
      return;
    }
    const info = await current.info;
    if (ticket !== generation || current !== kernel || current.isDisposed) {
      return;
    }
    if (info.language_info.name.toLowerCase() !== 'r') {
      return;
    }
    comm = current.createComm(COMM_TARGET);
    comm.open({ version: Math.max(...FORMATS) });
  };

  const onStatus = (_: Kernel.IKernelConnection, status: Kernel.Status) => {
    if (status === 'restarting' || status === 'autorestarting') {
      // The restart closes the kernel's comms.
      restarting = true;
      generation++;
      comm = null;
    } else if (status === 'idle' && restarting) {
      restarting = false;
      void open().catch(console.warn);
    }
  };

  const detach = () => {
    close();
    kernel?.statusChanged.disconnect(onStatus);
    kernel = null;
    restarting = false;
  };

  const connect = () => {
    const next = sessionContext.session?.kernel ?? null;
    if (next === kernel) {
      return;
    }
    detach();
    kernel = next;
    if (kernel) {
      kernel.statusChanged.connect(onStatus);
      void open().catch(console.warn);
    }
  };

  sessionContext.kernelChanged.connect(connect);
  sessionContext.disposed.connect(() => {
    sessionContext.kernelChanged.disconnect(connect);
    detach();
  });
  void sessionContext.ready.then(() => {
    if (!sessionContext.isDisposed) {
      connect();
    }
  });
}
