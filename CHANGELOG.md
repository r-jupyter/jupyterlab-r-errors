# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

## 0.2.0

Panels are lighter, and backtraces easier to read. It works with xeus-r 1.0.0, and
panels of saved notebooks show the new way too.

- **The message first.** A red border on the left replaces the red background, and the
  backtrace is minimized to a strip at the right edge of the panel. A click opens it,
  and its border can be dragged to resize it.
- **A backtrace that folds,** with the mouse or the keyboard: one tree, where only the
  way to the error is open at first. It replaces the short backtrace and **Show all
  frames**. The many calls of a function by itself are in one line.
- **Places lead to the code:** `In [3], line 1` goes to that line of the cell, and
  `helper.R:12` opens the file there.
- **A search** finds frames in a backtrace of 15 frames or more, by function, package
  or file.
- **Code to click:** the code that an error says to run is a link, with the
  jupyterlab-r-run extension.
- The backtrace isn't empty any more for errors raised again from a handler, such as
  those of ggplot2.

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
