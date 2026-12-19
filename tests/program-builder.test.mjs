import test from 'node:test';
import assert from 'node:assert/strict';
import { MAIN_WORKOUTS, workoutDisplayName, estimateTemplateWorkoutDuration } from '../lib/legacy/shared.js';
import { applyProgramBuilder, normalizeSupersets, plannedWeeklyMuscleSets, programWorkouts, workoutEntries } from '../lib/program-builder.js';

const [a, acc1] = MAIN_WORKOUTS;

test('unedited entries leave the program exactly as defined', () => {
  const applied = applyProgramBuilder(MAIN_WORKOUTS, { workouts: { [a.id]: { exercises: workoutEntries(a) } } });
  applied[0].exercises.forEach((ex, i) => assert.deepEqual({ ...ex, superset: undefined }, { ...a.exercises[i], superset: undefined }));
  assert.equal(programWorkouts({}), MAIN_WORKOUTS);
});

test('edits change sets, reps, rest and warm-ups; saved supersets are dropped; renames only change the label', () => {
  const entries = workoutEntries(a);
  entries[0] = { ...entries[0], sets: entries[0].sets.slice(0, 2), warmups: [], rest: 150 };
  entries[3] = { ...entries[3], superset: 'x' };
  entries[4] = { ...entries[4], superset: 'x' };
  const [w] = programWorkouts({ program_builder: JSON.stringify({ workouts: { [a.id]: { name: 'Legs', exercises: entries } } }) });
  const squat = w.exercises[0];
  assert.equal(squat.sets, 2);
  assert.equal(squat.rest, 150);
  assert.equal(squat.noWarmup, true);
  assert.equal(squat.loadProgression, undefined);
  assert.deepEqual(w.exercises.slice(3, 5).map(ex => ex.superset), [undefined, undefined]);
  assert.equal(w.name, 'Strength A', 'Saved session name is unchanged');
  assert.equal(workoutDisplayName('Strength A'), 'Legs');
  assert.ok(estimateTemplateWorkoutDuration(w) < estimateTemplateWorkoutDuration(a));
  programWorkouts({});
  assert.equal(workoutDisplayName('Strength A'), 'Squat Focus');
});

test('moved and added exercises keep their own configuration', () => {
  const dips = workoutEntries(acc1).find(e => e.name === 'Dips');
  const [w] = applyProgramBuilder([a], { workouts: { [a.id]: { exercises: [...workoutEntries(a), dips,
    { name: 'Cable Goblet Squat', sets: [[8, 12], [8, 12]], rest: 60, warmups: [], superset: null }] } } });
  const moved = w.exercises.find(ex => ex.name === 'Dips');
  assert.deepEqual(moved.loadProgression, acc1.exercises.find(ex => ex.name === 'Dips').loadProgression);
  const goblet = w.exercises.find(ex => ex.name === 'Cable Goblet Squat');
  assert.equal(goblet.equipment, 'cable');
  assert.deepEqual(goblet.workRepRanges, [[8, 12], [8, 12]]);
});

test('supersets need consecutive members; split runs become separate groups', () => {
  const e = name => ({ name, superset: null });
  const out = normalizeSupersets([{ ...e('a'), superset: 'x' }, { ...e('b'), superset: 'x' }, e('c'), { ...e('d'), superset: 'x' }, { ...e('f'), superset: 'x' }, { ...e('g'), superset: 'y' }]);
  assert.equal(out[0].superset, out[1].superset);
  assert.notEqual(out[3].superset, out[0].superset);
  assert.equal(out[3].superset, out[4].superset);
  assert.equal(out[5].superset, null);
});

test('weekly muscle sets follow the planned sets', () => {
  const before = plannedWeeklyMuscleSets(MAIN_WORKOUTS).find(m => m.id === 'calves').perWeek;
  const acc2 = MAIN_WORKOUTS[3];
  const entries = workoutEntries(acc2).map(e => e.name === 'Calf Raises' ? { ...e, sets: [...e.sets, ...e.sets] } : e);
  const after = plannedWeeklyMuscleSets(applyProgramBuilder(MAIN_WORKOUTS, { workouts: { [acc2.id]: { exercises: entries } } })).find(m => m.id === 'calves').perWeek;
  assert.ok(after > before);
});

test('a variant is its own exercise with the base exercise config and muscles', async () => {
  const { findExerciseConfig } = await import('../lib/legacy/shared.js');
  const { EXERCISE_MUSCLES } = await import('../lib/legacy/standards.js');
  const { isBeltLoadExercise } = await import('../lib/legacy/belt-load.js');
  const bench = workoutEntries(a).find(e => e.name === 'Barbell Bench Press');
  const volume = { ...bench, name: 'Barbell Bench Press · Volume', sets: [[10, 12], [10, 12]] };
  const dips = { ...workoutEntries(acc1).find(e => e.name === 'Dips'), name: 'Dips · Heavy' };
  const [w] = programWorkouts({ program_builder: JSON.stringify({
    aliases: { 'Barbell Bench Press · Volume': 'Barbell Bench Press', 'Dips · Heavy': 'Dips' },
    workouts: { [a.id]: { exercises: [...workoutEntries(a), volume, dips] } } }) });
  const ex = w.exercises.find(e => e.name === 'Barbell Bench Press · Volume');
  assert.equal(ex.equipment, 'barbell');
  assert.equal(ex.warmups, 3);
  assert.deepEqual(ex.workRepRanges, [[10, 12], [10, 12]]);
  assert.equal(w.exercises.find(e => e.name === 'Barbell Bench Press').sets, 4, 'The original is unchanged');
  assert.equal(EXERCISE_MUSCLES['Barbell Bench Press · Volume'], EXERCISE_MUSCLES['Barbell Bench Press']);
  assert.equal(findExerciseConfig('Dips · Heavy').name, 'Dips · Heavy');
  assert.ok(isBeltLoadExercise('Dips · Heavy'));
  const chest = plannedWeeklyMuscleSets([w]).find(m => m.id === 'chest');
  assert.ok(chest.parts.some(part => part.name === 'Barbell Bench Press · Volume'));
  programWorkouts({});
});

test('planned RIR is optional per set and overrides the exercise default only when set', () => {
  const entries = workoutEntries(a);
  assert.ok(entries.every(e => e.rir.length === e.sets.length && e.rir.every(v => v === null)), 'Blank by default');
  const legacy = entries.map(({ rir: _rir, ...rest }) => rest);
  const [same] = applyProgramBuilder([a], { workouts: { [a.id]: { exercises: legacy } } });
  assert.deepEqual(same.exercises.map(ex => ex.workRir), a.exercises.map(() => undefined), 'Older saves without RIR still match');
  entries[0] = { ...entries[0], rir: [2, null, 1] };
  const [w] = applyProgramBuilder([a], { workouts: { [a.id]: { exercises: entries } } });
  assert.deepEqual(w.exercises[0].workRir, [2, null, 1]);
});

test('saved superset groups are dropped: every exercise rests between its own sets', () => {
  const entries = workoutEntries(a);
  const rested = entries.map((e, i) => i === 3 || i === 4 ? { ...e, rest: 120 } : e);
  const plain = applyProgramBuilder([a], { workouts: { [a.id]: { exercises: rested } } })[0];
  const linked = rested.map((e, i) => i === 3 || i === 4 ? { ...e, superset: 'x' } : e);
  const [w] = applyProgramBuilder([a], { workouts: { [a.id]: { exercises: linked } } });
  assert.deepEqual(w.exercises.slice(3, 5).map(ex => ex.superset), [undefined, undefined]);
  assert.deepEqual(w.exercises.slice(3, 5).map(ex => ex.supersetTransition), [undefined, undefined]);
  assert.equal(estimateTemplateWorkoutDuration(w), estimateTemplateWorkoutDuration(plain));
  assert.equal(normalizeSupersets([{ name: 'a', superset: 'x', transition: 20 }])[0].transition, undefined);
});

test('saved programs migrate renamed exercises and drop duplicates', () => {
  const acc1 = MAIN_WORKOUTS[1];
  const entries = workoutEntries(acc1);
  const old = entries.map(e => e.name === 'Cable Hammer Curls' ? { ...e, name: 'Dumbbell Hammer Curls' } : e);
  const [migrated] = applyProgramBuilder([acc1], { workouts: { [acc1.id]: { exercises: old } } });
  assert.ok(migrated.exercises.some(ex => ex.name === 'Cable Hammer Curls'));
  assert.ok(!migrated.exercises.some(ex => ex.name === 'Dumbbell Hammer Curls'));
  const dup = [...old, { ...old.find(e => e.name === 'Dumbbell Hammer Curls'), name: 'Cable Hammer Curls' }];
  const [deduped] = applyProgramBuilder([acc1], { workouts: { [acc1.id]: { exercises: dup } } });
  assert.equal(deduped.exercises.filter(ex => ex.name === 'Cable Hammer Curls').length, 1);
});

test('saved lists gain missing decline crunches and keep wrist curls last (Nov 6, 2026)', () => {
  const acc2 = MAIN_WORKOUTS[3];
  const entries = workoutEntries(acc2).filter(e => e.name !== 'Decline Abs Crunches');
  const wrist = entries.find(e => e.name === 'Bench-Supported Cable Wrist Curls');
  const rest = entries.filter(e => e.name !== 'Bench-Supported Cable Wrist Curls');
  // Pre-Nov 3 saved order: wrist curls mid-list, no crunches.
  const saved = [rest[0], wrist, ...rest.slice(1)];
  const [w] = applyProgramBuilder([acc2], { workouts: { [acc2.id]: { exercises: saved } } });
  const names = w.exercises.map(ex => ex.name);
  assert.equal(names[names.length - 1], 'Bench-Supported Cable Wrist Curls');
  assert.equal(names[names.length - 2], 'Decline Abs Crunches');
  assert.deepEqual(names.slice(0, -2), rest.map(e => e.name));
});

test('saved strength-b lists gain missing decline crunches at the end', () => {
  const b = MAIN_WORKOUTS[2];
  const entries = workoutEntries(b).filter(e => e.name !== 'Decline Abs Crunches');
  const [w] = applyProgramBuilder([b], { workouts: { [b.id]: { exercises: entries } } });
  const names = w.exercises.map(ex => ex.name);
  assert.equal(names[names.length - 1], 'Decline Abs Crunches');
  assert.deepEqual(names.slice(0, -1), entries.map(e => e.name));
});

test('saved lists that already end with crunches and wrist curls are untouched', () => {
  const acc2 = MAIN_WORKOUTS[3];
  const entries = workoutEntries(acc2);
  const [w] = applyProgramBuilder([acc2], { workouts: { [acc2.id]: { exercises: entries } } });
  assert.deepEqual(w.exercises.map(ex => ex.name), entries.map(e => e.name));
});

test('saved accessories-1 lists gain crunches but keep wrist curls where the code puts them', () => {
  const acc1 = MAIN_WORKOUTS[1];
  const entries = workoutEntries(acc1).filter(e => e.name !== 'Decline Abs Crunches');
  const wrist = entries.find(e => e.name === 'Bench-Supported Cable Wrist Curls');
  const rest = entries.filter(e => e.name !== 'Bench-Supported Cable Wrist Curls');
  // Pre-Nov 3 saved order: wrist curls mid-list, no crunches.
  const saved = [rest[0], wrist, ...rest.slice(1)];
  const [w] = applyProgramBuilder([acc1], { workouts: { [acc1.id]: { exercises: saved } } });
  const names = w.exercises.map(ex => ex.name);
  assert.equal(names[names.length - 1], 'Decline Abs Crunches');
  assert.equal(names[1], 'Bench-Supported Cable Wrist Curls');
});

test('saved lists with the pre-rename wrist-curl name still gain crunches with wrist curls last', () => {
  const acc2 = MAIN_WORKOUTS[3];
  const entries = workoutEntries(acc2).filter(e => e.name !== 'Decline Abs Crunches');
  const old = entries.map(e => e.name === 'Bench-Supported Cable Wrist Curls' ? { ...e, name: 'Bench-Supported Dumbbell Wrist Curls' } : e);
  const wrist = old.find(e => e.name === 'Bench-Supported Dumbbell Wrist Curls');
  const rest = old.filter(e => e.name !== 'Bench-Supported Dumbbell Wrist Curls');
  const saved = [rest[0], wrist, ...rest.slice(1)];
  const [w] = applyProgramBuilder([acc2], { workouts: { [acc2.id]: { exercises: saved } } });
  const names = w.exercises.map(ex => ex.name);
  assert.equal(names[names.length - 1], 'Bench-Supported Cable Wrist Curls');
  assert.equal(names[names.length - 2], 'Decline Abs Crunches');
  assert.ok(!names.includes('Bench-Supported Dumbbell Wrist Curls'));
});

// A deleted exercise used to come straight back: APPENDED_EXERCISES ran on
// every build, so the Builder could not remove crunches or the cuff work.
test('version 2 saved programs never get code exercises appended back', () => {
  const acc2 = MAIN_WORKOUTS.find(w => w.id === 'strength-accessories-2');
  const withoutCrunches = workoutEntries(acc2).filter(e => e.name !== 'Decline Abs Crunches');
  const builder = { workouts: { 'strength-accessories-2': { exercises: withoutCrunches } } };

  const v1 = applyProgramBuilder(MAIN_WORKOUTS, { ...builder, version: 1 })
    .find(w => w.id === 'strength-accessories-2');
  assert.ok(v1.exercises.some(e => e.name === 'Decline Abs Crunches'),
    'a version 1 list still gets the migration');

  const v2 = applyProgramBuilder(MAIN_WORKOUTS, { ...builder, version: 2 })
    .find(w => w.id === 'strength-accessories-2');
  assert.ok(!v2.exercises.some(e => e.name === 'Decline Abs Crunches'),
    'a version 2 list is the whole truth: a removal stays removed');
});

test('manual weights survive editing, including zero added load', () => {
  const entries = workoutEntries(acc1);
  const dips = entries.find(e => e.name === 'Dips');
  dips.weights = [0,10,5];
  const [saved] = applyProgramBuilder([acc1], { workouts: { [acc1.id]: { exercises: entries } } });
  assert.deepEqual(workoutEntries(saved).find(e => e.name === 'Dips').weights, dips.weights);
});

test('staging a rotation preserves the open session across reloads and later edits', () => {
  const original = JSON.stringify({ workouts: { [a.id]: { name: 'First' } } });
  const next = JSON.stringify({ workouts: { [a.id]: { name: 'Second' } } });
  const settings = { program_builder: original, program_next: JSON.stringify({ protectedId: 'open', original, next }) };
  assert.equal(programWorkouts(settings, { id: 'open' })[0].displayName, 'First');
  assert.equal(programWorkouts(settings)[0].displayName, 'Second');
  assert.equal(programWorkouts(settings, { id: 'other' })[0].displayName, 'Second');
  assert.equal(settings.program_builder, original);
  settings.program_builder = JSON.stringify({ workouts: { [a.id]: { name: 'Edited' } } });
  assert.equal(programWorkouts(settings)[0].displayName, 'Edited');
  assert.equal(programWorkouts(settings, { id: 'open' })[0].displayName, 'First');
  programWorkouts({});
});
