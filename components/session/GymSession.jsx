"use client";

import { cloneElement, useEffect, useRef, useState } from "react";
import { TEST_MODE } from "@/lib/legacy/shared";
import { PLATE_COLORS } from "./plateColors";
import { barPreview, repOptions } from "@/lib/legacy/gym-display";
import { recapLoadLabel } from "@/lib/legacy/workout-recap";
import { EquipmentControls } from "./ActiveSetBlock";
import { RirSelector } from "./RirSelector";
import { EquipmentIcon } from "./EquipmentIcon";
import "./gym.css";

function BarPreview({ plan: { target, shared }, open }) {
  // Reserve space for every plate, including repeated plates and fractional loads.
  const pitch = Math.min(29, 115 / Math.max(1, target.length));
  const width = pitch * .92;
  return <button type="button" className="gym-bar" onClick={open}
    aria-label={"Adjust barbell. " + (target.length ? target.join(", ") + " pounds per side" : "Empty bar")}>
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
  </button>;
}

function Recovery({ rest, add, toggle, skip }) {
  const { left, total, paused } = rest;
  const fill = 1 - Math.min(1, Math.max(0, left / Math.max(total, 1)));
  return <section className="gym-rest" style={{ "--fill": fill * 100 + "%" }}>
    <div className="gym-clock">
      <small role="status">{!left ? "Ready" : paused ? "Paused" : "Rest"}</small>
      <strong role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</strong>
    </div>
    <div className="gym-row">
      <button disabled={!left} onClick={() => add(-15)}>−15s</button>
      <button disabled={!left} onClick={toggle}>{paused ? "Resume" : "Pause"}</button>
      <button onClick={() => add(15)}>+15s</button>
      <button className="primary" onClick={skip}>
        {left ? "Skip rest" : "Next set"} <kbd className="gym-shortcut">Enter</kbd>
      </button>
    </div>
  </section>;
}

function RepPad({ exercise, set, log }) {
  const [more, setMore] = useState(false);
  const suggested = set.repGuidance?.suggested;
  return <section className="gym-pad">
    <div className="gym-log-label">
      <small>Log reps</small>
      <span className="gym-shortcut">
        {suggested != null
          ? <><kbd>Enter</kbd> logs <strong>{recapLoadLabel(exercise, set)} × {suggested}</strong></>
          : "Choose reps · Enter off"}
      </span>
    </div>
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
  const plates = barPreview(exercise, i, last);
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
          document.querySelector('[role="dialog"], [role="menu"], .gym-session .gym-tools[open], .gym-session :popover-open')) return;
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

  return <div className="gym-session" ref={scroll} data-panel={panel}
    onClickCapture={event => {
      // A pointer tap on a weight or RIR button must not make Enter repeat that tap.
      // Keep normal focus and activation when navigating buttons with the keyboard.
      if (event.detail && event.target.closest(".gym-main button") === document.activeElement) {
        document.activeElement.blur();
      }
    }}>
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
          <div role="status">
            <span>✓ {last.exercise.name === exercise.name ? "Last set" : last.exercise.name} · <strong>{recapLoadLabel(last.exercise, last.set)} × {last.set.reps}</strong></span>
            <button onClick={() => edit(last.eIdx, last.sIdx)}>Edit</button>
          </div>
          {last.set.kind !== "warmup" && <RirSelector value={last.set.rir} context="Last set"
            onPick={value => actions.onPickRir(last.eIdx, last.sIdx, value)} />}
        </section>}
        <section className="gym-focus" key={index + ":" + i}>
          <div className="gym-phase">
            <small>{recovering && "Next · "}{exercise.superset && "Superset " + exercise.superset + " · "}
              {exercise.skipped ? "Skipped" : !set ? "Complete" :
                (set.kind === "warmup" ? "Warm-up " : "Set ") + (phase.indexOf(set) + 1) + " of " + phase.length}</small>
            <div className="gym-track" aria-hidden="true">{sets.map((s, j) =>
              <i key={j} className={s.active ? "now" : s.completed ? "done" : ""} />)}</div>
            <EquipmentIcon exercise={exercise} size={18} style={{ maxWidth: "100%" }} />
          </div>
          <h1>{exercise.name}</h1>
          {set && <>
            <div className="gym-prescription">
              <div className="gym-target">
                <div className="gym-load"><Load exercise={exercise} set={set} />
                  {(guide?.suggested || guide?.rangeLabel) && <><span> × </span>{guide.suggested ?? guide.rangeLabel}</>}
                </div>
                {guide?.rirLabel && <p>Target {guide.rirLabel} RIR</p>}
                {guide?.previous && <p>Last time · {guide.previous.label}</p>}
              </div>
              <div className="gym-setup" data-equipment={exercise.equipment}>
                {plates && <BarPreview plan={plates} open={() => {
                  if (equipment.current) equipment.current.open = !equipment.current.open;
                }} />}
                {plates && <p className="gym-plates">{plates.label}</p>}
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
              </div>
            </div>
            {!recovering && <>
              <RepPad exercise={exercise} set={set} log={log} />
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
