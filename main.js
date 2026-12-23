// KRD Underground 3D — Main Game Loop, Drift Physics, Camera Rig, HUD & Online Sync
import * as THREE from "three";
import { KRDAudio } from "./audio.js";
import { KRDNet } from "./net.js";
import {
  CAR_DEFS,
  PAINT_DEFS,
  RIM_DEFS,
  SPOILER_DEFS,
  UNDERGLOW_DEFS,
  buildCarMesh,
  updateCarCustomization,
  updateCarFX,
} from "./cars.js";
import {
  ROAD_HALF,
  createTrackMath,
  buildWorld,
  updateWorldTraffic,
  buildGarageStage,
} from "./world.js";

// ==================== PERSISTED CONFIG ====================
const STORAGE_KEY = "krd_u3d_cfg_v1";
const DEFAULT_CFG = {
  car: "skyline",
  color: "navy",
  rims: "sport5",
  spoiler: "gt",
  underglow: "amber",
  plate: "34 BYC 53",
  playerName: "Batuhan",
  bestScore: 0,
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_CFG, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_CFG };
}

function saveConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}

const cfg = loadConfig();
const audio = new KRDAudio();

// ==================== DOM REFS ====================
const canvas = document.getElementById("game-canvas");
const garageUI = document.getElementById("garage-ui");
const garageOptionsEl = document.getElementById("garage-options");
const garageHintEl = document.getElementById("garage-hint");
const bestScoreVal = document.getElementById("best-score-val");
const btnSoundGarage = document.getElementById("btn-sound-garage");

const onlineModal = document.getElementById("online-modal");
const playerNameInput = document.getElementById("player-name-input");
const onlineSetupView = document.getElementById("online-setup-view");
const onlineRoomView = document.getElementById("online-room-view");
const roomCodeInput = document.getElementById("room-code-input");
const roomCodeDisplay = document.getElementById("room-code-display");
const netStatusDot = document.getElementById("net-status-dot");
const netStatusText = document.getElementById("net-status-text");
const slotMeName = document.getElementById("slot-me-name");
const slotMeCar = document.getElementById("slot-me-car");
const slotOppName = document.getElementById("slot-opp-name");
const slotOppCar = document.getElementById("slot-opp-car");
const slotOppReady = document.getElementById("slot-opp-ready");
const btnStartOnline = document.getElementById("btn-start-online");

const hudEl = document.getElementById("hud");
const hudModeLabel = document.getElementById("hud-mode-label");
const hudTimer = document.getElementById("hud-timer");
const hudScore = document.getElementById("hud-score");
const hudCombo = document.getElementById("hud-combo");
const hudOppPanel = document.getElementById("hud-opp-panel");
const hudOppName = document.getElementById("hud-opp-name");
const hudOppScore = document.getElementById("hud-opp-score");
const hudGear = document.getElementById("hud-gear");
const hudSpeed = document.getElementById("hud-speed");
const hudCamLabel = document.getElementById("hud-cam-label");
const hudRpmBar = document.getElementById("hud-rpm-bar");
const hudNitroBar = document.getElementById("hud-nitro-bar");
const btnSoundHud = document.getElementById("btn-sound-hud");
const btnAutoGas = document.getElementById("btn-auto-gas");
const minimapCanvas = document.getElementById("minimap-canvas");
const minimapCtx = minimapCanvas.getContext("2d");

const countdownBanner = document.getElementById("countdown-banner");
const driftPill = document.getElementById("drift-pill");
const driftPillTitle = document.getElementById("drift-pill-title");
const driftPillVal = document.getElementById("drift-pill-val");
const eventToast = document.getElementById("event-toast");
const oppIndicator = document.getElementById("opp-indicator");
const onlineEmoteBar = document.getElementById("online-emote-bar");

const finishOverlay = document.getElementById("finish-overlay");
const finishBadge = document.getElementById("finish-badge");
const finishTitle = document.getElementById("finish-title");
const finScore = document.getElementById("fin-score");
const finBestDrift = document.getElementById("fin-best-drift");
const finMakas = document.getElementById("fin-makas");
const finMaxSpeed = document.getElementById("fin-max-speed");
const finishOnlineCompare = document.getElementById("finish-online-compare");
const cmpMeName = document.getElementById("cmp-me-name");
const cmpMeVal = document.getElementById("cmp-me-val");
const cmpOppName = document.getElementById("cmp-opp-name");
const cmpOppVal = document.getElementById("cmp-opp-val");
const btnRematch = document.getElementById("btn-rematch");

bestScoreVal.textContent = String(cfg.bestScore);
playerNameInput.value = cfg.playerName || "Batuhan";

// ==================== THREE.JS SCENE & RENDERER ====================
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
} catch (err) {
  document.getElementById("webgl-error").classList.remove("hidden");
  document.getElementById("webgl-error-msg").textContent = "WebGL başlatılamadı: " + (err?.message || "Desteklenmiyor");
  throw err;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  document.getElementById("webgl-error").classList.remove("hidden");
});
canvas.addEventListener("webglcontextrestored", () => {
  document.getElementById("webgl-error").classList.add("hidden");
});

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141b29);
scene.fog = new THREE.FogExp2(0x1a2130, 0.0018);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 1300);

// Lightweight procedural PMREM studio/twilight reflection map so metallic car paint shines!
function buildStudioEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1b2436);
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff0d4, side: THREE.DoubleSide })
  );
  topPanel.position.set(0, 10, 0);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);
  const sideWarm = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 8),
    new THREE.MeshBasicMaterial({ color: 0xf0a850, side: THREE.DoubleSide })
  );
  sideWarm.position.set(12, 3, 4);
  sideWarm.rotation.y = -Math.PI / 2;
  envScene.add(sideWarm);
  const sideCool = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 8),
    new THREE.MeshBasicMaterial({ color: 0x5ca4e6, side: THREE.DoubleSide })
  );
  sideCool.position.set(-12, 3, -4);
  sideCool.rotation.y = Math.PI / 2;
  envScene.add(sideCool);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}
scene.environment = buildStudioEnvMap(renderer);

// Calm, eye-friendly twilight lighting (zero shadow-map cost, high mobile FPS!)
const hemiLight = new THREE.HemisphereLight(0x9cb8e8, 0x2c2630, 1.35);
scene.add(hemiLight);

const duskDirLight = new THREE.DirectionalLight(0xffd7a3, 1.85);
duskDirLight.position.set(140, 120, 90);
scene.add(duskDirLight);

const rimLight = new THREE.DirectionalLight(0x7eb6f0, 1.05);
rimLight.position.set(-140, 75, -110);
scene.add(rimLight);

// Build Track, World & Garage Studio
const trackMath = createTrackMath();
const { worldGroup, traffic, setCountdownLights } = buildWorld(trackMath);
scene.add(worldGroup);

const garageStage = buildGarageStage();
scene.add(garageStage);

// ==================== POOLED FX: SKID MARKS, SMOKE & SPARKS ====================
const fxGroup = new THREE.Group();
scene.add(fxGroup);

// Skid Marks Pool (240 dark quads laid flat behind rear tires)
const MAX_SKIDS = 240;
const skidGeo = new THREE.PlaneGeometry(0.32, 0.85);
skidGeo.rotateX(-Math.PI / 2);
const skidMat = new THREE.MeshBasicMaterial({
  color: 0x090b0f,
  transparent: true,
  opacity: 0.52,
  depthWrite: false,
});
const skidPool = [];
let skidCursor = 0;
for (let i = 0; i < MAX_SKIDS; i++) {
  const m = new THREE.Mesh(skidGeo, skidMat);
  m.visible = false;
  fxGroup.add(m);
  skidPool.push(m);
}

function dropSkid(x, z, yaw) {
  const m = skidPool[skidCursor];
  skidCursor = (skidCursor + 1) % MAX_SKIDS;
  m.position.set(x, 0.032, z);
  m.rotation.y = yaw;
  m.visible = true;
}

function clearSkids() {
  for (let i = 0; i < MAX_SKIDS; i++) skidPool[i].visible = false;
}

// Tire Smoke Puff Pool
function createSmokeTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, "rgba(218, 224, 234, 0.55)");
  g.addColorStop(0.55, "rgba(180, 190, 206, 0.22)");
  g.addColorStop(1, "rgba(180, 190, 206, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const MAX_SMOKE = 64;
const smokeTex = createSmokeTexture();
const smokePool = [];
let smokeCursor = 0;
for (let i = 0; i < MAX_SMOKE; i++) {
  const mat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.visible = false;
  fxGroup.add(sp);
  smokePool.push({ sprite: sp, life: 0, maxLife: 0.7, vx: 0, vy: 0, vz: 0 });
}

function spawnSmoke(x, z, vx, vz) {
  const p = smokePool[smokeCursor];
  smokeCursor = (smokeCursor + 1) % MAX_SMOKE;
  p.life = 0.001;
  p.maxLife = 0.55 + Math.random() * 0.28;
  p.vx = vx * 0.15 + (Math.random() - 0.5) * 1.6;
  p.vy = 1.1 + Math.random() * 0.9;
  p.vz = vz * 0.15 + (Math.random() - 0.5) * 1.6;
  p.sprite.position.set(x, 0.28, z);
  p.sprite.scale.set(0.75, 0.75, 1);
  p.sprite.material.opacity = 0.58;
  p.sprite.visible = true;
}

// Guardrail Spark Pool
const MAX_SPARKS = 24;
const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.32);
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc864 });
const sparkPool = [];
let sparkCursor = 0;
for (let i = 0; i < MAX_SPARKS; i++) {
  const m = new THREE.Mesh(sparkGeo, sparkMat);
  m.visible = false;
  fxGroup.add(m);
  sparkPool.push({ mesh: m, life: 0, vx: 0, vy: 0, vz: 0 });
}

function spawnSparks(x, z, count = 4) {
  for (let i = 0; i < count; i++) {
    const p = sparkPool[sparkCursor];
    sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
    p.life = 0.28 + Math.random() * 0.18;
    p.vx = (Math.random() - 0.5) * 14;
    p.vy = 2.5 + Math.random() * 4.5;
    p.vz = (Math.random() - 0.5) * 14;
    p.mesh.position.set(x, 0.55, z);
    p.mesh.visible = true;
  }
}

function updateParticles(dt) {
  for (let i = 0; i < MAX_SMOKE; i++) {
    const p = smokePool[i];
    if (p.life <= 0) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.life = 0;
      p.sprite.visible = false;
      continue;
    }
    const f = p.life / p.maxLife;
    p.sprite.position.x += p.vx * dt;
    p.sprite.position.y += p.vy * dt;
    p.sprite.position.z += p.vz * dt;
    const sc = 0.75 + f * 2.4;
    p.sprite.scale.set(sc, sc, 1);
    p.sprite.material.opacity = (1 - f) * 0.52;
  }

  for (let i = 0; i < MAX_SPARKS; i++) {
    const p = sparkPool[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.mesh.visible = false;
      continue;
    }
    p.vy -= 18 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
    p.mesh.position.z += p.vz * dt;
  }
}

// ==================== PLAYER & OPPONENT 3D CARS ====================
let playerCarMesh = buildCarMesh(cfg);
scene.add(playerCarMesh);

let oppCarMesh = null;
let oppCarConfigKey = "";

function rebuildPlayerCar() {
  const pos = playerCarMesh.position.clone();
  const rotY = playerCarMesh.rotation.y;
  scene.remove(playerCarMesh);
  playerCarMesh = buildCarMesh(cfg);
  playerCarMesh.position.copy(pos);
  playerCarMesh.rotation.y = rotY;
  scene.add(playerCarMesh);
}

function ensureOpponentCar(oppCfg) {
  const key = [oppCfg.car, oppCfg.color, oppCfg.rims, oppCfg.spoiler, oppCfg.underglow, oppCfg.plate].join("|");
  if (oppCarMesh && oppCarConfigKey === key) return;
  if (oppCarMesh) scene.remove(oppCarMesh);
  oppCarMesh = buildCarMesh(oppCfg);
  oppCarConfigKey = key;
  scene.add(oppCarMesh);
}

// ==================== GAME STATE ====================
let gameState = "garage"; // "garage" | "countdown" | "playing" | "finished"
let activeMode = "drift90"; // "drift90" | "race3" | "freeroam"
let onlineMode = "drift90";
let isOnlineMatch = false;
let camMode = 0; // 0: Yakın, 1: Uzak, 2: Kaput
const CAM_LABELS = ["YAKIN", "UZAK", "KAPUT"];

const isTouchDevice = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
let autoGas = isTouchDevice;
btnAutoGas.classList.toggle("active", autoGas);

// Garage orbit state
let garageYaw = 0.62;
let garagePitch = 0.24;
let draggingGarage = false;
let lastDragX = 0;
let lastDragY = 0;

// Player physics & scoring state
const player = {
  x: 0,
  z: 0,
  yaw: 0,
  vx: 0,
  vz: 0,
  steerSmooth: 0,
  trackIdx: 0,
  lastS: 0,
  lap: 1,
  passedHalfLap: false,
  nitro: 65,
  drifting: false,
  slipAngle: 0,
  activeDriftPts: 0,
  driftHoldTimer: 0,
  score: 0,
  combo: 1,
  comboTimer: 0,
  bestDrift: 0,
  makasCount: 0,
  maxSpeedKmh: 0,
  skidAccum: 0,
  smokeAccum: 0,
  bumpCooldown: 0,
  finishTime: 0,
  finished: false,
};

const oppState = {
  active: false,
  x: 0,
  z: 0,
  yaw: 0,
  tx: 0,
  tz: 0,
  tyaw: 0,
  vx: 0,
  vz: 0,
  steer: 0,
  drifting: false,
  braking: false,
  nitro: false,
  score: 0,
  lap: 1,
  finished: false,
  finishTime: 0,
  name: "Rakip",
};

let countdownTimer = 0;
let lastCountdownInt = 4;
let raceTimer = 90;
let elapsedRaceTime = 0;
let finishOrbitAngle = 0;
let toastTimer = 0;
let lastNetSend = 0;

// Camera smooth vectors
const camPosSmooth = new THREE.Vector3(0, 3, -8);
const camLookSmooth = new THREE.Vector3(0, 1, 4);

function showToast(text, duration = 1.6) {
  eventToast.textContent = text;
  eventToast.classList.remove("hidden");
  toastTimer = duration;
}

// ==================== GARAGE UI & LIVE CUSTOMIZATION ====================
let currentTab = "car";

function renderGarageOptions() {
  garageOptionsEl.innerHTML = "";

  if (currentTab === "car") {
    CAR_DEFS.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "opt-chip" + (cfg.car === c.id ? " active" : "");
      btn.innerHTML = c.name + " <small>" + c.tag + "</small>";
      btn.onclick = () => {
        audio.unlock();
        cfg.car = c.id;
        saveConfig(cfg);
        rebuildPlayerCar();
        renderGarageOptions();
        syncLobbyPresence();
      };
      garageOptionsEl.appendChild(btn);
    });
  } else if (currentTab === "paint") {
    PAINT_DEFS.forEach((p) => {
      const btn = document.createElement("button");
      btn.className = "opt-chip" + (cfg.color === p.id ? " active" : "");
      btn.innerHTML = '<span class="swatch" style="background:' + p.hex + '"></span>' + p.name;
      btn.onclick = () => {
        audio.unlock();
        cfg.color = p.id;
        saveConfig(cfg);
        updateCarCustomization(playerCarMesh, { color: p.id });
        renderGarageOptions();
        syncLobbyPresence();
      };
      garageOptionsEl.appendChild(btn);
    });
  } else if (currentTab === "rims") {
    RIM_DEFS.forEach((r) => {
      const btn = document.createElement("button");
      btn.className = "opt-chip" + (cfg.rims === r.id ? " active" : "");
      btn.innerHTML = '<span class="swatch" style="background:' + r.color + '"></span>' + r.name;
      btn.onclick = () => {
        audio.unlock();
        cfg.rims = r.id;
        saveConfig(cfg);
        updateCarCustomization(playerCarMesh, { rims: r.id });
        renderGarageOptions();
        syncLobbyPresence();
      };
      garageOptionsEl.appendChild(btn);
    });
  } else if (currentTab === "spoiler") {
    SPOILER_DEFS.forEach((s) => {
      const btn = document.createElement("button");
      btn.className = "opt-chip" + (cfg.spoiler === s.id ? " active" : "");
      btn.textContent = s.name;
      btn.onclick = () => {
        audio.unlock();
        cfg.spoiler = s.id;
        saveConfig(cfg);
        updateCarCustomization(playerCarMesh, { spoiler: s.id });
        renderGarageOptions();
        syncLobbyPresence();
      };
      garageOptionsEl.appendChild(btn);
    });
  } else if (currentTab === "underglow") {
    UNDERGLOW_DEFS.forEach((u) => {
      const btn = document.createElement("button");
      btn.className = "opt-chip" + (cfg.underglow === u.id ? " active" : "");
      btn.innerHTML = (u.hex ? '<span class="swatch" style="background:' + u.hex + '"></span>' : "") + u.name;
      btn.onclick = () => {
        audio.unlock();
        cfg.underglow = u.id;
        saveConfig(cfg);
        updateCarCustomization(playerCarMesh, { underglow: u.id });
        renderGarageOptions();
        syncLobbyPresence();
      };
      garageOptionsEl.appendChild(btn);
    });
  } else if (currentTab === "plate") {
    const wrap = document.createElement("div");
    wrap.className = "plate-editor";
    wrap.innerHTML =
      '<div class="plate-input-wrap"><span class="plate-preview-tr">TR</span>' +
      '<input id="plate-text-input" class="plate-input" type="text" maxlength="11" value="' +
      (cfg.plate || "34 BYC 53").replace(/"/g, "") +
      '" placeholder="34 BYC 53" /></div>';
    garageOptionsEl.appendChild(wrap);
    const inp = wrap.querySelector("#plate-text-input");
    inp.addEventListener("input", () => {
      const val = inp.value.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 11);
      cfg.plate = val || "34 BYC 53";
      saveConfig(cfg);
      updateCarCustomization(playerCarMesh, { plate: cfg.plate });
      syncLobbyPresence();
    });
  }
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentTab = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    renderGarageOptions();
  });
});

document.querySelectorAll("#solo-mode-selector .mode-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeMode = btn.dataset.mode;
    document.querySelectorAll("#solo-mode-selector .mode-chip").forEach((b) => b.classList.toggle("active", b === btn));
  });
});

document.querySelectorAll("#online-mode-selector .mode-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    onlineMode = btn.dataset.omode;
    document.querySelectorAll("#online-mode-selector .mode-chip").forEach((b) => b.classList.toggle("active", b === btn));
    syncLobbyPresence();
  });
});

// Garage drag-to-orbit on canvas
canvas.addEventListener("pointerdown", (e) => {
  if (gameState !== "garage") return;
  draggingGarage = true;
  lastDragX = e.clientX;
  lastDragY = e.clientY;
  garageHintEl.style.opacity = "0";
});
window.addEventListener("pointermove", (e) => {
  if (!draggingGarage || gameState !== "garage") return;
  const dx = e.clientX - lastDragX;
  const dy = e.clientY - lastDragY;
  lastDragX = e.clientX;
  lastDragY = e.clientY;
  garageYaw -= dx * 0.0085;
  garagePitch = Math.max(0.08, Math.min(0.55, garagePitch + dy * 0.005));
});
window.addEventListener("pointerup", () => {
  draggingGarage = false;
});

// Sound toggle sync
function updateSoundIcons() {
  const icon = audio.isMuted() ? "🔇" : "🔊";
  btnSoundGarage.textContent = icon;
  btnSoundHud.textContent = icon;
}
updateSoundIcons();

[btnSoundGarage, btnSoundHud].forEach((b) => {
  b.addEventListener("click", () => {
    audio.unlock();
    audio.toggleMute();
    updateSoundIcons();
  });
});

// ==================== CONTROLS (KEYBOARD + MULTI-TOUCH POINTER MAP) ====================
const keys = {};
window.addEventListener("keydown", (e) => {
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  keys[e.code] = true;
  if (e.code === "KeyC" && (gameState === "playing" || gameState === "countdown")) {
    cycleCamera();
  } else if (e.code === "KeyH" && gameState === "playing") {
    triggerHorn();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

const touchState = { left: false, right: false, drift: false, nitro: false, brake: false };
const activePointers = new Map();

function recomputeTouchState() {
  touchState.left = false;
  touchState.right = false;
  touchState.drift = false;
  touchState.nitro = false;
  touchState.brake = false;
  for (const ctrl of activePointers.values()) {
    if (ctrl in touchState) touchState[ctrl] = true;
  }
  document.querySelectorAll(".tbtn[data-ctrl]").forEach((btn) => {
    btn.classList.toggle("pressed", !!touchState[btn.dataset.ctrl]);
  });
}

document.querySelectorAll(".tbtn[data-ctrl]").forEach((btn) => {
  const ctrl = btn.dataset.ctrl;
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    activePointers.set(e.pointerId, ctrl);
    recomputeTouchState();
  });
  const release = (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.delete(e.pointerId);
      recomputeTouchState();
    }
  };
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("lostpointercapture", release);
});

function cycleCamera() {
  camMode = (camMode + 1) % 3;
  hudCamLabel.textContent = CAM_LABELS[camMode];
}
document.getElementById("btn-cam").addEventListener("click", cycleCamera);

btnAutoGas.addEventListener("click", () => {
  autoGas = !autoGas;
  btnAutoGas.classList.toggle("active", autoGas);
});

function triggerHorn() {
  audio.unlock();
  audio.playHorn();
  if (isOnlineMatch) net.sendEvent("HORN");
}

document.querySelectorAll(".emote-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.dataset.action === "horn") {
      triggerHorn();
    } else if (btn.dataset.emote && isOnlineMatch) {
      net.sendEvent("EMOTE", { emote: btn.dataset.emote });
      showToast("Sen: " + btn.dataset.emote, 1.3);
    }
  });
});

// ==================== ONLINE MULTIPLAYER (KRDNet) ====================
const net = new KRDNet({
  onStatus(status, text) {
    netStatusText.textContent = text;
    netStatusDot.className = "status-dot " + (status === "online" ? "online" : status === "error" ? "error" : "");
  },
  onOpponentChange(opp, isNew) {
    updateLobbySlots();
    if (opp) {
      oppState.name = opp.name || "Rakip";
      ensureOpponentCar(opp);
      if (isNew && gameState === "garage") {
        audio.unlock();
        audio.playMakasChime();
      }
    } else {
      oppState.active = false;
      if (oppCarMesh) oppCarMesh.visible = false;
    }
  },
  onEvent(ev) {
    if (ev.type === "START") {
      onlineMode = ev.mode || "drift90";
      startMatch(onlineMode, true);
    } else if (ev.type === "REMATCH") {
      onlineMode = ev.mode || onlineMode;
      startMatch(onlineMode, true);
    } else if (ev.type === "HORN") {
      audio.playHorn();
      showToast("📯 " + (oppState.name || "Rakip") + " korna çaldı!", 1.4);
    } else if (ev.type === "EMOTE") {
      showToast((oppState.name || "Rakip") + ": " + (ev.emote || "🔥"), 1.6);
    } else if (ev.type === "FINISH") {
      oppState.finished = true;
      oppState.score = ev.score ?? oppState.score;
      oppState.finishTime = ev.finishTime ?? oppState.finishTime;
      if (gameState === "finished") updateFinishComparison();
    }
  },
  onState(st) {
    if (!oppCarMesh) ensureOpponentCar(st);
    else if (st.car && st.car !== oppCarMesh.userData.config.car) ensureOpponentCar(st);
    else updateCarCustomization(oppCarMesh, st);

    oppState.active = true;
    oppState.tx = st.x;
    oppState.tz = st.z;
    oppState.tyaw = st.yaw;
    oppState.vx = st.vx || 0;
    oppState.vz = st.vz || 0;
    oppState.steer = st.steer || 0;
    oppState.drifting = !!st.drifting;
    oppState.braking = !!st.braking;
    oppState.nitro = !!st.nitro;
    oppState.score = st.score || 0;
    oppState.lap = st.lap || 1;
    if (st.finished) {
      oppState.finished = true;
      oppState.finishTime = st.finishTime || oppState.finishTime;
    }
  },
});

function getPresencePayload() {
  return {
    name: (playerNameInput.value || cfg.playerName || "Batuhan").trim().slice(0, 14) || "Batuhan",
    car: cfg.car,
    color: cfg.color,
    rims: cfg.rims,
    spoiler: cfg.spoiler,
    underglow: cfg.underglow,
    plate: cfg.plate,
    mode: onlineMode,
    ready: true,
  };
}

function syncLobbyPresence() {
  if (net.roomCode) net.updatePresence(getPresencePayload());
  updateLobbySlots();
}

function updateLobbySlots() {
  const meName = (playerNameInput.value || cfg.playerName || "Batuhan").trim() || "Batuhan";
  const myCarDef = CAR_DEFS.find((c) => c.id === cfg.car) || CAR_DEFS[0];
  slotMeName.textContent = meName;
  slotMeCar.textContent = myCarDef.name + " · " + (cfg.plate || "34 BYC 53");

  if (net.opponent) {
    const oppDef = CAR_DEFS.find((c) => c.id === net.opponent.car) || CAR_DEFS[0];
    slotOppName.textContent = net.opponent.name || "Rakip";
    slotOppCar.textContent = oppDef.name + " · " + (net.opponent.plate || "34 KRD 01");
    slotOppReady.textContent = "HAZIR";
    slotOppReady.className = "slot-ready ready";

    if (net.isHost) {
      btnStartOnline.disabled = false;
      btnStartOnline.textContent = "YARIŞI BAŞLAT";
    } else {
      btnStartOnline.disabled = true;
      btnStartOnline.textContent = "ODA KURUCUSU BAŞLATACAK...";
    }
  } else {
    slotOppName.textContent = "Bekleniyor...";
    slotOppCar.textContent = "Linki kardeşine gönder";
    slotOppReady.textContent = "BEKLİYOR";
    slotOppReady.className = "slot-ready waiting";
    btnStartOnline.disabled = true;
    btnStartOnline.textContent = "RAKİP BEKLENİYOR...";
  }
}

function openRoomView(code, isHost) {
  onlineSetupView.classList.add("hidden");
  onlineRoomView.classList.remove("hidden");
  roomCodeDisplay.textContent = code;
  net.join(code, isHost, getPresencePayload());
  updateLobbySlots();
}

playerNameInput.addEventListener("input", () => {
  cfg.playerName = playerNameInput.value.trim().slice(0, 14) || "Batuhan";
  saveConfig(cfg);
  syncLobbyPresence();
});

document.getElementById("btn-open-online").addEventListener("click", () => {
  audio.unlock();
  onlineModal.classList.remove("hidden");
  updateLobbySlots();
});

document.getElementById("btn-close-online").addEventListener("click", () => {
  onlineModal.classList.add("hidden");
});

document.getElementById("btn-create-room").addEventListener("click", () => {
  audio.unlock();
  const code = KRDNet.generateCode();
  openRoomView(code, true);
});

document.getElementById("btn-join-room").addEventListener("click", () => {
  audio.unlock();
  const code = KRDNet.normalizeCode(roomCodeInput.value);
  if (code.length < 3) {
    roomCodeInput.focus();
    return;
  }
  openRoomView(code, false);
});

document.getElementById("btn-leave-room").addEventListener("click", () => {
  net.leave();
  onlineRoomView.classList.add("hidden");
  onlineSetupView.classList.remove("hidden");
});

document.getElementById("btn-share-link").addEventListener("click", async () => {
  if (!net.roomCode) return;
  const url = KRDNet.buildShareUrl(net.roomCode);
  const text = "KRD Underground 3D'de kapışalım! Oda: " + net.roomCode;
  if (navigator.share) {
    try {
      await navigator.share({ title: "KRD Underground 3D", text, url });
      return;
    } catch {}
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast("Link kopyalandı!", 1.8);
  } catch {
    prompt("Bu linki kardeşine gönder:", url);
  }
});

document.getElementById("btn-copy-link").addEventListener("click", async () => {
  if (!net.roomCode) return;
  const url = KRDNet.buildShareUrl(net.roomCode);
  const btn = document.getElementById("btn-copy-link");
  try {
    await navigator.clipboard.writeText(url);
    btn.textContent = "Kopyalandı ✓";
    setTimeout(() => { btn.textContent = "Linki Kopyala"; }, 1600);
  } catch {
    prompt("Linki kopyala:", url);
  }
});

btnStartOnline.addEventListener("click", () => {
  if (!net.isHost || !net.opponent) return;
  audio.unlock();
  net.sendEvent("START", { mode: onlineMode, startAt: Date.now() + 300 });
  startMatch(onlineMode, true);
});

// ==================== MATCH LIFECYCLE ====================
function enterGarage() {
  gameState = "garage";
  isOnlineMatch = false;
  audio.setIdle(false);
  worldGroup.visible = false;
  fxGroup.visible = false;
  garageStage.visible = true;
  if (oppCarMesh) oppCarMesh.visible = false;

  garageUI.classList.remove("hidden");
  hudEl.classList.add("hidden");
  finishOverlay.classList.add("hidden");

  playerCarMesh.position.set(0, 0, 0);
  playerCarMesh.rotation.set(0, 0, 0);
  bestScoreVal.textContent = String(cfg.bestScore);
}

function startMatch(mode, online) {
  audio.unlock();
  activeMode = mode;
  isOnlineMatch = !!online;

  onlineModal.classList.add("hidden");
  garageUI.classList.add("hidden");
  finishOverlay.classList.add("hidden");
  hudEl.classList.remove("hidden");

  worldGroup.visible = true;
  fxGroup.visible = true;
  garageStage.visible = false;
  clearSkids();

  // Position player slightly behind start/finish line
  const startS = trackMath.totalLength - 14;
  const smp = trackMath.sampleAtS(startS);
  const laneOff = isOnlineMatch ? (net.isHost ? -2.8 : 2.8) : 0;

  player.x = smp.pos.x + smp.right.x * laneOff;
  player.z = smp.pos.z + smp.right.z * laneOff;
  player.yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
  player.vx = 0;
  player.vz = 0;
  player.steerSmooth = 0;
  player.trackIdx = smp.idx;
  player.lastS = startS;
  player.lap = 1;
  player.passedHalfLap = false;
  player.nitro = 68;
  player.drifting = false;
  player.slipAngle = 0;
  player.activeDriftPts = 0;
  player.driftHoldTimer = 0;
  player.score = 0;
  player.combo = 1;
  player.comboTimer = 0;
  player.bestDrift = 0;
  player.makasCount = 0;
  player.maxSpeedKmh = 0;
  player.finishTime = 0;
  player.finished = false;

  playerCarMesh.position.set(player.x, 0, player.z);
  playerCarMesh.rotation.set(0, player.yaw, 0);

  // Snap camera behind car immediately
  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);
  camPosSmooth.set(player.x - fx * 7.5, 3.0, player.z - fz * 7.5);
  camLookSmooth.set(player.x + fx * 4.5, 1.1, player.z + fz * 4.5);

  if (isOnlineMatch && net.opponent) {
    ensureOpponentCar(net.opponent);
    const oppLane = net.isHost ? 2.8 : -2.8;
    oppState.x = oppState.tx = smp.pos.x + smp.right.x * oppLane;
    oppState.z = oppState.tz = smp.pos.z + smp.right.z * oppLane;
    oppState.yaw = oppState.tyaw = player.yaw;
    oppState.score = 0;
    oppState.lap = 1;
    oppState.finished = false;
    oppState.finishTime = 0;
    oppState.active = true;
    oppCarMesh.visible = true;
    oppCarMesh.position.set(oppState.x, 0, oppState.z);
    oppCarMesh.rotation.y = oppState.yaw;

    hudOppPanel.classList.remove("hidden");
    hudOppName.textContent = net.opponent.name || "Kardeş";
    hudOppScore.textContent = "0";
    onlineEmoteBar.classList.remove("hidden");
  } else {
    hudOppPanel.classList.add("hidden");
    onlineEmoteBar.classList.add("hidden");
    oppIndicator.classList.add("hidden");
    if (oppCarMesh) oppCarMesh.visible = false;
  }

  raceTimer = activeMode === "drift90" ? 90 : 0;
  elapsedRaceTime = 0;
  hudModeLabel.textContent =
    activeMode === "drift90" ? "90sn DRİFT" :
    activeMode === "race3" ? "TUR 1 / 3" : "SERBEST SÜRÜŞ";

  if (activeMode === "freeroam") {
    gameState = "playing";
    countdownBanner.classList.add("hidden");
    setCountdownLights(4);
  } else {
    gameState = "countdown";
    countdownTimer = 3.2;
    lastCountdownInt = 4;
    countdownBanner.classList.remove("hidden");
    countdownBanner.textContent = "3";
    setCountdownLights(1);
  }
}

function finishMatch() {
  if (gameState === "finished") return;
  gameState = "finished";
  player.finished = true;
  player.finishTime = elapsedRaceTime;

  // Bank any ongoing drift
  if (player.activeDriftPts > 0) {
    bankDriftPoints();
  }

  if (player.score > cfg.bestScore) {
    cfg.bestScore = Math.round(player.score);
    saveConfig(cfg);
    bestScoreVal.textContent = String(cfg.bestScore);
  }

  if (isOnlineMatch) {
    net.sendEvent("FINISH", { score: Math.round(player.score), finishTime: player.finishTime });
  }

  audio.setIdle(false);
  hudEl.classList.add("hidden");
  finishOverlay.classList.remove("hidden");
  finishOrbitAngle = player.yaw + 0.8;

  finScore.textContent = Math.round(player.score).toLocaleString("tr-TR");
  finBestDrift.textContent = Math.round(player.bestDrift).toLocaleString("tr-TR");
  finMakas.textContent = String(player.makasCount);
  finMaxSpeed.textContent = Math.round(player.maxSpeedKmh) + " km/s";

  if (isOnlineMatch) {
    finishOnlineCompare.classList.remove("hidden");
    btnRematch.textContent = "TEKRAR KAPIŞ";
    updateFinishComparison();
  } else {
    finishOnlineCompare.classList.add("hidden");
    btnRematch.textContent = "TEKRAR OYNA";
    finishBadge.textContent = activeMode === "race3" ? "3 TUR TAMAMLANDI" : "SÜRE DOLDU";
    finishTitle.textContent = player.score >= cfg.bestScore && player.score > 500 ? "YENİ REKOR!" : "MÜTHİŞ SÜRÜŞ!";
  }
}

function updateFinishComparison() {
  const myVal = activeMode === "race3" ? formatTime(player.finishTime) : Math.round(player.score).toLocaleString("tr-TR");
  const oppVal = activeMode === "race3"
    ? (oppState.finished ? formatTime(oppState.finishTime) : "Yarışıyor...")
    : Math.round(oppState.score).toLocaleString("tr-TR");

  cmpMeName.textContent = cfg.playerName || "Sen";
  cmpMeVal.textContent = myVal;
  cmpOppName.textContent = oppState.name || "Rakip";
  cmpOppVal.textContent = oppVal;

  finishBadge.textContent = "ONLİNE KAPIŞMA SONUCU";
  if (activeMode === "drift90") {
    if (player.score > oppState.score) finishTitle.textContent = "ZAFER SENİN! 🏆";
    else if (player.score < oppState.score) finishTitle.textContent = (oppState.name || "Rakip") + " KAZANDI";
    else finishTitle.textContent = "BERABERE!";
  } else {
    if (!oppState.finished || player.finishTime <= oppState.finishTime) finishTitle.textContent = "BİRİNCİ BİTİRDİN! 🏆";
    else finishTitle.textContent = "İKİNCİ OLDUN";
  }
}

document.getElementById("btn-play-solo").addEventListener("click", () => {
  startMatch(activeMode, false);
});

document.getElementById("btn-exit-garage").addEventListener("click", () => {
  if (isOnlineMatch) net.leave();
  enterGarage();
});

document.getElementById("btn-finish-garage").addEventListener("click", () => {
  enterGarage();
});

btnRematch.addEventListener("click", () => {
  if (isOnlineMatch && net.connected) {
    net.sendEvent("REMATCH", { mode: onlineMode });
    startMatch(onlineMode, true);
  } else {
    startMatch(activeMode, false);
  }
});

// ==================== PHYSICS & DRIFT SCORING ====================
function bankDriftPoints() {
  if (player.activeDriftPts >= 25) {
    const pts = Math.round(player.activeDriftPts * player.combo);
    player.score += pts;
    if (pts > player.bestDrift) player.bestDrift = pts;
    player.combo = Math.min(5, player.combo + 1);
    player.comboTimer = 4.2;
  }
  player.activeDriftPts = 0;
  driftPill.classList.add("hidden");
}

function updatePlayerPhysics(dt) {
  const carDef = CAR_DEFS.find((c) => c.id === cfg.car) || CAR_DEFS[0];

  const leftIn = (keys["KeyA"] || keys["ArrowLeft"] || touchState.left) ? 1 : 0;
  const rightIn = (keys["KeyD"] || keys["ArrowRight"] || touchState.right) ? 1 : 0;
  const brakeIn = (keys["KeyS"] || keys["ArrowDown"] || touchState.brake) ? 1 : 0;
  const gasIn = (keys["KeyW"] || keys["ArrowUp"] || (autoGas && !brakeIn)) ? 1 : 0;
  const driftBtn = !!(keys["Space"] || touchState.drift);
  const nitroBtn = !!(keys["ShiftLeft"] || keys["ShiftRight"] || keys["KeyN"] || touchState.nitro);

  const steerTarget = leftIn - rightIn; // +1 left, -1 right
  player.steerSmooth += (steerTarget - player.steerSmooth) * Math.min(1, dt * 11);

  const nitroActive = nitroBtn && player.nitro > 1.5 && gasIn > 0 && !brakeIn;
  if (nitroActive) {
    player.nitro = Math.max(0, player.nitro - 25 * dt);
  } else {
    player.nitro = Math.min(100, player.nitro + 3.8 * dt);
  }

  // Decompose velocity into car local forward & right components
  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);
  const rx = -fz;
  const rz = fx;

  let vFwd = player.vx * fx + player.vz * fz;
  let vLat = player.vx * rx + player.vz * rz;
  const speed = Math.hypot(player.vx, player.vz);
  const kmh = speed * 3.6;
  if (kmh > player.maxSpeedKmh) player.maxSpeedKmh = kmh;

  // Engine thrust & braking
  const maxUnitsPerSec = (carDef.topSpeed / 3.6) * (nitroActive ? 1.17 : 1.0);
  const baseAccel = 30.5 * carDef.accel * (nitroActive ? 1.38 : 1.0);

  if (gasIn > 0) {
    const topFactor = Math.max(0.08, 1 - (Math.max(0, vFwd) / maxUnitsPerSec) * 0.88);
    vFwd += baseAccel * topFactor * dt;
  }
  if (brakeIn > 0) {
    if (vFwd > 1.5) {
      vFwd = Math.max(0, vFwd - 48 * dt);
    } else {
      vFwd = Math.max(-16, vFwd - 20 * dt);
    }
  }
  // Natural rolling & aero drag
  vFwd *= Math.pow(0.92, dt);

  // Arcade NFS Drift Steering & Lateral Grip
  const steerSpeedFactor = Math.min(1, speed / 9) * (1 - Math.min(0.32, speed / 120));
  const wantDrift = driftBtn || (Math.abs(player.steerSmooth) > 0.72 && kmh > 78);
  const yawRate = (wantDrift ? 2.45 : 1.92) * steerSpeedFactor * (vFwd >= -0.5 ? 1 : -1);
  player.yaw += player.steerSmooth * yawRate * dt;

  // Re-project after yaw change so turning naturally induces slip angle
  const nfx = Math.sin(player.yaw);
  const nfz = Math.cos(player.yaw);
  const nrx = -nfz;
  const nrz = nfx;

  // Recompute world velocity from previous frame then project onto new basis
  const wx = fx * vFwd + rx * vLat;
  const wz = fz * vFwd + rz * vLat;
  let newFwd = wx * nfx + wz * nfz;
  let newLat = wx * nrx + wz * nrz;

  // Lateral grip damping (relaxed during drift for silky sweeping slides, crisp otherwise)
  const latDamping = wantDrift ? (2.35 * carDef.driftGrip) : (7.6 * carDef.driftGrip);
  newLat *= Math.exp(-latDamping * dt);

  // Softly cap max lateral slip so player NEVER spins out uncontrollably
  const maxLatSpeed = Math.max(6, Math.abs(newFwd) * 0.82);
  if (Math.abs(newLat) > maxLatSpeed) {
    newLat = Math.sign(newLat) * maxLatSpeed;
  }

  // Slight drift forward assist so long sweeping drifts carry thrilling speed
  if (wantDrift && gasIn > 0 && kmh > 45 && Math.abs(newLat) > 3.5) {
    newFwd += 4.2 * dt;
  }

  player.vx = nfx * newFwd + nrx * newLat;
  player.vz = nfz * newFwd + nrz * newLat;
  player.x += player.vx * dt;
  player.z += player.vz * dt;

  // Elastic Guardrail Collision along track bounds
  const proj = trackMath.project(player.x, player.z, player.trackIdx);
  player.trackIdx = proj.idx;

  const maxLat = ROAD_HALF - 1.25;
  if (Math.abs(proj.lateral) > maxLat) {
    const sign = Math.sign(proj.lateral);
    const excess = Math.abs(proj.lateral) - maxLat;
    player.x -= proj.right.x * sign * excess;
    player.z -= proj.right.z * sign * excess;

    // Reflect outward velocity component gently while preserving forward glide
    const vOut = player.vx * proj.right.x * sign + player.vz * proj.right.z * sign;
    if (vOut > 0) {
      player.vx -= proj.right.x * sign * vOut * 1.35;
      player.vz -= proj.right.z * sign * vOut * 1.35;
      player.vx *= 0.92;
      player.vz *= 0.92;
      if (vOut > 4.5 && player.bumpCooldown <= 0) {
        audio.playBump(Math.min(1, vOut / 18));
        spawnSparks(player.x + proj.right.x * sign * 0.9, player.z + proj.right.z * sign * 0.9, 5);
        player.bumpCooldown = 0.28;
      }
    }
  }
  if (player.bumpCooldown > 0) player.bumpCooldown -= dt;

  // Lap & Checkpoint Progression
  if (proj.t > 0.45 && proj.t < 0.75) {
    player.passedHalfLap = true;
  }
  if (player.passedHalfLap && player.lastS > trackMath.totalLength * 0.85 && proj.s < trackMath.totalLength * 0.15) {
    player.passedHalfLap = false;
    player.lap += 1;
    if (activeMode === "race3") {
      if (player.lap > 3) {
        finishMatch();
      } else {
        hudModeLabel.textContent = "TUR " + player.lap + " / 3";
        showToast("TUR " + player.lap + " / 3!", 1.5);
        audio.playMakasChime();
      }
    }
  }
  player.lastS = proj.s;

  // Slip Angle & Drift Scoring
  const slipRad = speed > 5 ? Math.atan2(Math.abs(newLat), Math.max(1, Math.abs(newFwd))) : 0;
  const slipDeg = slipRad * (180 / Math.PI);
  player.slipAngle = slipDeg;
  player.drifting = slipDeg > 11 && kmh > 36;

  // Check Online Tandem Drift Bonus
  let isTandem = false;
  if (isOnlineMatch && oppState.active && player.drifting && oppState.drifting) {
    const distOpp = Math.hypot(player.x - oppState.x, player.z - oppState.z);
    if (distOpp < 20) isTandem = true;
  }

  if (player.drifting) {
    const rate = (slipDeg * 4.4 + kmh * 0.65) * (isTandem ? 2.0 : 1.0);
    player.activeDriftPts += rate * dt;
    player.driftHoldTimer = 0.75;
    player.nitro = Math.min(100, player.nitro + 11.5 * dt);

    driftPill.classList.remove("hidden");
    driftPillTitle.textContent = isTandem
      ? "TANDEM ×2! " + Math.round(slipDeg) + "°"
      : "DRİFT " + Math.round(slipDeg) + "°";
    driftPillVal.textContent = "+" + Math.round(player.activeDriftPts * player.combo);

    // Emit Skid Marks & Tire Smoke from both rear tires
    player.skidAccum += dt;
    if (player.skidAccum >= 0.028) {
      player.skidAccum = 0;
      const rearZ = -1.32;
      [-0.86, 0.86].forEach((sideX) => {
        const wxRear = player.x + nfx * rearZ + nrx * sideX;
        const wzRear = player.z + nfz * rearZ + nrz * sideX;
        dropSkid(wxRear, wzRear, player.yaw);
      });
    }
    player.smokeAccum += dt;
    if (player.smokeAccum >= 0.045) {
      player.smokeAccum = 0;
      const rearZ = -1.42;
      [-0.86, 0.86].forEach((sideX) => {
        const wxRear = player.x + nfx * rearZ + nrx * sideX;
        const wzRear = player.z + nfz * rearZ + nrz * sideX;
        spawnSmoke(wxRear, wzRear, player.vx, player.vz);
      });
    }
  } else {
    if (player.driftHoldTimer > 0) {
      player.driftHoldTimer -= dt;
      if (player.driftHoldTimer <= 0) {
        bankDriftPoints();
      }
    }
  }

  // Combo decay
  if (player.combo > 1 && !player.drifting) {
    player.comboTimer -= dt;
    if (player.comboTimer <= 0) {
      player.combo = 1;
    }
  }

  // Traffic Collision & MAKAS! Near-Miss Detection
  for (let i = 0; i < traffic.length; i++) {
    const tc = traffic[i];
    const dx = player.x - tc.x;
    const dz = player.z - tc.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 2.55) {
      // Gentle bounce off traffic
      const nx = dx / Math.max(0.01, dist);
      const nz = dz / Math.max(0.01, dist);
      player.x = tc.x + nx * 2.6;
      player.z = tc.z + nz * 2.6;
      player.vx = player.vx * 0.65 + nx * 9;
      player.vz = player.vz * 0.65 + nz * 9;
      tc.passedCooldown = 2.0;
      if (player.bumpCooldown <= 0) {
        audio.playBump(0.85);
        spawnSparks((player.x + tc.x) * 0.5, (player.z + tc.z) * 0.5, 6);
        player.bumpCooldown = 0.35;
      }
    } else if (dist < 4.5 && tc.passedCooldown <= 0 && kmh > 68) {
      tc.passedCooldown = 3.5;
      player.makasCount += 1;
      const bonus = 350 * player.combo;
      player.score += bonus;
      player.combo = Math.min(5, player.combo + 1);
      player.comboTimer = 4.5;
      player.nitro = Math.min(100, player.nitro + 18);
      audio.playMakasChime();
      showToast("MAKAS! +" + bonus, 1.45);
    }
  }

  // Update 3D Player Car transform & FX
  playerCarMesh.position.set(player.x, 0, player.z);
  playerCarMesh.rotation.y = player.yaw;
  updateCarFX(playerCarMesh, dt, {
    speed: newFwd,
    steer: player.steerSmooth,
    braking: brakeIn > 0,
    drifting: player.drifting,
    nitro: nitroActive,
    slipAngle: player.slipAngle * Math.sign(newLat || 1),
  });

  // Update Engine Audio & HUD Gauges
  const { gear, rpm } = audio.update(dt, {
    kmh,
    throttle: gasIn,
    slipAngle: player.slipAngle,
    drifting: player.drifting,
    nitro: nitroActive,
  });

  hudSpeed.textContent = String(Math.round(kmh));
  hudGear.textContent = vFwd < -1 ? "R" : String(gear);
  hudRpmBar.style.width = Math.min(100, Math.max(8, ((rpm - 1000) / 6900) * 100)) + "%";
  hudNitroBar.style.width = Math.round(player.nitro) + "%";
  hudScore.textContent = Math.round(player.score).toLocaleString("tr-TR");
  hudCombo.textContent = "×" + player.combo;

  // Dynamic Nitro FOV Warp (56 -> 74)
  const targetFov = nitroActive ? 74 : 56 + Math.min(8, kmh / 36);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6.5);
  camera.updateProjectionMatrix();

  return { nitroActive, brakeIn: brakeIn > 0 };
}

// ==================== CAMERA RIG ====================
function updateChaseCamera(dt) {
  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);
  const speed = Math.hypot(player.vx, player.vz);

  // Blend car heading with velocity vector so drifting shows off the car's dramatic side profile!
  let dirX = fx;
  let dirZ = fz;
  if (speed > 8) {
    const vxN = player.vx / speed;
    const vzN = player.vz / speed;
    dirX = fx * 0.55 + vxN * 0.45;
    dirZ = fz * 0.55 + vzN * 0.45;
    const len = Math.hypot(dirX, dirZ) || 1;
    dirX /= len;
    dirZ /= len;
  }

  if (camMode === 2) {
    // Hood Cam
    camera.position.set(player.x + fx * 0.65, 1.38, player.z + fz * 0.65);
    camera.lookAt(player.x + fx * 18, 1.15, player.z + fz * 18);
    return;
  }

  const dist = camMode === 0 ? 6.8 : 9.6;
  const height = camMode === 0 ? 2.65 : 3.9;
  const targetPos = new THREE.Vector3(player.x - dirX * dist, height, player.z - dirZ * dist);
  const targetLook = new THREE.Vector3(player.x + fx * 5.2, 1.05, player.z + fz * 5.2);

  const spring = 1 - Math.exp(-8.5 * dt);
  camPosSmooth.lerp(targetPos, spring);
  camLookSmooth.lerp(targetLook, 1 - Math.exp(-12 * dt));

  camera.position.copy(camPosSmooth);
  camera.lookAt(camLookSmooth);
}

// ==================== MINIMAP RENDERER ====================
let minimapBounds = null;
function computeMinimapBounds() {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  trackMath.samples.forEach((s) => {
    if (s.pos.x < minX) minX = s.pos.x;
    if (s.pos.x > maxX) maxX = s.pos.x;
    if (s.pos.z < minZ) minZ = s.pos.z;
    if (s.pos.z > maxZ) maxZ = s.pos.z;
  });
  minimapBounds = { minX, maxX, minZ, maxZ };
}
computeMinimapBounds();

function drawMinimap() {
  const ctx = minimapCtx;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  ctx.clearRect(0, 0, w, h);

  const pad = 14;
  const spanX = minimapBounds.maxX - minimapBounds.minX;
  const spanZ = minimapBounds.maxZ - minimapBounds.minZ;
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const offX = (w - spanX * scale) * 0.5;
  const offY = (h - spanZ * scale) * 0.5;

  const toMap = (x, z) => [
    offX + (x - minimapBounds.minX) * scale,
    offY + (z - minimapBounds.minZ) * scale,
  ];

  // Track loop
  ctx.beginPath();
  for (let i = 0; i < trackMath.N; i += 3) {
    const [mx, my] = toMap(trackMath.samples[i].pos.x, trackMath.samples[i].pos.z);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  }
  ctx.closePath();
  ctx.strokeStyle = "rgba(180, 198, 224, 0.38)";
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Start line dot
  const [sx, sy] = toMap(trackMath.samples[0].pos.x, trackMath.samples[0].pos.z);
  ctx.fillStyle = "#e8a849";
  ctx.fillRect(sx - 3, sy - 3, 6, 6);

  // Traffic dots
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  for (let i = 0; i < traffic.length; i++) {
    const [tx, ty] = toMap(traffic[i].x, traffic[i].z);
    ctx.beginPath();
    ctx.arc(tx, ty, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Opponent dot
  if (isOnlineMatch && oppState.active) {
    const [ox, oy] = toMap(oppState.x, oppState.z);
    ctx.fillStyle = "#68b8f0";
    ctx.beginPath();
    ctx.arc(ox, oy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player dot
  const [px, py] = toMap(player.x, player.z);
  ctx.fillStyle = "#e8a849";
  ctx.beginPath();
  ctx.arc(px, py, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
}

// ==================== MAIN ANIMATION LOOP ====================
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) eventToast.classList.add("hidden");
  }

  if (gameState === "garage") {
    if (!draggingGarage) garageYaw += dt * 0.28;
    const isPortrait = camera.aspect < 0.9;
    const camR = isPortrait ? 8.6 : 6.1;
    camera.fov = isPortrait ? 48 : 44;
    camera.updateProjectionMatrix();
    camera.position.set(
      Math.sin(garageYaw) * Math.cos(garagePitch) * camR,
      0.95 + Math.sin(garagePitch) * camR,
      Math.cos(garageYaw) * Math.cos(garagePitch) * camR
    );
    camera.lookAt(0, isPortrait ? 0.15 : 0.65, 0);
    renderer.render(scene, camera);
    return;
  }

  // Update ambient traffic & particles
  updateWorldTraffic(traffic, trackMath, dt);
  updateParticles(dt);

  // Interpolate Online Opponent
  if (isOnlineMatch && oppState.active && oppCarMesh) {
    const lerpA = 1 - Math.exp(-12 * dt);
    oppState.x += (oppState.tx - oppState.x) * lerpA;
    oppState.z += (oppState.tz - oppState.z) * lerpA;
    let dYaw = oppState.tyaw - oppState.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    oppState.yaw += dYaw * lerpA;

    oppCarMesh.position.set(oppState.x, 0, oppState.z);
    oppCarMesh.rotation.y = oppState.yaw;
    updateCarFX(oppCarMesh, dt, {
      speed: Math.hypot(oppState.vx, oppState.vz),
      steer: oppState.steer,
      braking: oppState.braking,
      drifting: oppState.drifting,
      nitro: oppState.nitro,
    });

    hudOppScore.textContent = activeMode === "race3"
      ? ("TUR " + oppState.lap + "/3")
      : Math.round(oppState.score).toLocaleString("tr-TR");

    // Off-screen opponent directional pill
    const oppVec = new THREE.Vector3(oppState.x, 1.5, oppState.z).project(camera);
    const offscreen = oppVec.z > 1 || Math.abs(oppVec.x) > 0.96 || Math.abs(oppVec.y) > 0.96;
    if (offscreen && gameState === "playing") {
      const distM = Math.round(Math.hypot(oppState.x - player.x, oppState.z - player.z));
      oppIndicator.textContent = "▲ " + (oppState.name || "RAKİP") + " · " + distM + "m";
      oppIndicator.classList.remove("hidden");
    } else {
      oppIndicator.classList.add("hidden");
    }
  }

  if (gameState === "countdown") {
    countdownTimer -= dt;
    const n = Math.ceil(countdownTimer);
    if (n !== lastCountdownInt && n >= 1 && n <= 3) {
      lastCountdownInt = n;
      countdownBanner.textContent = String(n);
      setCountdownLights(4 - n);
      audio.playCountdown(false);
    }
    if (countdownTimer <= 0) {
      gameState = "playing";
      setCountdownLights(4);
      audio.playCountdown(true);
      countdownBanner.textContent = "BAŞLA!";
      setTimeout(() => countdownBanner.classList.add("hidden"), 750);
    }
    updateChaseCamera(dt);
    drawMinimap();
    renderer.render(scene, camera);
    return;
  }

  if (gameState === "playing") {
    elapsedRaceTime += dt;
    if (activeMode === "drift90") {
      raceTimer -= dt;
      hudTimer.textContent = formatTime(raceTimer);
      if (raceTimer <= 0) {
        finishMatch();
      }
    } else {
      hudTimer.textContent = formatTime(elapsedRaceTime);
    }

    const fxOut = updatePlayerPhysics(dt);
    updateChaseCamera(dt);
    drawMinimap();

    // Send online state at ~18 Hz
    if (isOnlineMatch && net.connected && now - lastNetSend >= 55) {
      lastNetSend = now;
      net.sendState({
        x: Math.round(player.x * 100) / 100,
        z: Math.round(player.z * 100) / 100,
        yaw: Math.round(player.yaw * 1000) / 1000,
        vx: Math.round(player.vx * 10) / 10,
        vz: Math.round(player.vz * 10) / 10,
        steer: Math.round(player.steerSmooth * 100) / 100,
        drifting: player.drifting,
        braking: fxOut.brakeIn,
        nitro: fxOut.nitroActive,
        score: Math.round(player.score),
        combo: player.combo,
        lap: player.lap,
        finished: player.finished,
        finishTime: player.finishTime,
        car: cfg.car,
        color: cfg.color,
        rims: cfg.rims,
        spoiler: cfg.spoiler,
        underglow: cfg.underglow,
        plate: cfg.plate,
      });
    }
  } else if (gameState === "finished") {
    // Slow-Mo Orbiting 3D Finish Camera
    finishOrbitAngle += dt * 0.42;
    const r = 7.4;
    camera.fov += (48 - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
    camera.position.set(
      player.x + Math.sin(finishOrbitAngle) * r,
      2.35,
      player.z + Math.cos(finishOrbitAngle) * r
    );
    camera.lookAt(player.x, 0.85, player.z);
  }

  renderer.render(scene, camera);
}

// ==================== RESIZE & INIT ====================
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

renderGarageOptions();
enterGarage();

// Auto-join if ?oda=XXXX is in URL
const urlRoom = KRDNet.getRoomFromUrl();
if (urlRoom) {
  onlineModal.classList.remove("hidden");
  openRoomView(urlRoom, false);
}

requestAnimationFrame(animate);
