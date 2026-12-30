/**
 * Where the places of a panel are: the rules, without JupyterLab.
 */

/**
 * Which cell has run as `count`, among the counts of all cells, or -1. A
 * notebook can have several, from kernels before this one: the nearest one
 * above the error, or in its cell, then the nearest below.
 */
export function findCell(
  counts: (number | null)[],
  count: number,
  from: number
): number {
  const found = counts
    .map((value, i) => (value === count ? i : -1))
    .filter(i => i >= 0);
  const above = found.filter(i => i <= from);
  return above.pop() ?? found[0] ?? -1;
}

/**
 * The path of a file for the server, from its path for R, or null when it is
 * out of the server's folder. R's working directory is the folder of the
 * notebook, unless the code changes it.
 */
export function serverPath(
  file: string,
  folder: string,
  root: string
): string | null {
  const path = file.replace(/\\/g, '/');
  if (!/^(\/|~|[A-Za-z]:)/.test(path)) {
    return normalize(folder ? `${folder}/${path}` : path);
  }
  // The server says "~" for the home folder, and R seldom does.
  const short = (text: string) =>
    text.replace(/^(\/Users\/[^/]+|\/home\/[^/]+|\/root)(?=\/|$)/, '~');
  const base = `${short(root.replace(/\\/g, '/')).replace(/\/+$/, '')}/`;
  const full = short(path);
  return full.startsWith(base) ? normalize(full.slice(base.length)) : null;
}

/** Without "." and "..", or null when it leads out of the root. */
function normalize(path: string): string | null {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') {
      if (!out.length) {
        return null;
      }
      out.pop();
    } else if (part && part !== '.') {
      out.push(part);
    }
  }
  return out.join('/');
}
