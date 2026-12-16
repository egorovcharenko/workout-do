"use client";

import { cloneElement, useEffect, useRef, useState } from "react";
import { TEST_MODE } from "@/lib/legacy/shared";
import { platesForExerciseSet } from "@/lib/legacy/bar-stack";
import { platePlan, repOptions } from "@/lib/legacy/gym-display";
import { recapLoadLabel } from "@/lib/legacy/workout-recap";
import { EquipmentControls } from "./ActiveSetBlock";
import { LoadProgression } from "./LoadProgression";
import { RirSelector } from "./RirSelector";
import { EquipmentIcon } from "./EquipmentIcon";
import "./gym.css";

function BarPreview({ sets, index, open }) {
  const plates = platesForExerciseSet(sets, index);
  return <button className="gym-bar" onClick={open}
    aria-label={"Adjust barbell. " + (plates.length ? plates.join(", ") + " pounds per side" : "Empty bar")}>
    <svg viewBox="0 0 320 54" width="320" height="54" aria-hidden="true">
      <rect x="4" y="24" width="312" height="6" rx="3" fill="#687984" />
      {[false, true].map(mirror => <g key={String(mirror)} transform={mirror ? "translate(320 0) scale(-1 1)" : undefined}>
        <rect x="4" y="21" width="91" height="12" rx="2" fill="#9eabb4" />
        <rect x="90" y="16" width="6" height="22" rx="2" fill="#52636d" />
        {plates.map((weight, k) => {
          const width = Math.min(14, 84 / plates.length);
          const height = 16 + Math.sqrt(weight) * 5;
          return <rect key={k} x={89 - (k + 1) * width} y={27 - height / 2} width={width * .9}
            height={height} rx="2" fill={weight >= 25 ? "#78e6dc" : "#90a3b3"} />;
        })}
      </g>)}
    </svg>
  </button>;
}

function Recovery({ rest, add, toggle, skip }) {
  const { left, total, paused } = rest;
  return <section className="gym-rest">
    <div className="gym-ring" style={{ "--arc": (left / Math.max(total, 1)) * 360 + "deg" }}>
      <div>
        <small role="status">{!left ? "Ready" : paused ? "Paused" : "Rest"}</small>
        <strong role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</strong>
      </div>
    </div>
    <div className="gym-row">
      <button disabled={!left} onClick={() => add(-15)}>−15s</button>
      <button disabled={!left} onClick={toggle}>{paused ? "Resume" : "Pause"}</button>
      <button onClick={() => add(15)}>+15s</button>
      <button className="primary" onClick={skip}>{left ? "Skip rest" : "Next set"}</button>
    </div>
    <p className="gym-key">Space pauses or resumes · Enter ends rest</p>
  </section>;
}

function RepPad({ set, log }) {
  const [more, setMore] = useState(false);
  const suggested = set.repGuidance?.suggested;
  return <section className="gym-pad">
    <small>Log reps</small>
    <div className="gym-row">
      {repOptions(set).map(n => <button key={n} aria-label={"Log " + n + " reps"}
        className={n === suggested ? "primary" : ""} onClick={() => log(n)}>{n}</button>)}
      <button aria-expanded={more} aria-label="Other rep count" onClick={() => setMore(!more)}>…</button>
    </div>
    {more && <form className="gym-row" onSubmit={event => {
      event.preventDefault();
      log(event.currentTarget.elements.reps.valueAsNumber);
    }}>
      <input name="reps" type="number" min="1" max="999" required inputMode="numeric" aria-label="Reps" placeholder="Reps" />
      <button className="primary">Log set</button>
    </form>}
    <p className="gym-key">{suggested != null ? "Enter logs " + suggested + " reps" : "Number keys log visible counts from 1 to 9"}</p>
  </section>;
}

function Load({ exercise, set }) {
  const label = recapLoadLabel(exercise, set);
  if (!label.endsWith(" lb")) return label;
  return <>{label.slice(0, -3)}<span> lb</span></>;
}

export function GymSession({ header, timeline, stats, exercises, index, current, actions,
  last, selectExercise, selectSet, rest, add, toggle, skip, finished, recap, note, remaining }) {
  const [panel, setPanel] = useState("lift");
  const scroll = useRef(null);
  const equipment = useRef(null);

  const exercise = exercises[index];
  const sets = exercise.sets;
  const i = sets.findIndex(s => s.active);
  const set = sets[i];
  const guide = set?.repGuidance;
  const recovering = Boolean(rest && !finished && set);
  const phase = sets.filter(s => s.kind === set?.kind);
  const plates = platePlan(exercise, i, last);
  const skipped = exercises.reduce((sum, ex) => sum + ex.sets.filter(s => !s.completed && (s.userSkipped || ex.skipped)).length, 0);
  const log = reps => {
    if (!set || recovering || !Number.isSafeInteger(reps) || reps < 1) return;
    actions.onLogReps(index, i, reps);
    selectExercise(null);
  };
  const edit = (e, s) => {
    skip();
    selectExercise(null);
    actions.onReopenSet(e, s);
  };
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [index, i, panel, recovering]);

  useEffect(() => {
    const shortcut = event => {
      if (event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.target !== document.body || panel !== "lift" || !set || finished ||
          document.querySelector('[role="dialog"], [role="menu"], .gym-session details[open]')) return;
      if (/^[1-9]$/.test(event.key) && !recovering && repOptions(set).includes(Number(event.key))) {
        log(Number(event.key));
      } else if (event.key === "Enter") {
        if (recovering) skip();
        else if (guide?.suggested != null) log(guide.suggested);
        else return;
      } else if (event.key === " " && recovering && rest.left) toggle();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  return <div className="gym-session" ref={scroll} data-panel={panel}>
    {TEST_MODE && <div className="gym-test">Test session · not saved</div>}
    {header}
    <nav className="gym-tabs" aria-label="Workout views">
      {["timeline", "lift", "insights"].map(name => <button key={name} aria-pressed={panel === name}
        onClick={() => setPanel(name)}>{name === "lift" && recovering ? "Rest" : name}</button>)}
    </nav>
    <div className="gym-grid">
      <aside className="gym-timeline">
        <div className="gym-meta"><small>Workout</small><span>{Math.ceil(remaining / 60)} min left{skipped > 0 && " · " + skipped + " skipped"}</span></div>
        {cloneElement(timeline, { onSelect: e => {
          if (e == null && finished) return recap();
          selectExercise(e);
          setPanel("lift");
        }, onSelectSet: (e, s) => {
          if (exercises[e].sets[s].completed) {
            if (!window.confirm("Reopen this logged set for editing? This ends any active rest.")) return;
            edit(e, s);
          }
          else selectSet(e, s);
          setPanel("lift");
        } })}
      </aside>
      <main className="gym-main">
        {finished && <button className="primary" onClick={recap}>View workout recap</button>}
        {recovering && <Recovery {...{ rest, add, toggle, skip }} />}
        {last && <section className="gym-last">
          <div role="status">✓ {last.exercise.name} · {recapLoadLabel(last.exercise, last.set)} × {last.set.reps}
            <button onClick={() => edit(last.eIdx, last.sIdx)}>Edit</button>
          </div>
          {last.set.kind !== "warmup" && <RirSelector value={last.set.rir} context="Last set"
            onPick={value => actions.onPickRir(last.eIdx, last.sIdx, value)} />}
        </section>}
        <section className="gym-focus" key={index + ":" + i}>
          <small>{recovering && "Next · "}{exercise.superset && "Superset " + exercise.superset + " · "}
            {exercise.skipped ? "Skipped" : !set ? "Complete" :
              (set.kind === "warmup" ? "Warm-up " : "Set ") + (phase.indexOf(set) + 1) + " of " + phase.length}</small>
          <h1>{exercise.name}</h1>
          <EquipmentIcon exercise={exercise} size={18} style={{ marginTop: 10 }} />
          <div className="gym-track" aria-hidden="true">{sets.map((s, j) =>
            <i key={j} className={s.active ? "now" : s.completed ? "done" : ""} />)}</div>
          {set && <>
            <div className="gym-load"><Load exercise={exercise} set={set} />
              {(guide?.suggested || guide?.rangeLabel) && <><span> × </span>{guide.suggested ?? guide.rangeLabel}</>}
            </div>
            {guide?.rirLabel && <p>Target {guide.rirLabel} RIR</p>}
            {plates && <BarPreview sets={sets} index={i} open={() => {
              if (equipment.current) equipment.current.open = !equipment.current.open;
            }} />}
            {plates && <p className="gym-plates">{plates}</p>}
            {guide?.previous && <p>Last time · {guide.previous.label}</p>}
            <LoadProgression offer={guide?.loadProgression} onApply={() => actions.onApplyLoadProgression(index, i)} />
            {(!exercise.repsOnly || exercise.beltLoad || exercise.grips || exercise.stages || exercise.bandAddon || exercise.isBandsOnly || exercise.assist) &&
              <details ref={equipment} className="gym-equipment" open={exercise.equipment === "cable" || !!exercise.stages}>
                <summary>Adjust {exercise.isBarbell ? "weight & plates" : "equipment"}</summary>
                <EquipmentControls exercise={exercise} set={set} totalWork={sets.filter(s => s.kind === "work").length}
                  onPickWeight={w => actions.onPickWeight(index, i, w)}
                  onPickBodyweight={w => actions.onPickBodyweight(index, i, w)}
                  onPickGrip={v => actions.onPickGrip(index, i, v)}
                  onToggleBand={v => actions.onToggleBand(index, i, v)}
                  onClearBands={() => actions.onClearBands(index, i)} />
              </details>}
            {!recovering && <>
              <RepPad set={set} log={log} />
              {set.kind === "work" && !last && <RirSelector value={set.rir} onPick={v => actions.onPickRir(index, i, v)} />}
            </>}
          </>}
        </section>
        {!set && !finished && <button className="primary" onClick={() => selectExercise(current)}>Return to active set</button>}
        <details className="gym-tools" key={index + "-" + i}>
          <summary>Sets & exercise options</summary>
          {!exercise.skipped && sets.map((s, j) => <button key={j} disabled={j === i}
            onClick={() => s.completed ? edit(index, j) : selectSet(index, j)}>
            {s.completed ? "Edit" : s.userSkipped ? "Restore" : "Select"} {s.kind === "warmup" ? "warm-up" : "set"} {sets.slice(0,j+1).filter(x => x.kind === s.kind).length} · <Load exercise={exercise} set={s} /> {s.reps != null && "× " + s.reps}
          </button>)}
          {!exercise.skipped && <div className="gym-row">
            <button onClick={() => actions.onAddSet(index)}>Add set</button>
            <button onClick={() => actions.onRemoveSet(index)}>Remove last</button>
            {set?.kind === "warmup" && <button onClick={() => actions.onSkipWarmup(index)}>Skip warm-ups</button>}
          </div>}
          {!exercise.skipped && set && <div className="gym-row">
            <button onClick={() => actions.onSkipSet(index)}>Skip set</button>
            {set.kind === "warmup" && !phase.some(s => s.completed) && <button onClick={() => actions.onRemoveWarmup(index)}>Remove warm-ups</button>}
            <button onClick={() => { selectExercise(null); actions.onDeferExercise(index); }}>Do later</button>
          </div>}
          <button onClick={() => {
            if (exercise.skipped || window.confirm("Skip remaining sets of " + exercise.name + "?")) {
              selectExercise(null);
              actions.onSkipExercise(index);
            }
          }}>{exercise.skipped ? "Restore exercise" : "Skip exercise"}</button>
        </details>
        {note && <p>{note}</p>}
      </main>
      <aside className="gym-insights"><small>Insights</small>{stats}</aside>
    </div>
  </div>;
}
