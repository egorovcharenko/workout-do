// Workout builder: the user's edits on top of the code-defined program, kept
// in settings.program_builder as JSON { workouts: { [id]: { name, exercises } } }.
// Saved session names never change (history and progression match on them);
// a rename only changes the display name. Exercises are edited as entries:
// { name, sets: [[lo, hi] | null], rest, warmups: [{ weight, reps }], superset }.
import { MAIN_WORKOUTS, WORKOUTS, findExerciseConfig, setWorkoutDisplayOverrides } from "./legacy/shared.js";
import { currentExerciseName } from "./legacy/exercise-renames.js";
import { EXERCISE_MUSCLES, getMuscleImpact } from "./legacy/standards.js";
import { INSIGHT_MUSCLES } from "./progress-insights.js";
import { TRAINING_BLOCK_ROTATION } from "./training-block.js";
import { baseExerciseName, exerciseAliases, setExerciseAliases } from "./exercise-aliases.js";

export const PROGRAM_BUILDER_KEY = "program_builder";

// A staged rotation must not trigger the legacy open tab's program_builder
// watcher. Keep its original template available by session id on resume.
export function programSettings(settings, sessionId) {
  if (!settings?.program_next) return settings;
  try {
    const { protectedId, original, next } = JSON.parse(settings.program_next);
    if (!protectedId || !original || !next) return settings;
    if (sessionId === protectedId) return { ...settings, program_builder: original };
    if (settings.program_builder === original) return { ...settings, program_builder: next };
  } catch { /* Keep the ordinary program if staging data is malformed. */ }
  return settings;
}

export function parseProgramBuilder(settings) {
  try {
    const raw = settings?.[PROGRAM_BUILDER_KEY];
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return parsed && typeof parsed.workouts === "object" && parsed.workouts ? parsed : null;
  } catch { return null; }
}

const rangeOf = (text) => {
  const match = String(text || "").match(/(\d+)\s*[-–]\s*(\d+)/);
  if (match) return [+match[1], +match[2]];
  const single = String(text || "").match(/^\s*(\d+)\s*$/);
  return single ? [+single[1], +single[1]] : null;
};

/** Editable entry for one template exercise. */
export function exerciseEntry(ex) {
  const count = Math.max(1, ex.sets || 3);
  const fallback = ex.workRepRanges ? null : rangeOf(ex.reps);
  const warmupCount = ex.noWarmup ? 0 : (ex.warmups ?? 1);
  return {
    name: ex.name,
    sets: Array.from({ length: count }, (_, i) => {
      const range = ex.workRepRanges ? ex.workRepRanges[i] ?? ex.workRepRanges[ex.workRepRanges.length - 1] : fallback;
      return range ? [range[0], range[1]] : null;
    }),
    rest: ex.rest || 60,
    warmups: Array.from({ length: warmupCount }, (_, i) => ({
      weight: ex.defaultWarmup?.[i] ?? null, reps: ex.defaultWarmupReps?.[i] ?? null,
    })),
    superset: ex.superset || null,
    weights: Array.from({ length: count }, (_, i) => ex.workWeights?.[i] ?? null),
    rir: Array.from({ length: count }, (_, i) => ex.workRir?.[i] ?? null),
  };
}

export function workoutEntries(workout) {
  return workout.exercises.flatMap(ex => ex.supersetExercises
    ? ex.supersetExercises.map(sub => ({ ...exerciseEntry({ ...sub, sets: ex.sets, rest: ex.rest }), superset: `g-${ex.name}` }))
    : [exerciseEntry(ex)]);
}

/** A superset is two or more consecutive entries sharing a group id; a lone
 * or split member drops back to a straight exercise. */
export function normalizeSupersets(entries) {
  const used = new Set();
  let runId = null;
  return entries.map((entry, i) => {
    const id = entry.superset;
    const joined = id && (entries[i - 1]?.superset === id || entries[i + 1]?.superset === id);
    if (!joined) { runId = null; const { transition: _transition, ...rest } = entry; return { ...rest, superset: null }; }
    if (entries[i - 1]?.superset !== id) {
      runId = used.has(id) ? `${id}-${i}` : id;
      used.add(runId);
    }
    return { ...entry, superset: runId };
  });
}

/** Fills fields older saved entries lack: a planned RIR slot per set (blank). */
export function normalizeEntry(entry) {
  return { ...entry, weights: entry.sets.map((_, i) => entry.weights?.[i] ?? null), rir: entry.sets.map((_, i) => entry.rir?.[i] ?? null) };
}

const sameEntry = (a, b) => JSON.stringify({ ...normalizeEntry(a), superset: null, transition: null }) === JSON.stringify({ ...normalizeEntry(b), superset: null, transition: null });

/** Seconds between exercises inside a superset round (the round rest is the
 * members' shared rest). */
export const DEFAULT_SUPERSET_TRANSITION = 20;
const resize = (list, n) => list ? Array.from({ length: n }, (_, i) => list[i] ?? list[list.length - 1] ?? null) : list;

function exerciseFromEntry(entry, base) {
  const source = base || { name: entry.name, sets: 3, reps: "8-12", rest: 60 };
  // Supersets are removed from the program: saved builder groups are ignored
  // and every exercise is built as a straight exercise with its own rest.
  if (base && sameEntry(entry, exerciseEntry(base))) return { ...base, superset: undefined };
  const n = Math.max(1, entry.sets.length);
  const ranges = entry.sets.map(range => range ? [range[0], range[1]] : null);
  const uniqueRanges = ranges.filter(Boolean).map(range => range[0] === range[1] ? `${range[0]}` : range.join("–"))
    .filter((range, i, all) => all.indexOf(range) === i);
  const warmups = entry.warmups || [];
  return {
    ...source, superset: undefined,
    sets: n, rest: entry.rest, fixedPrescription: true, preserveSetCount: source.preserveSetCount ?? true,
    reps: uniqueRanges.length ? uniqueRanges.join(" / ") : `${(source.targetRir || [1, 2]).join("–")} RIR`,
    workRepRanges: ranges,
    workWeights: normalizeEntry(entry).weights,
    workRir: normalizeEntry(entry).rir.some(value => value != null) ? normalizeEntry(entry).rir : undefined,
    defaultWork: resize(source.defaultWork, n) || ranges.map(() => null),
    defaultWorkReps: ranges.map(range => range?.[0] ?? null),
    noWarmup: warmups.length === 0,
    warmups: warmups.length,
    defaultWarmup: warmups.length ? warmups.map(w => w.weight ?? null) : undefined,
    defaultWarmupReps: warmups.length ? warmups.map(w => w.reps ?? null) : undefined,
  };
}

/** Every exercise the builder can add: program first, then the library. */
export function exerciseLibrary(program = MAIN_WORKOUTS) {
  const seen = new Map();
  const add = ex => { if (ex?.name && !seen.has(ex.name)) seen.set(ex.name, ex); };
  program.forEach(w => w.exercises.forEach(ex => (ex.supersetExercises || [ex]).forEach(add)));
  WORKOUTS.forEach(w => w.exercises.forEach(ex => (ex.supersetExercises || [ex]).forEach(add)));
  for (const name of ["Chest-Supported Cable Row", "Standing Cable Leg Curl", "Dual-Handle Bulgarian Split Squat", "Cable Romanian Deadlift", "Cable Shrugs", "Behind-the-Back Cable Wrist Curls"]) add(findExerciseConfig(name));
  for (const [alias, base] of Object.entries(exerciseAliases())) if (seen.has(base)) add({ ...seen.get(base), name: alias });
  return seen;
}

function baseFor(name, workout, program, library) {
  const base = baseExerciseName(name);
  if (base !== name) {
    const config = baseFor(base, workout, program, library);
    if (!config) return null;
    const { historySourceWorkout: _source, ...rest } = config;
    return { ...rest, name };
  }
  return workout.exercises.find(ex => ex.name === name)
    || program.map(w => w.exercises.find(ex => ex.name === name)).find(Boolean)
    || findExerciseConfig(name) || library.get(name) || null;
}

const DECLINE_ABS_CRUNCHES = "Decline Abs Crunches";
const CABLE_WRIST_CURLS = "Bench-Supported Cable Wrist Curls";
// Added to the code program after Builder lists were saved; appended, in this
// order, to any saved list whose code workout has them.
const APPENDED_EXERCISES = [DECLINE_ABS_CRUNCHES, "Cable External Rotations"];

/**
 * Saved-program schema version. Version 1 lists predate program changes and
 * get APPENDED_EXERCISES added at build time. That append used to run on every
 * build, which quietly made those exercises impossible to delete: removing one
 * in the Builder saved a list without it, and the next build put it straight
 * back. From version 2 the appended entries are baked into the saved list
 * once, and nothing is ever appended again — a removal stays removed.
 */
export const PROGRAM_BUILDER_VERSION = 2;

// Egor, Nov 6, 2026: saved Builder lists predate the Nov 3 program changes,
// so sessions built from them miss Decline Abs Crunches and leave wrist curls
// mid-workout. Migrate saved lists in memory only (nothing is written back
// here): append the code program's crunches when missing, and keep wrist
// curls last. Other saved entries and their order are untouched.
/** Applies saved builder edits to program workouts (original ones as bases). */
export function applyProgramBuilder(workouts, builder, program = MAIN_WORKOUTS) {
  if (builder?.aliases) registerExerciseAliases(builder.aliases);
  if (!builder?.workouts) return workouts;
  const library = exerciseLibrary(program);
  return workouts.map(workout => {
    const edit = builder.workouts[workout.id];
    if (!edit) return workout;
    const letters = {};
    const saved = Array.isArray(edit.exercises);
    const exercises = saved
      ? normalizeSupersets(edit.exercises.filter(entry => entry?.name && Array.isArray(entry.sets) && entry.sets.length)
        // Saved programs predate renames: migrate old exercise names to the
        // current ones, dropping a duplicate if both names were saved.
        .map(entry => ({ ...entry, name: currentExerciseName(entry.name) }))
        .filter((entry, i, all) => all.findIndex(e => e.name === entry.name) === i))
        .map(entry => exerciseFromEntry({ ...entry, superset: entry.superset
          ? letters[entry.superset] ||= String.fromCharCode(65 + Object.keys(letters).length) : null },
        baseFor(entry.name, workout, program, library)))
        .map(ex => edit.fixedSets ? { ...ex, fixedPrescription: true, preserveSetCount: false } : ex)
      : workout.exercises;
    return { ...workout, exercises: saved ? migrateSavedWorkoutExercises(exercises, workout, builder.version) : exercises, ...(edit.name ? { displayName: edit.name } : {}) };
  });
}

export function migrateSavedWorkoutExercises(exercises, workout, version) {
  let list = exercises;
  // Only pre-version-2 lists get the append: afterwards the saved list is the
  // whole truth, so an exercise the user deleted stays deleted.
  if (!(Number(version) >= PROGRAM_BUILDER_VERSION)) {
    for (const name of APPENDED_EXERCISES) {
      const fromCode = workout.exercises.find((ex) => ex.name === name);
      if (fromCode && !list.some((ex) => ex.name === name)) list = [...list, fromCode];
    }
  }
  // Wrist curls go last only where the code program ends with them
  // (accessories-2, Nov 6, 2026); other workouts keep the code order,
  // with crunches last.
  const codeEndsWithWristCurls = workout.exercises.at(-1)?.name === CABLE_WRIST_CURLS;
  const wristIdx = list.findIndex((ex) => ex.name === CABLE_WRIST_CURLS);
  if (Number(version || 1) < 2 && codeEndsWithWristCurls && wristIdx !== -1 && wristIdx !== list.length - 1) {
    const next = [...list];
    const [wrist] = next.splice(wristIdx, 1);
    list = [...next, wrist];
  }
  return list;
}

/** Variants share their base exercise's muscles and other name-keyed data. */
export function registerExerciseAliases(map) {
  const valid = Object.fromEntries(Object.entries(map || {}).filter(([alias, base]) => alias && base && alias !== base));
  setExerciseAliases(valid);
  for (const [alias, base] of Object.entries(valid)) if (EXERCISE_MUSCLES[base]) EXERCISE_MUSCLES[alias] = EXERCISE_MUSCLES[base];
}

/** Program workouts with the user's builder edits; also syncs display names
 * and exercise variants. */
export function programWorkouts(settings, activeSession) {
  settings = programSettings(settings, activeSession?.id);
  const builder = parseProgramBuilder(settings);
  registerExerciseAliases(builder?.aliases);
  setWorkoutDisplayOverrides(Object.fromEntries(MAIN_WORKOUTS
    .filter(w => builder?.workouts?.[w.id]?.name).map(w => [w.name, builder.workouts[w.id].name])));
  return applyProgramBuilder(MAIN_WORKOUTS, builder);
}

// Planned reps for one working set: the middle of its rep range; RIR-only
// sets (no range) count as 8.
function plannedReps(ex, i) {
  const range = ex.workRepRanges?.[i] || rangeOf(ex.reps);
  return range ? (range[0] + range[1]) / 2 : ex.defaultWorkReps?.[i] || 8;
}

/** Planned hard sets (or reps) per muscle per week: the rotation repeats every
 * ROTATION_DAYS, primary movers count fully, secondary by their ratio. */
export function plannedWeeklyMuscleSets(workouts, metric = "sets", rotationDays = TRAINING_BLOCK_ROTATION.length) {
  const digits = metric === "reps" ? 1 : 10;
  const perWeek = value => Math.round(value * 7 / rotationDays * digits) / digits;
  const totals = Object.fromEntries(INSIGHT_MUSCLES.map(muscle => [muscle.id, {}]));
  for (const workout of workouts) {
    for (const ex of workout.exercises.flatMap(ex => ex.supersetExercises ? ex.supersetExercises.map(sub => ({ ...sub, sets: ex.sets })) : [ex])) {
      const mapping = EXERCISE_MUSCLES[ex.name];
      if (!mapping) continue;
      const count = ex.sets || 3;
      const sets = metric === "reps" ? Array.from({ length: count }, (_, i) => plannedReps(ex, i)).reduce((a, b) => a + b, 0) : count;
      const add = (muscle, primary) => {
        if (!(muscle in totals)) return;
        totals[muscle][ex.name] = (totals[muscle][ex.name] || 0) + sets * getMuscleImpact(ex.name, muscle, primary);
      };
      (mapping.primary || []).forEach(muscle => add(muscle, true));
      (mapping.secondary || []).forEach(muscle => add(muscle, false));
    }
  }
  return INSIGHT_MUSCLES.map(muscle => {
    const parts = Object.entries(totals[muscle.id]).map(([name, sets]) => ({ name, sets: perWeek(sets) }))
      .filter(part => part.sets > 0).sort((a, b) => b.sets - a.sets);
    const total = perWeek(Object.values(totals[muscle.id]).reduce((sum, sets) => sum + sets, 0));
    const [low, high] = muscle.target;
    return { ...muscle, perWeek: total, parts, status: total < low ? "low" : total > high ? "high" : "ok" };
  });
}
