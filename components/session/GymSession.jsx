"use client";

import { useCallback, cloneElement, useEffect, useRef, useState } from "react";
import { TEST_MODE } from "@/lib/legacy/shared";
import { PLATE_COLORS } from "./plateColors";
import { barPreview, defaultReps, repOptions } from "@/lib/legacy/gym-display";
import { recapLoadLabel } from "@/lib/legacy/workout-recap";
import { EquipmentControls } from "./ActiveSetBlock";
import { RirSelector } from "./RirSelector";
import { EquipmentIcon } from "./EquipmentIcon";
import "./gym.css";

function BarPreview({ plan: { target, shared } }) {
  // Reserve space for every plate, including repeated plates and fractional loads.
  const pitch = Math.min(29, 115 / Math.max(1, target.length));
  const width = pitch * .92;
  return <div className="gym-bar" role="img"
    aria-label={"Barbell. " + (target.length ? target.join(", ") + " pounds per side" : "Empty bar")}>
    <svg viewBox="0 0 360 88" aria-hidden="true">
      <defs>
        <linearGradient id="gym-steel" x2="0" y2="1">
          <stop stopColor="#687986"/><stop offset=".25" stopColor="#dbe5eb"/>
          <stop offset=".53" stopColor="#99aab6"/><stop offset="1" stopColor="#455360"/>
        </linearGradient>
        <linearGradient id="gym-rim">
          <stop stopColor="#000" stopOpacity=".38"/><stop offset=".2" stopColor="#fff" stopOpacity=".14"/>
          <stop offset=".42" stopOpacity="0"/><stop offset=".82" stopOpacity=".05"/><stop offset="1" stopOpacity=".42"/>
        </linearGradient>
        <pattern id="gym-grip" width="3" height="3" patternUnits="userSpaceOnUse">
          <path d="M0 0l3 3m0-3L0 3" stroke="#263843" strokeWidth=".6"/>
        </pattern>
      </defs>
      <rect x="6" y="44" width="348" height="8" rx="3" fill="url(#gym-steel)"/>
      {[1,-1].map(side => <g key={side} transform={`translate(${180 + side * 53} 48)`}>
        <g transform={`scale(${side} 1)`}>
          <rect x="-44" y="-4" width="30" height="8" fill="url(#gym-grip)"/>
          <rect y="-8" width="121" height="16" rx="3" fill="url(#gym-steel)"/>
          <path d="M116 -8v16M118 -8v16" stroke="#40505b"/>
          <rect x="-5" y="-14" width="9" height="28" rx="2" fill="url(#gym-steel)" stroke="#455563"/>
        </g>
        {target.map((weight, k) => {
          const height = 26 + Math.sqrt(weight) * 6;
          const { bg } = PLATE_COLORS[weight];
          const adding = k >= shared;
          const vertical = width < 23 || weight % 1 !== 0;
          const size = vertical ? Math.min(13, width * .78) : 15;
          return <g key={k} transform={`translate(${side * (5 + pitch * (k + .5))} 0)`}>
            <rect x={-width/2} y={-height/2} width={width} height={height} rx="4" fill={bg}/>
            <rect x={-width/2} y={-height/2} width={width} height={height} rx="4" fill="url(#gym-rim)"
              stroke={adding ? "#a6fff4" : "#ffffff38"} strokeWidth={adding ? 1.5 : 1}/>
            <text textAnchor="middle" dy=".35em" fontSize={size} fontWeight="800"
              transform={vertical ? "rotate(-90)" : undefined}
              fill={[45, 5, 2.5, .5].includes(weight) ? "white" : "#09161c"}>{weight}</text>
            {adding && <path d="M-3.5 0h7M0 -3.5v7" transform={`translate(0 ${-height/2 - 8})`}
              stroke="#78e6dc" strokeWidth="2" strokeLinecap="round"/>}
          </g>;
        })}
      </g>)}
    </svg>
  </div>;
}

function useWorkoutKeys(active, onEnter, pad, move) {
  useEffect(() => {
    if (!active) return;
    const onKey = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          (event.key !== "Enter" && (!move || !["ArrowLeft", "ArrowRight"].includes(event.key))) ||
          (event.target !== document.body && !pad?.current?.contains(event.target)) ||
          document.querySelector('[role="dialog"], [role="menu"], :popover-open')) return;
      if (event.key === "Enter") {
        if (event.isComposing) return;
        event.preventDefault();
        if (!event.repeat) onEnter();
        return;
      }
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, move, onEnter, pad]);
}

function Recovery({ rest, add, toggle, skip, active }) {
  useWorkoutKeys(active, skip);
  const { left, total, paused } = rest;
  const fill = 1 - Math.min(1, Math.max(0, left / Math.max(total, 1)));
  return <section className="gym-rest" style={{ "--fill": fill * 100 + "%" }}>
    <div className="gym-clock">
      <small role="status">{paused ? "Paused" : "Rest"}</small>
      <strong role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</strong>
    </div>
    <div className="gym-row">
      <button onClick={() => add(-15)}>−15s</button>
      {paused && <button onClick={toggle}>Resume</button>}
      <button onClick={() => add(15)}>+15s</button>
      <button className="primary" onClick={skip}>
        Skip rest{active && <span className="gym-enter"> ↵ Enter</span>}
      </button>
    </div>
  </section>;
}

function RepPad({ exercise, set, log, active }) {
  const initial = defaultReps(set);
  const [picked, setPicked] = useState(null);
  const selected = picked ?? initial;
  const pad = useRef(null);
  // Keep nearby counts stationary as the highlight moves between them.
  const first = repOptions(set)[0];
  const center = Math.max(selected - 2, Math.min(first + 2, selected + 2));
  const move = useCallback(delta => setPicked(value => Math.min(999, Math.max(1, (value ?? initial) + delta))), [initial]);

  useWorkoutKeys(active, () => log(selected), pad, move);

  return <section className="gym-pad" ref={pad}>
    <small aria-live="polite">Log reps · {active && <span className="gym-enter">Enter logs </span>}{recapLoadLabel(exercise, set)} × {selected}</small>
    <div className="gym-row">
      <button aria-label="Lower rep counts" disabled={selected === 1} onClick={() => move(-1)}>‹</button>
      {repOptions(set, center).map(n =>
        <button key={n} aria-label={"Log " + n + " reps"} aria-pressed={n === selected}
          className={n === selected ? "primary" : ""} onClick={() => log(n)}>{n}</button>)}
      <button aria-label="Higher rep counts" disabled={selected === 999} onClick={() => move(1)}>›</button>
    </div>
  </section>;
}

function Load({ exercise, set }) {
  const label = recapLoadLabel(exercise, set);
  if (!label.endsWith(" lb")) return label;
  return <>{label.slice(0, -3)}<span> lb</span></>;
}

export function GymSession({ header, timeline, stats, exercises, index, current, actions,
  last, selectExercise, selectSet, rest, add, toggle, skip, finished, recap, note, remaining }) {
  const [request, setRequest] = useState(null);
  const [panel, setPanel] = useState("lift");
  const scroll = useRef(null);


  const exercise = exercises[index];
  const sets = exercise.sets;
  const i = sets.findIndex(s => s.active);
  const set = sets[i];
  const guide = set?.repGuidance;
  const recovering = Boolean(rest?.left > 0 && !finished && set);
  const phase = sets.filter(s => s.kind === set?.kind);
  const plates = barPreview(exercise, i, last);
  const skipped = exercises.reduce((sum, ex) => sum + ex.sets.filter(s => !s.completed && (s.userSkipped || ex.skipped)).length, 0);
  const log = reps => {
    if (!set || recovering || pending || !Number.isSafeInteger(reps) || reps < 1) return;
    actions.onLogReps(index, i, reps);
    selectExercise(null);
  };
  const edit = (e, s) => {
    setPanel("lift");
    setRequest({ e, s, name: exercises[e].name, from: index, active: i });
  };
  const pending = request && request.from === index && request.active === i &&
    exercises[request.e]?.name === request.name && (request.s == null || exercises[request.e].sets[request.s]?.completed)
    ? request : null;
  const applyRequest = () => {
    if (!pending) return;
    const { e, s } = pending;
    setRequest(null);
    if (s == null) {
      selectExercise(null);
      actions.onSkipExercise(e);
      return;
    }
    skip();
    selectExercise(null);
    actions.onReopenSet(e, s);
  };
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [index, i, panel]);
  useEffect(() => {
    if (pending && scroll.current) scroll.current.scrollTop = 0;
  }, [pending]);

  return <div className="gym-session" ref={scroll} data-panel={panel}
    onClickCapture={event => {
      if (pending && event.target.closest("button") && !event.target.closest(".gym-question")) setRequest(null);
      // Release pointer focus so Enter cannot repeat a weight change or skip.
      const button = event.target.closest(".gym-main button");
      if (event.detail && button && button === document.activeElement) button.blur();
    }}>
    {TEST_MODE && <div className="gym-test">Test session · not saved</div>}
    {header}
    <nav className="gym-tabs" aria-label="Workout views">
      {["timeline", "lift", "insights"].map(name => <button key={name} aria-pressed={panel === name}
        onClick={() => setPanel(name)}>{name}</button>)}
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
            edit(e, s);
          }
          else selectSet(e, s);
          setPanel("lift");
        } })}
      </aside>
      <main className="gym-main">
        {pending && <section className="gym-question" role="group" aria-label="Confirm workout change">
          <span role="status">{pending.s == null ? "Skip remaining sets of " + pending.name + "?" :
            "Reopen " + pending.name + " · " + recapLoadLabel(exercises[pending.e], exercises[pending.e].sets[pending.s]) +
            " × " + exercises[pending.e].sets[pending.s].reps + "?" + (rest?.left > 0 ? " This ends rest." : "")}</span>
          <button onClick={() => setRequest(null)}>Cancel</button>
          <button className="primary" onClick={applyRequest}>{pending.s == null ? "Skip" : "Reopen"}</button>
        </section>}
        {finished && <button className="primary" onClick={recap}>View workout recap</button>}
        {last && <section className="gym-last">
          <div role="status">
            <span>✓ {last.exercise.name === exercise.name ? "Last set" : last.exercise.name} · <strong>{recapLoadLabel(last.exercise, last.set)} × {last.set.reps}</strong></span>
            <button onClick={() => edit(last.eIdx, last.sIdx)}>Edit</button>
          </div>
          {last.set.kind !== "warmup" && <RirSelector value={last.set.rir} context="Last set"
            onPick={value => actions.onPickRir(last.eIdx, last.sIdx, value)} />}
        </section>}
        <section className="gym-focus" key={index + ":" + i}>
          <div className="gym-phase">
            <h1>{exercise.name}</h1>
            <small>{exercise.superset && "Superset " + exercise.superset + " · "}
              {exercise.skipped ? "Skipped" : !set ? "Complete" :
                (set.kind === "warmup" ? "Warm-up " : "Set ") + (phase.indexOf(set) + 1) + " of " + phase.length}</small>
            <EquipmentIcon exercise={exercise} size={18} style={{ maxWidth: "100%" }} />
          </div>
          {!exercise.skipped && <div className="gym-sets" role="group" aria-label="Select set">
            {sets.map((s, j) => {
              const warm = s.kind === "warmup";
              const number = sets.slice(0, j + 1).filter(x => x.kind === s.kind).length;
              const action = s.completed ? "Edit" : s.userSkipped ? "Restore" : "Select";
              return <button key={j} aria-current={j === i ? "step" : undefined}
                className={warm ? "warm" : ""} disabled={j === i}
                aria-label={action + (warm ? " warm-up " : " set ") + number}
                onClick={() => s.completed ? edit(index, j) : selectSet(index, j)}>
                {warm ? "W" : "S"}{number}{s.completed ? " ✓" : s.userSkipped ? " ↺" : ""}
              </button>;
            })}
          </div>}
          {set && <>
            <div className="gym-prescription">
              <div className="gym-target">
                <div className="gym-load"><Load exercise={exercise} set={set} /></div>
                <div className="gym-goal">
                  {(guide?.suggested || guide?.rangeLabel) && <strong>{guide.suggested ?? guide.rangeLabel}<span> reps</span></strong>}
                  {guide?.rirLabel && <span>{guide.rirLabel} RIR</span>}
                </div>
                {guide?.previous && <p>Last time · {guide.previous.label}</p>}
                {plates && <BarPreview plan={plates} />}
                {plates && <p className="gym-plates">{plates.label}</p>}
              </div>
              <div className="gym-setup" data-equipment={exercise.equipment}>
                {(!exercise.repsOnly || exercise.beltLoad || exercise.grips || exercise.stages || exercise.bandAddon || exercise.isBandsOnly || exercise.assist) &&
                  <div className="gym-equipment">
                    <EquipmentControls exercise={exercise} set={set} totalWork={sets.filter(s => s.kind === "work").length}
                      onPickWeight={w => actions.onPickWeight(index, i, w)}
                      onPickBodyweight={w => actions.onPickBodyweight(index, i, w)}
                      onPickGrip={v => actions.onPickGrip(index, i, v)}
                      onToggleBand={v => actions.onToggleBand(index, i, v)}
                      onClearBands={() => actions.onClearBands(index, i)} />
                  </div>}
              </div>
            </div>
            <div className="gym-action">
              {recovering ? <Recovery active={panel === "lift" && !pending} {...{ rest, add, toggle, skip }} /> :
                <RepPad active={panel === "lift" && !pending} exercise={exercise} set={set} log={log} />}
            </div>
            {set.kind === "work" && !last && <RirSelector value={set.rir} onPick={v => actions.onPickRir(index, i, v)} />}
          </>}
        </section>
        {!set && !finished && <button className="primary" onClick={() => selectExercise(current)}>Return to active set</button>}
        <div className="gym-tools">
          {!exercise.skipped && <>
            <button onClick={() => actions.onAddSet(index)}>Add set</button>
            <button onClick={() => actions.onRemoveSet(index)}>Remove last set</button>
            {set?.kind === "warmup" && <button onClick={() => actions.onSkipWarmup(index)}>Skip warm-ups</button>}
          </>}
          {!exercise.skipped && set && <>
            <button onClick={() => actions.onSkipSet(index)}>Skip set</button>
            {set.kind === "warmup" && !phase.some(s => s.completed) && <button onClick={() => actions.onRemoveWarmup(index)}>Remove warm-ups</button>}
            <button onClick={() => { selectExercise(null); actions.onDeferExercise(index); }}>Do later</button>
          </>}
          <button onClick={() => {
            if (!exercise.skipped) {
              setRequest({ e: index, name: exercise.name, from: index, active: i });
            } else {
              selectExercise(null);
              actions.onSkipExercise(index);
            }
          }}>{exercise.skipped ? "Restore exercise" : "Skip exercise"}</button>
        </div>
        {note && <p>{note}</p>}
      </main>
      <aside className="gym-insights"><small>Insights</small>{stats}</aside>
    </div>
  </div>;
}
