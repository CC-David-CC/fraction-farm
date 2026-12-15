import assert from "node:assert/strict";
import test from "node:test";
import {FractionFarmSession as Session, equivalentPrompt} from "../model.mjs";
import {mount} from "../index.mjs";

// Solve by the visible math. A hidden answerIndex of -1 must never count as a win.
function compare(a, b) {
  return a.numerator * b.denominator - b.numerator * a.denominator;
}

function solve(task) {
  if (task.kind === "shade") return task.target;
  if (task.kind === "compare") {
    const result = ["<", "=", ">"][1 + Math.sign(compare(task.left, task.right))];
    assert.ok(task.choices.includes(result));
    return result;
  }
  const matches = task.choices.map((choice, i) => {
    if (task.kind === "order") {
      assert.deepEqual([...choice].sort(compare), task.fractions);
      return compare(choice[0], choice[1]) < 0 && compare(choice[1], choice[2]) < 0 ? i : -1;
    }
    if (task.kind === "equal") return compare(task.fraction, choice) === 0 ? i : -1;
    assert.equal(task.kind, "add");
    const {left: a, right: b} = task;
    return compare({numerator: a.numerator * b.denominator + b.numerator * a.denominator,
      denominator: a.denominator * b.denominator}, choice) === 0 ? i : -1;
  }).filter(index => index !== -1);
  assert.equal(matches.length, 1);
  return matches[0];
}

function reopen(session) {
  const restored = Session.fromSave(session.encodeSave());
  assert.deepEqual(restored.state, session.state);
  assert.deepEqual(restored.report, session.report);
  return restored;
}

for (const grade of [4, 5]) {
  test(`grade ${grade}: 128 farms reopen at every plot and end with 12 independently solved questions`, () => {
    for (let i = 0; i < 128; i++) {
      const seed = `farm-${1797348541000 + i}`;
      let session = new Session(seed, grade);
      const twin = new Session(seed, grade);
      for (let index = 0; index < 12; index++) {
        assert.equal(session.index, index);
        session = reopen(session);
        assert.deepEqual(session.current, twin.current);
        const value = solve(session.current);
        assert.ok(session.answer(value).correct);
        twin.answer(value);
      }
      assert.equal(reopen(session).stars, 3);
      assert.equal(session.phase, "done");
    }
  });

  test(`grade ${grade}: hints, misses, explanations and retries survive file round trips`, () => {
    for (let i = 0; i < 24; i++) {
      let session = new Session(`retry-${i}`, grade);
      for (let index = 0; index < 12; index++) {
        if (session.current.kind !== "shade") {
          assert.ok(session.hint());
          assert.equal(session.current.choices.length, 2);
          assert.equal(session.hint(), null);
        }
        session = reopen(session);
        const task = session.current;
        const right = solve(task);
        const wrong = task.kind === "shade" ? 0 :
          task.kind === "compare" ? task.choices.find(sign => sign !== right) : 1 - right;
        const miss = session.answer(wrong);
        assert.equal(miss.correct, false);
        session = reopen(session);
        assert.equal(session.index, index);
        assert.equal(session.phase, "explain");
        assert.equal(session.explanation, miss.model);
        assert.deepEqual(session.current, task);
        solve(session.related);
        session.continueAfterMiss();
        session = reopen(session);
        assert.ok(session.answer(solve(session.current)).correct);
      }
      assert.equal(reopen(session).stars, 1);
    }
  });
}

function orderSave() {
  const session = new Session("legacy", 4);
  while (session.index < 8) session.answer(solve(session.current));
  return JSON.parse(session.encodeSave());
}

function legacyChoices(task, hinted) {
  const [a, b, c] = task.fractions;
  task.choices = [[c, b, a], [b, a, c], [a, c, b]].slice(0, hinted ? 2 : 3);
  task.answerIndex = -1;
}

test("repair a missing order option in saved core-2 games without resetting the plot or RNG", () => {
  for (const hinted of [false, true]) {
    const save = orderSave();
    legacyChoices(save.payload.current, hinted);
    const restored = Session.fromSave(JSON.stringify(save));
    assert.equal(restored.index, 8);
    assert.equal(restored.current.choices.length, hinted ? 2 : 3);
    assert.equal(restored.state.rngState, save.payload.rngState);
    const answer = solve(reopen(restored).current);
    restored.answer((answer + 1) % restored.current.choices.length);
    const miss = JSON.parse(restored.encodeSave());
    legacyChoices(miss.payload.current, hinted);
    legacyChoices(miss.payload.related, false);
    const retry = Session.fromSave(JSON.stringify(miss));
    assert.equal(retry.phase, "explain");
    solve(retry.current);
    retry.continueAfterMiss();
    assert.ok(retry.answer(solve(retry.current)).correct);
    assert.equal(reopen(retry).index, 9);
  }
});

test("reject corrupt permutations, indices, denominators, duplicate values and incorrect answers", () => {
  function rejects(saved, ...changes) {
    for (const change of changes) {
      const copy = structuredClone(saved);
      change(copy.payload.current);
      assert.throws(() => Session.fromSave(JSON.stringify(copy)), /Invalid active/);
    }
  }
  rejects(orderSave(),
    t => { t.answerIndex = -1; },
    t => { t.choices[0] = t.choices[1]; },
    t => { legacyChoices(t, true); t.choices[0][1] = t.choices[0][0]; },
    t => { legacyChoices(t, false); t.choices[2] = t.choices[1]; });
  const session = new Session("farm-1797348541000", 4);
  session.answer(solve(session.current));
  for (const index of [1, 3]) {
    while (session.index < index) session.answer(solve(session.current));
    session.hint();
    rejects(JSON.parse(session.encodeSave()),
      t => { t.answerIndex = 2; },
      t => { t.answerIndex = 1 - t.answerIndex; },
      t => { t.choices[0] = t.choices[1]; },
      t => { t.choices[0].denominator = 0; },
      t => { t.choices[0] = {numerator: 2, denominator: 2}; });
  }
  assert.deepEqual(reopen(session).current.choices[solve(session.current)], {numerator: 1, denominator: 1});
});

test("the mounted game explains a miss, shows equivalent expressions and removes comparison distractors", () => {
  const game = mount({ui: {make(tagName, className, textContent) {
    return {tagName, className, textContent, children: [], append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; }};
  }}});
  function find(root, name) {
    return [root, ...root.children.flatMap(node => find(node, name))].filter(node => node.className?.split(" ").includes(name));
  }
  const all = name => find(game.element, name);
  const one = name => all(name)[0];
  assert.equal(one("farm-btn-secondary").hidden, true);
  one("farm-submit-btn").onclick();
  assert.equal(one("farm-explain").children[1].textContent, game.session.explanation);
  one("farm-explain").children[2].onclick();
  one("shade-adjust").children[1].onclick();
  assert.match(one("shade-counter").textContent, /shaded: 1 /);
  one("shade-adjust").children[0].onclick();
  all("fraction-segment")[game.session.current.target - 1].onclick();
  one("farm-submit-btn").onclick();
  const task = game.session.current;
  assert.equal(task.kind, "equal");
  assert.ok(one("task-prompt").textContent.includes(equivalentPrompt(task.fraction)));
  assert.ok(!all("farm-choice-btn").some(btn => btn.textContent === equivalentPrompt(task.fraction)));
  all("farm-choice-btn")[solve(task)].onclick();
  assert.equal(game.session.current.kind, "compare");
  one("farm-btn-secondary").onclick();
  assert.deepEqual(all("farm-choice-btn").map(btn => btn.textContent), game.session.current.choices);
  assert.equal(all("farm-choice-btn").length, 2);
  assert.equal(one("farm-btn-secondary").disabled, true);
  game.dispose();
});
