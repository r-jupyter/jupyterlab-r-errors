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

/** An error with a tree of frames, some of which rlang hides. */
const TREE =
  KERNEL === 'xr'
    ? [
        'f <- function() rlang::try_fetch(g(), error = function(cnd) {',
        '  rlang::abort("Outer", parent = cnd)',
        '})',
        'g <- function() stop("inner")',
        'f()'
      ].join('\n')
    : [
        'from IPython.display import display',
        'def frame(call, parent, error=False, visible=True):',
        '    return {"call": call, "parent": parent, "error": error,',
        '            "visible": visible, "namespace": None, "scope": None,',
        '            "location": None}',
        'condition = {"class": [], "call": None, "location": None,',
        '             "message": [{"text": "Outer"}], "bullets": [], "footer": []}',
        'display({"application/vnd.r-jupyter.error+json": {',
        '    "version": 1, "ename": "ValueError", "evalue": "Outer",',
        '    "conditions": [condition], "frames_omitted": 0, "frames": [',
        '        frame("f()", 0, error=True), frame("try_fetch(g())", 1),',
        '        frame("tryCatch(g())", 2), frame("doTryCatch(g())", 3),',
        '        frame("g()", 1), frame("stop()", 5, error=True),',
        '        frame("h()", 0, visible=False)]}}, raw=True)',
        'raise ValueError("Outer")'
      ].join('\n');

test('the backtrace folds, with the mouse and the keyboard', async ({
  page
}) => {
  await page.goto();
  await page.notebook.createNew(undefined, { kernel: KERNEL });
  // The extension tells the kernel that it shows errors.
  await page.waitForTimeout(1500);
  await page.evaluate(source => {
    const { widgets } = (window as any).jupyterapp.shell.currentWidget.content;
    widgets[0].model.sharedModel.setSource(source);
  }, TREE);
  await page.notebook.selectCells(0);
  await page.keyboard.press('Control+Enter');

  const backtrace = page.locator('.jp-RErrors-backtrace');
  const frames = backtrace.locator('.jp-RErrors-frame');
  // Minimized at first. Enter is the button's here, not the notebook's.
  const toggle = page.locator('.jp-RErrors-toggle');
  await expect(toggle).toBeVisible();
  await expect(backtrace).toBeHidden();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(backtrace).toBeVisible();
  await toggle.click();
  await expect(backtrace).toBeHidden();
  await toggle.click();

  // Its border follows the mouse.
  const splitter = page.locator('.jp-RErrors-splitter');
  const from = (await splitter.boundingBox())!;
  await page.mouse.move(from.x + 4, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x - 96, from.y + 10, { steps: 4 });
  await page.mouse.up();
  await page.mouse.move(from.x + 50, from.y + 10);
  const to = (await splitter.boundingBox())!;
  expect(Math.abs(from.x - 100 - to.x)).toBeLessThan(3);
  const fetch = frames.filter({ hasText: 'try_fetch' });
  await expect(fetch).toHaveAttribute('aria-expanded', 'false');
  const first = await frames.count();

  await fetch.locator('.jp-RErrors-caret').click();
  await expect(fetch).toHaveAttribute('aria-expanded', 'true');
  expect(await frames.count()).toBeGreaterThan(first);
  await backtrace.getByRole('button', { name: 'Fold to the error' }).click();
  await expect(frames).toHaveCount(first);

  // The keys move in the tree, not in the notebook.
  await page.notebook.addCell('code', '1');
  await fetch.focus();
  await page.keyboard.press('ArrowRight');
  await expect(fetch).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(frames.nth(2)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(fetch).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(fetch).toHaveClass(/jp-mod-whole/);
  const active = () =>
    page.evaluate(() => {
      const { content } = (window as any).jupyterapp.shell.currentWidget;
      return [content.activeCellIndex, content.mode];
    });
  expect(await active()).toEqual([0, 'command']);
  // The others are the notebook's: this runs the cell.
  await page.keyboard.press('Shift+Enter');
  await expect
    .poll(async () => (await active())[0], { timeout: 10000 })
    .toBe(1);

  // The cell ran again: its new panel is minimized.
  await expect(backtrace).toBeHidden();
  await toggle.click();
  await backtrace.getByRole('button', { name: /hidden frame/ }).click();
  await expect(backtrace.locator('.jp-mod-hidden').first()).toBeVisible();
});

/** An error with many frames. */
const LONG =
  KERNEL === 'xr'
    ? 'r <- function(n) if (n == 0) stop("deep") else r(n - 1)\nr(30)'
    : [
        'from IPython.display import display',
        'def frame(call, parent, error=False):',
        '    return {"call": call, "parent": parent, "error": error,',
        '            "visible": True, "namespace": None, "scope": None,',
        '            "location": None}',
        'condition = {"class": [], "call": None, "location": None,',
        '             "message": [{"text": "deep"}], "bullets": [], "footer": []}',
        'display({"application/vnd.r-jupyter.error+json": {',
        '    "version": 1, "ename": "ValueError", "evalue": "deep",',
        '    "conditions": [condition], "frames_omitted": 0,',
        '    "frames": [frame("r(n - 1)", i) for i in range(31)]',
        '        + [frame("stop()", 31, error=True)]}}, raw=True)',
        'raise ValueError("deep")'
      ].join('\n');

test('the search takes what is typed, not the notebook', async ({ page }) => {
  await page.goto();
  await page.notebook.createNew(undefined, { kernel: KERNEL });
  // The extension tells the kernel that it shows errors.
  await page.waitForTimeout(1500);
  await page.evaluate(source => {
    const { widgets } = (window as any).jupyterapp.shell.currentWidget.content;
    widgets[0].model.sharedModel.setSource(source);
  }, LONG);
  await page.notebook.selectCells(0);
  await page.keyboard.press('Control+Enter');
  await page.locator('.jp-RErrors-toggle').click();

  const frames = page.locator('.jp-RErrors-frame');
  const field = page.getByRole('searchbox', { name: 'Search the frames' });
  await page.getByRole('button', { name: 'Search the frames' }).click();
  await expect(field).toBeFocused();
  // Shortcuts of the notebook: add cells, delete them, change their type.
  await page.keyboard.type('abmyddX');
  await expect(field).toHaveValue('abmyddX');
  await expect(frames).toHaveCount(0);
  await expect(page.locator('.jp-Notebook .jp-Cell')).toHaveCount(1);
  await expect(page.locator('.jp-Notebook .jp-CodeCell')).toHaveCount(1);

  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('stop');
  await expect(field).toHaveValue('stop');
  await expect(page.locator('.jp-RErrors-count')).toHaveText(/^1 of 3\d$/);
  await expect(frames).toHaveCount(3);
  await page.keyboard.press('ArrowDown');
  await expect(frames.nth(2)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(field).toBeHidden();
  await expect(frames.filter({ hasText: 'stop' })).toBeFocused();
});

/** A cell, then one whose error comes from it and from a file. */
const PLACES =
  KERNEL === 'xr'
    ? ['f <- function() {\n  g()\n}', 'source("helper.R")\nf()']
    : [
        'first = 1\nsecond = 2\nthird = 3',
        [
          'from IPython.display import display',
          'def frame(call, parent, location, error=False):',
          '    return {"call": call, "parent": parent, "error": error,',
          '            "visible": True, "namespace": None, "scope": None,',
          '            "location": {**location, "column": 3}}',
          'condition = {"class": [], "call": None, "location": None,',
          '             "message": [{"text": "here"}], "bullets": [], "footer": []}',
          'display({"application/vnd.r-jupyter.error+json": {',
          '    "version": 1, "ename": "ValueError", "evalue": "here",',
          '    "conditions": [condition], "frames_omitted": 0, "frames": [',
          '        frame("f()", 0, {"cell": 2, "line": 2}),',
          '        frame("g()", 1, {"cell": 1, "line": 2}),',
          '        frame("stop()", 2, {"file": "helper.R", "line": 2}, True)',
          '    ]}}, raw=True)',
          'raise ValueError("here")'
        ].join('\n')
      ];

test('places lead to the cell or the file', async ({ page, tmpPath }) => {
  await page.contents.uploadContent(
    'g <- function() {\n  stop("here")\n}\n',
    'text',
    `${tmpPath}/helper.R`
  );
  await page.goto(`tree/${tmpPath}`);
  await page.notebook.createNew(undefined, { kernel: KERNEL });
  // The extension tells the kernel that it shows errors.
  await page.waitForTimeout(1500);
  await page.notebook.addCell('code', '');
  for (const [i, source] of PLACES.entries()) {
    await page.evaluate(
      ({ i, source }) => {
        const { content } = (window as any).jupyterapp.shell.currentWidget;
        content.widgets[i].model.sharedModel.setSource(source);
      },
      { i, source }
    );
    await page.notebook.selectCells(i);
    await page.keyboard.press('Control+Enter');
    await expect(
      page.locator('.jp-Notebook .jp-Cell').nth(i).locator('.jp-InputPrompt')
    ).toHaveText(`[${i + 1}]:`);
  }
  await page.locator('.jp-RErrors-toggle').click();

  /** The active cell, the mode, and the line of the cursor. */
  const where = () =>
    page.evaluate(() => {
      const { content } = (window as any).jupyterapp.shell.currentWidget;
      const line = content.activeCell.editor.getCursorPosition().line;
      return [content.activeCellIndex, content.mode, line];
    });
  const frames = page.locator('.jp-RErrors-frame');
  const inCell = frames.getByText('In [1], line 2');
  await inCell.click();
  await expect.poll(where).toEqual([0, 'edit', 1]);
  await expect(page.locator('.jp-RErrors-problem')).toHaveCount(0);

  // With the keyboard, from the tree.
  await page.notebook.selectCells(1);
  await frames.filter({ hasText: 'In [1], line 2' }).focus();
  await page.keyboard.press('Space');
  await expect.poll(where).toEqual([0, 'edit', 1]);

  await page.keyboard.type('x');
  await inCell.click();
  await expect(inCell).toHaveText(/edited since it ran/);

  await page.evaluate(() => {
    const { content } = (window as any).jupyterapp.shell.currentWidget;
    content.model.sharedModel.deleteCell(0);
  });
  await inCell.click();
  await expect(inCell).toHaveText(/no longer in the notebook/);

  await frames.getByText('helper.R:2').click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { context, content } = (window as any).jupyterapp.shell
          .currentWidget;
        return [
          context.path.split('/').pop(),
          content.editor?.getCursorPosition?.().line
        ];
      })
    )
    .toEqual(['helper.R', 1]);
});
