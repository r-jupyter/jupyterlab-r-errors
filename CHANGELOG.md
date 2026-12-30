# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

## Unreleased

- A red border on the left of the panel replaces the red background.
- The backtrace is minimized at first, to a strip at the right edge of the panel. A
  click opens it, and its border can be dragged to resize it.
- The backtrace is one tree that folds, with the mouse or the keyboard. Only the
  way to the error is open at first. It replaces the short backtrace and the list
  of all the frames.
- The place of a call, such as `In [3], line 1`, leads to that line of the cell, or of
  the file.
- A search finds frames in a long backtrace, by function, package or file.
- The backtrace isn't empty any more for errors raised again from a handler, such as
  those of ggplot2.
- The calls of a function by itself are in one line.
- The code that an error says to run is a link, with jupyterlab-r-run.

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
