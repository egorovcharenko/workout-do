"use client";

import { useEffect } from "react";
import {
  CABLE_SIDE_MAX,
  CABLE_WEIGHT_STEP,
  cableSides,
  cableHandles,
  cableMode,
  cableWeightBounds,
  cableWeightPerSide,
  clampCableWeight,
} from "@/lib/legacy/cable-stack";
import styles from "./CableWeightPicker.module.css";

const VISUAL_PLATES = 10;
// Quick steps sit in a fixed row that never scrolls: the same button is always
// in the same place, whatever the weight. The big −/+ buttons move 1 lb.
const QUICK_STEPS = [-10, -5, -2, 2, 5, 10];

function formatWeight(value) {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

function LoadGauge({ loadedCount }) {
  return (
    <div className={styles.tower} aria-hidden="true">
      {Array.from({ length: VISUAL_PLATES }, (_, index) => {
        const loaded = index >= VISUAL_PLATES - loadedCount;
        const firstLoaded = loaded && index === VISUAL_PLATES - loadedCount;
        return (
          <span key={index} className={`${styles.plate}${loaded ? ` ${styles.plateLoaded}` : ""}`}>
            {firstLoaded && <i className={styles.pin} />}
          </span>
        );
      })}
    </div>
  );
}

function CableWeightPicker({ exerciseName, value, onPick, compact = false }) {
  // The machine's own two modes: a barbell-mode number is the total, a
  // single-side number is what one cable carries.
  const barbell = cableMode(exerciseName) === "barbell";
  const handles = cableHandles(exerciseName);
  const sides = barbell || handles === 2 ? 2 : cableSides(exerciseName);
  const bounds = cableWeightBounds(exerciseName);
  const requested = Number(value) || 0;
  const weight = clampCableWeight(requested, exerciseName);
  const perSide = cableWeightPerSide(weight, exerciseName);
  const loadedCount = Math.max(
    1,
    Math.min(VISUAL_PLATES, Math.round((perSide / CABLE_SIDE_MAX) * VISUAL_PLATES)),
  );
  useEffect(() => {
    if (requested !== weight) onPick(weight);
  }, [onPick, requested, weight]);

  const pickWeight = (next) => {
    onPick(clampCableWeight(next, exerciseName));
  };
  const step = (delta) => {
    pickWeight(weight + delta);
  };

  const sidesLabel = barbell ? "barbell" : "single side";

  return (
    <section className={`${styles.selector}${compact ? ` ${styles.compact}` : ""}`}>
      <div className={styles.machine}>
        <div
          className={styles.towers}
          role="img"
          aria-label={sides === 2 ? "Both sides of the machine" : "One side of the machine"}
        >
          {Array.from({ length: sides }, (_, index) => <LoadGauge key={index} loadedCount={loadedCount} />)}
        </div>

        <div className={styles.controls}>
          <div className={styles.valueRow}>
            <button
              type="button"
              className={styles.adjustButton}
              onClick={() => step(-CABLE_WEIGHT_STEP)}
              aria-label={`Decrease by ${CABLE_WEIGHT_STEP} pound${CABLE_WEIGHT_STEP === 1 ? "" : "s"}`}
              disabled={weight <= bounds.min}
            >
              −
            </button>
            <div className={styles.readout}>
              <span className={styles.number}>{formatWeight(weight)}</span><span className={styles.unit}>lb</span>
              <span className={styles.stackCaption}>{sidesLabel}</span>
            </div>
            <button
              type="button"
              className={styles.adjustButton}
              onClick={() => step(CABLE_WEIGHT_STEP)}
              aria-label={`Increase by ${CABLE_WEIGHT_STEP} pound${CABLE_WEIGHT_STEP === 1 ? "" : "s"}`}
              disabled={weight >= bounds.max}
            >
              +
            </button>
          </div>

          {barbell && (
            <div className={styles.formula}>
              {formatWeight(weight)} lb total = <strong>{formatWeight(perSide)} lb per side</strong>
            </div>
          )}
          {handles === 2 && (
            <div className={styles.formula}>
              {formatWeight(weight)} lb each handle = <strong>{formatWeight(weight * 2)} lb total</strong>
            </div>
          )}

        </div>
      </div>

      <div className={styles.stepRow}>
        {QUICK_STEPS.map((delta) => {
          const next = weight + delta;
          return (
            <button
              key={delta}
              type="button"
              className={styles.stepChoice}
              onClick={() => step(delta)}
              disabled={next < bounds.min || next > bounds.max}
              aria-label={`${delta > 0 ? "Add" : "Remove"} ${Math.abs(delta)} pounds, to ${formatWeight(next)} ${sidesLabel}`}
            >
              {delta > 0 ? "+" : "−"}{Math.abs(delta)}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export { CableWeightPicker };
