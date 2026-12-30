'use strict';

/*
 * TAMAN BUNGA 3D — Three.js
 * Acuan visual: MP4 referensi ("her-garden — three.js")
 *   - Kamera SPIRAL DOWN dari langit ke taman selama 4.6 detik:
 *       k = 1 - ease(t / 4.6); angle = 1.35 * k * k;
 *       back = fwd * (-30 * k) diputar mengelilingi UP sejauh angle;
 *       camera.y = eye + 19 * k;
 *   - Teks pembuka "POV / she loves flowers... / so I coded her a garden
 *     that never wilts" muncul saat spiral, lalu memudar.
 *   - Jam kecil di atas tengah: mulai 18:00 (ikon matahari), berubah ke
 *     ikon bulan setelah 19:30, memudar lagi saat finale.
 *   - Langit: keemasan sore -> oranye senja -> merah muda/merah -> ungu
 *     -> biru malam berbintang, bulan purnama naik di kanan atas.
 *   - Finale: kunang-kunang berkumpul membentuk hati-hati titik dan
 *     tulisan cursive "for you" di langit (bukan kembang api).
 *
 * Jalankan melalui Live Server / localhost (bukan dengan membuka file://).
 */

const SETTINGS = {
  DAY_CYCLE_SECONDS: 150, // total 18:00 -> 24:00 (termasuk spiral 4.6 dtk); ubah sesuai kebutuhan
  FLOWER_COUNT: 5500,     // MP4 menyebut 950 bunga; di sini lebih rapat agar hamparan terlihat penuh di jalur kamera
  GRASS_COUNT: 42000,
  STAR_COUNT: 950,
  SPIRAL_SECONDS: 9,      // turun spiral diperlambat (semula 4.6 seperti MP4, kini lebih santai)
  CAMERA_ABOVE_SLOWDOWN: 0.002, // perlambatan halus kamera saat masih di atas (faktor pengurang kecepatan spiral)
  CLOCK_START_MINUTES: 18 * 60,       // 18:00, sore keemasan
  CLOCK_END_MINUTES: 24 * 60,         // 24:00 tengah malam, finale "for you" selesai
  MOON_ICON_AT_MINUTES: 19 * 60 + 30, // sebelum ini ikon matahari, sesudahnya bulan
  FINALE_START: 0.92,     // progress jam ~23:19: kunang-kunang mulai berkumpul menjelang tengah malam
  FLOWER_SWAY: 0.035
};

const $ = (id) => document.getElementById(id);
const readyModal = $('readyModal');
const readyMessage = $('readyMessage');
const yesButton = $('yesButton');
const noButton = $('noButton');
const introScreen = $('introScreen');
const gateScreen = $('gateScreen');
const gardenScreen = $('gardenScreen');
const touchKey = $('touchKey');
const gateCaption = $('gateCaption');
const gardenClock = $('gardenClock');
const gardenClockIcon = $('gardenClockIcon');
const gardenInfo = document.querySelector('.garden-info');
const gardenIntroText = document.querySelector('.garden-intro-text');
const loadingNote = $('loadingNote');
const restartButton = $('restartButton');
const bgm = $('bgm');
const closingScreen = $('closingScreen');
const closingRestart = $('closingRestart');
const soundHint = $('soundHint');

let transitionTimers = [];
let journeyStarted = false;
let gardenController = null;

function later(fn, delay) {
  const timer = window.setTimeout(fn, delay);
  transitionTimers.push(timer);
  return timer;
}

function clearJourneyTimers() {
  transitionTimers.forEach(window.clearTimeout);
  transitionTimers = [];
}

function showScreen(target) {
  [introScreen, gateScreen, gardenScreen].forEach((screen) => {
    const active = screen === target;
    screen.classList.toggle('is-active', active);
    screen.setAttribute('aria-hidden', String(!active));
  });
}

// ===== MUSIK LATAR "Hanya Untukmu — Ten2Five" =====
// File lagu TIDAK disertakan (hak cipta): letakkan file MP3 milikmu
// bernama hanya-untukmu.mp3 di folder yang sama dengan index.html.
// Alur: tekan IYA -> lagu berputar -> lagu habis -> penutup
// "good bye son". Bila file tidak ada, penutup muncul di akhir
// siklus taman sebagai pengganti.
let musicStarted = false;
let musicFallback = false;
let closingShown = false;
function updateSoundHint() {
  if (!soundHint) return;
  const playing = musicStarted && bgm && !bgm.paused;
  soundHint.classList.toggle('is-muted', !playing);
  soundHint.title = playing
    ? 'Musik: Hanya Untukmu — Ten2Five (klik untuk jeda)'
    : 'Musik mati (klik untuk memutar Hanya Untukmu — Ten2Five)';
}
function playMusic(fromStart) {
  if (!bgm) return;
  try {
    if (fromStart) bgm.currentTime = 0;
    const attempt = bgm.play();
    if (attempt && attempt.catch) {
      attempt.catch(() => { musicStarted = false; musicFallback = true; updateSoundHint(); });
    }
    musicStarted = true;
  } catch (_) {
    musicStarted = false;
    musicFallback = true;
  }
  updateSoundHint();
}
function stopMusic() {
  if (!bgm) return;
  try { bgm.pause(); bgm.currentTime = 0; } catch (_) { /* abaikan */ }
  musicStarted = false;
  updateSoundHint();
}
function showClosing() {
  if (closingShown || !closingScreen) return;
  closingShown = true;
  closingScreen.classList.add('is-visible');
  closingScreen.setAttribute('aria-hidden', 'false');
}
if (bgm) {
  bgm.addEventListener('ended', showClosing);
  bgm.addEventListener('error', () => { musicFallback = true; updateSoundHint(); });
  bgm.addEventListener('play', updateSoundHint);
  bgm.addEventListener('pause', updateSoundHint);
}
if (soundHint) {
  soundHint.addEventListener('click', () => {
    if (!bgm) return;
    if (bgm.paused) playMusic(false);
    else { bgm.pause(); updateSoundHint(); }
  });
}
if (closingRestart) {
  closingRestart.addEventListener('click', () => window.location.reload());
}
updateSoundHint();

// Popup awal: IYA memutar lagu dan membawa ke kunci,
// TIDAK membiarkan popup tetap terbuka.
yesButton.addEventListener('click', () => {
  playMusic(true);
  readyModal.classList.add('is-dismissed');
  later(() => showScreen(introScreen), 520);
});

noButton.addEventListener('click', () => {
  readyMessage.textContent = 'Tidak apa-apa. Perjalanan ini akan menunggu sampai kamu siap.';
  noButton.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }],
    { duration: 280 }
  );
});

// Bunyi mekanis kecil yang disintesis langsung (klik kunci + cicit
// gerbang) memakai WebAudio — tanpa file audio, diputar pelan dan
// hanya setelah pengguna menyentuh kunci (syarat izin browser).
let lockAudioCtx = null;
function ensureAudio() {
  try {
    if (!lockAudioCtx) lockAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (lockAudioCtx.state === 'suspended') lockAudioCtx.resume();
    return lockAudioCtx;
  } catch (_) {
    return null;
  }
}
function playLockClick() {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1900, t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.05);
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.08);
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(320, t + 0.02);
    gain2.gain.setValueAtTime(0.09, t + 0.02);
    gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc2.connect(gain2).connect(ctx.destination);
    osc2.start(t + 0.02); osc2.stop(t + 0.18);
  } catch (_) { /* audio tidak tersedia, abaikan */ }
}
function playGateCreak() {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(88, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 1.3);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.04, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.45);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 1.5);
  } catch (_) { /* audio tidak tersedia, abaikan */ }
}

// Sentuh kunci -> kunci bergerak ke lubang -> masuk -> berputar (klik)
// -> gerbang terbuka (cicit) -> taman. Urutan waktu diselaraskan
// dengan animasi CSS keyToLock/turnKey di style.css.
touchKey.addEventListener('click', () => {
  if (journeyStarted) return;
  journeyStarted = true;
  touchKey.disabled = true;
  ensureAudio();
  showScreen(gateScreen);
  gateScreen.classList.remove('unlocking', 'opening', 'zooming');
  gateCaption.textContent = 'Kunci ini akan membuka gerbang...';

  later(() => {
    gateScreen.classList.add('unlocking');
    gateCaption.textContent = 'Sebuah putaran kecil...';
  }, 480);

  later(playLockClick, 3250);

  later(() => {
    gateScreen.classList.add('opening');
    gateCaption.textContent = 'Selamat datang di perjalanan yang baru.';
    playGateCreak();
  }, 3520);

  // Gerbang terbuka penuh -> zoom out -> pudar keluar -> taman.
  later(() => {
    gateScreen.classList.add('zooming');
  }, 6150);

  later(async () => {
    showScreen(gardenScreen);
    await startGarden3D();
  }, 7750);
});

restartButton.addEventListener('click', () => {
  stopMusic();
  closingShown = false;
  if (closingScreen) {
    closingScreen.classList.remove('is-visible');
    closingScreen.setAttribute('aria-hidden', 'true');
  }
  clearJourneyTimers();
  if (gardenController) gardenController.stop();
  gardenController = null;
  journeyStarted = false;
  touchKey.disabled = false;
  gateScreen.classList.remove('unlocking', 'opening', 'zooming');
  restartButton.style.display = 'none';
  loadingNote.classList.remove('is-hidden');
  gardenClock.textContent = '18:00';
  gardenClockIcon.textContent = '☀';
  readyMessage.textContent = 'Ada sebuah taman yang menunggumu di balik pintu ini.';
  readyModal.classList.remove('is-dismissed');
  showScreen(introScreen);
});

async function startGarden3D() {
  if (gardenController) {
    gardenController.stop();
    gardenController = null;
  }
  loadingNote.classList.remove('is-hidden');
  restartButton.style.display = 'none';
  try {
    let THREE;
    try {
      THREE = await import('three');
    } catch (primaryError) {
      console.warn('Import bare three gagal, mencoba CDN langsung.', primaryError);
      THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
    }
    // Addons opsional: Reflector (planar reflection) dan rangkaian
    // postprocessing (bloom + color grading). Kegagalan memuat salah
    // satu tidak boleh menggagalkan taman — semuanya ada fallback.
    const addons = {};
    try {
      const reflectorMod = await import('three/addons/objects/Reflector.js');
      addons.Reflector = reflectorMod.Reflector;
    } catch (addonError) {
      console.warn('Reflector tidak tersedia, kolam memakai material fallback.', addonError);
    }
    try {
      const [ecMod, rpMod, ubMod, spMod, opMod] = await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'),
        import('three/addons/postprocessing/ShaderPass.js'),
        import('three/addons/postprocessing/OutputPass.js')
      ]);
      addons.EffectComposer = ecMod.EffectComposer;
      addons.RenderPass = rpMod.RenderPass;
      addons.UnrealBloomPass = ubMod.UnrealBloomPass;
      addons.ShaderPass = spMod.ShaderPass;
      addons.OutputPass = opMod.OutputPass;
    } catch (addonError) {
      console.warn('Postprocessing tidak tersedia, render biasa dipakai.', addonError);
    }
    // Finale memakai font cursive "Great Vibes" seperti di MP4
    // (sampleText("for you", "220px Great Vibes")). Tunggu sebentar
    // bila font belum siap, tanpa menahan taman selamanya.
    if (document.fonts && document.fonts.load) {
      try {
        await Promise.race([
          document.fonts.load('120px "Great Vibes"'),
          new Promise((resolve) => setTimeout(resolve, 1800))
        ]);
      } catch (_) { /* font cadangan cursive tetap dipakai */ }
    }
    gardenController = createGarden(THREE, addons);
    gardenController.start();
  } catch (error) {
    console.error('Three.js gagal dimuat:', error);
    loadingNote.textContent = '3D TIDAK DAPAT DIMUAT — CEK INTERNET / WEBGL, LALU PERIKSA CONSOLE (F12).';
    loadingNote.classList.remove('is-hidden');
  }
}

function createGarden(THREE, addons = {}) {
  const canvas = $('garden3D');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 220);

  // Jalur jalan kamera: spiral turun dari langit, lalu berjalan
  // teratur di ATAS bunga (mata ~2,7 m di atas tanah) hingga z=-18,
  // berhenti untuk finale. Tinggi tanah mengikuti kontur dataran.
  const WALK_START_Z = 15;
  const WALK_END_Z = -18;
  const EYE_HEIGHT = 5;

  // Tinggi dataran alami seperti foto padang bunga di lembah gunung:
  // lantai lembah bergelombang lembut di tengah, lereng naik di kiri-
  // kanan (|x| besar) dan di kejauhan menuju kaki gunung. Semua
  // penanaman dan kamera mengikuti fungsi tinggi yang sama ini.
  function terrainHeight(x, z) {
    // Dataran rendah yang luas: gelombang sangat lembut saja, tanpa
    // lereng di sisi maupun tanjakan jauh — hamparan rata sampai horizon.
    let h = Math.sin(x * 0.10 + 1.3) * Math.cos(z * 0.085) * 0.18
      + Math.sin(z * 0.19 + x * 0.045) * 0.10
      + Math.sin((x + z) * 0.045 - 0.7) * 0.14;
    const side = THREE.MathUtils.smoothstep(Math.abs(x), 16, 58);
    h += side * side * 0.35;
    const far = THREE.MathUtils.smoothstep(-z, 52, 105);
    h += far * far * 0.3;
    // Cekungan kolam kecil di sisi jalur (untuk planar reflection).
    const pondD2 = Math.pow((x - 7) / 5, 2) + Math.pow((z + 8) / 3.6, 2);
    h -= Math.exp(-pondD2 * 1.6) * 0.55;
    return h;
  }
  const FORWARD = new THREE.Vector3(0, 0, -1);
  camera.position.set(0, EYE_HEIGHT + 19, WALK_START_Z + 30);
  camera.lookAt(0, 1.5, WALK_START_Z - 32);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  // ===== POST-PROCESSING: emissive bloom + color grading =====
  // Rantai: RenderPass -> UnrealBloom (pijar untuk kunang-kunang,
  // bunga bercahaya, matahari, bulan) -> ShaderPass color grading
  // (split-tone hangat/teal + saturasi + vignette, berubah mengikuti
  // waktu) -> OutputPass (tone mapping + color space akhir).
  // Bila addon gagal dimuat, taman tetap dirender biasa tanpa efek ini.
  let composer = null;
  let bloomPass = null;
  let gradePass = null;
  const GradeShader = {
    uniforms: {
      tDiffuse: { value: null },
      uWarm: { value: 0.4 },
      uNight: { value: 0 },
      uSaturation: { value: 1.06 },
      uVignette: { value: 0.5 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uWarm;
      uniform float uNight;
      uniform float uSaturation;
      uniform float uVignette;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        // Split toning: bayangan ke teal dingin, sorotan ke amber hangat,
        // kekuatannya mengikuti fase senja (uWarm) dan malam (uNight).
        vec3 shadowTint = mix(vec3(1.0), vec3(0.9, 1.03, 1.08), max(uWarm * 0.7, uNight));
        vec3 highTint = mix(vec3(1.0), vec3(1.09, 1.0, 0.88), uWarm);
        c *= mix(shadowTint, highTint, smoothstep(0.04, 0.85, lum));
        float avg = dot(c, vec3(0.3333));
        c = mix(vec3(avg), c, uSaturation);
        c = c * 1.02 - 0.012;
        vec2 d = vUv - 0.5;
        c *= max(1.0 - uVignette * dot(d, d) * 1.7, 0.0);
        gl_FragColor = vec4(c, 1.0);
      }`
  };
  if (addons.EffectComposer && addons.UnrealBloomPass && addons.ShaderPass && addons.OutputPass) {
    try {
      composer = new addons.EffectComposer(renderer);
      composer.addPass(new addons.RenderPass(scene, camera));
      bloomPass = new addons.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.5, 0.65, 0.82);
      composer.addPass(bloomPass);
      gradePass = new addons.ShaderPass(GradeShader);
      composer.addPass(gradePass);
      composer.addPass(new addons.OutputPass());
    } catch (composerError) {
      console.warn('Composer gagal dibuat, memakai render biasa.', composerError);
      composer = null; bloomPass = null; gradePass = null;
    }
  }

  const skyUniforms = {
    uTop: { value: new THREE.Color('#dca76a') },
    uHorizon: { value: new THREE.Color('#f2c184') }
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(160, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `varying vec3 vDirection; void main(){ vDirection=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vDirection; void main(){ float h=smoothstep(-0.22,0.72,normalize(vDirection).y); vec3 col=mix(uHorizon,uTop,h); col=pow(col,vec3(0.4545)); gl_FragColor=vec4(col,1.0); }`
    })
  );
  scene.add(sky);

  const ambient = new THREE.HemisphereLight(0xffe5c4, 0x26364a, 1);
  const AMBIENT_WHITE = new THREE.Color('#ffffff');
  scene.add(ambient);
  const sunLight = new THREE.DirectionalLight(0xffd59b, 2.4);
  sunLight.position.set(-10, 17, 8);
  scene.add(sunLight);
  const moonLight = new THREE.DirectionalLight(0x809bd8, 0);
  moonLight.position.set(8, 14, -20);
  scene.add(moonLight);

  // Tekstur tanah berbintik (digambar sekali di canvas) agar dasar
  // ladang tidak terlihat sebagai bidang hijau polos "runway".
  function makeGroundTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#cfe0bd';
    g.fillRect(0, 0, 256, 256);
    const tones = ['#8aa874', '#eef3dd', '#75915e', '#dde8c8', '#a9bd8d', '#6d8a52'];
    const texRandom = seededRandom(777);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = tones[Math.floor(texRandom() * tones.length)];
      g.globalAlpha = 0.35 + texRandom() * 0.45;
      const r = 2 + texRandom() * 9;
      g.beginPath();
      g.ellipse(texRandom() * 256, texRandom() * 256, r, r * (0.4 + texRandom() * 0.6), texRandom() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    const texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(18, 18);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  // Material PBR tanah: tekstur canvas yang sama dipakai sebagai
  // color map, roughness map, dan bump map sehingga permukaan tanah
  // bereaksi terhadap cahaya secara fisik (tidak rata seperti plastik).
  const groundTexture = makeGroundTexture();
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x3f6d3d,
    map: groundTexture,
    roughnessMap: groundTexture,
    bumpMap: groundTexture,
    bumpScale: 0.5,
    vertexColors: true,
    roughness: 1,
    metalness: 0
  });
  // Bidang tanah digelombangkan mengikuti terrainHeight dan diberi
  // tambalan warna per-vertex (rumput terang/gelap + tanah hangat)
  // dalam skala puluhan meter, seperti padang bunga asli.
  const groundGeometry = new THREE.PlaneGeometry(500, 400, 160, 128);
  groundGeometry.rotateX(-Math.PI / 2);
  groundGeometry.translate(0, 0, -80);
  {
    const pos = groundGeometry.attributes.position;
    const groundColors = new Float32Array(pos.count * 3);
    for (let vi = 0; vi < pos.count; vi++) {
      const px = pos.getX(vi);
      const pz = pos.getZ(vi);
      pos.setY(vi, terrainHeight(px, pz));
      const n1 = 0.5 + 0.5 * Math.sin(px * 0.05 + 1.7) * Math.sin(pz * 0.043 - 0.6);
      const n2 = 0.5 + 0.5 * Math.sin(px * 0.013 - 2.1) * Math.sin(pz * 0.017 + 1.2);
      const hh = pos.getY(vi);
      const rocky = THREE.MathUtils.smoothstep(hh, 3, 9) * 0.55;
      groundColors[vi * 3] = (0.86 + 0.2 * n1) * (1 - rocky) + 0.72 * rocky;
      groundColors[vi * 3 + 1] = (0.9 + 0.16 * n2) * (1 - rocky) + 0.7 * rocky;
      groundColors[vi * 3 + 2] = (0.78 + 0.14 * n1) * (1 - rocky) + 0.66 * rocky;
    }
    pos.needsUpdate = true;
    groundGeometry.setAttribute('color', new THREE.BufferAttribute(groundColors, 3));
    groundGeometry.computeVertexNormals();
  }
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  scene.add(ground);

  // Kolam kecil di cekungan lembah dengan PLANAR REFLECTION: permukaan
  // air memantulkan langit, bunga, dan gunung secara nyata (digambar
  // ulang dari sudut pandang cermin). Tepiannya dipagari batu-batu
  // instanced prosedural.
  const POND_CENTER = { x: 7, z: -8 };
  const pondY = terrainHeight(POND_CENTER.x, POND_CENTER.z) + 0.38;
  let pondMesh = null;
  if (addons.Reflector) {
    try {
      pondMesh = new addons.Reflector(new THREE.CircleGeometry(1, 48), {
        clipBias: 0.003,
        textureWidth: 1024,
        textureHeight: 1024,
        color: 0x9db8c4
      });
    } catch (pondError) {
      console.warn('Reflector gagal dibuat, kolam memakai material fallback.', pondError);
    }
  }
  if (!pondMesh) {
    pondMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48),
      new THREE.MeshStandardMaterial({ color: 0x7fb2c9, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.88 })
    );
  }
  pondMesh.rotation.x = -Math.PI / 2;
  pondMesh.scale.set(4.4, 3.1, 1);
  pondMesh.position.set(POND_CENTER.x, pondY, POND_CENTER.z);
  scene.add(pondMesh);
  {
    const rockGeometry = new THREE.IcosahedronGeometry(0.32, 0);
    const rPos = rockGeometry.attributes.position;
    for (let vi = 0; vi < rPos.count; vi++) {
      const px = rPos.getX(vi), py = rPos.getY(vi), pz = rPos.getZ(vi);
      const f = 1 + Math.sin(px * 12.9 + py * 78.2 + pz * 37.7) * 0.18;
      rPos.setXYZ(vi, px * f, py * f * 0.75, pz * f);
    }
    rPos.needsUpdate = true;
    rockGeometry.computeVertexNormals();
    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.95, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 70);
    const rockHelper = new THREE.Object3D();
    const rockRand = seededRandom(555);
    for (let i = 0; i < 70; i++) {
      const ang = rockRand() * Math.PI * 2;
      const rx = 4.3 + rockRand() * 0.9;
      const rz = 3.0 + rockRand() * 0.7;
      const x = POND_CENTER.x + Math.cos(ang) * rx;
      const z = POND_CENTER.z + Math.sin(ang) * rz;
      const s = 0.4 + rockRand() * 1.1;
      rockHelper.position.set(x, terrainHeight(x, z) + 0.02, z);
      rockHelper.rotation.set(rockRand() * 3, rockRand() * 3, rockRand() * 3);
      rockHelper.scale.set(s, s * (0.55 + rockRand() * 0.5), s);
      rockHelper.updateMatrix();
      rocks.setMatrixAt(i, rockHelper.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    scene.add(rocks);
  }


  // Shader sway sederhana untuk gerakan rumput dan kelopak karena angin.
  const swayUniforms = { uTime: { value: 0 }, uSway: { value: SETTINGS.FLOWER_SWAY } };
  function addSway(material, amount) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = swayUniforms.uTime;
      shader.uniforms.uSway = { value: amount };
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uTime; uniform float uSway;'
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.x += sin(uTime*1.15 + instanceMatrix[3].x*0.19 + instanceMatrix[3].z*0.13) * uSway * max(0.0, transformed.y);\n#endif'
      );
    };
    material.customProgramCacheKey = () => `garden-sway-${amount}`;
    return material;
  }

  // RUMPUT: puluhan ribu helai bilah rumput 3D lebat seperti padang
  // di foto acuan — satu instanced mesh agar tetap ringan. Bilahnya
  // meruncing dan menekuk, dengan gradasi warna pangkal gelap ke ujung
  // terang dari color attribute.
  const random = seededRandom(20261227);
  function makeBladeGeometry() {
    const geo = new THREE.PlaneGeometry(0.07, 1, 1, 3);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let vi = 0; vi < pos.count; vi++) {
      const t = pos.getY(vi);
      pos.setX(vi, pos.getX(vi) * (1 - t * 0.88));
      pos.setZ(vi, -t * t * 0.28);
      const shade = 0.55 + 0.55 * t;
      cols[vi * 3] = shade; cols[vi * 3 + 1] = shade; cols[vi * 3 + 2] = shade;
    }
    pos.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return geo;
  }
  const grassGeometry = makeBladeGeometry();
  const grassMaterial = addSway(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    vertexColors: true,
    side: THREE.DoubleSide
  }), 0.06);
  const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, SETTINGS.GRASS_COUNT);
  const helper = new THREE.Object3D();
  const grassColors = [0x4d8f2f, 0x6ab04c, 0x86c95e, 0x3e7d27, 0xa8d86a, 0x5da244];
  for (let i = 0; i < SETTINGS.GRASS_COUNT; i++) {
    // Rumput ditanam di sepanjang koridor jalan kamera (z 22 -> -70)
    // agar selalu terlihat lebat di kiri-kanan kamera yang berjalan.
    const z = 22 - random() * 112;
    // 75% dekat jalur kamera (dipadatkan ke tengah), 25% jauh ke
    // samping agar view aerial tidak terlihat seperti karpet persegi.
    const nearPath = random() < 0.75;
    let x = nearPath
      ? (random() < 0.5 ? -1 : 1) * Math.pow(random(), 1.3) * 17
      : (random() < 0.5 ? -1 : 1) * (17 + random() * 43);
    if (Math.abs(x) < 0.35) x = x < 0 ? x - 0.35 : x + 0.35; // jangan tumbuh persis di depan lensa
    const pondD2 = Math.pow((x - 7) / 5.4, 2) + Math.pow((z + 8) / 4.0, 2);
    if (pondD2 < 1.15) x += x < 7 ? -2.0 : 2.0; // tidak ada rumput di atas kolam
    const height = 0.55 + random() * 0.85;
    helper.position.set(x, terrainHeight(x, z), z);
    helper.rotation.set((random() - 0.5) * 0.3, random() * Math.PI, (random() - 0.5) * 0.4);
    helper.scale.set(0.55 + random() * 0.8, height, 0.55 + random() * 0.8);
    helper.updateMatrix();
    grass.setMatrixAt(i, helper.matrix);
    grass.setColorAt(i, new THREE.Color(grassColors[Math.floor(random() * grassColors.length)]));
  }
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  scene.add(grass);

  // Geometri kelopak lonjong yang melengkung hidup:
  //  - penampang melintang membentuk cup (tepi menekuk ke depan),
  //  - bagian tengah menggembung keluar,
  //  - ujung meruncing dan menekuk ke belakang,
  //  - warna vertex: gelap di pangkal -> terang di ujung, sehingga
  //    setiap kelopak punya kedalaman gradasi (bukan bidang datar polos).
  function makePetalGeometry() {
    const vertices = [];
    const colors = [];
    const uvs = [];
    const indices = [];
    const rows = 10;
    const cols = 8;
    for (let iy = 0; iy <= rows; iy++) {
      const v = iy / rows;
      const profile = Math.pow(Math.sin(Math.PI * Math.min(0.98, Math.max(0.02, v))), 0.6);
      const tipTaper = v > 0.82 ? 1 - ((v - 0.82) / 0.18) * 0.55 : 1;
      const width = 0.52 * profile * (0.62 + 0.38 * v) * tipTaper;
      for (let ix = 0; ix <= cols; ix++) {
        const u = (ix / cols) * 2 - 1;
        const x = u * width;
        const y = v;
        const z = Math.sin(v * Math.PI) * (1 - u * u) * 0.13
          + u * u * 0.15 * v
          - Math.pow(v, 3) * 0.2
          + Math.sin(u * 9.0) * 0.02 * Math.pow(v, 3); // tepi ujung sedikit berkerut
        vertices.push(x, y, z);
        uvs.push((u + 1) / 2, v);
        const shade = 0.82 + 0.22 * v - Math.abs(u) * 0.08;
        colors.push(shade, shade, shade);
      }
    }
    for (let iy = 0; iy < rows; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const a = iy * (cols + 1) + ix;
        const b = a + cols + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  const flowerCount = SETTINGS.FLOWER_COUNT;

  // ===== ATLAS BUNGA (sprite) =====
  // Kedelapan jenis bunga dilukis sekali di canvas 2048x1024 (grid 4x2,
  // tiap sel 512px) — teknik atlas yang sama dengan video referensi.
  // Tiap bunga digambar dengan kelopak bergradasi + urat + bayangan dan
  // putik berbintik, lalu dipasang sebagai sprite billboard yang selalu menghadap kamera.
  function makeFlowerAtlas() {
    const c = document.createElement('canvas');
    c.width = 3072; c.height = 3072;
    const g = c.getContext('2d');
    const paint = seededRandom(31337);
    const rr = (a, b) => a + paint() * (b - a);

    function petalPath(len, wid, roundTip) {
      g.beginPath();
      g.moveTo(0, 0);
      if (roundTip) {
        g.bezierCurveTo(wid, -len * 0.22, wid * 0.72, -len * 0.82, 0, -len);
        g.bezierCurveTo(-wid * 0.72, -len * 0.82, -wid, -len * 0.22, 0, 0);
      } else {
        g.bezierCurveTo(wid, -len * 0.22, wid * 0.82, -len * 0.7, 0, -len);
        g.bezierCurveTo(-wid * 0.82, -len * 0.7, -wid, -len * 0.22, 0, 0);
      }
      g.closePath();
    }
    function paintPetal(len, wid, cBase, cMid, cTip, roundTip, ruffle) {
      const grad = g.createLinearGradient(0, 0, 0, -len);
      grad.addColorStop(0, cBase); grad.addColorStop(0.55, cMid); grad.addColorStop(1, cTip);
      petalPath(len, wid, roundTip);
      g.fillStyle = grad; g.fill();
      g.strokeStyle = 'rgba(70,25,35,0.08)';
      g.lineWidth = Math.max(1, len * 0.01); g.stroke();
      g.strokeStyle = 'rgba(80,40,45,0.2)';
      g.lineWidth = Math.max(1, len * 0.014);
      g.beginPath(); g.moveTo(0, -len * 0.06); g.quadraticCurveTo(wid * 0.08, -len * 0.5, 0, -len * 0.92); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.lineWidth = Math.max(1, len * 0.02);
      g.beginPath(); g.moveTo(wid * 0.72, -len * 0.3); g.quadraticCurveTo(wid * 0.6, -len * 0.62, wid * 0.1, -len * 0.9); g.stroke();
      // Bayangan pangkal + kilau lembut dekat ujung, terpotong bentuk kelopak.
      g.save();
      petalPath(len, wid, roundTip); g.clip();
      const baseShade = g.createRadialGradient(0, 0, 2, 0, 0, len * 0.55);
      baseShade.addColorStop(0, 'rgba(60,20,30,0.28)');
      baseShade.addColorStop(1, 'rgba(60,20,30,0)');
      g.fillStyle = baseShade;
      g.fillRect(-wid, -len, wid * 2, len);
      const sheen = g.createRadialGradient(-wid * 0.25, -len * 0.72, 2, -wid * 0.25, -len * 0.72, len * 0.45);
      sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sheen;
      g.fillRect(-wid, -len, wid * 2, len);
      g.restore();
      if (ruffle) {
        // Ujung bergerigi kecil khas peony.
        g.fillStyle = cTip;
        g.strokeStyle = 'rgba(70,25,35,0.12)';
        g.lineWidth = 1.5;
        [[-0.52, -0.9], [0, -0.99], [0.52, -0.9]].forEach(([fx, fy]) => {
          g.beginPath(); g.arc(fx * wid, fy * len, len * 0.1, 0, Math.PI * 2); g.fill(); g.stroke();
        });
      }
    }
    function ring(count, len, wid, offset, cols, roundTip, ruffle) {
      for (let i = 0; i < count; i++) {
        g.save();
        g.rotate(offset + (i / count) * Math.PI * 2 + (paint() - 0.5) * 0.09);
        paintPetal(len * rr(0.85, 1.18), wid * rr(0.9, 1.12), cols[0], cols[1], cols[2], roundTip, ruffle);
        g.restore();
      }
    }
    // Bayangan ambient di belakang kelopak agar bunga terkesan berlapis dalam.
    function aoDisc(r, alpha) {
      const rg = g.createRadialGradient(0, 0, 4, 0, 0, r);
      rg.addColorStop(0, `rgba(45,15,25,${alpha})`);
      rg.addColorStop(1, 'rgba(45,15,25,0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    }
    function speckCenter(r, base, dotCols, count) {
      const rg = g.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.15, 0, 0, r);
      rg.addColorStop(0, dotCols[0]); rg.addColorStop(1, base);
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < (count || 300); i++) {
        const a = paint() * Math.PI * 2;
        const d = Math.sqrt(paint()) * r * 0.92;
        g.fillStyle = dotCols[Math.floor(paint() * dotCols.length)];
        g.globalAlpha = 0.5 + paint() * 0.5;
        g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, rr(1, 3.2), 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(60,35,10,0.35)'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
    }
    function stamenRing(rIn, rOut, count, lineCol, dotCol) {
      g.strokeStyle = lineCol; g.lineWidth = 2.5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rr(-0.08, 0.08);
        const r2 = rOut * rr(0.85, 1.05);
        g.beginPath();
        g.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        g.stroke();
        g.fillStyle = dotCol;
        g.beginPath(); g.arc(Math.cos(a) * r2, Math.sin(a) * r2, 3.4, 0, Math.PI * 2); g.fill();
      }
    }
    function tile(col, row, draw) {
      g.save(); g.translate(col * 512 + 256, row * 512 + 256); draw(); g.restore();
    }

    // — Sel 0: mawar merah berlapis dengan pusaran di tengah
    tile(0, 0, () => {
      aoDisc(155, 0.3);
      ring(7, 150, 94, 0, ['#8f1f38', '#c22b4a', '#ee6584'], true);
      ring(6, 118, 78, 0.45, ['#a82342', '#d63355', '#f47b98'], true);
      ring(5, 86, 58, 0.95, ['#c22b4a', '#e84a68', '#f78ba3'], true);
      // Pusaran tengah yang lembut: hanya tiga goresan lengkung tipis.
      [[40, 0.3], [27, 0.26], [15, 0.22]].forEach(([r, alpha], idx) => {
        g.strokeStyle = `rgba(110,18,40,${alpha})`;
        g.lineWidth = 7 - idx;
        g.beginPath(); g.arc(0, 0, r, idx * 1.9, idx * 1.9 + 4.4); g.stroke();
      });
      g.fillStyle = '#8f1f38';
      g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath(); g.arc(-4, -4, 4, 0, Math.PI * 2); g.fill();
    });
    // — Sel 1: peony pink penuh berlapis
    tile(1, 0, () => {
      aoDisc(160, 0.28);
      ring(12, 168, 88, 0, ['#c24a72', '#ec7ba0', '#ffc9da'], true, true);
      ring(9, 128, 68, 0.24, ['#b73a63', '#e35d8c', '#ffb9d2'], true, true);
      ring(7, 84, 50, 0.5, ['#a52f5b', '#d94f7e', '#ffa8c4'], true, true);
      speckCenter(24, '#b97a26', ['#f2c96a', '#e8a83e'], 120);
    });
    // — Sel 2: marigold oranye pompom, ratusan kelopak kecil bergerigi
    tile(2, 0, () => {
      g.save();
      g.beginPath(); g.arc(0, 0, 168, 0, Math.PI * 2); g.clip();
      g.fillStyle = '#d96a12'; g.fillRect(-172, -172, 344, 344);
      const tones = ['#e07b16', '#f08c1e', '#ffb03a', '#c85f0e', '#ff9d2e', '#e86a10'];
      for (let i = 0; i < 230; i++) {
        const a = paint() * Math.PI * 2;
        const d = 162 * Math.sqrt(paint());
        const x = Math.cos(a) * d, y = Math.sin(a) * d;
        const rad = rr(9, 19);
        g.fillStyle = tones[Math.floor(paint() * tones.length)];
        g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(140,60,0,0.22)'; g.lineWidth = 1.6; g.stroke();
        g.fillStyle = 'rgba(255,220,150,0.18)';
        g.beginPath(); g.arc(x - rad * 0.3, y - rad * 0.3, rad * 0.35, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 140; i++) {
        const a = paint() * Math.PI * 2;
        const d = 158 * Math.sqrt(paint());
        g.fillStyle = 'rgba(120,45,5,0.22)';
        g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, rr(1, 2.4), 0, Math.PI * 2); g.fill();
      }
      const rim = g.createRadialGradient(0, 0, 120, 0, 0, 168);
      rim.addColorStop(0, 'rgba(120,50,0,0)'); rim.addColorStop(1, 'rgba(120,50,0,0.35)');
      g.fillStyle = rim; g.beginPath(); g.arc(0, 0, 168, 0, Math.PI * 2); g.fill();
      g.restore();
    });
    // — Sel 3: melati putih dengan benang sari kuning
    tile(3, 0, () => {
      ring(6, 185, 68, 0, ['#cfd6bd', '#eef1e2', '#ffffff']);
      ring(5, 150, 58, 0.52, ['#dde3cb', '#f6f8ee', '#ffffff']);
      for (let i = 0; i < 14; i++) {
        const a = paint() * Math.PI * 2;
        const len = rr(48, 84);
        g.strokeStyle = '#c9b96a'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke();
        g.fillStyle = '#e8d27e';
        g.beginPath(); g.arc(Math.cos(a) * len, Math.sin(a) * len, 5.5, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#a9b46a';
      g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fill();
    });
    // — Sel 4: aster ungu berpusat oranye
    tile(0, 1, () => {
      ring(18, 152, 36, 0, ['#6d3fae', '#9668d8', '#c9a9f5']);
      ring(14, 118, 28, 0.18, ['#5f369e', '#8a5cc9', '#bb98ec']);
      ring(10, 104, 18, 0.35, ['#7a4bc0', '#a87fe0', '#cdb0f7']);
      speckCenter(54, '#7a4a16', ['#e8a83e', '#c97e24', '#f2c96a'], 340);
    });
    // — Sel 5: daisy kuning berpusat cokelat
    tile(1, 1, () => {
      ring(15, 184, 35, 0, ['#d99a16', '#f2bd2e', '#ffe07a']);
      ring(12, 132, 26, 0.2, ['#e8ae20', '#f7cd45', '#ffe98c']);
      speckCenter(58, '#6d3f10', ['#9c6a24', '#c98f3a', '#4a2b08'], 380);
    });
    // — Sel 6: poppy merah besar berputik gelap
    tile(2, 1, () => {
      aoDisc(170, 0.32);
      ring(5, 192, 108, 0.4, ['#8f1f2a', '#c22b3a', '#ec5560']);
      ring(4, 146, 88, 0.9, ['#a82330', '#d63344', '#f46a78']);
      speckCenter(56, '#241d22', ['#4a3f4a', '#665766'], 220);
      stamenRing(56, 84, 30, 'rgba(45,35,30,0.9)', '#6b5546');
    });
    // — Sel 7: tulip merah muda, kelopak tegak membentuk cangkir
    tile(3, 1, () => {
      g.translate(0, 112);
      [-0.52, -0.27, 0, 0.27, 0.52].forEach((a, i) => {
        g.save(); g.rotate(a);
        paintPetal(i === 2 ? 240 : 218, 62, '#a52f4e', '#d94f72', '#ff8fab');
        g.restore();
      });
      g.save();
      paintPetal(198, 68, '#b73a58', '#e35d7f', '#ffa3ba');
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(-14, -30); g.quadraticCurveTo(-8, -110, -16, -180); g.stroke();
      g.restore();
    });
    // — Sel bunga matahari (4,0)
    tile(4, 0, () => {
      aoDisc(190, 0.25);
      // Sinar-sinar runcing panjang khas bunga matahari asli (versi baru).
      ring(20, 150, 30, 0.12, ['#c97e12', '#e8a83a', '#ffb03a']);
      ring(24, 192, 25, 0, ['#d99a16', '#f2b63a', '#ffce54']);
      ring(18, 152, 28, 0.18, ['#e8ae20', '#ffc94d', '#ffe07a']);
      // Cakram biji berpola spiral filotaksis (sudut emas 137,5 derajat).
      const diskGrad = g.createRadialGradient(-25, -25, 6, 0, 0, 92);
      diskGrad.addColorStop(0, '#8a5a22');
      diskGrad.addColorStop(1, '#4f3010');
      g.fillStyle = diskGrad;
      g.beginPath(); g.arc(0, 0, 90, 0, Math.PI * 2); g.fill();
      for (let n = 0; n < 620; n++) {
        const r = 88 * Math.sqrt(n / 620);
        const a = n * 2.399963;
        g.fillStyle = r > 78 ? '#e8b04a' : (n % 5 === 0 ? '#2e1c08' : (n % 3 === 0 ? '#a8742c' : '#6d4517'));
        g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 2.6, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(40,24,6,0.55)';
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, 90, 0, Math.PI * 2); g.stroke();
    });
    // — Sel cosmos pink (4,1)
    tile(4, 1, () => {
      ring(8, 168, 66, 0.15, ['#c24a72', '#ec7ba0', '#ffd3e2'], true);
      speckCenter(30, '#b97a26', ['#f2c96a', '#e8a83e'], 160);
      stamenRing(24, 52, 12, '#d9b45a', '#f2d98a');
    });
    // — Sel lavender (0,2)
    tile(0, 2, () => {
      ring(22, 158, 15, 0, ['#6d3fae', '#9a6ce0', '#c9aef7']);
      ring(16, 118, 12, 0.24, ['#5f369e', '#8a5cc9', '#bb98ec']);
      speckCenter(36, '#7a4a16', ['#e8a83e', '#c97e24'], 200);
    });
    // — Sel krisan putih (1,2)
    tile(1, 2, () => {
      ring(26, 166, 17, 0, ['#d8d8ce', '#f2f0e4', '#ffffff']);
      ring(20, 126, 14, 0.14, ['#e3e3d5', '#f8f6ec', '#ffffff']);
      speckCenter(40, '#a89838', ['#d9c95a', '#b3a22e', '#f2e28a'], 260);
    });
    // — Sel dahlia magenta (2,2)
    tile(2, 2, () => {
      aoDisc(165, 0.28);
      ring(12, 168, 46, 0, ['#8f1f4d', '#c22b6d', '#f0659a']);
      ring(10, 132, 38, 0.28, ['#a8235c', '#d6337f', '#f77fb0']);
      ring(8, 96, 30, 0.55, ['#c22b6d', '#f0659a', '#ffa8c8']);
      speckCenter(26, '#5d2a10', ['#8a5a1c', '#c97e24'], 140);
    });
    // — Sel pansy (3,2): lima kelopak besar tidak simetris
    tile(3, 2, () => {
      const pansyPetal = (ang, len, wid, cols) => { g.save(); g.rotate(ang); paintPetal(len, wid, cols[0], cols[1], cols[2], true); g.restore(); };
      pansyPetal(-0.5, 152, 74, ['#3d2666', '#5a3d99', '#7a5cc9']);
      pansyPetal(0.5, 152, 74, ['#3d2666', '#5a3d99', '#7a5cc9']);
      pansyPetal(-1.35, 142, 70, ['#6d3fae', '#9668d8', '#b794e8']);
      pansyPetal(1.35, 142, 70, ['#6d3fae', '#9668d8', '#b794e8']);
      pansyPetal(Math.PI, 132, 68, ['#d9d2ea', '#f2eef8', '#ffffff']);
      g.fillStyle = 'rgba(61,38,102,0.75)';
      g.beginPath(); g.ellipse(0, 34, 30, 22, 0, 0, Math.PI * 2); g.fill();
      speckCenter(20, '#b97a26', ['#f2c96a', '#e8a83e'], 110);
    });
    // — Sel hidrangea (4,2): gugusan floret kecil biru-pink
    tile(4, 2, () => {
      const floretCols = ['#7a9cd6', '#a8bde8', '#c3a6e8', '#e8a8d8', '#8ab4e0', '#f2c2e2'];
      for (let i = 0; i < 78; i++) {
        const a = paint() * Math.PI * 2;
        const d = 158 * Math.sqrt(paint());
        const fx = Math.cos(a) * d, fy = Math.sin(a) * d;
        const col = floretCols[Math.floor(paint() * floretCols.length)];
        for (let k = 0; k < 4; k++) {
          const pa = (k / 4) * Math.PI * 2 + 0.4;
          g.fillStyle = col;
          g.beginPath(); g.arc(fx + Math.cos(pa) * 9, fy + Math.sin(pa) * 9, rr(8, 12), 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.beginPath(); g.arc(fx, fy, 3, 0, Math.PI * 2); g.fill();
      }
    });
    // — Sel hibiscus (0,3)
    tile(0, 3, () => {
      aoDisc(180, 0.22);
      ring(5, 198, 102, 0.3, ['#c22b4a', '#ec4a72', '#ff8fab'], true, true);
      speckCenter(30, '#a82342', ['#e85d8a', '#c22b4a'], 120);
      g.strokeStyle = '#e8d27e'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(58, -98); g.stroke();
      for (let i = 1; i <= 4; i++) {
        g.fillStyle = '#f2c94a';
        g.beginPath(); g.arc(58 * i / 4, -98 * i / 4, 6, 0, Math.PI * 2); g.fill();
      }
    });
    // — Sel sakura (1,3)
    tile(1, 3, () => {
      ring(5, 172, 84, 0.2, ['#e8a8bc', '#f6c9d6', '#ffe9f0'], true, true);
      stamenRing(18, 56, 18, 'rgba(190,90,120,0.8)', '#e88aa8');
      speckCenter(22, '#a84a68', ['#f2b8c8', '#d98aa8'], 120);
    });
    // — Sel cornflower biru (2,3)
    tile(2, 3, () => {
      ring(16, 168, 24, 0, ['#2e5aa8', '#4a7fd6', '#8ab4f2']);
      ring(12, 128, 20, 0.2, ['#274f99', '#3d6fc4', '#7aa8ec']);
      speckCenter(44, '#1e2a4a', ['#3a4a7a', '#5a6ea8', '#141c33'], 300);
    });
    // — Sel carnation (3,3)
    tile(3, 3, () => {
      aoDisc(150, 0.28);
      ring(10, 150, 72, 0, ['#c24a6d', '#ec6d92', '#ffb3c9'], true, true);
      ring(8, 116, 58, 0.3, ['#d6336d', '#f47ba0', '#ffc2d4'], true, true);
      ring(6, 80, 42, 0.6, ['#e84a7d', '#ff8fab', '#ffd3e2'], true, true);
      speckCenter(18, '#7a8a4a', ['#a8b46a', '#c9d68a'], 80);
    });
    // — Sel anggrek (4,3)
    tile(4, 3, () => {
      const orchidPetal = (ang, len, wid, cols) => { g.save(); g.rotate(ang); paintPetal(len, wid, cols[0], cols[1], cols[2], true); g.restore(); };
      orchidPetal(-1.15, 165, 70, ['#a83a7d', '#d95d9e', '#f5a8c8']);
      orchidPetal(1.15, 165, 70, ['#a83a7d', '#d95d9e', '#f5a8c8']);
      orchidPetal(0, 175, 78, ['#b84a8d', '#e87bb0', '#ffc2da']);
      orchidPetal(Math.PI, 112, 54, ['#7a1f56', '#b03072', '#d95d9e']);
      g.save(); g.translate(0, 26); speckCenter(30, '#f2e2a8', ['#e8b04a', '#ffffff'], 140); g.restore();
    });
    // — Sel gerbera (5,0): kelopak bulat kaya warna
    tile(5, 0, () => {
      aoDisc(170, 0.25);
      ring(14, 165, 52, 0, ['#d96a12', '#f59a2e', '#ffc46a'], true);
      ring(11, 128, 44, 0.25, ['#e87b16', '#ffb03a', '#ffd98a'], true);
      speckCenter(46, '#7a4a16', ['#e8b04a', '#c98f3a', '#f2c96a'], 300);
    });
    // — Sel zinnia (5,1): lapis kelopak membulat oranye-merah
    tile(5, 1, () => {
      aoDisc(160, 0.28);
      ring(9, 150, 62, 0, ['#c24a12', '#e86a2a', '#ffa03a'], true);
      ring(8, 116, 52, 0.4, ['#d96a1e', '#f47b3a', '#ffab5e'], true);
      ring(6, 82, 40, 0.8, ['#e87b16', '#ffa03a', '#ffc46a'], true);
      speckCenter(24, '#8a5a1c', ['#e8b04a', '#c98f3a'], 140);
    });
    // — Sel morning glory (5,2): corong bunga terompet ungu
    tile(5, 2, () => {
      ring(5, 152, 98, 0.3, ['#7a4a9e', '#a87fd6', '#cdb0f7'], true);
      const throat = g.createRadialGradient(0, 0, 4, 0, 0, 62);
      throat.addColorStop(0, '#fff6d8');
      throat.addColorStop(0.55, '#c9a8ec');
      throat.addColorStop(1, 'rgba(140,90,200,0)');
      g.fillStyle = throat;
      g.beginPath(); g.arc(0, 0, 62, 0, Math.PI * 2); g.fill();
      speckCenter(17, '#d9a03a', ['#f2c96a', '#e8b04a'], 90);
    });
    // — Sel kamboja / frangipani (5,3): lima kelopak putih berpusat kuning
    tile(5, 3, () => {
      ring(5, 168, 88, 0.3, ['#efe6da', '#fdfaf2', '#ffffff'], true);
      const centerGrad = g.createRadialGradient(0, 0, 4, 0, 0, 52);
      centerGrad.addColorStop(0, '#f7c95a');
      centerGrad.addColorStop(1, 'rgba(247,201,90,0)');
      g.fillStyle = centerGrad;
      g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.fill();
      speckCenter(20, '#d9a03a', ['#f2c96a', '#ffffff'], 120);
    });
    // — Sel ranunculus (0,4): lapisan kelopak bulat pekat seperti peony mini
    tile(0, 4, () => {
      aoDisc(165, 0.28);
      ring(10, 150, 62, 0, ['#c9563e', '#f08a6d', '#ffb59a'], true);
      ring(8, 118, 52, 0.35, ['#d96a52', '#f79d82', '#ffc2ab'], true);
      ring(6, 86, 42, 0.7, ['#e87b63', '#ffa892', '#ffd0bd'], true);
      ring(4, 56, 30, 1.05, ['#f08a6d', '#ffb59a', '#ffdcc9'], true);
      speckCenter(14, '#7a8a3a', ['#a8b46a', '#c9d68a'], 70);
    });
    // — Sel anemone (1,4): kelopak lebar putih-pink berpusat gelap
    tile(1, 4, () => {
      ring(8, 172, 78, 0.2, ['#e88aa8', '#f6c9da', '#ffe9f2'], true);
      ring(6, 130, 62, 0.65, ['#d96a9e', '#f2a8c4', '#ffd3e4'], true);
      speckCenter(42, '#2e2a3a', ['#4a4258', '#665766', '#8a7a9e'], 320);
      stamenRing(40, 66, 26, '#f2eef8', '#d9cfee');
    });
    // — Sel lili stargazer (2,4): kelopak panjang melengkung berbintik magenta
    tile(2, 4, () => {
      ring(6, 196, 54, 0.1, ['#d97aa8', '#f6c9da', '#fff0f6']);
      for (let i = 0; i < 90; i++) {
        const a = paint() * Math.PI * 2;
        const d = 40 + paint() * 140;
        g.fillStyle = `rgba(190,40,110,${0.25 + paint() * 0.4})`;
        g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, rr(2, 5), 0, Math.PI * 2); g.fill();
      }
      speckCenter(26, '#a83a5e', ['#d6336d', '#8f1f4d'], 160);
      stamenRing(24, 58, 12, '#b03060', '#8f1f4d');
    });
    // — Sel iris (3,4): tiga kelopak tegak + tiga kelopak jatuh berjenggot
    tile(3, 4, () => {
      const irisPetal = (ang, len, wid, cols) => { g.save(); g.rotate(ang); paintPetal(len, wid, cols[0], cols[1], cols[2], true); g.restore(); };
      irisPetal(-0.45, 175, 62, ['#6d3fae', '#9668d8', '#b794e8']);
      irisPetal(0.45, 175, 62, ['#6d3fae', '#9668d8', '#b794e8']);
      irisPetal(0, 185, 66, ['#7a4bc0', '#a87fe0', '#cdb0f7']);
      irisPetal(Math.PI - 0.55, 158, 60, ['#5f369e', '#8a5cc9', '#bb98ec']);
      irisPetal(Math.PI + 0.55, 158, 60, ['#5f369e', '#8a5cc9', '#bb98ec']);
      irisPetal(Math.PI, 148, 56, ['#8668d8', '#b794e8', '#d3bdf7']);
      g.fillStyle = '#f7e27a';
      g.beginPath(); g.ellipse(0, 34, 13, 22, 0, 0, Math.PI * 2); g.fill();
    });
    // — Sel freesia (4,4): gugusan bunga terompet kecil pastel
    tile(4, 4, () => {
      const freesiaCols = ['#f6c9da', '#e8d8f2', '#fff3d9', '#f9e2ee', '#d3e4f7'];
      const spots = [[-110, -60], [-40, -105], [45, -95], [115, -45], [-125, 25], [-45, -15], [40, -20], [120, 35], [-80, 85], [5, 70], [85, 95], [-5, 140]];
      spots.forEach(([fx, fy], fi) => {
        const col = freesiaCols[fi % freesiaCols.length];
        for (let k = 0; k < 5; k++) {
          const pa = (k / 5) * Math.PI * 2 + fi;
          g.fillStyle = col;
          g.beginPath(); g.arc(fx + Math.cos(pa) * 20, fy + Math.sin(pa) * 20, 21, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#f7d774';
        g.beginPath(); g.arc(fx, fy, 8, 0, Math.PI * 2); g.fill();
      });
    });
    // — Sel gardenia (5,4): kelopak putih krem berpusar seperti mawar putih
    tile(5, 4, () => {
      aoDisc(155, 0.22);
      ring(8, 158, 84, 0, ['#e3ddca', '#f6f2e2', '#ffffff'], true);
      ring(6, 122, 66, 0.5, ['#eae4cc', '#faf6ea', '#ffffff'], true);
      ring(5, 86, 50, 1.0, ['#f0e8d2', '#fdfaf0', '#ffffff'], true);
      speckCenter(22, '#c9b96a', ['#e8d98a', '#b3a22e'], 110);
    });
    // — Sel magnolia (0,5): kelopak mangkuk besar merah muda-putih
    tile(0, 5, () => {
      aoDisc(175, 0.24);
      ring(7, 185, 82, 0.15, ['#d98aa8', '#f2c2d4', '#ffe3ee'], true);
      ring(6, 140, 66, 0.55, ['#e8a8bc', '#f9dce8', '#fff0f6'], true);
      ring(5, 96, 50, 0.95, ['#f2b8cc', '#ffe3ee', '#ffffff'], true);
      speckCenter(30, '#a83a5e', ['#d6336d', '#f28bb4'], 170);
      stamenRing(28, 54, 18, 'rgba(168,58,94,0.8)', '#d6336d');
    });
    // — Sel lotus (1,5): kelopak cangkir pink berpusat kuning
    tile(1, 5, () => {
      aoDisc(165, 0.26);
      ring(8, 168, 66, 0, ['#d96a9e', '#f2a8c4', '#ffd3e4'], true);
      ring(6, 128, 54, 0.45, ['#e88ab5', '#f9c2da', '#ffe3f0'], true);
      speckCenter(34, '#d9a83a', ['#f2c96a', '#e8b04a', '#b97a26'], 200);
    });
    // — Sel daffodil (2,5): kelopak putih + terompet oranye di tengah
    tile(2, 5, () => {
      ring(7, 178, 52, 0.2, ['#eef0e2', '#ffffff', '#ffffff']);
      const trumpet = g.createRadialGradient(-12, -12, 4, 0, 0, 58);
      trumpet.addColorStop(0, '#ffc94d');
      trumpet.addColorStop(0.75, '#ff9d2e');
      trumpet.addColorStop(1, '#e87b16');
      g.fillStyle = trumpet;
      g.beginPath(); g.arc(0, 0, 56, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(160,80,10,0.65)';
      g.lineWidth = 4;
      g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.stroke();
      speckCenter(16, '#c97e12', ['#f2c96a', '#e8a83e'], 90);
    });
    // — Sel bluebell (3,5): gugusan lonceng biru menggantung
    tile(3, 5, () => {
      const bell = (x, y, s, ang) => {
        g.save(); g.translate(x, y); g.rotate(ang); g.scale(s, s);
        const bg = g.createLinearGradient(0, -18, 0, 20);
        bg.addColorStop(0, '#8ab4f2'); bg.addColorStop(1, '#4a6fd6');
        g.fillStyle = bg;
        g.beginPath();
        g.moveTo(-11, -18); g.lineTo(11, -18); g.lineTo(17, 12);
        g.quadraticCurveTo(0, 22, -17, 12);
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(30,50,110,0.5)'; g.lineWidth = 2; g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.beginPath(); g.arc(0, 13, 4, 0, Math.PI * 2); g.fill();
        g.restore();
      };
      bell(-120, -70, 1.5, -0.5); bell(-45, -105, 1.7, -0.2); bell(35, -110, 1.6, 0.1);
      bell(115, -75, 1.5, 0.45); bell(-95, 25, 1.8, -0.35); bell(-10, 5, 2.0, 0);
      bell(80, 30, 1.7, 0.3); bell(-40, 105, 1.6, -0.15); bell(55, 110, 1.5, 0.25);
    });

    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }
  const flowerAtlas = makeFlowerAtlas();

  // Satu InstancedMesh untuk semua bunga sprite billboard;
  // attribute aCell memilih sel atlas pada tiap instance.
  // Atlas 34 jenis (grid 6 kolom x 6 baris, sel 512px).
  const SPRITE_VARIANTS = [
    { cell: [0, 0.8333], weight: 0.065, scale: 1.7 },       // 1 mawar merah
    { cell: [0.1667, 0.8333], weight: 0.065, scale: 1.7 },  // 2 peony pink
    { cell: [0.3333, 0.8333], weight: 0.04, scale: 1.45 },  // 3 marigold
    { cell: [0.5, 0.8333], weight: 0.035, scale: 1.65 },    // 4 melati putih
    { cell: [0.6667, 0.8333], weight: 0.04, scale: 1.9 },   // 5 bunga matahari (baru)
    { cell: [0.8333, 0.8333], weight: 0.028, scale: 1.65 }, // 21 gerbera
    { cell: [0, 0.6667], weight: 0.028, scale: 1.65 },      // 6 aster ungu
    { cell: [0.1667, 0.6667], weight: 0.035, scale: 1.65 }, // 7 daisy kuning
    { cell: [0.3333, 0.6667], weight: 0.04, scale: 1.7 },   // 8 poppy merah
    { cell: [0.5, 0.6667], weight: 0.028, scale: 1.45 },    // 9 tulip
    { cell: [0.6667, 0.6667], weight: 0.035, scale: 1.7 },  // 10 cosmos pink
    { cell: [0.8333, 0.6667], weight: 0.024, scale: 1.7 },  // 22 zinnia
    { cell: [0, 0.5], weight: 0.028, scale: 1.65 },         // 11 lavender
    { cell: [0.1667, 0.5], weight: 0.035, scale: 1.65 },    // 12 krisan putih
    { cell: [0.3333, 0.5], weight: 0.04, scale: 1.7 },      // 13 dahlia magenta
    { cell: [0.5, 0.5], weight: 0.028, scale: 1.65 },       // 14 pansy
    { cell: [0.6667, 0.5], weight: 0.035, scale: 1.7 },     // 15 hidrangea
    { cell: [0.8333, 0.5], weight: 0.02, scale: 1.7 },      // 23 morning glory
    { cell: [0, 0.3333], weight: 0.028, scale: 1.9 },       // 16 hibiscus
    { cell: [0.1667, 0.3333], weight: 0.028, scale: 1.7 },  // 17 sakura
    { cell: [0.3333, 0.3333], weight: 0.028, scale: 1.65 }, // 18 cornflower biru
    { cell: [0.5, 0.3333], weight: 0.02, scale: 1.7 },      // 19 carnation
    { cell: [0.6667, 0.3333], weight: 0.016, scale: 1.7 },  // 20 anggrek
    { cell: [0.8333, 0.3333], weight: 0.024, scale: 1.7 },  // 24 kamboja
    { cell: [0, 0.1667], weight: 0.02, scale: 1.7 },        // 25 ranunculus
    { cell: [0.1667, 0.1667], weight: 0.02, scale: 1.7 },   // 26 anemone
    { cell: [0.3333, 0.1667], weight: 0.02, scale: 1.8 },   // 27 lili stargazer
    { cell: [0.5, 0.1667], weight: 0.02, scale: 1.7 },      // 28 iris
    { cell: [0.6667, 0.1667], weight: 0.02, scale: 1.7 },   // 29 freesia
    { cell: [0.8333, 0.1667], weight: 0.02, scale: 1.7 },   // 30 gardenia
    { cell: [0, 0], weight: 0.02, scale: 1.85 },            // 31 magnolia
    { cell: [0.1667, 0], weight: 0.02, scale: 1.7 },        // 32 lotus
    { cell: [0.3333, 0], weight: 0.02, scale: 1.65 },       // 33 daffodil
    { cell: [0.5, 0], weight: 0.02, scale: 1.65 }           // 34 bluebell
  ];
  function pickVariant(rnd) {
    let acc = 0;
    for (const v of SPRITE_VARIANTS) {
      acc += v.weight;
      if (rnd <= acc) return v;
    }
    return SPRITE_VARIANTS[SPRITE_VARIANTS.length - 1];
  }
  const spriteCapacity = flowerCount; // satu bidang billboard per bunga
  const spriteGeometry = new THREE.PlaneGeometry(1, 1);
  const spriteCells = new THREE.InstancedBufferAttribute(new Float32Array(spriteCapacity * 2), 2);
  spriteGeometry.setAttribute('aCell', spriteCells);
  const spriteMaterial = new THREE.MeshStandardMaterial({
    map: flowerAtlas,
    emissiveMap: flowerAtlas,
    emissive: 0xffffff,
    emissiveIntensity: 0.02,
    // PBR: atlas yang sama sebagai bump map memberi relief kelopak
    // saat disinari matahari (permukaan tidak terlihat datar tercetak).
    bumpMap: flowerAtlas,
    bumpScale: 0.12,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.62,
    metalness: 0
  });
  spriteMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = swayUniforms.uTime;
    shader.uniforms.uSwaySprite = { value: 0.02 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nuniform float uTime;\nuniform float uSwaySprite;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv = vMapUv * vec2(0.1667, 0.1667) + aCell;
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv = vEmissiveMapUv * vec2(0.1667, 0.1667) + aCell;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          transformed.x += sin(uTime * 1.15 + instanceMatrix[3].x * 0.19 + instanceMatrix[3].z * 0.13) * uSwaySprite * (transformed.y + 0.5);
        #endif`)
      // BILLBOARD sferis: posisi instance diambil dari translasi matriks,
      // lalu offset bidang ditambahkan di ruang kamera (view space)
      // sehingga gambar bunga SELALU menghadap kamera dari sudut mana
      // pun — seperti bunga asli yang difoto langsung.
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          vec3 instScale = vec3(
            length( instanceMatrix[0].xyz ),
            length( instanceMatrix[1].xyz ),
            length( instanceMatrix[2].xyz ) );
          mvPosition = modelViewMatrix * vec4( instanceMatrix[3].xyz, 1.0 );
          mvPosition.xyz += transformed * instScale;
        #else
          mvPosition = modelViewMatrix * mvPosition;
        #endif
        gl_Position = projectionMatrix * mvPosition;`)
      // Normal bidang selalu menatap kamera agar pencahayaan konsisten
      // seolah permukaan bunga disinari dari arah kamera.
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        vNormal = vec3( 0.0, 0.0, 1.0 );`);
  };
  spriteMaterial.customProgramCacheKey = () => 'flower-sprite-atlas';
  const flowerSprites = new THREE.InstancedMesh(spriteGeometry, spriteMaterial, spriteCapacity);
  flowerSprites.count = 0;
  flowerSprites.frustumCulled = false;
  scene.add(flowerSprites);
  let spriteCount = 0;

  const stemGeometry = new THREE.CylinderGeometry(0.01, 0.024, 1, 5, 1);
  // Batang sedikit melengkung (bukan tongkat lurus): titik atas bergeser
  // 0.16 ke +x lokal; arah lengkung diatur per bunga lewat yaw batangnya,
  // dan posisi kepala/daun mengikuti lengkung yang sama.
  {
    const pos = stemGeometry.attributes.position;
    for (let vi = 0; vi < pos.count; vi++) {
      const t = pos.getY(vi) + 0.5;
      pos.setX(vi, pos.getX(vi) + t * t * 0.16);
    }
    pos.needsUpdate = true;
    stemGeometry.computeVertexNormals();
  }
  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x3f7d40, roughness: 0.85 });
  const stems = new THREE.InstancedMesh(stemGeometry, stemMaterial, flowerCount);
  stems.count = 0;
  // Daun memakai geometri kelopak yang sama (runcing, berlipat tengah,
  // bergradasi) tetapi diwarnai hijau — jauh lebih mirip daun asli
  // daripada elipsoid pipih sebelumnya.
  const leafGeometry = makePetalGeometry();
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x6da34f, roughness: 0.72, vertexColors: true, emissive: 0x1e3315, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, flowerCount * 2);
  leaves.count = 0;

  const headPositions = [];
  let stemCount = 0;
  let leafCount = 0;

  // Semua bunga ditanam pada kisi berjarak 2 meter yang tersebar rata
  // ke seluruh ladang (tidak menumpuk di tengah), di luar kolam.
  const gridPositions = [];
  {
    const gridRand = seededRandom(4711);
    const cells = [];
    for (let gx = -84; gx <= 84; gx += 2) {
      for (let gz = 18; gz >= -112; gz -= 2) {
        const px = gx + (gridRand() - 0.5) * 0.5;
        const pz = gz + (gridRand() - 0.5) * 0.5;
        const pondD = Math.pow((px - 7) / 5.4, 2) + Math.pow((pz + 8) / 4.0, 2);
        if (pondD < 1.15) continue; // di atas kolam tidak ada bunga
        cells.push([px, pz]);
      }
    }
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(gridRand() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    gridPositions.push(...cells.slice(0, flowerCount));
  }

  for (let i = 0; i < flowerCount; i++) {
    const size = 0.75 + random() * 1.4;
    const stemHeight = (0.5 + random() * 0.85) * (0.62 + size * 0.15);
    let x, z;
    if (i < gridPositions.length) {
      [x, z] = gridPositions[i];
    } else {
      z = 20 - random() * 108;
      const nearPath = random() < 0.78;
      x = nearPath
        ? (random() < 0.5 ? -1 : 1) * Math.pow(random(), 1.35) * 19
        : (random() < 0.5 ? -1 : 1) * (19 + random() * 41);
      const pondD = Math.pow((x - 7) / 5.4, 2) + Math.pow((z + 8) / 4.0, 2);
      if (pondD < 1.15) x += x < 7 ? -2.2 : 2.2; // jauhkan dari kolam
    }
    // Aturan koridor: bunga yang seluruh kepalanya di bawah mata kamera
    // boleh tumbuh tepat di jalur (kamera lewat di atasnya, mengisi
    // bagian bawah layar seperti MP4). Hanya bunga besar/tinggi yang
    // dijauhkan sejauh radius kepalanya dari sumbu kamera.
    const headTopY = stemHeight + size * 0.62;
    const headClearance = headTopY < EYE_HEIGHT - 0.24 ? 0.25 : 0.65 + size * 0.85;
    if (Math.abs(x) < headClearance) x = x < 0 ? -headClearance : headClearance;
    // Batang melengkung mengikuti yaw-nya; kepala bunga duduk tepat
    // di ujung lengkung batang.
    const stemYaw = random() * Math.PI * 2;
    const bendOffset = new THREE.Vector3(Math.cos(stemYaw) * 0.16, 0, -Math.sin(stemYaw) * 0.16);
    const groundY = terrainHeight(x, z);
    const head = new THREE.Vector3(x + bendOffset.x, groundY + stemHeight + 0.03, z + bendOffset.z);
    headPositions.push(head);

    helper.position.set(x, groundY + stemHeight * 0.5, z);
    helper.rotation.set(0, stemYaw, (random() - 0.5) * 0.14);
    helper.scale.set(1, stemHeight, 1);
    helper.updateMatrix();
    stems.setMatrixAt(stemCount++, helper.matrix);

    // Daun runcing berlipat menempel pada titik lengkung batang di
    // ketinggiannya, menjulur keluar lalu ujungnya menekuk turun.
    for (let side = -1; side <= 1; side += 2) {
      const leafFrac = 0.25 + random() * 0.2;
      const leafYaw = random() * Math.PI * 2;
      const stemPoint = new THREE.Vector3(
        x + bendOffset.x * leafFrac * leafFrac,
        groundY + stemHeight * leafFrac,
        z + bendOffset.z * leafFrac * leafFrac
      );
      helper.position.copy(stemPoint);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), leafYaw);
      const droopQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -(0.85 + random() * 0.45));
      helper.quaternion.copy(yawQ).multiply(droopQ);
      helper.scale.set(0.16 * size, 0.4 * size, 0.12 * size);
      helper.updateMatrix();
      leaves.setMatrixAt(leafCount++, helper.matrix);
    }

    // Penanaman berkelompok per petak: ladang dibagi petak-petak
    // 7x9 meter; tiap petak didominasi satu jenis bunga (72%), sisanya
    // campuran acak di tepinya — seperti hamparan bunga asli per blok.
    const plotCol = THREE.MathUtils.clamp(Math.floor((x + 86) / 7), 0, 24);
    const plotRow = THREE.MathUtils.clamp(Math.floor((20 - z) / 9), 0, 14);
    let variant;
    if (random() < 0.72) {
      const plotRand = seededRandom(plotCol * 131 + plotRow * 977 + 5);
      variant = pickVariant(plotRand());
    } else {
      variant = pickVariant(random());
    }
    const spriteSize = size * variant.scale * 0.72 * (0.9 + random() * 0.2);
    // Tint per bunga: variasi rona dan terang yang halus.
    const spriteTint = new THREE.Color('#ffffff')
      .offsetHSL((random() - 0.5) * 0.015, (random() - 0.5) * 0.3, (random() - 0.5) * 0.07);
    // Satu bidang billboard per bunga: shader yang memutarnya menghadap
    // kamera, jadi rotasi instance tidak dipakai (cukup translasi+skala).
    helper.quaternion.identity();
    helper.position.copy(head);
    helper.scale.set(spriteSize, spriteSize, 1);
    helper.updateMatrix();
    flowerSprites.setMatrixAt(spriteCount, helper.matrix);
    flowerSprites.setColorAt(spriteCount, spriteTint);
    spriteCells.setXY(spriteCount, variant.cell[0], variant.cell[1]);
    spriteCount++;
  }
  stems.count = stemCount;
  leaves.count = leafCount;
  flowerSprites.count = spriteCount;
  stems.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  flowerSprites.instanceMatrix.needsUpdate = true;
  if (flowerSprites.instanceColor) flowerSprites.instanceColor.needsUpdate = true;
  spriteCells.needsUpdate = true;
  scene.add(stems, leaves);

  // Matahari sore (kiri atas, lalu terbenam) dan bulan purnama yang
  // naik di kanan atas — posisinya jauh di depan jalur kamera.
  const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xffe9bd, transparent: true, opacity: 1, depthWrite: false, fog: false });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.4, 28, 20), sunMaterial);
  sun.position.set(-24, 20, -68);
  scene.add(sun);
  // Bulan purnama bertekstur: digambar di canvas dengan maria (bercak
  // gelap khas bulan), kawah kecil, penggelapan tepi (limb), dan sorotan
  // terang di tepi kiri atas — seperti foto bulan asli.
  function makeMoonTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    const mr = seededRandom(777);
    const grad = g.createRadialGradient(190, 175, 40, 256, 256, 252);
    grad.addColorStop(0, '#fffdf6');
    grad.addColorStop(0.45, '#f4efe0');
    grad.addColorStop(0.8, '#e3dcc8');
    grad.addColorStop(0.96, '#cfc7ae');
    grad.addColorStop(1, '#b8b096');
    g.fillStyle = grad;
    g.beginPath(); g.arc(256, 256, 246, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(256, 256, 246, 0, Math.PI * 2); g.clip();
    // Maria: bercak kelabu-biru lembut khas permukaan bulan.
    for (let i = 0; i < 58; i++) {
      const a = mr() * Math.PI * 2;
      const d = Math.sqrt(mr()) * 185;
      const x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
      const rad = 16 + mr() * 62;
      const blob = g.createRadialGradient(x, y, 1, x, y, rad);
      blob.addColorStop(0, `rgba(120,126,138,${0.38 + mr() * 0.22})`);
      blob.addColorStop(1, 'rgba(146,150,158,0)');
      g.fillStyle = blob;
      g.save(); g.translate(x, y); g.rotate(mr() * Math.PI); g.scale(1, 0.62);
      g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.fill(); g.restore();
    }
    // Kawah kecil-kecil.
    for (let i = 0; i < 320; i++) {
      const a = mr() * Math.PI * 2;
      const d = Math.sqrt(mr()) * 228;
      const x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
      const rad = 1 + mr() * 8;
      g.fillStyle = 'rgba(150,145,130,0.2)';
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(110,105,90,0.18)'; g.lineWidth = 1;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.stroke();
    }
    // Penggelapan tepi bawah-kanan agar bulan terlihat bulat bervolume.
    const limb = g.createRadialGradient(256, 256, 170, 256, 256, 250);
    limb.addColorStop(0.72, 'rgba(95,90,75,0.05)');
    limb.addColorStop(1, 'rgba(95,90,75,0.42)');
    g.fillStyle = limb;
    g.fillRect(0, 0, 512, 512);
    g.restore();
    // Sorotan terang di tepi kiri atas.
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 7;
    g.beginPath(); g.arc(256, 256, 240, Math.PI * 0.95, Math.PI * 1.45); g.stroke();
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }
  const moonMaterial = new THREE.MeshBasicMaterial({ map: makeMoonTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), moonMaterial);
  moon.position.set(6.5, 5, -62);
  moon.renderOrder = 3;
  scene.add(moon);

  function makeGlowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d').createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,245,210,0.8)');
    g.addColorStop(0.22, 'rgba(255,227,170,0.3)');
    g.addColorStop(1, 'rgba(255,220,160,0)');
    const cx = c.getContext('2d');
    cx.fillStyle = g;
    cx.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const glowTexture = makeGlowTexture();
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffd998, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sunGlow.position.copy(sun.position);
  sunGlow.scale.set(17, 17, 1);
  scene.add(sunGlow);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xdfeaff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  moonGlow.position.copy(moon.position);
  moonGlow.scale.set(6.5, 6.5, 1);
  moonGlow.renderOrder = 2;
  scene.add(moonGlow);

  // Awan lembut melayang jauh di depan kamera: gumpalan gradasi radial
  // di canvas, warnanya mengikuti langit (senja merah muda, lalu biru
  // malam) dan sesekali melintas di depan bulan/matahari.
  function makeCloudTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const cr = seededRandom(2468);
    for (let i = 0; i < 46; i++) {
      const x = 70 + cr() * 372;
      const y = 88 + cr() * 80 + Math.sin((cr() - 0.5) * 2) * 22;
      const rad = 26 + cr() * 62;
      const blob = g.createRadialGradient(x, y, 1, x, y, rad);
      blob.addColorStop(0, `rgba(255,255,255,${0.05 + cr() * 0.09})`);
      blob.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = blob;
      g.save(); g.translate(x, y); g.scale(1, 0.55);
      g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.fill(); g.restore();
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const cloudTexture = makeCloudTexture();
  const cloudSprites = [];
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTexture, transparent: true, opacity: 0.12 + random() * 0.13, depthWrite: false, fog: false
    }));
    cloud.position.set(-45 + i * 13 + random() * 7, 15 + random() * 13, -58 - random() * 8);
    cloud.scale.set(26 + random() * 16, 7 + random() * 4, 1);
    cloud.userData.baseX = cloud.position.x;
    cloud.renderOrder = 4;
    scene.add(cloud);
    cloudSprites.push(cloud);
  }

  // Bintang ditempatkan pada kubah langit dan baru terlihat saat gelap.
  const starPositions = new Float32Array(SETTINGS.STAR_COUNT * 3);
  const starSizes = new Float32Array(SETTINGS.STAR_COUNT);
  for (let i = 0; i < SETTINGS.STAR_COUNT; i++) {
    starPositions[i * 3] = (random() - 0.5) * 150;
    starPositions[i * 3 + 1] = 5 + random() * 55;
    starPositions[i * 3 + 2] = -30 - random() * 55;
    starSizes[i] = 0.6 + random() * 1.4;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMaterial = new THREE.PointsMaterial({ map: glowTexture, color: 0xfff7e5, size: 0.5, sizeAttenuation: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeometry, starMaterial);
  scene.add(stars);

  // Kilau kecil yang melayang di antara bunga saat malam (bintik cahaya MP4).
  const SPARKLE_COUNT = 380;
  const sparkleBase = new Float32Array(SPARKLE_COUNT * 3);
  const sparklePositions = new Float32Array(SPARKLE_COUNT * 3);
  for (let i = 0; i < SPARKLE_COUNT; i++) {
    const sx = (random() * 2 - 1) * 17;
    const sz = 18 - random() * 64;
    sparkleBase[i * 3] = sx;
    sparkleBase[i * 3 + 1] = terrainHeight(sx, sz) + 0.4 + random() * 3.2;
    sparkleBase[i * 3 + 2] = sz;
  }
  sparklePositions.set(sparkleBase);

  // Material titik berkelip khusus: tiap titik punya warna, ukuran,
  // dan fase kedip sendiri di shader, dengan inti terang lembut —
  // jauh lebih hidup daripada PointsMaterial biasa yang seragam.
  function makeTwinkleMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() || 1 }
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = aColor;
          float tw = 0.62 + 0.38 * sin(uTime * 2.3 + aPhase * 19.0);
          vTwinkle = tw;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * tw * (90.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float core = smoothstep(0.5, 0.02, d);
          float a = pow(core, 3.5) * vTwinkle * uOpacity;
          if (a < 0.012) discard;
          // Grade anti-silau: kecerahan 30, kontras -26, saturasi 60, ketajaman 100.
          vec3 col = vColor;
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(lum), col, 0.60);
          col = mix(vec3(0.5), col, 0.74);
          col *= 0.72;
          gl_FragColor = vec4(col * (0.8 + 0.5 * core) * a, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  const sparkleColors = new Float32Array(SPARKLE_COUNT * 3);
  const sparkleSizes = new Float32Array(SPARKLE_COUNT);
  const sparklePhases = new Float32Array(SPARKLE_COUNT);
  const sparkleTones = [new THREE.Color('#ffe9c4'), new THREE.Color('#ffd98a'), new THREE.Color('#fff6e0')];
  for (let i = 0; i < SPARKLE_COUNT; i++) {
    const tone = sparkleTones[Math.floor(random() * sparkleTones.length)];
    sparkleColors[i * 3] = tone.r; sparkleColors[i * 3 + 1] = tone.g; sparkleColors[i * 3 + 2] = tone.b;
    sparkleSizes[i] = 0.5 + random() * 0.65;
    sparklePhases[i] = random() * 10;
  }
  const sparkleGeometry = new THREE.BufferGeometry();
  sparkleGeometry.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3).setUsage(THREE.DynamicDrawUsage));
  sparkleGeometry.setAttribute('aColor', new THREE.BufferAttribute(sparkleColors, 3));
  sparkleGeometry.setAttribute('aSize', new THREE.BufferAttribute(sparkleSizes, 1));
  sparkleGeometry.setAttribute('aPhase', new THREE.BufferAttribute(sparklePhases, 1));
  const sparkleMaterial = makeTwinkleMaterial();
  const sparkles = new THREE.Points(sparkleGeometry, sparkleMaterial);
  sparkles.frustumCulled = false;
  scene.add(sparkles);

  // ===== KUPU-KUPU (siang & sore hari) =====
  // Sayap berpola dilukis di canvas (gradasi oranye, tepi hitam, urat,
  // bintik putih); kepakan sayap terjadi di shader dari fase tiap
  // individu, sedangkan jalur terbangnya dihitung prosedural di JS.
  function makeButterflyTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 192;
    const g = c.getContext('2d');
    function wingPath() {
      g.beginPath();
      g.moveTo(16, 96);
      g.bezierCurveTo(70, 20, 170, 4, 238, 34);
      g.bezierCurveTo(250, 58, 232, 84, 196, 96);
      g.bezierCurveTo(228, 104, 236, 132, 214, 152);
      g.bezierCurveTo(180, 182, 90, 168, 44, 132);
      g.bezierCurveTo(24, 116, 12, 108, 16, 96);
      g.closePath();
    }
    // Nyaris putih agar warna per individu dari instanceColor yang menentukan.
    const grad = g.createLinearGradient(0, 96, 245, 60);
    grad.addColorStop(0, '#cfcfcf');
    grad.addColorStop(0.55, '#f2f2f2');
    grad.addColorStop(1, '#ffffff');
    wingPath();
    g.fillStyle = grad; g.fill();
    g.save(); wingPath(); g.clip();
    // Urat-urat dari pangkal
    g.strokeStyle = 'rgba(50,25,10,0.55)';
    g.lineWidth = 5;
    [[200, 40], [228, 72], [205, 108], [165, 142]].forEach(([vx, vy]) => {
      g.beginPath(); g.moveTo(20, 96); g.lineTo(vx, vy); g.stroke();
    });
    // Patch hitam di ujung sayap depan
    g.fillStyle = 'rgba(35,20,10,0.85)';
    g.beginPath(); g.ellipse(216, 48, 36, 24, -0.4, 0, Math.PI * 2); g.fill();
    // Bintik-bintik putih di sepanjang tepi
    g.fillStyle = 'rgba(255,255,255,0.92)';
    [[230, 40], [242, 68], [208, 90], [224, 122], [192, 150], [150, 162]].forEach(([bx, by]) => {
      g.beginPath(); g.arc(bx, by, 5, 0, Math.PI * 2); g.fill();
    });
    g.restore();
    wingPath();
    g.strokeStyle = '#241407';
    g.lineWidth = 13;
    g.stroke();
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const BUTTERFLY_COUNT = 36;
  const butterflyTexture = makeButterflyTexture();
  function makeWingGeometry() {
    const positions = [];
    const uvs = [];
    function quad(a, b, c, d, uvA, uvB, uvC, uvD) {
      // dua segitiga dengan normal menghadap atas (+y)
      positions.push(...a, ...c, ...b, ...a, ...d, ...c);
      uvs.push(...uvA, ...uvC, ...uvB, ...uvA, ...uvD, ...uvC);
    }
    // Sayap kiri depan & belakang
    quad([0, 0, 0.05], [-0.34, 0.03, 0.1], [-0.32, 0.03, -0.04], [0, 0, -0.02], [0, 0.55], [1, 0.9], [1, 0.45], [0, 0.45]);
    quad([0, 0, -0.02], [-0.3, 0.02, -0.05], [-0.2, 0.02, -0.24], [0, 0, -0.18], [0, 0.45], [1, 0.45], [0.85, 0.05], [0, 0.08]);
    // Sayap kanan (cerminan)
    quad([0, 0, 0.05], [0.34, 0.03, 0.1], [0.32, 0.03, -0.04], [0, 0, -0.02], [0, 0.55], [1, 0.9], [1, 0.45], [0, 0.45]);
    quad([0, 0, -0.02], [0.3, 0.02, -0.05], [0.2, 0.02, -0.24], [0, 0, -0.18], [0, 0.45], [1, 0.45], [0.85, 0.05], [0, 0.08]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }
  const wingGeometry = makeWingGeometry();
  const butterflyPhases = new Float32Array(BUTTERFLY_COUNT);
  for (let i = 0; i < BUTTERFLY_COUNT; i++) butterflyPhases[i] = random() * 10;
  wingGeometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(butterflyPhases, 1));
  const wingMaterial = new THREE.MeshStandardMaterial({
    map: butterflyTexture,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0
  });
  wingMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = swayUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aPhase;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float flap = sin(uTime * 11.0 + aPhase * 39.0);
          transformed.y += abs(position.x) * (0.25 + flap * 0.75);
        #endif`);
  };
  wingMaterial.customProgramCacheKey = () => 'butterfly-wings';
  const wingMesh = new THREE.InstancedMesh(wingGeometry, wingMaterial, BUTTERFLY_COUNT);
  wingMesh.frustumCulled = false;
  const bodyGeometry = new THREE.CapsuleGeometry(0.022, 0.22, 3, 6);
  bodyGeometry.rotateX(Math.PI / 2);
  const bodyMesh = new THREE.InstancedMesh(bodyGeometry, new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.85 }), BUTTERFLY_COUNT);
  bodyMesh.frustumCulled = false;
  scene.add(wingMesh, bodyMesh);
  const butterflies = [];
  for (let i = 0; i < BUTTERFLY_COUNT; i++) {
    butterflies.push({
      ax: (random() * 2 - 1) * 15,
      az: 12 - random() * 55,
      wx: 0.13 + random() * 0.2,
      wz: 0.11 + random() * 0.18,
      rx: 1.2 + random() * 2.6,
      rz: 1.4 + random() * 3.0,
      phase: random() * Math.PI * 2,
      height: 1.0 + random() * 1.1,
      scale: 0.55 + random() * 0.6
    });
  }
  // Variasi warna kupu-kupu per individu lewat instanceColor.
  const BUTTERFLY_TONES = ['#ff9a3c', '#5aa9e6', '#ffd94a', '#f28bb4', '#ffffff', '#b794e8', '#ff7a59'];
  for (let i = 0; i < BUTTERFLY_COUNT; i++) {
    wingMesh.setColorAt(i, new THREE.Color(BUTTERFLY_TONES[Math.floor(random() * BUTTERFLY_TONES.length)]));
  }
  if (wingMesh.instanceColor) wingMesh.instanceColor.needsUpdate = true;
  const butterflyEuler = new THREE.Euler();
  function butterflyPosition(b, t, out) {
    out.set(
      b.ax + Math.sin(t * b.wx + b.phase) * b.rx + Math.sin(t * b.wx * 2.3 + b.phase * 2) * 0.4,
      0,
      b.az + Math.cos(t * b.wz + b.phase * 1.7) * b.rz
    );
    out.y = terrainHeight(out.x, out.z) + b.height + Math.sin(t * 1.7 + b.phase * 3) * 0.22;
    return out;
  }
  const butterflyPosA = new THREE.Vector3();
  const butterflyPosB = new THREE.Vector3();

  // FINALE persis MP4: kunang-kunang terbang berkumpul membentuk
  // hati-hati titik di langit, lalu menulis "for you" dalam cursive.
  const FINALE_Z = WALK_END_Z - 24;
  function sampleTextPoints() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 300;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = '200px "Great Vibes", cursive';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.fillText('Hanya Untukmu', 512, 158);
    const data = g.getImageData(0, 0, 1024, 300).data;
    const pts = [];
    let minX = 1024, maxX = 0, minY = 300, maxY = 0;
    for (let y = 0; y < 300; y += 2) {
      for (let x = 0; x < 1024; x += 2) {
        if (data[(y * 1024 + x) * 4 + 3] > 90 && random() < 0.85) {
          pts.push({ x, y });
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    // Normalisasi ke bbox tulisan agar ukuran di langit konsisten
    // tidak peduli font/canvas yang terpakai.
    const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
    const normalized = pts.map((p) => ({ u: (p.x - minX) / w, v: (p.y - minY) / h }));
    const stride = Math.max(1, Math.floor(normalized.length / 1300));
    return { pts: normalized.filter((_, i) => i % stride === 0).slice(0, 1300), aspect: h / w };
  }
  function heartOutlinePoints(cx, cy, scale, count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      pts.push({ x: cx + hx * scale, y: cy + hy * scale, order: i / count });
    }
    return pts;
  }
  const finaleTargets = [];
  const finaleDelays = [];
  const finaleKinds = []; // 0 = hati (pink), 1 = tulisan (emas-putih)
  // Ukuran bidang finale relatif terhadap lebar layar yang terlihat
  // dari posisi kamera berhenti, agar komposisi mirip MP4 di potret
  // maupun landscape. Tinggi bidang mengikuti fov vertikal (tetap).
  const finaleAspect = window.innerWidth / Math.max(1, window.innerHeight);
  const finaleHalfW = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * 24 * finaleAspect;
  const heartDefs = [
    // [x sebagai pecahan setengah-lebar layar, y dunia, skala relatif, jumlah titik, offset z, delay dasar]
    [-0.58, 11.7, 0.8, 64, 0, 0.02],
    [0.02, 12.0, 0.62, 52, 1.5, 0.06],
    [0.22, 12.3, 0.82, 72, 1.0, 0.10],
    [-0.74, 9.6, 0.5, 44, 2.0, 0.14],
    [0.82, 8.9, 0.55, 56, 1.5, 0.18],
    [-0.38, 7.1, 0.55, 50, 2.5, 0.22],
    [0.52, 7.3, 0.68, 58, 2.0, 0.26]
  ];
  heartDefs.forEach(([xFrac, cy, relScale, count, zOff, delayBase]) => {
    heartOutlinePoints(xFrac * finaleHalfW, cy, finaleHalfW * 0.0081 * relScale, count)
      .forEach((p) => { finaleTargets.push([p.x, p.y, FINALE_Z + zOff]); finaleDelays.push(delayBase + p.order * 0.3); finaleKinds.push(0); });
  });
  const finaleTextSample = sampleTextPoints();
  const finaleTextH = 3.2;
  // Jaga rasio asli huruf Great Vibes (jangan direntangkan melebar).
  const finaleTextW = Math.min(finaleTextH / Math.max(0.05, finaleTextSample.aspect), finaleHalfW * 1.5);
  finaleTextSample.pts.forEach((p) => {
    finaleTargets.push([(p.u - 0.5) * finaleTextW, 8.6 - (p.v - 0.5) * finaleTextH, FINALE_Z]);
    finaleDelays.push(0.3 + p.u * 0.38); // "for" terbentuk dulu, lalu "you" (tiba sebelum finaleP=1)
    finaleKinds.push(1);
  });
  const FINALE_COUNT = finaleTargets.length;
  const finaleStarts = new Float32Array(FINALE_COUNT * 3);
  const finalePositions = new Float32Array(FINALE_COUNT * 3);
  const finaleColors = new Float32Array(FINALE_COUNT * 3);
  const finaleSizes = new Float32Array(FINALE_COUNT);
  const finalePhases = new Float32Array(FINALE_COUNT);
  // Hati berwarna pink lembut, tulisan emas-putih hangat (seperti MP4).
  const heartTones = [new THREE.Color('#ffc2d8'), new THREE.Color('#ffb7d5'), new THREE.Color('#ffe3ef'), new THREE.Color('#ffd9a8')];
  const textTones = [new THREE.Color('#fff3cf'), new THREE.Color('#ffe9bd'), new THREE.Color('#ffffff'), new THREE.Color('#ffd9a8')];
  for (let i = 0; i < FINALE_COUNT; i++) {
    finaleStarts[i * 3] = (random() * 2 - 1) * 11;
    finaleStarts[i * 3 + 1] = 0.8 + random() * 10;
    finaleStarts[i * 3 + 2] = FINALE_Z + (random() * 2 - 1) * 6;
    finalePositions.set(finaleStarts.subarray(i * 3, i * 3 + 3), i * 3);
    const palette = finaleKinds[i] === 0 ? heartTones : textTones;
    const col = palette[Math.floor(random() * palette.length)];
    finaleColors[i * 3] = col.r; finaleColors[i * 3 + 1] = col.g; finaleColors[i * 3 + 2] = col.b;
    finaleSizes[i] = finaleKinds[i] === 0 ? 1.6 + random() * 0.9 : 1.9 + random() * 1.1;
    finalePhases[i] = random() * 10;
  }
  const finaleGeometry = new THREE.BufferGeometry();
  finaleGeometry.setAttribute('position', new THREE.BufferAttribute(finalePositions, 3).setUsage(THREE.DynamicDrawUsage));
  finaleGeometry.setAttribute('aColor', new THREE.BufferAttribute(finaleColors, 3));
  finaleGeometry.setAttribute('aSize', new THREE.BufferAttribute(finaleSizes, 1));
  finaleGeometry.setAttribute('aPhase', new THREE.BufferAttribute(finalePhases, 1));
  const finaleMaterial = makeTwinkleMaterial();
  const finalePoints = new THREE.Points(finaleGeometry, finaleMaterial);
  finalePoints.frustumCulled = false;
  scene.add(finalePoints);

  // Tahapan warna langit mengikuti jam MP4:
  // 18:00 keemasan -> 18:50 salmon -> 19:05-19:40 merah senja ->
  // 19:57 mauve -> 20:14-20:30 ungu kebiruan -> 20:45+ biru malam.
  const colorStops = [
    { p: 0.00, top: '#eebd84', horizon: '#ffdca6', ground: '#3f6d3d', fog: '#eed09c' },
    { p: 0.14, top: '#f2bc8a', horizon: '#ffdcab', ground: '#47743c', fog: '#f3d3a2' },
    { p: 0.29, top: '#ef8a72', horizon: '#ffb37e', ground: '#3d6b3a', fog: '#eda07f' },
    { p: 0.43, top: '#c94a63', horizon: '#ff7a55', ground: '#335e36', fog: '#c66a66' },
    { p: 0.56, top: '#8a4260', horizon: '#d95f66', ground: '#2b4f34', fog: '#7c4a63' },
    { p: 0.68, top: '#3a3358', horizon: '#8a6572', ground: '#213f35', fog: '#3c3654' },
    { p: 0.82, top: '#171f3e', horizon: '#2e3654', ground: '#16283a', fog: '#1c2544' },
    { p: 1.00, top: '#0d1428', horizon: '#1c2440', ground: '#10202f', fog: '#141d38' }
  ];
  const colorScratch = new THREE.Color();
  function sampleColor(progress, field) {
    let a = colorStops[0];
    let b = colorStops[colorStops.length - 1];
    for (let i = 0; i < colorStops.length - 1; i++) {
      if (progress >= colorStops[i].p && progress <= colorStops[i + 1].p) {
        a = colorStops[i]; b = colorStops[i + 1]; break;
      }
    }
    const t = THREE.MathUtils.clamp((progress - a.p) / Math.max(0.0001, b.p - a.p), 0, 1);
    return colorScratch.set(a[field]).lerp(new THREE.Color(b[field]), t).clone();
  }

  let running = false;
  let frameId = 0;
  let startTime = 0;
  let cycleEnded = false;
  let resizeObserver = null;
  const clock = new THREE.Clock();

  function resize() {
    const width = Math.max(1, canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (composer) composer.setSize(width, height);
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
  }

  // Melihat ke samping saat berjalan: geser mouse/jari di taman
  // (atau tombol panah) memutar pandangan, dihaluskan tiap frame;
  // klik dua kali mengembalikan ke tengah.
  let lookYawTarget = 0, lookYaw = 0, lookPitchTarget = 0, lookPitch = 0;
  let lookDragging = false, lastLookX = 0, lastLookY = 0;
  function onLookPointerDown(e) {
    lookDragging = true; lastLookX = e.clientX; lastLookY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* abaikan */ }
  }
  function onLookPointerMove(e) {
    if (!lookDragging) return;
    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;
    lastLookX = e.clientX; lastLookY = e.clientY;
    lookYawTarget = THREE.MathUtils.clamp(lookYawTarget - dx * 0.004, -1.1, 1.1);
    lookPitchTarget = THREE.MathUtils.clamp(lookPitchTarget - dy * 0.003, -0.35, 0.45);
  }
  function onLookPointerUp() { lookDragging = false; }
  function onLookDblClick() { lookYawTarget = 0; lookPitchTarget = 0; }
  function onLookKeys(e) {
    if (!gardenScreen.classList.contains('is-active')) return;
    if (e.key === 'ArrowLeft') lookYawTarget = THREE.MathUtils.clamp(lookYawTarget + 0.25, -1.1, 1.1);
    else if (e.key === 'ArrowRight') lookYawTarget = THREE.MathUtils.clamp(lookYawTarget - 0.25, -1.1, 1.1);
    else if (e.key === 'ArrowUp') lookPitchTarget = THREE.MathUtils.clamp(lookPitchTarget + 0.15, -0.35, 0.45);
    else if (e.key === 'ArrowDown') lookPitchTarget = THREE.MathUtils.clamp(lookPitchTarget - 0.15, -0.35, 0.45);
    else return;
    e.preventDefault();
  }
  canvas.addEventListener('pointerdown', onLookPointerDown);
  canvas.addEventListener('pointermove', onLookPointerMove);
  canvas.addEventListener('pointerup', onLookPointerUp);
  canvas.addEventListener('pointercancel', onLookPointerUp);
  canvas.addEventListener('dblclick', onLookDblClick);
  window.addEventListener('keydown', onLookKeys);

  // Jam & teks pembuka mengikuti urutan MP4:
  //  - 0.0-4.6 dtk : spiral turun, teks POV tampil, jam BELUM terlihat.
  //  - setelah mendarat: teks POV memudar, jam kecil muncul di atas tengah.
  //  - ikon matahari sampai 19:30, lalu bulan. Saat finale jam memudar pergi.
  function updateClockAndTitles(progress, elapsed) {
    const span = SETTINGS.CLOCK_END_MINUTES - SETTINGS.CLOCK_START_MINUTES;
    const totalMinutes = Math.floor(SETTINGS.CLOCK_START_MINUTES + progress * span);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    gardenClock.textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    gardenClockIcon.textContent = totalMinutes >= SETTINGS.MOON_ICON_AT_MINUTES ? '☾' : '☀';

    const clockIn = smoothstep(SETTINGS.SPIRAL_SECONDS, SETTINGS.SPIRAL_SECONDS + 1.1, elapsed);
    const clockOut = 1 - smoothstep(SETTINGS.FINALE_START, SETTINGS.FINALE_START + 0.05, progress);
    gardenInfo.style.opacity = String(Math.min(clockIn, clockOut));

    const titleIn = smoothstep(0.7, 1.6, elapsed);
    const titleOut = 1 - smoothstep(4.9, 5.8, elapsed);
    gardenIntroText.style.opacity = String(Math.min(titleIn, titleOut));
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function animate() {
    if (!running) return;
    frameId = requestAnimationFrame(animate);
    const elapsed = Math.max(0, (performance.now() - startTime) / 1000);
    // Jam tidak berjalan selama spiral turun pertama (MP4: jam baru
    // muncul setelah kamera mendarat di antara bunga).
    const dayElapsed = Math.max(0, elapsed - SETTINGS.SPIRAL_SECONDS);
    const dayDuration = Math.max(1, SETTINGS.DAY_CYCLE_SECONDS - SETTINGS.SPIRAL_SECONDS);
    const progress = Math.min(1, dayElapsed / dayDuration);
    const night = smoothstep(0.62, 0.85, progress);
    const daytime = 1 - smoothstep(0.50, 0.74, progress);
    const topColor = sampleColor(progress, 'top');
    const horizonColor = sampleColor(progress, 'horizon');
    const groundColor = sampleColor(progress, 'ground');
    const fogColor = sampleColor(progress, 'fog');

    skyUniforms.uTop.value.copy(topColor);
    skyUniforms.uHorizon.value.copy(horizonColor);
    groundMaterial.color.copy(groundColor);
    scene.fog = new THREE.Fog(fogColor, 26, 105);

    // Warna cahaya ambient mengikuti warna langit saat itu (siang
    // krem terang, senja oranye, malam biru) agar bunga tidak pucat.
    ambient.color.copy(horizonColor).lerp(AMBIENT_WHITE, 0.45);
    ambient.intensity = 0.35 + daytime * 0.95 + night * 0.05;
    sunLight.intensity = 0.03 + daytime * 2.2;
    sunLight.color.set(daytime > 0.4 ? '#ffe0ae' : '#ff9c78');
    moonLight.intensity = night * 0.55;
    spriteMaterial.emissiveIntensity = 0.02 + night * 1.15;
    starMaterial.opacity = night * (0.72 + 0.28 * Math.sin(elapsed * 2.1));

    // Matahari terbenam di kiri, bulan purnama naik di kanan atas.
    const sunSet = smoothstep(0.05, 0.32, progress);
    sun.position.set(-24 - sunSet * 2, 20 - sunSet * 17, -68);
    sunGlow.position.copy(sun.position);
    // Disc matahari baru muncul setelah spiral mendarat (saat spiral
    // hanya langit keemasan + teks POV seperti frame awal MP4).
    sunMaterial.opacity = (1 - smoothstep(0.24, 0.34, progress)) * smoothstep(3.6, 5.6, elapsed);
    sunGlow.material.opacity = sunMaterial.opacity * 0.85;
    const moonRise = smoothstep(0.58, 0.84, progress);
    moon.position.set(6.5, 4 + moonRise * 16.5, -62);
    moonGlow.position.copy(moon.position);
    moonMaterial.opacity = smoothstep(0.6, 0.78, progress);
    moonGlow.material.opacity = moonMaterial.opacity * 0.08;

    // Awan melayang pelan dan berubah warna mengikuti langit.
    for (let ci = 0; ci < cloudSprites.length; ci++) {
      const cloud = cloudSprites[ci];
      cloud.position.x = cloud.userData.baseX + Math.sin(elapsed * 0.045 + ci * 1.7) * 2.2;
      cloud.material.color.copy(horizonColor).lerp(AMBIENT_WHITE, 0.55);
    }

    // --- Kamera: posisi jalan (walk) + spiral turun persis kode MP4 ---
    // const k = 1 - ease(t / 4.6); const angle = 1.35 * k * k;
    // const back = fwd.clone().multiplyScalar(-30 * k).applyAxisAngle(UP, angle);
    // camera.position.copy(walk).add(back).setY(eye + 19 * k);
    const walkRaw = THREE.MathUtils.clamp(progress / SETTINGS.FINALE_START, 0, 1);
    const walkEase = smoothstep(0, 1, walkRaw);
    const walkMoving = elapsed > SETTINGS.SPIRAL_SECONDS ? 1 : 0;
    // Gerakan teratur: maju halus mengikuti kontur tanah, goyangan
    // samping dan guncangan vertikal sangat kecil dan lambat.
    const walkZ = WALK_START_Z + (WALK_END_Z - WALK_START_Z) * walkEase;
    const walkX = Math.sin(elapsed * 0.06) * 0.18 * walkRaw;
    const walk = new THREE.Vector3(
      walkX,
      terrainHeight(walkX, walkZ) + EYE_HEIGHT + Math.sin(elapsed * 1.1) * 0.03 * walkMoving,
      walkZ
    );
    const spiralT = THREE.MathUtils.clamp((elapsed * (1 - SETTINGS.CAMERA_ABOVE_SLOWDOWN)) / SETTINGS.SPIRAL_SECONDS, 0, 1);
    const eased = easeInOutCubic(spiralT);
    const k = 1 - eased;
    const angle = 1.35 * k * k;
    const back = FORWARD.clone().multiplyScalar(-30 * k).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    camera.position.copy(walk).add(back);
    camera.position.y = walk.y + 19 * k;
    const farAhead = new THREE.Vector3(walk.x, terrainHeight(walk.x, walk.z - 42) + 1.2, walk.z - 42);
    // Saat berjalan pandangan sedikit ke bawah (hamparan bunga terlihat
    // dari atas); saat finale pandangan terangkat ke langit agar
    // tulisan "for you" dan hati berada di tengah atas layar.
    const finaleLift = smoothstep(SETTINGS.FINALE_START - 0.02, SETTINGS.FINALE_START + 0.06, progress);
    const lookDrop = THREE.MathUtils.lerp(1.5, 0.3, finaleLift);
    const walkAhead = new THREE.Vector3(walk.x, walk.y - lookDrop, walk.z - 8);
    camera.lookAt(farAhead.lerp(walkAhead, eased));
    // Putaran pandangan tambahan dari geseran pengguna, dihaluskan.
    lookYaw += (lookYawTarget - lookYaw) * 0.08;
    lookPitch += (lookPitchTarget - lookPitch) * 0.08;
    if (lookYaw !== 0) camera.rotateY(lookYaw);
    if (lookPitch !== 0) camera.rotateX(lookPitch);

    swayUniforms.uTime.value = elapsed;
    updateClockAndTitles(progress, elapsed);

    // Kupu-kupu beterbangan di siang & sore, menghilang setelah senja.
    const butterfliesVisible = progress < 0.58;
    wingMesh.visible = butterfliesVisible;
    bodyMesh.visible = butterfliesVisible;
    if (butterfliesVisible) {
      for (let i = 0; i < BUTTERFLY_COUNT; i++) {
        const b = butterflies[i];
        butterflyPosition(b, elapsed, butterflyPosA);
        butterflyPosition(b, elapsed + 0.06, butterflyPosB);
        const yaw = Math.atan2(butterflyPosB.x - butterflyPosA.x, butterflyPosB.z - butterflyPosA.z);
        const bank = Math.sin(elapsed * 2 + b.phase * 2) * 0.25;
        helper.quaternion.setFromEuler(butterflyEuler.set(0, yaw, bank));
        helper.position.copy(butterflyPosA);
        helper.scale.set(b.scale, b.scale, b.scale);
        helper.updateMatrix();
        wingMesh.setMatrixAt(i, helper.matrix);
        bodyMesh.setMatrixAt(i, helper.matrix);
      }
      wingMesh.instanceMatrix.needsUpdate = true;
      bodyMesh.instanceMatrix.needsUpdate = true;
    }

    // Kilau malam melayang pelan di antara bunga.
    sparkleMaterial.uniforms.uTime.value = elapsed;
    sparkleMaterial.uniforms.uOpacity.value = night * 0.9;
    if (night > 0.02) {
      for (let i = 0; i < SPARKLE_COUNT; i++) {
        sparklePositions[i * 3] = sparkleBase[i * 3] + Math.sin(elapsed * 0.7 + i * 1.7) * 0.35;
        sparklePositions[i * 3 + 1] = sparkleBase[i * 3 + 1] + Math.sin(elapsed * 1.1 + i * 2.3) * 0.22;
        sparklePositions[i * 3 + 2] = sparkleBase[i * 3 + 2] + Math.cos(elapsed * 0.5 + i) * 0.35;
      }
      sparkleGeometry.attributes.position.needsUpdate = true;
    }

    // Finale: kunang-kunang berkumpul menjadi hati lalu "for you".
    finaleMaterial.uniforms.uTime.value = elapsed;
    finaleMaterial.uniforms.uOpacity.value = smoothstep(SETTINGS.FINALE_START, SETTINGS.FINALE_START + 0.03, progress) * 0.95;
    if (progress > SETTINGS.FINALE_START - 0.01) {
      const finaleP = smoothstep(SETTINGS.FINALE_START, 0.97, progress);
      for (let i = 0; i < FINALE_COUNT; i++) {
        const delay = finaleDelays[i];
        const local = smoothstep(delay, delay + 0.18, finaleP);
        const target = finaleTargets[i];
        // Saat terbang mendekat kunang-kunang berkeliaran lebar,
        // lalu gerakan mengecil saat tiba dan berdiam berkedip.
        const wander = (1 - local) * 0.5 + 0.05;
        const phase = finalePhases[i] * 6.28;
        finalePositions[i * 3] = finaleStarts[i * 3] + (target[0] - finaleStarts[i * 3]) * local
          + Math.sin(elapsed * 0.9 + phase) * wander
          + Math.sin(elapsed * 1.6 + i * 1.31) * 0.05;
        finalePositions[i * 3 + 1] = finaleStarts[i * 3 + 1] + (target[1] - finaleStarts[i * 3 + 1]) * local
          + Math.cos(elapsed * 0.7 + phase * 1.7) * wander * 0.7
          + Math.cos(elapsed * 1.9 + i * 2.17) * 0.04;
        finalePositions[i * 3 + 2] = finaleStarts[i * 3 + 2] + (target[2] - finaleStarts[i * 3 + 2]) * local
          + Math.sin(elapsed * 0.5 + phase * 2.3) * wander * 0.6;
      }
      finaleGeometry.attributes.position.needsUpdate = true;
    }

    // Bloom menguat di malam hari; color grading mengikuti fase waktu:
    // hangat keemasan di sore, oranye senja di tengah, dingin di malam.
    if (bloomPass) bloomPass.strength = 0.32 + night * 0.55;
    if (gradePass) {
      const warmAmt = THREE.MathUtils.clamp(1 - Math.abs(progress - 0.35) * 2.2, 0, 1);
      gradePass.uniforms.uWarm.value = warmAmt;
      gradePass.uniforms.uNight.value = night;
      gradePass.uniforms.uSaturation.value = THREE.MathUtils.lerp(1.08, 0.94, night);
    }
    if (composer) composer.render();
    else renderer.render(scene, camera);
    if (progress >= 1 && !cycleEnded) {
      cycleEnded = true;
      restartButton.style.display = 'block';
      if (musicFallback) showClosing();
    }
  }

  function start() {
    if (running) return;
    running = true;
    cycleEnded = false;
    startTime = performance.now();
    clock.start();
    loadingNote.classList.add('is-hidden');
    animate();
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frameId);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onLookKeys);
    canvas.removeEventListener('pointerdown', onLookPointerDown);
    canvas.removeEventListener('pointermove', onLookPointerMove);
    canvas.removeEventListener('pointerup', onLookPointerUp);
    canvas.removeEventListener('pointercancel', onLookPointerUp);
    canvas.removeEventListener('dblclick', onLookDblClick);
    if (resizeObserver) resizeObserver.disconnect();
    if (composer && composer.dispose) { try { composer.dispose(); } catch (_) { /* abaikan */ } }
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    renderer.dispose();
  }

  // Initial paint supaya tidak terlihat kosong saat canvas baru tampil.
  renderer.render(scene, camera);
  return { start, stop };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
