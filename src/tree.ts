/**
 * The backtrace as a tree, and what is open in it: the rules, without the page.
 * docs/design.md says why.
 */

import type { IFrame } from './data';

/** The calls of a function by itself, in a row, from which some are folded. */
const REPEATS = 4;

/** A line of the tree: a frame, or calls of a function by itself. */
export interface INode {
  /** The same as long as the data is, whatever else shows. */
  key: string;
  /** The frame, or null for repeated calls. */
  frame: IFrame | null;
  /** The function that calls itself, for repeated calls. */
  repeats: string | null;
  parent: INode | null;
  children: INode[];
  /** How many frames are below this line. */
  size: number;
}

/** A line that shows, with what is needed to draw it. */
export interface ILine {
  node: INode;
  depth: number;
  /** Whether it is open, or null when there is nothing below it. */
  open: boolean | null;
  /** Its place among the lines with the same parent, from 1, and their number. */
  position: number;
  siblings: number;
}

/** The frames that show: those rlang hides are left out, unless asked for. */
function shown(frames: IFrame[], hidden: boolean): boolean[] {
  const all = hidden || !frames.some(frame => frame.visible);
  return frames.map(frame => all || frame.visible);
}

/** The number of frames that can show or not. */
export function hiddenFrames(frames: IFrame[]): number {
  return shown(frames, false).filter(show => !show).length;
}

/** The function that a frame calls, with its package, or null. */
function functionOf(frame: IFrame): string | null {
  const name = /^[^(]+(?=\()/.exec(frame.call)?.[0];
  return name ? `${frame.namespace ?? ''} ${name}` : null;
}

/**
 * The tree of the frames. A frame whose parent doesn't show is below the nearest
 * one that does.
 */
export function buildTree(frames: IFrame[], hidden = false): INode[] {
  const show = shown(frames, hidden);
  const roots: INode[] = [];
  const nodes: (INode | null)[] = [];
  frames.forEach((frame, i) => {
    // The line of the frame, or of its nearest ancestor that shows. A frame's
    // parent comes before it.
    const parent = frame.parent > 0 ? nodes[frame.parent - 1] : null;
    if (!show[i]) {
      nodes[i] = parent;
      return;
    }
    const node: INode = {
      key: String(i),
      frame,
      repeats: null,
      parent,
      children: [],
      size: 0
    };
    nodes[i] = node;
    (parent?.children ?? roots).push(node);
  });
  roots.forEach(foldRepeats);
  roots.forEach(measure);
  return roots;
}

/**
 * Puts the calls of a function by itself in one line, but the first and the last:
 * f() > f() > f() > f() is f(), and below it "2 more calls" and the last f().
 */
function foldRepeats(first: INode): void {
  const chain = [first];
  const name = functionOf(first.frame!);
  for (let next: INode | undefined = first; next && name;) {
    next = next.children.find(child => functionOf(child.frame!) === name);
    if (next) {
      chain.push(next);
    }
  }
  if (chain.length >= REPEATS) {
    const middle = chain.slice(1, -1);
    const last = chain[chain.length - 1];
    const repeated: INode = {
      key: `${middle[0].key}-${middle[middle.length - 1].key}`,
      frame: null,
      repeats: `${first.frame!.call.split('(')[0]}()`,
      parent: first,
      children: middle,
      size: 0
    };
    // What else each of these calls has below it stays there.
    chain.slice(0, -1).forEach((node, i) => {
      node.children = node.children.filter(child => child !== chain[i + 1]);
    });
    middle.forEach(node => {
      node.parent = repeated;
    });
    last.parent = first;
    first.children.push(repeated, last);
    middle.forEach(node => node.children.forEach(foldRepeats));
    last.children.forEach(foldRepeats);
    first.children
      .filter(child => child !== repeated && child !== last)
      .forEach(foldRepeats);
  } else {
    first.children.forEach(foldRepeats);
  }
}

function measure(node: INode): number {
  node.size = node.children.reduce(
    (size, child) => size + measure(child) + (child.frame ? 1 : 0),
    0
  );
  return node.size;
}

/** Every line, those that are folded too, in order. */
export function allNodes(nodes: INode[]): INode[] {
  return nodes.reduce<INode[]>(
    (all, node) => all.concat(node, allNodes(node.children)),
    []
  );
}

/** Opens the way to a line. */
export function openPath(node: INode, open: Set<string>): void {
  for (let up = node.parent; up; up = up.parent) {
    open.add(up.key);
  }
}

/**
 * What is open at first: the way to each frame that raised an error, and what is
 * just below it. When rlang hides them all, as for errors that ggplot2 raises
 * again from a handler, the last frame that shows stands for them.
 */
export function openAtFirst(tree: INode[]): Set<string> {
  const nodes = allNodes(tree).filter(node => node.frame);
  let errors = nodes.filter(node => node.frame!.error);
  if (!errors.some(node => node.frame!.visible)) {
    const visible = nodes.filter(node => node.frame!.visible);
    errors = errors.concat(
      [...(visible.length ? visible : nodes)]
        .sort((a, b) => Number(a.key) - Number(b.key))
        .slice(-1)
    );
  }
  const open = new Set<string>();
  for (const node of errors) {
    open.add(node.key);
    openPath(node, open);
  }
  return open;
}

/** The lines that show, given what is open, among those to keep if any. */
export function lines(
  nodes: INode[],
  open: ReadonlySet<string>,
  keep: ReadonlySet<string> | null = null,
  depth = 0
): ILine[] {
  const kept = (all: INode[]) =>
    keep ? all.filter(node => keep.has(node.key)) : all;
  const siblings = kept(nodes);
  return siblings.reduce<ILine[]>((out, node, i) => {
    const isOpen = kept(node.children).length ? open.has(node.key) : null;
    out.push({
      node,
      depth,
      open: isOpen,
      position: i + 1,
      siblings: siblings.length
    });
    return isOpen
      ? out.concat(lines(node.children, open, keep, depth + 1))
      : out;
  }, []);
}
