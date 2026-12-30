/**
 * The search in the frames of a backtrace: the rules, without the page.
 */

import type { IFrame } from './data';
import { frameLabel, locationText } from './labels';
import type { INode } from './tree';
import { allNodes, buildTree, openPath } from './tree';

/** The number of frames from which there is something to search. */
export const SEARCH_FROM = 15;

/** What a search finds. */
export interface IFound {
  /** All the frames: those that rlang hides are looked at too. */
  tree: INode[];
  /** The lines of the frames that match, in order. */
  matches: Set<string>;
  /** These, and those that lead to them. */
  keep: Set<string>;
}

/** The words of a search. A frame that has them all matches. */
export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** The frames whose call, package or place has all the words. */
export function search(frames: IFrame[], words: string[]): IFound {
  const tree = buildTree(frames, true);
  const matches = new Set<string>();
  const keep = new Set<string>();
  for (const node of allNodes(tree)) {
    if (!node.frame) {
      continue;
    }
    const { namespace, location } = node.frame;
    const text = [frameLabel(node.frame), namespace, locationText(location)]
      .join('\n')
      .toLowerCase();
    if (words.every(word => text.includes(word))) {
      matches.add(node.key);
      keep.add(node.key);
      openPath(node, keep);
    }
  }
  return { tree, matches, keep };
}

/** A text in parts: those at odd places are the words found in it. */
export function splitWords(text: string, words: string[]): string[] {
  if (!words.length) {
    return [text];
  }
  // The longest first: "summarise" rather than the "sum" in it.
  const patterns = [...words]
    .sort((a, b) => b.length - a.length)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return text.split(new RegExp(`(${patterns.join('|')})`, 'gi'));
}
