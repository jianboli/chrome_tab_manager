const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(`${__dirname}/popup.js`, 'utf8');

function createWindow(entries, groupTitles = {}) {
  const tabs = entries.map(([id, title, groupId = -1, pinned = false]) => ({
    id, title, groupId, pinned
  }));
  const groupMoves = [];
  const context = vm.createContext({
    document: {
      getElementById: () => ({ addEventListener() {} }),
      addEventListener() {}
    },
    chrome: {
      tabs: {
        async query(query) {
          assert.deepEqual({ ...query }, { currentWindow: true });
          return tabs.map((tab, index) => ({ ...tab, index }));
        },
        async move(id, { index }) {
          const previousIndex = tabs.findIndex(tab => tab.id === id);
          assert.notEqual(previousIndex, -1);
          const [tab] = tabs.splice(previousIndex, 1);
          const pinnedCount = tabs.filter(candidate => candidate.pinned).length;
          assert.ok(tab.pinned ? index <= pinnedCount : index >= pinnedCount);
          if (tab.groupId !== -1) {
            const remainingGroup = tabs.filter(candidate => candidate.groupId === tab.groupId);
            if (remainingGroup.length) {
              const start = tabs.indexOf(remainingGroup[0]);
              assert.ok(index >= start && index <= start + remainingGroup.length);
            }
          }
          tabs.splice(index, 0, tab);
        }
      },
      tabGroups: {
        TAB_GROUP_ID_NONE: -1,
        async get(id) {
          // Resolve metadata out of order to exercise asynchronous retrieval.
          await new Promise(resolve => setTimeout(resolve, id % 2));
          assert.ok(Object.hasOwn(groupTitles, id));
          return { id, title: groupTitles[id], collapsed: true, color: 'blue' };
        },
        async move(id, { index }) {
          groupMoves.push(id);
          const members = tabs.filter(tab => tab.groupId === id);
          for (const member of members) {
            tabs.splice(tabs.indexOf(member), 1);
          }
          tabs.splice(index, 0, ...members);
        }
      }
    }
  });
  return {
    tabs,
    groupMoves,
    sort: () => vm.runInContext('sortTabByNameWithinGroup()', context),
    initialize: () => vm.runInContext(source, context)
  };
}

test('sorts groups before all ungrouped tabs and sorts titles within each section', async () => {
  const window = createWindow([
    [1, 'Zulu'],
    [2, 'Zebra', 20],
    [3, 'Apple', 20],
    [4, 'Bravo'],
    [5, 'Zulu', 10],
    [6, 'Alpha', 10],
    [7, 'Alpha']
  ], { 20: 'Zoology', 10: 'Art' });
  window.initialize();
  await window.sort();
  assert.deepEqual(window.tabs.map(tab => tab.id), [6, 5, 3, 2, 7, 4, 1]);
  assert.deepEqual(window.groupMoves, [10, 20]);
  assert.deepEqual(window.tabs.map(tab => tab.groupId), [10, 10, 20, 20, -1, -1, -1]);
  await window.sort();
  assert.deepEqual(window.tabs.map(tab => tab.id), [6, 5, 3, 2, 7, 4, 1]);
});

test('keeps sorted pinned tabs first and handles unnamed and equally named groups', async () => {
  const window = createWindow([
    [1, 'Zulu', -1, true],
    [2, 'Alpha', -1, true],
    [3, 'Loose'],
    [4, 'Zulu', 30],
    [5, 'Alpha', 30],
    [6, 'Same', 10],
    [7, 'Same', 10],
    [8, 'Untitled', 0]
  ], { 30: 'Same', 10: 'Same', 0: '' });
  window.initialize();
  await window.sort();
  assert.deepEqual(window.tabs.map(tab => tab.id), [2, 1, 8, 5, 4, 6, 7, 3]);
  assert.deepEqual(window.groupMoves, [0, 30, 10]);
  assert.equal(window.tabs.filter(tab => tab.pinned).length, 2);
});

test('sorts ungrouped tabs without groups and handles an empty window', async () => {
  for (const entries of [[], [[1, 'Zulu'], [2, 'Alpha'], [3, 'Alpha']]]) {
    const window = createWindow(entries);
    window.initialize();
    await window.sort();
    assert.deepEqual(window.tabs.map(tab => tab.id), entries.length ? [2, 3, 1] : []);
    assert.deepEqual(window.groupMoves, []);
  }
});

test('displays groups in tab-strip order before the ungrouped section', () => {
  function element() {
    return {
      children: [],
      style: {},
      append(child) { this.children.push(child); },
      appendChild(child) { this.children.push(child); },
      addEventListener() {},
      setAttribute() {}
    };
  }
  const tabList = element();
  const tabs = [
    { id: 1, title: 'Pinned', groupId: -1 },
    { id: 2, title: 'Art tab', groupId: 20 },
    { id: 3, title: 'Zoo tab', groupId: 10 },
    { id: 4, title: 'Loose', groupId: -1 }
  ];
  const context = vm.createContext({
    document: {
      getElementById: () => tabList,
      createElement: element,
      addEventListener() {}
    },
    chrome: {
      storage: { local: { get: (_, callback) => callback({}) } },
      windows: {
        getAll: (_, callback) => callback([{ id: 1 }]),
        getCurrent() {}
      },
      tabs: { query: (_, callback) => callback(tabs) },
      tabGroups: { TAB_GROUP_ID_NONE: -1, get() {} }
    }
  });
  vm.runInContext(source, context);
  vm.runInContext('popup()', context);
  const groups = tabList.children[0].children[1].children[0].children;
  assert.deepEqual(groups.map(group => group.id), ['1,20', '1,10', '1,-1']);
});
