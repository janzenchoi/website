/* =====================================================================
   GUNNER / UPGRADES
   A collection of components. Each one is built from BASELINE (or from another component) with
   defineComponent(from, overrides) - see ./player.jsx for every field and every action.

   To add an upgrade, add ONE block to this file (and nothing else):
     export const MY_THING = defineComponent(BASELINE, {
       name: "myThing",
       upgrade: { label: "MY THING" },      // <- this puts a button for it in the game
       shape: [...],
       events: {...},
     });
   Leave `upgrade` out for a component that only exists to be built on (or added by another action).
   Buttons appear in the order the components are defined here.

   Components find each other by NAME (the `name` field): widen("base"), trigger("joint", "sway"), ...
===================================================================== */
import {
  BASELINE,
  BASE_WIDTH,
  CHILD_WIDEST_FRAC,
  EXTEND_STAGE_MS,
  PROJECTILE,
  WIDEN_FACTOR,
  WIDEN_MS,
  animate,
  defineComponent,
  seg,
  trigger,
  widen,
} from "./Player";

/* =====================================
   BARREL
   Shoots. It is a leaf (nothing can be attached after it) and recoils when it fires.
===================================== */
export const BARREL_WIDTH = 0.56; // Units. Width of the barrel segment (the thin tube at the end).
export const RECOIL_MS = { out: 70, back: 260 }; // Time for the barrel to slide back / forward again.

export const BARREL = defineComponent(BASELINE, {
  name: "barrel",
  upgrade: { label: "BARREL", toggle: true }, // Button: add, then retract / extend.
  shape: [
    seg("shell", 0.5, { width: 0.6, radius: 0.12, stage: 1 }), // A set length of shell...
    seg("rubber", 0.08, { width: 0.5, radius: 0.03, stage: 1 }), // ...a very short rubber ring...
    seg("barrel", 1, {
      width: BARREL_WIDTH / (BASE_WIDTH * CHILD_WIDEST_FRAC),
      radius: 0.1,
      stage: 2,
      tuck: 0.12,
      recoil: 0.2, // ...then the barrel, which extends last and slides back 20% when it fires.
    }),
  ],
  canHaveChildren: false,
  projectile: { ...PROJECTILE },
  events: {
    shoot: [
      animate("self", [
        { to: { recoil: 1 }, ms: RECOIL_MS.out },
        { to: { recoil: 0 }, ms: RECOIL_MS.back },
      ]),
      trigger("joint", "sway"), // Applies to ANOTHER component, found by name.
    ],
    reload: [
      // Two quick pumps of the barrel segment.
      animate("self", [
        { to: { recoil: 0.7 }, ms: 140 },
        { to: { recoil: 0 }, ms: 140 },
        { to: { recoil: 0.7 }, ms: 140 },
        { to: { recoil: 0 }, ms: 240 },
      ]),
    ],
  },
});

/* =====================================
   BLANK
   Built straight from the baseline (same shape). Adding it widens its parent, along the axis of the face
   it sits on, and removing it narrows the parent again. That used to be built into every component;
   now it is just two actions, so any component can do something else (or nothing).
===================================== */
export const BLANK = defineComponent(BASELINE, {
  name: "blank",
  upgrade: { label: "BLANK" },
  extendDelay: WIDEN_MS, // Wait for the parent to finish widening before extending.
  events: {
    add: [widen("parent", WIDEN_FACTOR, { axis: "face", ms: WIDEN_MS })],
    remove: [
      // Narrow again once this component has retracted (one stage).
      widen("parent", 1 / WIDEN_FACTOR, { axis: "face", ms: WIDEN_MS, delay: EXTEND_STAGE_MS }),
    ],
  },
});

/* =====================================
   JOINT
   A thin striped tube. It sways when a barrel fires (the barrel triggers it by name), and everything
   attached after it sways with it.
===================================== */
export const JOINT = defineComponent(BASELINE, {
  name: "joint",
  upgrade: { label: "JOINT" },
  shape: [seg("tube", 0.5, { width: 0.5, radius: 0.15 })],
  events: {
    sway: [
      animate(
        "self",
        [
          { to: { rotation: 12 }, ms: 70, ease: "out" },
          { to: { rotation: -8 }, ms: 140, ease: "inOut" },
          { to: { rotation: 0 }, ms: 160, ease: "inOut" },
        ]
      ),
    ],
  },
});