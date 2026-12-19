import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { programWorkouts } from '../lib/program-builder.js';
import * as block from '../lib/training-block.js';
import * as sharedModule from '../lib/legacy/shared.js';
const shared = { ...sharedModule, BLOCK_WORKOUTS: sharedModule.LEGACY_BLOCK_WORKOUTS };
import * as duration from '../lib/legacy/duration-estimates.js';
import * as belt from '../lib/legacy/belt-load.js';
import * as logging from '../lib/legacy/set-logging.js';
import * as history from '../lib/legacy/exercise-history.js';
import * as renames from '../lib/legacy/exercise-renames.js';
import * as cableStackModule from '../lib/legacy/cable-stack.js';
import { exerciseHintsWithDeloadBootstrap } from '../lib/legacy/exercise-hints.js';
import { withRepGuidance } from '../lib/legacy/rep-guidance.js';

const run = block.createTrainingBlock('2026-09-06', 'run-one', '2026-09-05');
const settings = { workout_plan: '[{"workout":"RDL Focus"}]', bodyweight: '165', training_block: JSON.stringify(run) };
const workout = id => shared.BLOCK_WORKOUTS.find(w => w.id === id);
const benchRow = (weight, number = 1, reps = '8') => ({ exercise: 'Barbell Bench Press', set_type: 'working', set_number: number, weight_lb: weight, reps });
const session = (name, date, sets, extra = {}) => ({ id: date + name, workout_name: name, date, sets, finished_at: date + 'T12:00:00Z', state_json: JSON.stringify({ trainingBlock: run }), ...extra });

function loadModule(path, dependencies, globals = {}) {
  const exports = {};
  const source = fs.readFileSync(new URL(path, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(compiled, { exports, require: id => {
    assert.ok(id in dependencies, `Unexpected dependency ${id}`);
    return dependencies[id];
  }, console, ...globals });
  return exports;
}

const utils = loadModule('../lib/legacy/session-utils.js', {
  './shared': shared, './session-persistence': { loadBodyweight: () => 165 },
  './duration-estimates': duration,
  './belt-load': belt, './set-logging': logging, './exercise-history': history, './cable-stack': cableStackModule,
  './exercise-renames': renames,
});
const plain = value => JSON.parse(JSON.stringify(value));
const workSets = (exercises, name) => exercises.find(ex => ex.name === name).sets.filter(s => s.kind === 'work');

test('scheduled block starts tomorrow, includes rest days, and expires after exactly 28 calendar days', () => {
  const before = JSON.stringify(settings);
  assert.equal(block.trainingBlockStatus(settings, '2026-09-05').status, 'scheduled');
  for (let day = 0; day < 28; day++) {
    const status = block.trainingBlockStatus(settings, block.addCalendarDays(run.startDate, day));
    assert.equal(status.status, 'active');
    assert.equal(status.day, day + 1);
    assert.equal(status.workoutId, block.TRAINING_BLOCK_ROTATION[day % 6]);
  }
  assert.equal(block.trainingBlockStatus(settings, '2026-10-03').workoutId, 'strength-b');
  assert.equal(block.trainingBlockStatus(settings, '2026-10-04').status, 'ended');
  assert.equal(block.upcomingBlockDays(run, '2026-10-03').length, 0);
  assert.equal(JSON.stringify(settings), before, 'Expiry must not rewrite the saved regular plan');
  assert.equal(block.addCalendarDays('2026-10-20', 28), '2026-11-17', 'DST must not shorten the block');
});

test('invalid and cancelled blocks safely use the regular program', () => {
  for (const raw of ['{', '{}', JSON.stringify({ ...run, returnDate: '2026-10-05' })]) {
    assert.equal(block.trainingBlockStatus({ training_block: raw }).status, 'available');
  }
  assert.throws(() => block.createTrainingBlock('2026-02-30', 'x', '2026-01-01'));
  assert.throws(() => block.createTrainingBlock('2026-09-04', 'x', '2026-09-05'));
  assert.equal(block.trainingBlockStatus({ training_block: { ...run, status: 'ended' } }, '2026-09-07').status, 'ended');
});

test('A and B use their agreed loads and set counts without importing regular progression or extra sets', () => {
  const regularBefore = JSON.stringify(shared.WORKOUTS);
  const a = utils.flattenTemplate(workout('strength-a'), {}, {});
  const b = utils.flattenTemplate(workout('strength-b'), {}, {});
  assert.equal(a.flatMap(ex => ex.sets).filter(s => s.kind === 'work').length, 12);
  assert.equal(b.flatMap(ex => ex.sets).filter(s => s.kind === 'work').length, 11);
  assert.deepEqual(plain(workSets(a, 'Barbell Back Squat').map(s => [s.weight, s.targetRepRange])), [[135, [5, 8]], [115, [8, 10]], [115, [8, 10]]]);
  assert.deepEqual(plain(workSets(a, 'Barbell Bench Press').map(s => s.weight)), [135, 135, 135]);
  assert.deepEqual(plain(workSets(b, 'Barbell Bench Press').map(s => s.weight)), [150, 135, 135]);
  assert.deepEqual(plain(workSets(b, 'Barbell Back Squat').map(s => [s.weight, s.lastReps])), [[115, 6], [115, 6]]);
  for (const exercises of [a, b]) {
    assert.deepEqual(plain(workSets(exercises, 'Pull-Ups').map(s => [s.setNumber, s.weight, s.lastReps])), [[1, 0, null], [2, 0, null], [3, 0, null], [4, 0, null]]);
    const pullUps = exercises.find(ex => ex.name === 'Pull-Ups');
    assert.equal(pullUps.repRange, '1–2 RIR');
    assert.ok(pullUps.sets.every(s => s.targetRepRange == null));
    assert.ok(exercises.every(ex => !ex.progression));
  }
  const historyHints = { __counts: { 'Barbell Bench Press': 8 } };
  for (let i = 1; i <= 8; i++) historyHints[`Barbell Bench Press|working|${i}`] = { weight_lb: 140, reps: '8' };
  const repeat = utils.flattenTemplate(workout('strength-a'), {}, historyHints);
  assert.deepEqual(plain(workSets(repeat, 'Barbell Bench Press').map(s => s.weight)), [140, 140, 140], 'Keep manually selected weights without automatically progressing or adding sets');
  assert.equal(JSON.stringify(shared.WORKOUTS), regularBefore);
});

test('block hints use the latest program session with the lift (A or B), never unfinished sessions, previous runs or the regular program', () => {
  const rows = [
    session('Squat Focus', '2026-09-18', [benchRow(160)], { state_json: '{}' }),
    session('Strength B', '2026-09-17', [benchRow(150)]),
    session('Strength A', '2026-09-16', [benchRow(155)], { finished_at: null }),
    session('Strength A', '2026-09-15', [benchRow(145)], { state_json: JSON.stringify({ trainingBlock: { ...run, instanceId: 'older-run' } }) }),
    session('Strength A', '2026-09-12', [benchRow(137.5, 1, '7'), benchRow(135, 2, '6')]),
  ];
  const hints = block.trainingBlockHints(workout('strength-a'), rows, run);
  assert.equal(hints['Barbell Bench Press|working|1'].weight_lb, 150, 'Bench done later in B carries over');
  const withoutB = block.trainingBlockHints(workout('strength-a'), rows.filter(r => r.workout_name !== 'Strength B'), run);
  assert.equal(withoutB['Barbell Bench Press|working|1'].weight_lb, 137.5);
  assert.equal(withoutB['Barbell Bench Press|working|1'].reps, '7');
  const next = workSets(utils.flattenTemplate(workout('strength-a'), {}, withoutB), 'Barbell Bench Press');
  assert.deepEqual(plain(next.map(s => s.weight)), [137.5, 135, 135]);
  assert.equal(next[2].lastReps, 6, 'An unperformed set uses the block target instead of borrowing another role');
  const regular = exerciseHintsWithDeloadBootstrap(block.regularProgramSessions(rows));
  assert.equal(regular['Barbell Bench Press|working|1'].weight_lb, 160);
  assert.equal(rows.length, 5, 'History must remain intact');
  assert.deepEqual(block.trainingBlockHints(workout('strength-a'), rows, { ...run, instanceId: 'new-run' }), {});
});

test('a manual change survives a save and becomes the next matching workout load at the lower rep target', () => {
  const w = workout('strength-a');
  const past = ['2026-09-06', '2026-09-12'].map(date => session(w.name, date, [1, 2, 3].map(n => benchRow(135, n, '8'))));
  const options = { workout: w, block: run, date: '2026-09-18', sessionId: 'current' };
  const raw = utils.flattenTemplate(w, {}, block.trainingBlockHints(w, past, run));
  const guided = withRepGuidance(raw, past, options);
  const eIdx = guided.findIndex(ex => ex.name === 'Barbell Bench Press');
  const sIdx = guided[eIdx].sets.findIndex(set => set.kind === 'work');
  assert.equal(guided[eIdx].sets[sIdx].repGuidance.loadProgression, undefined);
  const next = guided;
  workSets(next, 'Barbell Bench Press')[0].weight = 137;
  assert.deepEqual(plain(workSets(next, 'Barbell Bench Press').map(s => [s.weight, s.reps])), [[137, null], [135, null], [135, null]]);

  const persistence = loadModule('../lib/legacy/session-persistence.js', {
    '@/lib/db/api': { api: {} }, './shared': shared, './session-utils': utils, './belt-load': belt, './set-logging': logging, './exercise-renames': renames,
  }, { window: { SESSION_DELOAD: false } });
  persistence.setSessionTrainingBlock(w.name, options.date, run);
  const draft = persistence.serializeForSave(next, w.name, 'current', null, 120, options.date);
  const savedSets = JSON.parse(draft.state_json).setsMap['Barbell Bench Press'].filter(s => s.kind === 'work');
  assert.deepEqual(savedSets.map(s => s.weight), [137, 135, 135]);
  assert.equal(draft.sets.length, 0, 'Changing weight is not a logged workout');
  for (const set of workSets(next, 'Barbell Bench Press')) {
    set.reps = 6; set.completed = true; set.logged_at = '2026-09-18T12:20:00Z';
  }
  const finished = persistence.serializeForSave(next, w.name, 'current', null, 1200, options.date);
  finished.finished_at = '2026-09-18T13:00:00Z';
  // Firestore stores the save payload's `workout` field as `workout_name`.
  const history = [{ ...finished, workout_name: finished.workout }, ...past];
  const following = utils.flattenTemplate(w, {}, block.trainingBlockHints(w, history, run));
  assert.deepEqual(plain(workSets(following, 'Barbell Bench Press').map(s => s.weight)), [137, 135, 135]);
  const followingGuidance = withRepGuidance(following, history, { ...options, sessionId: 'next', date: '2026-09-24' });
  assert.deepEqual(plain(workSets(followingGuidance, 'Barbell Bench Press').map(s => s.repGuidance.suggested)), [7, 7, 7]);
  assert.ok(workSets(followingGuidance, 'Barbell Bench Press').every(s => !s.repGuidance.loadProgression));
});

test('accessories drop legacy dragon stages and start dips with the agreed belt load', () => {
  const previous = session('Dips Focus', '2026-09-03', [{ exercise: 'Dragon Fly Progression', set_type: 'working', set_number: 1, grip: 'straddle', reps: '11', weight_lb: 165 }], { state_json: '{}' });
  const w = workout('strength-accessories-1');
  const exs = utils.flattenTemplate(w, {}, block.trainingBlockHints(w, [previous], run));
  assert.deepEqual(plain(workSets(exs, 'Dips').map(s => s.weight)), [15, 15]);
  assert.deepEqual(plain(workSets(exs, 'Dragon Flags').map(s => s.grip ?? null)), [null, null]);
  assert.equal(exs.flatMap(ex => ex.sets).length, 8);
});

test('saved block sessions retain their identity and edited sets through resume after expiry', () => {
  const persistence = () => loadModule('../lib/legacy/session-persistence.js', {
    '@/lib/db/api': { api: {} }, './shared': shared, './session-utils': utils, './belt-load': belt, './set-logging': logging, './exercise-renames': renames,
  }, { window: { SESSION_DELOAD: false } });
  const exs = utils.flattenTemplate(workout('strength-b'), {}, {});
  const set = workSets(exs, 'Barbell Bench Press')[0];
  set.weight = 152.5; set.reps = 4; set.completed = true;
  const first = persistence();
  first.setSessionTrainingBlock('Strength B', '2026-10-03', run);
  const saved = first.serializeForSave(exs, 'Strength B', 'session-one', null, 120, '2026-10-03');
  const resumed = persistence();
  resumed.setSessionStateCache('Strength B', saved.date, JSON.parse(saved.state_json));
  const again = resumed.serializeForSave(exs, 'Strength B', 'session-one', null, 150, saved.date);
  assert.deepEqual(JSON.parse(again.state_json).trainingBlock, run);
  assert.equal(again.sets[0].weight_lb, 152.5);
  assert.equal(again.sets[0].reps, '4');
  const normal = resumed.serializeForSave([], 'Squat Focus', null, null, 0, '2026-10-04');
  assert.equal(JSON.parse(normal.state_json).trainingBlock, undefined);
});

test('main-program squat warms up with three sets: bar, 95 and a 115 single', () => {
  const squat = block.buildTrainingBlockWorkouts(sharedModule.WORKOUTS).find(w => w.id === 'strength-a')
    .exercises.find(ex => ex.name === 'Barbell Back Squat');
  assert.equal(squat.warmups, 3);
  assert.deepEqual(squat.defaultWarmup, [45, 95, 115]);
  assert.deepEqual(squat.defaultWarmupReps, [8, 3, 1]);
});

test('main-program rests: 120 s barbell lifts, 90 s other compounds, 75 s isolation', () => {
  const rests = Object.fromEntries(block.buildTrainingBlockWorkouts(sharedModule.WORKOUTS)
    .flatMap(w => w.exercises).map(ex => [ex.name, ex.rest]));
  for (const name of ['Barbell Back Squat', 'Barbell Bench Press', 'Barbell RDL', 'Standing Overhead Press', 'Incline Barbell Press']) assert.equal(rests[name], 120, name);
  for (const name of ['Pull-Ups', 'Dips', 'Low Row', 'Lat Pulldown', 'Neutral-Grip Lat Pulldown', 'Barbell Shrugs']) assert.equal(rests[name], 90, name);
  for (const name of ['Bayesian Cable Curl', 'Incline Cable Curls', 'Calf Raises', 'Dragon Flags']) assert.equal(rests[name], 75, name);
});

test('pushdowns follow the saved prescription even after four logged sets', () => {
  const name = 'Cable Tricep Pushdowns';
  const id = 'strength-accessories-2';
  const hints = { __counts: { [name]: 4 } };
  for (const count of [3, 2]) {
    const entry = { name, sets: Array(count).fill([5, 12]), weights: Array(count).fill(55), warmups: [], rest: 75 };
    const program = programWorkouts({ program_builder: { version: 2, workouts: { [id]: { exercises: [entry] } } } });
    const exercises = utils.flattenTemplate(program.find(w => w.id === id), {}, hints);
    assert.equal(exercises.find(ex => ex.name === name).sets.length, count);
  }
});

test('a fourth completed shrug stays in history without extending the next workout', () => {
  const name = 'Cable Shrugs';
  const id = 'strength-accessories-2';
  const entry = { name, sets: [[10,12],[6,15],[6,15]], weights: [130,200,200], warmups: [], rest: 90 };
  const program = programWorkouts({ program_builder: { version: 2, workouts: { [id]: { exercises: [entry] } } } });
  const exercises = utils.flattenTemplate(program.find(w => w.id === id), {}, { __counts: { [name]: 4 } });
  assert.deepEqual(plain(workSets(exercises, name).map(s => s.weight)), entry.weights);
});

test('fixed rotations ignore extra historical sets and use dual-handle and ankle-strap loads', () => {
  const names = ['Pull-Ups', 'Chest-Supported Cable Row', 'Standing Cable Leg Curl', 'Dual-Handle Bulgarian Split Squat'];
  const exercises = names.map(name => ({ name, sets: Array(3).fill([8,12]), warmups: [], rest: 90, weights: [15,15,15] }));
  const [day] = programWorkouts({ program_builder: { version: 2, workouts: { 'strength-a': { fixedSets: true, exercises } } } });
  const result = utils.flattenTemplate(day, {}, { __counts: Object.fromEntries(names.map(n => [n, 5])) });
  for (const name of names) assert.equal(workSets(result, name).length, 3);
  for (const name of names.slice(1)) {
    assert.equal(result.find(e => e.name === name).equipment, 'cable');
    assert.equal(cableStackModule.cableMode(name), 'side');
    assert.equal(cableStackModule.effectiveExerciseWeight(name, 15), name === names[2] ? 15 : 30);
  }
});
