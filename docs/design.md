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
just before the `error` output, when the extension asks for it (see
[Turning the data on](#turning-the-data-on)):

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
  the notebook looks as it does today. So do Notebook 7 (same code), nbconvert,
  nbviewer and GitHub. VS Code shows the text error, below a notice that it found
  no renderer for the MIME type (r-jupyter/jupyterlab-r-errors#2).
- With the extension, the `display_data` renders the panel, and the `error`
  output that follows it is hidden. Both outputs are kept in the notebook,
  so tools that look for `error` outputs (nbclient, nbval, papermill) see no
  difference.
- The data is saved with the notebook: the panel shows again when it is
  reopened. The renderer is declared safe (it builds DOM from data, never
  injects HTML), so it renders in untrusted notebooks too.

Hiding the `error` output: the panel looks at the output that follows it in
the output area's model, and hides it when it is an `error` output with the
`ename` and the `evalue` of the panel's data, which the kernel makes the same.
Anything else that follows stays, such as a message.

A panel can also come without an `error` output: `jupyter.errors::show_error()`
shows an error that code caught, and what the code does next comes right after
it, maybe another error with the same message. The metadata of such an output
say that nothing after it is to be hidden:

```json
"metadata": {
  "application/vnd.r-jupyter.error+json": { "standalone": true }
}
```

As it has no `error` output, it carries its text as `text/plain`, which the
extension shows when it can't draw the panel: when the data are of a later
version, for example.

CSS alone can't
tell them apart: JupyterLab renders `error` outputs and what goes to stderr
with the same MIME type.

Alternatives considered:

- **Fields in the `error` output**: invalid nbformat, dropped on save.
- **Asking the kernel over a comm** for the last error: lost on save and
  reopen, and needs a running kernel.
- **Structure encoded in `traceback` strings**: plain frontends would show
  it.
- **Replacing the `error` output with `display_data`**: tools that rely on
  `error` outputs would break.

## Turning the data on

The kernel cannot tell what a frontend can display: the Jupyter protocol has
no message for it. The kernel publishes the data only when the extension
asks for it, over a comm, so that frontends and notebooks without the
extension never carry it.

The comm is part of this specification, as the data format is: another R
kernel can implement it.

- Target: `r-jupyter.errors`, registered by the kernel at startup.
- When a notebook or console connects to a kernel whose language is R, and
  again after each restart, the extension opens a comm to that target with
  `{ "version": 1 }`.
- The kernel replies on the comm with
  `{ "version": 1, "formats": [1] }`: the versions of the data format it
  can publish. The extension then knows the kernel will send the data.
- A kernel without the target closes the comm, as the protocol asks for an
  unknown target: the extension does nothing more, and the `error` output
  shows as usual.
- While at least one such comm is open, the kernel publishes the data with
  each uncaught error. Closing the comm, or the frontend going away, ends
  it.
- An error in a cell run before the comm is open, right after a start or a
  restart, shows as text: the extension shows the `error` output when no
  data precedes it.

The extension also announces the capability `r-jupyter.errors`, with the
versions of the data format it renders as its protocols, by the
[frontend capabilities protocol](https://github.com/r-jupyter/hera/blob/main/PROTOCOL.md). It is not part of the handshake, which the comm alone
is: it lets R code, such as `jupyter::jupyter_sitrep()`, tell that errors
show as panels.

The data is published to all frontends connected to the kernel: one with
the extension, another without, in two windows, is harmless, as the one
without shows nothing for the data.

An R option overrides the comm, for notebooks run without a frontend
(nbclient, papermill), whose saved outputs would then show the panel when
opened with the extension, and for those who want the data never sent:

```r
options(xeusr.error_data = TRUE)  # always publish
options(xeusr.error_data = FALSE) # never publish
options(xeusr.error_data = NULL)  # default: when a comm asks for it
```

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
      "call": "outer(1)",
      "location": { "cell": 12, "line": 3, "column": 1 },
      "message": [
        { "text": "Can't use " },
        { "text": "x", "classes": ["arg"] },
        { "text": " with " },
        { "text": "mean", "classes": ["fn"] },
        { "text": "." }
      ],
      "bullets": [
        {
          "type": "info",
          "text": [
            { "text": "It is " },
            { "text": "numeric", "classes": ["cls"] },
            { "text": "." }
          ]
        }
      ],
      "footer": []
    },
    {
      "class": ["simpleError", "error", "condition"],
      "call": "inner()",
      "location": null,
      "message": [{ "text": "boom" }],
      "bullets": [],
      "footer": []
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
  last to the cause. Each has its `class`, its `call` and its `location`,
  and its text as its author wrote it, not as a console prints it: the
  extension composes the lines a console shows, such as
  `Error in outer(1):`, from these.
  - `message`: the first element of the message.
  - `bullets` and `footer`: the others, each with its `type` from its name
    in R:

    | R name | `type`    |
    | ------ | --------- |
    | `i`    | `info`    |
    | `x`    | `cross`   |
    | `v`    | `tick`    |
    | `*`    | `bullet`  |
    | `!`    | `warning` |
    | `>`    | `arrow`   |
    | `" "`  | `indent`  |
    | `""`   | `text`    |

  - Text is an array of spans: `{ "text": ... }`, with `classes` for cli's
    inline markup, interpolated: `"{.arg x}"` is
    `{ "text": "x", "classes": ["arg"] }`, and `{.val {x}}` one span per
    value. For nested markup, cli gives the innermost class.
    `{.run [text](code)}` also has the `code` to run: `{ "text": "text",
"classes": ["run"], "code": "code" }`, from xeus-r later than 1.1.0. Without
    `code`, the text of a `run` span is the code, or an older kernel left the
    code out.

  Where the text comes from:
  - The error that ended the cell, raised by `cli::cli_abort()` or
    `rlang::abort()`: from the arguments of that call, which the kernel's
    error handler reads while the call is on the stack: the message's
    names, and cli's markup interpolated in the environment of the call. The
    kernel evaluates the arguments' expressions again, only when they have
    no side effects (literals, variables, and `c()`, `paste()`, `paste0()`
    and `sprintf()` of those); otherwise it falls back to the condition.
  - Its chained parents were raised and caught before: what their
    conditions hold. rlang errors in cli's format keep their bullets'
    names, with cli's markup as text; others are their message, as text.
  - Other errors, such as `stop()`'s: their message, as text.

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

  A parse error, for code R cannot parse, has no call: its `location` is
  where R's parser reports the error, in the cell, the token it did not
  expect or where an unterminated string starts. An unexpected end of
  input is located just after the end of the code (R reports column 0 of
  the line after the last one). It is `null` when R's message gives no
  line or column (jupyter-xeus/xeus-r#366).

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
- The runtime registers the `r-jupyter.errors` comm target, and counts its
  open comms.
- At the end of the cell, before the `error` output, the kernel publishes
  the `display_data`, when a comm is open or `xeusr.error_data` is `TRUE`,
  and not when it is `FALSE`.
- The comm is the handshake: no capability in `.xr.api.info()` is needed,
  as R code does not use this.
- Size: the payload is bounded (frames, message lines, call width).

Nothing here is specific to xeus-r: another R kernel could publish the same
data.

## Extension side

- A frontend plugin, not a pure MIME renderer extension: clicking a
  location needs the notebook (`INotebookTracker`).
- It registers a renderer for `application/vnd.r-jupyter.error+json`, and
  the CSS that hides the following `error` output.
- It opens the `r-jupyter.errors` comm for each R kernel of a notebook or
  console, and again after a restart; turning the panel off in the
  settings closes them.
- Layout in 0.1.0: the message on the left, the backtrace on the right; stacked
  when the output area is narrow.
- Text: each condition's line, `Error in outer(1):` or
  `Caused by error in inner():`, from its call and its place in the chain,
  then its message, bullets and footer, with cli's classes styled as
  JupyterLab styles code, values, paths and links: a `url` or `href` span is
  a link.
- A thick red border on the left tells an error, rather than JupyterLab's red
  background: it is less intrusive, and leaves cli's colours readable.
- The backtrace is minimized at first, inside its panel: the message is what one
  reads first, and most errors need no more. JupyterLab's own sidebar was the
  alternative: it would show one error at a time, away from it.
  - The button that opens it stays at the right edge, so a second click undoes the
    first.
  - The width is a share of the panel, from 20% to 80%. The last one chosen is that
    of the next backtrace to open, until the page is loaded again. It isn't saved.
  - When the panel is narrow, the backtrace opens below the message.
- The backtrace: one tree of the frames (`src/tree.ts` has its rules, and
  `src/backtrace.ts` draws it).
  - Open at first: the way from the cell to each frame that raised an error. When
    rlang hides them, as for errors raised again from a handler, the way to the last
    frame that shows. The rest is folded, with the number of frames below.
  - The frames rlang hides (`visible: false`) are left out, and shown on demand.
    What is below a frame that doesn't show is below the nearest one that does.
  - A function that calls itself four times in a row or more shows its first and last
    calls, and the others in one line.
  - Folding runs of frames of the same package isn't needed: on real errors, it
    saves a line or two once branches fold.
  - The keys of the tree are taken on the window, while it has the focus: the
    notebook listens to them from the document, before they come to outputs.
  - Icons unfold all, fold back to the error, and show the hidden frames, with a
    tooltip and a label for screen readers.
  - What is folded isn't saved.
- The search (`src/search.ts` has its rules), for backtraces of 15 frames or more.
  - It looks in the call, the package and the place of all the frames, hidden ones
    too. A frame matches when it has all the words. Those that lead to it stay, faded.
  - Escape goes back to the whole tree. The frame one went to stays in view.
  - The field takes what is typed before the notebook, where "dd" deletes the cell.
- Locations, in notebooks (`src/goto.ts`): `In [12], line 3` leads to that cell and
  line, and `helper.R:3` opens the file there.
  - The cell is looked for on the click, by its execution count. When several have it,
    from earlier kernels, it is the nearest one above the error, then below.
  - The cursor goes to the line, which flashes. The line isn't selected: the next key
    would replace it.
  - What can't be reached says so, next to it: the cell is no longer in the notebook,
    or the file isn't found, or is out of the server's folder. A cell edited since it
    ran says that too, as its lines may have moved.
  - Relative paths start from the notebook's folder, where the kernel starts. After
    `setwd()`, the file isn't found.
  - In consoles, places are text.
- Settings (later): turn the panel off (show the `error` output), and choose what
  is folded by default.
- Theme: JupyterLab's CSS variables, for light and dark themes.

## Open questions

- VS Code's notice, for saved notebooks: an empty `text/plain` next to the data,
  from the kernel, would leave a blank line instead
  (r-jupyter/jupyterlab-r-errors#2).

## Scope of the first release

The first release follows xeus-r 1.0.0 closely, and does little:

- The comm, the renderer, and hiding the `error` output.
- The message with its bullets on the left, the branch of the backtrace on
  the right, stacked when narrow; a toggle for the full trace. Since 0.2.0, the tree
  replaces both.
- Locations shown as text, `In [12], line 3`.
- Jest tests on sample data from real errors.
- Released on conda-forge. Not on PyPI or npm for now.

Later: settings.

The data format is the part to get right first: the kernel ships it, and it
cannot change within version 1, though fields can be added. The extension
ignores fields it does not know.

## Milestones

1. This design, agreed.
2. The kernel side in xeus-r, before 1.0.0: the comm target, the data and
   the option.
3. The extension's first release, against sample data and then the kernel.
4. Later: settings.
