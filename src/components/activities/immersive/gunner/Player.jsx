/* =====================================================================
   GUNNER / PLAYER
   Everything that makes up the player's rig:

     1. SETTINGS     layout, sides, stacking, timings
     2. MATERIALS    how a segment looks (+ defineMaterial)
     3. COMPONENTS   seg(), BASELINE, defineComponent(), BASE
     4. ACTIONS      widen / transition / rotate / animate / addComponent /
                     removeComponent / trigger / act   (+ target names)
     5. ENGINE       tree, layout, tweens, events, the useRigAnimation hook
     6. RENDERING    Shape, GunnerBase, GunnerTree, Rig, GunnerBalls

   Components themselves (barrel, blank, joint, ...) live in ./upgrades.js.
   Which upgrades the player can buy lives in ./gameplay.jsx.
===================================================================== */
import { useState, useEffect, useRef, useCallback } from "react";

import janzen_1 from "../../../../assets/activities/gunner/janzen_1.png";
import janzen_2 from "../../../../assets/activities/gunner/janzen_2.png";
import janzen_3 from "../../../../assets/activities/gunner/janzen_3.png";
import janzen_4 from "../../../../assets/activities/gunner/janzen_4.png";
import janzen_5 from "../../../../assets/activities/gunner/janzen_5.png";

/* =====================================
   1. SETTINGS
===================================== */
// The images are drawn looking DOWN. Screen angle of "down" = 90 degrees.
export const IMAGE_FACING_DEG = 90;

// Janzen images in upgrade order: level 1 -> janzen_1, ..., level 5 -> janzen_5.
const JANZEN_IMAGES = [janzen_1, janzen_2, janzen_3, janzen_4, janzen_5];
export const MAX_LEVEL = JANZEN_IMAGES.length;

// Base decoration (units; 1 unit = janzen image size). Offsets are from the CENTRE of the base.
// Required size order: janzen < halo < baseCircle.
const LAYOUT = {
  baseCircle: { size: 1.2, offset: { x: 0, y: 0 } }, // Solid circle, below the janzen.
  janzen: { size: 1, offset: { x: 0, y: 0 } },
  halo: { size: 1.05, offset: { x: 0, y: 0 } }, // Semi-transparent circle, over the janzen.
};
const DISC_MATERIAL = "shell";
const HALO_FILL = "var(--colour-4)";
const HALO_OPACITY = 0.35;

// Stacking order. A component at depth d is drawn at Z.hull - d (below its parent).
export const Z = { hull: 50, baseCircle: 60, janzen: 70, halo: 80, ball: 90, ui: 100 };

// Sides, in the rig's own frame (before it turns to face the cursor):
//   N = back of the base (-y)   S = front, the way the images look (+y)   E = right   W = left
export const SIDES = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
export const SIDE_ORDER = ["N", "E", "S", "W"]; // The side button cycles in this order.
export const DEFAULT_SIDE = "S";
const OPPOSITE = { N: "S", S: "N", E: "W", W: "E" };
const SIDE_ANGLE = { S: 0, E: -90, N: 180, W: 90 }; // CSS degrees that turn local "outwards" (+y) to a side.
const AXIS_OF_SIDE = { N: "x", S: "x", E: "y", W: "y" }; // Rig-frame axis a face is as wide as.

export const BASE_WIDTH = 1.4; // Width of the base's widest part (units).
export const CHILD_WIDEST_FRAC = 1; // A child's widest part = this x its parent's ORIGINAL width.
const ATTACH_INSET = 0.2; // A child starts this far INSIDE its parent's face.

// Which component does a new one hang off? false -> the base, true -> the most recently added
// component that can have children. A component that cannot have children (a leaf) always goes at
// the very end of the chain on that side.
const ADD_AFTER_LEAF = false;

// Timings (ms).
export const EXTEND_STAGE_MS = 350; // One extension stage. Retracting runs the stages in reverse.
export const WIDEN_MS = 300; // Default duration of widen().
export const WIDEN_FACTOR = 1.2; // Default factor of widen().

// Default projectile for any component with `projectile: { ...PROJECTILE }`.
export const PROJECTILE = {
  speed: 5, // Units per second.
  range: 8, // Units before it disappears.
  size: 0.4, // Units (diameter).
  material: "ball",
};

/* =====================================
   2. MATERIALS
   colour / colour2 : main and secondary colour (colour2 is used by patterns)
   edge             : outline colour
   pattern          : null | "stripes-parallel" | "stripes-perpendicular" | "spots"
   patternSize      : pattern period, in units
   image            : optional image src; when set it replaces colour + pattern
   shading          : optional { light, dark } (0..1). Brightens centre / darkens edge.
===================================== */
export const MATERIALS = {
  shell: {
    colour: "var(--colour-3)",
    colour2: "var(--colour-4)",
    edge: "var(--colour-6)",
    pattern: null,
    patternSize: 0,
    image: null,
    shading: { light: 0.45, dark: 0.25 },
  },
  tube: {
    colour: "var(--colour-2)",
    colour2: "var(--colour-4)",
    edge: "var(--colour-6)",
    pattern: "stripes-perpendicular",
    patternSize: 0.3,
    image: null,
    shading: { light: 0.35, dark: 0.25 },
  },
  barrel: {
    colour: "var(--colour-5)",
    colour2: "var(--colour-5)",
    edge: "var(--colour-6)",
    pattern: null,
    patternSize: 0,
    image: null,
    shading: null,
  },
  rubber: {
    colour: "var(--colour-7)",
    colour2: "var(--colour-7)",
    edge: "var(--colour-7)",
    pattern: null,
    patternSize: 0,
    image: null,
    shading: null,
  },
  ball: {
    colour: "var(--colour-7)",
    colour2: "var(--colour-7)",
    edge: "var(--colour-6)",
    pattern: null,
    patternSize: 0,
    image: null,
    shading: { light: 0.5, dark: 0.3 },
  },
};

// New material built on an existing one: defineMaterial("gold", { colour: "#d4af37" }, "shell").
export const defineMaterial = (name, overrides, from = "shell") => {
  MATERIALS[name] = { ...MATERIALS[from], ...overrides };
  return MATERIALS[name];
};

// Turns a material into CSS background + border for a shape.
export const materialStyle = (m, unitPx) => {
  const layers = []; // Top layer first.
  const sizes = [];
  const period = Math.max(2, (m.patternSize ?? 0.3) * unitPx);
  const half = period / 2;

  if (m.shading) {
    const { light = 0.4, dark = 0.25 } = m.shading;
    layers.push(`radial-gradient(closest-side, rgba(255,255,255,${light}) 0%, rgba(255,255,255,0) 100%)`);
    sizes.push("100% 100%");
    layers.push(`radial-gradient(closest-side, rgba(0,0,0,0) 60%, rgba(0,0,0,${dark}) 100%)`);
    sizes.push("100% 100%");
  }

  if (m.image) {
    layers.push(`url(${m.image})`);
    sizes.push("cover");
  } else if (m.pattern === "stripes-perpendicular") {
    layers.push(`repeating-linear-gradient(to bottom, ${m.colour} 0px, ${m.colour} ${half}px, ${m.colour2} ${half}px, ${m.colour2} ${period}px)`);
    sizes.push("100% 100%");
  } else if (m.pattern === "stripes-parallel") {
    layers.push(`repeating-linear-gradient(to right, ${m.colour} 0px, ${m.colour} ${half}px, ${m.colour2} ${half}px, ${m.colour2} ${period}px)`);
    sizes.push("100% 100%");
  } else if (m.pattern === "spots") {
    layers.push(`radial-gradient(circle, ${m.colour2} 0%, ${m.colour2} 28%, transparent 30%)`);
    sizes.push(`${period}px ${period}px`);
  }

  const style = { backgroundColor: m.colour, border: `1px solid ${m.edge}`, boxSizing: "border-box" };
  if (layers.length) {
    style.backgroundImage = layers.join(", ");
    style.backgroundSize = sizes.join(", ");
    style.backgroundPosition = "center";
  }
  return style;
};

/* =====================================
   3. COMPONENTS
   A shape is an ordered list of curved rectangles ("segments") stacked along the component's
   outwards direction, starting at its attach point.

     seg(material, length, { width, radius, stage, tuck, recoil })

   material : key in MATERIALS
   length   : units, along the outwards direction
   width    : fraction of the component's widest part (1 = the widest part)          [1]
   radius   : corner radius, units                                                     [0.1]
   stage    : extension order. Stage 1 extends first (together), then stage 2, ...     [1]
   tuck     : units. Pulls the segment's back end under the segment before it.         [0]
   recoil   : fraction (0..1) of this segment that slides back while the component's
              `recoil` property is 1. 0 = never moves.                                [0]
===================================== */
export const seg = (material, length, { width = 1, radius = 0.1, stage = 1, tuck = 0, recoil = 0 } = {}) => ({
  material,
  length,
  width,
  radius,
  stage,
  tuck,
  recoil,
});

/* ---------------------------------
   BASELINE + defineComponent
   Every component is a plain object. BASELINE holds the defaults, and defineComponent(from, overrides)
   makes a new component on top of ANY component (the baseline, or one defined from it).

   name            : default name of the component. Actions find components by name.
   shape           : list of seg(...)
   canHaveChildren : false = a leaf: nothing can be attached after it.
   offset          : units. Sideways shift from the line through its parent's centroid (also animatable).
   extendDelay     : ms to wait after being added before it starts to extend.
   projectile      : null, or { speed, range, size, material } - the component shoots when the player fires.
   upgrade         : give { label, toggle } to put a button for this component in the game (see UPGRADES).
                     Not inherited: a component made from this one gets a button only if it sets its own.
                       label  text on the button                          [the name, upper case]
                       toggle true = the button adds it, then retracts / extends it again
                              false = every press adds another one        [false]
   events          : lists of actions that run on each event. Built in:
                       add     a component is added (or extends again)       self = the component
                       remove  a component starts retracting                 self = the component
                       shoot   the component fired a projectile              self = the shooter
                       reload  the player reloads                            self = every component
                     Any other key is a custom event, run with trigger(target, "eventName").

   Events of the baseline run first, then the ones in `overrides`. To throw the inherited actions away
   for an event, wrap the new list in replace([...]).
--------------------------------- */
export const BASELINE = {
  name: "component",
  shape: [seg("shell", 0.6, { radius: 0.12 })],
  canHaveChildren: true,
  offset: 0,
  extendDelay: 0,
  projectile: null,
  upgrade: null,
  events: { add: [], remove: [], shoot: [], reload: [] },
};

// Every component defined with an `upgrade` field, in definition order. The game builds its buttons
// from this list, so a new upgrade only has to be defined (in ./upgrades.js).
export const UPGRADES = []; // { id, label, toggle, component }

export const replace = (actions) => Object.assign([...actions], { replace: true });

export const defineComponent = (from, overrides = {}) => {
  const { events: own = {}, upgrade = null, ...rest } = overrides;
  const events = { ...from.events };
  Object.keys(own).forEach((key) => {
    events[key] = own[key].replace ? [...own[key]] : [...(from.events?.[key] ?? []), ...own[key]];
  });
  const def = { ...from, ...rest, events, upgrade };

  if (upgrade) {
    const entry = {
      id: def.name,
      label: upgrade.label ?? def.name.toUpperCase(),
      toggle: !!upgrade.toggle,
      component: def,
    };
    const i = UPGRADES.findIndex((u) => u.id === entry.id); // Re-running this file (hot reload) replaces it.
    if (i >= 0) UPGRADES[i] = entry;
    else UPGRADES.push(entry);
  }
  return def;
};

// The root of the rig. It is always there and cannot be removed.
export const BASE = defineComponent(BASELINE, {
  name: "base",
  shape: [seg("shell", 1.4, { radius: 0.2 })],
});

/* =====================================
   4. ACTIONS
   An action is a function (ctx) => void, built by one of the helpers below. Each helper takes a TARGET
   first, so any component can change any other one:

     widen("base", 1.2)                       widen / narrow the component(s) called "base"
     transition("barrel", { offset: 0.3 }, 200)
     rotate("self", 15, 150)
     animate("self", [{ to: { recoil: 1 }, ms: 70 }, { to: { recoil: 0 }, ms: 260 }])
     addComponent(BLANK, { side: "E", to: "self" })
     removeComponent("self")
     trigger("joint", "sway")                 run the "sway" actions of the component(s) called "joint"
     act((ctx) => { ... })                    anything else

   TARGET is one of:
     "self"        the component the event happened on        "parent"       its parent
     "root"        the base                                   "children"     its direct children
     "ancestors"   parent, grandparent, ... up to the base    "descendants"  everything below it
     "all"         every component                            "<name>"       every component with that name
     ["a", "b"]    several of the above                       (ctx) => nodes your own function

   Every action also takes { delay: ms, when: (ctx) => boolean } as its last option.

   Animatable properties (see transition / animate):
     width    multiplier on the component's width            length   multiplier on its length
     rotation degrees, turns it (and everything on it) around its attach point
     offset   units, sideways shift                          opacity  0..1
     recoil   0..1, slides back the segments that have seg(..., { recoil })
   A value may be a number, or a function (current) => next for relative changes.
===================================== */
const wrap = (fn, { delay = 0, when } = {}) => (ctx) => {
  const go = () => {
    if (!when || when(ctx)) fn(ctx);
  };
  if (delay > 0) ctx.s.timers.push({ left: delay, fn: go });
  else go();
};

const alive = (s, n) => !!n && s.nodes[n.id] === n;

const kidsOf = (s, n) => SIDE_ORDER.map((sd) => n.kids[sd]).filter(Boolean).map((id) => s.nodes[id]);

const resolveTargets = (ctx, target) => {
  const { s, self } = ctx;
  if (typeof target === "function") return target(ctx).filter((n) => alive(s, n));
  if (Array.isArray(target)) {
    return [...new Set(target.flatMap((t) => resolveTargets(ctx, t)))];
  }
  switch (target) {
    case "self":
      return alive(s, self) ? [self] : [];
    case "parent":
      return alive(s, self) && self.parent ? [s.nodes[self.parent]] : [];
    case "root":
      return [s.nodes.base];
    case "children":
      return alive(s, self) ? kidsOf(s, self) : [];
    case "ancestors": {
      const out = [];
      for (let n = alive(s, self) && s.nodes[self.parent]; n; n = s.nodes[n.parent]) out.push(n);
      return out;
    }
    case "descendants": {
      const out = [];
      const walk = (n) => kidsOf(s, n).forEach((k) => (out.push(k), walk(k)));
      if (alive(s, self)) walk(self);
      return out;
    }
    case "all":
      return Object.values(s.nodes);
    default:
      return Object.values(s.nodes).filter((n) => n.name === target);
  }
};

// Which of a component's own properties a rig-frame axis ("x" / "y") means.
const axisProps = (node, axis) => {
  const horizontal = SIDES[node.side ?? "S"].x !== 0; // Components on E / W run along x.
  switch (axis) {
    case "length":
      return ["length"];
    case "both":
      return ["width", "length"];
    case "x":
      return [horizontal ? "length" : "width"];
    case "y":
      return [horizontal ? "width" : "length"];
    default:
      return ["width"];
  }
};

// widen(target, factor, { ms, axis, ease })
//   Multiplies the target's width by `factor` (1.2 = 20% wider, 1 / 1.2 undoes it).
//   axis: "width" (default) | "length" | "both" | "x" | "y" (rig frame) | "face" (the axis of the face
//   that the component running this action sits on - what widening a parent used to do).
export const widen = (target, factor = WIDEN_FACTOR, { ms = WIDEN_MS, axis = "width", ease, ...opts } = {}) =>
  wrap((ctx) => {
    const ax = axis === "face" ? AXIS_OF_SIDE[ctx.self.side ?? "S"] : axis;
    resolveTargets(ctx, target).forEach((n) => {
      const to = {};
      axisProps(n, ax).forEach((p) => {
        to[p] = (v) => v * factor;
      });
      animateNode(ctx.s, n, [{ to, ms, ease }]);
    });
  }, opts);

// transition(target, { prop: value, ... }, ms, { ease })   Moves the properties to the values.
export const transition = (target, to, ms = 300, { ease, ...opts } = {}) =>
  animate(target, [{ to, ms, ease }], opts);

// rotate(target, deg, ms, { relative = true, ease })   Turns the target by `deg` (or to `deg`).
export const rotate = (target, deg, ms = 300, { relative = true, ease, ...opts } = {}) =>
  animate(target, [{ to: { rotation: relative ? (v) => v + deg : deg }, ms, ease }], opts);

// animate(target, [{ to, ms, ease }, ...], opts)   Runs the steps one after the other.
//   ease: "linear" (default) | "in" | "out" | "inOut"
export const animate = (target, steps, opts) =>
  wrap((ctx) => {
    resolveTargets(ctx, target).forEach((n) => animateNode(ctx.s, n, steps));
  }, opts);

// addComponent(def, { side, to, name })
//   Adds a component. `to` is a target: the first match becomes the parent (default: the base, or the
//   last component if ADD_AFTER_LEAF). `name` renames this one component.
export const addComponent = (def, { side = DEFAULT_SIDE, to, name, ...opts } = {}) =>
  wrap((ctx) => {
    const parent = to ? resolveTargets(ctx, to)[0] ?? null : null;
    if (to && !parent) return;
    addNode(ctx.s, def, side, { parent, name });
  }, opts);

// removeComponent(target)   Retracts the target(s), then removes them. The chain behind a
//   removed component closes up.
export const removeComponent = (target, opts) =>
  wrap((ctx) => {
    resolveTargets(ctx, target).forEach((n) => setRetracting(ctx.s, n, true));
  }, opts);

// trigger(target, "event")   Runs the `event` actions of the target(s).
export const trigger = (target, event, opts) =>
  wrap((ctx) => {
    resolveTargets(ctx, target).forEach((n) => fireEvent(ctx.s, n, event, { source: ctx.self }));
  }, opts);

// act((ctx) => { ... }, opts)   Your own action. ctx = { s, self, event, source }.
export const act = (fn, opts) => wrap(fn, opts);

/* =====================================
   5. ENGINE
   node  : { id, def, name, parent, side, kids:{N,E,S,W}, retracting, hold, scales, props, goal }
           `side` is the side of the PARENT it hangs from. `scales` = extension per segment (0..1).
           `props` are the live animated values, `goal` the values they are heading to.
   store : { nodes, order, tracks, timers, balls, nextId }
===================================== */
const DEFAULT_PROPS = { width: 1, length: 1, rotation: 0, offset: 0, recoil: 0, opacity: 1 };

const makeNode = (id, def, parent = null, side = null, name = def.name) => ({
  id,
  def,
  name,
  parent,
  side,
  kids: { N: null, E: null, S: null, W: null },
  retracting: false,
  hold: 0,
  scales: def.shape.map(() => 0),
  props: { ...DEFAULT_PROPS, offset: def.offset ?? 0 },
  goal: { ...DEFAULT_PROPS, offset: def.offset ?? 0 },
});

const makeStore = (rootDef = BASE) => {
  const root = makeNode("base", rootDef);
  root.scales = rootDef.shape.map(() => 1);
  return { nodes: { base: root }, order: ["base"], tracks: [], timers: [], balls: [], nextId: 1 };
};

// All nodes, parents before children (base first).
const dfsNodes = (s) => {
  const out = [];
  const walk = (id) => {
    const n = s.nodes[id];
    out.push(n);
    SIDE_ORDER.forEach((sd) => n.kids[sd] && walk(n.kids[sd]));
  };
  walk("base");
  return out;
};

const depthOf = (s, n) => {
  let d = 0;
  for (let cur = n; cur.parent; cur = s.nodes[cur.parent]) d++;
  return d;
};

/* ---------------------------------
   Vectors
--------------------------------- */
const rotateVec = (v, deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) };
};
const rotateAbout = (c, deg, q) => {
  const r = rotateVec({ x: q.x - c.x, y: q.y - c.y }, deg);
  return { x: c.x + r.x, y: c.y + r.y };
};
const toRig = (t, lam, d) => {
  const l = d.x === 0 ? { x: 1, y: 0 } : { x: 0, y: 1 }; // Lateral axis.
  return { x: d.x * t + l.x * lam, y: d.y * t + l.y * lam };
};
const lateralOf = (p, d) => (d.x === 0 ? p.x : p.y);

/* ---------------------------------
   Layout: where every component is, in units, in the rig frame (origin = centre of the base).
   A component hangs off a face of its parent: it starts ATTACH_INSET inside that face, and its centre
   line passes through its parent's centroid (+ its own `offset` property).
   It is laid out un-rotated; `rotation` properties are applied afterwards (see worldOf), each one
   turning a component and everything hanging off it around its attach point.
--------------------------------- */
// Extension scales with the recoil applied (only segments with seg(..., { recoil }) slide back).
const effScales = (node) =>
  node.scales.map((v, i) => v * (1 - node.props.recoil * node.def.shape[i].recoil));

const shapeLength = (shape, scales) => shape.reduce((sum, g, i) => sum + g.length * scales[i], 0);

// A point of a component (rig frame, un-rotated) -> where it really is, after every rotation up the tree.
const worldOf = (byId, id, pt, angle = 0) => {
  let pos = pt;
  let ang = angle;
  for (let p = byId[id]; p; p = byId[p.parent]) {
    if (p.rot) {
      pos = rotateAbout(p.pivot, p.rot, pos);
      ang += p.rot;
    }
  }
  return { pos, angle: ang };
};

export const computeLayout = (s) => {
  const list = [];
  const byId = {};

  const place = (node, side, sigmaIn, lam, parentOriginal, depth) => {
    const { def, props } = node;
    const d = SIDES[side];
    const original = node.id === "base" ? BASE_WIDTH : parentOriginal * CHILD_WIDEST_FRAC;
    const widest = original * props.width;
    const lf = props.length;
    const sc = effScales(node);
    const length = shapeLength(def.shape, sc) * lf;
    const sigma = node.id === "base" ? -length / 2 : sigmaIn;

    // Area-weighted centroid along the length axis, and the widest segment.
    let acc = 0;
    let area = 0;
    let moment = 0;
    let maxFrac = 0;
    def.shape.forEach((g, i) => {
      const len = g.length * sc[i] * lf;
      const a = len * widest * g.width;
      moment += a * (sigma + acc + len / 2);
      area += a;
      acc += len;
      maxFrac = Math.max(maxFrac, g.width);
    });
    const tCentroid = area > 0 ? moment / area : sigma + length / 2;
    const centroid = toRig(tCentroid, lam, d);

    const halfW = (widest * maxFrac) / 2;
    const p1 = toRig(sigma, lam - halfW, d);
    const p2 = toRig(sigma + length, lam + halfW, d);
    const box = {
      minX: Math.min(p1.x, p2.x),
      maxX: Math.max(p1.x, p2.x),
      minY: Math.min(p1.y, p2.y),
      maxY: Math.max(p1.y, p2.y),
    };

    const pos = toRig(sigma, lam, d);
    const placement = {
      id: node.id,
      def,
      parent: node.parent,
      depth,
      pos, // Un-rotated attach point.
      angle: SIDE_ANGLE[side],
      widest,
      lf,
      scales: sc,
      opacity: props.opacity,
      d,
      sigma,
      lam,
      length,
      rot: props.rotation,
      pivot: node.id === "base" ? { x: 0, y: 0 } : pos,
      world: null,
    };
    list.push(placement);
    byId[node.id] = placement;

    SIDE_ORDER.forEach((sd) => {
      const kidId = node.kids[sd];
      if (!kidId) return;
      const kid = s.nodes[kidId];
      const ds = SIDES[sd];
      const face = ds.y > 0 ? box.maxY : ds.y < 0 ? -box.minY : ds.x > 0 ? box.maxX : -box.minX;
      const kidLam = lateralOf(centroid, ds) + kid.props.offset;
      place(kid, sd, face - ATTACH_INSET, kidLam, original, depth + 1);
    });
  };

  place(s.nodes.base, "S", 0, s.nodes.base.props.offset, BASE_WIDTH, 0);
  list.forEach((p) => {
    p.world = worldOf(byId, p.id, p.pos, p.angle); // Where it is drawn: { pos, angle }.
  });
  return { list, byId };
};

/* ---------------------------------
   Tweens. A track runs a list of steps on one node; each step moves some properties to values.
--------------------------------- */
const EASE = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => t * t * (3 - 2 * t),
};

const animateNode = (s, node, steps) => {
  // Resolve relative values against where the node is HEADING, so repeated calls compound.
  const goal = { ...node.goal };
  const resolved = steps.map((st) => {
    const to = {};
    Object.entries(st.to ?? {}).forEach(([k, v]) => {
      to[k] = typeof v === "function" ? v(goal[k], node) : v;
      goal[k] = to[k];
    });
    return { to, ms: st.ms ?? 0, ease: st.ease };
  });

  // The new track takes over the properties it touches from older tracks on the same node.
  const touched = new Set(resolved.flatMap((st) => Object.keys(st.to)));
  s.tracks.forEach((tr) => {
    if (tr.id !== node.id) return;
    tr.steps.forEach((st, i) => {
      if (i >= tr.i) touched.forEach((k) => delete st.to[k]);
    });
    if (tr.from) touched.forEach((k) => delete tr.from[k]);
  });

  node.goal = goal;
  s.tracks.push({ id: node.id, steps: resolved, i: 0, t: 0, from: null });
};

const isAnimating = (s, node, prop) =>
  s.tracks.some((tr) => tr.id === node.id && tr.steps.some((st, i) => i >= tr.i && prop in st.to));

const stepTracks = (s, dt) => {
  s.tracks.forEach((tr) => {
    const node = s.nodes[tr.id];
    if (!node) {
      tr.i = tr.steps.length;
      return;
    }
    let left = dt;
    while (tr.i < tr.steps.length) {
      const st = tr.steps[tr.i];
      if (!tr.from) {
        tr.from = {};
        Object.keys(st.to).forEach((k) => {
          tr.from[k] = node.props[k];
        });
      }
      if (tr.t + left < st.ms) {
        tr.t += left;
        const k = (EASE[st.ease] ?? EASE.linear)(tr.t / st.ms);
        Object.keys(st.to).forEach((p) => {
          node.props[p] = tr.from[p] + (st.to[p] - tr.from[p]) * k;
        });
        break;
      }
      left -= st.ms - tr.t;
      Object.keys(st.to).forEach((p) => {
        node.props[p] = st.to[p];
      });
      tr.i++;
      tr.t = 0;
      tr.from = null;
    }
  });
  s.tracks = s.tracks.filter((tr) => tr.i < tr.steps.length);
  return s.tracks.length > 0;
};

/* ---------------------------------
   Extending and retracting. Component by component (parents first), stage by stage.
   Retracting is the exact reverse (last stage first).
--------------------------------- */
const stagesOf = (shape) => [...new Set(shape.map((g) => g.stage))].sort((a, b) => a - b);
const indicesOfStage = (shape, st) => shape.map((g, i) => (g.stage === st ? i : -1)).filter((i) => i >= 0);

// Grows the next unfinished stage of the next unfinished component. Returns true if it grew
// (or is waiting for a component's `extendDelay`).
const growNext = (s, dt) => {
  for (const n of dfsNodes(s)) {
    if (n.id === "base" || n.retracting) continue;
    if (n.hold > 0) return true;
    const shape = n.def.shape;
    for (const st of stagesOf(shape)) {
      const idx = indicesOfStage(shape, st);
      if (idx.some((i) => n.scales[i] < 1)) {
        idx.forEach((i) => {
          n.scales[i] = Math.min(1, n.scales[i] + dt / EXTEND_STAGE_MS);
        });
        return true;
      }
    }
  }
  return false;
};

const shrinkNode = (n, dt) => {
  const shape = n.def.shape;
  for (const st of stagesOf(shape).reverse()) {
    const idx = indicesOfStage(shape, st);
    if (idx.some((i) => n.scales[i] > 0)) {
      idx.forEach((i) => {
        n.scales[i] = Math.max(0, n.scales[i] - dt / EXTEND_STAGE_MS);
      });
      return true;
    }
  }
  return false;
};

// Removes a node. The chain that hung off its own side closes up onto its parent.
const removeNode = (s, n) => {
  const parent = s.nodes[n.parent];
  const chainId = n.kids[n.side] ?? null;
  if (parent) parent.kids[n.side] = chainId;
  if (chainId) s.nodes[chainId].parent = n.parent;
  s.tracks = s.tracks.filter((tr) => tr.id !== n.id);
  s.order = s.order.filter((id) => id !== n.id);
  delete s.nodes[n.id];
};

// Starts (or reverses) a retraction. Components hanging off the other sides go with it; the chain on
// its own side stays and closes up.
const setRetracting = (s, node, flag) => {
  if (node.id === "base" || node.retracting === flag) return;
  node.retracting = flag;
  fireEvent(s, node, flag ? "remove" : "add");
  SIDE_ORDER.forEach((sd) => {
    if (sd !== node.side && node.kids[sd]) setRetracting(s, s.nodes[node.kids[sd]], flag);
  });
};

/* ---------------------------------
   Events
--------------------------------- */
const fireEvent = (s, node, event, extra = {}) => {
  const list = node.def.events?.[event];
  if (!list || !list.length) return;
  const ctx = { s, self: node, event, ...extra };
  list.forEach((action) => action(ctx));
};

/* ---------------------------------
   Adding
--------------------------------- */
// The component a new one of `def` hangs off, on `side`. Returns null if there is no room.
const findParent = (s, def, side, start) => {
  const slotOk = (n) => n.id === "base" || side !== OPPOSITE[n.side]; // That face holds its own parent.
  const able = (n) => n.def.canHaveChildren && !n.retracting && slotOk(n);

  let parent = s.nodes.base;
  if (start) {
    if (!able(start)) return null;
    parent = start;
  } else if (ADD_AFTER_LEAF) {
    for (let i = s.order.length - 1; i >= 0; i--) {
      const n = s.nodes[s.order[i]];
      if (able(n)) {
        parent = n;
        break;
      }
    }
  }
  if (def.canHaveChildren) return parent;

  // A leaf goes at the very end of the chain on that side.
  let cur = parent;
  for (;;) {
    const kidId = cur.kids[side];
    if (!kidId) return cur;
    const kid = s.nodes[kidId];
    if (!kid.def.canHaveChildren) return null; // The end is already taken by a leaf.
    cur = kid;
  }
};

// Adds a component on `side` of its parent. It grows out of the parent and, if it can have children,
// takes over the chain that was already on that side, pushing it outwards. NOTHING widens by itself:
// put widen(...) in the component's `add` event if you want that.
const addNode = (s, def, side, { parent: start = null, name } = {}) => {
  const parent = findParent(s, def, side, start);
  if (!parent) return null;

  const id = `c${s.nextId++}`;
  const node = makeNode(id, def, parent.id, side, name ?? def.name);
  if (def.canHaveChildren) {
    const oldId = parent.kids[side];
    if (oldId) {
      node.kids[side] = oldId;
      s.nodes[oldId].parent = id;
    }
  }
  parent.kids[side] = id;
  node.hold = def.extendDelay ?? 0;
  s.nodes[id] = node;
  s.order.push(id);
  fireEvent(s, node, "add");
  return node;
};

/* ---------------------------------
   Frame step
--------------------------------- */
const advance = (s, dt) => {
  let busy = false;

  // Delayed actions.
  if (s.timers.length) {
    s.timers.forEach((t) => {
      t.left -= dt;
    });
    const due = s.timers.filter((t) => t.left <= 0);
    s.timers = s.timers.filter((t) => t.left > 0);
    due.forEach((t) => t.fn());
    if (s.timers.length) busy = true;
  }

  // Extension delays.
  Object.values(s.nodes).forEach((n) => {
    if (n.hold > 0) n.hold = Math.max(0, n.hold - dt);
  });

  // Animated properties.
  if (stepTracks(s, dt)) busy = true;

  // Retracting components shrink (reverse of extending); emptied ones are removed, deepest first.
  const retracting = Object.values(s.nodes).filter((n) => n.retracting);
  retracting.forEach((n) => {
    if (shrinkNode(n, dt)) busy = true;
  });
  retracting
    .filter((n) => n.scales.every((v) => v <= 0))
    .sort((a, b) => depthOf(s, b) - depthOf(s, a))
    .forEach((n) => {
      const others = SIDE_ORDER.some((sd) => sd !== n.side && n.kids[sd]);
      if (s.nodes[n.id] && !others) removeNode(s, n);
    });
  if (Object.values(s.nodes).some((n) => n.retracting)) busy = true;

  if (growNext(s, dt)) busy = true;

  // Balls fly in a straight line until they reach their range.
  s.balls.forEach((b) => {
    const step = (b.speed * dt) / 1000;
    b.x += b.dx * step;
    b.y += b.dy * step;
    b.travelled += step;
  });
  s.balls = s.balls.filter((b) => b.travelled < b.range);
  if (s.balls.length) busy = true;

  return busy;
};

/* ---------------------------------
   Hook
   const { state, add, remove, toggle, isActive, fire, reload } = useRigAnimation();
--------------------------------- */
export const useRigAnimation = () => {
  const store = useRef(null);
  if (!store.current) store.current = makeStore();

  const [, setFrame] = useState(0);
  const raf = useRef(0);
  const last = useRef(0);

  const run = useCallback(() => {
    if (raf.current) return;
    last.current = performance.now();
    const loop = (now) => {
      const dt = Math.min(64, now - last.current);
      last.current = now;
      const busy = advance(store.current, dt);
      setFrame((f) => f + 1);
      raf.current = busy ? requestAnimationFrame(loop) : 0;
    };
    raf.current = requestAnimationFrame(loop);
  }, []);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const findByDef = (def, mustBeActive = false) =>
    Object.values(store.current.nodes).find(
      (n) => n.def === def && n.id !== "base" && (!mustBeActive || !n.retracting)
    );

  // add(def, side, { to: "name", name: "newName" })
  const add = useCallback(
    (def, side = DEFAULT_SIDE, { to, name } = {}) => {
      const s = store.current;
      const parent = to ? Object.values(s.nodes).find((n) => n.name === to) ?? null : null;
      if (to && !parent) return null;
      const node = addNode(s, def, side, { parent, name });
      run();
      return node;
    },
    [run]
  );

  // remove(def): retracts the most recently added component made from `def`.
  const remove = useCallback(
    (def) => {
      const s = store.current;
      const node = [...s.order].reverse().map((id) => s.nodes[id]).find((n) => n.def === def && !n.retracting);
      if (node) setRetracting(s, node, true);
      run();
    },
    [run]
  );

  // toggle(def, side): none yet -> add it; out -> retract it; retracting -> extend it again.
  const toggle = useCallback(
    (def, side = DEFAULT_SIDE) => {
      const s = store.current;
      const node = findByDef(def);
      if (!node) addNode(s, def, side);
      else setRetracting(s, node, !node.retracting);
      run();
    },
    [run]
  );

  const isActive = (def) => !!findByDef(def, true);

  // fire(aimDeg): every component with a projectile that is fully out and not recoiling shoots a ball
  // from its tip, in the direction it points, then its `shoot` event runs.
  const fire = useCallback(
    (aimDeg) => {
      const s = store.current;
      const layout = computeLayout(s);
      const rigDeg = aimDeg - IMAGE_FACING_DEG; // The rig's rotation, as drawn.
      let shot = false;

      Object.values(s.nodes).forEach((n) => {
        const pj = n.def.projectile;
        if (!pj || n.retracting || !n.scales.every((v) => v >= 0.999) || isAnimating(s, n, "recoil")) return;

        const p = layout.byId[n.id];
        const tip = worldOf(layout.byId, n.id, toRig(p.sigma + p.length, p.lam, p.d));
        const dir = rotateVec(rotateVec(p.d, tip.angle), rigDeg);
        const start = rotateVec(tip.pos, rigDeg);
        const ball = {
          id: s.nextId++,
          x: start.x,
          y: start.y,
          dx: dir.x,
          dy: dir.y,
          travelled: 0,
          speed: pj.speed ?? PROJECTILE.speed,
          range: pj.range ?? PROJECTILE.range,
          size: pj.size ?? PROJECTILE.size,
          material: pj.material ?? PROJECTILE.material,
        };
        s.balls.push(ball);
        fireEvent(s, n, "shoot", { ball });
        shot = true;
      });

      if (shot) run();
    },
    [run]
  );

  // reload(): the `reload` event runs on every component.
  const reload = useCallback(() => {
    const s = store.current;
    Object.values(s.nodes).forEach((n) => {
      if (!n.retracting) fireEvent(s, n, "reload");
    });
    run();
  }, [run]);

  return { state: store.current, add, remove, toggle, isActive, fire, reload };
};

/* =====================================
   6. RENDERING
   Every rig component receives:
     stage -> { bodyW, bodyH, focal:{x,y}, unit, level, rig, layout }
   `layout` holds every component's position in units (see computeLayout).
===================================== */

// Places a shape by its centre.
const Part = ({ x, y, w, h, z, opacity = 1, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      transform: "translate(-50%, -50%)",
      zIndex: z,
      opacity,
      pointerEvents: "none",
    }}
  >
    {children}
  </div>
);

// Draws a shape at (x, y) px, turned by `angle`: its segments are stacked outwards from there,
// centred on the line through that point. `scales` is the per-segment extension (0..1).
// A growing segment is a full-size rigid rounded rectangle that slides out through a clip window, so
// its corners keep their radius at every extension. Earlier segments are drawn above later ones, so a
// tucked back end is hidden under them.
const Shape = ({ shape, scales, x = 0, y = 0, angle = 0, widest, lf = 1, unit, z, opacity = 1 }) => {
  let off = 0;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 0,
        height: 0,
        transform: `rotate(${angle}deg)`,
        zIndex: z,
        opacity,
        pointerEvents: "none",
      }}
    >
      {shape.map((g, i) => {
        const s = scales ? scales[i] : 1;
        const len = g.length * unit * lf;
        const tuck = g.tuck * unit;
        const visible = len * s; // How far the segment currently reaches past its start.
        const top = off;
        off += visible;
        if (visible < 0.5) return null;

        const w = widest * g.width;
        const radius = Math.min(g.radius * unit, w / 2, (len + tuck) / 2);

        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 0,
              top: top - tuck,
              width: w,
              height: visible + tuck,
              transform: "translateX(-50%)",
              overflow: "hidden",
              zIndex: shape.length - i,
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 0,
                top: -(len - visible),
                width: "100%",
                height: len + tuck,
                borderRadius: radius,
                ...materialStyle(MATERIALS[g.material], unit),
              }}
            />
          </div>
        );
      })}
    </div>
  );
};

// ROOT COMPONENT: the base shape + circles + janzen.
const GunnerBase = ({ stage }) => {
  const { unit, level, layout } = stage;
  const { baseCircle, janzen, halo } = LAYOUT;
  const px = (u) => u * unit;
  const p = layout.byId.base;
  const discMaterial = MATERIALS[DISC_MATERIAL];

  return (
    <>
      <Shape
        shape={p.def.shape}
        scales={p.scales}
        x={px(p.world.pos.x)}
        y={px(p.world.pos.y)}
        angle={p.world.angle}
        widest={px(p.widest)}
        lf={p.lf}
        unit={unit}
        z={Z.hull}
        opacity={p.opacity}
      />

      <Part
        x={px(baseCircle.offset.x)}
        y={px(baseCircle.offset.y)}
        w={px(baseCircle.size)}
        h={px(baseCircle.size)}
        z={Z.baseCircle}
      >
        <div style={{ width: "100%", height: "100%", borderRadius: "50%", ...materialStyle(discMaterial, unit) }} />
      </Part>

      <Part x={px(janzen.offset.x)} y={px(janzen.offset.y)} w={px(janzen.size)} h={px(janzen.size)} z={Z.janzen}>
        <img
          src={JANZEN_IMAGES[level - 1]}
          alt=""
          aria-hidden="true"
          draggable={false}
          style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
        />
      </Part>

      <Part x={px(halo.offset.x)} y={px(halo.offset.y)} w={px(halo.size)} h={px(halo.size)} z={Z.halo} opacity={HALO_OPACITY}>
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "50%",
            backgroundColor: HALO_FILL,
            border: `1px solid ${discMaterial.edge}`,
            boxSizing: "border-box",
          }}
        />
      </Part>
    </>
  );
};

// TREE: every component hanging off the base, each drawn below its parent.
const GunnerTree = ({ stage }) => {
  const { unit, layout } = stage;
  return layout.list
    .filter((p) => p.id !== "base")
    .map((p) => (
      <Shape
        key={p.id}
        shape={p.def.shape}
        scales={p.scales}
        x={p.world.pos.x * unit}
        y={p.world.pos.y * unit}
        angle={p.world.angle}
        widest={p.widest * unit}
        lf={p.lf}
        unit={unit}
        z={Z.hull - p.depth}
        opacity={p.opacity}
      />
    ));
};

// Body components drawn inside the rotating rig, in order. Add future ones here.
export const RIG_COMPONENTS = [GunnerBase, GunnerTree];

// Everything that turns with the base shares one rotating origin at the focal point.
export const Rig = ({ stage, rotationDeg, children }) => (
  <div
    style={{
      position: "absolute",
      left: stage.focal.x,
      top: stage.focal.y,
      width: 0,
      height: 0,
      transform: `rotate(${rotationDeg}deg)`,
      zIndex: 1,
      pointerEvents: "none",
    }}
  >
    {children}
  </div>
);

// Balls in flight. They are NOT part of the rig: once fired they keep their own direction.
export const GunnerBalls = ({ stage, origin }) => {
  const { unit, focal, rig } = stage;
  return rig.balls.map((b) => (
    <div
      key={b.id}
      style={{
        position: "absolute",
        // Render in the game container rather than inside the clipped body.
        left: origin.x + focal.x + b.x * unit,
        top: origin.y + focal.y + b.y * unit,
        width: b.size * unit,
        height: b.size * unit,
        transform: "translate(-50%, -50%)",
        borderRadius: "50%",
        zIndex: Z.ball,
        pointerEvents: "none",
        ...materialStyle(MATERIALS[b.material], unit),
      }}
    />
  ));
};