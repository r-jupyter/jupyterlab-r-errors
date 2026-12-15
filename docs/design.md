# Design: R errors in JupyterLab

Status: draft, for discussion.

## Goal

Show an uncaught R error in a notebook as a readable panel: the message on
the left, the backtrace on the right, foldable, with locations that lead to
the code (jupyter-xeus/xeus-r#335).

The kernel's own display stays text, as R's console prints errors
(jupyter-xeus/xeus-r#336). This extension is the richer display, for those
who install it. Without it, nothing changes.

## Non-goals

- Changing what the kernel prints as text, or the `error` output.
- Errors of other languages: the extension acts only on the data described
  here.
- Warnings and messages. A later version may show them the same way.

## How the data reaches the extension

JupyterLab renders an `error` output from its `ename`, `evalue` and
`traceback`, and passes the output itself to renderers as
`application/vnd.jupyter.error`. nbformat forbids other fields in an
`error` output (`additionalProperties: false`), so the structure of an R
error cannot travel in it.

The kernel therefore publishes the structure as a `display_data` output,
just before the `error` output:

```json
{
  "output_type": "display_data",
  "data": {
    "application/vnd.r-jupyter.error+json": { "version": 1, "...": "..." }
  },
  "metadata": {}
}
```

- Without the extension, JupyterLab finds no renderer for the MIME type and
  shows nothing for it (`OutputArea.createRenderedMimetype` returns `null`):
  the notebook looks as it does today. Other frontends to check: Notebook 7
  (same code), VS Code, nbconvert/nbviewer, GitHub.
- With the extension, the `display_data` renders the panel, and the `error`
  output that follows it is hidden. Both outputs are kept in the notebook,
  so tools that look for `error` outputs (nbclient, nbval, papermill) see no
  difference.
- The data is saved with the notebook: the panel shows again when it is
  reopened. The renderer is declared safe (it builds DOM from data, never
  injects HTML), so it renders in untrusted notebooks too.

Hiding the `error` output: JupyterLab sets `data-mime-type` on rendered
outputs, so CSS can do it:

```css
.jp-OutputArea-child:has(
    [data-mime-type='application/vnd.r-jupyter.error+json']
  )
  + .jp-OutputArea-child:has(
    [data-mime-type='application/vnd.jupyter.stderr']
  ) {
  display: none;
}
```

To prototype first: if it proves fragile (outputs between the two, other
frontends' DOM), a plugin can do the same on the output area's model.

Alternatives considered:

- **Fields in the `error` output**: invalid nbformat, dropped on save.
- **Asking the kernel over a comm** for the last error: lost on save and
  reopen, and needs a running kernel.
- **Structure encoded in `traceback` strings**: plain frontends would show
  it.
- **Replacing the `error` output with `display_data`**: tools that rely on
  `error` outputs would break.

## Data format, version 1

`application/vnd.r-jupyter.error+json`. The kernel's text output already
says everything for readers without the extension; this is for rendering.

```json
{
  "version": 1,
  "ename": "rlang_error",
  "evalue": "Outer failed.",
  "conditions": [
    {
      "class": ["rlang_error", "error", "condition"],
      "header": "Error in `outer()`:",
      "message": ["Outer failed."],
      "call": "outer()",
      "location": { "cell": 12, "line": 3, "column": 1 }
    },
    {
      "class": ["rlang_error", "error", "condition"],
      "header": "Caused by error in `inner()`:",
      "message": ["Can't do it.", "ℹ Some info."],
      "call": "inner()",
      "location": { "cell": 11, "line": 6, "column": 17 }
    }
  ],
  "frames": [
    {
      "call": "outer()",
      "parent": 0,
      "namespace": null,
      "scope": "global",
      "visible": true,
      "error": false,
      "location": { "cell": 12, "line": 3, "column": 1 }
    }
  ],
  "frames_omitted": 0
}
```

- `version`: an integer. A renderer shows versions it knows, and falls back
  to the `error` output for others (it does not hide it).
- `ename`, `evalue`: as in the `error` output, to pair the two.
- `conditions`: the error and its chained parents, from the error raised
  last to the cause. Messages are plain text lines, without ANSI styles;
  cli's bullets are kept as text.
- `frames`: the calls from the cell to the error, in call order, as rlang's
  trace has them: `parent` is the index (1-based, 0 for the top) of the
  calling frame, so the renderer can draw the tree and collapse branches.
  `namespace` and `scope` (`"::"`, `":::"`, `"local"`, `"global"`) label
  package functions. `error` marks the frame that raised the error. The
  kernel's own frames, and rlang's below the error (`abort()`,
  `cli_abort()`), are left out, as in xeus-r#334.
- `frames_omitted`: frames left out when the trace is too long (deep
  recursion); the kernel keeps the frames nearest to the cell and the
  error.
- `location`: where the call is in the code, when R knows (srcrefs):
  - `cell`: the execution count of the cell that defined the code, as its
    prompt shows it (`In [12]`), from the kernel's `cell-12.R` file names;
  - or `file`: a path, for sourced files;
  - `line`, `column`: 1-based.

  The extension finds the cell by its execution count in the notebook.
  Cell ids would be more robust, but xeus does not give the kernel the
  request's metadata, where JupyterLab sends the cell id.

Base R errors have one condition and the frames of `sys.calls()` at the
time of the error, with `parent` from `sys.parents()`.

## Kernel side (xeus-r)

- The error handler already captures the condition at the time of the
  error. It adds the frames, from rlang's trace when the error has one, or
  from the call stack otherwise: #334's `backtrace_frames()` did this, and
  is in the history.
- At the end of the cell, before the `error` output, the kernel publishes
  the `display_data`.
- A new capability, `error_data`, says that the kernel publishes it.
- An option turns it off, for frontends that would show the data: to
  decide whether it is on by default.
- Size: the payload is bounded (frames, message lines, call width).

Nothing here is specific to xeus-r: another R kernel could publish the same
data.

## Extension side

- A frontend plugin, not a pure MIME renderer extension: clicking a
  location needs the notebook (`INotebookTracker`).
- It registers a renderer for `application/vnd.r-jupyter.error+json`, and
  the CSS that hides the following `error` output.
- Layout: the message on the left, the backtrace on the right; stacked
  when the output area is narrow.
- The backtrace: the branch from the cell to the error, as rlang's
  `"branch"` shows it, with the frames of packages folded and expandable.
  The full tree on demand.
- Locations: `In [12], line 3` links to that cell and line, opening the
  file editor for `file` locations. Cells whose execution count is no
  longer in the notebook are shown without a link.
- Settings: turn the panel off (show the `error` output), and choose what
  is folded by default.
- Theme: JupyterLab's CSS variables, for light and dark themes.

## Open questions

1. Is the data on by default in the kernel, or turned on by the extension
   (for example through the kernel's capability and an option set over a
   comm)? On by default is simplest; it costs one hidden output per error.
2. Do VS Code and GitHub really show nothing for an unknown MIME type? To
   check before the kernel side ships.
3. Messages: plain lines only, or also cli's structure (bullets as
   `{ "type": "info", "text": ... }`) so the panel can style them?
4. Should the panel also offer `rlang::last_trace()`'s full trace, or is the
   tree with folding enough?

## Milestones

1. This design, agreed.
2. A sample of the data format (fixtures from real errors) and the
   renderer against them, with Jest tests; no kernel needed.
3. The kernel side in xeus-r, behind the `error_data` capability.
4. Clickable locations (#335).
5. Release on PyPI and conda-forge as `jupyterlab-r-errors`, npm
   `@r-jupyter/jupyterlab-errors`.
