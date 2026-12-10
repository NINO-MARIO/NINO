/* One choreography for the built-in and VRM rigs. Angles are radians. */
const TURN = 2 * Math.PI;
const rhythm = (t, bpm) => t * bpm * TURN / 60;
const positive = (n) => Math.max(0, n);

export const DANCES = [
  { id: "dance", icon: "💃", th: "เต้นสลับข้าง", en: "Dance", pose(t) {
    const beat = rhythm(t, 56);
    const side = Math.sin(beat);
    return { rSz: -0.88 - 0.43 * side, lSz: 0.88 - 0.43 * side, rEx: -0.95 + 0.32 * side, lEx: -0.95 - 0.32 * side,
      rHipZ: -0.16 - 0.11 * side, lHipZ: 0.16 - 0.11 * side, rKnee: 0.3 * positive(side), lKnee: 0.3 * positive(-side),
      slide: 0.11 * side, sway: 0.1 * side, bob: 0.045 * Math.abs(Math.cos(beat)), hz: 0.075 * side };
  } },
  { id: "groove", icon: "🪩", th: "โยกตามจังหวะ", en: "Groove", pose(t) {
    const beat = rhythm(t, 37);
    const side = Math.sin(beat);
    return { rSx: -0.34 - 0.16 * side, lSx: -0.34 + 0.16 * side, rSz: -0.38 - 0.23 * side, lSz: 0.38 - 0.23 * side,
      rEx: -1.35, lEx: -1.35, rHipX: -0.12 * positive(side), lHipX: -0.12 * positive(-side),
      slide: 0.15 * side, swivel: 0.2 * side, sway: 0.14 * side, hx: 0.08 * Math.sin(beat * 2), bob: 0.03 * Math.abs(side) };
  } },
  { id: "two-step", icon: "👣", th: "ทูสเต็ป", en: "Two-step", pose(t) {
    const beat = rhythm(t, 29);
    const side = Math.sin(beat);
    const step = Math.abs(Math.sin(beat * 2));
    return { rSx: -0.45 * side, lSx: 0.45 * side, rEx: -0.62, lEx: -0.62,
      rHipZ: -0.12 - 0.26 * positive(-side) * step, lHipZ: 0.12 + 0.26 * positive(side) * step,
      rKnee: 0.38 * step * positive(side), lKnee: 0.38 * step * positive(-side), slide: 0.25 * side, sway: 0.09 * side, bob: 0.035 * step };
  } },
  { id: "shuffle", icon: "👟", th: "ชัฟเฟิล", en: "Shuffle", pose(t) {
    const beat = rhythm(t, 68);
    const side = Math.sin(beat);
    return { rSx: 0.38 * side - 0.24, lSx: -0.38 * side - 0.24, rSz: -0.3, lSz: 0.3, rEx: -1.28, lEx: -1.28,
      rHipX: -0.66 * side, lHipX: 0.66 * side, rKnee: 0.82 * positive(-side), lKnee: 0.82 * positive(side),
      lean: 0.1, turn: 0.17 * Math.sin(beat / 2), bob: 0.1 * Math.abs(side) };
  } },
  { id: "disco", icon: "✨", th: "ดิสโก้", en: "Disco", pose(t) {
    const beat = rhythm(t, 38);
    const side = Math.sin(beat);
    const reach = (1 + side) / 2;
    return { rSx: -0.35 - 0.4 * reach, lSx: -0.75 + 0.4 * reach, rSz: -0.2 - 1.95 * reach, lSz: 2.15 - 1.95 * reach,
      rEx: -1.2 + reach, lEx: -0.2 - reach, rHipZ: -0.19, lHipZ: 0.19, rKnee: 0.22 * reach, lKnee: 0.22 * (1 - reach),
      slide: 0.13 * side, sway: 0.14 * side, swivel: 0.35 * side, hy: 0.22 * side, bob: 0.05 * Math.abs(Math.cos(beat)) };
  } },
  { id: "robot", icon: "🤖", th: "โรบอต", en: "Robot", pose(t) {
    const beat = rhythm(t, 25);
    const hit = Math.tanh(4 * Math.sin(beat));
    const tick = Math.tanh(4 * Math.cos(beat * 2));
    return { rSx: -0.65 + 0.38 * tick, lSx: -0.65 - 0.38 * tick, rSz: -0.95 + 0.3 * hit, lSz: 0.95 + 0.3 * hit,
      rEx: -0.95 - 0.65 * hit, lEx: -0.95 + 0.65 * hit, rEz: -0.32 * tick, lEz: 0.32 * tick,
      rKnee: 0.24 * positive(hit), lKnee: 0.24 * positive(-hit), turn: 0.28 * hit, hy: -0.32 * hit, bob: -0.035 * tick };
  } },
  { id: "hip-hop", icon: "🎧", th: "ฮิปฮอป", en: "Hip-hop", pose(t) {
    const beat = rhythm(t, 46);
    const side = Math.sin(beat);
    const drop = Math.abs(Math.cos(beat));
    return { rSx: -0.55 - 0.56 * side, lSx: -0.55 + 0.56 * side, rSz: -0.54 - 0.27 * side, lSz: 0.54 - 0.27 * side,
      rEx: -1.12 + 0.42 * side, lEx: -1.12 - 0.42 * side, rHipZ: -0.24, lHipZ: 0.24,
      rHipX: -0.28 * drop, lHipX: -0.28 * drop, rKnee: 0.48 * drop, lKnee: 0.48 * drop,
      lean: 0.13 + 0.13 * drop, slide: 0.17 * side, bob: -0.13 * drop, hx: 0.14 * drop };
  } },
  { id: "samba", icon: "🥁", th: "แซมบ้า", en: "Samba", pose(t) {
    const beat = rhythm(t, 61);
    const side = Math.sin(beat);
    const back = Math.sin(beat * 2 + 0.6);
    return { rSx: -0.35 + 0.27 * side, lSx: -0.35 - 0.27 * side, rSz: -0.74 + 0.25 * back, lSz: 0.74 + 0.25 * back,
      rEx: -1.25 - 0.27 * side, lEx: -1.25 + 0.27 * side, rHipX: -0.32 * side, lHipX: 0.32 * side,
      rKnee: 0.5 * positive(-side), lKnee: 0.5 * positive(side), swivel: 0.3 * back, slide: 0.1 * side, bob: 0.045 * Math.abs(back) };
  } },
  { id: "waltz", icon: "🎻", th: "วอลทซ์", en: "Waltz", pose(t) {
    const beat = rhythm(t, 24);
    const side = Math.sin(beat);
    const rise = (1 - Math.cos(3 * beat)) / 2;
    return { rSx: -0.55, lSx: -0.35, rSz: -0.8, lSz: 1.1, rEx: -1.25, lEx: -0.62,
      rHipX: -0.27 * side, lHipX: 0.27 * side, rKnee: 0.26 * positive(side), lKnee: 0.26 * positive(-side),
      turn: 0.55 * Math.cos(beat), slide: 0.24 * side, sway: 0.09 * side, bob: 0.065 * rise, hz: -0.09 * side };
  } },
  { id: "twist", icon: "〰️", th: "ทวิสต์", en: "Twist", pose(t) {
    const beat = rhythm(t, 68);
    const side = Math.sin(beat);
    return { rSx: -0.45 - 0.28 * side, lSx: -0.45 + 0.28 * side, rSz: -0.55, lSz: 0.55, rEx: -1.54, lEx: -1.54,
      rHipZ: -0.24 + 0.13 * side, lHipZ: 0.24 + 0.13 * side, rKnee: 0.34 + 0.14 * side, lKnee: 0.34 - 0.14 * side,
      swivel: -0.38 * side, turn: 0.48 * side, lean: 0.12, bob: -0.07 + 0.045 * Math.cos(beat * 2) };
  } },
  { id: "moonwalk", icon: "🌙", th: "มูนวอล์ก", en: "Moonwalk", pose(t) {
    const beat = rhythm(t, 45);
    const side = Math.sin(beat);
    const stride = Math.cos(beat);
    return { rSx: -0.18 + 0.28 * side, lSx: -0.62, rSz: -0.15, lSz: 0.44, rEx: -0.45, lEx: -1.7,
      rHipX: 0.42 * stride, lHipX: -0.42 * stride, rKnee: 0.68 * positive(side), lKnee: 0.68 * positive(-side),
      turn: -0.94, slide: 0.28 * Math.sin(beat / 4), lean: 0.16, hx: 0.12, bob: -0.025 };
  } },
  { id: "ballet", icon: "🩰", th: "บัลเลต์", en: "Ballet", pose(t) {
    const beat = rhythm(t, 22);
    const side = Math.sin(beat);
    const reach = (1 + Math.cos(beat)) / 2;
    return { rSx: -0.12 - 0.25 * reach, lSx: -0.12 - 0.25 * reach, rSz: -1.4 - 1.14 * reach, lSz: 1.4 + 1.14 * reach,
      rEx: -0.32 - 0.22 * reach, lEx: -0.32 - 0.22 * reach, rHipZ: -0.35 * positive(-side), lHipZ: 0.35 * positive(side),
      rKnee: 0.2 * positive(-side), lKnee: 0.2 * positive(side), turn: 0.67 * side, sway: 0.07 * side, bob: 0.07 * reach };
  } },
  { id: "pop-lock", icon: "⚡", th: "ป๊อปแอนด์ล็อก", en: "Pop & lock", pose(t) {
    const beat = rhythm(t, 42);
    const side = Math.tanh(4 * Math.sin(beat));
    const hit = Math.pow(positive(Math.sin(beat * 3)), 3);
    return { rSx: -0.8 - 0.54 * side, lSx: -0.8 + 0.54 * side, rSz: -0.65 - 0.3 * side, lSz: 0.65 - 0.3 * side,
      rEx: -0.7 - 0.55 * side + 0.3 * hit, lEx: -0.7 + 0.55 * side + 0.3 * hit, rHipZ: -0.15, lHipZ: 0.15,
      rKnee: 0.22 * hit, lKnee: 0.22 * hit, lean: -0.18 * hit, swivel: 0.24 * side, slide: 0.12 * side, bob: 0.055 * hit };
  } },
  { id: "spin", icon: "🌀", th: "หมุนตัว", en: "Spin", pose(t) {
    const cycle = t / 3.1;
    const phase = cycle % 1;
    const sweep = (1 - Math.cos(phase * TURN)) / 2;
    const rotation = Math.floor(cycle) + phase * phase * (3 - 2 * phase);
    return { rSx: -0.62 * sweep, lSx: -0.62 * sweep, rSz: -1.2 + 0.86 * sweep, lSz: 1.2 - 0.86 * sweep,
      rEx: -0.25 - sweep, lEx: -0.25 - sweep, rHipX: -0.3 * sweep, rHipZ: 0.11 * sweep, rKnee: 0.36 * sweep,
      turn: rotation * TURN, bob: 0.07 * sweep, hz: 0.08 * sweep };
  } },
  { id: "charleston", icon: "🎺", th: "ชาร์ลสตัน", en: "Charleston", pose(t) {
    const beat = rhythm(t, 52);
    const kick = Math.sin(beat);
    const heel = Math.sin(beat * 2);
    return { rSx: 0.45 * kick, lSx: -0.45 * kick, rEx: -0.82, lEx: -0.82, rSz: -0.31, lSz: 0.31,
      rHipX: -0.56 * kick, lHipX: 0.56 * kick, rHipZ: 0.15 * heel, lHipZ: -0.15 * heel,
      rKnee: 0.42 * positive(-kick), lKnee: 0.42 * positive(kick), bob: 0.041 * Math.abs(heel), swivel: 0.12 * heel };
  } },
  { id: "swing", icon: "🎷", th: "สวิง", en: "Swing", pose(t) {
    const beat = rhythm(t, 43);
    const side = Math.sin(beat);
    const swing = Math.cos(beat);
    return { rSx: -0.4 - 0.49 * swing, lSx: -0.4 + 0.49 * swing, rEx: -1.0 - 0.4 * side, lEx: -1.0 + 0.4 * side,
      rSz: -0.59 - 0.29 * side, lSz: 0.59 - 0.29 * side, rHipX: 0.28 * swing, lHipX: -0.28 * swing,
      rKnee: 0.33 * positive(side), lKnee: 0.33 * positive(-side), slide: 0.24 * side, turn: 0.39 * side, bob: 0.06 * Math.abs(swing) };
  } },
  { id: "hula", icon: "🌺", th: "ฮูลา", en: "Hula", pose(t) {
    const beat = rhythm(t, 27);
    const side = Math.sin(beat);
    const sweep = Math.cos(beat);
    return { rSz: -1.25 - 0.6 * side, lSz: 1.25 - 0.6 * side, rSx: -0.36 + 0.14 * sweep, lSx: -0.36 - 0.14 * sweep,
      rEx: -1.0 + 0.61 * side, lEx: -1.0 - 0.61 * side, rEz: -0.33 * sweep, lEz: 0.33 * sweep,
      rKnee: 0.27 + 0.18 * side, lKnee: 0.27 - 0.18 * side, slide: 0.17 * side, sway: 0.17 * side, hy: 0.18 * side };
  } },
  { id: "jump-step", icon: "🎵", th: "กระโดดสลับเท้า", en: "Jump step", pose(t) {
    const beat = rhythm(t, 60);
    const side = Math.sin(beat);
    const jump = Math.abs(side);
    return { rSx: -0.25 - 0.65 * side, lSx: -0.25 + 0.65 * side, rSz: -0.55, lSz: 0.55, rEx: -0.93, lEx: -0.93,
      rHipX: -0.45 * positive(side), lHipX: -0.45 * positive(-side), rKnee: 0.18 + 0.42 * positive(side),
      lKnee: 0.18 + 0.42 * positive(-side), bob: 0.17 * jump, slide: 0.13 * side, lean: 0.09 * jump };
  } },
  // 4.52 — more dances. The same joints as above; every dance plays on the built-in and VRM characters alike.
  { id: "thai-ramwong", icon: "🪷", th: "รำวง", en: "Ramwong", pose(t) {
    const beat = rhythm(t, 30);
    const side = Math.sin(beat);
    const wrist = Math.sin(beat * 2);
    return { rSx: -0.55 - 0.2 * side, lSx: -0.55 + 0.2 * side, rSz: -0.95 - 0.25 * side, lSz: 0.95 - 0.25 * side,
      rEx: -1.6 + 0.2 * side, lEx: -1.6 - 0.2 * side, rEz: -0.5 * wrist, lEz: 0.5 * wrist,
      rKnee: 0.22 + 0.12 * positive(side), lKnee: 0.22 + 0.12 * positive(-side), slide: 0.08 * side, turn: 0.35 * side, sway: 0.06 * side, bob: 0.03 * Math.abs(wrist) };
  } },
  { id: "k-pop", icon: "🎤", th: "เคป๊อป", en: "K-pop", pose(t) {
    const beat = rhythm(t, 64);
    const side = Math.tanh(3 * Math.sin(beat));
    const hit = Math.pow(positive(Math.sin(beat * 2)), 2);
    return { rSx: -1.2 * hit - 0.2, lSx: -0.2 + 0.4 * side, rSz: -0.4 - 0.5 * side, lSz: 0.4 - 0.5 * side,
      rEx: -1.1 + 0.5 * hit, lEx: -1.3, rHipZ: -0.12 - 0.1 * side, lHipZ: 0.12 - 0.1 * side,
      rKnee: 0.3 * hit, lKnee: 0.3 * hit, slide: 0.16 * side, swivel: 0.2 * side, hz: 0.08 * side, bob: 0.06 * hit };
  } },
  { id: "cha-cha", icon: "💃", th: "ชะชะช่า", en: "Cha-cha", pose(t) {
    const beat = rhythm(t, 58);
    const side = Math.sin(beat);
    const quick = Math.sin(beat * 3);
    return { rSx: -0.5, lSx: -0.3, rSz: -0.9 + 0.2 * side, lSz: 1.25, rEx: -1.2, lEx: -0.5,
      rHipX: -0.3 * positive(quick), lHipX: -0.3 * positive(-quick), rKnee: 0.35 * positive(quick), lKnee: 0.35 * positive(-quick),
      swivel: 0.32 * side, slide: 0.14 * side, sway: 0.12 * side, bob: 0.03 * Math.abs(quick) };
  } },
  { id: "salsa", icon: "🌶️", th: "ซัลซ่า", en: "Salsa", pose(t) {
    const beat = rhythm(t, 54);
    const side = Math.sin(beat);
    const step = Math.cos(beat);
    return { rSx: -0.6 - 0.2 * step, lSx: -0.6 + 0.2 * step, rSz: -0.7, lSz: 0.7, rEx: -1.4 + 0.25 * side, lEx: -1.4 - 0.25 * side,
      rHipX: 0.4 * step, lHipX: -0.4 * step, rKnee: 0.4 * positive(step), lKnee: 0.4 * positive(-step),
      swivel: 0.28 * side, turn: 0.2 * side, slide: 0.1 * step, bob: 0.035 * Math.abs(side) };
  } },
  { id: "tango", icon: "🌹", th: "แทงโก้", en: "Tango", pose(t) {
    const beat = rhythm(t, 20);
    const side = Math.sin(beat);
    const snap = Math.tanh(5 * Math.cos(beat));
    return { rSx: -0.9, lSx: -0.5, rSz: -0.75, lSz: 1.45, rEx: -0.6, lEx: -1.0,
      rHipX: -0.5 * positive(snap), lHipX: 0.35 * positive(-snap), rKnee: 0.5 * positive(snap), lKnee: 0.2,
      turn: 0.5 * snap, slide: 0.3 * side, lean: 0.1, hy: -0.35 * snap };
  } },
  { id: "breakdance", icon: "🔥", th: "เบรกแดนซ์", en: "Breakdance", pose(t) {
    const beat = rhythm(t, 70);
    const side = Math.sin(beat);
    const drop = positive(Math.sin(beat / 2));
    return { rSx: -0.4 - 0.8 * drop, lSx: -0.4 - 0.8 * drop, rSz: -1.1 * side - 0.3, lSz: 1.1 * side + 0.3, rEx: -1.0, lEx: -1.0,
      rHipX: -0.6 * drop, lHipX: -0.6 * drop, rKnee: 1.1 * drop, lKnee: 1.1 * drop,
      turn: 0.8 * side, lean: 0.28 * drop, bob: -0.18 * drop + 0.04 * Math.abs(side) };
  } },
  { id: "cossack", icon: "🪆", th: "คอสแซค", en: "Cossack", pose(t) {
    const beat = rhythm(t, 66);
    const kick = Math.sin(beat);
    return { rSx: -0.3, lSx: -0.3, rSz: -1.45, lSz: 1.45, rEx: -1.8, lEx: -1.8,
      rHipX: -1.0 * positive(kick), lHipX: -1.0 * positive(-kick), rKnee: 1.2 - 1.0 * positive(kick), lKnee: 1.2 - 1.0 * positive(-kick),
      bob: -0.16, lean: -0.05, slide: 0.05 * kick };
  } },
  { id: "floss", icon: "🧵", th: "ฟลอส", en: "Floss", pose(t) {
    const beat = rhythm(t, 80);
    const side = Math.sin(beat);
    const back = Math.sin(beat * 2);
    return { rSx: 0.35 * back, lSx: 0.35 * back, rSz: -0.35 + 0.45 * side, lSz: 0.35 + 0.45 * side, rEx: -0.15, lEx: -0.15,
      swivel: -0.3 * side, slide: 0.05 * side, bob: 0.02 * Math.abs(back), rKnee: 0.12, lKnee: 0.12 };
  } },
  { id: "wave-dance", icon: "🌊", th: "คลื่นแขน", en: "Arm wave", pose(t) {
    const beat = rhythm(t, 36);
    const a = Math.sin(beat);
    const b = Math.sin(beat - 1.2);
    return { rSz: -1.55 - 0.25 * a, lSz: 1.55 - 0.25 * b, rSx: -0.1, lSx: -0.1, rEx: -0.5 - 0.5 * b, lEx: -0.5 - 0.5 * a,
      rEz: 0.4 * b, lEz: -0.4 * a, sway: 0.08 * a, hz: 0.1 * b, bob: 0.02 * Math.abs(a) };
  } },
  { id: "march", icon: "🥁", th: "เดินสวนสนาม", en: "March", pose(t) {
    const beat = rhythm(t, 56);
    const step = Math.sin(beat);
    return { rSx: 0.55 * step, lSx: -0.55 * step, rSz: -0.15, lSz: 0.15, rEx: -0.25, lEx: -0.25,
      rHipX: -0.75 * positive(step), lHipX: -0.75 * positive(-step), rKnee: 0.95 * positive(step), lKnee: 0.95 * positive(-step),
      bob: 0.04 * Math.abs(step), lean: -0.03 };
  } },
  { id: "cheerleader", icon: "📣", th: "เชียร์ลีดเดอร์", en: "Cheerleader", pose(t) {
    const beat = rhythm(t, 60);
    const up = positive(Math.sin(beat));
    const side = Math.sin(beat / 2);
    return { rSz: -0.6 - 1.4 * up, lSz: 0.6 + 1.4 * positive(-Math.sin(beat)), rSx: -0.2, lSx: -0.2, rEx: -0.1, lEx: -0.1,
      rHipX: -0.5 * up, rKnee: 0.8 * up, lKnee: 0.1, bob: 0.08 * up, slide: 0.08 * side };
  } },
  { id: "zumba", icon: "🏋️", th: "ซุมบ้า", en: "Zumba", pose(t) {
    const beat = rhythm(t, 66);
    const side = Math.sin(beat);
    const pump = Math.sin(beat * 2);
    return { rSx: -0.7 - 0.6 * positive(pump), lSx: -0.7 - 0.6 * positive(-pump), rSz: -0.6, lSz: 0.6, rEx: -1.4 + 0.6 * positive(pump), lEx: -1.4 + 0.6 * positive(-pump),
      rHipZ: -0.25 * positive(side), lHipZ: 0.25 * positive(-side), rKnee: 0.4 * positive(-side), lKnee: 0.4 * positive(side),
      slide: 0.2 * side, swivel: 0.25 * side, bob: 0.06 * Math.abs(pump) };
  } },
  { id: "hip-sway", icon: "🎶", th: "ส่ายสะโพก", en: "Hip sway", pose(t) {
    const beat = rhythm(t, 40);
    const side = Math.sin(beat);
    return { rSx: -0.25, lSx: -0.25, rSz: -0.35 - 0.15 * side, lSz: 0.35 - 0.15 * side, rEx: -0.6, lEx: -0.6,
      rKnee: 0.25 * positive(side), lKnee: 0.25 * positive(-side), swivel: 0.35 * side, sway: 0.2 * side, hz: -0.08 * side };
  } },
  { id: "jumping-jack", icon: "🤸", th: "กระโดดตบ", en: "Jumping jacks", pose(t) {
    const beat = rhythm(t, 70);
    const open = (1 - Math.cos(beat)) / 2;
    return { rSz: -0.2 - 2.4 * open, lSz: 0.2 + 2.4 * open, rSx: -0.1, lSx: -0.1, rEx: -0.1, lEx: -0.1,
      rHipZ: -0.32 * open, lHipZ: 0.32 * open, rKnee: 0.15 * (1 - open), lKnee: 0.15 * (1 - open), bob: 0.1 * Math.sin(beat * 2 + 1.5) };
  } },
  { id: "line-dance", icon: "🤠", th: "ไลน์แดนซ์", en: "Line dance", pose(t) {
    const beat = rhythm(t, 50);
    const side = Math.sin(beat);
    const heel = positive(Math.sin(beat * 2));
    return { rSx: -0.2, lSx: -0.2, rSz: -0.5, lSz: 0.5, rEx: -1.65, lEx: -1.65,
      rHipX: -0.45 * heel * positive(side), lHipX: -0.45 * heel * positive(-side), rKnee: 0.2 * heel, lKnee: 0.2 * heel,
      slide: 0.3 * side, turn: 0.25 * Math.sign(side) * Math.min(1, Math.abs(side) * 3), bob: 0.03 * heel };
  } },
  { id: "victory", icon: "🏆", th: "ฉลองชัย", en: "Victory", pose(t) {
    const beat = rhythm(t, 48);
    const pump = positive(Math.sin(beat));
    const side = Math.sin(beat / 2);
    return { rSz: -1.9 - 0.3 * pump, lSz: 0.5, rSx: -0.4, lSx: -0.6, rEx: -0.3 - 0.9 * (1 - pump), lEx: -1.7,
      rKnee: 0.2 * pump, lKnee: 0.2 * pump, bob: 0.07 * pump, turn: 0.3 * side, hx: -0.1 * pump };
  } },
];

export const DANCE_BY_ID = new Map(DANCES.map((dance) => [dance.id, dance]));
