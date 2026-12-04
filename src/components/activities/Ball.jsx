import { useEffect, useRef, useState } from "react";
import soccerImage from "../../assets/activities/ball/soccer.png";
import bowlingImage from "../../assets/activities/ball/bowling.png";
import volleyImage from "../../assets/activities/ball/volley.png";
import beachImage from "../../assets/activities/ball/beach.png";
import eightImage from "../../assets/activities/ball/eight.png";
import paperImage from "../../assets/activities/ball/paper.png";
import pinImage from "../../assets/activities/ball/pin.png";
import bouncyImage from "../../assets/activities/ball/bouncy.png";
import baseImage from "../../assets/activities/ball/base.png";
import janzenImage from "../../assets/activities/ball/janzen.png";
import fatzenImage from "../../assets/activities/ball/fatzen.png";

/* =====================================
   GLOBAL PHYSICS SETTINGS
===================================== */

const GLOBAL = {
  releaseDamping: 0.25,
  frameMs: 16.6667,
  stopThreshold: 0.015,
  mobileScale: 2 / 3,
  mobileTimeScale: 1.5, // how much faster the simulation runs on mobile (1 = same as desktop)
  maxFrameSteps: 5,     // longest time step (in 60fps frames) simulated per animation frame
  collisionPasses: 3,   // collision resolution passes per sub-step (helps with piles of balls)
  restThreshold: 0.5,   // impacts slower than this don't bounce (stops jitter when balls rest on each other)
  pointerDecay: 0.8,    // per-frame decay of the held ball's velocity when the pointer stops moving
  spawnKick: 6,         // max random starting horizontal speed when several balls spawn together
};

/* =====================================
   BALL TYPES
   count = how many balls spawn when this type is picked (defaults to 1)
===================================== */

const BALL_TYPES = [
  { name: "Soccer",     image: soccerImage,  size: 120, spawnWeight: 10, count: 1, weight: 1,    gravity: 0.5,  airFriction: 0.995,  groundFriction: 0.96,   bounce: 0.75, spin: 0.5,  wallBounce: 0.75 },
  { name: "Bowling",    image: bowlingImage, size: 120, spawnWeight: 10, count: 1, weight: 4,    gravity: 0.9,  airFriction: 0.999,  groundFriction: 0.9999, bounce: 0.6,  spin: 0.7,  wallBounce: 0.6 },
  { name: "Volley",     image: volleyImage,  size: 120, spawnWeight: 10, count: 1, weight: 0.8,  gravity: 0.5,  airFriction: 0.995,  groundFriction: 0.96,   bounce: 0.8,  spin: 0.5,  wallBounce: 0.8 },
  { name: "Beach",      image: beachImage,   size: 240, spawnWeight: 10, count: 1, weight: 0.1,  gravity: 0.25, airFriction: 0.995,  groundFriction: 0.92,   bounce: 0.7,  spin: 0.5,  wallBounce: 0.7 },
  { name: "Eight",      image: eightImage,   size: 90,  spawnWeight: 10, count: 1, weight: 0.5,  gravity: 0.5,  airFriction: 0.995,  groundFriction: 0.995,  bounce: 0.5,  spin: 1.0,  wallBounce: 0.7 },
  { name: "Pin",        image: pinImage,     size: 80,  spawnWeight: 10, count: 3, weight: 1,    gravity: 0.5,  airFriction: 0.9999, groundFriction: 0.9999, bounce: 0.7,  spin: 0,    wallBounce: 0.7 },
  { name: "Bouncy",     image: bouncyImage,  size: 160, spawnWeight: 10, count: 1, weight: 0.8,  gravity: 0.5,  airFriction: 0.995,  groundFriction: 0.92,   bounce: 0.95, spin: 0.5,  wallBounce: 0.95 },
  { name: "Base",       image: baseImage,    size: 100, spawnWeight: 10, count: 1, weight: 0.8,  gravity: 0.4,  airFriction: 0.999,  groundFriction: 0.95,   bounce: 0.6,  spin: 0.5,  wallBounce: 0.9 },
  { name: "Paper",      image: paperImage,   size: 100, spawnWeight: 5,  count: 1, weight: 0.5,  gravity: 0.5,  airFriction: 0.995,  groundFriction: 0.5,    bounce: 0.1,  spin: 0.8,  wallBounce: 0.1 },
  { name: "Janzen",     image: janzenImage,  size: 180, spawnWeight: 5,  count: 1, weight: 1.0,  gravity: 0.35, airFriction: 0.999,  groundFriction: 0.95,   bounce: 0.6,  spin: 0.25, wallBounce: 0.9 },
  { name: "Fat Janzen", image: fatzenImage,  size: 120, spawnWeight: 1,  count: 1, weight: 1.0,  gravity: 0.5,  airFriction: 0.995,  groundFriction: 0.95,   bounce: 0.6,  spin: 0.2,  wallBounce: 0.6 },
];

/* =====================================
   WEIGHTED RANDOM SELECTION
===================================== */

const getRandomBall = () => {
  const totalWeight = BALL_TYPES.reduce(
    (total, ball) => total + Math.max(0, ball.spawnWeight),
    0
  );

  if (totalWeight <= 0) {
    throw new Error("At least one ball must have a spawnWeight above 0.");
  }

  let random = Math.random() * totalWeight;

  for (const ball of BALL_TYPES) {
    random -= Math.max(0, ball.spawnWeight);

    if (random < 0) {
      return ball;
    }
  }

  return BALL_TYPES[BALL_TYPES.length - 1];
};

/* =====================================
   BODY CREATION
===================================== */

const createBodies = (settings, scale) => {
  const count = Math.max(1, Math.floor(settings.count ?? 1));
  const size = settings.size * scale;

  return Array.from({ length: count }, (_, i) => {
    // Spread multiple balls out side by side so they don't start on top of each other
    const spread = (i - (count - 1) / 2) * size * 1.2;

    return {
      id: i,
      settings,
      x: window.innerWidth / 2 - size / 2 + spread,
      y: window.innerHeight / 2 - size / 2,
      // Small random kick so multiple balls don't move in lockstep
      vx: count > 1 ? (Math.random() - 0.5) * GLOBAL.spawnKick : 0,
      vy: 0,
      rotation: 0,
      rotationSpeed: 0.8 + Math.random() * 0.4,
    };
  });
};

/* =====================================
   RANDOM BALL COMPONENT
   One component owns every ball so they can collide with each other.
===================================== */

export const Ball = ({ mobileMode }) => {
  const [settings] = useState(() => getRandomBall());

  const scale = mobileMode ? GLOBAL.mobileScale : 1;
  const timeScale = mobileMode ? GLOBAL.mobileTimeScale : 1;

  const bodies = useRef(null);
  if (bodies.current === null) {
    bodies.current = createBodies(settings, scale);
  }

  const sizeOf = (b) => b.settings.size * scale;
  const massOf = (b) => Math.max(b.settings.weight, 0.01);

  // Drag state lives in refs so the physics loop and document listeners never see stale values
  const dragId = useRef(null);
  const offset = useRef({ x: 0, y: 0 });
  const pointer = useRef({ x: 0, y: 0, vx: 0, vy: 0, t: 0 });
  const pointerType = useRef(null);

  const [draggingId, setDraggingId] = useState(null); // only used for the cursor style
  const [, setTick] = useState(0);                    // forces a re-render each frame

  /* =====================================
     POINTER HELPERS
  ===================================== */

  const getCoords = (e) => {
    if (e.touches?.length) {
      return {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }

    return {
      x: e.clientX,
      y: e.clientY,
    };
  };

  /* =====================================
     DRAG HANDLERS
  ===================================== */

  const handleDown = (e, body) => {
    const { x, y } = getCoords(e);

    pointerType.current = e.touches ? "touch" : "mouse";
    dragId.current = body.id;

    offset.current = {
      x: x - body.x,
      y: y - body.y,
    };

    body.vx = 0;
    body.vy = 0;

    pointer.current = {
      x,
      y,
      vx: 0,
      vy: 0,
      t: performance.now(),
    };

    setDraggingId(body.id);

    e.preventDefault();
  };

  const handleMove = (e) => {
    if (dragId.current === null) return;
    if (pointerType.current === "mouse" && e.buttons === 0) return;

    const body = bodies.current[dragId.current];
    const { x, y } = getCoords(e);
    const now = performance.now();

    const dx = x - pointer.current.x;
    const dy = y - pointer.current.y;
    const dt = Math.max(now - pointer.current.t, 1);

    const vx = (dx / dt) * GLOBAL.frameMs;
    const vy = (dy / dt) * GLOBAL.frameMs;

    pointer.current = {
      x,
      y,
      vx: pointer.current.vx * 0.3 + vx * 0.7,
      vy: pointer.current.vy * 0.3 + vy * 0.7,
      t: now,
    };

    body.x = x - offset.current.x;
    body.y = y - offset.current.y;

    e.preventDefault();
  };

  const handleUp = () => {
    if (dragId.current === null) return;

    const body = bodies.current[dragId.current];

    body.vx = pointer.current.vx * GLOBAL.releaseDamping;
    body.vy = pointer.current.vy * GLOBAL.releaseDamping;

    dragId.current = null;
    pointerType.current = null;
    setDraggingId(null);
  };

  /* =====================================
     PHYSICS LOOP
  ===================================== */

  useEffect(() => {
    let raf;
    let lastTime = null;

    // Move one ball by one sub-step (walls, floor, friction)
    const integrate = (b, dt) => {
      const { gravity, airFriction, groundFriction, bounce, wallBounce } = b.settings;
      const size = sizeOf(b);
      const mass = massOf(b);
      const floor = window.innerHeight - size;
      const right = window.innerWidth - size;

      // Gravity
      b.vy += gravity * dt;

      // Movement
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Floor collision
      if (b.y >= floor) {
        b.y = floor;

        b.vy *= -bounce;
        b.vx *= Math.pow(groundFriction, dt);

        if (Math.abs(b.vy) < GLOBAL.stopThreshold) {
          b.vy = 0;
        }
      }

      // Ceiling collision
      else if (b.y <= 0) {
        b.y = 0;
        b.vy *= -wallBounce;
      }

      // Wall collisions
      if (b.x <= 0) {
        b.x = 0;
        b.vx *= -wallBounce;
      } else if (b.x >= right) {
        b.x = right;
        b.vx *= -wallBounce;
      }

      // Air friction
      const air = Math.pow(airFriction, dt);
      b.vx *= air;
      b.vy *= air;

      // Mass-dependent damping
      const damping = Math.pow(1 / (1 + (mass - 1) * 0.001), dt);

      b.vx *= damping;
      b.vy *= damping;

      // Stop tiny remaining movement
      if (Math.abs(b.vx) < GLOBAL.stopThreshold) {
        b.vx = 0;
      }

      if (Math.abs(b.vy) < GLOBAL.stopThreshold) {
        b.vy = 0;
      }
    };

    // Resolve overlaps and bounce every pair of balls apart
    const collide = () => {
      const list = bodies.current;

      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];

          const ra = sizeOf(a) / 2;
          const rb = sizeOf(b) / 2;

          const dx = b.x + rb - (a.x + ra);
          const dy = b.y + rb - (a.y + ra);
          const minDist = ra + rb;

          const distSq = dx * dx + dy * dy;
          if (distSq >= minDist * minDist) continue;

          // Normal pointing from a to b (pick an arbitrary one if the centres coincide)
          const dist = Math.sqrt(distSq);
          const nx = dist > 0.0001 ? dx / dist : 1;
          const ny = dist > 0.0001 ? dy / dist : 0;
          const overlap = minDist - dist;

          // A ball being held acts as immovable, so it can shove the others around
          const invA = dragId.current === a.id ? 0 : 1 / massOf(a);
          const invB = dragId.current === b.id ? 0 : 1 / massOf(b);
          const invSum = invA + invB;
          if (invSum === 0) continue;

          // Push the balls apart, the lighter one moving further
          a.x -= nx * overlap * (invA / invSum);
          a.y -= ny * overlap * (invA / invSum);
          b.x += nx * overlap * (invB / invSum);
          b.y += ny * overlap * (invB / invSum);

          // Relative speed along the collision normal (negative = approaching)
          const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rvn > 0) continue;

          // Slow touches don't bounce, so resting balls stay still
          const restitution =
            rvn > -GLOBAL.restThreshold
              ? 0
              : (a.settings.bounce + b.settings.bounce) / 2;

          const impulse = (-(1 + restitution) * rvn) / invSum;

          a.vx -= impulse * invA * nx;
          a.vy -= impulse * invA * ny;
          b.vx += impulse * invB * nx;
          b.vy += impulse * invB * ny;

          // Glancing hits give both balls a little spin
          const tx = -ny;
          const ty = nx;
          const rvt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
          a.rotation -= rvt * 0.5 * a.settings.spin;
          b.rotation += rvt * 0.5 * b.settings.spin;
        }
      }
    };

    // Keep every free ball inside the viewport after collisions pushed it around
    const clampToScreen = (b) => {
      const size = sizeOf(b);
      b.x = Math.min(Math.max(b.x, 0), Math.max(window.innerWidth - size, 0));
      b.y = Math.min(Math.max(b.y, 0), Math.max(window.innerHeight - size, 0));
    };

    const animate = (time) => {
      // Time step in "60fps frames", so the speed doesn't depend on the device's frame rate
      const elapsed = lastTime == null ? GLOBAL.frameMs : time - lastTime;
      lastTime = time;

      const totalDt = Math.min(elapsed / GLOBAL.frameMs, GLOBAL.maxFrameSteps) * timeScale;

      // The held ball's velocity decays when the pointer stops moving
      if (dragId.current !== null) {
        const decay = Math.pow(GLOBAL.pointerDecay, totalDt);
        pointer.current.vx *= decay;
        pointer.current.vy *= decay;
      }

      // Split into sub-steps of at most one frame so fast balls can't tunnel through each other
      const steps = Math.max(1, Math.ceil(totalDt));
      const dt = totalDt / steps;

      for (let s = 0; s < steps; s++) {
        for (const b of bodies.current) {
          if (dragId.current === b.id) {
            // Held ball follows the pointer; its velocity lets it hit others with real force
            b.vx = pointer.current.vx * GLOBAL.releaseDamping;
            b.vy = pointer.current.vy * GLOBAL.releaseDamping;
            continue;
          }

          integrate(b, dt);
          b.rotation += b.vx * dt * b.settings.spin * b.rotationSpeed;
        }

        for (let p = 0; p < GLOBAL.collisionPasses; p++) {
          collide();
        }

        for (const b of bodies.current) {
          if (dragId.current !== b.id) clampToScreen(b);
        }
      }

      setTick((t) => t + 1);
      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(raf);
  }, [timeScale, scale]);

  /* =====================================
     MOUSE CAPTURE
  ===================================== */

  useEffect(() => {
    const move = (e) => {
      if (pointerType.current === "mouse") handleMove(e);
    };

    const up = () => {
      if (pointerType.current === "mouse") handleUp();
    };

    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);

    return () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
    };
    // handleMove / handleUp only touch refs, so they never go stale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* =====================================
     RENDER
  ===================================== */

  return (
    <>
      {bodies.current.map((b) => {
        const size = sizeOf(b);
        const isDragging = draggingId === b.id;

        return (
          <div
            key={b.id}
            onMouseDown={(e) => handleDown(e, b)}
            onTouchStart={(e) => handleDown(e, b)}
            onTouchMove={handleMove}
            onTouchEnd={handleUp}
            onTouchCancel={handleUp}
            style={{
              position: "fixed",
              left: b.x,
              top: b.y,
              width: size,
              height: size,

              cursor: isDragging ? "grabbing" : "grab",
              touchAction: "none",
              userSelect: "none",

              zIndex: 1000,
            }}
          >
            <img
              src={b.settings.image}
              alt={b.settings.name}
              draggable={false}
              style={{
                position: "absolute",
                width: size * 3,
                height: size * 3,
                left: -size,
                top: -size,

                objectFit: "contain",
                pointerEvents: "none",

                transform: `rotate(${b.rotation}deg)`,
                transformOrigin: "center",
              }}
            />
          </div>
        );
      })}
    </>
  );
};