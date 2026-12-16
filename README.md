# jupyterlab-r-errors

[![Github Actions Status](https://github.com/r-jupyter/jupyterlab-r-errors/workflows/Build/badge.svg)](https://github.com/r-jupyter/jupyterlab-r-errors/actions/workflows/build.yml)

> [!NOTE]
> Not released yet. It needs the next release of the
> [xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel, 0.12.0, which is
> not out yet either.

A JupyterLab extension that shows R errors as panels rather than console text:
the message on the left, the backtrace on the right.

![An error from cli and a chained error from dplyr, each shown as a panel: the message on the left, with cli's markup in colour, and the backtrace on the right](docs/images/with-extension.png)

- **What the author wrote:** messages keep the structure their author gave them
  with [cli](https://cli.r-lib.org) or [rlang](https://rlang.r-lib.org).
  Bullets have their own lines, and the markup is in colour: arguments,
  functions, classes, values and links.
- **Chains of errors:** each cause has its own header.
- **A short backtrace:** by default, only the calls from the cell to the error,
  with where each call is in the notebook, such as `In [3], line 1`.
- **The full trace on demand:** **Show all frames** shows the whole tree,
  including the frames rlang hides, which are faded.

![The full backtrace of the dplyr error, as a tree](docs/images/full-backtrace.png)

Without the extension, the same notebook shows the errors as R's console prints
them:

![The same errors as console text](docs/images/without-extension.png)

## How it works

When the extension is installed, xeus-r sends the structure of each error
along with it, as `application/vnd.r-jupyter.error+json`. The extension shows
that structure as a panel and hides the text error that follows it.

- **Without the extension:** the kernel sends nothing more. Other frontends,
  such as nbconvert, VS Code or GitHub, show the text error as before.
- **Saved notebooks:** the structure is saved with the outputs, so the panels
  come back when the notebook is opened again.
- **Turning it off:** in R, `options(xeusr.error_data = FALSE)`.

The design is in [#1](https://github.com/r-jupyter/jupyterlab-r-errors/pull/1).

## Requirements

- JupyterLab >= 4.0.0
- The xeus-r kernel, 1.0.0 or later. Older kernels send no structure, and
  their errors show as text.
- Optionally,
  [jupyterlab-frontend-capabilities](https://github.com/r-jupyter/jupyterlab-frontend-capabilities),
  through which the extension tells kernels that it is installed, so that
  R's `jupyter::jupyter_sitrep()` can report it.

## Install

Once it is released:

```bash
pip install jupyterlab-r-errors
```

Until then, see the [Contributing Guide](CONTRIBUTING.md) to install it from
source.

## Contributing

If you would like to contribute to this extension, please refer to the
[Contributing Guide](CONTRIBUTING.md).
