# jupyterlab-r-errors

[![Github Actions Status](https://github.com/r-jupyter/jupyterlab-r-errors/workflows/Build/badge.svg)](https://github.com/r-jupyter/jupyterlab-r-errors/actions/workflows/build.yml)

A JupyterLab extension that shows the errors of the
[xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel as panels rather than
console text: the message, with the backtrace one click away.
[Errors as panels](https://paon.science/jupyter.errors/articles/errors.html)
says how to read them.

![An error from cli and a chained error from dplyr, each shown as a panel: the message, with cli's markup in colour, and the backtrace, minimized for the first and open for the second](docs/images/with-extension.png)

- **What the author wrote:** messages keep the structure their author gave them
  with [cli](https://cli.r-lib.org) or [rlang](https://rlang.r-lib.org).
  Bullets have their own lines, and the markup is in colour: arguments,
  functions, classes, values and links.
- **Chains of errors:** each cause has its own header.
- **The message first:** the backtrace is minimized to a strip at the right edge of
  the panel. A click opens it, and its border can be dragged to resize it. In a
  narrow notebook, it opens below the message.
- **A backtrace that folds:** a tree of the calls, where only the way from the cell
  to the error is open at first, with where each call is in the notebook, such as
  `In [3], line 1`. A caret unfolds the calls below another, and a click on a call
  shows it whole. The keyboard works too: arrows move and fold, Enter shows a call
  whole.
- **Nothing is lost:** icons next to the title unfold the whole tree, fold it back
  to the error, and show the frames that rlang hides, faded. The many calls of a
  function by itself are in one line.
- **Places lead to the code:** a click on `In [3], line 1` goes to that line of the
  cell, and one on `helper.R:12` opens the file there. In the tree, Space does it
  too. When the cell is gone, or was edited since it ran, the panel says so.
- **A search for long backtraces:** from 15 frames, a magnifier opens a field that
  finds frames by function, package or file, folded and hidden ones too. Escape
  closes it, and stays at the frame you went to.
- **Code to click:** with
  [jupyterlab-r-run](https://github.com/r-jupyter/jupyterlab-r-run), the code
  that an error says to run, from cli's `{.run pkg::fun()}`, is a link.

![The backtrace of the dplyr error, all unfolded](docs/images/full-backtrace.png)

![A search for aes in the backtrace of a ggplot2 error: 7 of 20 frames match, and those that lead to them are faded](docs/images/search.png)

Without the extension, the same notebook shows the errors as R's console prints
them:

![The same errors as console text](docs/images/without-extension.png)

## How it works

When the extension is installed, xeus-r sends the structure of each error
along with it, as `application/vnd.r-jupyter.error+json`. The extension shows
that structure as a panel and hides the text error that follows it.

- **Without the extension:** the kernel sends nothing more, and errors show as
  text.
- **Saved notebooks:** the structure is saved with the outputs, so the panels
  come back when the notebook is opened again. Where there is no extension,
  such as on GitHub, in Notebook 7 or with nbconvert, the notebook shows the
  text error. So does VS Code, with a notice above it that it has no renderer for
  the structure ([#2](https://github.com/r-jupyter/jupyterlab-r-errors/issues/2)).
- **Turning it off:** in R, `options(xeusr.error_data = FALSE)`.

The R package [jupyter.errors](https://paon.science/jupyter.errors/) shows the
last error again, as a panel, with `last_error()`. The extension doesn't need it.

The design is in [docs/design.md](docs/design.md).

## Requirements

- JupyterLab >= 4.0.0
- The xeus-r kernel, 1.0.0 or later. Older kernels send no structure, and
  their errors show as text.

The extension tells kernels that it is installed, so that R's
`jupyter::jupyter_sitrep()` can report it.

## Install

From conda-forge, which brings the kernel with it. With
[Pixi](https://pixi.sh), in a project that uses conda-forge:

```bash
pixi add jupyterlab jupyterlab-r-errors
```

or with conda or mamba:

```bash
conda install -c conda-forge jupyterlab jupyterlab-r-errors
```

See the [Contributing Guide](CONTRIBUTING.md) to install it from source.

## Contributing

If you would like to contribute to this extension, please refer to the
[Contributing Guide](CONTRIBUTING.md).
