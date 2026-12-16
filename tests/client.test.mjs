import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8');
function fixture(response = { ok: true, value: { noteCount: 0 } }) {
  let bundle, dictionaries, currentValues = [], index = 0;
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    Fragment: 'fragment',
    useState(initial) { const position = index++; return [position in currentValues ? currentValues[position] : initial, () => {}]; },
    useRef: (value) => ({ current: value }), useEffect() {}, useId: () => 'test', useSyncExternalStore() {},
  };
  // Layout-only text stub, deliberately rejects markup; it is NOT a sanitizer test.
  const DOMParser = class {
    parseFromString() {
      return { createElement(name) {
        assert.equal(name, 'template');
        const content = { textContent: '' };
        return { content, set innerHTML(value) { assert.doesNotMatch(value, /[<>]/); content.textContent = value; } };
      } };
    }
  };
  vm.runInNewContext(source, { DOMParser, window: { __ModuleLoader__: { load: (value) => { bundle = value; } } } });
  const required = [];
  const definition = bundle.factory((name) => { required.push(name); assert.equal(name, 'react'); return React; });
  const registered = [], calls = [];
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      register(ns, values) { assert.equal(ns, 'ankiWorkspace'); dictionaries = values; return () => {}; },
      bind: () => (key) => dictionaries.en[key], subscribe: () => () => {}, getSnapshot: () => ({ revision: 1 }),
    },
    slots: { inject: (_slot, fn) => fn(), register: (meta, component) => registered.push({ meta, component }) },
    connection: { rpc: { call: async (...args) => { calls.push(args); return response; } } },
    layout: {},
  };
  definition.apply(ctx);
  const main = registered.find((entry) => entry.meta.name === 'main');
  return { bundle, definition, dictionaries, registered, required, calls, props: main.meta.inject(),
    nested(node, values) { index = 0; currentValues = values; return node.type(node.props); },
    render(values) { index = 0; currentValues = values; return main.component(main.meta.inject()); } };
}
function flatten(tree) {
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...tree.children.flat(Infinity).flatMap(flatten)];
}
function sidebarFixture() {
  let bundle, currentValues = [], index = 0, timerId = 0;
  const timers = new Map(), registered = [], calls = [], opened = [], panels = [], tabTypes = [];
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    Fragment: 'fragment',
    useState(initial) { const position = index++; return [position in currentValues ? currentValues[position] : initial, () => {}]; },
    useRef: (value) => ({ current: value }), useEffect() {}, useId: () => 'test', useSyncExternalStore() {},
  };
  const DOMParser = class { parseFromString() { return { createElement() { return { content: {}, set innerHTML(value) {} }; } }; } };
  vm.runInNewContext(source, {
    DOMParser,
    setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    window: { __ModuleLoader__: { load: (value) => { bundle = value; } } },
  });
  let mountedValue, panelInfo = { activePanelId: 'anki-workspace' };
  const mountedListeners = new Set();
  const mounted = {
    getSnapshot: () => mountedValue,
    subscribe(listener) { mountedListeners.add(listener); return () => mountedListeners.delete(listener); },
  };
  const rightbar = { mounted, openTab: (kind) => { opened.push(kind); } };
  const rightbarTabs = { register: (definition) => { tabTypes.push(definition); return () => {}; } };
  const definition = bundle.factory(() => React);
  const ctx = {
    effect: (fn) => fn(),
    locale: {
      register() { return () => {}; },
      bind: () => (key) => key, subscribe: () => () => {}, getSnapshot: () => ({ revision: 1 }),
    },
    slots: { inject: (_slot, fn) => fn(), register: (meta, component) => registered.push({ meta, component }) },
    connection: { rpc: { call: async (...args) => { calls.push(args); return { ok: true, value: {} }; } } },
    layout: {
      selectPanel(id) { panels.push(id); panelInfo = { activePanelId: id }; },
      panelInfo: { getSnapshot: () => panelInfo },
    },
    get(name) {
      if (name === 'sidebarRight') return rightbar;
      if (name === 'sidebarRightTabs') return rightbarTabs;
      return undefined;
    },
  };
  definition.apply(ctx);
  return {
    registered, calls, opened, panels, tabTypes, React,
    main: registered.find((entry) => entry.meta.name === 'main'),
    tab: registered.find((entry) => entry.meta.name === 'sidebar.right.pane.tab'),
    mount(sessionId) { mountedValue = sessionId; for (const listener of [...mountedListeners]) listener(); },
    advance(ms) {
      for (const [id, timer] of [...timers]) {
        if (timer.delay <= ms) { timers.delete(id); timer.callback(); }
      }
    },
    render(values) {
      index = 0; currentValues = values;
      return this.main.component(this.main.meta.inject());
    },
    panel() { return panelInfo.activePanelId; },
  };
}
test('native main/sidebar registration, baseline React only, locale file parity', async () => {
  const f = fixture();
  assert.equal(f.bundle.id, '@iosure/dsh-anki-ai');
  assert.deepEqual(f.required, ['react']);
  assert.equal(f.registered[0].meta.key, 'anki-workspace');
  assert.equal(f.registered[1].meta.id, 'anki-workspace');
  for (const language of ['en', 'zh']) {
    // `meta` is host-facing plugin-manager display metadata (read from the packaged
    // locale file), not a client UI string, so the inlined dictionaries omit it.
    const { meta, ...expected } = JSON.parse(await readFile(new URL(`../locale/${language}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(meta.title, 'Anki');
    assert.deepEqual(JSON.parse(JSON.stringify(f.dictionaries[language])), expected);
  }
});
test('the Anki-AI button opens a right Sidebar tab when a Session is available', () => {
  const f = sidebarFixture();
  assert.equal(f.main.component.name, 'AnkiLauncher');
  assert.equal(f.tab.meta.key, '@iosure/dsh-anki-ai/anki-workspace');
  assert.deepEqual(f.tabTypes.map((type) => [type.id, type.kind]), [
    ['@iosure/dsh-anki-ai/anki-workspace', 'anki-workspace'],
  ]);
  assert.equal(f.tabTypes[0].title(), 'panel');
  const { launch } = f.main.meta.inject();
  launch.open();
  assert.deepEqual(f.panels, [null]);
  assert.deepEqual(f.opened, []);
  f.mount('session-1');
  assert.deepEqual(f.opened, ['anki-workspace']);
  assert.equal(launch.attempting, false);
  assert.equal(launch.fallback, false);
});
test('without a Session the launcher falls back to the main workspace', () => {
  const f = sidebarFixture();
  const { launch } = f.main.meta.inject();
  launch.open();
  assert.deepEqual(f.panels, [null]);
  f.advance(1000);
  assert.equal(launch.fallback, true);
  assert.deepEqual(f.panels, [null, 'anki-workspace']);
  assert.equal(f.render().type.name, 'Workspace');
});
test('a user navigating away during launch is not pulled back to Anki', () => {
  const f = sidebarFixture();
  const { launch } = f.main.meta.inject();
  launch.open();
  f.panels.length = 0;
  f.main.meta.inject().ctx.layout.selectPanel('plugins');
  f.advance(1000);
  assert.equal(launch.fallback, false);
  assert.deepEqual(f.panels, ['plugins']);
});
test('the right Sidebar integration is optional and preserves the old main registration', () => {
  const f = fixture();
  assert.equal(f.registered.find((entry) => entry.meta.name === 'main').component.name, 'Workspace');
  assert.equal(f.registered.some((entry) => entry.meta.name === 'sidebar.right.pane.tab'), false);
});
test('renamed package, native bundle and installer identity remain aligned', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const patch = await readFile(new URL('../cordis.patch.yml', import.meta.url), 'utf8');
  assert.equal(manifest.name, '@iosure/dsh-anki-ai');
  assert.equal(manifest.version, '2.4.0');
  assert.equal(manifest.repository.url, 'git+https://github.com/IOSure/dsh-Anki-AI.git');
  assert.equal(fixture().bundle.id, manifest.name);
  assert.match(patch, /^\s+- id: local-anki$/m);
  assert.match(patch, /^\s+name: '@iosure\/dsh-anki-ai'$/m);
  assert.doesNotMatch(patch, /dsh-anki-workspace|local-anki-workspace/);
});
test('raw Connection RPC endpoint and exact success envelope', async () => {
  const f = fixture();
  assert.equal((await f.props.api('status')).noteCount, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls)), [['/api', 'ankiWorkspace/execute', { args: { action: 'status', params: {} } }]]);
});
test('backend failure and malformed RPC envelope are surfaced without retries', async () => {
  const failure = fixture({ ok: false, error: { code: 'anki/CONFLICT', message: 'Note changed; reload before saving' } });
  await assert.rejects(failure.props.api('notes.update'), /Note changed/);
  assert.equal(failure.calls.length, 1);
  const malformed = fixture({ noteCount: 0 });
  await assert.rejects(malformed.props.api('status'), /invalid response/);
});
test('owner deck deletion uses a distinct envelope and never the execute action route', async () => {
  const f = fixture({ ok: true, value: { token: 'preview-token' } });
  assert.equal((await f.props.deckAction('previewDelete', { deckId: 2 })).token, 'preview-token');
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls)), [['/api', 'ankiWorkspace/deckAction', { args: { action: 'previewDelete', params: { deckId: 2 } } }]]);
  const failure = fixture({ ok: false, error: { code: 'DELETE_SCOPE_CHANGED', message: 'raw backend detail' } });
  await assert.rejects(failure.props.deckAction('delete', { token: 'consumed-token', confirmName: 'Languages' }), (error) => error.code === 'DELETE_SCOPE_CHANGED' && !error.message.includes('raw backend detail'));
  const malformed = fixture({ token: 'not-an-envelope' });
  await assert.rejects(malformed.props.deckAction('previewDelete', { deckId: 2 }), /invalid response/);
});

test('three navigation destinations and action pages render and review requires an explicit deck', () => {
  const f = fixture();
  for (const tab of ['overview','decks','browse','add','review']) {
    const values = [];
    values[0] = { noteCount: 0, cardCount: 0, version: '26.05', undo: { available: false } };
    values[1] = [{ id: 1, name: 'Default', total: 0 }];
    values[4] = tab;
    values[6] = false;
    const tree = flatten(f.render(values));
    assert.equal(tree.find(node => node.type === 'nav').children.length, 3);
    assert.equal(tree.filter((node) => node.type === 'main').length, 1);
    if (tab === 'review') {
      const start = tree.find((node) => node.type === 'button' && node.children.includes('Start reviewing'));
      assert.equal(start.props.disabled, true);
    }
  }
});

test('pasted screenshots upload through media.add and insert img markup', async () => {
  const f = fixture({ ok: true, value: { filename: 'pasted-abc.png' } });
  const values = [];
  values[0] = { noteCount: 0, cardCount: 0, version: '26.05', undo: { available: false } };
  values[1] = [{ id: 1, name: 'Default', total: 0 }];
  values[2] = [{ id: 1, name: 'Basic', type: 0, fields: ['Front', 'Back'] }];
  values[4] = 'add';
  values[6] = false;
  values[20] = 1;
  values[21] = 1;
  const tree = flatten(f.render(values));
  const fields = tree.find((node) => node.type.name === 'Fields');
  const [row] = fields.type(fields.props);
  row.props.perform = (operation) => operation();
  const rich = flatten(f.nested(row, [false]));
  assert.ok(rich.some((node) => node.props.contentEditable));
  assert.ok(rich.some((node) => node.props.title === 'Bold (Ctrl+B)'));
  const textarea = flatten(f.nested(row, [true])).find((node) => node.type === 'textarea');
  let prevented = false;
  const target = { value: '', selectionStart: 0, selectionEnd: 0, isConnected: true,
    ownerDocument: { getSelection: () => ({}), createElement: () => ({
      setAttribute(key, value) { this.outerHTML = `<img ${key}="${value}">`; }
    }) }, setRangeText(text) { this.value = text; } };
  textarea.props.onPaste({
    clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => ({
      size: 8,
      arrayBuffer: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer,
    }) }] },
    currentTarget: target,
    preventDefault: () => { prevented = true; },
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(prevented, true, 'the browser default paste is suppressed for images');
  assert.ok(f.calls.some(([, action, payload]) => action === 'ankiWorkspace/execute' && payload.args.action === 'media.add'),
    'the image is uploaded through media.add');
  assert.equal(target.value, '<img src="pasted-abc.png">', 'the field receives the inserted image markup');
});

test('field media preview lists local image references and skips external sources', () => {
  const f = fixture();
  const values = [];
  values[0] = { noteCount: 0, cardCount: 0, version: '26.05', undo: { available: false } };
  values[2] = [{ id: 1, name: 'Basic', type: 0, fields: ['Front'] }];
  values[4] = 'add';
  values[6] = false;
  values[20] = 1;
  const rows = (function () {
    const fields = flatten(f.render(values)).find((node) => typeof node.type === 'function' && node.type.name === 'Fields');
    assert.ok(fields, 'the add tab renders the Fields component');
    return fields.type(fields.props);
  })();
  const previewNode = rows.flatMap((row) => f.nested(row, [true]).children)
    .find((child) => child && typeof child.type === 'function' && child.type.name === 'MediaPreview');
  assert.ok(previewNode, 'each field renders a MediaPreview');
  const rendered = previewNode.type({
    html: '<p>hi</p><img src="pasted-abc.png"><img src="https://evil.example/x.png"><img src="../escape.png">',
    api: previewNode.props.api,
  });
  const chips = flatten(rendered).filter((node) => node && node.props && node.props['data-media']).map((node) => node.props['data-media']);
  assert.deepEqual(chips, ['pasted-abc.png'], 'only local media filenames are previewed');
});

function layoutFixture(tab = 'browse') {
  const f = fixture(), values = [];
  values[0] = { noteCount: 462, cardCount: 462, undo: { available: false } };
  values[1] = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `Deck ${i}`, total: 462 }));
  values[6] = false;
  values[4] = tab;
  values[14] = { total: 462, items: Array.from({ length: 50 }, (_, i) => ({
    id: i + 1, preview: '【游戏服务器】中文和 English NetDriver / NetConnection '.repeat(8),
    model: 'QuestionAndAnswer'.repeat(12), deck: '面试'.repeat(40), cards: [],
  })) };
  const tree = flatten(f.render(values));
  const css = tree.find((node) => node.type === 'style').children.join('');
  const rule = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp('(?:^|[}\\s])' + escaped + '\\{([^}]*)\\}'));
    assert.ok(match, `missing rule ${selector}`);
    return Object.fromEntries(match[1].split(';')
      .filter(Boolean).map((declaration) => {
        const colon = declaration.indexOf(':');
        return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()];
      }));
  };
  return { tree, rule };
}

test('fifty long result rows retain intrinsic height rather than shrinking into overlapping text', () => {
  const { tree, rule } = layoutFixture();
  const rows = tree.filter((node) => node.props.className === 'dsh-anki-note');
  assert.equal(rows.length, 50);
  assert.ok(rows.every((row) => flatten(row).some((node) => node.props.className === 'dsh-anki-note-meta')));
  const row = rule('.dsh-anki .dsh-anki-note');
  assert.equal(row.flex, '0 0 auto');
  assert.equal(row.height, 'auto');
  assert.equal(row['white-space'], 'normal');
  assert.equal(rule('.dsh-anki-list')['overflow'], 'auto');
  assert.equal(rule('.dsh-anki-preview')['-webkit-line-clamp'], '2');
  assert.equal(rule('.dsh-anki-note-meta')['overflow-wrap'], 'anywhere');
});

test('workspace contains the full-width navigation and independently scrollable note list', () => {
  const { tree, rule } = layoutFixture();
  assert.equal(rule('.dsh-anki').overflow, 'hidden');
  assert.equal(rule('.dsh-anki-list').overflow, 'auto');
  assert.ok(tree.some(node => node.type === 'nav'));
  assert.ok(tree.some(node => node.props.className === 'dsh-anki-results'));
  assert.ok(!tree.some(node => node.type === 'aside'));
});

test('deletion confirmation wraps long full deck names without horizontal overflow', () => {
  const { rule } = layoutFixture();
  assert.equal(rule('.dsh-anki-delete')['min-width'], '0');
  assert.equal(rule('.dsh-anki-delete')['overflow-wrap'], 'anywhere');
});

test('full-width deck table keeps every deck reachable', () => {
  const {tree} = layoutFixture('decks');
  assert.equal(tree.filter(node => node.props.className === 'anki-name').length,30);
  assert.ok(tree.some(node => node.props.className === 'anki-scroll'));
});
