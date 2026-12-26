import type { IErrorData } from '../data';
import { isErrorOutput } from '../replace';

const data = { ename: 'simpleError', evalue: 'oops' } as IErrorData;

const output = (type: string, fields = {}) => ({
  type,
  toJSON: () => ({ output_type: type, ...fields })
});

describe('isErrorOutput', () => {
  it('knows the text of the same error', () => {
    const same = { ename: 'simpleError', evalue: 'oops' };
    expect(isErrorOutput(data, output('error', same))).toBe(true);
  });

  it('leaves other errors alone', () => {
    const message = { ename: 'simpleError', evalue: 'another' };
    const name = { ename: 'rlang_error', evalue: 'oops' };
    expect(isErrorOutput(data, output('error', message))).toBe(false);
    expect(isErrorOutput(data, output('error', name))).toBe(false);
  });

  it('leaves other outputs alone, also with the same text', () => {
    const stream = { name: 'stderr', text: 'oops' };
    expect(isErrorOutput(data, output('stream', stream))).toBe(false);
    expect(isErrorOutput(data, undefined)).toBe(false);
  });
});
