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
