// Shared constants and utility functions for Workout Tracker
import { WRIST_CURL, STANDING_WRIST_CURL } from "../wrist-curls.js";
import { CABLE_CHEST_FLY } from "../cable-chest-fly.js";
import { buildTrainingBlockWorkouts } from "../training-block.js";
import { baseExerciseName } from "../exercise-aliases.js";
import { LEGACY_EXERCISE_NAMES } from "./exercise-renames.js";

// Test/sandbox mode: ?test=1 in the URL runs a session normally but persists
// NOTHING real — no /api/save (gated in autoSavePayload), and every session
// localStorage key is namespaced under a throwaway "test:" prefix. So you can
// rehearse a workout (auto-select, override, swaps, logging) without polluting
// real history or clobbering an in-progress real session.
const TEST_MODE = (typeof location !== "undefined") &&
  new URLSearchParams(location.search).get("test") === "1";
const LS_PREFIX = TEST_MODE ? "test:" : "";

// Design tokens — single source so a future tweak flows through the tree.
const T = {
  page: "#0B0F14", cardBg: "rgba(17,24,39,0.45)", cardBorder: "rgba(255,255,255,0.04)", text: "#E5E7EB", strong: "#F3F4F6",
  muted: "#9CA3AF", faint: "#6B7280", disabled: "#4B5563", accent: "#3B82F6", accentLight: "#60A5FA", amber: "#FBBF24",
  amberMid: "#D97706", amberMuted: "#D6B68A", bands: "#C084FC", bandsText: "#E9D5FF", green: "#34D399", red: "#F87171", inv: "#0B0F14", mono: "ui-monospace, Menlo, monospace"
};

const GRIP_LABELS = {
  neutral: { label: "Neutral", hint: "parallel" }, chinup: { label: "Chin-up", hint: "underhand" }, pullup: { label: "Pull-up", hint: "overhand" }, hammer: { label: "Hammer", hint: "neutral" }, supinated: { label: "Supinated", hint: "underhand" }, reverse: { label: "Reverse", hint: "overhand" }
};

// Band resistance levels (Tribe set: 5 stackable bands)
const BANDS = [{ color: "yellow", lb: 5 }, { color: "green", lb: 15 }, { color: "red", lb: 20 }, { color: "blue", lb: 30 }, { color: "black", lb: 35 }];
const BAND_VALUES = BANDS.map(b => b.lb);

// Staged (skill-progression) exercises: instead of a weight, each set records
// which stage of the ladder it was performed at. The stage id is persisted in
// the per-set `grip` column (same round-trip as Pull-Up grips). Order matters:
// index = difficulty rank, used for progress scoring (see calcSet1RM).
const dragonFlagDemo = (file) => `/exercises/dragon-fly/${file}`;
const DRAGONFLY_STAGES = [
  {
    id: "tuck", label: "Tuck Dragon Flag", hint: "short lever · knees in",
    demoUrl: dragonFlagDemo("tuck.png"),
    demoAlt: "Two-frame illustration of a bald athlete performing a tuck dragon flag on a full-length bench",
    demoCaption: "Keep the tuck tight through the whole lower.",
    how: "Lift the hips, then lower the tucked body as one short lever from the shoulders.",
    cues: ["Grip a fixed support behind your head.", "Shoulders stay planted; knees stay close to the chest."],
    repRule: "the hips leave the bench and the tuck returns under control",
  },
  {
    id: "single-leg", label: "Single-Leg", hint: "alternate the long leg",
    demoUrl: dragonFlagDemo("single-leg.png"),
    demoAlt: "Two-frame illustration of a bald athlete performing a single-leg dragon flag on a full-length bench",
    demoCaption: "Switch the straight leg on the next rep.",
    how: "Keep one knee tucked while the other leg extends the lever; alternate sides every rep.",
    cues: ["Straight leg, squeezed glute, pointed toe.", "Keep the hips in line with the torso—do not let them sag."],
    repRule: "one controlled lower and return is complete; then switch legs",
  },
  {
    id: "tuck-extension", label: "Tuck + Leg Extension", hint: "extend from the tuck",
    demoUrl: dragonFlagDemo("tuck-extension.png"),
    demoAlt: "Two-frame illustration of a bald athlete extending both legs from a tuck dragon flag on a full-length bench",
    demoCaption: "Extend both legs long, then re-tuck before lowering.",
    how: "Hold the tuck flag, extend both legs to a long line, then pull back to the tuck under control.",
    cues: ["Extend only as far as the hips stay up and the back stays flat.", "Re-tuck before the body line breaks."],
    repRule: "both legs extend and return to the tuck without the hips dropping",
  },
  {
    id: "straddle", label: "Straddle", hint: "straight legs · wide",
    demoUrl: dragonFlagDemo("straddle.png"),
    demoAlt: "Two-frame illustration of a bald athlete performing a wide straddle dragon flag on a full-length bench",
    demoCaption: "Wider legs shorten the lever and make it easier.",
    how: "Straighten both knees and open the legs wide while the torso and hips move as one unit.",
    cues: ["Lock both knees before lowering.", "Only lower as far as you can keep the hollow body line."],
    repRule: "the straddle lowers and returns without hips folding or back arching",
  },
  {
    id: "negatives", label: "Full Negatives", hint: "3–5 sec down · reset",
    demoUrl: dragonFlagDemo("negatives.png"),
    demoAlt: "Two-frame illustration of a bald athlete lowering a full dragon flag negative on a full-length bench",
    demoCaption: "Copy the lowering half only, then reset safely.",
    how: "Start straight at the top and lower for 3–5 seconds. Return with a tuck or foot assist.",
    cues: ["Do not turn the reset into a sloppy full rep.", "Stop the negative as soon as the hips pike or back arches."],
    repRule: "one full-body lowering lasts at least 3 seconds",
  },
  {
    id: "dragon-flag", label: "Full Dragon Flag", hint: "straight-body reps",
    demoUrl: dragonFlagDemo("full-dragon-flag.png"),
    demoAlt: "Two-frame illustration of a bald athlete performing a full dragon flag on a full-length bench",
    demoCaption: "Move shoulders-to-ankles as one rigid unit.",
    how: "Raise and lower the entire straight body with no bend at the hips and no bench contact below the shoulders.",
    cues: ["Posteriorly tilt the pelvis and squeeze the glutes.", "Upper back and shoulders are the only contact points."],
    repRule: "one controlled down-and-up keeps a straight line throughout",
  },
  {
    id: "dragon-fly", label: "Dragon Fly · Strict", hint: "full ROM · bottom hover",
    demoUrl: dragonFlagDemo("strict-dragon-fly.png"),
    demoAlt: "Two-frame illustration of a bald athlete performing a strict full-range dragon fly on a full-length bench",
    demoCaption: "Strict stage: hover at the bottom and reverse without resting.",
    how: "Use the full dragon-flag body line through the largest clean range, pausing just above the bench before reversing.",
    cues: ["Hold the bottom hover for 1 second.", "No momentum, bench touch, hip fold, or lumbar arch."],
    repRule: "a full down-and-up includes a 1-second bottom hover",
  },
];
const DRAGONFLY_NOTES = "Use the ladder: choose the hardest stage you can do for 3–8 clean reps. Both sets reach 8 at one stage → move up next workout. If the body line breaks, drop back.";
function stageRank(stages, id) { const i = (stages || []).findIndex(s => s.id === id); return i === -1 ? 0 : i + 1; }
function stageLabel(stages, id) { const s = (stages || []).find(x => x.id === id); return s ? s.label : null; }

// Display labels are separate from saved session names, which identify active
// sessions and the prescription history used for progression.
const WORKOUT_DISPLAY_NAMES = {
  "Strength A": "Squat Focus",
  "Strength Accessories 1": "Dips Focus",
  "Strength B": "RDL Focus",
  "Strength Accessories 2": "Shrugs Focus",
};
// Renames from the workout builder (saved name -> label), set on settings load.
let workoutDisplayOverrides = {};
function setWorkoutDisplayOverrides(map) { workoutDisplayOverrides = map || {}; }
function workoutDisplayName(name) {
  if (Object.hasOwn(workoutDisplayOverrides, name)) return workoutDisplayOverrides[name];
  return Object.hasOwn(WORKOUT_DISPLAY_NAMES, name) ? WORKOUT_DISPLAY_NAMES[name] : name;
}

// Old sessions in the DB keep the workout name they were saved with. Normalize
// every prior name to the current exercise-led name for history and plan lookups.
const LEGACY_WORKOUT_NAMES = {
  "Main A": "Squat Focus",
  "Main: Squat": "Squat Focus",
  "Main B": "RDL Focus",
  "Main: RDL": "RDL Focus",
  "Main: Deadlift": "RDL Focus",
  "Micro: Arms & Core": "Dips Focus",
  "Micro: Arms": "Dips Focus",
  "Micro: Delts & Traps": "Shrugs Focus",
};

const WORKOUTS = [
  {
    id: "main-a", name: "Squat Focus", main: true, program: true, kind: "main", abSplit: "A", rest: 120, warmup: "Empty-bar squats + arm circles, then ramp the bar",
    exercises: [
      { name: "Barbell Back Squat", sets: 3, warmups: 4, reps: "1x5-8, 2x8-10", notes: "Top set: 5–8 reps @ 1–2 RIR, +5 lb at 8. Then 2 back-offs around 90% for 8–10 reps, +5 lb only when both hit 10. No grinders; stop if depth or bracing slips. Set safety pins low.", equipment: "barbell", rest: 150, defaultWarmup: [45, 75, 95, 115], defaultWarmupReps: [10, 5, 5, 3], defaultWork: [125, 115, 115], defaultWorkReps: [6, 8, 8] },
      { name: "Barbell Bench Press", sets: 4, warmups: 3, reps: "1x3-5, 3x8-10", notes: "Rebuild to 180 (no test yet): top set 1x3-5 @ 1-2 RIR, +5 lb when you hit 5. Back-offs 3x8-10 @ 1-2 RIR, +5 lb when the lead set hits 10. No grinding singles. TEST 180 when the top set reaches 170x3. Safeties just below chest.", equipment: "barbell", rest: 150, defaultWarmup: [45, 95, 115], defaultWarmupReps: [10, 5, 3], defaultWork: [155, 140, 140, 140], defaultWorkReps: [4, 8, 8, 8] },
      { name: "Pull-Ups", sets: 3, reps: "1-12", equipment: "band", repsOnly: true, rest: 90, noWarmup: true },
      { name: "Standing Overhead Press", sets: 3, warmups: 1, reps: "6-10", equipment: "barbell", rest: 120, notes: "Front delt. Brace hard." },
      { name: "Lat Pulldown", sets: 3, reps: "8-12", equipment: "cable", rest: 90, noWarmup: true, notes: "Wide bar. Lats in a real rep range: 8-12 @ 1-2 RIR." },
      { name: "Decline Abs Crunches", equipment: "bodyweight", sets: 2, reps: "12-20", rest: 60, noWarmup: true, repsOnly: true, notes: "Decline bench, hands across the chest. Crunch up, lower slowly, no pulling on the neck." },
    ],
  },
  {
    id: "micro-arms", name: "Dips Focus", program: true, kind: "micro", rest: 60, warmup: "One light feel set",
    exercises: [
      { name: "Dips", equipment: "bodyweight", sets: 3, reps: "8-12", repsOnly: true, rest: 75, warmups: 1, defaultWarmup: [0], defaultWarmupReps: [8], video: "https://www.youtube.com/shorts/0326dy_-CzM", notes: "Real triceps load. One bodyweight warmup set (no belt load) first." },
      { name: "Bayesian Cable Curl", sets: 3, reps: "10-15", equipment: "cable", rest: 60, noWarmup: true, notes: "Single-arm, low pulley, face away from the machine, arm slightly behind the torso. Stretch-position biceps. Weight is per side." },
      // Program-wide balance: side delts keep their Shrugs-day cable slot +
      // OHP, so this slot goes to rear delts (otherwise only 2 rear-delt fly sets
      // per week). The old rotation slot adds stretch-position triceps — dips
      // and pushdowns both load the short position.
      { name: "Single-Arm Cable Rear Delt Fly", equipment: "cable", sets: 3, reps: "15-20", rest: 60, noWarmup: true, defaultWork: [15, 15, 15], defaultWorkReps: [15, 15, 15], notes: "High pulley, D-handle, cross-body. Weight is per arm. Three sets in this workout." },
      { name: "Cable Hammer Curls", equipment: "cable", sets: 3, reps: "10-15", rest: 60, noWarmup: true, notes: "Rope on the low pulley, neutral grip. Focus on hammer grip." },
      { name: "Cable Reverse Lunges", equipment: "cable", sets: 3, reps: "10-12", rest: 90, noWarmup: true, notes: "Low pulleys, handles in hands, step back per leg, 10-12 per leg. Weekly quad/glute volume beyond the squat day." },
      { name: "Overhead Tricep Extension", sets: 2, reps: "10-15", rest: 60, noWarmup: true, equipment: "cable", notes: "Rope on the low pulley, face away from the machine, staggered stance, elbows by your ears. Deep stretch behind the head, full lockout." },
      { name: "Cable External Rotations", equipment: "cable", sets: 2, reps: "15", rest: 45, noWarmup: true, defaultWork: [5, 5], defaultWorkReps: [15, 15], notes: "Rotator cuff. Elbow pinned to your side, forearm rotates out, very light — 5 lb is plenty to start. Slow out, slower back, no shrug, no pain." },
      { name: "Cable Face Pulls", equipment: "cable", sets: 2, reps: "15", rest: 45, noWarmup: true, defaultWork: [20, 20], defaultWorkReps: [15, 15], notes: "Rope at face height, elbows high, pull to the forehead and rotate the hands back. Stay light (around 20 lb): this is cuff and rear-delt work, not a trap pull." },
      { name: "Dragon Fly Progression", equipment: "bodyweight", sets: 2, reps: "3-8", rest: 90, stages: DRAGONFLY_STAGES, noWarmup: true, assist: true, notes: DRAGONFLY_NOTES },
      { name: "Decline Abs Crunches", equipment: "bodyweight", sets: 2, reps: "12-20", rest: 60, noWarmup: true, repsOnly: true, notes: "Decline bench, hands across the chest. Crunch up, lower slowly, no pulling on the neck." },
    ],
  },
  {
    id: "main-b", name: "RDL Focus", program: true, kind: "main", abSplit: "B", rest: 120, warmup: "Light hinges + band pull-aparts",
    exercises: [
      { name: "Barbell RDL", sets: 3, warmups: 3, reps: "6-10", equipment: "barbell", rest: 150, notes: "Brace hard, keep flat back. Top-set driven: +5 lb when the top set hits 10 clean reps." },
      { name: "Incline Barbell Press", sets: 4, warmups: 2, reps: "8-12", equipment: "barbell", rest: 120, notes: "Bench at ~30°. Top-set driven: 12 reps on top set -> +5 lb next session.", defaultWarmup: [45, 75], defaultWarmupReps: [10, 5], defaultWork: [105, 105, 105, 105], defaultWorkReps: [8, 8, 8, 8] },
      { name: "Pull-Ups", sets: 3, reps: "1-12", equipment: "band", repsOnly: true, rest: 90, noWarmup: true },
      { name: "Neutral-Grip Lat Pulldown", sets: 3, reps: "8-12", equipment: "cable", rest: 90, noWarmup: true, notes: "V-handle close-grip attachment, palms facing. Volume work after the pull-up strength sets; different elbow path than the wide bar on squat day. 8-12 @ 1-2 RIR.", defaultWork: [130, 130, 130], defaultWorkReps: [8, 8, 8] },
      { name: "Low Row", sets: 3, reps: "8-12", equipment: "cable", rest: 120, noWarmup: true, notes: "Keep torso supported or upright and still; pull toward lower ribs." },
      { name: "Decline Abs Crunches", equipment: "bodyweight", sets: 2, reps: "12-20", rest: 60, noWarmup: true, repsOnly: true, notes: "Decline bench, hands across the chest. Crunch up, lower slowly, no pulling on the neck." },
    ],
  },
  {
    id: "micro-delts", name: "Shrugs Focus", program: true, kind: "micro", rest: 60, warmup: "Band pull-aparts",
    exercises: [
      { ...CABLE_CHEST_FLY },
      { name: "Single-Arm Cable Lateral Raise", sets: 3, reps: "12-20", rest: 75, noWarmup: true, equipment: "cable", notes: "Second weekly delt hit. Cable keeps constant tension." },
      { name: "Barbell Shrugs", sets: 3, reps: "12-20", rest: 75, noWarmup: true, equipment: "barbell", notes: "Pause + squeeze; trap priority." },
      { name: "Single-Arm Cable Rear Delt Fly", reps: "15-20", sets: 2, equipment: "cable", rest: 60, noWarmup: true, defaultWork: [15, 15], defaultWorkReps: [15, 15], notes: "High pulley, D-handle, far hand, stand sideways. Arm across the chest, sweep out and back to shoulder line, 2 s lower. Weight is per arm; +1 lb when both sets hit 20. Stop the set when the elbow starts bending. Replaced face pulls (72.5 lb = traps, not rear delts)." },
      { name: "Incline Cable Curls", equipment: "cable", sets: 2, reps: "10-15", rest: 60, noWarmup: true, notes: "Low pulley, incline bench. Stretch-biased biceps." },
      { name: "Cable Tricep Pushdowns", sets: 2, reps: "10-15", rest: 75, noWarmup: true, equipment: "cable", video: "https://www.youtube.com/shorts/eGjSphOefTI", notes: "Constant tension tricep work." },
      { name: "Calf Raises", sets: 3, reps: "15-20", rest: 60, noWarmup: true, equipment: "cable", notes: "Single-leg, cable at the ankle or a belt. Weight is per side. Pause at the bottom stretch, full rise." },
      { name: "Cable External Rotations", equipment: "cable", sets: 2, reps: "15", rest: 45, noWarmup: true, defaultWork: [5, 5], defaultWorkReps: [15, 15], notes: "Rotator cuff. Elbow pinned to your side, forearm rotates out, very light — 5 lb is plenty to start. Slow out, slower back, no shrug, no pain." },
      { name: "Cable Face Pulls", equipment: "cable", sets: 2, reps: "15", rest: 45, noWarmup: true, defaultWork: [20, 20], defaultWorkReps: [15, 15], notes: "Rope at face height, elbows high, pull to the forehead and rotate the hands back. Stay light (around 20 lb): this is cuff and rear-delt work, not a trap pull." },
      { name: "Dragon Fly Progression", equipment: "bodyweight", sets: 2, reps: "3-8", rest: 90, stages: DRAGONFLY_STAGES, notes: DRAGONFLY_NOTES, noWarmup: true, assist: true },
      { name: "Decline Abs Crunches", equipment: "bodyweight", sets: 2, reps: "12-20", rest: 60, noWarmup: true, repsOnly: true, notes: "Decline bench, hands across the chest. Crunch up, lower slowly, no pulling on the neck." },
    ],
  },
  {
    id: "squat-day", name: "Squat Day", hidden: true, abSplit: "A", rest: 90, warmup: "Squats + arm circles",
    exercises: [
      { name: "Barbell Back Squat", sets: 3, warmups: 4, reps: "6-8", equipment: "barbell", rest: 120 , defaultWarmup: [45, 75, 95, 115], defaultWarmupReps: [10, 5, 5, 3] },
      { name: "Cable Chest Press", equipment: "cable", sets: 4, reps: "8-12", rest: 120, notes: "Handles at chest height. Press and squeeze. Weight is the total across both arms." },
      { name: "Single-Arm Cable Rows", equipment: "cable", sets: 3, reps: "8-12", rest: 120, notes: "Low pulley, D-handle. Pull the elbow back, torso still." },
      { name: "Seated Cable Overhead Press", equipment: "cable", sets: 3, reps: "8-12", rest: 120, noWarmup: true, notes: "Seated, low pulleys, handles at shoulders. Press overhead." },
      { name: "Cable Reverse Flyes", equipment: "cable", sets: 3, reps: "15-20", rest: 60, noWarmup: true, notes: "Cables at shoulder height, cross-body. Rear delts." },
      { name: "Dips", equipment: "bodyweight", sets: 3, reps: "8-12", rest: 60, noWarmup: true, repsOnly: true, video: "https://www.youtube.com/shorts/0326dy_-CzM" },
      { name: "Cable Hammer Curls", equipment: "cable", sets: 3, reps: "8-12", rest: 60, noWarmup: true, notes: "Rope on the low pulley, neutral grip. Focus on hammer grip." },
      { name: "Cable Torso Rotation", sets: 3, reps: "10-12", equipment: "cable", rest: 60, noWarmup: true },
    ],
  },
  {
    id: "deadlift-day", name: "Deadlift Day", hidden: true, abSplit: "B", rest: 90, warmup: "Hinges + pull-aparts",
    exercises: [
      { name: "Barbell RDL", sets: 3, warmups: 3, reps: "6-10", equipment: "barbell", rest: 120 },
      { name: "Incline Barbell Press", sets: 4, warmups: 2, reps: "8-12", equipment: "barbell", rest: 120, defaultWarmup: [45, 75], defaultWarmupReps: [10, 5] },
      { name: "Pull-Ups", sets: 4, reps: "5-8", video: "https://www.youtube.com/shorts/0sRmDbT9Pm0", equipment: "band", repsOnly: true, rest: 120, noWarmup: true },
      { name: "Standing Overhead Press", sets: 3, reps: "6-8", equipment: "barbell", warmups: 1, rest: 120 },
      { name: "Cable Tricep Pushdowns", sets: 3, reps: "12-15", rest: 60, noWarmup: true, equipment: "cable", video: "https://www.youtube.com/shorts/eGjSphOefTI" },
      { name: "Cable Bicep Curls", equipment: "cable", sets: 3, reps: "8-12", rest: 60, noWarmup: true, notes: "Low pulley, straight bar. Full stretch at the bottom." },
    ],
  },
  {
    id: "full-body", name: "Full Body", hidden: true, rest: 75, warmup: "Squats + arm circles",
    exercises: [
      { name: "Cable Goblet Squat", equipment: "cable", sets: 3, warmups: 2, reps: "10-12", bandAddon: true, rest: 120, notes: "Low pulley, handle held at the chest. Squat deep, brace hard." },
      { name: "Cable Chest Press", equipment: "cable", sets: 4, reps: "10-12", rest: 120, notes: "Handles at chest height. Press and squeeze. Weight is the total across both arms." },
      { name: "Pull-Ups", sets: 4, reps: "5-8", video: "https://www.youtube.com/shorts/0sRmDbT9Pm0", equipment: "band", repsOnly: true, rest: 120, noWarmup: true },
      { name: "Seated Cable Overhead Press", equipment: "cable", sets: 4, reps: "8-10", rest: 120, noWarmup: true, notes: "Seated, low pulleys, handles at shoulders. Press overhead." },
      { name: "Single-Arm Cable Rows", equipment: "cable", sets: 3, reps: "10-12", rest: 120, notes: "Low pulley, D-handle. Pull the elbow back, torso still." },
      { name: "Single-Leg Cable RDL", equipment: "cable", sets: 3, reps: "8-10", rest: 120, notes: "Low pulley, one handle, hold the rack for balance. Hinge on one leg." },
      { name: "Cable Tricep Pushdowns", sets: 3, reps: "12-15", rest: 60, noWarmup: true, equipment: "cable", video: "https://www.youtube.com/shorts/eGjSphOefTI" },
      { name: "Cable Hammer Curls", equipment: "cable", sets: 3, reps: "8-12", rest: 60, noWarmup: true, notes: "Rope on the low pulley, neutral grip. Focus on hammer grip." },
      { name: "Pallof Press", sets: 3, reps: "10-12", equipment: "band", rest: 60, noWarmup: true },
    ],
  },
  {
    id: "full-body-b", name: "Full Body B", hidden: true, rest: 75, warmup: "Light band squats",
    exercises: [
      { name: "Band Squat", sets: 3, warmups: 2, reps: "12-15", video: "https://www.youtube.com/shorts/7VGmSe3FWPU", equipment: "band" },
      { name: "Cable Chest Press", equipment: "cable", sets: 4, reps: "10-12", rest: 120, notes: "Handles at chest height. Press and squeeze. Weight is the total across both arms." },
      { name: "Band Row", sets: 3, reps: "12-15", video: "https://www.youtube.com/shorts/BAlsaA1wIhY", equipment: "band", rest: 120 },
      { name: "Band Romanian Deadlift", sets: 3, reps: "8-12", video: "https://www.youtube.com/shorts/Op7zRCBjGvs", equipment: "band", rest: 120, noWarmup: true },
      { name: "Seated Cable Overhead Press", equipment: "cable", sets: 4, reps: "8-10", rest: 120, noWarmup: true, notes: "Seated, low pulleys, handles at shoulders. Press overhead." },
      { name: "Overhead Tricep Extension", equipment: "cable", sets: 2, reps: "10-15", video: "https://www.youtube.com/shorts/b_r_LW4HEcM" },
      { name: "Cable Tricep Pushdowns", sets: 3, reps: "12-15", rest: 60, noWarmup: true, equipment: "cable", video: "https://www.youtube.com/shorts/eGjSphOefTI" },
      { name: "Cable Hammer Curls", equipment: "cable", sets: 3, reps: "8-12", rest: 60, noWarmup: true, notes: "Rope on the low pulley, neutral grip. Focus on hammer grip." },
    ],
  },
  { id: "arms-shoulders", name: "Arms & Shoulders", hidden: true, rest: 60, warmup: "Elbows/wrists", exercises: [{ name: "Cable Overhead Press", equipment: "cable", sets: 4, reps: "6-10", rest: 120, notes: "Low pulleys, handles at shoulders. Press overhead, brace hard." }, { name: "Cable Bicep Curls", equipment: "cable", sets: 3, reps: "8-12", notes: "Low pulley, straight bar. Full stretch at the bottom." }, { name: "Overhead Tricep Extension", equipment: "cable", sets: 3, reps: "10-15", video: "https://www.youtube.com/shorts/b_r_LW4HEcM" }] },
  { id: "back", name: "Back", hidden: true, rest: 60, warmup: "Light rows", exercises: [{ name: "Cable Bent-Over Rows", equipment: "cable", sets: 3, reps: "8-12", notes: "Low pulley, straight bar. Hinge, pull toward the lower ribs." }, { name: "Single-Arm Cable Rows", equipment: "cable", sets: 3, reps: "8-12", rest: 75, noWarmup: true, notes: "Low pulley, D-handle. Pull the elbow back, torso still." }, { name: "Cable Reverse Flyes", equipment: "cable", sets: 3, reps: "15-20", notes: "Cables at shoulder height, cross-body. Rear delts." }] }
];

// Retain historical templates for resuming older sessions. The strength
// prescription is now the permanent main program, with stable history/URLs.
const BLOCK_WORKOUTS = buildTrainingBlockWorkouts(WORKOUTS);
const LEGACY_BLOCK_WORKOUTS = buildTrainingBlockWorkouts(WORKOUTS, 1);
const MAIN_WORKOUTS = BLOCK_WORKOUTS.map(workout => ({ ...workout, permanent: true, program: true, hidden: false }));
const ALL_WORKOUTS = [...WORKOUTS, ...MAIN_WORKOUTS];

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

const interleavedSetNumber = (round, subIdx, subCount) => round * subCount + subIdx + 1;

// Deload week: manual toggle stored in server settings (deload_active = "1",
// deload_started = YYYY-MM-DD). Auto-expires DELOAD_EXPIRY_DAYS after
// activation — computed at read time, nothing on the server flips it back.
const DELOAD_EXPIRY_DAYS = 7;
function isDeloadActive(settings) {
  if (!settings || String(settings.deload_active) !== "1") return false;
  const started = settings.deload_started;
  if (!started) return true;
  const ms = Date.now() - new Date(started + "T00:00:00").getTime();
  return ms >= 0 && ms < DELOAD_EXPIRY_DAYS * 86400000;
}
function deloadDaysLeft(settings) {
  const started = settings && settings.deload_started;
  if (!started) return DELOAD_EXPIRY_DAYS;
  const elapsed = Math.floor((Date.now() - new Date(started + "T00:00:00").getTime()) / 86400000);
  return Math.max(0, DELOAD_EXPIRY_DAYS - elapsed);
}

// Planned-workout queue: an ordered list of upcoming workouts, each with a
// free-text coach note, stored as settings.workout_plan (a JSON array of
// { id, workout, note, added }). The front entry overrides the home rotation
// as "up next"; completed sessions consume matching entries (see
// reconcileWorkoutPlan in components/home/home.js).
function parseWorkoutPlan(settings) {
  try {
    const raw = settings && settings.workout_plan;
    if (!raw) return [];
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(arr) ? arr.filter(e => e && e.workout) : [];
  } catch (_) { return []; }
}

// First plan entry for a given workout name (legacy-name aware), or null.
// Used by the session page to surface the note mid-workout.
function planEntryForWorkout(workoutName, settings) {
  const s = settings || (typeof window !== "undefined" ? window.USER_SETTINGS : null);
  const canon = LEGACY_WORKOUT_NAMES[workoutName] || workoutName;
  return parseWorkoutPlan(s).find(e => (LEGACY_WORKOUT_NAMES[e.workout] || e.workout) === canon) || null;
}

const SWAP_GROUPS = [
  { family: "Forearms", exercises: [STANDING_WRIST_CURL, WRIST_CURL] },
  { family: "Deadlifts & Hinge (Posterior)", exercises: [
    { name: "Barbell RDL", sets: 3, warmups: 3, reps: "6-10", equipment: "barbell", rest: 120 }, { name: "Barbell Back Squat", sets: 3, warmups: 4, reps: "6-8", equipment: "barbell", rest: 120 , defaultWarmup: [45, 75, 95, 115], defaultWarmupReps: [10, 5, 5, 3] },
    { name: "Cable Romanian Deadlift", equipment: "cable", sets: 3, reps: "8-12", rest: 120, warmups: 3, targetRir: [2, 2], loadProgression: { increment: 1, groups: [[1], [2], [3]] }, notes: "Floor pulleys, long bar. Hinge with a flat back." }, { name: "Band Romanian Deadlift", sets: 3, reps: "8-12", video: "https://www.youtube.com/shorts/Op7zRCBjGvs", equipment: "band", rest: 120, noWarmup: true }, { name: "Single-Leg Cable RDL", equipment: "cable", sets: 3, reps: "8-10", rest: 120, notes: "Low pulley, one handle, hold the rack for balance. Hinge on one leg." }
  ]},
  { family: "Squats & Quads (Legs)", exercises: [
    { name: "Barbell Back Squat", sets: 3, warmups: 4, reps: "6-8", equipment: "barbell", rest: 120 , defaultWarmup: [45, 75, 95, 115], defaultWarmupReps: [10, 5, 5, 3] }, { name: "Barbell RDL", sets: 3, warmups: 3, reps: "6-10", equipment: "barbell", rest: 120 },
    { name: "Cable Goblet Squat", equipment: "cable", sets: 3, warmups: 2, reps: "10-12", bandAddon: true, rest: 120, notes: "Low pulley, handle held at the chest. Squat deep, brace hard." }, { name: "Band Squat", sets: 3, warmups: 2, reps: "12-15", video: "https://www.youtube.com/shorts/7VGmSe3FWPU", equipment: "band" }, { name: "Cable Reverse Lunges", equipment: "cable", sets: 3, reps: "10-12", rest: 90, notes: "Low pulleys, handles in hands, step back per leg, 10-12 per leg. Weekly quad/glute volume beyond the squat day." }
  ]},
  { family: "Chest Press (Push)", exercises: [
    { name: "Barbell Bench Press", sets: 4, warmups: 3, reps: "1x3-5, 3x8-10", notes: "Rebuild to 180 (no test yet): top set 1x3-5 @ 1-2 RIR, +5 lb when you hit 5. Back-offs 3x8-10 @ 1-2 RIR, +5 lb when the lead set hits 10. No grinding singles. TEST 180 when the top set reaches 170x3. Safeties just below chest.", equipment: "barbell", rest: 150, defaultWarmup: [45, 95, 115], defaultWarmupReps: [10, 5, 3], defaultWork: [155, 140, 140, 140], defaultWorkReps: [4, 8, 8, 8] }, { name: "Incline Barbell Press", sets: 4, warmups: 2, reps: "8-12", equipment: "barbell", rest: 120, notes: "Bench at ~30°. Double progression: 12 on all sets -> +5 lb.", defaultWarmup: [45, 75], defaultWarmupReps: [10, 5], defaultWork: [100, 100, 100, 100], defaultWorkReps: [8, 8, 8, 8] },
    { name: "Cable Chest Press", equipment: "cable", sets: 4, reps: "8-12", rest: 120, notes: "Handles at chest height. Press and squeeze. Weight is the total across both arms." }, { name: "Incline Cable Press", equipment: "cable", sets: 4, reps: "8-12", rest: 120, notes: "Bench at ~30° between the arms, low pulleys. Press up and in." }
  ]},
  { family: "Overhead Press (Shoulders)", exercises: [
    { name: "Standing Overhead Press", sets: 3, warmups: 1, reps: "6-8", equipment: "barbell", rest: 120 }, { name: "Seated Cable Overhead Press", equipment: "cable", sets: 3, reps: "8-12", rest: 120, noWarmup: true, notes: "Seated, low pulleys, handles at shoulders. Press overhead." }
  ]},
  { family: "Back Rows & Pulls (Pull)", exercises: [
    { name: "Pull-Ups", sets: 4, reps: "5-8", video: "https://www.youtube.com/shorts/0sRmDbT9Pm0", equipment: "band", repsOnly: true, rest: 120, noWarmup: true },
    { name: "Lat Pulldown", sets: 3, reps: "8-12", equipment: "cable", rest: 90, notes: "Lats in a real rep range: 8-12 @ 1-2 RIR. Volume work to complement pull-up top sets.", noWarmup: true },
    { name: "Neutral-Grip Lat Pulldown", sets: 3, reps: "8-12", equipment: "cable", rest: 90, notes: "V-handle/neutral attachment; different elbow path than the wide-grip pulldown.", noWarmup: true },
    { name: "Single-Arm Cable Rows", equipment: "cable", sets: 3, reps: "8-12", rest: 120, notes: "Low pulley, D-handle. Pull the elbow back, torso still." },
    { name: "Bent-Over Barbell Rows", sets: 3, reps: "8-12", equipment: "barbell", rest: 120 }, { name: "Low Row", sets: 3, reps: "8-12", equipment: "cable", rest: 120, notes: "Keep torso supported or upright and still; pull toward lower ribs." }, { name: "Cable Bent-Over Rows", equipment: "cable", sets: 3, reps: "8-12", rest: 120, notes: "Low pulley, straight bar. Hinge, pull toward the lower ribs." }, { name: "Band Row", sets: 3, reps: "12-15", video: "https://www.youtube.com/shorts/BAlsaA1wIhY", equipment: "band", rest: 120 }
  ]},
  { family: "Rear Delts", exercises: [
    { name: "Single-Arm Cable Rear Delt Fly", sets: 2, reps: "15-20", equipment: "cable", rest: 60, noWarmup: true, defaultWork: [15, 15], defaultWorkReps: [15, 15], notes: "High pulley, D-handle, cross-body. Weight is per arm." },
    { name: "Cable Reverse Flyes", equipment: "cable", sets: 3, reps: "15-20", rest: 60, noWarmup: true, notes: "Cables at shoulder height, cross-body. Rear delts." }
  ]},
  { family: "Lateral Raises (Side Delts)", exercises: [
    { name: "Single-Arm Cable Lateral Raise", sets: 3, reps: "12-20", notes: "Side delts. Cable keeps constant tension.", equipment: "cable", rest: 60, noWarmup: true },
    { name: "Cable Lateral Raises", equipment: "cable", sets: 3, reps: "12-20", notes: "Low pulleys, handles in hands. Raise out to shoulder line. Side delts. Chase reps.", rest: 60, noWarmup: true }
  ]},
  { family: "Triceps (Arm Extension)", exercises: [
    { name: "Cable Tricep Pushdowns", sets: 3, reps: "12-15", equipment: "cable", video: "https://www.youtube.com/shorts/eGjSphOefTI", rest: 60 }, { name: "Dips", equipment: "bodyweight", sets: 3, reps: "8-12", repsOnly: true, video: "https://www.youtube.com/shorts/0326dy_-CzM", rest: 60 }, { name: "Overhead Tricep Extension", equipment: "cable", sets: 2, reps: "10-15", video: "https://www.youtube.com/shorts/b_r_LW4HEcM" }
  ]},
  { family: "Biceps (Arm Flexion)", exercises: [
    { name: "Cable Bicep Curls", equipment: "cable", sets: 2, reps: "8-12", notes: "Low pulley, straight bar. Full stretch at the bottom." }, { name: "Bayesian Cable Curl", sets: 2, reps: "10-15", equipment: "cable", rest: 60, noWarmup: true }, { name: "Incline Cable Curls", equipment: "cable", sets: 2, reps: "10-15", rest: 60, notes: "Low pulley, incline bench. Stretch-biased biceps." },
    { name: "Cable Hammer Curls", equipment: "cable", sets: 3, reps: "8-12", notes: "Rope on the low pulley, neutral grip. Focus on hammer grip." }, { name: "Band Bicep Curls", sets: 2, reps: "12-15", video: "https://www.youtube.com/shorts/5ACsDBt_sMQ", equipment: "band" }
  ]},
  { family: "Chest Fly", exercises: [{ ...CABLE_CHEST_FLY }] },
  { family: "Calves", exercises: [{ name: "Calf Raises", sets: 3, reps: "15-20", rest: 60, equipment: "cable", noWarmup: true }]},
  { family: "Shrugs (Traps)", exercises: [{ name: "Barbell Shrugs", sets: 3, reps: "12-20", rest: 45, notes: "Pause + squeeze; trap priority.", equipment: "barbell", noWarmup: true }, { name: "Cable Shrugs", equipment: "cable", loadProgression: { increment: 1, groups: [[1], [2], [3]] }, sets: 3, reps: "12-20", rest: 45, notes: "Floor pulleys, long bar. Pause at the top.", noWarmup: true }]},
  { family: "Rotator Cuff (Shoulder Health)", exercises: [
    { name: "Cable External Rotations", equipment: "cable", sets: 2, reps: "15", rest: 45, noWarmup: true, defaultWork: [5, 5], defaultWorkReps: [15, 15], notes: "Rotator cuff. Elbow pinned to your side, forearm rotates out, very light — 5 lb is plenty to start. Slow out, slower back, no shrug, no pain." },
    { name: "Cable Face Pulls", equipment: "cable", sets: 2, reps: "15", rest: 45, noWarmup: true, defaultWork: [20, 20], defaultWorkReps: [15, 15], notes: "Rope at face height, elbows high, pull to the forehead and rotate the hands back. Stay light (around 20 lb): this is cuff and rear-delt work, not a trap pull." },
  ]},
  { family: "Core", exercises: [
    { name: "Cable Torso Rotation", sets: 3, reps: "10-12", equipment: "cable", rest: 60, noWarmup: true },
    { name: "Band Torso Rotation", sets: 3, reps: "10-12", equipment: "band", rest: 60, noWarmup: true },
    { name: "Pallof Press", sets: 3, reps: "10-12", equipment: "band", rest: 60, noWarmup: true },
    { name: "Dragon Fly Progression", equipment: "bodyweight", sets: 2, reps: "3-8", rest: 90, stages: DRAGONFLY_STAGES, notes: DRAGONFLY_NOTES, noWarmup: true, assist: true },
    { name: "Decline Abs Crunches", equipment: "bodyweight", sets: 2, reps: "12-20", rest: 60, noWarmup: true, repsOnly: true, notes: "Decline bench, hands across the chest. Crunch up, lower slowly, no pulling on the neck." },
  ]}
];

function findExerciseConfig(n) {
  const base = baseExerciseName(n);
  if (base !== n) { const config = findExerciseConfig(base); return config && { ...config, name: n }; }
  const name = LEGACY_EXERCISE_NAMES[n] || (n === "Bench Dips" ? "Dips" : n); for (const g of SWAP_GROUPS) { const f = g.exercises.find(e => e.name === name); if (f) return f; } return null; }
function getSwapGroup(n) { const name = LEGACY_EXERCISE_NAMES[n] || (n === "Bench Dips" ? "Dips" : n), g = SWAP_GROUPS.find(grp => grp.exercises.some(e => e.name === name)); return g ? g.exercises : null; }
function getSwapGroupName(n) { const name = LEGACY_EXERCISE_NAMES[n] || (n === "Bench Dips" ? "Dips" : n), g = SWAP_GROUPS.find(grp => grp.exercises.some(e => e.name === name)); return g ? g.family : null; }
function getSwapOptions(n) { const name = LEGACY_EXERCISE_NAMES[n] || (n === "Bench Dips" ? "Dips" : n), g = getSwapGroup(name); return g ? g.filter(e => e.name !== name) : []; }
function isSwappable(n) { const name = LEGACY_EXERCISE_NAMES[n] || (n === "Bench Dips" ? "Dips" : n); return SWAP_GROUPS.some(g => g.exercises.some(e => e.name === name)); }
function getSetRepRange(repsStr, setIdx) { if (!repsStr.includes(",")) return repsStr; let cur = 0; for (const p of repsStr.split(",")) { const m = p.match(/(\d+)x([\d-]+)/); if (m) { const c = +m[1]; if (setIdx >= cur && setIdx < cur + c) return m[2]; cur += c; } } return repsStr; }
function parseRepTargetRange(repsStr, setIdx = null) {
  let text = String(repsStr || "").trim();
  // Per-set prescriptions ("1x3-5, 3x8-10") only have a range for a given set.
  if (setIdx != null && text.includes(",")) text = getSetRepRange(text, setIdx).trim();
  if (/^(?:RIR\b|\d+(?:\s*[-–]\s*\d+)?\s*RIR\b)/i.test(text)) return null;
  const exact = text.match(/^(\d+)$/);
  if (exact) {
    const reps = parseInt(exact[1], 10);
    return [reps, reps];
  }
  // Ignore effort targets ("@ 1–2 RIR") and set counts ("3x"); several rep
  // ranges ("1x5-8, 2x8-10" without a set, "3–5 / 5–10") have no single answer.
  const reps = text.replace(/\d+(?:\s*[-–]\s*\d+)?\s*RIR\b/gi, "");
  const ranges = [...reps.matchAll(/(\d+)\s*[-–]\s*(\d+)/g)];
  if (ranges.length > 1) return null;
  const range = ranges[0] || reps.match(/(\d+)\D+(\d+)/);
  return range ? [parseInt(range[1], 10), parseInt(range[2], 10)] : null;
}
function getDrivingSetIdx(exName, setKey) { return exName === "Barbell Bench Press" ? (setKey === 0 ? 0 : 1) : 0; }


function getSetupTime(exName, equipment) {
  const name = exName.toLowerCase();
  const eq = (equipment || "").toLowerCase();
  if (name.includes("back squat") || name.includes("bench press") || name.includes("deadlift") || name.includes("rdl")) return 180;
  if (eq === "barbell" || name.includes("barbell") || name.includes("overhead press")) return 120;
  if (name.includes("dead hang") || name.includes("torso rotation") || name.includes("face pull") || name.includes("reverse flye") || name.includes("shrug")) return 30;
  return 60;
}

function estimateExerciseDuration(ex) {
  if (!ex || ex.skipped) return 0;
  const isUnilateral = ex.name.includes("Single-") || ex.name.includes("Bulgarian") || ex.name.includes("One-Leg") || ex.name.includes("One-Arm");
  const setWork = isUnilateral ? 90 : 45;
  const sets = ex.sets || [];
  const hasArraySets = Array.isArray(sets);
  const totalSets = hasArraySets ? sets.length : (ex.noWarmup ? 0 : (ex.warmups || 1)) + (ex.sets || 3);
  if (totalSets === 0) return 0;
  const setupTime = getSetupTime(ex.name, ex.equipment);
  const workTime = totalSets * setWork;
  const warmups = hasArraySets ? sets.filter(s => s.kind === "warmup").length : (ex.noWarmup ? 0 : (ex.warmups || 1));
  const workSets = hasArraySets ? sets.filter(s => s.kind === "work").length : (ex.sets || 3);
  let restTime = 0;
  if (warmups > 0) {
    restTime += warmups * 60;
    if (workSets > 0) restTime += (workSets - 1) * (ex.rest || 60);
    else restTime -= 60;
  } else {
    restTime += (workSets - 1) * (ex.rest || 60);
  }
  return setupTime + workTime + Math.max(0, restTime);
}

// Builder supersets rest once per round and take a short transition between
// partners; older supersets keep the full rest between every set.
function supersetRestTime(group, setCounts, totalSets, maxRest) {
  const transition = group.find(ex => ex.supersetTransition != null)?.supersetTransition;
  if (transition == null) return totalSets > 1 ? (totalSets - 1) * maxRest : 0;
  const rounds = Math.max(0, ...setCounts);
  const transitions = Array.from({ length: rounds }, (_, r) => Math.max(0, setCounts.filter(n => n > r).length - 1))
    .reduce((sum, n) => sum + n, 0);
  return Math.max(0, rounds - 1) * maxRest + transitions * transition;
}

function estimateActiveWorkoutDuration(exercises) {
  if (!exercises || !exercises.length) return 0;
  const supersets = {};
  const singles = [];
  let groupCount = 0;
  exercises.forEach(ex => {
    if (ex.skipped) return;
    if (ex.superset) {
      if (!supersets[ex.superset]) { supersets[ex.superset] = []; groupCount++; }
      supersets[ex.superset].push(ex);
    } else {
      singles.push(ex);
      groupCount++;
    }
  });
  let totalSec = 0;
  singles.forEach(ex => { totalSec += estimateExerciseDuration(ex); });
  Object.values(supersets).forEach(group => {
    let totalSets = 0, maxRest = 60, workTime = 0, setupTime = 0;
    group.forEach(ex => {
      const isUnilateral = ex.name.includes("Single-") || ex.name.includes("Bulgarian") || ex.name.includes("One-Leg") || ex.name.includes("One-Arm");
      const setWork = isUnilateral ? 90 : 45;
      const setsCount = ex.sets ? ex.sets.length : 0;
      totalSets += setsCount;
      workTime += setsCount * setWork;
      setupTime += getSetupTime(ex.name, ex.equipment);
      if (ex.rest > maxRest) maxRest = ex.rest;
    });
    totalSec += setupTime + workTime + supersetRestTime(group, group.map(ex => ex.sets ? ex.sets.length : 0), totalSets, maxRest);
  });
  if (groupCount > 1) totalSec += (groupCount - 1) * 120;
  return totalSec;
}

function estimateTemplateWorkoutDuration(w) {
  if (!w || !w.exercises) return 0;
  const supersets = {};
  const singles = [];
  let groupCount = 0;
  w.exercises.forEach(ex => {
    if (ex.optional) return;
    if (ex.superset) {
      if (!supersets[ex.superset]) { supersets[ex.superset] = []; groupCount++; }
      supersets[ex.superset].push(ex);
    } else if (ex.supersetExercises) {
      const key = `group_${ex.name}`;
      if (!supersets[key]) { supersets[key] = []; groupCount++; }
      ex.supersetExercises.forEach(sub => {
        supersets[key].push({ ...sub, sets: ex.sets, rest: ex.rest });
      });
    } else {
      singles.push(ex);
      groupCount++;
    }
  });
  let totalSec = 0;
  singles.forEach(ex => { totalSec += estimateExerciseDuration(ex); });
  Object.values(supersets).forEach(group => {
    let totalSets = 0, maxRest = 60, workTime = 0, setupTime = 0;
    group.forEach(ex => {
      const isUnilateral = ex.name.includes("Single-") || ex.name.includes("Bulgarian") || ex.name.includes("One-Leg") || ex.name.includes("One-Arm");
      const setWork = isUnilateral ? 90 : 45;
      const setsCount = ex.sets || 3;
      totalSets += setsCount;
      workTime += setsCount * setWork;
      setupTime += getSetupTime(ex.name, ex.equipment);
      if (ex.rest > maxRest) maxRest = ex.rest;
    });
    totalSec += setupTime + workTime + supersetRestTime(group, group.map(ex => ex.sets || 3), totalSets, maxRest);
  });
  if (groupCount > 1) totalSec += (groupCount - 1) * 120;
  return totalSec;
}

if (typeof window !== "undefined") {
  Object.assign(window, { WORKOUTS, localDate, interleavedSetNumber, SWAP_GROUPS, findExerciseConfig, getSwapGroup, getSwapGroupName, getSwapOptions, isSwappable, estimateExerciseDuration, estimateActiveWorkoutDuration, estimateTemplateWorkoutDuration, getSetRepRange, parseRepTargetRange, getDrivingSetIdx, isDeloadActive, deloadDaysLeft, DRAGONFLY_STAGES, stageRank, stageLabel, LEGACY_WORKOUT_NAMES });
}

export {
  TEST_MODE, LS_PREFIX, T, GRIP_LABELS, BANDS, BAND_VALUES, DRAGONFLY_STAGES, stageRank, stageLabel,
  workoutDisplayName, setWorkoutDisplayOverrides, LEGACY_WORKOUT_NAMES, LEGACY_EXERCISE_NAMES, WORKOUTS, BLOCK_WORKOUTS, LEGACY_BLOCK_WORKOUTS, MAIN_WORKOUTS, ALL_WORKOUTS, localDate, interleavedSetNumber, DELOAD_EXPIRY_DAYS, isDeloadActive,
  deloadDaysLeft, SWAP_GROUPS, findExerciseConfig, getSwapGroup, getSwapGroupName, getSwapOptions,
  isSwappable, getSetRepRange, parseRepTargetRange, getDrivingSetIdx, getSetupTime, estimateExerciseDuration,
  estimateActiveWorkoutDuration, estimateTemplateWorkoutDuration, parseWorkoutPlan, planEntryForWorkout,
};
