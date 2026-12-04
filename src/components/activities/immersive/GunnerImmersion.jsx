/* =====================================================================
   GUNNER / GAMEPLAY
   The Immersion screen: score, controls, and one button per upgrade.
   The rig itself is in ./player.jsx. Upgrades (and their buttons) are defined in ./upgrades.js.
===================================================================== */
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Immersion } from "./Immersion";

import icon_cross_light from "../../../assets/activities/symbols/cross_light.png";
import icon_cross_dark from "../../../assets/activities/symbols/cross_dark.png";

import {
  DEFAULT_SIDE,
  GunnerBalls,
  IMAGE_FACING_DEG,
  MAX_LEVEL,
  RIG_COMPONENTS,
  Rig,
  SIDE_ORDER,
  UPGRADES,
  Z,
  computeLayout,
  useRigAnimation,
} from "./gunner/Player";
import "./gunner/Upgrade"; // Defining the components fills UPGRADES.

const THEME_ICONS = {
  light: { cross: icon_cross_light },
  dark: { cross: icon_cross_dark },
};

/* =====================================
   SETTINGS: SCREEN, PANELS AND CONTROLS
===================================== */
const FONT_FAMILY = "'Courier New', Courier, monospace";
const GAP = 6; // Fixed distance between the rectangles in every view.
// The score rectangle and the buttons share this height.
const ROW_H_MOBILE = 55;
const ROW_H_DESKTOP = 50;
const TEXT_PX_MOBILE = 21.76; // 1.36rem: SCORE text (mobile).
const TEXT_PX_DESKTOP = 25.6; // 1.6rem: the same on desktop.
const MONO_CHAR_EM = 0.6; // Courier New is approximately 0.6em wide per character.
const LABEL_FONT_SCALE = 1.13; // Button label text is this much bigger than the base fitted size.
const LABEL_OFFSET_PX = 3; // Button label text sits this many px lower.
const RELOAD_KEY = "r";

/* =====================================
   SETTINGS: FOCAL POINT AND SCALE
===================================== */
// Focal point inside the body container, as a fraction of its width / height.
// (0, 0) = top-left corner, (0.5, 0.5) = centre, (1, 1) = bottom-right corner.
// This is the centre of the base.
const FOCAL_X = 0.5;
const FOCAL_Y = 0.5;

// 1 "unit" (in px) = JANZEN_SIZE_FRAC x the body container's SMALLER side x the scale factor.
// Every size and offset in the player is written in units, so the scale button resizes the whole rig.
const JANZEN_SIZE_FRAC = 0.07;
const SCALE_FACTORS = [0.5, 0.75, 1, 1.5, 2]; // The scale button cycles through these.
const DEFAULT_SCALE_INDEX = 2; // -> factor 1.

const useWindowSize = () => {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return size;
};

// Screen angle (degrees) from the focal point to a pointer event, or null if it is exactly on it.
const aimAngleDeg = (el, e) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cx = r.left + el.clientLeft + FOCAL_X * el.clientWidth;
  const cy = r.top + el.clientTop + FOCAL_Y * el.clientHeight;
  const dx = e.clientX - cx;
  const dy = e.clientY - cy;
  if (dx === 0 && dy === 0) return null;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
};

// Stack of control buttons in the top-left corner of the body container.
const ControlButton = ({ label, title, onClick, disabled, rowH }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={title}
    title={title}
    style={{
      height: rowH * 0.7,
      padding: "0 0.7rem",
      boxSizing: "border-box",
      fontFamily: FONT_FAMILY,
      fontWeight: 700,
      fontSize: 13,
      borderRadius: "8px",
      border: "1px solid var(--colour-5)",
      backgroundColor: "var(--colour-1)",
      color: "var(--colour-7)",
      cursor: disabled ? "default" : "pointer",
      opacity: disabled ? 0.55 : 1,
      boxShadow: "0 3px 10px rgba(0, 0, 0, 0.22)",
      whiteSpace: "nowrap",
    }}
  >
    {label}
  </button>
);

// Clicks on the buttons must not fire the gun, so they stop here.
const ControlStack = ({ children }) => (
  <div
    onPointerDown={(e) => e.stopPropagation()}
    style={{
      position: "absolute",
      top: GAP,
      left: GAP,
      zIndex: Z.ui,
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: GAP,
    }}
  >
    {children}
  </div>
);

/* =====================================
   CHICKEN IMMERSION
===================================== */
export const GunnerImmersion = ({ mobileMode, darkMode, leaveActivities }) => {
  // On mobile the rectangles nearly fill the whole area: only a GAP-sized margin
  // (the same as the space between the buttons in the top right).
  const outerContainer = {
    position: "relative",
    width: "100%",
    height: "100vh",
    boxSizing: "border-box",
    padding: mobileMode ? GAP : "2rem",
    fontFamily: FONT_FAMILY,
  };

  return (
    <Immersion mobileMode={mobileMode} darkMode={darkMode} leaveActivities={leaveActivities}>
      <div style={outerContainer}>
        <GunnerGame mobileMode={mobileMode} darkMode={darkMode} leaveActivities={leaveActivities} />
      </div>
    </Immersion>
  );
};

/* =====================================
   CHICKEN GAME SCREEN
===================================== */
const GunnerGame = ({ mobileMode, darkMode, leaveActivities }) => {
  const icons = darkMode ? THEME_ICONS.dark : THEME_ICONS.light;
  const renderIcon = (src, scale = 1) => (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{
        display: "block",
        width: `${scale * 100}%`,
        height: `${scale * 100}%`,
        objectFit: "contain",
        pointerEvents: "none",
      }}
    />
  );

  // Replace this with your real game state.
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1); // Janzen level: 1..MAX_LEVEL.
  const [scaleIndex, setScaleIndex] = useState(DEFAULT_SCALE_INDEX);
  const [side, setSide] = useState(DEFAULT_SIDE); // Side of the parent new components go on.
  const [aimDeg, setAimDeg] = useState(IMAGE_FACING_DEG); // Screen angle towards the cursor.
  const { state: rig, add, toggle, isActive, fire, reload } = useRigAnimation();

  const colContainerRef = useRef(null);
  const bodyRef = useRef(null);
  const [measuredBox, setMeasuredBox] = useState(null);
  const { w, h } = useWindowSize();

  /* =====================================
     SIZES
  ===================================== */
  const rowH = mobileMode ? ROW_H_MOBILE : ROW_H_DESKTOP;
  const textPx = mobileMode ? TEXT_PX_MOBILE : TEXT_PX_DESKTOP;

  // The stack fills the immersion area. Every rectangle is full width; only the body
  // rectangle changes size, taking whatever height is left.
  const boxW = Math.max(1, measuredBox?.w ?? w - (mobileMode ? 2 * GAP : 64));
  const boxH = Math.max(1, measuredBox?.h ?? h - (mobileMode ? 2 * GAP : 104));

  // Top-right button: just LEAVE.
  const scoreW = boxW - (rowH + GAP);
  const scoreFontPx = Math.floor(Math.min(textPx, (scoreW - 16) / (10 * MONO_CHAR_EM)));

  // Size available to the contents of the body rectangle (minus the 1px border on each side).
  const bodyW = boxW - 2;
  const bodyH = Math.max(1, boxH - rowH - GAP - 2);

  const scaleFactor = SCALE_FACTORS[scaleIndex];

  // Shared description of the body container, handed to every body component.
  const stage = {
    bodyW,
    bodyH,
    focal: { x: FOCAL_X * bodyW, y: FOCAL_Y * bodyH },
    unit: JANZEN_SIZE_FRAC * scaleFactor * Math.min(bodyW, bodyH),
    level,
    rig,
    layout: computeLayout(rig),
  };

  // The rig turns so that its front (down in the images) points at the cursor.
  const rotationDeg = aimDeg - IMAGE_FACING_DEG;

  const upgradeJanzen = () => setLevel((l) => Math.min(MAX_LEVEL, l + 1));
  const cycleScale = () => setScaleIndex((i) => (i + 1) % SCALE_FACTORS.length);
  const cycleSide = () => setSide((sd) => SIDE_ORDER[(SIDE_ORDER.indexOf(sd) + 1) % SIDE_ORDER.length]);

  const applyUpgrade = (upgrade) =>
    upgrade.toggle ? toggle(upgrade.component, side) : add(upgrade.component, side);

  // Clicking the body container aims at the click and fires.
  const onBodyPointerDown = (e) => {
    const a = aimAngleDeg(bodyRef.current, e);
    if (a !== null) setAimDeg(a);
    fire(a ?? aimDeg);
  };

  // Track the cursor (or finger) and aim at it from the focal point.
  useEffect(() => {
    const aim = (e) => {
      const a = aimAngleDeg(bodyRef.current, e);
      if (a !== null) setAimDeg(a);
    };
    window.addEventListener("pointermove", aim);
    window.addEventListener("pointerdown", aim);
    return () => {
      window.removeEventListener("pointermove", aim);
      window.removeEventListener("pointerdown", aim);
    };
  }, []);

  // Reload with the R key.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === RELOAD_KEY && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) reload();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reload]);

  // Measure the immersion area (the parent box), not the whole screen.
  useLayoutEffect(() => {
    const container = colContainerRef.current;
    const outer = container?.parentElement;
    if (!outer) return;

    const cs = window.getComputedStyle(outer);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const rect = outer.getBoundingClientRect();
    const innerW = outer.clientWidth - padX;
    const innerH = outer.clientHeight - padY;
    const visibleH = window.innerHeight - rect.top - padY;

    setMeasuredBox({
      w: Math.max(1, innerW),
      h: Math.max(150, Math.min(innerH, visibleH)),
    });
  }, [mobileMode, w, h]);

  /* =====================================
     STYLES
  ===================================== */
  const colContainer = {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "flex-start",
    gap: GAP,
    width: "100%",
    height: measuredBox ? boxH : "100%",
    boxSizing: "border-box",
    touchAction: "none",
    userSelect: "none",
    fontFamily: FONT_FAMILY,
  };

  const sectionStyle = {
    width: "100%",
    maxWidth: "100%",
    boxSizing: "border-box",
    alignSelf: "stretch",
    marginLeft: 0,
    border: "1px solid var(--colour-5)",
    borderRadius: "7px",
    boxShadow: "0 3px 10px rgba(0, 0, 0, 0.22)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  };

  // The top row holds the score rectangle and the leave button.
  const topRowStyle = {
    display: "flex",
    flexDirection: "row",
    alignItems: "stretch",
    gap: GAP,
    width: "100%",
    height: rowH,
    alignSelf: "stretch",
    flexShrink: 0,
  };

  // The score rectangle takes all the space left of the button.
  const scoreSectionStyle = {
    ...sectionStyle,
    width: "auto",
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    alignSelf: "stretch",
    height: rowH,
    padding: "0 0.5rem",
  };

  const scoreStyle = {
    fontFamily: FONT_FAMILY,
    fontWeight: 700,
    fontSize: scoreFontPx,
    whiteSpace: "nowrap",
    color: "var(--colour-7)",
    textAlign: "center",
  };

  // The body rectangle fills the rest of the stack. Everything in it is absolutely
  // positioned against this box (position: relative), so focal-point maths is simple.
  const bodySectionStyle = {
    ...sectionStyle,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minHeight: 0,
    padding: 0,
    position: "relative",
    overflow: "hidden",
    backgroundColor: "var(--colour-1)",
  };

  const buttonRowStyle = {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: GAP,
    height: rowH,
    flexShrink: 0,
  };

  const popupButtonIconStyle = {
    width: "62%",
    height: "48%",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };

  const buttonLabelStyle = {
    width: "100%",
    maxHeight: "2.1em",
    overflow: "hidden",
    fontFamily: FONT_FAMILY,
    fontSize: `${LABEL_FONT_SCALE * Math.max(6, Math.min(10, Math.round(rowH * 0.2), (rowH - 10) / (5 * 0.62)))}px`,
    lineHeight: 0.95,
    fontWeight: 700,
    color: "var(--colour-7)",
    textAlign: "center",
    whiteSpace: "normal",
    textTransform: "uppercase",
    transform: `translateY(${LABEL_OFFSET_PX}px)`,
  };

  // The leave button shows an icon with a text label under it.
  const leaveButtonStyle = {
    fontFamily: FONT_FAMILY,
    width: rowH,
    height: rowH,
    boxSizing: "border-box",
    borderRadius: "8px",
    border: "1px solid var(--colour-5)",
    backgroundColor: "var(--red-0)",
    color: "var(--colour-7)",
    fontWeight: 700,
    lineHeight: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "space-evenly",
    gap: 1,
    cursor: "pointer",
    padding: "4px 1px",
    overflow: "hidden",
    flexShrink: 0,
    boxShadow: "0 3px 10px rgba(0, 0, 0, 0.22)",
  };

  /* =====================================
     RENDER
  ===================================== */
  return (
    <div ref={colContainerRef} className="chicken-game" style={colContainer}>
      <style>{`${darkMode ? ".chicken-game img { filter: brightness(0.8); }" : ""}`}</style>

      <div style={topRowStyle}>
        <div style={scoreSectionStyle}>
          <div style={scoreStyle}>
            {score.toLocaleString("en-US")}
            {mobileMode ? " PTS" : " POINTS"}
          </div>
        </div>

        <div style={buttonRowStyle}>
          <button
            type="button"
            style={leaveButtonStyle}
            onClick={leaveActivities}
            aria-label="Exit activities"
            title="Exit activities"
          >
            <div style={popupButtonIconStyle}>{renderIcon(icons.cross)}</div>
            <span style={buttonLabelStyle}>LEAVE</span>
          </button>
        </div>
      </div>

      <div ref={bodyRef} style={bodySectionStyle} onPointerDown={onBodyPointerDown}>
        <Rig stage={stage} rotationDeg={rotationDeg}>
          {RIG_COMPONENTS.map((Component, i) => (
            <Component key={i} stage={stage} />
          ))}
        </Rig>

        <ControlStack>
          <ControlButton
            rowH={rowH}
            onClick={upgradeJanzen}
            disabled={level >= MAX_LEVEL}
            title="Upgrade janzen"
            label={level >= MAX_LEVEL ? `LV ${level} MAX` : `UPGRADE LV ${level}`}
          />
          <ControlButton rowH={rowH} onClick={cycleScale} title="Change scale" label={`SCALE x${scaleFactor}`} />
          <ControlButton
            rowH={rowH}
            onClick={cycleSide}
            title="Side of the parent that new components are added to (N, E, S, W)"
            label={`SIDE ${side}`}
          />

          {UPGRADES.map((upgrade) => {
            const active = upgrade.toggle && isActive(upgrade.component);
            const verb = upgrade.toggle ? (active ? "RETRACT" : "ADD") : "ADD";
            return (
              <ControlButton
                key={upgrade.id}
                rowH={rowH}
                onClick={() => applyUpgrade(upgrade)}
                title={`${verb} ${upgrade.label}`}
                label={`${verb} ${upgrade.label}`}
              />
            );
          })}

          <ControlButton
            rowH={rowH}
            onClick={reload}
            title={`Reload (${RELOAD_KEY.toUpperCase()})`}
            label="RELOAD"
          />
        </ControlStack>
      </div>

      {/* Keep projectiles outside the body's overflow:hidden viewport so they
          remain visible while travelling beyond its square boundaries. The
          +1 offsets account for the body's border; its content starts inside it. */}
      <GunnerBalls stage={stage} origin={{ x: 1, y: rowH + GAP + 1 }} />
    </div>
  );
};