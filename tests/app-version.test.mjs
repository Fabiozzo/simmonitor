import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const appShellSource = html.match(/const AppShell = \{[\s\S]*?\n\};/)[0];

function loadAppShell(remote, local = '2.18-dev') {
  const elements = {
    updBox: {hidden:true},
    updTxt: {textContent:''},
    appVerState: {textContent:''},
  };
  const app = runInNewContext(appShellSource + '\nAppShell', {
    APP_VERSION: local,
    fetch: async () => ({ok:true, text:async () => `const APP_VERSION = '${remote}';`}),
    document: {getElementById: id => elements[id]},
    T: text => text,
  });
  return {app, elements};
}

test('compares development and release versions by numeric components first', () => {
  const {app} = loadAppShell();
  assert.ok(app.cmp('2.19-dev', '2.18-dev') > 0);
  assert.ok(app.cmp('2.9-dev', '2.10-dev') < 0);
  assert.ok(app.cmp('2.18-dev', '2.17') > 0);
  assert.ok(app.cmp('2.19.1-dev', '2.19') > 0);
  assert.ok(app.cmp('3.0-dev', '2.99') > 0);
  assert.equal(app.cmp('2.19.0', '2.19'), 0);
  assert.equal(app.cmp('2.19.0-dev', '2.19-dev'), 0);
  assert.ok(app.cmp('2.19-dev', '2.19') < 0);
  assert.ok(app.cmp('2.19', '2.19-dev') > 0);
});

test('home update banner shows a newer development version', async () => {
  const {app, elements} = loadAppShell('2.19-dev');
  await app.check();
  assert.equal(elements.updBox.hidden, false);
  assert.match(elements.updTxt.textContent, /2\.19-dev$/);
});

test('home update banner shows the final release over its development build', async () => {
  const {app, elements} = loadAppShell('2.18');
  await app.check();
  assert.equal(elements.updBox.hidden, false);
  assert.match(elements.updTxt.textContent, /2\.18$/);
});

test('home banner stays hidden for an older or identical version', async () => {
  for (const remote of ['2.17', '2.17-dev', '2.18-dev', '2.18.0-dev']) {
    const {app, elements} = loadAppShell(remote);
    await app.check();
    assert.equal(elements.updBox.hidden, true);
    assert.equal(elements.appVerState.textContent, 'Aggiornata');
  }
});

test('malformed or unsupported versions leave the home status alone', async () => {
  for (const remote of ['3.foo', '3..0', '3.0-beta', '3.0-dev-dev']) {
    const {app, elements} = loadAppShell(remote);
    assert.equal(app.cmp(remote, '2.18-dev'), null);
    await app.check();
    assert.equal(elements.updBox.hidden, true);
    assert.equal(elements.appVerState.textContent, '');
  }
});

test('2.20.1-dev is offered to 2.20-dev as a patch update', async () => {
  const {app,elements}=loadAppShell('2.20.1-dev','2.20-dev');
  await app.check();
  assert.equal(elements.updBox.hidden,false);
  assert.match(elements.updTxt.textContent,/2\.20\.1-dev$/);
});
