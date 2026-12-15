/**
 * The comm's lifecycle, with JupyterLab's session and kernel faked: one
 * comm a kernel, closed when the view leaves it.
 */

import { ISessionContext } from '@jupyterlab/apputils';
import { Kernel } from '@jupyterlab/services';

import { watch } from '../comm';
import { COMM_TARGET } from '../data';

class FakeSignal<T> {
  private slots: ((sender: unknown, args: T) => void)[] = [];
  connect(slot: (sender: unknown, args: T) => void): boolean {
    this.slots.push(slot);
    return true;
  }
  disconnect(slot: (sender: unknown, args: T) => void): boolean {
    this.slots = this.slots.filter(s => s !== slot);
    return true;
  }
  emit(sender: unknown, args: T): void {
    [...this.slots].forEach(slot => slot(sender, args));
  }
}

interface IFakeComm {
  opened: number;
  closed: number;
  isDisposed: boolean;
}

class FakeKernel {
  statusChanged = new FakeSignal<Kernel.Status>();
  isDisposed = false;
  comms: IFakeComm[] = [];
  private resolveInfo: (() => void) | null = null;
  info: Promise<unknown>;

  constructor(
    readonly language = 'R',
    deferred = false
  ) {
    this.info = this.makeInfo(deferred);
  }

  private makeInfo(deferred: boolean): Promise<unknown> {
    const info = { language_info: { name: this.language } };
    if (!deferred) {
      return Promise.resolve(info);
    }
    return new Promise(resolve => {
      this.resolveInfo = () => resolve(info);
    });
  }

  answerInfo(): void {
    this.resolveInfo?.();
  }

  createComm(target: string): unknown {
    expect(target).toBe(COMM_TARGET);
    const comm: IFakeComm = { opened: 0, closed: 0, isDisposed: false };
    this.comms.push(comm);
    return {
      get isDisposed() {
        return comm.isDisposed;
      },
      open: () => {
        comm.opened++;
      },
      close: () => {
        comm.closed++;
      }
    };
  }

  status(status: Kernel.Status): void {
    this.statusChanged.emit(this, status);
  }

  restart(): void {
    this.status('restarting');
    // A restart closes and disposes the kernel's comms.
    this.comms.forEach(comm => (comm.isDisposed = true));
    this.status('idle');
  }

  get open(): number {
    return this.comms.filter(c => c.opened > c.closed && !c.isDisposed).length;
  }
}

class FakeSessionContext {
  kernelChanged = new FakeSignal<unknown>();
  disposed = new FakeSignal<void>();
  isDisposed = false;
  session: { kernel: FakeKernel | null } | null = { kernel: null };
  ready: Promise<void>;

  constructor(kernel: FakeKernel | null) {
    this.session = { kernel };
    this.ready = Promise.resolve();
  }

  changeKernel(kernel: FakeKernel | null): void {
    this.session = { kernel };
    this.kernelChanged.emit(this, {});
  }

  dispose(): void {
    this.isDisposed = true;
    this.disposed.emit(this, undefined);
  }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

const start = async (kernel: FakeKernel | null) => {
  const context = new FakeSessionContext(kernel);
  watch(context as unknown as ISessionContext);
  await settle();
  return context;
};

describe('watch', () => {
  it('opens one comm with an R kernel, none with others', async () => {
    const r = new FakeKernel();
    await start(r);
    expect(r.open).toBe(1);

    const python = new FakeKernel('python');
    await start(python);
    expect(python.comms).toHaveLength(0);
  });

  it('closes the comm when the view is closed, with the kernel running', async () => {
    const kernel = new FakeKernel();
    const context = await start(kernel);

    context.dispose();
    expect(kernel.comms[0].closed).toBe(1);
    expect(kernel.open).toBe(0);

    kernel.restart();
    await settle();
    expect(kernel.comms).toHaveLength(1);
  });

  it('closes the comm with the old kernel when the view changes kernel', async () => {
    const old = new FakeKernel();
    const context = await start(old);
    const next = new FakeKernel();

    context.changeKernel(next);
    await settle();
    expect(old.open).toBe(0);
    expect(next.open).toBe(1);
  });

  it('opens the comm again after a restart, once', async () => {
    const kernel = new FakeKernel();
    await start(kernel);

    kernel.restart();
    await settle();
    expect(kernel.comms).toHaveLength(2);
    expect(kernel.open).toBe(1);
  });

  it('opens one comm when the kernel changes during a restart', async () => {
    const old = new FakeKernel();
    const context = await start(old);
    const next = new FakeKernel();

    old.status('restarting');
    context.changeKernel(next);
    await settle();
    next.status('idle');
    await settle();
    expect(next.comms).toHaveLength(1);
    expect(old.comms).toHaveLength(1);
  });

  it('opens no comm for a kernel the view left before it answered', async () => {
    const slow = new FakeKernel('R', true);
    const context = await start(slow);
    const next = new FakeKernel();

    context.changeKernel(next);
    slow.answerInfo();
    await settle();
    expect(slow.comms).toHaveLength(0);
    expect(next.open).toBe(1);

    const last = new FakeKernel('R', true);
    const closing = await start(last);
    closing.dispose();
    last.answerInfo();
    await settle();
    expect(last.comms).toHaveLength(0);
  });
});
