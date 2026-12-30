import { findCell, serverPath } from '../places';
import { locationNode } from '../labels';

describe('findCell', () => {
  it('finds the cell that ran with a count', () => {
    expect(findCell([1, null, 2], 2, 2)).toBe(2);
    expect(findCell([1, null, 2], 5, 2)).toBe(-1);
    expect(findCell([], 1, -1)).toBe(-1);
  });

  it('prefers the nearest one above the error, then below', () => {
    expect(findCell([1, 1, 2, 1], 1, 2)).toBe(1);
    expect(findCell([4, 2, 1, 1], 1, 1)).toBe(2);
  });
});

describe('serverPath', () => {
  it('starts from the folder of the notebook', () => {
    expect(serverPath('R/helper.R', 'work/a', '~')).toBe('work/a/R/helper.R');
    expect(serverPath('./helper.R', '', '~')).toBe('helper.R');
    expect(serverPath('../b/helper.R', 'work/a', '~')).toBe('work/b/helper.R');
    expect(serverPath('../../helper.R', 'work', '~')).toBeNull();
  });

  it('finds full paths in the folder of the server', () => {
    const root = '~/work';
    expect(serverPath('/home/me/work/a.R', '', root)).toBe('a.R');
    expect(serverPath('/Users/me/work/b/a.R', 'x', root)).toBe('b/a.R');
    expect(serverPath('~/work/a.R', 'x', '/home/me/work/')).toBe('a.R');
    expect(serverPath('/srv/r/a.R', '', '/srv')).toBe('r/a.R');
    expect(serverPath('/etc/a.R', '', '/')).toBe('etc/a.R');
    expect(serverPath('/home/me/workshop/a.R', '', root)).toBeNull();
    expect(serverPath('/tmp/a.R', '', root)).toBeNull();
    expect(serverPath('C:\\work\\a.R', '', 'C:/work')).toBe('a.R');
  });
});

describe('locationNode', () => {
  it('has what it takes to go there', () => {
    const cell = locationNode({ cell: 3, line: 2, column: 5 })!;
    expect(cell.textContent).toBe('In [3], line 2');
    expect({ ...cell.dataset }).toEqual({ cell: '3', line: '2', column: '5' });
    const file = locationNode({ file: '/a/b.R', line: 1, column: 1 })!;
    expect(file.textContent).toBe('b.R:1');
    expect(file.title).toBe('/a/b.R');
    expect(locationNode(null)).toBeNull();
  });
});
