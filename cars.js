// KRD Underground 3D — Sculpted 3D PBR Car Builder & Live Garage Customization
import * as THREE from "three";

export const CAR_DEFS = [
  {
    id: "skyline",
    name: "Skyline R34 GT-R",
    tag: "JDM Efsane",
    topSpeed: 268,
    accel: 1.04,
    driftGrip: 0.96,
    width: 1.92,
    length: 4.52,
    wheelBaseFront: 1.38,
    wheelBaseRear: -1.36,
    wheelRadius: 0.36,
    trackHalf: 0.93,
    spoilerZ: -2.02,
    spoilerY: 0.97,
    tailType: "quad",
  },
  {
    id: "gt3rs",
    name: "911 GT3 RS",
    tag: "Pist Canavarı",
    topSpeed: 282,
    accel: 1.08,
    driftGrip: 1.02,
    width: 1.98,
    length: 4.48,
    wheelBaseFront: 1.36,
    wheelBaseRear: -1.34,
    wheelRadius: 0.36,
    trackHalf: 0.96,
    spoilerZ: -2.0,
    spoilerY: 0.95,
    tailType: "lightbar",
  },
  {
    id: "supra",
    name: "Supra MK4",
    tag: "Turbo Drift",
    topSpeed: 274,
    accel: 1.05,
    driftGrip: 0.92,
    width: 1.94,
    length: 4.46,
    wheelBaseFront: 1.34,
    wheelBaseRear: -1.32,
    wheelRadius: 0.36,
    trackHalf: 0.94,
    spoilerZ: -1.98,
    spoilerY: 0.94,
    tailType: "oval",
  },
  {
    id: "doblo",
    name: "Doblo Turbo R",
    tag: "KRD Özel",
    topSpeed: 252,
    accel: 1.02,
    driftGrip: 0.94,
    width: 1.94,
    length: 4.38,
    wheelBaseFront: 1.36,
    wheelBaseRear: -1.34,
    wheelRadius: 0.37,
    trackHalf: 0.94,
    spoilerZ: -2.0,
    spoilerY: 1.56,
    tailType: "vertical",
  },
];

export const PAINT_DEFS = [
  { id: "navy", name: "Gece Laciverti", hex: "#28559a", metalness: 0.65, roughness: 0.24 },
  { id: "graphite", name: "Grafit Füme", hex: "#4a5360", metalness: 0.76, roughness: 0.24 },
  { id: "crimson", name: "Yarış Kırmızısı", hex: "#cc2e36", metalness: 0.58, roughness: 0.24 },
  { id: "matte", name: "Mat Siyah", hex: "#20242b", metalness: 0.22, roughness: 0.62 },
  { id: "pearl", name: "Sedef Beyaz", hex: "#d6dce5", metalness: 0.45, roughness: 0.24 },
  { id: "emerald", name: "Zümrüt Yeşili", hex: "#19634b", metalness: 0.70, roughness: 0.25 },
];

export const RIM_DEFS = [
  { id: "sport5", name: "5-Kol Sport", color: "#cfd6e0" },
  { id: "bbs", name: "Mesh BBS", color: "#d8b46a" },
  { id: "jdm6", name: "JDM 6-Kol", color: "#8c96a4" },
];

export const SPOILER_DEFS = [
  { id: "none", name: "Yok" },
  { id: "ducktail", name: "Ducktail Lip" },
  { id: "gt", name: "GT Kanat" },
];

export const UNDERGLOW_DEFS = [
  { id: "none", name: "Yok", hex: null },
  { id: "amber", name: "Kehribar", hex: "#f0a43c" },
  { id: "ice", name: "Buz Mavi", hex: "#5cc8ff" },
  { id: "emerald", name: "Zümrüt", hex: "#3be096" },
];

// Shared cached procedural textures
let _shadowTex = null;
let _carbonTex = null;
const _glowTexCache = new Map();

function getContactShadowTexture() {
  if (_shadowTex) return _shadowTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 62);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.82)");
  grad.addColorStop(0.65, "rgba(0, 0, 0, 0.48)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  _shadowTex = new THREE.CanvasTexture(c);
  return _shadowTex;
}

function getCarbonTexture() {
  if (_carbonTex) return _carbonTex;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#181c22";
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? "#262c36" : "#12151a";
      ctx.fillRect(x, y, 4, 4);
      ctx.fillRect(x + 4, y + 4, 4, 4);
    }
  }
  _carbonTex = new THREE.CanvasTexture(c);
  _carbonTex.wrapS = THREE.RepeatWrapping;
  _carbonTex.wrapT = THREE.RepeatWrapping;
  _carbonTex.repeat.set(6, 2);
  return _carbonTex;
}

function getUnderglowTexture(hex) {
  if (_glowTexCache.has(hex)) return _glowTexCache.get(hex);
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(64, 128, 16, 64, 128, 62);
  grad.addColorStop(0, hex + "aa");
  grad.addColorStop(0.55, hex + "44");
  grad.addColorStop(1, hex + "00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  _glowTexCache.set(hex, tex);
  return tex;
}

function drawPlateCanvas(canvas, text) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#e8edf4";
  ctx.fillRect(0, 0, w, h);

  // Outer black border
  ctx.strokeStyle = "#141820";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  // Blue TR strip on left
  ctx.fillStyle = "#1650a8";
  ctx.fillRect(4, 4, 34, h - 8);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("TR", 21, h * 0.62);

  // Plate text
  const clean = (String(text || "34 BYC 53").toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim() || "34 BYC 53").slice(0, 11);
  ctx.fillStyle = "#10141c";
  ctx.font = "900 34px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(clean, 38 + (w - 42) / 2, h * 0.54);
}

// Create extruded side-profile body mesh centered along X
// Profile points are [z, y] where +z is front, -z is rear
function createExtrudedProfile(points, width, bevel = 0.08) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const depth = Math.max(0.2, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  // ExtrudeGeometry extrudes in +Z from XY shape.
  // Our shape X is car Z, shape Y is car Y, extrude Z is car X.
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  // After rotateY(-PI/2): old X -> +Z, old Y -> +Y, old Z -> -X (symmetric!)
  geo.computeVertexNormals();
  return geo;
}

function getBodyProfiles(carId) {
  if (carId === "doblo") {
    return {
      lower: [
        [-2.14, 0.24],
        [2.14, 0.24],
        [2.18, 0.56],
        [2.05, 0.88],
        [1.24, 0.98],
        [-2.08, 0.98],
        [-2.16, 0.62],
      ],
      cabin: [
        [-2.04, 0.92],
        [1.18, 0.92],
        [0.72, 1.56],
        [-1.88, 1.58],
        [-2.06, 1.24],
      ],
      cabinWidthScale: 0.88,
      glassZFront: 0.94,
      glassZRear: -1.94,
      glassY: 1.24,
    };
  }
  if (carId === "gt3rs") {
    return {
      lower: [
        [-2.18, 0.20],
        [2.20, 0.20],
        [2.24, 0.44],
        [1.82, 0.72],
        [1.08, 0.84],
        [-1.88, 0.92],
        [-2.20, 0.78],
        [-2.22, 0.42],
      ],
      cabin: [
        [-1.58, 0.84],
        [0.98, 0.80],
        [0.24, 1.24],
        [-0.64, 1.24],
      ],
      cabinWidthScale: 0.76,
      glassZFront: 0.62,
      glassZRear: -1.12,
      glassY: 1.03,
    };
  }
  if (carId === "supra") {
    return {
      lower: [
        [-2.16, 0.21],
        [2.18, 0.21],
        [2.22, 0.48],
        [1.88, 0.74],
        [0.96, 0.84],
        [-1.92, 0.90],
        [-2.18, 0.76],
        [-2.20, 0.42],
      ],
      cabin: [
        [-1.52, 0.84],
        [0.86, 0.80],
        [0.14, 1.24],
        [-0.78, 1.22],
      ],
      cabinWidthScale: 0.77,
      glassZFront: 0.52,
      glassZRear: -1.16,
      glassY: 1.03,
    };
  }
  // Default: Skyline R34 GT-R
  return {
    lower: [
      [-2.22, 0.22],
      [2.22, 0.22],
      [2.26, 0.54],
      [2.02, 0.82],
      [1.04, 0.88],
      [-2.06, 0.94],
      [-2.24, 0.80],
      [-2.24, 0.44],
    ],
    cabin: [
      [-1.44, 0.88],
      [0.94, 0.84],
      [0.34, 1.29],
      [-0.86, 1.29],
    ],
    cabinWidthScale: 0.79,
    glassZFront: 0.64,
    glassZRear: -1.14,
    glassY: 1.08,
  };
}

function buildRimSpokes(rimId, radius, rimMat) {
  const g = new THREE.Group();
  const hubGeo = new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, 0.08, 10);
  hubGeo.rotateZ(Math.PI / 2);
  g.add(new THREE.Mesh(hubGeo, rimMat));

  if (rimId === "bbs") {
    // Criss-cross Y-mesh spokes (10 pairs)
    const spokeGeo = new THREE.BoxGeometry(0.035, radius * 0.68, 0.026);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s1 = new THREE.Mesh(spokeGeo, rimMat);
      s1.rotation.x = a + 0.18;
      s1.position.set(0.02, Math.cos(a) * radius * 0.28, Math.sin(a) * radius * 0.28);
      g.add(s1);
    }
    const ringGeo = new THREE.TorusGeometry(radius * 0.68, 0.028, 6, 18);
    ringGeo.rotateY(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, rimMat);
    ring.position.x = 0.06;
    g.add(ring);
  } else if (rimId === "jdm6") {
    // 6 bold deep-dish spokes
    const spokeGeo = new THREE.BoxGeometry(0.045, radius * 0.72, 0.068);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const s = new THREE.Mesh(spokeGeo, rimMat);
      s.rotation.x = a;
      s.position.set(0.015, Math.cos(a) * radius * 0.32, Math.sin(a) * radius * 0.32);
      g.add(s);
    }
  } else {
    // 5-Kol Sport
    const spokeGeo = new THREE.BoxGeometry(0.045, radius * 0.72, 0.085);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const s = new THREE.Mesh(spokeGeo, rimMat);
      s.rotation.x = a;
      s.position.set(0.02, Math.cos(a) * radius * 0.33, Math.sin(a) * radius * 0.33);
      g.add(s);
    }
  }
  return g;
}

function buildWheelUnit(radius, rimId, isLeft) {
  const unit = new THREE.Group();

  // Tire
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.86, metalness: 0.05 });
  const tireGeo = new THREE.CylinderGeometry(radius, radius, 0.28, 18);
  tireGeo.rotateZ(Math.PI / 2);
  unit.add(new THREE.Mesh(tireGeo, tireMat));

  // Inner dark barrel
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.4, metalness: 0.7 });
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, 0.29, 16);
  barrelGeo.rotateZ(Math.PI / 2);
  unit.add(new THREE.Mesh(barrelGeo, barrelMat));

  // Brake disc + red caliper (slightly inset)
  const discMat = new THREE.MeshStandardMaterial({ color: 0x8e96a3, roughness: 0.35, metalness: 0.85 });
  const discGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.04, 14);
  discGeo.rotateZ(Math.PI / 2);
  unit.add(new THREE.Mesh(discGeo, discMat));

  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xc92c2c, roughness: 0.35, metalness: 0.35 });
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.1), caliperMat);
  caliper.position.set(0, 0.08, -0.14);
  unit.add(caliper);

  // Outer spoke slot (flipped depending on left/right side)
  const rimDef = RIM_DEFS.find((r) => r.id === rimId) || RIM_DEFS[0];
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimDef.color),
    roughness: 0.26,
    metalness: 0.84,
  });
  const spokeHolder = new THREE.Group();
  spokeHolder.position.x = isLeft ? 0.11 : -0.11;
  spokeHolder.scale.x = isLeft ? 1 : -1;
  spokeHolder.add(buildRimSpokes(rimId, radius, rimMat));
  unit.add(spokeHolder);

  return { unit, spokeHolder, radius };
}

function buildSpoilerMesh(spoilerId, def, paintMat) {
  const group = new THREE.Group();
  if (spoilerId === "none") return group;

  const carbonMat = new THREE.MeshStandardMaterial({
    map: getCarbonTexture(),
    roughness: 0.36,
    metalness: 0.35,
  });

  if (spoilerId === "ducktail") {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.88, 0.10, 0.24), paintMat);
    lip.position.set(0, def.spoilerY + 0.05, def.spoilerZ - 0.04);
    lip.rotation.x = 0.36;
    group.add(lip);
  } else if (spoilerId === "gt") {
    const h = def.id === "doblo" ? 0.18 : 0.34;
    const legGeo = new THREE.BoxGeometry(0.055, h, 0.22);
    [-0.48, 0.48].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, carbonMat);
      leg.position.set(lx, def.spoilerY + h * 0.48, def.spoilerZ);
      leg.rotation.x = -0.18;
      group.add(leg);
    });
    const wing = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.98, 0.055, 0.34), carbonMat);
    wing.position.set(0, def.spoilerY + h, def.spoilerZ - 0.04);
    wing.rotation.x = 0.10;
    group.add(wing);

    const plateGeo = new THREE.BoxGeometry(0.035, 0.18, 0.38);
    [-def.width * 0.49, def.width * 0.49].forEach((px) => {
      const ep = new THREE.Mesh(plateGeo, paintMat);
      ep.position.set(px, def.spoilerY + h - 0.01, def.spoilerZ - 0.04);
      group.add(ep);
    });
  }
  return group;
}

export function buildCarMesh(config = {}) {
  const carId = config.car || "skyline";
  const paintId = config.color || "navy";
  const rimId = config.rims || "sport5";
  const spoilerId = config.spoiler || "gt";
  const underglowId = config.underglow || "amber";
  const plateText = config.plate || "34 BYC 53";

  const def = CAR_DEFS.find((c) => c.id === carId) || CAR_DEFS[0];
  const paintDef = PAINT_DEFS.find((p) => p.id === paintId) || PAINT_DEFS[0];

  const root = new THREE.Group();

  // Primary metallic car paint material
  const paintMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(paintDef.hex),
    metalness: paintDef.metalness,
    roughness: paintDef.roughness,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    roughness: 0.65,
    metalness: 0.25,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x121b28,
    roughness: 0.12,
    metalness: 0.85,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d8e4,
    roughness: 0.2,
    metalness: 0.92,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf7f4e8,
    emissive: 0xfff0cc,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xd92525,
    emissive: 0xe62020,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  // Body group (allows subtle pitch/roll suspension feel)
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const prof = getBodyProfiles(def.id);
  const lowerBody = new THREE.Mesh(createExtrudedProfile(prof.lower, def.width, 0.09), paintMat);
  bodyGroup.add(lowerBody);

  const cabinWidth = def.width * prof.cabinWidthScale;
  const cabinMesh = new THREE.Mesh(createExtrudedProfile(prof.cabin, cabinWidth, 0.07), paintMat);
  bodyGroup.add(cabinMesh);

  // Tinted greenhouse wrap slightly wider/longer than inner cabin core so windows read crisply
  const glassCore = new THREE.Mesh(
    createExtrudedProfile(
      prof.cabin.map(([z, y], idx) => [
        z + (idx === 1 ? 0.07 : idx === 0 ? -0.07 : idx === 2 ? 0.04 : -0.04),
        y + (idx >= 2 ? -0.045 : 0.055),
      ]),
      cabinWidth + 0.04,
      0.04
    ),
    glassMat
  );
  bodyGroup.add(glassCore);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.09, 0.13);
  [-1, 1].forEach((s) => {
    const m = new THREE.Mesh(mirrorGeo, paintMat);
    m.position.set(s * (def.width * 0.48), def.id === "doblo" ? 1.12 : 0.96, 0.56);
    bodyGroup.add(m);
  });

  // Front splitter, dark grille & intercooler
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(def.width * 1.02, 0.07, 0.34), trimMat);
  splitter.position.set(0, 0.18, def.length * 0.48);
  bodyGroup.add(splitter);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.62, 0.24, 0.10), trimMat);
  grille.position.set(0, 0.38, def.length * 0.49);
  bodyGroup.add(grille);

  // Intercooler silver core
  const ic = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.48, 0.16, 0.06), chromeMat);
  ic.position.set(0, 0.34, def.length * 0.50);
  bodyGroup.add(ic);

  // Model-specific details
  if (def.id === "doblo") {
    // Sporty roof rails
    const railGeo = new THREE.BoxGeometry(0.06, 0.06, 2.35);
    [-0.64, 0.64].forEach((rx) => {
      const rail = new THREE.Mesh(railGeo, trimMat);
      rail.position.set(rx, 1.62, -0.58);
      bodyGroup.add(rail);
    });
  } else if (def.id === "skyline") {
    // Hood vent scoop
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.32), trimMat);
    vent.position.set(0, 0.88, 1.38);
    bodyGroup.add(vent);
  }

  // Side skirts
  const skirtGeo = new THREE.BoxGeometry(0.08, 0.10, 2.15);
  [-1, 1].forEach((s) => {
    const sk = new THREE.Mesh(skirtGeo, trimMat);
    sk.position.set(s * (def.width * 0.51), 0.20, 0);
    bodyGroup.add(sk);
  });

  // Rear diffuser & dual exhaust tips
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.88, 0.16, 0.24), trimMat);
  diffuser.position.set(0, 0.24, -def.length * 0.48);
  bodyGroup.add(diffuser);

  const exhaustGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  const nitroFlames = [];
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff8c2b,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0x66ccff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  [-0.52, 0.52].forEach((ex) => {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(ex, 0.24, -def.length * 0.50);
    bodyGroup.add(pipe);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(ex, 0.24, -def.length * 0.52);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.85, 8), flameOuterMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.z = -0.42;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.52, 8), flameInnerMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.z = -0.26;
    flameGroup.add(outer, inner);
    flameGroup.visible = false;
    bodyGroup.add(flameGroup);
    nitroFlames.push(flameGroup);
  });

  // Headlights + soft volumetric road beams
  const hlGeo = new THREE.BoxGeometry(0.38, 0.12, 0.08);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d4,
    transparent: true,
    opacity: 0.11,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.ConeGeometry(1.15, 7.2, 12, 1, true);
  coneGeo.rotateX(-Math.PI / 2);

  [-0.64, 0.64].forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(hx, 0.58, def.length * 0.49);
    bodyGroup.add(hl);

    const beam = new THREE.Mesh(coneGeo, coneMat);
    beam.position.set(hx, 0.44, def.length * 0.5 + 3.5);
    beam.rotation.x = 0.07;
    bodyGroup.add(beam);
  });

  // Iconic Model-Specific Taillights
  const rearZ = -def.length * 0.5 - 0.10;
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.86, 0.24, 0.06), trimMat);
  tailPanel.position.set(0, 0.68, rearZ + 0.01);
  bodyGroup.add(tailPanel);

  if (def.tailType === "quad") {
    // Skyline R34 iconic 4 round taillights
    const ringGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.06, 14);
    ringGeo.rotateX(Math.PI / 2);
    [-0.68, -0.46, 0.46, 0.68].forEach((tx) => {
      const tl = new THREE.Mesh(ringGeo, tailLightMat);
      tl.position.set(tx, 0.68, rearZ - 0.02);
      bodyGroup.add(tl);
    });
  } else if (def.tailType === "lightbar") {
    // 911 GT3 RS full-width lightbar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.82, 0.075, 0.06), tailLightMat);
    bar.position.set(0, 0.70, rearZ - 0.02);
    bodyGroup.add(bar);
  } else if (def.tailType === "vertical") {
    // Doblo Turbo R vertical taillights
    const vGeo = new THREE.BoxGeometry(0.14, 0.46, 0.06);
    [-0.78, 0.78].forEach((tx) => {
      const tl = new THREE.Mesh(vGeo, tailLightMat);
      tl.position.set(tx, 0.92, rearZ - 0.02);
      bodyGroup.add(tl);
    });
  } else {
    // Supra MK4 twin oval clusters
    const oGeo = new THREE.BoxGeometry(0.46, 0.12, 0.06);
    [-0.56, 0.56].forEach((tx) => {
      const tl = new THREE.Mesh(oGeo, tailLightMat);
      tl.position.set(tx, 0.68, rearZ - 0.02);
      bodyGroup.add(tl);
    });
  }

  // Dynamic Turkish License Plate (front & rear)
  const plateCanvas = document.createElement("canvas");
  plateCanvas.width = 256;
  plateCanvas.height = 64;
  drawPlateCanvas(plateCanvas, plateText);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.1 });
  const plateGeo = new THREE.PlaneGeometry(0.56, 0.14);

  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, 0.46, -def.length * 0.5 - 0.14);
  rearPlate.rotation.y = Math.PI;
  bodyGroup.add(rearPlate);

  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, 0.30, def.length * 0.5 + 0.14);
  bodyGroup.add(frontPlate);

  // Spoiler container
  const spoilerHolder = new THREE.Group();
  spoilerHolder.add(buildSpoilerMesh(spoilerId, def, paintMat));
  bodyGroup.add(spoilerHolder);

  // 4 Detailed 3D Wheels (front pair inside steerable knuckles)
  const frontKnuckles = [];
  const wheelSpinners = [];
  const wheelSlots = [];

  const wheelCoords = [
    { x: def.trackHalf, z: def.wheelBaseFront, front: true, left: true },
    { x: -def.trackHalf, z: def.wheelBaseFront, front: true, left: false },
    { x: def.trackHalf, z: def.wheelBaseRear, front: false, left: true },
    { x: -def.trackHalf, z: def.wheelBaseRear, front: false, left: false },
  ];

  wheelCoords.forEach((wc) => {
    const knuckle = new THREE.Group();
    knuckle.position.set(wc.x, def.wheelRadius, wc.z);
    const built = buildWheelUnit(def.wheelRadius, rimId, wc.left);
    knuckle.add(built.unit);
    root.add(knuckle);

    if (wc.front) frontKnuckles.push(knuckle);
    wheelSpinners.push(built.unit);
    wheelSlots.push({ holder: built.spokeHolder, radius: built.radius });
  });

  // Soft baked contact shadow plane directly beneath car
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(def.width * 1.48, def.length * 1.24),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Subtle Underglow plane
  const underglowMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underglowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(def.width * 1.75, def.length * 1.32),
    underglowMat
  );
  underglowMesh.rotation.x = -Math.PI / 2;
  underglowMesh.position.y = 0.04;
  root.add(underglowMesh);

  root.userData = {
    def,
    bodyGroup,
    paintMat,
    tailLightMat,
    nitroFlames,
    frontKnuckles,
    wheelSpinners,
    wheelSlots,
    spoilerHolder,
    underglowMesh,
    plateCanvas,
    plateTex,
    config: { car: carId, color: paintId, rims: rimId, spoiler: spoilerId, underglow: underglowId, plate: plateText },
  };

  applyUnderglow(root, underglowId);
  return root;
}

function applyUnderglow(carRoot, underglowId) {
  const { underglowMesh } = carRoot.userData;
  const def = UNDERGLOW_DEFS.find((u) => u.id === underglowId);
  if (!def || !def.hex) {
    underglowMesh.visible = false;
  } else {
    underglowMesh.material.map = getUnderglowTexture(def.hex);
    underglowMesh.material.needsUpdate = true;
    underglowMesh.visible = true;
  }
}

export function updateCarCustomization(carRoot, patch) {
  const ud = carRoot.userData;
  if (!ud) return;

  if (patch.color && patch.color !== ud.config.color) {
    const p = PAINT_DEFS.find((x) => x.id === patch.color) || PAINT_DEFS[0];
    ud.paintMat.color.set(p.hex);
    ud.paintMat.metalness = p.metalness;
    ud.paintMat.roughness = p.roughness;
    ud.config.color = p.id;
  }

  if (patch.rims && patch.rims !== ud.config.rims) {
    const r = RIM_DEFS.find((x) => x.id === patch.rims) || RIM_DEFS[0];
    const rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(r.color),
      roughness: 0.26,
      metalness: 0.84,
    });
    ud.wheelSlots.forEach((slot) => {
      while (slot.holder.children.length) slot.holder.remove(slot.holder.children[0]);
      slot.holder.add(buildRimSpokes(r.id, slot.radius, rimMat));
    });
    ud.config.rims = r.id;
  }

  if (patch.spoiler && patch.spoiler !== ud.config.spoiler) {
    while (ud.spoilerHolder.children.length) ud.spoilerHolder.remove(ud.spoilerHolder.children[0]);
    ud.spoilerHolder.add(buildSpoilerMesh(patch.spoiler, ud.def, ud.paintMat));
    ud.config.spoiler = patch.spoiler;
  }

  if (patch.underglow && patch.underglow !== ud.config.underglow) {
    applyUnderglow(carRoot, patch.underglow);
    ud.config.underglow = patch.underglow;
  }

  if (typeof patch.plate === "string" && patch.plate !== ud.config.plate) {
    drawPlateCanvas(ud.plateCanvas, patch.plate);
    ud.plateTex.needsUpdate = true;
    ud.config.plate = patch.plate;
  }
}

export function updateCarFX(carRoot, dt, { speed = 0, steer = 0, braking = false, drifting = false, nitro = false, slipAngle = 0 }) {
  const ud = carRoot.userData;
  if (!ud) return;

  // Spin wheels based on linear speed
  const spinDelta = (speed / Math.max(0.25, ud.def.wheelRadius)) * dt;
  for (let i = 0; i < ud.wheelSpinners.length; i++) {
    ud.wheelSpinners[i].rotation.x += spinDelta;
  }

  // Front wheel steering
  const targetSteer = Math.max(-0.44, Math.min(0.44, steer * 0.42));
  for (let i = 0; i < ud.frontKnuckles.length; i++) {
    ud.frontKnuckles[i].rotation.y += (targetSteer - ud.frontKnuckles[i].rotation.y) * Math.min(1, dt * 14);
  }

  // Subtle body roll & squat
  const targetRoll = Math.max(-0.065, Math.min(0.065, -steer * 0.038 - (slipAngle * 0.0009)));
  const targetPitch = braking ? 0.028 : nitro ? -0.026 : 0;
  ud.bodyGroup.rotation.z += (targetRoll - ud.bodyGroup.rotation.z) * Math.min(1, dt * 9);
  ud.bodyGroup.rotation.x += (targetPitch - ud.bodyGroup.rotation.x) * Math.min(1, dt * 9);

  // Taillight brake/drift flare
  const targetEmissive = braking ? 3.2 : drifting ? 2.1 : 1.05;
  ud.tailLightMat.emissiveIntensity += (targetEmissive - ud.tailLightMat.emissiveIntensity) * Math.min(1, dt * 14);

  // Dual exhaust nitro flames
  for (let i = 0; i < ud.nitroFlames.length; i++) {
    const f = ud.nitroFlames[i];
    f.visible = !!nitro;
    if (nitro) {
      const flicker = 0.8 + Math.random() * 0.55;
      f.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, flicker);
    }
  }
}
