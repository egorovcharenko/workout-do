import test from "node:test";
import assert from "node:assert/strict";
import { PLATE_COLORS } from "../components/session/plateColors.js";
import { barPreview, platePlan, repOptions, sessionHighlights } from "../lib/legacy/gym-display.js";

test("V3 changes plates from the actual previous stack, outside first", () => {
  const exercise = { isBarbell: true, sets: [{weight:45}, {weight:95}, {weight:135}] };
  assert.equal(platePlan(exercise, 0), "Empty bar");
  assert.equal(platePlan(exercise, 1), "Per side · 25 lb");
  const last = { exercise, set:{barPlates:[45, 10, 5]} };
  assert.equal(platePlan(exercise, 1, last), "Remove 5 + 10 + 45 lb → Add 25 lb per side");
  assert.equal(platePlan(exercise, 1, {exercise, set:{barPlates:[25]}}), "Keep the same plates");
  assert.equal(platePlan({isBarbell:false}, 0), null);
});

test("V3 rep choices respect low targets, prior results, and high suggestions", () => {
  assert.deepEqual(repOptions({repGuidance:{suggested:1}}), [1,2,3,4,5]);
  assert.equal(repOptions({repGuidance:{suggested:25,previous:{reps:20}}})[2], 25);
  assert.equal(repOptions({repGuidance:{previous:{reps:7}}})[2], 7);
});

test("V3 highlights only record improvements with prior history", () => {
  assert.deepEqual(sessionHighlights([], {
    Squat:[{value:125},{value:130}], Press:[{value:45}], Bench:[{value:90},{value:90}]
  }).records, ["Squat · 130 lb"]);
});

test("V3 next-session guidance requires all group sets and respects effort", () => {
  const offer = { setNumbers:[1,2], required:2, qualifying:1, upper:8, weight:150, fromWeight:145, reps:5, groupLabel:"S1–S2" };
  const sets = [1,2].map(setNumber => ({setNumber, kind:"work", completed:true, reps:8, repGuidance:{loadProgression:offer}}));
  const next = () => sessionHighlights([{name:"Squat", sets}], {}).next;
  assert.equal(next().length, 1);
  assert.match(next()[0], /150 lb/);
  sets[1].rir = "0";
  assert.match(next()[0], /145 lb/);
  sets[1].completed = false;
  assert.deepEqual(next(), []);
});

import React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { readFileSync } from "node:fs";
import { recapLoadLabel } from "../lib/legacy/workout-recap.js";
import { platesForExerciseSet } from "../lib/legacy/bar-stack.js";

test("gym layout renders the real timeline, active rep buttons and recovery", () => {
  function component(file, deps) {
    const source = readFileSync(new URL("../components/session/" + file + ".jsx", import.meta.url), "utf8");
    const exportsMap = {};
    const js = ts.transpileModule(source, { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    }}).outputText;
    new Function("exports", "require", js)(exportsMap, key => ({ react: React, "react/jsx-runtime": jsx, ...deps })[key]);
    return exportsMap[file];
  }
  const empty = () => null;
  const ExerciseNav = component("ExerciseNav", {
    "@/lib/legacy/shared": { T: {} }, "./ExerciseNavRow": { ExerciseNavRow: () => "Timeline row" },
  });
  const GymSession = component("GymSession", {
    "@/lib/legacy/shared": { TEST_MODE: true }, "@/lib/legacy/bar-stack": { platesForExerciseSet },
    "./plateColors": { PLATE_COLORS }, "@/lib/legacy/gym-display": { barPreview, repOptions }, "@/lib/legacy/workout-recap": { recapLoadLabel },
    "./ActiveSetBlock": { EquipmentControls: empty }, "./EquipmentIcon": { EquipmentIcon: empty },
    "./LoadProgression": { LoadProgression: empty }, "./RirSelector": { RirSelector: empty },
  });
  const exercises = [{ name: "Squat", isBarbell: true, sets: [{ active: true, kind: "work", weight: 135, lastReps: 8 }] }];
  const timeline = React.createElement(ExerciseNav, { exercises, shownIdx: 0, currentIdx: 0 });
  const render = rest => renderToStaticMarkup(React.createElement(GymSession, { exercises, index: 0, timeline, remaining: 60, rest }));
  const lift = render(null);
  assert.match(lift, /Timeline row/);
  assert.match(lift, /Log 8 reps/);
  assert.match(lift, /Per side · 45 lb/);
  assert.equal(lift.match(/>45<\/text>/g).length, 2);
  assert.ok(lift.includes(PLATE_COLORS[45].bg));
  const recovering = render({ total: 90, left: 65 });
  assert.match(recovering, /1:05/);
  assert.doesNotMatch(recovering, /Log 8 reps/);
});

test("preview highlights only plates added after the retained stack", () => {
  const exercise = { isBarbell:true, sets:[{weight:95},{weight:115}] };
  const plan = barPreview(exercise, 1, {exercise, set:{barPlates:[25]}});
  assert.deepEqual(plan, {target:[25,10], shared:1, label:"Add 10 lb per side"});
});
