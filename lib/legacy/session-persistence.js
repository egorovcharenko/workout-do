import { api } from "@/lib/db/api";
import { TEST_MODE, localDate } from "./shared";
import { currentExerciseName } from "./exercise-renames";
import { safeJSON } from "./session-utils";
import { isPlateLoadExercise, currentBeltLoad, storedBeltLoad } from "./belt-load";
import { isPendingSet, nextSupersetTarget } from "./set-logging";

const _sessionStateCache = {}; // Key: "workoutName:date" -> { swaps, skipped, deferred, setsMap }

function setSessionStateCache(workoutName, date, stateObj) {
  if (!stateObj) return;
  _sessionStateCache[`${workoutName}:${date}`] = {
    swaps: stateObj.swaps || {},
    skipped: stateObj.skipped || [],
    deferred: stateObj.deferred || [],
    setsMap: stateObj.setsMap || {},
    trainingBlock: stateObj.trainingBlock || null,
  };
}

function setSessionTrainingBlock(workoutName, date, block) {
  const key = `${workoutName}:${date}`;
  if (!_sessionStateCache[key]) _sessionStateCache[key] = {};
  _sessionStateCache[key].trainingBlock = block || null;
}

function loadSwaps(workoutName, date) {
  const cached = _sessionStateCache[`${workoutName}:${date}`];
  return (cached && cached.swaps) || {};
}
function saveSwaps(workoutName, date, swapMap) {
  if (!_sessionStateCache[`${workoutName}:${date}`]) {
    _sessionStateCache[`${workoutName}:${date}`] = {};
  }
  _sessionStateCache[`${workoutName}:${date}`].swaps = swapMap;
}

function loadPmStarted(workoutName, date) {
  return false;
}
function savePmStarted(workoutName, date, started) {
  // No-op
}

function loadSkippedExercises(workoutName, date) {
  const cached = _sessionStateCache[`${workoutName}:${date}`];
  return new Set((cached && cached.skipped) || []);
}
function saveSkippedExercises(workoutName, date, namesSet) {
  if (!_sessionStateCache[`${workoutName}:${date}`]) {
    _sessionStateCache[`${workoutName}:${date}`] = {};
  }
  _sessionStateCache[`${workoutName}:${date}`].skipped = Array.from(namesSet);
}

function loadDeferred(workoutName, date) {
  const cached = _sessionStateCache[`${workoutName}:${date}`];
  return (cached && cached.deferred) || [];
}
function saveDeferred(workoutName, date, names) {
  if (!_sessionStateCache[`${workoutName}:${date}`]) {
    _sessionStateCache[`${workoutName}:${date}`] = {};
  }
  _sessionStateCache[`${workoutName}:${date}`].deferred = names;
}
function applyDeferredOrder(exercises, deferredNames) {
  if (!deferredNames || !deferredNames.length) return exercises;
  const deferredSet = new Set(deferredNames);
  const kept = exercises.filter(e => !deferredSet.has(e.name));
  const moved = deferredNames
    .map(name => exercises.find(e => e.name === name))
    .filter(Boolean)
    .map(e => ({ ...e, deferred: true }));
  return [...kept, ...moved];
}

function loadBodyweight() {
  const val = (typeof window !== "undefined" && window.USER_SETTINGS && window.USER_SETTINGS.bodyweight) || null;
  return val ? parseFloat(val) : null;
}
function saveBodyweight(w) {
  if (typeof window !== "undefined") {
    if (!window.USER_SETTINGS) window.USER_SETTINGS = {};
    window.USER_SETTINGS.bodyweight = w;
    if (TEST_MODE) return;
    api.saveSettings({ bodyweight: w }).catch(e => console.error("[SETTINGS] failed to auto-save bodyweight:", e));
  }
}

function loadSessionSets(workoutName, date) {
  const cached = _sessionStateCache[`${workoutName}:${date}`];
  return (cached && cached.setsMap) || {};
}
function saveSessionSets(workoutName, date, exercises) {
  const setsMap = {};
  exercises.forEach(ex => {
    setsMap[ex.name] = ex.sets;
  });
  if (!_sessionStateCache[`${workoutName}:${date}`]) {
    _sessionStateCache[`${workoutName}:${date}`] = {};
  }
  _sessionStateCache[`${workoutName}:${date}`].setsMap = setsMap;
}

function clearSessionState(workoutName, date) {
  delete _sessionStateCache[`${workoutName}:${date}`];
}

function serializeForSave(exercises, workoutName, sessionId, startedAt, elapsed, activeDate) {
  const sets = [];
  exercises.forEach(ex => {
    ex.sets.forEach(s => {
      if (!s.completed) return;
      const isAssist = ex.assist;
      const bands = s.bands || [];
      const bandSum = bands.reduce((a, b) => a + b, 0);
      let weight_lb;
      if (ex.repsOnly && !ex.beltLoad) {
        weight_lb = 0;
      } else if (ex.beltLoad) {
        weight_lb = currentBeltLoad(s);
      } else if (isAssist) {
        weight_lb = Math.max(0, (s.bodyweight || 0) - bandSum);
      } else if (ex.isBandsOnly) {
        weight_lb = bandSum;
      } else if (ex.bandAddon) {
        weight_lb = (s.weight || 0) + bandSum;
      } else {
        weight_lb = s.weight || 0;
      }
      sets.push({
        exercise: s.saveExerciseName,
        set_type: s.kind === "warmup" ? "warmup" : "working",
        set_number: s.setNumber,
        reps: String(s.reps || ""),
        rir: s.rir ?? null,
        weight_lb,
        load_type: isPlateLoadExercise(ex.name) ? (weight_lb > 0 ? "plate" : null) : ex.beltLoad ? "belt" : null,
        bands_json: bands.length ? JSON.stringify(bands) : null,
        grip: ex.name === "Dragon Flags" ? null : s.grip || null,
        logged_at: s.logged_at || null,
      });
    });
  });

  const date = activeDate || localDate();
  const cached = _sessionStateCache[`${workoutName}:${date}`] || {};
  const setsMap = {};
  exercises.forEach(ex => {
    setsMap[ex.name] = ex.sets;
  });
  const stateObj = {
    swaps: cached.swaps || {},
    skipped: cached.skipped || [],
    deferred: cached.deferred || [],
    deload: !!window.SESSION_DELOAD,
    ...(cached.trainingBlock ? { trainingBlock: cached.trainingBlock } : {}),
    setsMap: setsMap
  };

  return {
    workout: workoutName,
    date: date,
    duration_sec: elapsed,
    session_id: sessionId || null,
    started_at: startedAt ? new Date(startedAt).toISOString() : null,
    is_deload: window.SESSION_DELOAD ? 1 : 0,
    sets,
    state_json: JSON.stringify(stateObj),
  };
}

let _saveInFlight = false;
let _savePending = null;

// Save status for the header indicator: "idle" | "saving" | "saved" | "error".
let _saveStatus = "idle";
const _saveStatusListeners = new Set();
function _setSaveStatus(status) {
  if (_saveStatus === status) return;
  _saveStatus = status;
  _saveStatusListeners.forEach(listener => listener(status));
}
function getSaveStatus() {
  return _saveStatus;
}
function onSaveStatus(listener) {
  _saveStatusListeners.add(listener);
  return () => _saveStatusListeners.delete(listener);
}
// The server creates a new session doc for every null session_id, so a second
// save fired before the first one's id resolves would duplicate the session.
// It also mints a replacement doc when a sent id no longer exists or its
// update is rejected as a stale-tab / cross-workout write. Remember the id
// the server handed back and stamp it onto any later payload for the same
// workout+date — including payloads queued while they still carried the older
// id — so every follow-up save reuses the live doc (queued autosaves, the
// finish save racing the first autosave).
let _resolvedSessionKey = null;
let _resolvedSessionId = null;
function _withSessionId(payload) {
  if (_resolvedSessionId &&
      `${payload.workout}:${payload.date}` === _resolvedSessionKey &&
      payload.session_id !== _resolvedSessionId) {
    return { ...payload, session_id: _resolvedSessionId };
  }
  return payload;
}
function _recordSessionId(payload, id) {
  if (!id) return;
  _resolvedSessionKey = `${payload.workout}:${payload.date}`;
  _resolvedSessionId = id;
}
// Set while an abandon deletes the draft for this workout+date (and after it
// succeeds). A save still on the wire can land after the delete; saveSession
// then finds no doc and creates a new one, so such late saves delete whatever
// they wrote instead of resurrecting the abandoned workout.
let _abandonedKey = null;
async function autoSavePayload(payload, onResolved) {
  if (TEST_MODE) return;
  if (_abandonedKey === `${payload.workout}:${payload.date}`) return;
  if (_saveInFlight) {
    _savePending = { payload, onResolved };
    return;
  }
  _saveInFlight = true;
  _setSaveStatus("saving");
  let failed = false;
  try {
    const res = await api.save(_withSessionId(payload));
    if (res.ok && _abandonedKey === `${payload.workout}:${payload.date}`) {
      await api.deleteSession(res.id);
    } else if (res.ok) {
      _recordSessionId(payload, res.id);
      onResolved(res.id);
    }
  } catch (e) {
    failed = true;
    console.error("[V2-SAVE] error:", e);
  } finally {
    _saveInFlight = false;
    if (!_savePending) _setSaveStatus(failed ? "error" : "saved");
    if (_savePending) {
      const next = _savePending; _savePending = null;
      autoSavePayload(next.payload, next.onResolved);
    }
  }
}

// Final save on "finish workout": waits out any in-flight autosave (so its
// resolved session id is reused instead of creating a duplicate doc) and
// drops queued autosaves — the finish payload is strictly newer.
async function finishSavePayload(payload) {
  _savePending = null;
  while (_saveInFlight) {
    await new Promise(r => setTimeout(r, 50));
  }
  _saveInFlight = true;
  _savePending = null;
  _setSaveStatus("saving");
  try {
    const res = await api.save(_withSessionId(payload));
    if (res.ok) _recordSessionId(payload, res.id);
    _setSaveStatus("saved");
    return res;
  } catch (e) {
    _setSaveStatus("error");
    throw e;
  } finally {
    _saveInFlight = false;
    _savePending = null;
  }
}

// Abandoning is deliberately stronger than navigating home: it drops queued
// autosaves, waits for an in-flight create/update to settle, then deletes the
// server draft (including an id resolved while we were waiting). This avoids
// a late autosave recreating the workout after the user abandoned it.
async function abandonSession(workoutName, date, sessionId) {
  const sessionKey = `${workoutName}:${date}`;
  _savePending = null;

  // Give an in-flight save a moment to settle so its id is known. The wait is
  // bounded because a stale/offline client request can hang forever. A loaded
  // session already has a durable id, so it can be deleted through the
  // authenticated server route anyway; a save that lands later is cleaned up
  // by autoSavePayload via _abandonedKey.
  const deadline = Date.now() + 3000;
  while (_saveInFlight && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 50));
  }
  if (_saveInFlight && !sessionId) {
    throw new Error("Timed out waiting for the workout draft to finish saving");
  }

  const resolvedId = _resolvedSessionKey === sessionKey ? _resolvedSessionId : null;
  // Prefer the resolved id: if the loaded document disappeared and an
  // autosave recreated it, sessionId is stale while resolvedId is current.
  const idToDelete = resolvedId || sessionId;
  _abandonedKey = sessionKey;
  try {
    if (idToDelete) await api.deleteSession(idToDelete);
  } catch (e) {
    _abandonedKey = null;
    throw e;
  }

  clearSessionState(workoutName, date);
  if (_resolvedSessionKey === sessionKey) {
    _resolvedSessionKey = null;
    _resolvedSessionId = null;
  }
  return { deleted: !!idToDelete };
}

function hydrateToday(exercises, todaySets) {
  const map = new Map();
  exercises.forEach((ex, eIdx) => {
    ex.sets.forEach((s, sIdx) => {
      const key = `${s.saveExerciseName}|${s.kind === "warmup" ? "warmup" : "working"}|${s.setNumber}`;
      map.set(key, { eIdx, sIdx });
    });
  });
  const next = exercises.map(ex => ({
    ...ex,
    sets: ex.sets.map(s => ({ ...s, active: false }))
  }));
  if (todaySets && todaySets.length) {
    todaySets.forEach(row => {
      const key = `${currentExerciseName(row.exercise)}|${row.set_type}|${row.set_number}`;
      const ref = map.get(key);
      if (!ref) return;
      const ex = next[ref.eIdx];
      const set = ex.sets[ref.sIdx];
      set.reps = parseInt(row.reps) || null;
      set.rir = row.rir === undefined ? (set.rir ?? null) : row.rir;
      set.completed = true;
      // Keep the log timestamp across reloads — the next autosave writes
      // logged_at back, so dropping it here would erase set timings.
      if (row.logged_at) set.logged_at = row.logged_at;
      const bands = row.bands_json ? safeJSON(row.bands_json) : [];
      set.bands = bands;
      const bandSum = bands.reduce((a, b) => a + b, 0);
      const savedLb = row.weight_lb || 0;
      if (ex.repsOnly && !ex.beltLoad) {
        // Pure reps only — nothing to restore beyond reps/bands above.
      } else if (ex.beltLoad) {
        // Ignore legacy bodyweight values that predate explicit load typing.
        set.weight = storedBeltLoad(row);
      } else if (ex.assist) {
        set.bodyweight = savedLb + bandSum;
      } else if (ex.bandAddon) {
        set.weight = Math.max(0, savedLb - bandSum);
      } else if (ex.isBandsOnly) {
        set.weight = 0;
      } else {
        set.weight = savedLb;
      }
      if (row.grip) set.grip = row.grip;
    });
  }
  return activateNextSet(next);
}

function activateNextSet(exercises) {
  for (const ex of exercises) {
    for (const s of ex.sets) if (s.active) s.active = false;
  }
  // Superset groups pick their member by round-robin (fewest completed working
  // sets first) so a reload mid-superset resumes on the correct partner
  // instead of always re-selecting the first one.
  const seenGroups = new Set();
  for (const ex of exercises) {
    if (ex.skipped) continue;
    if (ex.superset) {
      if (seenGroups.has(ex.superset)) continue;
      seenGroups.add(ex.superset);
      const target = nextSupersetTarget(exercises, ex.superset);
      if (target) {
        exercises[target.eIdx].sets[target.sIdx].active = true;
        return exercises;
      }
      continue;
    }
    let highestCompleted = -1;
    for (let i = 0; i < ex.sets.length; i++) {
      if (ex.sets[i].completed) highestCompleted = i;
    }
    for (let i = highestCompleted + 1; i < ex.sets.length; i++) {
      if (isPendingSet(ex.sets[i])) {
        ex.sets[i].active = true;
        return exercises;
      }
    }
  }
  return exercises;
}

if (typeof window !== "undefined") {
  window.setSessionStateCache = setSessionStateCache;
  window.loadSwaps = loadSwaps;
  window.saveSwaps = saveSwaps;
  window.loadPmStarted = loadPmStarted;
  window.savePmStarted = savePmStarted;
  window.loadSkippedExercises = loadSkippedExercises;
  window.saveSkippedExercises = saveSkippedExercises;
  window.loadDeferred = loadDeferred;
  window.saveDeferred = saveDeferred;
  window.applyDeferredOrder = applyDeferredOrder;
  window.loadBodyweight = loadBodyweight;
  window.saveBodyweight = saveBodyweight;
  window.loadSessionSets = loadSessionSets;
  window.saveSessionSets = saveSessionSets;
  window.clearSessionState = clearSessionState;
  window.serializeForSave = serializeForSave;
  window.autoSavePayload = autoSavePayload;
  window.hydrateToday = hydrateToday;
  window.activateNextSet = activateNextSet;
}

export {
  setSessionStateCache, setSessionTrainingBlock, loadSwaps, saveSwaps, loadPmStarted, savePmStarted,
  loadSkippedExercises, saveSkippedExercises, loadDeferred, saveDeferred, applyDeferredOrder,
  loadBodyweight, saveBodyweight, loadSessionSets, saveSessionSets, serializeForSave,
  clearSessionState, autoSavePayload, finishSavePayload, abandonSession, hydrateToday, activateNextSet,
  getSaveStatus, onSaveStatus,
};
