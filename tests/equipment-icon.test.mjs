import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findExerciseConfig } from '../lib/legacy/shared.js';

// EquipmentIcon.jsx is JSX; evaluate just its pure resolver.
const source = readFileSync(new URL('../components/session/EquipmentIcon.jsx', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('function equipmentKind'), source.indexOf('function EquipmentIcon'));
const equipmentKind = new Function('findExerciseConfig', `${body}; return equipmentKind;`)(findExerciseConfig);

test('Gym Monster for cable lifts, rack for barbell lifts, nothing for the rest', () => {
  const kind = (name, extra = {}) => equipmentKind({ name, ...extra });
  assert.equal(kind('Barbell Back Squat'), 'barbell');
  assert.equal(kind('Barbell Bench Press · Heavy'), 'barbell');
  assert.equal(kind('Standing Overhead Press'), 'barbell');
  assert.equal(kind('Lat Pulldown'), 'barbell');
  assert.equal(kind('Neutral-Grip Lat Pulldown'), 'barbell');
  assert.equal(kind('Low Row'), 'cable');
  assert.equal(kind('Single-Arm Cable Rear Delt Fly'), 'cable');
  assert.equal(kind('Dumbbell Hammer Curls'), null);
  assert.equal(kind('Pull-Ups'), null);
  assert.equal(kind('Decline Abs Crunches'), null);
  assert.equal(kind('Mystery Lift', { equipment: 'cable' }), 'cable');
  assert.equal(equipmentKind(null), null);
});
