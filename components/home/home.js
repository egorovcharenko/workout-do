// ─── file: workout-ui-home.js ───
// UI rendering logic for the Home tab of Workout Tracker

import { equipmentKind, setupFor } from "@/lib/home-gym";
import { api } from "@/lib/db/api";
import {
  workoutDisplayName,
  WORKOUTS,
  ALL_WORKOUTS,
  T,
  LEGACY_WORKOUT_NAMES,
  localDate,
  isDeloadActive,
  estimateTemplateWorkoutDuration,
  parseWorkoutPlan,
  SWAP_GROUPS,
} from "@/lib/legacy/shared";
import { EXERCISE_MUSCLES } from "@/lib/legacy/standards";
import { loadSkippedExercises } from "@/lib/legacy/session-persistence";
import { legacyNamesFor } from "@/lib/legacy/exercise-renames";
import { state } from "./state";
import { renderSessionList } from "./history";
import { renderCalendar } from "./calendar";
import { renderMeasurementsCard } from "./measurementsCard";
import { render } from "./shell";
import { recentActivity, latestLift, latestBody } from "./overview";
import { isStoredSessionFinished, storedSessionProgress } from "@/lib/legacy/session-status";
import { mainProgramSchedule, nextProgramWorkout } from "@/lib/main-program";
import { renderLatestWorkoutRecap } from "./recap";
import { programWorkouts } from "@/lib/program-builder";

// The calendar supplies rest dates. Completed sessions determine lift order,
// so an extra rest day never silently skips a workout.
function renderSchedule(program, activeWorkout, isOngoing) {
  const today = localDate();
  const { workoutId, upcoming } = mainProgramSchedule(window.USER_SETTINGS, today);
  const completed = (state.history || []).filter(s => s.date === today && isStoredSessionFinished(s))
    .sort((a, b) => String(b.started_at || '').localeCompare(String(a.started_at || '')))
    .map(s => program.find(w => programWorkoutNames(w.id).includes(s.workout_name))).find(Boolean);
  let cursor = program.findIndex(w => w.id === activeWorkout.id);
  const days = [{ date: today, workoutId }, ...upcoming].map((day, i) => {
    const done = i === 0 && !isOngoing && completed;
    const training = day.workoutId || (i === 0 && isOngoing);
    const workout = done || (training ? program[cursor++ % program.length] : null);
    const label = workout ? workoutDisplayName(workout.name).replace(/ Focus$/i, '') : 'Rest';
    const date = new Date(day.date + 'T12:00:00');
    const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
    return `<li${i === 0 ? ' aria-current="date"' : ''} class="${workout ? '' : 'schedule-rest'}">
      <time datetime="${day.date}">${i === 0 ? 'Today' : weekday + ' ' + date.getDate()}</time>
      <strong>${done ? '<span aria-label="Completed">✓</span> ' : ''}${escapeHtml(label)}</strong>
    </li>`;
  });
  return `<ol class="home-schedule" aria-label="Training schedule">${days.join('')}</ol>`;
}

function renderWorkoutMuscleMap(w) {
  const muscles = {};
  const add = (mapping, sets) => {
    if (!mapping) return;
    (mapping.primary || []).forEach(m => { muscles[m] = (muscles[m] || 0) + sets; });
    (mapping.secondary || []).forEach(m => { muscles[m] = (muscles[m] || 0) + sets * 0.5; });
  };
  w.exercises.forEach(ex => {
    const sets = ex.sets || 3;
    if (ex.supersetExercises) {
      ex.supersetExercises.forEach(sub => add(EXERCISE_MUSCLES[sub.name], sets));
    } else {
      add(EXERCISE_MUSCLES[ex.name], sets);
    }
  });

  const sorted = Object.entries(muscles)
    .filter(([_, sets]) => sets > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const badgeHTML = sorted.map(([id], index) => {
    const label = window.MUSCLE_GROUPS?.[id]?.label || id;
    return `<span class="home-muscle home-muscle-${index}">${escapeHtml(label)}</span>`;
  }).join("");
  return `<div class="home-muscles">${badgeHTML}</div>`;
}

function displayPrescription(w) {
  if (w.trainingBlockId) return w;
  const deload = isDeloadActive(window.USER_SETTINGS || {});
  return deload ? { ...w, exercises: w.exercises.map(ex => ({ ...ex, sets: 1 })) } : w;
}

function renderWorkoutCard(w, isSuggested, isOngoing, logged, expected, pct, badge = '') {
  const prescription = displayPrescription(w);
  const minutes = Math.round(estimateTemplateWorkoutDuration(prescription) / 60);
  if (!isSuggested) {
    const lead = w.exercises.flatMap(ex => ex.supersetExercises || [ex]).slice(0, 2).map(ex => ex.name).join(' · ');
    return `<a class="home-then-row" href="/session?w=${encodeURIComponent(w.id)}">
      <span class="home-row-copy"><strong>${escapeHtml(workoutDisplayName(w.name))}${badge ? ` <span class="home-row-badge">${escapeHtml(badge)}</span>` : ''}</strong><span class="home-lead">${escapeHtml(lead)}</span></span>
      <span class="home-duration">~${minutes} min</span></a>`;
  }
  const stations = { barbell: "REP rack", cable: "Speediance", bench: "REP bench", decline: "Decline bench" };
  let previousStation;
  const rowHTML = ex => {
    if (w.trainingBlockId) {
      const station = equipmentKind(ex);
      const heading = station !== previousStation && stations[station]
        ? `<h3 class="station-heading" data-station="${station}">${stations[station]}</h3>` : "";
      previousStation = station;
      const cue = setupFor(ex);
      return `${heading}<div class="home-exercise"><span>${escapeHtml(ex.name)}${cue ? `<small>${escapeHtml(cue)}</small>` : ""}</span><span class="home-value">${ex.sets} ${ex.sets === 1 ? "set" : "sets"}</span></div>`;
    }
    // Rows saved before a rename live under the old name; check those too so
    // a renamed exercise still shows its last weight.
    const last = [ex.name, ...legacyNamesFor(ex.name)]
      .flatMap(n => [1, 2, 3].map(i => state.lastSession[`${n}|working|${i}`])).find(Boolean);
    const weight = last?.weight_lb ?? '—', reps = last?.reps ?? '—';
    const value = !last ? '—' : ex.repsOnly ? `${reps} reps` : `${weight} × ${reps}`;
    return `<div class="home-exercise"><span title="${escapeHtml(ex.name)}">${escapeHtml(ex.name)}</span><span class="home-value">${escapeHtml(value)}</span></div>`;
  };
  const rows = w.exercises.map(ex => ex.supersetExercises
    ? `<div class="home-superset">${ex.supersetExercises.map(rowHTML).join('')}</div>` : rowHTML(ex)).join('');
  const deload = !w.trainingBlockId && isDeloadActive(window.USER_SETTINGS || {});
  const sets = planExpectedWorkingSets(w, deload);
  const fromPlan = !w.trainingBlockId && !isOngoing && parseWorkoutPlan(window.USER_SETTINGS || {}).length > 0;
  return `<section class="training-plan" aria-label="Up next workout">
    <div class="training-plan-top"><div class="home-row-copy">
      <div class="home-kickers"><span class="home-label home-accent">${isOngoing ? 'In progress' : fromPlan ? 'Up next · from plan' : 'Up next'}</span>${deload ? '<span class="home-deload-badge">DELOAD</span>' : ''}</div>
      <h2>${escapeHtml(workoutDisplayName(w.name))}</h2><span class="home-meta">${sets} sets · ~${minutes} min</span>
      ${isOngoing ? `<div class="home-progress" role="progressbar" aria-label="Workout sets" aria-valuemin="0" aria-valuemax="${expected}" aria-valuenow="${logged}"><span style="width:${pct}%"></span></div><span class="home-meta">${logged}/${expected} sets</span>` : ''}
    </div>${renderWorkoutMuscleMap(w)}</div>
    <a class="home-start" href="/session?w=${encodeURIComponent(w.id)}">${isOngoing ? 'Resume' : 'Start'} ${escapeHtml(workoutDisplayName(w.name))}</a>
    <div class="station-list">${rows}</div>
  </section>`;
}

// Skeleton mirroring the home layout (deload strip, workout cards, calendar,
// summary cards) so the first paint never shows default values as answers.
// ---- Planned-workout queue ("Plan") ----------------------------------------
// The queue lives in settings.workout_plan (see lib/legacy/shared.js). Home
// shows it as an ordered card above the workout list; the front entry becomes
// the suggested "up next" workout instead of the fixed rotation.

const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Resolve a user-typed workout token to a WORKOUTS entry: exact name/id first
// (legacy names accepted), then name minus the "Main:"/"Micro:" prefix, then a
// unique substring among the program workouts.
function resolvePlanWorkout(token) {
  const t = token.trim().toLowerCase();
  if (!t) return null;
  const legacyKey = Object.keys(LEGACY_WORKOUT_NAMES).find(k => k.toLowerCase() === t);
  const canonName = legacyKey ? LEGACY_WORKOUT_NAMES[legacyKey] : null;
  let w = WORKOUTS.find(x => x.name.toLowerCase() === t || x.id.toLowerCase() === t || (canonName && x.name === canonName));
  if (w) return w;
  const program = WORKOUTS.filter(x => x.program);
  w = program.find(x => x.name.toLowerCase().replace(/^(main|micro):\s*/, "") === t);
  if (w) return w;
  const subs = program.filter(x => x.name.toLowerCase().includes(t));
  return subs.length === 1 ? subs[0] : null;
}

// ---- Plan prescription text format ----------------------------------------
// A workout line may be followed by indented exercise lines carrying concrete
// targets, which the session pre-fills (see applyPlanPrescription):
//   Main: Squat -- rebuild starts
//     Barbell Bench Press: 155x4, 140x8x3
//     + Lat Pulldown: 70x10x3
// Set tokens: WxR (one set), WxRxS (S sets), bare R (reps only, weight from
// history). "+" adds an exercise that isn't in the template.

function resolveLibraryExercise(token) {
  const t = token.trim().toLowerCase();
  const all = [];
  SWAP_GROUPS.forEach(g => g.exercises.forEach(e => all.push(e.name)));
  const exact = all.find(n => n.toLowerCase() === t);
  if (exact) return exact;
  const subs = all.filter(n => n.toLowerCase().includes(t));
  return subs.length === 1 ? subs[0] : null;
}

function parsePlanSetTokens(setsStr) {
  const sets = [];
  for (const tok of setsStr.split(",").map(s => s.trim()).filter(Boolean)) {
    let m;
    if ((m = tok.match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+)\s*x\s*(\d+)$/i))) {
      for (let i = 0; i < +m[3]; i++) sets.push({ w: +m[1], r: +m[2] });
    } else if ((m = tok.match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+)$/i))) {
      sets.push({ w: +m[1], r: +m[2] });
    } else if ((m = tok.match(/^(\d+)$/))) {
      sets.push({ w: null, r: +m[1] });
    } else {
      return { error: `Can't parse set "${tok}" — use weight x reps (155x5), weight x reps x sets (140x8x3), or bare reps (8)` };
    }
  }
  return { sets };
}

function parsePlanItemLine(line, entry) {
  const add = line.startsWith("+");
  const body = add ? line.slice(1).trim() : line;
  const ci = body.indexOf(":");
  if (ci === -1) return { error: `Exercise line needs "Name: sets" — got "${line}"` };
  const nameToken = body.slice(0, ci).trim();
  const parsed = parsePlanSetTokens(body.slice(ci + 1).trim());
  if (parsed.error) return parsed;
  let name = nameToken;
  if (add) {
    name = resolveLibraryExercise(nameToken) || nameToken;
  } else {
    const w = WORKOUTS.find(x => x.name === entry.workout);
    const all = [];
    if (w) w.exercises.forEach(ex => ex.supersetExercises ? ex.supersetExercises.forEach(s => all.push(s.name)) : all.push(ex.name));
    const exact = all.find(n => n.toLowerCase() === nameToken.toLowerCase());
    const subs = all.filter(n => n.toLowerCase().includes(nameToken.toLowerCase()));
    if (exact) name = exact;
    else if (subs.length === 1) name = subs[0];
    else return { error: `"${nameToken}" is not in ${entry.workout}${subs.length ? ` (ambiguous: ${subs.join(", ")})` : ""}. Prefix with + to add a new exercise.` };
  }
  return { item: { name, add: add || undefined, sets: parsed.sets } };
}

// Compact set-list display/serialization: equal consecutive weighted sets
// collapse to WxRxN; reps-only sets never collapse (8x3 would read as 8 lb).
function compressPlanSets(sets) {
  const out = [];
  let i = 0;
  while (i < sets.length) {
    let j = i;
    while (j + 1 < sets.length && sets[j + 1].w === sets[i].w && sets[j + 1].r === sets[i].r) j++;
    const n = j - i + 1;
    const s = sets[i];
    if (s.w != null) out.push(n > 1 ? `${s.w}x${s.r}x${n}` : `${s.w}x${s.r}`);
    else out.push(Array(n).fill(String(s.r)).join(", "));
    i = j + 1;
  }
  return out.join(", ");
}

function planEntryToText(e) {
  const workoutName = LEGACY_WORKOUT_NAMES[e.workout] || e.workout;
  const lines = [e.note ? `${workoutName} -- ${e.note}` : workoutName];
  (e.items || []).forEach(it => lines.push(`  ${it.add ? "+ " : ""}${it.name}: ${compressPlanSets(it.sets)}`));
  return lines.join("\n");
}

// Expected working-set count for a workout template (1/exercise on deload).
// Skipped exercises are excluded, mirroring getExpectedSets in renderHome — a
// finished session that skipped a lift logs fewer working sets than the raw
// template, and the plan must still count it as done.
function planExpectedWorkingSets(w, isDeload, skipped) {
  let n = 0;
  w.exercises.forEach(ex => {
    if (ex.supersetExercises) {
      ex.supersetExercises.forEach(sub => {
        if (skipped && skipped.has(sub.name)) return;
        n += isDeload ? 1 : ex.sets;
      });
    } else {
      if (skipped && skipped.has(ex.name)) return;
      n += (isDeload ? 1 : ex.sets);
    }
  });
  return n;
}

// Drop plan entries satisfied by a completed session: any non-active session
// (the day passed) consumes a matching entry outright; a still-active
// (today's) session consumes one only once all template working sets are
// logged. Sessions older than the entry's added-timestamp never consume it.
async function reconcileWorkoutPlan() {
  const remaining = parseWorkoutPlan(window.USER_SETTINGS || {});
  if (!remaining.length) return;
  const activeIds = new Set((state._activeSessions || []).map(s => s.id));
  const sessions = (state.history || []).filter(s => (s.sets || []).some(x => x.reps));
  let changed = false;
  // Oldest first so each session consumes the earliest matching entry.
  for (const sess of sessions.slice().reverse()) {
    const name = LEGACY_WORKOUT_NAMES[sess.workout_name] || sess.workout_name;
    let finished = !activeIds.has(sess.id);
    if (!finished) {
      const w = WORKOUTS.find(x => x.name === name);
      const skipped = loadSkippedExercises(name, sess.date);
      const logged = (sess.sets || []).filter(x => x.reps && x.set_type !== "warmup").length;
      finished = !!w && logged >= planExpectedWorkingSets(w, !!sess.is_deload, skipped);
    }
    if (!finished) continue;
    const ts = sess.started_at ? Date.parse(sess.started_at) : Date.parse(sess.date + "T23:59:59");
    const idx = remaining.findIndex(e =>
      (LEGACY_WORKOUT_NAMES[e.workout] || e.workout) === name && (!e.added || Date.parse(e.added) <= ts));
    if (idx !== -1) { remaining.splice(idx, 1); changed = true; }
  }
  if (!changed) return;
  window.USER_SETTINGS.workout_plan = JSON.stringify(remaining);
  try {
    await api.saveSettings({ workout_plan: window.USER_SETTINGS.workout_plan });
  } catch (e) { console.error("[PLAN] failed to save reconciled plan:", e); }
}

function renderPlanEditor() {
  const text = parseWorkoutPlan(window.USER_SETTINGS || {}).map(planEntryToText).join("\n");
  const names = WORKOUTS.filter(w => w.program).map(w => w.name).join(" · ");
  return `<div class="home-scrim" onclick="if(event.target===this)closePlanEditor()" onkeydown="if(event.key==='Escape')closePlanEditor()">
    <section class="home-modal" role="dialog" aria-modal="true" aria-labelledby="planEditorTitle">
      <h2 id="planEditorTitle">Edit plan</h2>
      <p id="planEditorHelp">One workout per line, in order. Add a note after <code>--</code>. Indent a line to prescribe sets: <code>Bench: 155x4, 140x8x3</code>. Prefix <code>+</code> to add an exercise outside the template.<br>Workouts: ${escapeHtml(names)}</p>
      <label class="home-sr-only" for="planEditorText">Workout plan</label>
      <textarea id="planEditorText" aria-describedby="planEditorHelp planEditorError" spellcheck="false">${escapeHtml(text)}</textarea>
      <div id="planEditorError" role="alert" style="display:none"></div>
      <div class="home-modal-actions"><button class="home-chip" onclick="closePlanEditor()">Cancel</button><button class="home-start" onclick="savePlanEditor()">Save plan</button></div>
    </section></div>`;
}

let planTrigger = null;
function openPlanEditor() {
  planTrigger = document.activeElement;
  state.planEditorOpen = true;
  render();
  document.getElementById('planEditorText')?.focus();
}

function closePlanEditor() {
  state.planEditorOpen = false;
  render();
  // Rendering replaces the trigger node, so restore focus to its new peer.
  const label = planTrigger?.textContent?.trim() || 'Plan';
  [...document.querySelectorAll('.home-page button')].find(b => b.textContent.trim() === label)?.focus();
}
async function savePlanEditor() {
  const ta = document.getElementById("planEditorText");
  if (!ta) return;
  const showError = (msg) => {
    const err = document.getElementById("planEditorError");
    if (err) { err.style.display = "block"; err.textContent = msg; }
  };
  const prev = parseWorkoutPlan(window.USER_SETTINGS || {});
  const entries = [];
  for (const raw of ta.value.split("\n")) {
    if (!raw.trim()) continue;
    // Indented line = exercise prescription for the workout above it.
    if (/^\s/.test(raw)) {
      if (!entries.length) { showError(`Exercise line "${raw.trim()}" has no workout line above it`); return; }
      const entry = entries[entries.length - 1];
      const res = parsePlanItemLine(raw.trim(), entry);
      if (res.error) { showError(res.error); return; }
      (entry.items = entry.items || []).push(res.item);
      continue;
    }
    const line = raw.trim();
    const sepMatch = line.match(/\s+(--|—)\s+/);
    const token = sepMatch ? line.slice(0, sepMatch.index) : line;
    const note = sepMatch ? line.slice(sepMatch.index + sepMatch[0].length).trim() : "";
    const w = resolvePlanWorkout(token);
    if (!w) { showError(`Unknown workout: "${token.trim()}"`); return; }
    entries.push({ id: `p${Date.now()}-${entries.length}`, workout: w.name, note, added: new Date().toISOString() });
  }
  // Keep the original id/added-timestamp for entries that survive an edit, so
  // reconcile still sees sessions completed since they were first planned.
  const sig = (e) => `${e.workout}|${e.note || ""}|${JSON.stringify(e.items || [])}`;
  entries.forEach((e, i) => {
    const kept = prev.find(p => sig(p) === sig(e) && !entries.some((e2, j) => j < i && e2.id === p.id));
    if (kept) { e.id = kept.id; e.added = kept.added; }
  });
  window.USER_SETTINGS = window.USER_SETTINGS || {};
  window.USER_SETTINGS.workout_plan = JSON.stringify(entries);
  state.planEditorOpen = false;
  render();
  try {
    await api.saveSettings({ workout_plan: window.USER_SETTINGS.workout_plan });
  } catch (e) { console.error("[PLAN] failed to save plan:", e); }
}

function homeTokens() {
  return Object.entries(T).filter(([key]) => key !== 'mono').map(([key, value]) => `--home-${key}:${value}`).join(';');
}

function renderHomeSkeleton() {
  if (state.page && state.page !== 'home') return `<main class="home-page report-page" aria-busy="true" aria-label="Loading ${escapeHtml(state.page)}"><div class="shimmer" style="height:62px"></div><div class="shimmer" style="height:240px"></div></main>`;
  return `<main class="home-page" style="${homeTokens()}" aria-busy="true" aria-label="Loading workouts">
    <header class="home-header"><h1>Today</h1></header>
    <section class="training-plan">${[28, 20, 130, 56].map(height => `<div class="shimmer" style="height:${height}px"></div>`).join('')}</section>
    <div class="shimmer" style="height:190px"></div><div class="shimmer" style="height:70px"></div><div class="shimmer" style="height:120px"></div>
  </main>`;
}

function renderActivity() {
  const { days, count } = recentActivity(state.history || []);
  return `<section class="home-tile home-tile-activity"><div class="home-section-heading"><h2 class="home-label">Last 14 days</h2><span class="home-meta">${count} ${count === 1 ? 'session' : 'sessions'}</span></div>
    <div class="home-activity">${days.map(d => `<div class="home-day ${d.count ? 'trained' : ''} ${d.today ? 'today' : ''}" role="img" aria-label="${d.date}: ${d.count} sessions${d.today ? ', today' : ''}" title="${d.date}: ${d.count} sessions"></div>`).join('')}</div>
    <details class="home-details" ${state.calendarOpen ? 'open' : ''} ontoggle="state.calendarOpen=this.open"><summary>View calendar</summary>${renderCalendar()}</details>
  </section>`;
}

function metricHTML(name, metric, unit, neutral = false) {
  const delta = metric?.delta;
  const text = delta == null ? '' : delta === 0 ? '=' : `${delta > 0 ? '+' : '−'}${neutral ? Math.abs(delta).toFixed(1) : Math.abs(delta)}`;
  const color = neutral || !delta ? T.faint : delta > 0 ? T.green : T.red;
  return `<div class="home-stat"><span class="home-stat-name">${name}</span><div class="home-stat-value"><strong>${metric ? (neutral ? metric.value.toFixed(1) : metric.value) : '—'}</strong><span style="color:${color}">${text}</span></div><span class="home-stat-unit">${unit}${metric?.deload ? ' · deload' : ''}</span></div>`;
}

// Same short date as the recap cards: "Sep 6", plus the year if not this year.
function shortDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}

function renderOverview() {
  const lifts = [['Squat', 'Barbell Back Squat'], ['Bench', 'Barbell Bench Press'], ['Cable RDL', 'Cable Romanian Deadlift'], ['OHP', 'Standing Overhead Press']];
  const measurements = state.measurements || [];
  const metrics = [['Weight', 'weight_kg', 'kg'], ['Waist', 'waist_cm', 'cm'], ['Chest', 'chest_cm', 'cm']].map(([label, key, unit]) => ({ label, unit, metric: latestBody(measurements, key) })).filter(x => x.metric);
  const date = metrics.map(x => x.metric.date || '').sort().at(-1);
  // Bento snapshot: one tile per lift (2×2), body metrics in a wide tile.
  return `<section class="home-bento" aria-label="Snapshot">
    ${lifts.map(([label, key]) => `<div class="home-tile home-tile-lift">${metricHTML(label, latestLift(state.ormHistory?.orm, key), 'lb est. 1RM')}</div>`).join('')}
    ${state.ormError ? '<p class="home-note home-tile-wide">Strength history could not be loaded. Reload to try again.</p>' : ''}
    ${metrics.length ? `<div class="home-tile home-tile-wide"><div class="home-section-heading"><h2 class="home-label">Body</h2><span class="home-meta">${escapeHtml(shortDate(date))}</span></div><div class="home-stats">${metrics.map(x => metricHTML(x.label, x.metric, x.unit, true)).join('')}</div></div>` : ''}
  </section>`;
}

function renderHome() {
  if (!state.loaded) return renderHomeSkeleton();
  const deloadOn = false;
  const getExpectedSets = (w) => {
    let count = 0;
    w.exercises.forEach(ex => {
      const exName = ex.name;
      const cachedSkips = loadSkippedExercises(w.name, localDate());
      if (cachedSkips.has(exName)) return;
      if (ex.supersetExercises) {
        ex.supersetExercises.forEach(sub => {
          if (cachedSkips.has(sub.name)) return;
          count += deloadOn ? 1 : ex.sets;
        });
      } else {
        const warmups = ex.noWarmup || state.warmupOff?.[exName] ? 0 : 1;
        count += (deloadOn ? 1 : ex.sets) + warmups;
      }
    });
    return count;
  };

  const getLoggedCount = (w) => {
    const active = (state._activeSessions || []).find(s => (LEGACY_WORKOUT_NAMES[s.workout_name] || s.workout_name) === w.name && s.date === localDate());
    const saved = (state.history || []).find(s => s.id === active?.id);
    return (saved?.sets || []).filter(row => Number(row.reps) > 0).length;
  };

  const getSessionDateStr = () => {
    const today = new Date();
    return today.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  };

  const activeSess = state._activeSessions && state._activeSessions[0];
  const program = programWorkouts(window.USER_SETTINGS, activeSess);
  const nextWorkoutId = nextProgramWorkout(state.history || [], programWorkoutNames);
  const nextW = program.find(w => w.id === nextWorkoutId) || program[0];

  let activeWorkout = nextW;
  let isOngoing = false;
  let logged = 0;
  let expected = 0;
  let pct = 0;

  if (activeSess) {
    const activeName = LEGACY_WORKOUT_NAMES[activeSess.workout_name] || activeSess.workout_name;
    const w = program.find(x => x.name === activeName) || ALL_WORKOUTS.find(x => x.name === activeName);
    if (w) {
      const progress = storedSessionProgress(activeSess);
      expected = progress?.total ?? getExpectedSets(w);
      logged = progress?.completed ?? getLoggedCount(w);
      if (expected > 0 && logged < expected) {
        activeWorkout = w;
        isOngoing = true;
        pct = Math.round((logged / expected) * 100);
      }
    }
  }

  if (state.page && state.page !== 'home') {
    let content;
    if (state.page === 'history') {
      content = `<h1>Workout history</h1>${renderActivity()}<section>${renderSessionList(state.history || [], state._activeSessions || [], localDate(), escapeHtml)}</section>`;
    } else if (state.page === 'tools') {
      content = `<h1>Tools</h1>
      <section class="home-tests"><h2 class="home-label">Test mode · nothing saved</h2><div>${program.filter(w => w.kind !== 'optional').map(w => `<a class="home-chip" href="/session?w=${w.id}&test=1">${escapeHtml(workoutDisplayName(w.name))}</a>`).join('')}</div></section>
      <button class="home-chip home-sync" onclick="window.openSLHistorySync()">Upload missing workouts to Strength Level</button>
      `;
    } else {
      content = renderMeasurementsCard(state.page === 'measurements');
    }
    return `<main class="home-page report-page" style="${homeTokens()}">
      ${isOngoing ? `<a class="resume-link" href="/session?w=${encodeURIComponent(activeWorkout.id)}">Resume ${escapeHtml(workoutDisplayName(activeWorkout.name))} →</a>` : ''}
      ${state.loadError ? '<p role="alert">Couldn’t load your data. Reload to try again.</p>' : ''}
      ${content}
    </main>`;
  }

  const hero = renderWorkoutCard(activeWorkout, true, isOngoing, logged, expected, pct);
  // Every program workout, in rotation order; the one in the card above is marked.
  const remaining = program.map(w => renderWorkoutCard(w, false, false, 0, 0, 0,
    w.id === activeWorkout.id ? (isOngoing ? 'In progress' : 'Up next') : '')).join('');
  return `<main class="home-page" style="${homeTokens()}">
    <header class="home-header"><h1>Today</h1><div class="home-date">${getSessionDateStr()}</div></header>
    ${state.loadError ? "" : renderSchedule(program, activeWorkout, isOngoing)}
    ${state.loadError ? '<p role="alert" class="home-note">Your workout data could not be loaded. Reload to try again.</p>' : ''}
    <div class="training-board">
    ${hero}
    ${renderLatestWorkoutRecap(state.history || [], state._activeSessions || [], undefined, { bodyweightLb: window.USER_SETTINGS?.bodyweight })}
    <section class="training-rotation"><h2 class="home-label">Rotation</h2><div class="home-rotation">${remaining}</div></section>
    </div>
    <div class="training-review">${renderActivity()}${renderOverview()}</div>
    ${state.planEditorOpen ? renderPlanEditor() : ''}
  </main>`;
}

// Rotation id → every name its sessions may be saved under (current + legacy).
function programWorkoutNames(id) {
  const workout = ALL_WORKOUTS.find(w => w.id === id);
  if (!workout) return [];
  return [workout.name, ...Object.keys(LEGACY_WORKOUT_NAMES).filter(name => LEGACY_WORKOUT_NAMES[name] === workout.name)];
}

async function toggleDeload() {
  const on = isDeloadActive(window.USER_SETTINGS || {});
  const body = on
    ? { deload_active: "0" }
    : { deload_active: "1", deload_started: localDate() };
  window.USER_SETTINGS = Object.assign(window.USER_SETTINGS || {}, body);
  render();
  try {
    await api.saveSettings(body);
  } catch (e) {
    console.error("[DELOAD] failed to save toggle:", e);
  }
}

export {
  renderWorkoutMuscleMap,
  renderWorkoutCard,
  renderHomeSkeleton,
  renderHome,
  toggleDeload,
  reconcileWorkoutPlan,
  openPlanEditor,
  closePlanEditor,
  savePlanEditor,
};
