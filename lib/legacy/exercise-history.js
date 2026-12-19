import { legacyNamesFor } from "./exercise-renames.js";

const PULL_UPS_EXERCISE = "Pull-Ups";
const LOW_ROW_EXERCISE = "Low Row";

// A history key belongs to an exercise when it carries the current name or
// any pre-rename name for it.
function nameMatchesHistory(name, exerciseName) {
  return name === exerciseName || legacyNamesFor(exerciseName).includes(name);
}

function hasWorkingHistory(source, exerciseName) {
  return Object.keys(source || {}).some((key) => {
    const [name, kind] = key.split("|");
    return nameMatchesHistory(name, exerciseName) && kind === "working";
  });
}

/**
 * Prefill history always comes from the global per-exercise hints: the most
 * recent value per set number across every workout. History is never filtered
 * to the current workout — an exercise's history is one continuous stream.
 */
function selectWorkingHistorySource(exerciseName, lastSessionMap, hintsMap) {
  return hasWorkingHistory(hintsMap, exerciseName) ? (hintsMap || {}) : (lastSessionMap || {});
}

// History rows for an exercise, by set number. Rows saved under the current
// name win per set number; rows saved under a pre-rename name fill the gaps,
// so a rename never splits an exercise's history.
function historyBySetNumber(exerciseName, source, kind) {
  const history = {};
  const collect = (names) => {
    Object.keys(source || {}).forEach((key) => {
      const [name, k, setNumberText] = key.split("|");
      if (k !== kind || !names.includes(name)) return;
      const setNumber = parseInt(setNumberText, 10);
      if (Number.isFinite(setNumber)) history[setNumber] = source[key];
    });
  };
  collect(legacyNamesFor(exerciseName));
  collect([exerciseName]);
  return history;
}

function workingHistoryBySetNumber(exerciseName, source) {
  return historyBySetNumber(exerciseName, source, "working");
}

function previousWorkingSet(exerciseName, history, index, setNumber) {
  // UA/set 0, assisted sets 1-2, and the negative set 3 are different jobs.
  // A missing role must remain empty instead of borrowing another role's reps.
  if (exerciseName === PULL_UPS_EXERCISE) return history[setNumber] || null;

  const numbers = Object.keys(history || {}).map(Number).sort((a, b) => a - b);
  if (index < numbers.length) return history[numbers[index]];
  return numbers.length ? history[numbers[numbers.length - 1]] : null;
}

function mergeTemplateAndSavedSet(exerciseName, templateSet, savedSet) {
  if (!templateSet) return savedSet;
  if (!savedSet) return templateSet;
  const merged = {
    ...templateSet,
    ...savedSet,
    kind: templateSet.kind,
    setNumber: templateSet.setNumber,
    idx: templateSet.idx,
    // The set belongs to the template exercise now: a set saved before a
    // rename must not keep saving under the old name.
    saveExerciseName: templateSet.saveExerciseName ?? templateSet.name,
  };

  // A session can be opened before a first-ever hint exists, which persists an
  // empty preview in state_json. If a later reload discovers a bootstrap value,
  // let it fill only empty, untouched fields. Any positive weight or logged reps
  // chosen today still win.
  const untouched = !savedSet.completed && savedSet.reps == null && !savedSet.logged_at && !savedSet.userSkipped;
  if (untouched) {
    if (!savedSet.manualWeight && !templateSet.beltLoad && (savedSet.weight == null || savedSet.weight === 0) && templateSet.weight > 0) merged.weight = templateSet.weight;
    if ((savedSet.lastWeight == null || savedSet.lastWeight === 0) && templateSet.lastWeight > 0) merged.lastWeight = templateSet.lastWeight;
    if (savedSet.lastReps == null && templateSet.lastReps != null) merged.lastReps = templateSet.lastReps;
  }

  // state_json persists previews as well as completed results. Replace a stale
  // uncompleted Pull-Up preview with the freshly reconstructed coherent history
  // while retaining real reps from any set already logged today.
  if (exerciseName === PULL_UPS_EXERCISE && !savedSet.completed && savedSet.reps == null) {
    merged.lastReps = templateSet.lastReps ?? null;
    merged.lastGrip = templateSet.lastGrip ?? null;
  }
  if (exerciseName === "Dragon Flags") {
    merged.grip = null;
    merged.lastGrip = null;
  }
  return merged;
}

// Low Row used to include a warm-up. Drop that untouched preview when an
// in-progress session reloads against the new three-set prescription, while
// retaining any warm-up the user already performed or explicitly skipped.
function shouldKeepRemovedWarmup(exerciseName, savedSet) {
  if (exerciseName !== LOW_ROW_EXERCISE) return true;
  return !!(savedSet?.completed || savedSet?.reps != null || savedSet?.logged_at || savedSet?.userSkipped);
}

// Older sessions could inherit a fourth working set from history. Keep
// completed sets and manual additions (which have no lastReps).
export function inheritedExtraSet(name, set) {
  return (name === "Cable Tricep Pushdowns" || name === "Cable Shrugs")
    && set.lastReps != null && !set.completed && set.reps == null
    && !set.logged_at && !set.manualWeight && set.rir == null && !set.customAdded;
}

export {
  LOW_ROW_EXERCISE,
  PULL_UPS_EXERCISE,
  hasWorkingHistory,
  historyBySetNumber,
  mergeTemplateAndSavedSet,
  previousWorkingSet,
  selectWorkingHistorySource,
  shouldKeepRemovedWarmup,
  workingHistoryBySetNumber,
};
