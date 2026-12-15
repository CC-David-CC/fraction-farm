# Fraction Farm — core rules

Audience: grades 4–5. Learning target: fraction meaning, equivalence,
comparison, and simple addition with visual models.

## Canonical state

```
session = {
  version, seed, rngState, phase: "task" | "explain" | "done",
  plots: {id, kind, solved, stars}, plotIndex,
  task: fractionTask, attempts
}
fractionTask =
  | {kind: "shade",   denominator, target, chosen}
  | {kind: "equal",   fraction, choices: fraction[]}
  | {kind: "compare", left, right, choices: ["<", "=", ">"]}
  | {kind: "order",   choices: fraction[][]}
  | {kind: "add",     left, right, choices: fraction[]}
```

Shading and addition use 2–8 parts in grade 4 and 2–12 parts in grade 5.
Stored fractions use reduced `{numerator, denominator}` pairs. Reducing a
whole number yields denominator 1. Comparisons, ordering and distractors
may include improper fractions. Equivalence prompts double both terms
for display so that the matching reduced value looks different.

## Operations

- `shade(parts)` commits a whole-number count of shaded parts.
- `choose(index)` answers equal, compare, order, and add tasks.
- `explain()` moves to the visual model for one attempt, then returns.
- `nextPlot()` is legal only after `solved`.

## Rules and invariants

- Equivalence uses fully reduced canonical fractions; a choice that merely
  looks similar is not correct.
- Comparison uses common denominators; results never depend on floating point.
- Addition uses same-denominator pairs with sums `<= 1` in grade 4 and mixed
  results up to 2 in grade 5.
- Every generated task has exactly one canonical correct answer.
- Wrong answers preserve progress and show the same task with a worked model;
  no plot is ever lost.

## Win and loss

All 12 plots solved ends the session with stars by first-try success. There is
no dead-end; explain always offers a path forward.

## Seeded behavior

One RNG stream chooses plot kinds, denominators, numerators, and distractor
order. Deterministic given seed and action history.

## Snapshot

Store version, seed, RNG state, plot progress, current task, attempts, stars,
and phase. Validation rejects invalid part counts, non-integer shading, unreduced
or repeated choices, malformed orders and incorrect answer keys. If an
old core-2 order task has answer index −1 and every option is a distinct
unsorted permutation of the three displayed values, restore replaces the
last distractor with the sorted answer. This preserves the plot, hint,
score and RNG state. No file changes until the next save.

## Pure tests before a view

- Generator produces legal denominators and exactly one correct choice.
- Reduction and equivalence, including the same fraction written differently.
- Compare/order agree with a whole-number cross-product check.
- Same-denominator addition never uses float arithmetic.
- Wrong answers preserve the task and transition to the worked model.
- Snapshot round-trip and rejection of malformed tasks.
