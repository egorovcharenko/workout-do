"use client";
import { useCallback, useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { flushSync } from "react-dom";
import { CABLE_CHEST_FLY, restoreChestFlyPrescription } from "@/lib/cable-chest-fly";
import { SQUAT_EXERCISE, dropRetiredSquatWarmup } from "@/lib/squat-warmups";
import { api } from "@/lib/db/api";
import { canApplyResolvedSessionId, selectScopedSaveTiming } from "@/lib/session-save-scope";
import {
  TEST_MODE, T, GRIP_LABELS, WORKOUTS, ALL_WORKOUTS, MAIN_WORKOUTS, localDate, SWAP_GROUPS, isDeloadActive, planEntryForWorkout,
  estimateActiveWorkoutDuration,
} from "@/lib/legacy/shared";
import { applySwaps } from "@/lib/legacy/standards";
import {
  loadSwaps, saveSwaps, loadSkippedExercises, loadDeferred, applyDeferredOrder,
  loadSessionSets, serializeForSave, autoSavePayload, hydrateToday, activateNextSet, setSessionTrainingBlock,
} from "@/lib/legacy/session-persistence";
import { flattenTemplate, applyDeloadPrescription, applyPlanPrescription, computeSessionTimes } from "@/lib/legacy/session-utils";
import "./icons";
import { useWorkoutTimers } from "./useWorkoutTimers";
import { useWorkoutActions } from "./useWorkoutActions";
import { useWorkoutCompletion } from "./useWorkoutCompletion";
import { Header } from "./Header";
import { ExerciseNav } from "./ExerciseNav";
import { WorkoutCompleteScreen } from "./WorkoutCompleteScreen";
import { GymSession } from "./GymSession";
import { StatsPane } from "./StatsPane";

import { buildExerciseDurationHistory, estimateExerciseDurationMeta } from "@/lib/legacy/duration-estimates";
import { mergeTemplateAndSavedSet, shouldKeepRemovedWarmup } from "@/lib/legacy/exercise-history";
import { currentExerciseName, savedSetsForExercise } from "@/lib/legacy/exercise-renames";
import { isBeltLoadExercise } from "@/lib/legacy/belt-load";
import { warn } from "@/lib/log";
import { regularToBlockWorkoutId, trainingBlockHints, resolveTrainingBlockSession } from "@/lib/training-block";
import { applyProgramBuilder, parseProgramBuilder, programWorkouts as builderProgram } from "@/lib/program-builder";
import { mainProgramContext } from "@/lib/main-program";
import { withFollowupLoads } from "@/lib/legacy/followup-load";
import { withRepGuidance } from "@/lib/legacy/rep-guidance";
import { latestLoggedSet } from "@/lib/legacy/set-rir";
import {
  firstPendingSetIndex,
  isResolvedSet,
  selectedSetWeight,
  shouldRestoreCustomExercise,
} from "@/lib/legacy/session-mutations";

// ─── file: workout-session-app.js ───

function App() { const [workoutId, setWorkoutId] = useState(() => { const fromUrl = new URLSearchParams(window.location.search).get("w");
    return (fromUrl && ALL_WORKOUTS.some(w => w.id === fromUrl)) ? fromUrl : MAIN_WORKOUTS[0].id; });
  const requestedWorkout = useMemo(() => ALL_WORKOUTS.find(w => w.id === workoutId) || MAIN_WORKOUTS[0], [workoutId]);
  const [sessionWorkout, setSessionWorkout] = useState(null);
  const workout = sessionWorkout?.id === workoutId ? sessionWorkout : requestedWorkout;
  const [rawExercises, setExercises] = useState([]);
  const [sessionDate, setSessionDate] = useState(() => localDate());
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [sessionBlock, setSessionBlock] = useState(null);
  const [programWorkouts, setProgramWorkouts] = useState(MAIN_WORKOUTS);
  const [sessionId, setSessionId] = useState(null);
  const [focused, setFocused] = useState(null);
  const { elapsed, startedAt, rest, setElapsed, setStartedAt, setRest, startTimer, restAdd, restSkip, restToggle, resetTimers } = useWorkoutTimers(workoutId, rawExercises);
  const [history, setHistory] = useState([]);
  const exercises = useMemo(() => withRepGuidance(rawExercises, history, {
    workout, block: sessionBlock, sessionId, date: sessionDate, startedAt,
  }), [rawExercises, history, workout, sessionBlock, sessionId, sessionDate, startedAt]);
  const [statHistory, setStatHistory] = useState({});
  const [swaps, setSwaps] = useState({});
  const dataRef = useRef({ last: {}, hints: {} });
  // Bumped when the program document changes under an open session, which
  // re-runs the loader below: logged sets are merged back in by the same path
  // that restores them after a refresh, so nothing typed in is lost.
  const [programToken, setProgramToken] = useState(0);
  useEffect(() => {
    let seen = null;
    let stop = () => {};
    try {
      stop = api.watchSettings((settings) => {
        const next = String(settings?.program_builder ?? "");
        if (seen === null) { seen = next; return; }
        if (next !== seen) { seen = next; setProgramToken(t => t + 1); }
      });
    } catch (e) { warn("session", "live program updates unavailable", e); }
    return () => stop();
  }, []);
  useEffect(() => { let cancelled = false;
    // settings goes first: it's the cheapest query but gates deload/bodyweight,
    // and a single-threaded dev server processes requests in arrival order —
    // listed last it queues behind the heavy queries and can hit fetchT's timeout.
    (async () => { try { let workout = requestedWorkout; const results = await Promise.allSettled([ api.settings(), api.todaySession(workout.name), api.hints(), api.allHistory(), api.history1RM() ]);
        if (cancelled) return;
        const today = results[1].status === "fulfilled" ? results[1].value : null;
        let hints = results[2].status === "fulfilled" ? results[2].value : {};
        const allHistory = results[3].status === "fulfilled" ? results[3].value || [] : [];
        setHistory(allHistory);
        setStatHistory(results[4].status === "fulfilled" ? results[4].value || {} : {});
        const settings = results[0].status === "fulfilled" ? results[0].value : null;
        if (!settings || results[1].status !== "fulfilled") {
          throw new Error("Your program or active workout could not be loaded. Reload to try again.");
        }
        if (settings) {
          window.USER_SETTINGS = settings;
        }
        const mappedId = regularToBlockWorkoutId(workout.id);
        if (!today && mappedId) {
          const url = new URL(window.location.href);
          url.searchParams.set("w", mappedId);
          window.history.replaceState({}, "", url);
          setWorkoutId(mappedId);
          return;
        }
        let blockContext = null;
        if (workout.trainingBlockId) {
          if (results[3].status !== "fulfilled") {
            throw new Error("Your workout history could not be loaded. Reload to try again.");
          }
          blockContext = mainProgramContext(settings, today);
          ({ workout, block: blockContext } = resolveTrainingBlockSession(workout, blockContext, today, WORKOUTS));
          // Builder edits (sets, reps, rest, warm-ups, supersets, exercises) apply
          // to program workouts, including one already in progress.
          if (workout.permanent) workout = applyProgramBuilder([workout], parseProgramBuilder(settings))[0];
          hints = trainingBlockHints(workout, allHistory, blockContext, today?.id);
        }
        setSessionWorkout(workout);
        setSessionBlock(blockContext);
        const menu = builderProgram(settings);
        setProgramWorkouts(menu.some(w => w.id === workout.id) ? menu : [workout, ...menu]);
        // Deload status is frozen per session: an existing today-session's
        // saved state wins over the current toggle, so flipping the toggle at
        // home mid-workout doesn't mutate an in-flight session. A saved
        // session with no deload marker (predates the feature, or saved by
        // old code) was started normal — treat missing key as false.
        let deload = isDeloadActive(settings);
        if (today && today.state_json) {
          try {
            deload = !!JSON.parse(today.state_json).deload;
          } catch (e) { /* parse error already logged below */ }
        } else if (today) {
          deload = !!today.is_deload;
        }
        if (workout.trainingBlockId) deload = false;
        window.SESSION_DELOAD = deload;
        dataRef.current = { hints: hints || {} };
        const activeDate = (today && today.date) ? today.date : localDate();
        setSessionDate(activeDate);
        if (today && today.state_json) {
          try {
            window.setSessionStateCache(workout.name, activeDate, JSON.parse(today.state_json));
          } catch (e) {
            console.error("[V2] failed to parse state_json:", e);
          }
        }
        setSessionTrainingBlock(workout.name, activeDate, blockContext);
        const swapMap = loadSwaps(workout.name, activeDate);
        let hasNewSwap = false; if (!workout.trainingBlockId && today && today.sets) { today.sets.forEach(set => { if (set.exercise === "Barbell Back Squat" && !swapMap["0"]) { swapMap["0"] = "Barbell Back Squat";
              hasNewSwap = true; }
            if (set.exercise === "Dips" && !swapMap["5-0"]) { swapMap["5-0"] = "Dips";
              hasNewSwap = true; } }); }
        if (hasNewSwap) saveSwaps(workout.name, activeDate, swapMap);
        setSwaps(swapMap); let exs = flattenTemplate(applySwaps(workout, swapMap), {}, hints || {});
        if (window.SESSION_DELOAD) exs = applyDeloadPrescription(exs);
        // Planned prescriptions (concrete weights/reps/extra exercises from
        // the plan queue) win over both hints and the deload transform.
        if (!workout.trainingBlockId) exs = applyPlanPrescription(exs, planEntryForWorkout(workout.name));
        const savedSetsMap = loadSessionSets(workout.name, activeDate);
        if (savedSetsMap && Object.keys(savedSetsMap).length) {
          const templateNames = new Set(exs.map(ex => ex.name));
          exs = exs.map(ex => {
            // Sets saved before a rename live under the old name; merge them
            // into the renamed exercise instead of restoring a duplicate.
            const stored = savedSetsForExercise(savedSetsMap, ex.name);
            const saved = ex.name === CABLE_CHEST_FLY.name
              ? restoreChestFlyPrescription(ex.sets, stored)
              : ex.name === SQUAT_EXERCISE && workout.trainingBlockId
                ? dropRetiredSquatWarmup(stored, ex.sets)
                : stored;
            if (saved && saved.length) {
              const savedWarmups = saved.filter(s => s.kind === "warmup");
              const savedWorking = saved.filter(s => s.kind === "work");

              const templateWarmups = ex.sets.filter(s => s.kind === "warmup");
              const templateWorking = ex.sets.filter(s => s.kind === "work");

              const mergedWarmups = [];
              const maxWarmups = savedWarmups.length;
              for (let i = 0; i < maxWarmups; i++) {
                const ts = templateWarmups[i];
                const ss = savedWarmups[i];
                if (ts) {
                  mergedWarmups.push(mergeTemplateAndSavedSet(ex.name, ts, ss));
                } else if (shouldKeepRemovedWarmup(ex.name, ss)) {
                  mergedWarmups.push(ss);
                }
              }
              // Template gained warmups since this session was saved: append
              // them. Safe to distinguish from "user removed warmups" because
              // removal is all-or-nothing (onRemoveWarmup leaves zero saved).
              if (savedWarmups.length > 0) {
                for (let i = savedWarmups.length; i < templateWarmups.length; i++) {
                  mergedWarmups.push(templateWarmups[i]);
                }
              }

              const mergedWorking = [];
              const maxWorking = savedWorking.length;
              for (let i = 0; i < maxWorking; i++) {
                const ts = templateWorking[i];
                const ss = savedWorking[i];
                if (ts) {
                  mergedWorking.push(mergeTemplateAndSavedSet(ex.name, ts, ss));
                } else {
                  mergedWorking.push(ss);
                }
              }

              return { ...ex, sets: [...mergedWarmups, ...mergedWorking] };
            }
            return ex;
          });

          // Restore any custom added library exercises
          Object.keys(savedSetsMap).forEach(name => {
            // A saved name that maps onto a template exercise was already
            // merged above; restoring it would duplicate the exercise.
            if (templateNames.has(currentExerciseName(name))) return;
            if (!templateNames.has(name)) {
              const saved = savedSetsMap[name];
              if (shouldRestoreCustomExercise(saved)) {
                let official = null;
                if (typeof SWAP_GROUPS !== "undefined" && typeof WORKOUTS !== "undefined") {
                  for (const g of SWAP_GROUPS) {
                    const f = g.exercises.find(e => e.name === name);
                    if (f) { official = f; break; }
                  }
                  if (!official) {
                    for (const w of WORKOUTS) {
                      const f = w.exercises.find(e => e.name === name);
                      if (f) { official = f; break; }
                    }
                  }
                }
                const isAssist = official ? !!official.assist : false;
                const isBandOnly = official ? (official.equipment === "band" && !official.bandAddon && !isAssist && !official.repsOnly) : false;
                
                exs.push({
                  id: `custom-${name}`,
                  name,
                  mode: isAssist ? "bodyweight" : undefined,
                  superset: null,
                  supersetPos: null,
                  repRange: official ? official.reps : "8-12",
                  note: official ? (official.notes || "") : "",
                  rest: official ? (official.rest || 60) : 60,
                  grips: official && official.grips ? official.grips.map(g => ({ id: g, ...GRIP_LABELS[g] })) : null,
                  stages: official ? (official.stages || null) : null,
                  isBandsOnly: isBandOnly,
                  bandAddon: official ? !!official.bandAddon : false,
                  assist: isAssist,
                  repsOnly: official ? !!official.repsOnly : false,
                  beltLoad: isBeltLoadExercise(name),
                  isBarbell: official?.equipment === "barbell",
                  equipment: official ? (official.equipment || null) : null,
                  sets: saved,
                  customAdded: true,
                });
              }
            }
          });
        } if (today && today.id) { exs = hydrateToday(exs, today.sets || []);
          setSessionId(today.id); if (today.started_at) { const startedMs = Date.parse(today.started_at);
            if (!isNaN(startedMs)) setStartedAt(startedMs); }
          setElapsed(today.duration_sec || 0);
        } else { if (exs.length && exs[0].sets.length) exs[0].sets[0].active = true; }
        const skippedNames = loadSkippedExercises(workout.name, activeDate);
        if (skippedNames.size) { exs = exs.map(e => skippedNames.has(e.name) ? { ...e, skipped: true } : e); }
        const deferredNames = loadDeferred(workout.name, activeDate);
        if (deferredNames.length) exs = applyDeferredOrder(exs, deferredNames);
        if (skippedNames.size || deferredNames.length) activateNextSet(exs);
        setExercises(withFollowupLoads(exs, workout)); setLoaded(true);
      } catch (e) { console.error("[V2] mount failed:", e);
        setLoadError(e.message || "The workout could not be loaded. Reload to try again.");
        setLoaded(true); } })(); return () => { cancelled = true; };
  }, [requestedWorkout, setElapsed, setStartedAt, programToken]);
  const startedAtRef = useRef(startedAt);
  const elapsedRef = useRef(elapsed);
  const saveScopeRef = useRef(`${workout.name}:${sessionDate}`);
  useEffect(() => {
    startedAtRef.current = startedAt;
    elapsedRef.current = elapsed;
    saveScopeRef.current = `${workout.name}:${sessionDate}`;
  }, [startedAt, elapsed, workout.name, sessionDate]);
  const saveDebounceRef = useRef(null);
  const pendingSaveRef = useRef(null);
  const flushPendingSave = useCallback(() => {
    clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = null;
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    const {
      currentExercises, currentSessionId, currentStartedAt, currentElapsed,
      workoutName, activeDate, saveScope,
    } = pending;
    const timing = selectScopedSaveTiming(
      saveScope,
      saveScopeRef.current,
      { startedAt: currentStartedAt, elapsed: currentElapsed },
      { startedAt: startedAtRef.current, elapsed: elapsedRef.current },
    );
    const latestStartedAt = timing.startedAt;
    const latestElapsed = timing.elapsed;
    const payload = serializeForSave(currentExercises, workoutName, currentSessionId, latestStartedAt, latestElapsed, activeDate);
    if (payload.sets.length === 0 && !latestStartedAt && !currentSessionId) return;
    autoSavePayload(payload, (newId) => {
      if (canApplyResolvedSessionId(saveScope, saveScopeRef.current, currentSessionId, newId)) setSessionId(newId);
    });
  }, []);
  const queueSave = (currentExercises, currentSessionId, currentStartedAt, currentElapsed) => {
    clearTimeout(saveDebounceRef.current);
    pendingSaveRef.current = {
      currentExercises,
      currentSessionId,
      currentStartedAt,
      currentElapsed,
      workoutName: workout.name,
      activeDate: sessionDate,
      saveScope: `${workout.name}:${sessionDate}`,
    };
    saveDebounceRef.current = setTimeout(flushPendingSave, 400);
  };
  const cancelQueuedSave = useCallback(() => {
    clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = null;
    pendingSaveRef.current = null;
  }, []);
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushPendingSave();
    };
    window.addEventListener("pagehide", flushPendingSave);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      flushPendingSave();
      window.removeEventListener("pagehide", flushPendingSave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [flushPendingSave]);
  const onPickWorkout = (id) => { if (id === workoutId) return;
    flushPendingSave();
    const url = new URL(window.location.href); url.searchParams.set("w", id);
    window.history.replaceState({}, "", url);
    setLoaded(false); setLoadError(null); setSessionBlock(null); setExercises([]); setSessionId(null); setHistory([]); setStatHistory([]); setSwaps({});
    setSessionDate(localDate()); setFocused(null); resetTimers(id);
    setWorkoutId(id); };
  const actions = useWorkoutActions({ workout, exercises, setExercises, sessionDate, sessionId, setSessionId, startedAt, elapsed, swaps, setSwaps, dataRef, startTimer, setRest, queueSave, cancelQueuedSave });
  const lastLogged = latestLoggedSet(exercises);
  const currentIdx = (() => { let i = exercises.findIndex(e => !e.skipped && e.sets.some(s => s.active));
    if (i !== -1) return i;
    i = exercises.findIndex(e => !e.skipped && e.sets.some(s => !isResolvedSet(s)));
    if (i !== -1) return i;
    return exercises.length - 1; })();
  const focusIdx = focused?.currentIdx === currentIdx ? focused.idx : null;
  const totalSets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const doneSets = exercises.reduce((n, e) => e.skipped ? n + e.sets.length : n + e.sets.filter(s => s.completed || s.userSkipped).length, 0);
  const isFinished = totalSets > 0 && doneSets === totalSets;
  const abandonSummary = {
    loggedSets: exercises.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0),
    exercises: exercises.filter(e => e.sets.some(s => s.completed)).length,
  };
  const completion = useWorkoutCompletion({ isFinished, elapsedSec: elapsed, scope: `${workoutId}:${sessionDate}` });
  const durationHistory = useMemo(
    () => buildExerciseDurationHistory(history, { excludeSessionId: sessionId }),
    [history, sessionId],
  );
  // Crossfade the exercise card when jumping between exercises (skipped when
  // unsupported or when the user prefers reduced motion).
  const withViewTransition = (update) => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) return update();
    document.startViewTransition(() => flushSync(update));
  };
  const onSelectExercise = (idx) => withViewTransition(() => selectExercise(idx));
  const selectExercise = (idx) => { setFocused(idx == null ? null : { idx, currentIdx });
    const ex = exercises[idx]; if (!ex || ex.skipped) return;
    const hasActiveHere = ex.sets.some(s => s.active);
    const firstIncomplete = firstPendingSetIndex(ex);
    if (!hasActiveHere && firstIncomplete !== -1) { const next = exercises.map((e) => ({ ...e, sets: e.sets.map(s => s.active ? { ...s, active: false } : s), }));
      next[idx] = { ...next[idx], sets: next[idx].sets.map((s, j) => j === firstIncomplete ? { ...s, active: true } : s), };
      actions.onPickWeight(idx, firstIncomplete, next[idx].sets[firstIncomplete].weight, next); } };
  const onSelectSet = (exIdx, setIdx) => { setFocused({ idx: exIdx, currentIdx });
    const ex = exercises[exIdx]; if (!ex || ex.skipped) return;
    const next = exercises.map((e, idx) => idx !== exIdx ? { ...e, sets: e.sets.map(s => s.active ? { ...s, active: false } : s) } : { ...e, sets: e.sets.map((s, j) => ({ ...s, active: j === setIdx, userSkipped: j === setIdx ? false : s.userSkipped })), });
    const selectedSet = next[exIdx].sets[setIdx];
    if (!selectedSet) return;
    actions.onPickWeight(exIdx, setIdx, selectedSetWeight(selectedSet), next); };
  if (!loaded) { return ( <div style={{ height: "100%", overflowY: "auto" }}>
        <div style={{ maxWidth: 448, margin: "0 auto", minHeight: "100%", background: T.page }}>
          <Header workout={workout} workouts={programWorkouts} onPickWorkout={onPickWorkout} done={0} total={0} elapsedSec={0} deload={!!window.SESSION_DELOAD} />
          <div style={{ margin: "40px 16px", padding: "20px", textAlign: "center", color: T.muted, fontFamily: T.mono, fontSize: 13, border: `1px dashed ${T.cardBorder}`, borderRadius: 12 }}>
            loading workout…
          </div>
        </div>
      </div> ); }
  if (loadError) return <div style={{ padding: 24, color: T.text }}><p role="alert">{loadError}</p><Link href="/" style={{ color: T.accentLight }}>Back to workouts</Link></div>;
  if (completion.showRecap) return <WorkoutCompleteScreen
    bodyweightLb={window.USER_SETTINGS?.bodyweight}
    workoutName={workout.name}
    elapsedSec={completion.elapsedSec}
    exercises={exercises}
    sessionDate={sessionDate}
    history={history}
    sessionId={sessionId}
    startedAt={startedAt}
    testMode={TEST_MODE}
    onReview={() => { setFocused({ idx: currentIdx, currentIdx }); completion.review(); }}
    onFinish={() => actions.onFinishWorkout(completion.elapsedSec)} />;
  const shownIdx = (focusIdx != null && exercises[focusIdx]) ? focusIdx : currentIdx;
  const shownExercise = shownIdx !== null ? exercises[shownIdx] : null;
  const currentTimeMs = startedAt ? startedAt + elapsed * 1000 : null;
  const sessionTimes = computeSessionTimes(exercises, startedAt, isFinished ? null : currentIdx, currentTimeMs);
  const exerciseDurationMeta = exercises.map((exercise, index) => estimateExerciseDurationMeta(
    exercise,
    durationHistory[exercise.name] || [],
    sessionTimes.byExercise[index] || 0,
  ));
  const plannedWorkoutSec = estimateActiveWorkoutDuration(exercises);
  const plannedExerciseSec = exerciseDurationMeta.reduce((sum, meta) => sum + meta.plannedSec, 0);
  const expectedExerciseSec = exerciseDurationMeta.reduce((sum, meta) => sum + meta.estimatedSec, 0);
  const historyExerciseCount = exerciseDurationMeta.filter((meta) => meta.sampleCount > 0).length;
  const expectedWorkoutBase = plannedExerciseSec > 0
    ? plannedWorkoutSec * (expectedExerciseSec / plannedExerciseSec)
    : plannedWorkoutSec;
  const expectedWorkoutSec = isFinished && elapsed > 0
    ? elapsed
    : Math.max(elapsed, Math.round(expectedWorkoutBase / 15) * 15);
  const workoutDurationMeta = {
    plannedSec: plannedWorkoutSec,
    estimatedSec: expectedWorkoutSec,
    actualSec: elapsed,
    sampleCount: 0,
    historyExerciseCount,
    source: isFinished && elapsed > 0 ? "actual" : elapsed > 0 ? "live" : historyExerciseCount ? "history" : "plan",
    complete: isFinished,
  };
  const timeline = ( <ExerciseNav
      exercises={exercises}
      durationMeta={exerciseDurationMeta}
      shownIdx={shownIdx}
      currentIdx={currentIdx}
      onSelect={onSelectExercise}
      onSelectSet={onSelectSet}
      onSwapExercise={actions.onSwapExercise}
      onAddExercise={actions.onAddExercise}
      isFinished={isFinished} /> );
  if (!shownExercise) return <div style={{ padding: 24 }}>No exercises. <Link href="/builder">Edit workouts</Link></div>;
  const header = <Header
            workout={workout}
            workouts={programWorkouts}
            onPickWorkout={onPickWorkout}
            onAbandon={isFinished ? undefined : actions.onAbandonWorkout}
            abandonSummary={abandonSummary}
            done={doneSets}
            total={totalSets}
            elapsedSec={completion.elapsedSec}
            durationMeta={workoutDurationMeta}
            deload={!!window.SESSION_DELOAD} />;
  const stats = <StatsPane
            exercise={shownExercise}
            history={history}
            statHistory={statHistory}
            sessionDate={sessionDate}
            startedAt={startedAt}
            bodyweightLb={window.USER_SETTINGS?.bodyweight}
            exercises={exercises}
            sessionId={sessionId} />;
  return <GymSession key={workoutId}
    header={header} stats={stats} timeline={timeline} exercises={exercises}
    index={shownIdx} current={currentIdx} actions={actions} last={lastLogged}
    selectExercise={onSelectExercise} selectSet={onSelectSet}
    rest={rest} add={restAdd} skip={restSkip} toggle={restToggle}
    finished={isFinished} recap={completion.show} note={planEntryForWorkout(workout.name)?.note}
    remaining={Math.max(0, workoutDurationMeta.estimatedSec - elapsed)} />;
}

export default App;
