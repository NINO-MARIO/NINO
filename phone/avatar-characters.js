import * as THREE from "three";

function character(id, name, th, en, colors, hairStyle = "short") {
  const [skin, shirt, trim, hair, iris, trousers] = colors;
  return { id, name, th, en, hairStyle, colors: { skin, shirt, trim, hair, iris, trousers } };
}

export const BUILT_IN_AVATARS = [
  character("builtin", "ADTRA", "ตัวละครดั้งเดิม", "Original", [0xf5c9a6, 0x2563eb, 0xf4f8ff, 0x2b1d17, 0x3a5f95, 0x26344e]),
  character("luna", "Luna", "นักบินอวกาศ", "Astronaut", [0xd9a88b, 0xe9f1f8, 0x1c9fbc, 0x342843, 0x7459a0, 0x485b77], "bob"),
  character("nami", "Nami", "กะลาสี", "Sailor", [0xf4c6af, 0x107d98, 0xfff0bf, 0x243c56, 0x226663, 0x1f3d63], "bob"),
  character("kiri", "Kiri", "นักสำรวจป่า", "Forest scout", [0xa97053, 0x397250, 0xd5d77e, 0x241b20, 0x463923, 0x3f4b32]),
  character("ember", "Ember", "ดีเจ", "DJ", [0xbd826a, 0x532b8e, 0xf766b1, 0x5a234b, 0x463267, 0x271e3b], "bob"),
  character("nova", "Nova", "หุ่นยนต์", "Robot", [0xb5c7d4, 0x3a5367, 0x5de7de, 0x26354e, 0x007d87, 0x42536a], "hidden"),
  character("mali", "Mali", "นักจัดดอกไม้", "Florist", [0x9d6050, 0xffb964, 0xffdf89, 0x312020, 0x3b292a, 0x905669]),
  character("sora", "Sora", "นักเต้นสตรีต", "Street dancer", [0xf2c39b, 0xc43c57, 0xfbc675, 0x2d252d, 0x494346, 0x29303c]),
  character("rin", "Rin", "จิ้งจอกนักเดินทาง", "Fox explorer", [0xf4c2a0, 0xb55035, 0xffdab5, 0x9d472c, 0x844a26, 0x54403f], "bob"),
  character("pim", "Pim", "นักบัลเลต์", "Ballet dancer", [0xd99782, 0xcd5396, 0xfcc0d7, 0x291e23, 0x47333b, 0xa74d89]),
  character("aki", "Aki", "นักสำรวจหิมะ", "Snow explorer", [0xe8ae98, 0x255c91, 0xfab455, 0x3b2924, 0x336772, 0x34364b]),
  character("fah", "Fah", "นักเดินป่าชุดกันฝน", "Rain hiker", [0xa9795e, 0xe9b544, 0x304e5a, 0x19191d, 0x58413b, 0x304858]),
  character("mira", "Mira", "นักมายากล", "Magician", [0xd69b82, 0x552358, 0xf4c67f, 0x241326, 0x4c392e, 0x2d1f3b], "bob"),
  character("chai", "Chai", "นักกีฬา", "Athlete", [0xb57962, 0x1f7955, 0xffe9cb, 0x382925, 0x4f3824, 0x1d3437]),
  // 4.52 — more characters (each with its own outfit below).
  character("chef", "Pao", "เชฟ", "Chef", [0xe9b896, 0xf8fafc, 0xdc2626, 0x2f2522, 0x4a3426, 0x1f2937]),
  character("doctor", "Nara", "หมอ", "Doctor", [0xd8a487, 0xf1f5f9, 0x0ea5e9, 0x1c1714, 0x3b2c22, 0x334155], "bob"),
  character("firefighter", "Tong", "นักดับเพลิง", "Firefighter", [0xc68a6b, 0xb91c1c, 0xfacc15, 0x231a17, 0x3f2d23, 0x1f2937]),
  character("pirate", "Jack", "โจรสลัด", "Pirate", [0xd4a07e, 0x7f1d1d, 0xf5f5f4, 0x111111, 0x3b2a1e, 0x292524]),
  character("knight", "Arthur", "อัศวิน", "Knight", [0xe5b190, 0x94a3b8, 0xfbbf24, 0x4a3b2a, 0x335f8a, 0x475569]),
  character("ninja", "Kage", "นินจา", "Ninja", [0xe2b08f, 0x18181b, 0xdc2626, 0x0a0a0a, 0x2b2b2b, 0x18181b], "hidden"),
  character("wizard", "Merlin", "พ่อมด", "Wizard", [0xe5b896, 0x4c1d95, 0xfde047, 0xd6d3d1, 0x4f46e5, 0x312e81]),
  character("farmer", "Dee", "ชาวนา", "Farmer", [0xb27d5c, 0x1d4ed8, 0xd97706, 0x231a14, 0x3a2a1c, 0x1e3a5f]),
  character("rockstar", "Rocky", "ร็อกสตาร์", "Rock star", [0xe8b493, 0x111827, 0xef4444, 0x7c2d12, 0x1f2937, 0x111827], "bob"),
  character("princess", "Ploy", "เจ้าหญิง", "Princess", [0xf1c3a5, 0xf472b6, 0xfde68a, 0x3b2318, 0x6b4f3a, 0xdb2777], "bob"),
  character("scientist", "Ken", "นักวิทยาศาสตร์", "Scientist", [0xe0ad8c, 0xffffff, 0x22c55e, 0x52525b, 0x3f3f46, 0x334155]),
  character("cowboy", "Dusty", "คาวบอย", "Cowboy", [0xc98f6c, 0xb45309, 0x78350f, 0x3f2a1d, 0x4b3621, 0x1e3a8a]),
];

/* Each outfit shares the talking rig. Only the selected outfit has meshes. */
export function dressCharacter(id, anchors, { shirt, trim, hair, trousers }) {
  const [head, chest, rightWrist, leftWrist] = anchors.map((anchor) => {
    const group = new THREE.Group();
    anchor.add(group);
    return group;
  });
  const groups = [head, chest, rightWrist, leftWrist];
  const geometry = new Set();
  const add = (group, shape, paint, x, y, z) => {
    geometry.add(shape);
    const piece = new THREE.Mesh(shape, paint);
    piece.position.set(x, y, z);
    group.add(piece);
    return piece;
  };
  const ellipsoid = (group, paint, x, y, z, sx, sy, sz) => {
    const piece = add(group, new THREE.SphereGeometry(1, 18, 12), paint, x, y, z);
    piece.scale.set(sx, sy, sz);
    return piece;
  };
  const box = (group, paint, x, y, z, w, h, d) => add(group, new THREE.BoxGeometry(w, h, d), paint, x, y, z);
  const band = (group, paint, y, radius, width) => add(group, new THREE.CylinderGeometry(radius, radius, width, 20), paint, 0, y, 0);
  const badge = (paint, x, y, width) => box(chest, paint, x, y, 0.177, width, 0.09, 0.025);
  const cap = (paint, x, y, z, radius) => add(head, new THREE.SphereGeometry(radius, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint, x, y, z);
  const cuffs = () => [rightWrist, leftWrist].forEach((wrist) => band(wrist, trim, 0.06, 0.053, 0.05));

  const outfits = {
    luna() {
      const collar = add(chest, new THREE.TorusGeometry(0.113, 0.022, 8, 24), trim, 0, 0.105, 0);
      collar.rotation.x = Math.PI / 2;
      ellipsoid(chest, trousers, 0, -0.29, -0.19, 0.22, 0.36, 0.13);
      badge(trousers, 0, -0.24, 0.19);
      for (const x of [-0.052, 0.052]) ellipsoid(chest, trim, x, -0.24, 0.196, 0.025, 0.021, 0.014);
      // An open face ring leaves the mouth and eyes visible for speech.
      const ring = add(head, new THREE.TorusGeometry(0.258, 0.021, 10, 32), trim, 0, 0.249, 0.061);
      ring.scale.set(1, 1.13, 1);
      cuffs();
    },
    nami() {
      const crown = cap(trim, 0, 0.47, -0.026, 0.193);
      crown.scale.set(1, 0.43, 1);
      band(head, shirt, 0.466, 0.193, 0.026);
      ellipsoid(head, trim, 0, 0.471, 0.063, 0.199, 0.024, 0.197);
      for (const side of [-1, 1]) box(chest, trim, side * 0.105, -0.04, 0.145, 0.045, 0.32, 0.046).rotation.z = side * -0.68;
      ellipsoid(chest, trim, 0, -0.156, 0.191, 0.047, 0.042, 0.021);
    },
    kiri() {
      const leaf = ellipsoid(head, trim, -0.168, 0.51, -0.012, 0.037, 0.15, 0.025);
      leaf.rotation.z = 0.72;
      band(head, shirt, 0.397, 0.236, 0.047).scale.z = 0.97;
      const strap = box(chest, trousers, 0.005, -0.27, 0.182, 0.075, 0.71, 0.03);
      strap.rotation.z = -0.57;
      box(chest, trim, 0.17, -0.5, 0.16, 0.19, 0.15, 0.11);
    },
    ember() {
      add(head, new THREE.TorusGeometry(0.239, 0.023, 8, 28, Math.PI), trousers, 0, 0.287, -0.01);
      for (const side of [-1, 1]) {
        ellipsoid(head, trim, side * 0.233, 0.255, -0.012, 0.055, 0.088, 0.075);
        ellipsoid(head, shirt, side * 0.274, 0.255, -0.012, 0.02, 0.059, 0.055);
      }
      for (const [i, height] of [0.08, 0.16, 0.23, 0.13, 0.097].entries()) {
        box(chest, trim, (i - 2) * 0.046, -0.24, 0.181, 0.026, height, 0.025);
      }
      cuffs();
    },
    nova() {
      box(head, hair, 0, 0.289, -0.071, 0.49, 0.434, 0.225);
      box(head, shirt, 0, 0.429, 0.072, 0.49, 0.125, 0.29);
      box(head, trim, 0, 0.427, 0.218, 0.35, 0.018, 0.016);
      cap(shirt, 0, 0.475, -0.028, 0.183).scale.y = 0.35;
      box(head, hair, 0.13, 0.525, -0.061, 0.018, 0.14, 0.018).rotation.z = -0.21;
      ellipsoid(head, trim, 0.144, 0.606, -0.061, 0.03, 0.03, 0.03);
      for (const side of [-1, 1]) box(head, trim, side * 0.241, 0.248, 0.004, 0.061, 0.118, 0.105);
      badge(trousers, 0, -0.22, 0.18);
      box(chest, trim, 0, -0.22, 0.198, 0.106, 0.018, 0.026);
      cuffs();
    },
    mali() {
      for (const side of [-1, 1]) ellipsoid(head, hair, side * 0.166, 0.447, -0.114, 0.139, 0.126, 0.132);
      for (let i = 0; i < 5; i += 1) {
        const angle = i * Math.PI * 2 / 5;
        ellipsoid(head, trim, -0.173 + 0.039 * Math.cos(angle), 0.421 + 0.039 * Math.sin(angle), 0.15, 0.031, 0.031, 0.02);
      }
      ellipsoid(head, shirt, -0.173, 0.421, 0.172, 0.023, 0.023, 0.014);
      box(chest, trousers, 0, -0.38, 0.171, 0.31, 0.52, 0.062);
      for (const side of [-1, 1]) box(chest, trousers, side * 0.14, -0.032, 0.14, 0.053, 0.24, 0.047);
      badge(trim, -0.078, -0.46, 0.093);
    },
    sora() {
      cap(shirt, 0, 0.384, -0.026, 0.245).scale.set(1, 0.63, 1);
      const brim = ellipsoid(head, trim, 0.072, 0.413, 0.145, 0.206, 0.026, 0.169);
      brim.rotation.y = 0.25;
      brim.rotation.z = -0.14;
      for (const side of [-1, 1]) box(chest, trim, side * 0.112, -0.205, 0.17, 0.043, 0.374, 0.035).rotation.z = side * -0.48;
      cuffs();
    },
    rin() {
      for (const side of [-1, 1]) {
        const ear = add(head, new THREE.ConeGeometry(0.1, 0.24, 6), hair, side * 0.168, 0.493, -0.051);
        ear.rotation.z = -side * 0.32;
        const inside = add(head, new THREE.ConeGeometry(0.059, 0.15, 5), trim, side * 0.171, 0.5, 0.01);
        inside.rotation.z = -side * 0.32;
      }
      const scarf = add(chest, new THREE.ConeGeometry(0.171, 0.25, 3), trim, 0, -0.001, 0.106);
      scarf.rotation.z = Math.PI;
      scarf.scale.z = 0.48;
      ellipsoid(chest, hair, 0.05, -0.76, -0.235, 0.124, 0.22, 0.153).rotation.z = -0.42;
    },
    pim() {
      ellipsoid(head, hair, 0, 0.506, -0.118, 0.118, 0.121, 0.106);
      const band = add(head, new THREE.TorusGeometry(0.083, 0.011, 8, 22), trim, 0, 0.538, -0.106);
      band.rotation.x = Math.PI / 2;
      const skirt = add(chest, new THREE.CylinderGeometry(0.248, 0.431, 0.24, 22), trim, 0, -0.805, 0);
      skirt.scale.z = 0.74;
      ellipsoid(chest, shirt, 0, -0.099, 0.184, 0.068, 0.054, 0.027);
    },
    aki() {
      cap(shirt, 0, 0.389, -0.031, 0.252).scale.y = 0.75;
      band(head, trim, 0.389, 0.249, 0.074).position.z = -0.028;
      ellipsoid(head, trim, 0, 0.598, -0.03, 0.063, 0.057, 0.056);
      const scarf = add(chest, new THREE.TorusGeometry(0.094, 0.037, 10, 22), trim, 0, 0.122, 0.022);
      scarf.rotation.x = Math.PI / 2;
      box(chest, trim, -0.077, -0.126, 0.147, 0.109, 0.32, 0.074).rotation.z = -0.16;
    },
    fah() {
      const hood = ellipsoid(head, shirt, 0, 0.281, -0.143, 0.283, 0.302, 0.178);
      hood.rotation.x = 0.17;
      box(chest, trim, 0, -0.322, 0.183, 0.021, 0.67, 0.016);
      for (const side of [-1, 1]) {
        box(chest, trim, side * 0.148, -0.455, 0.181, 0.138, 0.09, 0.022).rotation.z = -side * 0.13;
      }
      cuffs();
    },
    mira() {
      const brim = add(head, new THREE.CylinderGeometry(0.243, 0.243, 0.029, 24), trousers, 0, 0.465, -0.019);
      brim.rotation.z = 0.12;
      const crown = add(head, new THREE.CylinderGeometry(0.143, 0.166, 0.192, 24), trousers, -0.015, 0.549, -0.019);
      crown.rotation.z = 0.12;
      band(head, trim, 0.474, 0.164, 0.029).position.z = -0.019;
      for (const side of [-1, 1]) {
        const lapel = box(chest, trim, side * 0.086, -0.095, 0.167, 0.037, 0.24, 0.02);
        lapel.rotation.z = side * 0.45;
      }
      ellipsoid(chest, trim, 0, -0.291, 0.183, 0.017, 0.017, 0.01);
    },
    chai() {
      band(head, trim, 0.388, 0.253, 0.047).scale.z = 0.91;
      for (const side of [-1, 1]) {
        box(chest, trim, side * 0.128, -0.06, 0.163, 0.038, 0.21, 0.023).rotation.z = side * 0.16;
      }
      const stripe = box(chest, trousers, 0, -0.263, 0.181, 0.4, 0.079, 0.024);
      stripe.rotation.z = 0.1;
      cuffs();
    },
    // 4.52 outfits
    chef() {
      add(head, new THREE.CylinderGeometry(0.17, 0.2, 0.26, 20), shirt, 0, 0.58, -0.02);
      ellipsoid(head, shirt, 0, 0.72, -0.02, 0.22, 0.09, 0.2);
      for (const y of [-0.08, -0.2, -0.32]) ellipsoid(chest, trim, 0.05, y, 0.19, 0.018, 0.018, 0.012);
      const scarf = add(chest, new THREE.TorusGeometry(0.1, 0.03, 8, 22), trim, 0, 0.115, 0.01);
      scarf.rotation.x = Math.PI / 2;
    },
    doctor() {
      for (const side of [-1, 1]) box(chest, shirt, side * 0.12, -0.3, 0.17, 0.12, 0.6, 0.03).rotation.z = side * 0.05;
      const tube = add(chest, new THREE.TorusGeometry(0.09, 0.012, 8, 24, Math.PI), trim, 0, 0.0, 0.19);
      tube.rotation.z = Math.PI;
      ellipsoid(chest, trim, 0.06, -0.12, 0.2, 0.025, 0.025, 0.015);
      badge(trim, -0.09, -0.1, 0.06);
    },
    firefighter() {
      cap(trim, 0, 0.4, -0.02, 0.26).scale.y = 0.7;
      ellipsoid(head, trim, 0, 0.42, 0.12, 0.28, 0.025, 0.2);
      badge(trim, 0, 0.42, 0.08).position.set(0, 0.5, 0.2);
      for (const y of [-0.2, -0.45]) box(chest, trim, 0, y, 0.18, 0.4, 0.04, 0.02);
      cuffs();
    },
    pirate() {
      const hat = add(head, new THREE.ConeGeometry(0.3, 0.16, 3), trousers, 0, 0.5, -0.02);
      hat.rotation.x = Math.PI / 2;
      hat.rotation.z = Math.PI / 2;
      hat.scale.set(1, 1, 0.4);
      box(head, trousers, 0.08, 0.27, 0.215, 0.07, 0.05, 0.01);
      box(head, trousers, 0, 0.3, 0.2, 0.28, 0.012, 0.01).rotation.z = -0.4;
      box(chest, trim, 0, -0.42, 0.18, 0.42, 0.06, 0.02);
    },
    knight() {
      cap(shirt, 0, 0.36, -0.02, 0.27).scale.y = 0.85;
      box(head, shirt, 0, 0.34, 0.2, 0.06, 0.2, 0.02);
      const plume = ellipsoid(head, trim, 0, 0.68, -0.08, 0.04, 0.12, 0.09);
      plume.rotation.x = -0.4;
      box(chest, trim, 0, -0.2, 0.19, 0.06, 0.32, 0.015);
      box(chest, trim, 0, -0.13, 0.195, 0.22, 0.05, 0.015);
      cuffs();
    },
    ninja() {
      band(head, shirt, 0.24, 0.24, 0.16);
      band(head, trim, 0.42, 0.252, 0.05);
      for (const side of [-1, 1]) {
        const tail = box(head, trim, side * 0.06 - 0.17, 0.42, -0.24, 0.04, 0.2, 0.02);
        tail.rotation.z = 0.6 * side;
      }
      box(chest, trim, 0, -0.5, 0.18, 0.4, 0.06, 0.02);
    },
    wizard() {
      const hat = add(head, new THREE.ConeGeometry(0.22, 0.55, 20), shirt, 0, 0.72, -0.03);
      hat.rotation.z = 0.12;
      add(head, new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), shirt, 0, 0.46, -0.02);
      for (let i = 0; i < 4; i += 1) ellipsoid(head, trim, -0.05 + 0.04 * i, 0.6 + 0.06 * i, 0.12 - 0.02 * i, 0.018, 0.018, 0.01);
      ellipsoid(head, hair, 0, 0.13, 0.19, 0.12, 0.13, 0.06);
      cuffs();
    },
    farmer() {
      const brim = add(head, new THREE.CylinderGeometry(0.36, 0.36, 0.02, 24), trim, 0, 0.45, -0.02);
      brim.rotation.x = 0.06;
      add(head, new THREE.ConeGeometry(0.2, 0.18, 24), trim, 0, 0.55, -0.02);
      for (const side of [-1, 1]) box(chest, trousers, side * 0.11, -0.15, 0.17, 0.05, 0.38, 0.02);
    },
    rockstar() {
      const guitar = ellipsoid(chest, trim, 0.06, -0.42, 0.24, 0.17, 0.12, 0.04);
      guitar.rotation.z = 0.5;
      box(chest, hair, -0.14, -0.22, 0.25, 0.32, 0.03, 0.02).rotation.z = 0.5;
      for (const x of [-0.1, -0.05, 0, 0.05, 0.1]) ellipsoid(chest, trim, x, 0.08, 0.18, 0.012, 0.012, 0.01);
      cuffs();
    },
    princess() {
      const crown = add(head, new THREE.CylinderGeometry(0.11, 0.13, 0.08, 6, 1, true), trim, 0, 0.56, -0.02);
      crown.scale.z = 0.9;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ellipsoid(head, trim, 0.12 * Math.cos(a), 0.62, -0.02 + 0.12 * Math.sin(a), 0.02, 0.03, 0.02);
      }
      const skirt = add(chest, new THREE.CylinderGeometry(0.22, 0.46, 0.5, 24), shirt, 0, -0.75, 0);
      skirt.scale.z = 0.8;
      ellipsoid(chest, trim, 0, -0.06, 0.19, 0.04, 0.04, 0.02);
    },
    scientist() {
      for (const side of [-1, 1]) {
        box(chest, shirt, side * 0.13, -0.3, 0.17, 0.12, 0.6, 0.03);
        ellipsoid(head, trousers, side * 0.085, 0.25, 0.215, 0.055, 0.045, 0.01);
      }
      box(head, trousers, 0, 0.255, 0.22, 0.05, 0.012, 0.01);
      const flask = add(chest, new THREE.ConeGeometry(0.04, 0.08, 12), trim, -0.11, -0.12, 0.2);
      flask.rotation.z = 0.2;
    },
    cowboy() {
      const brim = add(head, new THREE.CylinderGeometry(0.34, 0.34, 0.02, 24), trousers, 0, 0.46, -0.02);
      brim.scale.z = 0.8;
      const crown = add(head, new THREE.CylinderGeometry(0.15, 0.18, 0.17, 20), trousers, 0, 0.55, -0.02);
      crown.scale.z = 0.85;
      band(head, trim, 0.48, 0.176, 0.025).position.z = -0.02;
      const scarf = add(chest, new THREE.ConeGeometry(0.12, 0.16, 3), trim, 0, 0.03, 0.15);
      scarf.rotation.z = Math.PI;
      scarf.scale.z = 0.5;
    },
  };
  outfits[id]?.();

  return () => {
    groups.forEach((group) => group.removeFromParent());
    geometry.forEach((shape) => shape.dispose());
  };
}
