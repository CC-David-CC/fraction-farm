import assert from 'node:assert/strict';
import test from 'node:test';
import {mount} from '../index.mjs';
import {FractionFarmSession} from '../model.mjs';

class Element {
  children = [];
  constructor(tag, className = '', textContent = '') {
    Object.assign(this, {tag, className, textContent});
  }
  append(...items) {
    for (const item of items) {
      item.parentElement = this;
      this.children.push(item);
    }
  }
  replaceChildren(...items) { this.children = []; this.append(...items); }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(type, listener) { this['on' + type] = listener; }
  flat() { return [this, ...this.children.flatMap(item => item.flat())]; }
}

async function openSaved(t, completed = false) {
  const oldDocument = globalThis.document;
  globalThis.document = {createElement: tag => new Element(tag)};
  t.after(() => {
    if (oldDocument) globalThis.document = oldDocument;
    else delete globalThis.document;
  });
  const original = new FractionFarmSession('saved');
  while (completed && original.phase === 'task') {
    const task = original.current;
    assert.ok(original.answer(task.target ?? task.answer ?? task.answerIndex).correct);
  }
  const owner = 'player', session = {}, path = 'Rounds/Spring.fraction-farm.json';
  const sha256 = '1'.repeat(64), nextHash = '2'.repeat(64);
  const data = new Map([[path, {sha256, text:original.encodeSave()}]]);
  const writes = [], prompts = [], confirmations = [];
  let writer, discard = false, leaf;
  const context = {
    owner, valid: () => true,
    registerFileWriter(fn) { writer = fn; return () => { writer = undefined; }; },
    files: {
      read: async key => ({data:new TextEncoder().encode(data.get(key).text),sha256:data.get(key).sha256}),
      write: async (key, blob, expected) => {
        writes.push([key, expected]);
        if ((data.get(key)?.sha256 ?? null) !== expected) throw Error('That file already exists.');
        const record = {text:await blob.text(),sha256:nextHash};
        data.set(key, record);
        return record;
      },
    },
  };
  const host = {
    session: () => session,
    w:{launchContext:{storage:'account', owner, path, sha256}},
    storage:{
      workspaceFileContext: async () => context,
      workspaceOwner: () => owner,
      pickWorkspaceFile: async () => '/Rounds',
    },
    ui:{
      make: (...args) => new Element(...args),
      confirm: async message => { confirmations.push(message); return discard; },
      prompt: async (message, options) => { prompts.push(options.value); return leaf; },
    },
    desktop:{updateAccountFileBinding(w, resource) {
      assert.equal(resource.owner, owner);
      if (resource.path === null) {
        assert.equal(resource.sha256, null);
        delete w.launchContext;
      } else w.launchContext = {storage:'account', ...resource};
    }},
  };
  const app = mount(host);
  await app.ready;
  t.after(() => app.dispose());
  const get = predicate => app.element.flat().find(predicate);
  const click = text => get(el => el.tag === 'button' && el.textContent === text).onclick();
  const grade = get(el => el.tag === 'select');
  const status = get(el => el.role === 'status');
  assert.equal(status.textContent, 'Opened Spring.fraction-farm.json');
  return {
    app, grade, status, data, writes, prompts, confirmations, old:original.encodeSave(), path,
    allowDiscard() { discard = true; },
    bound: () => host.w.launchContext?.path,
    click, transfer: () => writer(), changeGrade() { grade.value = '5'; return grade.onchange(); },
    async save(name) {
      leaf = name;
      click('Save');
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

for (const action of ['New Field', 'Grade 5', 'Plant Another Season']) {
  test(action + ' starts an untitled game and cannot overwrite the prior file', async t => {
    const f = await openSaved(t, action === 'Plant Another Season');
    assert.equal(f.bound(), f.path);
    const prior = f.app.session;
    assert.equal(await (action === 'Grade 5' ? f.changeGrade() : f.click(action)), true);
    assert.notEqual(f.app.session, prior);
    assert.equal(f.grade.value, action === 'Grade 5' ? '5' : '4');
    assert.equal(f.app.session.index, 0);
    assert.equal(f.status.textContent, '');
    assert.equal(f.bound(), undefined);
    assert.equal(await f.app.requestClose(), true);
    assert.deepEqual(f.confirmations, []);
    const resume = await f.transfer();
    resume();
    assert.deepEqual(f.writes, []);
    f.app.session.answer(f.app.session.current.target);
    await assert.rejects(f.transfer(), /Save your game/);
    assert.deepEqual(f.writes, []);
    await f.save(null);
    assert.deepEqual(f.writes, []);
    await f.save('Spring');
    assert.match(f.status.textContent, /already exists/);
    assert.equal(f.bound(), undefined);
    assert.deepEqual(f.writes, [[f.path, null]]);
    await f.save('Summer');
    assert.deepEqual(f.prompts, Array(3).fill('Fraction Farm.fraction-farm.json'));
    const fresh = 'Rounds/Summer.fraction-farm.json';
    assert.equal(f.bound(), fresh);
    assert.deepEqual(f.writes[1], [fresh, null]);
    f.app.session.hint();
    const finish = await f.transfer();
    finish();
    assert.deepEqual(f.writes[2], [fresh, '2'.repeat(64)]);
    assert.equal(f.data.get(fresh).text, f.app.session.encodeSave());
    assert.equal(f.data.get(f.path).text, f.old);
  });
}

test('cancelling a grade change keeps progress, grade and file, then discard detaches safely', async t => {
  const f = await openSaved(t);
  f.app.session.answer(f.app.session.current.target);
  const dirty = f.app.session.encodeSave();
  assert.equal(await f.changeGrade(), false);
  assert.equal(f.bound(), f.path);
  assert.equal(f.grade.value, '4');
  assert.equal(f.app.session.encodeSave(), dirty);
  assert.equal(f.status.textContent, 'Opened Spring.fraction-farm.json');
  f.allowDiscard();
  assert.equal(await f.changeGrade(), true);
  assert.equal(f.bound(), undefined);
  assert.equal(f.grade.value, '5');
  assert.deepEqual(f.confirmations, Array(2).fill('Discard unsaved game progress?'));
  assert.equal(f.data.get(f.path).text, f.old);
  assert.deepEqual(f.writes, []);
});
