# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

## 0.1.0

First release, for xeus-r 1.0.0.

- The errors that end a cell show as panels, in notebooks and consoles: the
  message with its bullets and cli's markup, and a header for each cause.
- The backtrace has the calls that lead from the cell to the error, with their
  place, such as `In [3], line 1`. **Show all frames** shows the whole tree.
- Panels are saved with the notebook, and show again when it is opened.
- `last_error()` and `show_error()`, from the R package jupyter.errors, show
  panels too.

<!-- <END NEW CHANGELOG ENTRY> -->
