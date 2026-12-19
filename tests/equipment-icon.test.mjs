import { savedSetsForExercise } from "../lib/legacy/exercise-renames.js";
import { mergeTemplateAndSavedSet } from "../lib/legacy/exercise-history.js";
import test from "node:test";
import assert from "node:assert/strict";
import { equipmentKind, setupFor } from "../lib/home-gym.js";
import { exerciseLibrary, programWorkouts } from "../lib/program-builder.js";
import { cableMode } from "../lib/legacy/cable-stack.js";

test("home stations remain distinct from weight controls", () => {
  const kind = name => equipmentKind({ name });
  for (const name of ["Barbell Back Squat", "Standing Overhead Press", "Dips", "Pull-Ups"]) assert.equal(kind(name), "barbell");
  for (const name of ["Cable Chest Fly", "Dumbbell Hammer Curls", "Incline DB Curls", "Bench-Supported Dumbbell Wrist Curls"]) assert.equal(kind(name), "cable");
  assert.equal(kind("Dragon Fly Progression"), "bench");
  assert.equal(kind("Decline Abs Crunches"), "decline");
  assert.equal(equipmentKind(null), null);
  assert.equal(equipmentKind({ name: "Mystery Lift", equipment: "cable" }), "cable");
});

test("saved Speediance lifts retain sets and order without borrowing barbell loads", () => {
  for (const [id, name] of [["strength-b", "Cable Romanian Deadlift"], ["strength-accessories-2", "Cable Shrugs"]]) {
    assert.equal(exerciseLibrary().get(name).equipment, "cable");
    const names = [name, "Bench-Supported Cable Wrist Curls", "Dragon Fly Progression", "Decline Abs Crunches"];
    const exercises = names.map(name => ({ name, sets: Array(4).fill([6,10]), rest: 90, warmups: [] }));
    const workout = programWorkouts({ program_builder: { version: 2, workouts: { [id]: { exercises } } } }).find(w => w.id === id);
    assert.deepEqual(workout.exercises.map(ex => ex.name), names.map(n => n === "Dragon Fly Progression" ? "Dragon Flags" : n));
    const lift = workout.exercises[0];
    assert.equal(lift.equipment, "cable");
    assert.deepEqual(lift.defaultWork, [null,null,null,null]);
    assert.equal(lift.loadProgression, undefined);
    assert.equal(cableMode(name), "barbell");
    assert.equal(setupFor(lift), name === "Cable Shrugs" ? "Floor · dual handles" : "Floor · long bar");
  }
});

test("Dragon Flags reopen completed sets without the old stage", () => {
  const name = "Dragon Flags";
  const saved = { "Dragon Fly Progression": [{ completed: true, reps: 7, grip: "single-leg" }] };
  const [set] = savedSetsForExercise(saved, name);
  const restored = mergeTemplateAndSavedSet(name, { name, kind: "work", setNumber: 1 }, set);
  assert.equal(restored.completed, true);
  assert.equal(restored.reps, 7);
  assert.equal(restored.grip, null);
  assert.equal(restored.saveExerciseName, name);
  assert.equal(exerciseLibrary().get(name).repsOnly, true);
  assert.equal(exerciseLibrary().get(name).stages, undefined);
});

test("REP rack cable pulls use rack setup cues even on saved cable exercises", () => {
  for (const [name, cue] of [
    ["Lat Pulldown", "High pulley · long bar"],
    ["V Bar Lat Pulldown", "High pulley · V-bar"],
    ["Neutral-Grip Lat Pulldown", "High pulley · neutral grip"],
    ["Low Row", "Low pulley"],
  ]) {
    const exercise = { name, equipment: "cable" };
    assert.equal(equipmentKind(exercise), "barbell");
    assert.equal(setupFor(exercise), cue);
  }
});
