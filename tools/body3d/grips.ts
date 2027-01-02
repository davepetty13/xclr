// Which way each palm faces, per move, in the move's own axes (x = out from the
// body, y = up, z = forward). One value, or one per key. Only needed where the
// hand holds something; the forearm turns as far as an arm really can.
import type { V } from "../../lib/motion3d/solve";
export type Grip = { palm?: V | V[]; curl?: number; wrist?: number; lift?: number; back?: number };
const FWD: V = [0, 0, 1], IN: V = [-1, 0, 0], UP: V = [0, 1, 0], DOWN: V = [0, -1, 0], BACK: V = [0, 0, -1];
export const GRIPS: Record<string, Grip> = {
  "seated-db-shoulder-press": { palm: FWD }, "cable-lateral-raise": { palm: [[-0.6, 0, -0.8], DOWN] }, "cable-face-pull": { palm: [IN, [-0.5, 0, -0.85]] },
  "machine-chest-press": { palm: DOWN }, "incline-db-press": { palm: FWD }, "pec-deck": { palm: [FWD, IN] }, "chest-supported-db-row": { palm: IN },
  "lat-pulldown": { palm: FWD }, "seated-cable-row": { palm: IN }, "assisted-pull-up": { palm: FWD }, "db-hammer-curl": { palm: IN }, "incline-db-curl": { palm: [FWD, [0, 0.6, -0.8]] },
  "rope-triceps-pushdown": { palm: IN }, "overhead-cable-triceps": { palm: IN }, "goblet-squat": { palm: IN }, "smith-squat": { palm: FWD }, "db-rdl": { palm: BACK }, "leg-press": { palm: IN }, "seated-leg-curl": { palm: IN },
  "back-squat": { palm: FWD }, "good-morning": { palm: FWD }, "front-squat": { palm: UP }, "sumo-squat": { palm: IN }, deadlift: { palm: BACK }, "kettlebell-deadlift": { palm: BACK }, "kettlebell-rdl": { palm: BACK }, "kettlebell-swing": { palm: [BACK, DOWN] },
  "barbell-bench-press": { palm: FWD }, "dumbbell-bench-press": { palm: FWD }, "incline-bench-press": { palm: FWD }, "kettlebell-floor-press": { palm: FWD }, "dumbbell-fly": { palm: [IN, UP] },
  dips: { palm: IN }, "overhead-press": { palm: FWD }, "kettlebell-overhead-press": { palm: [IN, FWD] }, "pull-up": { palm: FWD }, "chin-up": { palm: BACK }, "barbell-row": { palm: BACK }, "kettlebell-row": { palm: IN }, "inverted-row": { palm: [0, 0, 1] },
  "straight-arm-pulldown": { palm: [DOWN, BACK] }, shrug: { palm: IN }, "band-row": { palm: IN }, "barbell-curl": { palm: [FWD, [0, 0.6, -0.8]] }, "dumbbell-curl": { palm: [FWD, [0, 0.6, -0.8]] }, "cable-curl": { palm: [FWD, [0, 0.6, -0.8]] }, "preacher-curl": { palm: [UP, BACK] },
  "dumbbell-overhead-extension": { palm: IN }, "skull-crusher": { palm: IN }, "triceps-kickback": { palm: IN }, "lateral-raise": { palm: [IN, DOWN] }, "front-raise": { palm: [BACK, DOWN] }, "rear-delt-fly": { palm: [IN, DOWN] }, "upright-row": { palm: BACK },
  "pallof-press": { palm: IN }, "hanging-leg-raise": { palm: FWD }, "hanging-knee-raise": { palm: FWD }, "arnold-press": { palm: [BACK, IN, FWD] }, "landmine-press": { palm: IN }, "band-pulldown": { palm: FWD }, "concentration-curl": { palm: [IN, UP] }, "ab-wheel": { palm: DOWN }, "kettlebell-clean": { palm: [BACK, IN] }, thruster: { palm: IN }, "farmer-carry": { palm: IN }, "rowing-machine": { palm: DOWN }, cycling: { palm: DOWN },
  "bulgarian-split-squat": { palm: IN }, "forward-lunge": { palm: IN }, "step-up": { palm: IN }, "split-squat": { palm: IN }, "goblet-split-squat": { palm: IN }, "kettlebell-reverse-lunge": { palm: IN }, "lateral-lunge": { palm: IN }, "single-leg-rdl": { palm: IN },
};
