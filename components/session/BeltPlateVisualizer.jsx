"use client";

import { isPlateLoadExercise } from "@/lib/legacy/belt-load";
import { BARBELL_PLATES, BELT_PLATES, decomposeBeltLoad, removeBeltPlate } from "@/lib/legacy/plate-load";
import { adjustWeight } from "@/lib/legacy/weight-adjustment";
import { PLATE_COLORS } from "./plateColors";
import styles from "./BeltPlateVisualizer.module.css";

function BeltPlateVisualizer({ exerciseName, weight, onWeightChange }) {
  const load = Number(weight) || 0;
  if (isPlateLoadExercise(exerciseName)) {
    return <div className={styles.belt} role="group" aria-label="Held plate in pounds">
      <div className={styles.caption}>Hold one plate · lb</div>
      <div className={styles.plates}>
        {[0, ...BARBELL_PLATES.slice().reverse()].map(plate => (
          <button key={plate} type="button" aria-pressed={load === plate}
            aria-label={plate ? `Hold ${plate} lb plate` : "Bodyweight only"}
            style={{ "--plate": PLATE_COLORS[plate]?.bg }}
            onClick={() => onWeightChange(plate)}>
            {plate || "BW"}
          </button>
        ))}
      </div>
    </div>;
  }
  const loaded = decomposeBeltLoad(load);
  const step = (delta) => (
    <button type="button" disabled={!load && delta < 0}
      aria-label={`Adjust belt by ${delta} lb`}
      onClick={() => onWeightChange(adjustWeight(load, delta))}>
      {delta < 0 ? "−" : "+"}{Math.abs(delta)}
    </button>
  );

  return (
    <div role="group" aria-label="Dip belt" className={styles.belt}>
      <div className={styles.steps}>
        {step(-5)}
        {step(-2.5)}
        <strong>{load ? "+" + load : "0"} lb</strong>
        {step(2.5)}
        {step(5)}
      </div>
      <div className={styles.loaded}>
        {loaded.length === 0 ? "Bodyweight only" : <>
          Remove
          {Array.from(new Set(loaded)).map(plate => {
            const count = loaded.filter(value => value === plate).length;
            return <button key={plate} type="button" aria-label={`Remove ${plate} pound plate from belt`}
              onClick={() => onWeightChange(removeBeltPlate(load, plate))}>
              {count > 1 && count + "×"}{plate}
            </button>;
          })}
        </>}
      </div>
      <div className={styles.plates} role="group" aria-label="Add plates (lb)">
        {BELT_PLATES.map(plate => (
          <button key={plate} type="button" aria-label={`Add ${plate} pound plate to belt`}
            style={{ "--plate": PLATE_COLORS[plate]?.bg ?? "#06B6D4" }}
            onClick={() => onWeightChange(adjustWeight(load, plate))}>
            {plate}
          </button>
        ))}
        <button type="button" aria-label="Reset to bodyweight" disabled={!load}
          onClick={() => onWeightChange(0)}>BW</button>
      </div>
    </div>
  );
}

export { BeltPlateVisualizer, decomposeBeltLoad as decomposeLoad };
