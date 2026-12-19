import test from "node:test";
import assert from "node:assert/strict";
import {
  inheritedExtraSet,
  mergeTemplateAndSavedSet,
  previousWorkingSet,
  selectWorkingHistorySource,
  shouldKeepRemovedWarmup,
  workingHistoryBySetNumber,
} from "../lib/legacy/exercise-history.js";

const row = (reps) => ({ reps: String(reps), weight_lb: 0 });

test("pull-ups prefill from global per-exercise history, never a same-workout snapshot", () => {
  const lastSession = {
    "Pull-Ups|working|0": row(3),
    "Pull-Ups|working|1": row(2),
    "Pull-Ups|working|2": row(1),
  };
  const globalHints = {
    "Pull-Ups|working|0": row(4),
    "Pull-Ups|working|1": row(4),
    "Pull-Ups|working|2": row(3),
    "Pull-Ups|working|3": row(2),
  };

  const source = selectWorkingHistorySource("Pull-Ups", lastSession, globalHints);
  const history = workingHistoryBySetNumber("Pull-Ups", source);

  assert.deepEqual(Object.keys(history).map(Number), [0, 1, 2, 3]);
  assert.equal(history[0].reps, "4");
  assert.equal(history[3].reps, "2");
});

test("a missing pull-up role stays empty instead of repeating another set", () => {
  const history = { 1: row(2), 2: row(1) };

  assert.equal(previousWorkingSet("Pull-Ups", history, 0, 1).reps, "2");
  assert.equal(previousWorkingSet("Pull-Ups", history, 1, 2).reps, "1");
  assert.equal(previousWorkingSet("Pull-Ups", history, 2, 3), null);
});

test("other exercises retain global hints and last-set fallback", () => {
  const lastSession = { "Lat Pulldown|working|1": row(8) };
  const globalHints = { "Lat Pulldown|working|1": row(10) };
  const source = selectWorkingHistorySource("Lat Pulldown", lastSession, globalHints);
  const history = workingHistoryBySetNumber("Lat Pulldown", source);

  assert.equal(history[1].reps, "10");
  assert.equal(previousWorkingSet("Lat Pulldown", history, 2, 3).reps, "10");
});

test("renamed exercises prefill from history saved under the old name", () => {
  const lastSession = {};
  const globalHints = {
    "Bench-Supported Dumbbell Wrist Curls|working|1": row(20),
    "Bench-Supported Dumbbell Wrist Curls|working|2": row(18),
  };
  const source = selectWorkingHistorySource("Bench-Supported Cable Wrist Curls", lastSession, globalHints);
  const history = workingHistoryBySetNumber("Bench-Supported Cable Wrist Curls", source);

  assert.equal(history[1].reps, "20");
  assert.equal(history[2].reps, "18");
});

test("current-name history wins per set over old-name rows", () => {
  const source = {
    "Bench-Supported Dumbbell Wrist Curls|working|1": row(20),
    "Bench-Supported Cable Wrist Curls|working|1": row(25),
    "Bench-Supported Dumbbell Wrist Curls|working|2": row(18),
  };
  const history = workingHistoryBySetNumber("Bench-Supported Cable Wrist Curls", source);

  assert.equal(history[1].reps, "25");
  assert.equal(history[2].reps, "18");
});

test("stale uncompleted pull-up previews are replaced on hydration", () => {
  const template = { kind: "work", idx: 3, setNumber: 3, lastReps: null, reps: null, completed: false };
  const saved = { kind: "work", idx: 3, setNumber: 3, lastReps: 5, reps: null, completed: false };

  const merged = mergeTemplateAndSavedSet("Pull-Ups", template, saved);

  assert.equal(merged.lastReps, null);
  assert.equal(merged.reps, null);
});

test("completed pull-up results from today remain intact", () => {
  const template = { kind: "work", idx: 3, setNumber: 3, lastReps: null, reps: null, completed: false };
  const saved = { kind: "work", idx: 3, setNumber: 3, lastReps: 5, reps: 2, completed: true };

  const merged = mergeTemplateAndSavedSet("Pull-Ups", template, saved);

  assert.equal(merged.lastReps, 5);
  assert.equal(merged.reps, 2);
  assert.equal(merged.completed, true);
});

test("an untouched empty cable preview accepts a newly available bootstrap", () => {
  const template = { kind: "work", idx: 1, setNumber: 1, weight: 70, lastWeight: 70, lastReps: 10, reps: null, completed: false };
  const saved = { kind: "work", idx: 1, setNumber: 1, weight: 0, lastWeight: null, lastReps: null, reps: null, completed: false };

  const merged = mergeTemplateAndSavedSet("Lat Pulldown", template, saved);

  assert.equal(merged.weight, 70);
  assert.equal(merged.lastWeight, 70);
  assert.equal(merged.lastReps, 10);
});

test("a cable weight selected today is not overwritten by bootstrap history", () => {
  const template = { kind: "work", idx: 1, setNumber: 1, weight: 70, lastWeight: 70, lastReps: 10, reps: null, completed: false };
  const saved = { kind: "work", idx: 1, setNumber: 1, weight: 80, lastWeight: null, lastReps: null, reps: null, completed: false };

  const merged = mergeTemplateAndSavedSet("Lat Pulldown", template, saved);

  assert.equal(merged.weight, 80);
});

test("an untouched removed low-row warm-up is dropped on reload", () => {
  const saved = { kind: "warmup", reps: null, completed: false, active: true };

  assert.equal(shouldKeepRemovedWarmup("Low Row", saved), false);
});

test("a completed removed low-row warm-up remains in today's session", () => {
  const saved = { kind: "warmup", reps: 10, completed: true, logged_at: "2026-07-14T15:00:00.000Z" };

  assert.equal(shouldKeepRemovedWarmup("Low Row", saved), true);
});

test("only stale extra pushdown and shrug previews disappear on resume", () => {
  const extra = { lastReps: 9, reps: null, completed: false };
  for (const name of ["Cable Shrugs", "Cable Tricep Pushdowns"]) {
    assert.equal(inheritedExtraSet(name, extra), true);
    for (const patch of [{ completed: true }, { reps: 11 }, { lastReps: null }, { manualWeight: true }, { rir: 0 }]) {
      assert.equal(inheritedExtraSet(name, { ...extra, ...patch }), false);
    }
  }
  assert.equal(inheritedExtraSet("Calf Raises", extra), false);
});
