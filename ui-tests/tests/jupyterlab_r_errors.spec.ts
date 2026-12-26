import { expect, test } from '@jupyterlab/galata';

/**
 * Don't load JupyterLab webpage before running the tests.
 * This is required to ensure we capture all log messages.
 */
test.use({ autoGoto: false });

test('should emit an activation console message', async ({ page }) => {
  const logs: string[] = [];

  page.on('console', message => {
    logs.push(message.text());
  });

  await page.goto();

  expect(
    logs.filter(
      s =>
        s === 'JupyterLab extension @r-jupyter/jupyterlab-errors is activated!'
    )
  ).toHaveLength(1);
});

test('tells the kernel of a notebook opened later that it shows errors', async ({
  page
}) => {
  const announced: string[] = [];
  page.on('websocket', socket => {
    socket.on('framesent', ({ payload }) => {
      const message = payload.toString();
      if (
        message.includes('"r-jupyter.frontend-capabilities"') &&
        message.includes('"r-jupyter.errors"')
      ) {
        announced.push(message);
      }
    });
  });

  await page.goto();
  await page.notebook.createNew('errors.ipynb');
  await expect.poll(() => announced.length).toBe(1);
});

/**
 * The kernel that runs the cells: Python, which publishes the data of
 * docs/design.md itself, or, with ERRORS_KERNEL=xr, R with xeus-r and
 * jupyter.errors.
 */
const KERNEL = process.env.ERRORS_KERNEL ?? 'python3';

const PYTHON_SETUP = `
import sys
from IPython.display import display

def panel(ename, evalue, version=1, **metadata):
    condition = {"class": [], "call": None, "location": None,
                 "message": [{"text": evalue}], "bullets": [], "footer": []}
    data = {"application/vnd.r-jupyter.error+json": {
        "version": version, "ename": ename, "evalue": evalue,
        "conditions": [condition], "frames": [], "frames_omitted": 0,
    }}
    if metadata.get("standalone"):
        data["text/plain"] = "Error as text: " + evalue
    display(data, metadata={"application/vnd.r-jupyter.error+json": metadata}, raw=True)
`;

/** Cells, by what they do, and the text of the outputs they should show. */
const CELLS =
  KERNEL === 'xr'
    ? {
        setup: 'library(jupyter.errors)',
        message:
          'tryCatch(stop("caught"), error = show_error)\nmessage("after")',
        uncaught: 'stop("uncaught")',
        both: 'tryCatch(stop("caught"), error = show_error)\nstop("uncaught")',
        another:
          'options(xeusr.error_data = FALSE)\ntryCatch(stop("caught"), error = show_error)\nstop("another")',
        same: 'tryCatch(stop("twice"), error = show_error)\nstop("twice")'
      }
    : {
        setup: PYTHON_SETUP,
        message:
          'panel("E", "caught", standalone=True)\nprint("after", file=sys.stderr)',
        uncaught:
          'panel("ValueError", "uncaught")\nraise ValueError("uncaught")',
        both: 'panel("E", "caught", standalone=True)\npanel("ValueError", "uncaught")\nraise ValueError("uncaught")',
        another:
          'panel("E", "caught", standalone=True)\nraise ValueError("another")',
        same: 'panel("ValueError", "twice", standalone=True)\nraise ValueError("twice")'
      };

const SHOWN: Record<string, RegExp[]> = {
  message: [/caught/, /^\s*after\s*$/],
  uncaught: [/uncaught/],
  both: [/caught/, /uncaught/],
  another: [/caught/, /another/],
  same: [/twice/, /twice/]
};

test('a panel hides the text of its error, and nothing else', async ({
  page,
  tmpPath
}) => {
  await page.goto();
  const names = Object.keys(CELLS);
  const notebook = {
    cells: Object.entries(CELLS).map(([id, source]) => ({
      id,
      cell_type: 'code',
      execution_count: null,
      metadata: {},
      outputs: [],
      source
    })),
    metadata: { kernelspec: { name: KERNEL, display_name: KERNEL } },
    nbformat: 4,
    nbformat_minor: 5
  };
  const path = `${tmpPath}/panels.ipynb`;
  await page.contents.uploadContent(JSON.stringify(notebook), 'text', path);
  await page.notebook.openByPath(path);
  await page.notebook.activate('panels.ipynb');
  await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();

  const cell = (name: string) =>
    page.locator('.jp-NotebookPanel .jp-Cell').nth(names.indexOf(name));
  const outputs = (name: string) =>
    cell(name).locator('.jp-OutputArea-child').filter({ visible: true });
  const check = async () => {
    for (const [name, shown] of Object.entries(SHOWN)) {
      await expect(outputs(name), name).toHaveText(shown);
    }
    // Hidden, and still in the notebook.
    const hidden = page.locator('.jp-RErrors-replaced');
    await expect(hidden).toHaveCount(2);
    for (const output of await hidden.all()) {
      await expect(output).toBeHidden();
    }
  };

  for (const [index, name] of names.entries()) {
    await page.notebook.selectCells(index);
    await page.keyboard.press('Control+Enter');
    await expect(cell(name).locator('.jp-InputPrompt')).toHaveText(
      `[${index + 1}]:`
    );
  }
  await check();

  // Also in a notebook that is opened again.
  await page.notebook.save();
  await page.notebook.close();
  await page.notebook.openByPath(path);
  await page.notebook.activate('panels.ipynb');
  await check();

  // A panel that can't be drawn gives the error's text back.
  await page.evaluate(index => {
    const mime = 'application/vnd.r-jupyter.error+json';
    const { widgets } = (window as any).jupyterapp.shell.currentWidget.content;
    const { outputs } = widgets[index].model;
    const output = JSON.parse(JSON.stringify(outputs.get(0).toJSON()));
    output.data[mime].conditions[0].message[0].classes = ['not a class'];
    outputs.set(0, output);
  }, names.indexOf('uncaught'));
  await expect(outputs('uncaught').last()).toHaveText(/uncaught/);
  await expect(page.locator('.jp-RErrors-replaced')).toHaveCount(1);

  // Nor one of a later version: the panel of a caught error shows its text.
  await page.evaluate(index => {
    const mime = 'application/vnd.r-jupyter.error+json';
    const { widgets } = (window as any).jupyterapp.shell.currentWidget.content;
    const { outputs } = widgets[index].model;
    const output = JSON.parse(JSON.stringify(outputs.get(0).toJSON()));
    output.data[mime].version = 99;
    outputs.set(0, output);
  }, names.indexOf('same'));
  await expect(
    outputs('same').first().locator('.jp-RErrors-plainText')
  ).toHaveText(/Error[^]*twice/);

  // The error's text goes with its outputs.
  await page.notebook.selectCells(names.indexOf('uncaught'));
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute('notebook:clear-cell-output')
  );
  await expect(outputs('uncaught')).toHaveCount(0);
});
