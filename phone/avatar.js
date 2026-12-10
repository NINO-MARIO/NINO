/* ADTRA 3D stage: built-in and VRM characters share dances, gestures and speech animation. */
import * as THREE from "three";
import { DANCES, DANCE_BY_ID } from "./avatar-dances.js?v=4.52.0";
import { BUILT_IN_AVATARS, dressCharacter } from "./avatar-characters.js?v=4.52.0";

export { BUILT_IN_AVATARS };

const damp = (value, target, speed, dt) => value + (target - value) * (1 - Math.exp(-speed * dt));
const JOINTS = ["rSx", "rSy", "rSz", "rEx", "rEz", "lSx", "lSy", "lSz", "lEx", "lEz",
  "rHipX", "rHipZ", "rKnee", "lHipX", "lHipZ", "lKnee", "hx", "hy", "hz", "lean", "sway", "swivel", "lift"];
const CDN_VRM = "https://cdn.jsdelivr.net/gh";

/* Characters that may be shown in this app (their VRM licence: everyone may use, commercial use and redistribution allowed). */
export const AVATARS = [
  { id: "pixiv", name: "Mika", url: "./runtime/avatars/mika.vrm", mb: 10.8, credit: "VRM1 Constraint Twist Sample © pixiv Inc. — VRM Public License 1.0" },
  { id: "seed", name: "Seed-san", url: `${CDN_VRM}/vrm-c/vrm-specification@94e82dd346fa6cf0337c4421728640e5252dd38e/samples/Seed-san/vrm/Seed-san.vrm`, mb: 10.9, credit: "Seed-san model by VirtualCast, Inc. — VRM Public License 1.0" },
];

/* Procedural motions use the existing rig without downloading animation packs. */
export const MOTIONS = [
  { id: "wave", icon: "👋", th: "โบกมือ", en: "Wave" },
  { id: "clap", icon: "👏", th: "ปรบมือ", en: "Clap" },
  { id: "cheer", icon: "🙌", th: "ดีใจ", en: "Cheer" },
  { id: "heart", icon: "🫶", th: "ส่งหัวใจ", en: "Heart" },
  { id: "salute", icon: "🫡", th: "วันทยหัตถ์", en: "Salute" },
  { id: "bow", icon: "🙇", th: "โค้งคำนับ", en: "Bow" },
  { id: "stretch", icon: "💪", th: "ยืดเส้น", en: "Stretch" },
  { id: "point", icon: "👉", th: "ชี้", en: "Point" },
  { id: "nod", icon: "🙂", th: "พยักหน้า", en: "Nod" },
  { id: "shake", icon: "🙅", th: "ส่ายหน้า", en: "Shake head" },
  { id: "shrug", icon: "🤷", th: "ยักไหล่", en: "Shrug" },
  { id: "think", icon: "🤔", th: "ครุ่นคิด", en: "Think" },
  { id: "explain", icon: "👐", th: "อธิบาย", en: "Explain" },
  ...DANCES.map(({ id, icon, th, en }) => ({ id, icon, th, en, kind: "dance" })),
];

/* The drawn character's joints, by time t since the gesture began. */
export const GESTURES = {
  wave: { dur: 2.4, pose: (t) => ({ rSz: -0.55, rSx: -0.2, rEz: -2.45 + 0.3 * Math.sin(t * 13), hz: 0.08, lift: 0.01 }) },
  explain: { dur: 0, pose: (t) => ({ rSx: -0.25 - 0.1 * Math.sin(t * 5.1), rSz: -0.12, rEx: -1.25 + 0.22 * Math.sin(t * 6.3), lSx: -0.25 - 0.1 * Math.sin(t * 4.3 + 1), lSz: 0.12, lEx: -1.25 + 0.22 * Math.sin(t * 5.7 + 2) }) },
  think: { dur: 0, pose: () => ({ rSx: -1.3, rSz: 0.3, rEx: -1.9, rEz: 0.7, hz: 0.1, hx: 0.05 }) },
  nod: { dur: 1.1, pose: (t) => ({ hx: 0.13 * Math.sin(t * 11) * Math.max(0, 1 - t / 1.1) }) },
  shake: { dur: 1.2, pose: (t) => ({ hy: 0.17 * Math.sin(t * 12) * Math.max(0, 1 - t / 1.2) }) },
  shrug: { dur: 1.6, pose: (t) => { const k = Math.sin(Math.min(1, t / 1.6) * Math.PI); return { rSz: -0.5 * k, lSz: 0.5 * k, rSx: -0.2 * k, lSx: -0.2 * k, rEx: -1.3 * k, lEx: -1.3 * k, lift: 0.03 * k, hz: 0.1 * k }; } },
  point: { dur: 1.8, pose: () => ({ rSx: -1.25, rSz: -0.12, rEx: -0.25 }) },
  happy: { dur: 1.8, pose: (t) => ({ rSx: -0.5, rSz: 0.2, rEx: -2.1, lSx: -0.5, lSz: -0.2, lEx: -2.1, lift: 0.015 * Math.abs(Math.sin(t * 7)) }) },
  listen: { dur: 0, pose: (t) => ({ hz: 0.1 + 0.02 * Math.sin(t * 0.9), lean: 0.05, hx: 0.03 }) },
  clap: { dur: 2.4, pose: (t) => ({ rSx: -0.7, lSx: -0.7, rSz: -0.32 - 0.18 * Math.cos(t * 12), lSz: 0.32 + 0.18 * Math.cos(t * 12), rEx: -1.2, lEx: -1.2, lift: 0.01 * Math.abs(Math.sin(t * 6)) }) },
  cheer: { dur: 2.4, pose: (t) => ({ rSz: -1.75, lSz: 1.75, rEx: -0.6, lEx: -0.6, lift: 0.025 * Math.abs(Math.sin(t * 8)), sway: 0.06 * Math.sin(t * 4) }) },
  heart: { dur: 2.5, pose: () => ({ rSx: -0.72, lSx: -0.72, rSz: -0.5, lSz: 0.5, rEx: -1.5, lEx: -1.5, hz: 0.08 }) },
  salute: { dur: 2.0, pose: () => ({ rSx: -0.9, rSz: -0.7, rEx: -1.8, rEz: -0.2, hz: -0.04 }) },
  bow: { dur: 2.4, pose: (t) => { const k = Math.sin(Math.min(1, t / 2.4) * Math.PI); return { lean: 0.36 * k, hx: 0.2 * k, rSz: -0.07, lSz: 0.07 }; } },
  stretch: { dur: 2.8, pose: (t) => ({ rSz: -1.8, lSz: 1.8, rEx: -0.2, lEx: -0.2, lean: -0.08 * Math.sin(Math.min(1, t / 2.8) * Math.PI), lift: 0.02 }) },
};

/* A VRM's bones for each gesture (normalized humanoid, Euler XYZ in radians). Bones not named keep the rest pose.
   Right arm hangs with z = +1.2, left with z = −1.2; x < 0 raises an arm forward; a forearm bends forward with
   +y (right) / −y (left); a hand's x turns the palm. */
const R = (x = 0, y = 0, z = 0) => [x, y, z];
const REST = {
  hips: R(), spine: R(), chest: R(), upperChest: R(), neck: R(), head: R(),
  rightShoulder: R(), leftShoulder: R(),
  rightUpperArm: R(-0.06, 0, 1.18), rightLowerArm: R(0, 0.32, 0), rightHand: R(0.1, 0, 0.12),
  leftUpperArm: R(-0.06, 0, -1.18), leftLowerArm: R(0, -0.32, 0), leftHand: R(0.1, 0, -0.12),
  rightUpperLeg: R(), leftUpperLeg: R(), rightLowerLeg: R(), leftLowerLeg: R(),
};
export const VRM_GESTURES = {
  wave: { dur: 2.6, pose: (t) => ({ rightUpperArm: R(-0.25, 0, -0.15), rightLowerArm: R(0, 0.35, -1.55 + 0.38 * Math.sin(t * 11)), rightHand: R(-1.35, 0, 0), head: R(0, 0, 0.08), fingers: { right: 0.05 } }) },
  // Tuned against screenshots of the pixiv sample and Seed-san (scratchpad vrm_poses447.cjs).
  explain: { dur: 0, pose: (t) => ({ rightUpperArm: R(-0.55 - 0.07 * Math.sin(t * 4.7), 0, 1.12), rightLowerArm: R(0, 1.4 + 0.18 * Math.sin(t * 5.9), 0), rightHand: R(-1.1, 0, 0.15), leftUpperArm: R(-0.5 - 0.07 * Math.sin(t * 4.1 + 1.3), 0, -1.12), leftLowerArm: R(0, -1.35 - 0.18 * Math.sin(t * 5.3 + 2), 0), leftHand: R(-1.1, 0, -0.15), fingers: { right: 0.12, left: 0.12 } }) },
  think: { dur: 0, pose: (t) => ({ rightUpperArm: R(-0.7, 0.25, 1.05), rightLowerArm: R(0, 2.2, 0), rightHand: R(0.3, 0, 0.5), leftUpperArm: R(-0.35, 0, -1.05), leftLowerArm: R(0, -1.45, 0), head: R(0.08, -0.12, 0.1 + 0.02 * Math.sin(t)), fingers: { right: 0.55 } }) },
  nod: { dur: 1.1, add: true, pose: (t) => ({ head: R(0.16 * Math.sin(t * 11) * Math.max(0, 1 - t / 1.1), 0, 0) }) },
  shake: { dur: 1.2, add: true, pose: (t) => ({ head: R(0, 0.2 * Math.sin(t * 12) * Math.max(0, 1 - t / 1.2), 0) }) },
  shrug: { dur: 1.7, pose: (t) => { const k = Math.sin(Math.min(1, t / 1.7) * Math.PI); return { rightShoulder: R(0, 0, -0.18 * k), leftShoulder: R(0, 0, 0.18 * k), rightUpperArm: R(-0.15 * k - 0.06, 0, 1.18 - 0.3 * k), leftUpperArm: R(-0.15 * k - 0.06, 0, -1.18 + 0.3 * k), rightLowerArm: R(0, 0.32 + 1.0 * k, 0), leftLowerArm: R(0, -0.32 - 1.0 * k, 0), rightHand: R(-1.2 * k, 0, 0), leftHand: R(-1.2 * k, 0, 0), head: R(0, 0, 0.12 * k) }; } },
  point: { dur: 2.0, pose: () => ({ rightUpperArm: R(-1.3, 0.6, 1.15), rightLowerArm: R(0, 0.2, 0), rightHand: R(0, 0, 0), fingers: { right: 0.9, rightIndex: 0 } }) },
  happy: { dur: 1.9, pose: (t) => ({ rightUpperArm: R(-0.25, 0, 0.75), leftUpperArm: R(-0.25, 0, -0.75), rightLowerArm: R(0, 1.9, 0), leftLowerArm: R(0, -1.9, 0), rightHand: R(-1.0, 0, 0), leftHand: R(-1.0, 0, 0), hips: R(0, 0, 0.03 * Math.sin(t * 9)), fingers: { right: 0.7, left: 0.7 } }) },
  listen: { dur: 0, pose: (t) => ({ head: R(0.05, 0.04, 0.13 + 0.02 * Math.sin(t * 0.9)), spine: R(0.05, 0, 0) }) },
  clap: { dur: 2.4, pose: (t) => ({ rightUpperArm: R(-0.72, 0, 0.55 + 0.13 * Math.cos(t * 12)), leftUpperArm: R(-0.72, 0, -0.55 - 0.13 * Math.cos(t * 12)), rightLowerArm: R(0, 1.85, 0), leftLowerArm: R(0, -1.85, 0), rightHand: R(-0.6, 0, 0), leftHand: R(-0.6, 0, 0), fingers: { right: 0.08, left: 0.08 } }) },
  cheer: { dur: 2.4, pose: (t) => ({ rightUpperArm: R(-0.35, 0, -0.6), leftUpperArm: R(-0.35, 0, 0.6), rightLowerArm: R(0, 0.25, 0), leftLowerArm: R(0, -0.25, 0), chest: R(0, 0, 0.04 * Math.sin(t * 7)), fingers: { right: 0.06, left: 0.06 } }) },
  heart: { dur: 2.5, pose: () => ({ rightUpperArm: R(-0.65, 0, 0.42), leftUpperArm: R(-0.65, 0, -0.42), rightLowerArm: R(0, 1.7, 0), leftLowerArm: R(0, -1.7, 0), rightHand: R(-0.35, 0, -0.35), leftHand: R(-0.35, 0, 0.35), head: R(0, 0, 0.08), fingers: { right: 0.15, left: 0.15 } }) },
  salute: { dur: 2.0, pose: () => ({ rightUpperArm: R(-0.6, 0.1, 0.36), rightLowerArm: R(0, 2.05, 0), rightHand: R(-0.05, 0, -0.3), head: R(0, 0, -0.04), fingers: { right: 0.03 } }) },
  bow: { dur: 2.4, pose: (t) => { const k = Math.sin(Math.min(1, t / 2.4) * Math.PI); return { spine: R(0.32 * k, 0, 0), chest: R(0.12 * k, 0, 0), head: R(0.16 * k, 0, 0), rightUpperArm: R(-0.06, 0, 1.18), leftUpperArm: R(-0.06, 0, -1.18) }; } },
  stretch: { dur: 2.8, pose: (t) => ({ rightUpperArm: R(-0.35, 0, -0.75), leftUpperArm: R(-0.35, 0, 0.75), rightLowerArm: R(0, 0.1, 0), leftLowerArm: R(0, -0.1, 0), spine: R(-0.06 * Math.sin(Math.min(1, t / 2.8) * Math.PI), 0, 0), fingers: { right: 0.04, left: 0.04 } }) },
};

function vrmDancePose({ rSx = 0, rSz = -0.1, rEx = -0.15, rEz = 0, lSx = 0, lSz = 0.1, lEx = -0.15, lEz = 0,
  rHipX, rHipZ, rKnee, lHipX, lHipZ, lKnee, hx, hy, hz, lean = 0, sway = 0, swivel = 0 }) {
  return {
    hips: R(0, swivel * 0.6, sway * 0.5), spine: R(lean, -swivel * 0.25, sway * 0.25), chest: R(0, -swivel * 0.2, -sway * 0.3), head: R(hx, hy, hz),
    rightUpperArm: R(-0.06 + rSx, 0, 1.18 + rSz), rightLowerArm: R(0, 0.32 - rEx, rEz),
    leftUpperArm: R(-0.06 + lSx, 0, -1.18 + lSz), leftLowerArm: R(0, -0.32 + lEx, lEz),
    rightUpperLeg: R(rHipX, 0, rHipZ), rightLowerLeg: R(rKnee), leftUpperLeg: R(lHipX, 0, lHipZ), leftLowerLeg: R(lKnee),
  };
}
const MOODS = {
  neutral: { smile: 0.18, brow: 0, tilt: 0, squint: 0 },
  happy: { smile: 0.85, brow: 0.35, tilt: 0, squint: 0.18 },
  surprised: { smile: 0, brow: 1, tilt: 0, squint: -0.12, open: 0.3 },
  sad: { smile: -0.45, brow: 0.25, tilt: 0.35, squint: 0.08 },
  curious: { smile: 0.25, brow: 0.55, tilt: -0.2, squint: 0 },
};

/* The mouth shape for a letter: open, wide (ee), round (oo). */
function viseme(ch) {
  if (!ch || /\s|[.,!?;:…\-—"'()]/.test(ch)) return { open: 0.05, wide: 0, round: 0 };
  if (/[าะัำaใไ]/i.test(ch)) return { open: 0.8, wide: 0.2, round: 0 };
  if (/[ิีึืเแeiy]/i.test(ch)) return { open: 0.38, wide: 0.85, round: 0 };
  if (/[ุูโuw]/i.test(ch)) return { open: 0.32, wide: 0, round: 0.95 };
  if (/[อo]/i.test(ch)) return { open: 0.6, wide: 0, round: 0.65 };
  if (/[มบปพภผmbp]/i.test(ch)) return { open: 0.02, wide: 0.1, round: 0 };
  if (/[ฟฝวfv]/i.test(ch)) return { open: 0.12, wide: 0.3, round: 0 };
  return { open: 0.28, wide: 0.25, round: 0.05 };
}

const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Little"];
const SEGMENTS = ["Proximal", "Intermediate", "Distal"];

export function createAvatar(canvas, { onGestureChange } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  // A modest pixel ratio and frame cap keep WebGL from competing with on-phone inference.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(0, 0.05, 3);
  camera.lookAt(0, -0.02, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfe0ff, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(1.6, 2.4, 3.2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9cc3ff, 1.1);
  rim.position.set(-2.2, 1.6, -2.8);
  scene.add(rim);
  const lookTarget = new THREE.Object3D();
  lookTarget.position.copy(camera.position);
  scene.add(lookTarget);
  // The shadow marks the floor when the avatar steps or turns.
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "rgba(30, 60, 120, .35)");
    grad.addColorStop(1, "rgba(30, 60, 120, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.visible = false;
  scene.add(floorShadow);
  const stageRoot = new THREE.Group();
  scene.add(stageRoot);

  /* ---------------------------------------------------------------- the built-in character */
  const mat = (color, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const skin = mat(0xf5c9a6, 0.6);
  const shirt = mat(0x2563eb, 0.62);
  const shirtTrim = mat(0xf4f8ff, 0.5);
  const hair = mat(0x2b1d17, 0.38);
  const white = mat(0xffffff, 0.22);
  const iris = mat(0x3a5f95, 0.3);
  const trousers = mat(0x26344e, 0.68);
  const palette = { skin, shirt, trim: shirtTrim, hair, iris, trousers };
  const dark = mat(0x0b0f19, 0.2);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = (geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); return m; };

  const built = new THREE.Group();
  stageRoot.add(built);
  const builtFloor = -2.27;
  const spine = new THREE.Group();
  spine.position.set(0, -0.92, 0);
  built.add(spine);
  const chest = new THREE.Group();
  chest.position.set(0, 0.79, 0);
  spine.add(chest);
  // A human outline turned on a lathe: neck base, sloping shoulders, chest, waist; flattened front to back.
  const outline = [[0.0, 0.11], [0.075, 0.105], [0.11, 0.09], [0.18, 0.065], [0.255, 0.035], [0.3, 0.0], [0.318, -0.06], [0.32, -0.14], [0.305, -0.32], [0.28, -0.52], [0.262, -0.72], [0.255, -0.95]].map(([x, y]) => new THREE.Vector2(x, y));
  const torso = mesh(new THREE.LatheGeometry(outline, 48), shirt);
  torso.scale.set(1, 1, 0.6);
  chest.add(torso);
  const collar = mesh(new THREE.TorusGeometry(0.083, 0.018, 10, 32), shirtTrim, 0, 0.1, 0.0);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1, 0.72, 1);
  chest.add(collar);
  chest.add(mesh(new THREE.CylinderGeometry(0.066, 0.078, 0.16, 24), skin, 0, 0.16, 0));
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.2, 0);
  chest.add(headPivot);
  const head = mesh(new THREE.SphereGeometry(0.25, 48, 40), skin, 0, 0.24, 0);
  head.scale.set(0.9, 1.06, 0.93);
  headPivot.add(head);
  const jaw = mesh(new THREE.SphereGeometry(0.19, 36, 28), skin, 0, 0.15, 0.02);
  jaw.scale.set(0.95, 0.8, 0.9);
  headPivot.add(jaw);
  // Hair: a cap tipped back so the forehead and brows show, the back and sides, a side-swept fringe hugging the head.
  const cap = mesh(new THREE.SphereGeometry(0.262, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.255, -0.012);
  cap.scale.set(0.93, 1.08, 0.98);
  cap.rotation.x = -0.52;
  headPivot.add(cap);
  const back = mesh(new THREE.SphereGeometry(0.258, 36, 28), hair, 0, 0.215, -0.055);
  back.scale.set(0.96, 1.03, 0.84);
  headPivot.add(back);
  const fringe = mesh(new THREE.SphereGeometry(0.12, 32, 16), hair, 0.03, 0.425, 0.128);
  fringe.scale.set(1.35, 0.3, 0.46);
  fringe.rotation.set(0.55, 0, -0.22);
  headPivot.add(fringe);
  const hairLocks = [-1, 1].map((side) => {
    const ear = mesh(new THREE.SphereGeometry(0.042, 20, 16), skin, side * 0.222, 0.235, 0.0);
    ear.scale.set(0.45, 0.95, 0.72);
    headPivot.add(ear);
    const lock = mesh(new THREE.CapsuleGeometry(0.03, 0.12, 6, 12), hair, side * 0.205, 0.31, 0.05);
    lock.rotation.set(0.2, 0, side * 0.1);
    headPivot.add(lock);
    return lock;
  });
  const nose = mesh(new THREE.SphereGeometry(0.021, 16, 12), mat(0xeab796, 0.6), 0, 0.205, 0.226);
  nose.scale.set(0.85, 1.15, 1);
  headPivot.add(nose);
  const eyes = [-1, 1].map((side) => {
    const group = new THREE.Group();
    group.position.set(side * 0.08, 0.265, 0.196);
    headPivot.add(group);
    const ball = new THREE.Group();
    group.add(ball);
    ball.add(mesh(new THREE.SphereGeometry(0.037, 24, 18), white));
    const ir = mesh(new THREE.SphereGeometry(0.0215, 20, 14), iris, 0, 0, 0.03);
    ir.scale.set(1, 1, 0.38);
    ball.add(ir);
    const pu = mesh(new THREE.SphereGeometry(0.0105, 14, 10), dark, 0, 0, 0.0365);
    pu.scale.set(1, 1, 0.4);
    ball.add(pu);
    ball.add(mesh(new THREE.SphereGeometry(0.0045, 8, 6), shine, 0.008, 0.009, 0.04));
    const lid = mesh(new THREE.SphereGeometry(0.0395, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin);
    group.add(lid);
    const brow = mesh(new THREE.CapsuleGeometry(0.0085, 0.055, 4, 10), hair, side * 0.004, 0.068, 0.012);
    brow.rotation.z = Math.PI / 2;
    group.add(brow);
    return { side, group, ball, lid, brow };
  });
  /* The mouth is drawn on a thin shell over the lower face so it can smile, open and round freely. */
  const mouthCanvas = document.createElement("canvas");
  mouthCanvas.width = 256;
  mouthCanvas.height = 128;
  const mouthCtx = mouthCanvas.getContext("2d");
  const mouthTex = new THREE.CanvasTexture(mouthCanvas);
  mouthTex.colorSpace = THREE.SRGBColorSpace;
  const mouthShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.2508, 32, 12, Math.PI / 2 - 0.62, 1.24, 1.86, 0.52),
    new THREE.MeshStandardMaterial({ map: mouthTex, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  head.add(mouthShell);
  const blush = [-1, 1].map((side) => {
    const b = mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshBasicMaterial({ color: 0xff8f8f, transparent: true, opacity: 0.0, depthWrite: false }), side * 0.125, 0.205, 0.2);
    b.rotation.y = side * 0.55;
    headPivot.add(b);
    return b;
  });
  const arm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.282, -0.045, 0);
    chest.add(shoulder);
    shoulder.add(mesh(new THREE.SphereGeometry(0.07, 20, 16), shirt));
    const upper = mesh(new THREE.CapsuleGeometry(0.058, 0.24, 6, 16), shirt, 0, -0.17, 0);
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.34, 0);
    shoulder.add(elbow);
    elbow.add(mesh(new THREE.SphereGeometry(0.052, 16, 12), skin));
    elbow.add(mesh(new THREE.CapsuleGeometry(0.05, 0.22, 6, 14), skin, 0, -0.15, 0));
    const hand = new THREE.Group();
    hand.position.set(0, -0.31, 0);
    elbow.add(hand);
    const palm = mesh(new THREE.SphereGeometry(0.056, 18, 14), skin);
    palm.scale.set(0.85, 1.15, 0.52);
    hand.add(palm);
    const thumb = mesh(new THREE.CapsuleGeometry(0.016, 0.045, 4, 8), skin, -side * 0.045, 0.01, 0.02);
    thumb.rotation.z = -side * 0.7;
    hand.add(thumb);
    return { shoulder, elbow, hand };
  };
  const RA = arm(-1);
  const LA = arm(1);

  const waist = mesh(new THREE.CylinderGeometry(0.251, 0.238, 0.17, 24), trousers, 0, -0.999, 0);
  waist.scale.z = 0.62;
  built.add(waist);
  function leg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.137, -0.99, 0);
    built.add(hip);
    const thigh = mesh(new THREE.CapsuleGeometry(0.117, 0.41, 5, 14), trousers, 0, -0.272, 0);
    thigh.scale.z = 0.91;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.6;
    hip.add(knee);
    knee.add(mesh(new THREE.CapsuleGeometry(0.087, 0.428, 5, 14), trousers, 0, -0.23, 0));
    const sole = mesh(new THREE.SphereGeometry(1, 16, 12), shirtTrim, 0, -0.611, 0.066);
    sole.scale.set(0.105, 0.068, 0.177);
    const shoe = mesh(new THREE.SphereGeometry(1, 16, 12), shirt, 0, -0.592, 0.064);
    shoe.scale.set(0.103, 0.083, 0.169);
    knee.add(sole, shoe);
    return { hip, knee };
  }
  const rightLeg = leg(-1);
  const leftLeg = leg(1);
  let clearOutfit;
  let vrmBounds;
  let releaseVrm;

  /* ---------------------------------------------------------------- state */
  const pose = Object.fromEntries(JOINTS.map((k) => [k, 0]));
  const s = {
    mode: "idle", mood: "neutral", moodUntil: 0, gesture: null, gestureAt: 0, hold: null,
    mouth: { open: 0, wide: 0, round: 0, smile: 0.18 }, look: { x: 0, y: 0 }, lookGoal: { x: 0, y: 0 }, nextSaccade: 0,
    blink: 0, nextBlink: performance.now() + 2000, speak: null, level: 0, active: true, vrm: null, avatarId: "builtin",
    beatAt: 0,
  };
  let lastMouth = "";
  const rig = {}; // bone name → current [x, y, z]
  const fingersNow = { right: 0.3, left: 0.3, rightIndex: null };

  function drawMouth(m) {
    const sig = `${m.open.toFixed(2)}${m.wide.toFixed(2)}${m.round.toFixed(2)}${m.smile.toFixed(2)}`;
    if (sig === lastMouth) return;
    lastMouth = sig;
    const c = mouthCtx;
    c.clearRect(0, 0, 256, 128);
    const cx = 128;
    const cy = 60;
    const w = 50 * (1 + 0.26 * m.wide - 0.4 * m.round);
    const h = 40 * m.open;
    const lift = m.smile * 12;
    c.lineCap = "round";
    c.lineJoin = "round";
    if (h > 3) {
      c.beginPath();
      c.moveTo(cx - w, cy - lift);
      c.quadraticCurveTo(cx, cy - h * 0.45 - lift * 0.2, cx + w, cy - lift);
      c.quadraticCurveTo(cx, cy + h + lift * 0.9, cx - w, cy - lift);
      c.closePath();
      c.fillStyle = "#5a1b27";
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = "#fbfbf8";
      c.fillRect(cx - w, cy - h * 0.5 - lift - 4, w * 2, Math.min(10, h * 0.35) + 4);
      c.fillStyle = "#c44e5e";
      c.beginPath();
      c.ellipse(cx, cy + h * 0.85 + lift * 0.6, w * 0.55, h * 0.35, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.strokeStyle = "#c46a6a";
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(cx - w, cy - lift);
      c.quadraticCurveTo(cx, cy - h * 0.45 - lift * 0.2, cx + w, cy - lift);
      c.stroke();
      c.lineWidth = 6.5;
      c.beginPath();
      c.moveTo(cx - w, cy - lift);
      c.quadraticCurveTo(cx, cy + h + lift * 0.9, cx + w, cy - lift);
      c.stroke();
    } else {
      c.strokeStyle = "#b9595f";
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(cx - w, cy - lift);
      c.quadraticCurveTo(cx, cy + lift * 1.15, cx + w, cy - lift);
      c.stroke();
      c.strokeStyle = "rgba(185, 89, 95, .35)";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(cx - w * 0.5, cy + 9 + lift * 0.5);
      c.quadraticCurveTo(cx, cy + 12 + lift * 0.8, cx + w * 0.5, cy + 9 + lift * 0.5);
      c.stroke();
    }
    mouthTex.needsUpdate = true;
  }

  function setGesture(name) {
    const previous = s.gesture;
    s.gesture = name;
    s.gestureAt = performance.now();
    if (DANCE_BY_ID.has(previous) !== DANCE_BY_ID.has(name)) frameStage();
    if (previous !== name) onGestureChange?.(name);
  }
  function startGesture(name, hold = false) {
    const dance = DANCE_BY_ID.has(name);
    const motion = GESTURES[name] || VRM_GESTURES[name];
    if (!motion && !dance) return false;
    if (hold) { s.hold = name; s.holdAt = performance.now(); return true; }
    if (dance && s.gesture === name) { stopGesture(); return false; }
    setGesture(name);
    return true;
  }
  function stopGesture() { setGesture(null); }
  function setMood(name, ms = 0) {
    s.mood = MOODS[name] ? name : "neutral";
    s.moodUntil = ms ? performance.now() + ms : 0;
  }

  /* ---------------------------------------------------------------- speaking */
  function speakStart(text, { lang = "th", rate = 1 } = {}) {
    s.speak = { text: String(text || ""), at: performance.now(), base: 0, baseAt: performance.now(), cps: (lang === "th" ? 13.5 : 14.5) * rate, level: null };
    s.mode = "speak";
    if (DANCE_BY_ID.has(s.gesture)) return;
    const t = s.speak.text;
    if (/สวัสดี|หวัดดี|\bhello\b|\bhi\b|\bhey\b/i.test(t)) startGesture("wave");
    else if (/ขอโทษ|เสียใจ|ไม่ได้|\bsorry\b|unfortunately/i.test(t)) { setMood("sad", 2500); startGesture("shake"); }
    else if (/ดีใจ|เยี่ยม|ยินดี|สนุก|ชอบ|great|awesome|glad|happy|love/i.test(t)) { setMood("happy", 3000); startGesture("happy"); }
    else if (/ไม่แน่ใจ|ไม่รู้|\bnot sure\b|\bmaybe\b/i.test(t)) startGesture("shrug");
    else if (/\?|ไหม|มั้ย|หรือเปล่า/.test(t)) setMood("curious", 2500);
    if (t.length > 50) s.hold = "explain";
  }
  function speakAt(charIndex) {
    if (!s.speak) return;
    s.speak.base = charIndex;
    s.speak.baseAt = performance.now();
  }
  /* A real voice (an audio clip) drives the mouth by its loudness instead of the letters. */
  function speakLevel(value) {
    if (s.speak) s.speak.level = value;
  }
  function speakEnd() {
    s.speak = null;
    if (s.hold === "explain") s.hold = null;
    if (s.mode === "speak") s.mode = "idle";
    if (!DANCE_BY_ID.has(s.gesture)) startGesture("nod");
  }

  /* ---------------------------------------------------------------- one frame */
  let lastFrame = performance.now();
  let raf = 0;
  const lowPower = (navigator.deviceMemory > 0 && navigator.deviceMemory < 4) || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);
  const frameInterval = 1000 / (lowPower ? 24 : 30);
  function frame() {
    if (!s.active) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    if (now - lastFrame < frameInterval) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    const t = now / 1000;
    if (s.moodUntil && now > s.moodUntil) { s.mood = "neutral"; s.moodUntil = 0; }
    const mood = MOODS[s.mood] || MOODS.neutral;

    // the eyes: small quick looks, at the person most of the time
    if (now > s.nextSaccade) {
      const away = s.mode === "think" ? { x: -0.5, y: 0.45 } : { x: (Math.random() - 0.5) * 0.35, y: (Math.random() - 0.5) * 0.2 };
      s.lookGoal = s.pointer && now - s.pointer.at < 2500 ? s.pointer : Math.random() < 0.65 ? { x: 0, y: 0 } : away;
      s.nextSaccade = now + 600 + Math.random() * 2200;
    }
    s.look.x = damp(s.look.x, s.lookGoal.x, 14, dt);
    s.look.y = damp(s.look.y, s.lookGoal.y, 14, dt);
    if (now > s.nextBlink) {
      s.blinkAt = now;
      s.nextBlink = now + 1800 + Math.random() * 3800 + (Math.random() < 0.15 ? -1500 : 0);
    }
    const sinceBlink = s.blinkAt ? now - s.blinkAt : 1e9;
    s.blink = sinceBlink < 70 ? sinceBlink / 70 : sinceBlink < 150 ? 1 - (sinceBlink - 70) / 80 : 0;

    // the mouth: the letter being said (or the loudness of a real voice), with the rhythm of syllables
    let target = { open: (mood.open || 0) * 0.6, wide: 0, round: 0 };
    if (s.speak) {
      const sp = s.speak;
      const idx = Math.floor(sp.base + ((now - sp.baseAt) / 1000) * sp.cps);
      if (sp.level !== null) {
        const v = viseme(sp.text[Math.min(sp.text.length - 1, idx)]);
        target = { open: Math.min(1, sp.level * 1.6), wide: v.wide * 0.6, round: v.round * 0.6 };
      } else if (idx < sp.text.length + 4) {
        const v = viseme(sp.text[Math.min(sp.text.length - 1, idx)]);
        const beat = 0.72 + 0.28 * Math.abs(Math.sin(t * 17));
        target = { open: v.open * beat, wide: v.wide, round: v.round };
      }
    }
    const m = s.mouth;
    m.open = damp(m.open, target.open, 22, dt);
    m.wide = damp(m.wide, target.wide, 16, dt);
    m.round = damp(m.round, target.round, 16, dt);
    m.smile = damp(m.smile, mood.smile, 5, dt);

    const dance = DANCE_BY_ID.get(s.gesture)?.pose((now - s.gestureAt) / 1000);
    const scale = vrmBounds ? (vrmBounds.headY - vrmBounds.floor) / 2.6 : 1;
    stageRoot.position.x = damp(stageRoot.position.x, (dance?.slide || 0) * scale, 10, dt);
    stageRoot.position.y = damp(stageRoot.position.y, (dance?.bob || 0) * scale, 12, dt);
    const angle = (dance?.turn || 0) - stageRoot.rotation.y;
    stageRoot.rotation.y += damp(0, Math.atan2(Math.sin(angle), Math.cos(angle)), 10, dt);
    floorShadow.position.x = stageRoot.position.x;
    if (s.vrm) {
      driveVrm(dt, t, mood, now, dance);
    } else {
      driveBuiltIn(dt, t, mood, now, dance);
      drawMouth(m);
    }
    renderer.render(scene, camera);
  }

  function driveBuiltIn(dt, t, mood, now, dance) {
    const goal = Object.fromEntries(JOINTS.map((k) => [k, 0]));
    goal.rSz = -0.1; goal.lSz = 0.1; goal.rEx = -0.15; goal.lEx = -0.15;
    goal.sway = 0.018 * Math.sin(t * 0.7);
    goal.hx = 0.02 * Math.sin(t * 0.53);
    goal.hy = 0.04 * Math.sin(t * 0.37) + s.look.x * 0.25;
    goal.hx += -s.look.y * 0.15;
    const hold = s.mode === "listen" ? "listen" : s.mode === "think" ? "think" : s.hold;
    if (hold && GESTURES[hold]) Object.assign(goal, GESTURES[hold].pose(t));
    if (s.mode === "listen") goal.hz += s.level * 0.04;
    if (dance) Object.assign(goal, dance);
    else if (s.gesture && GESTURES[s.gesture]) {
      const g = GESTURES[s.gesture];
      const gt = (now - s.gestureAt) / 1000;
      if (g.dur && gt > g.dur) stopGesture();
      else {
        const additive = s.gesture === "nod" || s.gesture === "shake";
        for (const [k, v] of Object.entries(g.pose(gt))) goal[k] = additive ? goal[k] + v : v;
      }
    }
    goal.hz += mood.tilt * 0.12;
    for (const k of JOINTS) pose[k] = damp(pose[k], goal[k], k.startsWith("h") ? 7 : 6, dt);
    const breath = Math.sin(t * 1.7);
    spine.rotation.x = pose.lean;
    spine.rotation.y = pose.swivel;
    built.rotation.z = pose.sway;
    chest.position.y = 0.79 + breath * 0.004 + pose.lift;
    torso.scale.set(1 + breath * 0.007, 1, 0.6 + breath * 0.006);
    headPivot.rotation.set(pose.hx, pose.hy, pose.hz);
    RA.shoulder.rotation.set(pose.rSx, pose.rSy, pose.rSz);
    RA.elbow.rotation.set(pose.rEx, 0, pose.rEz);
    LA.shoulder.rotation.set(pose.lSx, pose.lSy, pose.lSz);
    LA.elbow.rotation.set(pose.lEx, 0, pose.lEz);
    rightLeg.hip.rotation.set(pose.rHipX, 0, pose.rHipZ);
    rightLeg.knee.rotation.x = pose.rKnee;
    leftLeg.hip.rotation.set(pose.lHipX, 0, pose.lHipZ);
    leftLeg.knee.rotation.x = pose.lKnee;
    const wide = s.mood === "surprised" ? 1 : 0;
    for (const eye of eyes) {
      eye.ball.rotation.set(-s.look.y * 0.35, s.look.x * 0.45, 0);
      const closed = Math.max(s.blink, mood.squint > 0 ? mood.squint : 0);
      eye.lid.rotation.x = -0.95 + closed * 2.2 - wide * 0.3;
      const browUp = mood.brow * 0.012 + (s.mode === "listen" ? 0.004 : 0) + (s.mode === "think" ? (eye.side < 0 ? 0.01 : -0.002) : 0);
      eye.brow.position.y = damp(eye.brow.position.y, 0.068 + browUp, 10, dt);
      eye.brow.rotation.z = Math.PI / 2 + eye.side * mood.tilt * 0.35;
    }
    for (const b of blush) b.material.opacity = damp(b.material.opacity, s.mood === "happy" ? 0.35 : 0.08, 3, dt);
  }

  /* ---------------------------------------------------------------- the VRM rig */
  function vrmGoal(t, now, dance) {
    const goal = {};
    for (const [name, value] of Object.entries(REST)) goal[name] = [...value];
    const fingers = { right: 0.32, left: 0.32, rightIndex: null };
    // Breathing, and the weight moving slowly from one foot to the other.
    const breath = Math.sin(t * 1.65);
    const shift = Math.sin(t * 0.33);
    goal.chest[0] += 0.022 * breath;
    goal.spine[0] += 0.008 * breath;
    goal.hips[2] += 0.025 * shift;
    goal.hips[1] += 0.03 * Math.sin(t * 0.21);
    goal.spine[2] -= 0.018 * shift;
    goal.chest[2] -= 0.01 * shift;
    goal.rightShoulder[2] -= 0.015 * breath;
    goal.leftShoulder[2] += 0.015 * breath;
    goal.rightUpperArm[2] += 0.02 * shift;
    goal.leftUpperArm[2] += 0.02 * shift;
    // The head follows the eyes a little, with a slow drift.
    goal.neck[1] += s.look.x * 0.12 + 0.03 * Math.sin(t * 0.37);
    goal.head[1] += s.look.x * 0.18;
    goal.head[0] += -s.look.y * 0.1 + 0.015 * Math.sin(t * 0.53);
    const hold = s.mode === "listen" ? "listen" : s.mode === "think" ? "think" : s.hold;
    const apply = (g, gt) => {
      const out = g.pose(gt);
      for (const [name, value] of Object.entries(out)) {
        if (name === "fingers") { Object.assign(fingers, value); continue; }
        if (!goal[name]) goal[name] = [0, 0, 0];
        goal[name] = g.add ? goal[name].map((v, i) => v + value[i]) : [...value];
      }
    };
    if (hold && VRM_GESTURES[hold]) apply(VRM_GESTURES[hold], t);
    if (s.mode === "listen") goal.head[2] += s.level * 0.05;
    // While talking without a held gesture, a small beat of the right hand now and then.
    if (s.mode === "speak" && !s.hold && !s.gesture && now - s.beatAt > 2600 + Math.random() * 2000) s.beatAt = now;
    if (s.mode === "speak" && !s.hold && now - s.beatAt < 900) {
      const k = Math.sin(((now - s.beatAt) / 900) * Math.PI);
      goal.rightUpperArm[0] -= 0.25 * k;
      goal.rightLowerArm[1] += 0.9 * k;
      goal.rightHand[0] -= 0.8 * k;
    }
    if (dance) Object.assign(goal, vrmDancePose(dance));
    else if (s.gesture && VRM_GESTURES[s.gesture]) {
      const g = VRM_GESTURES[s.gesture];
      const gt = (now - s.gestureAt) / 1000;
      if (g.dur && gt > g.dur) stopGesture();
      else apply(g, gt);
    }
    return { goal, fingers };
  }

  function driveVrm(dt, t, mood, now, dance) {
    const vrm = s.vrm;
    const { goal, fingers } = vrmGoal(t, now, dance);
    const h = vrm.humanoid;
    for (const [name, value] of Object.entries(goal)) {
      const bone = h.getNormalizedBoneNode(name);
      if (!bone) continue;
      const cur = rig[name] || (rig[name] = [0, 0, 0]);
      const speed = name === "head" || name === "neck" ? 9 : name.includes("Hand") ? 10 : 6.5;
      for (let i = 0; i < 3; i += 1) cur[i] = damp(cur[i], value[i], speed, dt);
      bone.rotation.set(cur[0], cur[1], cur[2]);
    }
    // Fingers: relaxed curl, or what the gesture asks (a pointing index finger stays straight).
    for (const side of ["right", "left"]) {
      fingersNow[side] = damp(fingersNow[side], fingers[side] ?? 0.32, 8, dt);
      const sign = side === "right" ? 1 : -1;
      for (const finger of FINGERS) {
        const curl = finger === "Index" && side === "right" && fingers.rightIndex !== null && fingers.rightIndex !== undefined ? fingers.rightIndex : fingersNow[side];
        SEGMENTS.forEach((segment, index) => {
          const bone = h.getNormalizedBoneNode(`${side}${finger}${segment}`);
          if (!bone) return;
          if (finger === "Thumb") bone.rotation.set(0, sign * -0.25 * curl, sign * 0.15 * curl);
          else bone.rotation.set(0, 0, sign * curl * (index === 1 ? 1.25 : index === 2 ? 0.9 : 0.8));
        });
      }
    }
    const e = vrm.expressionManager;
    if (e) {
      const m = s.mouth;
      const plain = Math.max(0, m.open * (1 - m.wide - m.round));
      const set = (name, value) => { try { e.setValue(name, Math.max(0, Math.min(1, value))); } catch { /* the avatar has no such face */ } };
      set("aa", plain * 1.2);
      set("ee", m.open * m.wide * 1.3);
      set("ih", m.open * m.wide * 0.5);
      set("ou", m.open * m.round * 1.3);
      set("oh", m.open * m.round * 0.7);
      set("blink", Math.max(s.blink, mood.squint > 0 ? mood.squint * 0.6 : 0));
      set("happy", Math.max(0, m.smile - 0.25) * (m.open > 0.3 ? 0.6 : 1));
      set("relaxed", s.mood === "neutral" && !s.speak ? 0.28 : 0);
      set("sad", s.mood === "sad" ? 0.55 : 0);
      set("surprised", s.mood === "surprised" ? 0.7 : 0);
    }
    if (vrm.lookAt) vrm.lookAt.target = lookTarget;
    lookTarget.position.set(camera.position.x + s.look.x * 0.6, camera.position.y + s.look.y * 0.4, camera.position.z);
    vrm.update(dt);
  }

  /* ---------------------------------------------------------------- loading a .vrm */
  const maxAvatarBytes = (navigator.deviceMemory > 0 && navigator.deviceMemory < 4 ? 16 : 32) * 1024 * 1024;
  async function fetchWithProgress(url, onProgress, signal) {
    // Keep downloaded samples in the CDN cache. APK assets already live on disk.
    let cache = null;
    if (url.startsWith("https:") && AVATARS.some((avatar) => avatar.url === url) && typeof caches !== "undefined") {
      try { cache = await caches.open("adtra-phone-libs"); } catch { /* storage unavailable */ }
    }
    let response = cache ? await cache.match(url).catch(() => null) : null;
    const fromCache = Boolean(response);
    signal?.throwIfAborted();
    response ||= await fetch(url, { mode: "cors", credentials: "omit", signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const total = Number(response.headers.get("content-length")) || 0;
    if (total > maxAvatarBytes) { await response.body?.cancel(); throw new Error("This 3D avatar is too large for this phone"); }
    let blob;
    if (!response.body) blob = await response.blob();
    else {
      const reader = response.body.getReader();
      const parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (signal?.aborted) { await reader.cancel(); signal.throwIfAborted(); }
        if (done) break;
        parts.push(value);
        got += value.length;
        if (got > maxAvatarBytes) { await reader.cancel(); throw new Error("This 3D avatar is too large for this phone"); }
        if (total) onProgress?.(got / total);
      }
      blob = new Blob(parts, { type: "model/gltf-binary" });
    }
    if (blob.size > maxAvatarBytes) throw new Error("This 3D avatar is too large for this phone");
    if (cache && !fromCache) {
      try { await cache.put(url, new Response(blob, { headers: { "Content-Type": "model/gltf-binary" } })); }
      catch { /* a full cache must not block an otherwise usable avatar */ }
    }
    onProgress?.(1);
    return blob;
  }

  async function loadVrm(source, { onProgress, id = "own", signal } = {}) {
    const blob = typeof source === "string" ? await fetchWithProgress(source, onProgress, signal) : source;
    signal?.throwIfAborted();
    if (blob.size > maxAvatarBytes) throw new Error("This 3D avatar is too large for this phone");
    const [{ GLTFLoader }, { VRMLoaderPlugin, VRMUtils }] = await Promise.all([import("three/addons/loaders/GLTFLoader.js"), import("@pixiv/three-vrm")]);
    signal?.throwIfAborted();
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    const url = URL.createObjectURL(blob);
    try {
      const gltf = await loader.loadAsync(url);
      if (signal?.aborted) { VRMUtils.deepDispose(gltf.scene); signal.throwIfAborted(); }
      const vrm = gltf.userData.vrm;
      if (!vrm) {
        VRMUtils.deepDispose(gltf.scene);
        throw new Error("not a VRM avatar");
      }
      VRMUtils.removeUnnecessaryVertices?.(gltf.scene);
      (VRMUtils.combineSkeletons || VRMUtils.removeUnnecessaryJoints)?.(gltf.scene);
      VRMUtils.rotateVRM0?.(vrm);
      vrm.scene.traverse((node) => { node.frustumCulled = false; });
      clearVrm();
      releaseVrm = () => VRMUtils.deepDispose(vrm.scene);
      for (const name of Object.keys(rig)) delete rig[name];
      s.vrm = vrm;
      s.avatarId = id;
      built.visible = false;
      // Settle the rest pose before the first frame, so the avatar never flashes a T-pose.
      for (const [name, value] of Object.entries(REST)) {
        const bone = vrm.humanoid.getNormalizedBoneNode(name);
        if (bone) { bone.rotation.set(...value); rig[name] = [...value]; }
      }
      vrm.update(0);
      vrmBounds = measureVrm(vrm);
      stageRoot.add(vrm.scene);
      frameStage();
      return vrm;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function measureVrm(vrm) {
    vrm.scene.updateMatrixWorld(true);
    const position = (name) => vrm.humanoid.getNormalizedBoneNode(name)?.getWorldPosition(new THREE.Vector3());
    const head = position("head");
    const hips = position("hips");
    const ankle = Math.min(position("leftFoot")?.y ?? Infinity, position("rightFoot")?.y ?? Infinity);
    const floor = Number.isFinite(ankle) ? ankle - (head.y - ankle) * 0.04 : hips.y - (head.y - hips.y) * 1.45;
    return { headY: head.y, headZ: head.z, hipsY: hips.y, floor };
  }

  // Keep a close view for conversation and frame the feet and outstretched arms for dances.
  function frameStage() {
    const tall = camera.aspect < 0.8;
    const dancing = DANCE_BY_ID.has(s.gesture);
    const floor = vrmBounds?.floor ?? builtFloor;
    let centerY = tall ? -0.06 : 0;
    let distance = tall ? 3.05 : 2.55;
    if (dancing) {
      camera.fov = tall ? 34 : 28;
      const top = vrmBounds ? vrmBounds.headY + 0.23 : 0.86;
      const height = top - floor;
      centerY = floor + height * 0.51;
      distance = Math.max(height * 1.15, height * 0.77 / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    } else if (vrmBounds) {
      camera.fov = tall ? 28 : 24;
      const bottom = vrmBounds.hipsY - 0.22;
      const height = Math.max(0.6, vrmBounds.headY + 0.2 - bottom);
      centerY = bottom + height * 0.52;
      distance = Math.max(height * (tall ? 1.02 : 1.12), (tall ? 0.95 : 1.15) / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    } else camera.fov = tall ? 34 : 28;
    camera.position.set(0, !dancing && !vrmBounds ? 0.05 : centerY + 0.04, distance + (vrmBounds?.headZ || 0));
    camera.lookAt(0, centerY, 0);
    camera.updateProjectionMatrix();
    lookTarget.position.copy(camera.position);
    floorShadow.position.y = floor;
    floorShadow.visible = dancing || Boolean(vrmBounds);
  }
  function clearVrm() {
    if (!s.vrm) return;
    stageRoot.remove(s.vrm.scene);
    releaseVrm();
    releaseVrm = null;
    vrmBounds = null;
    s.vrm = null;
  }
  function useBuiltIn(id = "builtin") {
    const pick = BUILT_IN_AVATARS.find((entry) => entry.id === id) || BUILT_IN_AVATARS[0];
    if (!s.vrm && s.avatarId === pick.id) return;
    clearVrm();
    clearOutfit?.();
    for (const [part, color] of Object.entries(pick.colors)) palette[part].color.setHex(color);
    nose.material.color.copy(skin.color).multiplyScalar(0.83);
    const bob = pick.hairStyle === "bob";
    const visible = pick.hairStyle !== "hidden";
    cap.visible = back.visible = fringe.visible = visible;
    back.position.y = bob ? 0.16 : 0.215;
    back.scale.y = bob ? 1.27 : 1.03;
    back.position.z = bob ? -0.1 : -0.055;
    back.scale.z = bob ? 0.69 : 0.84;
    for (const lock of hairLocks) {
      lock.visible = visible;
      lock.scale.y = bob ? 1.9 : 1;
      lock.position.y = bob ? 0.235 : 0.31;
    }
    clearOutfit = pick.id === "builtin" ? null : dressCharacter(pick.id, [headPivot, chest, RA.hand, LA.hand], palette);
    s.avatarId = pick.id;
    built.visible = true;
    frameStage();
  }

  /* ---------------------------------------------------------------- size, touch, start and stop */
  function resize() {
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    frameStage();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  canvas.addEventListener("pointermove", (event) => {
    const r = canvas.getBoundingClientRect();
    s.pointer = { x: ((event.clientX - r.left) / r.width - 0.5) * 2, y: -((event.clientY - r.top) / r.height - 0.5) * 2, at: performance.now() };
  });
  canvas.addEventListener("pointerdown", (event) => {
    const r = canvas.getBoundingClientRect();
    const y = (event.clientY - r.top) / r.height;
    s.pointer = { x: ((event.clientX - r.left) / r.width - 0.5) * 2, y: -(y - 0.5) * 2, at: performance.now() };
    if (s.mode !== "idle" || DANCE_BY_ID.has(s.gesture)) return;
    if (y < 0.4) { setMood("happy", 1800); startGesture("nod"); } else startGesture("wave");
  });
  drawMouth(s.mouth);
  frame();

  return {
    setMode(mode) { s.mode = mode; if (mode !== "speak") s.speak = null; },
    setLevel(value) { s.level = value; },
    setMood,
    gesture: startGesture,
    stopGesture,
    get currentGesture() { return s.gesture; },
    speakStart, speakAt, speakLevel, speakEnd,
    loadVrm, useBuiltIn,
    get usingVrm() { return Boolean(s.vrm); },
    get avatarId() { return s.avatarId; },
    setActive(on) {
      if (on === s.active) return;
      s.active = on;
      if (on) { lastFrame = performance.now(); frame(); }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    },
    dispose() { s.active = false; if (raf) cancelAnimationFrame(raf); raf = 0; ro.disconnect(); clearVrm(); clearOutfit?.(); renderer.dispose(); },
    _state: s,
    _pose: pose,
    _rig: rig,
  };
}
