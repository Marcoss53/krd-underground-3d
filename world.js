// KRD Underground 3D — Twilight Istanbul Coastal Circuit, Traffic & Garage Studio
import * as THREE from "three";

export const ROAD_WIDTH = 22;
export const ROAD_HALF = ROAD_WIDTH / 2;

// Pure-math closed-loop Istanbul Coastal Circuit spline & fast spatial projection
export function createTrackMath() {
  const controlPts = [
    new THREE.Vector3(0, 0, -180),
    new THREE.Vector3(135, 0, -184),
    new THREE.Vector3(240, 0, -135),
    new THREE.Vector3(268, 0, -15),
    new THREE.Vector3(220, 0, 118),
    new THREE.Vector3(112, 0, 196),
    new THREE.Vector3(-18, 0, 170),
    new THREE.Vector3(-112, 0, 96),
    new THREE.Vector3(-212, 0, 142),
    new THREE.Vector3(-268, 0, 26),
    new THREE.Vector3(-232, 0, -106),
    new THREE.Vector3(-134, 0, -176),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPts, true, "catmullrom", 0.5);
  const totalLength = curve.getLength();
  const N = 360;
  const samples = [];

  for (let i = 0; i < N; i++) {
    const t = i / N;
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    samples.push({
      idx: i,
      t,
      s: t * totalLength,
      pos,
      tangent,
      right,
      curvature: 0,
    });
  }

  for (let i = 0; i < N; i++) {
    const prev = samples[(i - 1 + N) % N];
    const next = samples[(i + 1) % N];
    const dtang = new THREE.Vector3().subVectors(next.tangent, prev.tangent);
    const ds = (2 * totalLength) / N;
    samples[i].curvature = dtang.dot(samples[i].right) / ds;
  }

  function project(x, z, hintIdx = -1) {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx >= 0 && hintIdx < N) {
      for (let off = -16; off <= 16; off++) {
        const i = (hintIdx + off + N) % N;
        const p = samples[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    if (bestDistSq > 900) {
      for (let i = 0; i < N; i++) {
        const p = samples[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    const smp = samples[bestIdx];
    const dx = x - smp.pos.x;
    const dz = z - smp.pos.z;
    const lateral = dx * smp.right.x + dz * smp.right.z;
    const along = dx * smp.tangent.x + dz * smp.tangent.z;
    let s = (smp.s + along) % totalLength;
    if (s < 0) s += totalLength;

    return {
      idx: bestIdx,
      s,
      t: s / totalLength,
      lateral,
      pos: smp.pos,
      tangent: smp.tangent,
      right: smp.right,
      distSq: bestDistSq,
    };
  }

  function sampleAtS(s) {
    let wrap = s % totalLength;
    if (wrap < 0) wrap += totalLength;
    const f = (wrap / totalLength) * N;
    const i0 = Math.floor(f) % N;
    const i1 = (i0 + 1) % N;
    const a = f - Math.floor(f);
    const s0 = samples[i0];
    const s1 = samples[i1];
    const pos = new THREE.Vector3().lerpVectors(s0.pos, s1.pos, a);
    const tangent = new THREE.Vector3().lerpVectors(s0.tangent, s1.tangent, a).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    return { pos, tangent, right, idx: i0 };
  }

  return { curve, samples, N, totalLength, project, sampleAtS };
}

// ==================== PROCEDURAL TEXTURES ====================

function createWetAsphaltTextures() {
  const size = 512;
  const diffCanvas = document.createElement("canvas");
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  ctx.fillStyle = "#1c212b";
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = "#b8b8b8";
  rctx.fillRect(0, 0, size, size);

  // Subtle damp specular patches
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = 28 + Math.random() * 68;
    const ry = 42 + Math.random() * 96;
    const g = rctx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    g.addColorStop(0, "rgba(42, 42, 42, 0.72)");
    g.addColorStop(1, "rgba(184, 184, 184, 0)");
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();

    const dg = ctx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    dg.addColorStop(0, "rgba(12, 16, 22, 0.42)");
    dg.addColorStop(1, "rgba(12, 16, 22, 0)");
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine asphalt grain
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 22 + Math.floor(Math.random() * 24);
    ctx.fillStyle = "rgb(" + v + "," + (v + 3) + "," + (v + 8) + ")";
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer crisp white edge lines
  ctx.fillStyle = "#c8d2de";
  ctx.fillRect(14, 0, 10, size);
  ctx.fillRect(size - 24, 0, 10, size);

  // Dashed 3-lane highway markings
  ctx.fillStyle = "rgba(220, 228, 240, 0.78)";
  for (let y = 16; y < size; y += 128) {
    ctx.fillRect(Math.floor(size * 0.34) - 4, y, 8, 64);
    ctx.fillRect(Math.floor(size * 0.66) - 4, y, 8, 64);
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

function createWindowFacadeTexture(warmBias = 0.65) {
  const w = 256;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#141a26";
  ctx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 20;
  const padX = 7;
  const padY = 6;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = Math.random();
      if (lit < 0.36) {
        const isWarm = Math.random() < warmBias;
        ctx.fillStyle = isWarm
          ? (Math.random() < 0.5 ? "#e5b567" : "#f2d69b")
          : "#78a9d6";
      } else if (lit < 0.55) {
        ctx.fillStyle = "#222c3d";
      } else {
        ctx.fillStyle = "#18202e";
      }
      ctx.fillRect(col * cw + padX * 0.5, r * rh + padY * 0.5, cw - padX, rh - padY);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createHighwaySignTexture(topText, subText, accentHex = "#e8a849") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#12382b";
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#dce6f2";
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 118);

  ctx.fillStyle = accentHex;
  ctx.fillRect(14, 14, 10, 100);

  ctx.fillStyle = "#f2f6fc";
  ctx.font = "900 38px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(topText, 266, 48);

  ctx.fillStyle = "#b8d4c8";
  ctx.font = "700 22px system-ui, sans-serif";
  ctx.fillText(subText, 266, 92);

  return new THREE.CanvasTexture(c);
}

function createLampPoolTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(240, 178, 92, 0.36)");
  g.addColorStop(0.5, "rgba(232, 158, 72, 0.14)");
  g.addColorStop(1, "rgba(232, 158, 72, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createStartFinishTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? "#e8eef5" : "#151a24";
      ctx.fillRect(x, y, sq, sq);
    }
  }
  return new THREE.CanvasTexture(c);
}

// ==================== SKY DOME ====================
function buildTwilightSkyDome() {
  const geo = new THREE.SphereGeometry(980, 24, 16);
  const vertexShader = [
    "varying vec3 vWorldPos;",
    "void main() {",
    "  vec4 wp = modelMatrix * vec4(position, 1.0);",
    "  vWorldPos = wp.xyz;",
    "  gl_Position = projectionMatrix * viewMatrix * wp;",
    "}",
  ].join("\n");

  const fragmentShader = [
    "uniform vec3 uTopColor;",
    "uniform vec3 uMidColor;",
    "uniform vec3 uHorizonColor;",
    "uniform vec3 uGlowColor;",
    "varying vec3 vWorldPos;",
    "void main() {",
    "  vec3 d = normalize(vWorldPos);",
    "  float h = clamp(d.y, 0.0, 1.0);",
    "  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));",
    "  col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));",
    "  float dusk = max(0.0, dot(normalize(vec2(d.x, d.z)), normalize(vec2(0.85, -0.35))));",
    "  col += uGlowColor * pow(dusk, 4.0) * (1.0 - smoothstep(0.0, 0.35, h)) * 0.45;",
    "  gl_FragColor = vec4(col, 1.0);",
    "}",
  ].join("\n");

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color("#101726") },
      uMidColor: { value: new THREE.Color("#1b2336") },
      uHorizonColor: { value: new THREE.Color("#322a38") },
      uGlowColor: { value: new THREE.Color("#5a3e38") },
    },
    vertexShader,
    fragmentShader,
  });
  return new THREE.Mesh(geo, mat);
}

// ==================== ROAD & GUARDRAIL RIBBON BUILDER ====================
function buildRoadRibbon(trackMath) {
  const { samples, N, totalLength } = trackMath;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= N; i++) {
    const s = samples[i % N];
    const vCoord = (i / N) * (totalLength / 18);

    const leftP = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, -ROAD_HALF);
    const rightP = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, ROAD_HALF);

    positions.push(leftP.x, 0.0, leftP.z);
    positions.push(rightP.x, 0.0, rightP.z);

    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, vCoord, 1, vCoord);

    if (i < N) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const { map, roughnessMap } = createWetAsphaltTextures();
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    roughness: 0.78,
    metalness: 0.14,
  });

  return new THREE.Mesh(geo, mat);
}

function buildGuardrails(trackMath) {
  const group = new THREE.Group();
  const { samples, N } = trackMath;
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x3a4352,
    roughness: 0.55,
    metalness: 0.55,
  });

  [-1, 1].forEach((side) => {
    const offset = side * (ROAD_HALF + 0.55);
    const positions = [];
    const normals = [];
    const indices = [];
    const h0 = 0.0;
    const h1 = 0.85;

    for (let i = 0; i <= N; i++) {
      const s = samples[i % N];
      const px = s.pos.x + s.right.x * offset;
      const pz = s.pos.z + s.right.z * offset;
      positions.push(px, h0, pz, px, h1, pz);
      const nx = -s.right.x * side;
      const nz = -s.right.z * side;
      normals.push(nx, 0, nz, nx, 0, nz);

      if (i < N) {
        const b = i * 2;
        if (side === 1) {
          indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        } else {
          indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    group.add(new THREE.Mesh(geo, railMat));
  });

  const kerbGeo = new THREE.BoxGeometry(0.9, 0.09, 3.6);
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc23434, roughness: 0.5 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ee, roughness: 0.5 });

  let kerbToggle = 0;
  for (let i = 0; i < N; i += 2) {
    const s = samples[i];
    if (Math.abs(s.curvature) > 0.0085) {
      const innerSide = s.curvature > 0 ? 1 : -1;
      const k = new THREE.Mesh(kerbGeo, (kerbToggle++ % 2 === 0) ? redMat : whiteMat);
      k.position.set(
        s.pos.x + s.right.x * innerSide * (ROAD_HALF - 0.3),
        0.04,
        s.pos.z + s.right.z * innerSide * (ROAD_HALF - 0.3)
      );
      k.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
      group.add(k);
    }
  }

  return group;
}

// ==================== STREETLAMPS & GANTRIES ====================
function buildStreetlamps(trackMath) {
  const group = new THREE.Group();
  const { samples, N } = trackMath;
  const step = 10;
  const count = Math.floor(N / step);

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 9.2, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a3240, roughness: 0.6, metalness: 0.6 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, count);

  const bulbGeo = new THREE.BoxGeometry(1.4, 0.18, 0.48);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc875 });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, count);

  const poolGeo = new THREE.PlaneGeometry(13, 13);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    map: createLampPoolTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, count);

  const dummy = new THREE.Object3D();
  for (let k = 0; k < count; k++) {
    const s = samples[(k * step) % N];
    const side = k % 2 === 0 ? 1 : -1;
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);

    dummy.position.set(
      s.pos.x + s.right.x * side * (ROAD_HALF + 1.4),
      4.6,
      s.pos.z + s.right.z * side * (ROAD_HALF + 1.4)
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    poles.setMatrixAt(k, dummy.matrix);

    dummy.position.set(
      s.pos.x + s.right.x * side * (ROAD_HALF - 0.6),
      9.1,
      s.pos.z + s.right.z * side * (ROAD_HALF - 0.6)
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    bulbs.setMatrixAt(k, dummy.matrix);

    dummy.position.set(
      s.pos.x + s.right.x * side * (ROAD_HALF - 4.2),
      0.03,
      s.pos.z + s.right.z * side * (ROAD_HALF - 4.2)
    );
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    pools.setMatrixAt(k, dummy.matrix);
  }

  group.add(poles, bulbs, pools);
  return group;
}

function buildStartGantry(trackMath) {
  const s0 = trackMath.samples[0];
  const yaw = Math.atan2(s0.tangent.x, s0.tangent.z);
  const group = new THREE.Group();
  group.position.copy(s0.pos);
  group.rotation.y = yaw;

  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_WIDTH - 0.6, 3.6),
    new THREE.MeshBasicMaterial({ map: createStartFinishTexture(), transparent: true, opacity: 0.92 })
  );
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.035;
  group.add(line);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262f3d, roughness: 0.45, metalness: 0.7 });
  const pillarGeo = new THREE.BoxGeometry(0.9, 8.6, 0.9);
  [-ROAD_HALF - 1.2, ROAD_HALF + 1.2].forEach((px) => {
    const p = new THREE.Mesh(pillarGeo, steelMat);
    p.position.set(px, 4.3, 0);
    group.add(p);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 3.4, 1.3, 1.1), steelMat);
  beam.position.set(0, 8.4, 0);
  group.add(beam);

  const bannerTex = createHighwaySignTexture("KRD OTOMOTİV", "START / FINISH · by BYC", "#e8a849");
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 2.6),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
  );
  banner.position.set(0, 9.8, 0.05);
  banner.rotation.y = Math.PI;
  group.add(banner);

  const lightMats = [];
  const lightGeo = new THREE.CircleGeometry(0.36, 14);
  for (let i = 0; i < 5; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x2b303a, side: THREE.DoubleSide });
    const bulb = new THREE.Mesh(lightGeo, mat);
    bulb.position.set(-2.8 + i * 1.4, 8.35, -0.58);
    bulb.rotation.y = Math.PI;
    group.add(bulb);
    lightMats.push(mat);
  }

  function setCountdownLights(stage) {
    for (let i = 0; i < 5; i++) {
      if (stage === 0) lightMats[i].color.setHex(0x2b303a);
      else if (stage === 1) lightMats[i].color.setHex(i < 2 ? 0xe63939 : 0x2b303a);
      else if (stage === 2) lightMats[i].color.setHex(i < 4 ? 0xe63939 : 0x2b303a);
      else if (stage === 3) lightMats[i].color.setHex(0xe63939);
      else lightMats[i].color.setHex(0x3ec98c);
    }
  }

  return { group, setCountdownLights };
}

function buildHighwayGantries(trackMath) {
  const group = new THREE.Group();
  const signs = [
    { frac: 0.24, top: "BOĞAZ KÖPRÜSÜ", sub: "AVRUPA · ANADOLU", color: "#68b8f0" },
    { frac: 0.52, top: "E-5 · İSTANBUL", sub: "SAHİL YOLU · DİKKAT DRİFT", color: "#e8a849" },
    { frac: 0.78, top: "KRD UNDERGROUND", sub: "KRD OTOMOTİV · by BYC", color: "#3ec98c" },
  ];
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x252d3a, roughness: 0.5, metalness: 0.65 });

  signs.forEach((cfg) => {
    const idx = Math.floor(cfg.frac * trackMath.N);
    const s = trackMath.samples[idx];
    const g = new THREE.Group();
    g.position.copy(s.pos);
    g.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

    [-ROAD_HALF - 1.3, ROAD_HALF + 1.3].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 8.2, 0.7), steelMat);
      p.position.set(px, 4.1, 0);
      g.add(p);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 3.2, 0.75, 0.75), steelMat);
    beam.position.set(0, 8.1, 0);
    g.add(beam);

    const tex = createHighwaySignTexture(cfg.top, cfg.sub, cfg.color);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(11.2, 2.7),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
    board.position.set(0, 8.2, -0.45);
    board.rotation.y = Math.PI;
    g.add(board);

    group.add(g);
  });

  return group;
}

// ==================== ISTANBUL SKYLINE & BOSPHORUS BRIDGE ====================
function buildCityAndBridge(trackMath) {
  const group = new THREE.Group();

  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const bMat1 = new THREE.MeshStandardMaterial({
    map: createWindowFacadeTexture(0.72),
    roughness: 0.75,
    metalness: 0.15,
  });
  const bMat2 = new THREE.MeshStandardMaterial({
    map: createWindowFacadeTexture(0.45),
    roughness: 0.75,
    metalness: 0.2,
  });

  const placements = [];
  let seed = 5334;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let attempt = 0; attempt < 420 && placements.length < 180; attempt++) {
    const angle = rand() * Math.PI * 2;
    const dist = 55 + rand() * 390;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (x > 295 && z > -160 && z < 180) continue;

    const proj = trackMath.project(x, z);
    if (Math.abs(proj.lateral) < ROAD_HALF + 16) continue;

    const w = 12 + rand() * 24;
    const d = 12 + rand() * 24;
    const isOuter = dist > 230;
    const h = isOuter ? (36 + rand() * 78) : (16 + rand() * 44);
    placements.push({ x, z, w, h, d, rot: rand() * Math.PI });
  }

  const half = Math.floor(placements.length / 2);
  const inst1 = new THREE.InstancedMesh(bGeo, bMat1, half);
  const inst2 = new THREE.InstancedMesh(bGeo, bMat2, placements.length - half);
  const dummy = new THREE.Object3D();

  placements.forEach((b, idx) => {
    dummy.position.set(b.x, b.h * 0.5 - 0.3, b.z);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.rotation.set(0, b.rot, 0);
    dummy.updateMatrix();
    if (idx < half) inst1.setMatrixAt(idx, dummy.matrix);
    else inst2.setMatrixAt(idx - half, dummy.matrix);
  });
  group.add(inst1, inst2);

  // Iconic Bosphorus Suspension Bridge silhouette
  const bridge = new THREE.Group();
  bridge.position.set(430, 0, 10);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x2a3548, roughness: 0.5, metalness: 0.5 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xf0b868 });
  const cableMat = new THREE.LineBasicMaterial({ color: 0x8ea8c8, transparent: true, opacity: 0.65 });

  [-130, 130].forEach((tz) => {
    [-12, 12].forEach((tx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 105, 4.2), towerMat);
      leg.position.set(tx, 52, tz);
      bridge.add(leg);
    });
    [34, 68, 98].forEach((ty) => {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(28, 3.2, 3.6), towerMat);
      cross.position.set(0, ty, tz);
      bridge.add(cross);
    });
    [-12, 12].forEach((tx) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), glowMat);
      b.position.set(tx, 106, tz);
      bridge.add(b);
    });
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(18, 3.2, 520), towerMat);
  deck.position.set(0, 30, 0);
  bridge.add(deck);
  const deckGlow = new THREE.Mesh(new THREE.BoxGeometry(19, 1.1, 515), glowMat);
  deckGlow.position.set(0, 32, 0);
  bridge.add(deckGlow);

  [-12, 12].forEach((cx) => {
    const pts = [];
    for (let z = -250; z <= 250; z += 10) {
      let y;
      if (z >= -130 && z <= 130) {
        const u = z / 130;
        y = 38 + 64 * (u * u);
      } else {
        const dist = Math.abs(z) - 130;
        y = Math.max(32, 102 - dist * 0.56);
      }
      pts.push(new THREE.Vector3(cx, y, z));
    }
    bridge.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
  });

  group.add(bridge);
  return group;
}

// ==================== AMBIENT HIGHWAY TRAFFIC ====================
function buildTrafficCar(colorHex, isTaxi = false) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x131b26, roughness: 0.2, metalness: 0.8 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.62, 4.1), bodyMat);
  base.position.y = 0.56;
  g.add(base);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.15), glassMat);
  cabin.position.set(0, 1.08, -0.15);
  g.add(cabin);

  if (isTaxi) {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.16, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xffe070 })
    );
    sign.position.set(0, 1.42, 0.1);
    g.add(sign);
  }

  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff2d6 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xe62929 });
  [-0.62, 0.62].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), hlMat);
    hl.position.set(x, 0.58, 2.06);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), tlMat);
    tl.position.set(x, 0.62, -2.06);
    g.add(tl);
  });

  const wMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.9 });
  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
  wGeo.rotateZ(Math.PI / 2);
  [[-0.88, 1.25], [0.88, 1.25], [-0.88, -1.25], [0.88, -1.25]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, wMat);
    w.position.set(wx, 0.32, wz);
    g.add(w);
  });

  return g;
}

export function buildWorld(trackMath) {
  const worldGroup = new THREE.Group();

  worldGroup.add(buildTwilightSkyDome());

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(960, 48),
    new THREE.MeshStandardMaterial({ color: 0x121824, roughness: 0.95, metalness: 0.05 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.18;
  worldGroup.add(ground);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 900),
    new THREE.MeshStandardMaterial({ color: 0x101c2e, roughness: 0.24, metalness: 0.65 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(540, -0.09, 0);
  worldGroup.add(water);

  worldGroup.add(buildRoadRibbon(trackMath));
  worldGroup.add(buildGuardrails(trackMath));
  worldGroup.add(buildStreetlamps(trackMath));
  const startGantry = buildStartGantry(trackMath);
  worldGroup.add(startGantry.group);
  worldGroup.add(buildHighwayGantries(trackMath));
  worldGroup.add(buildCityAndBridge(trackMath));

  const trafficSpecs = [
    { color: 0xd9a726, taxi: true, lane: -5.8, speed: 17.5, sFrac: 0.09 },
    { color: 0x2e394a, taxi: false, lane: 5.6, speed: 20.5, sFrac: 0.21 },
    { color: 0xc5ced9, taxi: false, lane: -5.5, speed: 18.5, sFrac: 0.34 },
    { color: 0xd9a726, taxi: true, lane: 0.4, speed: 19.2, sFrac: 0.47 },
    { color: 0x6e2b2b, taxi: false, lane: 5.8, speed: 21.0, sFrac: 0.60 },
    { color: 0x1d232e, taxi: false, lane: -5.6, speed: 18.0, sFrac: 0.73 },
    { color: 0xd9a726, taxi: true, lane: 5.2, speed: 19.8, sFrac: 0.85 },
    { color: 0x3b4d42, taxi: false, lane: -0.5, speed: 17.0, sFrac: 0.94 },
  ];

  const traffic = trafficSpecs.map((spec) => {
    const mesh = buildTrafficCar(spec.color, spec.taxi);
    worldGroup.add(mesh);
    return {
      mesh,
      s: spec.sFrac * trackMath.totalLength,
      lane: spec.lane,
      speed: spec.speed,
      passedCooldown: 0,
      x: 0,
      z: 0,
    };
  });

  updateWorldTraffic(traffic, trackMath, 0);

  return {
    worldGroup,
    traffic,
    setCountdownLights: startGantry.setCountdownLights,
  };
}

export function updateWorldTraffic(traffic, trackMath, dt) {
  for (let i = 0; i < traffic.length; i++) {
    const tc = traffic[i];
    tc.s = (tc.s + tc.speed * dt) % trackMath.totalLength;
    if (tc.passedCooldown > 0) tc.passedCooldown = Math.max(0, tc.passedCooldown - dt);
    const smp = trackMath.sampleAtS(tc.s);
    tc.x = smp.pos.x + smp.right.x * tc.lane;
    tc.z = smp.pos.z + smp.right.z * tc.lane;
    tc.mesh.position.set(tc.x, 0, tc.z);
    tc.mesh.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);
  }
}

// ==================== GARAGE STUDIO TURNTABLE ====================
export function buildGarageStage() {
  const stage = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(28, 36),
    new THREE.MeshStandardMaterial({ color: 0x111620, roughness: 0.34, metalness: 0.35 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  stage.add(floor);

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.45, 0.16, 40),
    new THREE.MeshStandardMaterial({ color: 0x1a212e, roughness: 0.28, metalness: 0.55 })
  );
  disc.position.y = -0.08;
  stage.add(disc);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(4.32, 0.045, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xe8a849 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  stage.add(ring);

  const wallTex = createHighwaySignTexture("KRD OTOMOTİV", "UNDERGROUND GARAGE · by BYC", "#e8a849");
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 2.8),
    new THREE.MeshBasicMaterial({ map: wallTex })
  );
  wall.position.set(0, 3.0, -7.2);
  stage.add(wall);

  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffe6bc });
  [-2.4, 0, 2.4].forEach((sx) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 6.2), stripMat);
    strip.position.set(sx, 5.2, 0);
    stage.add(strip);
  });

  return stage;
}
