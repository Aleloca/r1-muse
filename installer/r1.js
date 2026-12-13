// The Rabbit R1 in 3D, from the reference model in model/ (see model/CREDITS.md).
// Drag to turn it, scroll to spin the wheel, click the camera to flip it, click the side button to press it.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { toCreasedNormals } from './vendor/BufferGeometryUtils.js';

const WIDTH = 7.8; // centimetres across; everything is scaled to this

function roundedRect(width, height, radius) {
  const x = -width / 2, y = -height / 2, shape = new THREE.Shape();
  shape.moveTo(x + radius, y); shape.lineTo(x + width - radius, y); shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius); shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height); shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius); shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/** A flat rounded rectangle whose texture fills it edge to edge. */
function panel(width, height, radius, material) {
  const geometry = new THREE.ShapeGeometry(roundedRect(width, height, radius), 12);
  const uv = geometry.attributes.uv, at = geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / width + .5, at.getY(i) / height + .5);
  return new THREE.Mesh(geometry, material);
}

export function createR1() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .85;
  const canvas = renderer.domElement; canvas.className = 'r1-view';
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 100); camera.position.set(0, 0, 25);
  const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(-6, 9, 12); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a2a, 1.4); rim.position.set(8, -3, -8); scene.add(rim);

  const orange = new THREE.MeshPhysicalMaterial({ color: 0xff4300, roughness: .4, clearcoat: .4, clearcoatRoughness: .35 });
  const skins = {
    body: orange, wheel: orange, ptt: orange,
    eye: new THREE.MeshPhysicalMaterial({ color: 0xf03600, roughness: .35, clearcoat: .5 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0x07080c, roughness: .08, clearcoat: 1, metalness: .5 }),
    usb: new THREE.MeshStandardMaterial({ color: 0x8d9097, roughness: .35, metalness: .9 }),
    dots: new THREE.MeshStandardMaterial({ color: 0x2a0d02, roughness: .7 }),
  };
  const model = new THREE.Group(); scene.add(model);
  const parts = {};

  const art = Object.assign(document.createElement('canvas'), { width: 400, height: 580 });
  const picture = new THREE.CanvasTexture(art); picture.colorSpace = THREE.SRGBColorSpace; picture.anisotropy = 8;

  /** Reads the parts file and puts each part in place. The wheel and the camera get their own turning centres. */
  async function load() {
    const [head, data] = await Promise.all([fetch('model/r1.json').then(r => r.json()), fetch('model/r1.mesh').then(r => r.arrayBuffer())]);
    const scale = WIDTH / head.size[0], mid = head.size.map(v => v / 2);
    const place = (x, y, z) => [(x - mid[0]) * scale, -(z - mid[2]) * scale, (y - mid[1]) * scale]; // the file has depth on y and height on z, downward
    const centre = part => place(...part.min.map((v, i) => (v + part.max[i]) / 2));
    const byName = Object.fromEntries(head.parts.map(part => [part.name, part]));
    const pivots = { wheel: centre(byName.wheel), eye: centre(byName.eye), lens: centre(byName.eye) };
    for (const name of ['wheel', 'eye']) { parts[name] = new THREE.Group(); parts[name].position.set(...pivots[name]); model.add(parts[name]); }
    for (const part of head.parts) {
      const raw = new Uint16Array(data, part.at, part.verts * 3), index = new Uint16Array(data, part.at + part.verts * 6, part.tris * 3);
      const origin = pivots[part.name] || [0, 0, 0], points = new Float32Array(part.verts * 3);
      for (let i = 0; i < part.verts; i++) { const p = place(raw[i * 3] / 65535, raw[i * 3 + 1] / 65535, raw[i * 3 + 2] / 65535); points[i * 3] = p[0] - origin[0]; points[i * 3 + 1] = p[1] - origin[1]; points[i * 3 + 2] = p[2] - origin[2]; }
      let geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(points, 3)); geometry.setIndex(new THREE.BufferAttribute(index, 1));
      geometry = toCreasedNormals(geometry, Math.PI / 5);
      const mesh = new THREE.Mesh(geometry, skins[part.name] || orange);
      if (part.name === 'lens') parts.eye.add(mesh); else if (parts[part.name]) parts[part.name].add(mesh); else { model.add(mesh); if (part.name === 'ptt') parts.ptt = mesh; }
    }
    // The model's front is closed, so the glass, the lit display and the camera bay are added on top of it.
    const top = head.parts.find(part => part.name === 'body').max[1];
    const flat = (x0, z0, x1, z1, lift, radius, material) => {
      const from = place(x0, top, z0), to = place(x1, top, z1);
      const sheet = panel(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), radius, material);
      sheet.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, from[2] + lift); model.add(sheet); return sheet;
    };
    flat(.034, .038, .719, .95, -.004, .2, new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 }));
    const [a, b] = head.screen;
    flat(a[0] - .045, a[2] - .03, b[0] + .045, b[2] + .03, .002, .16, new THREE.MeshBasicMaterial({ map: picture, toneMapped: false }));
    const eye = byName.eye;
    flat(eye.min[0] - .012, eye.min[2] - .012, eye.max[0] + .012, eye.max[2] + .012, .003, .16, new THREE.MeshStandardMaterial({ color: 0x7a1a02, roughness: .75 }));
    parts.eye.position.z += .05 * scale; // lifted so the barrel shows through the front, as on the real R1
    canvas.classList.add('ready');
  }

  // What the screen shows.
  let shown = { left: 'R1', right: '', big: '', word: '', foot: '', percent: 0, look: '' };
  function paint(time = 0) {
    const pen = art.getContext('2d'), w = art.width, h = art.height, mono = '700 19px ui-monospace, Menlo, Consolas, monospace';
    const back = pen.createRadialGradient(w * .3, 0, 10, w * .3, 0, h); back.addColorStop(0, '#272a33'); back.addColorStop(.5, '#111318'); back.addColorStop(1, '#08090c');
    pen.fillStyle = back; pen.fillRect(0, 0, w, h);
    pen.fillStyle = '#d6d8df'; pen.font = mono; pen.textBaseline = 'middle';
    pen.textAlign = 'left'; pen.fillText(shown.left, 30, 44); pen.textAlign = 'right'; pen.fillText(shown.right, w - 30, 44);
    const cx = w / 2, cy = 240, r = 72, ok = shown.look === 'ok';
    pen.lineWidth = 6; pen.lineCap = 'round';
    if (shown.look === 'dash') { pen.setLineDash([9, 9]); pen.lineWidth = 3; pen.strokeStyle = '#ff6a1a'; pen.lineDashOffset = -time / 90; pen.beginPath(); pen.arc(cx, cy, r, 0, 7); pen.stroke(); pen.setLineDash([]); }
    else {
      pen.strokeStyle = ok ? '#2fd49a' : '#2a2d36'; pen.beginPath(); pen.arc(cx, cy, r, 0, 7); pen.stroke();
      if (!ok) { const from = -Math.PI / 2 + (shown.look === 'busy' && !shown.percent ? time / 400 : 0), sweep = shown.percent ? shown.percent / 100 * Math.PI * 2 : 1.2;
        pen.strokeStyle = '#ff6a1a'; pen.shadowColor = '#ff6a1a'; pen.shadowBlur = 16; pen.beginPath(); pen.arc(cx, cy, r, from, from + sweep); pen.stroke(); pen.shadowBlur = 0; }
    }
    pen.textAlign = 'center'; pen.fillStyle = ok ? '#2fd49a' : '#ff8a3d'; pen.font = '800 ' + (shown.big.length > 3 ? 26 : shown.big.length > 1 ? 32 : 44) + 'px system-ui, sans-serif'; pen.fillText(shown.big, cx, cy + 2);
    pen.fillStyle = '#fff'; pen.font = '700 30px system-ui, sans-serif'; pen.fillText(shown.word, cx, cy + 122, w - 40);
    pen.fillStyle = shown.look === 'busy' ? '#f5b13d' : '#c9ccd6'; pen.font = mono; pen.fillText(shown.foot, cx, h - 46);
    picture.needsUpdate = true;
  }

  // Turning.
  const pose = { yaw: -.42, pitch: .12, wantYaw: -.42, wantPitch: .12, drag: null, moved: 0, idleAt: 0, spin: 0, wantSpin: 0, flip: 0, wantFlip: 0, press: 0, pttAt: null };
  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  const hit = event => {
    const box = canvas.getBoundingClientRect(), targets = Object.values(parts);
    if (!targets.length) return null;
    point.set((event.clientX - box.left) / box.width * 2 - 1, -(event.clientY - box.top) / box.height * 2 + 1);
    ray.setFromCamera(point, camera);
    const found = ray.intersectObjects(targets, true)[0]?.object;
    for (const name of Object.keys(parts)) { let node = found; while (node) { if (node === parts[name]) return name; node = node.parent; } }
    return null;
  };
  canvas.onpointerdown = event => { pose.drag = { x: event.clientX, y: event.clientY, yaw: pose.wantYaw, pitch: pose.wantPitch }; pose.moved = 0; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => {
    pose.idleAt = performance.now() + 3500;
    if (pose.drag) {
      const dx = event.clientX - pose.drag.x, dy = event.clientY - pose.drag.y; pose.moved = Math.max(pose.moved, Math.hypot(dx, dy));
      pose.wantYaw = pose.drag.yaw + dx * .012; pose.wantPitch = Math.max(-1.2, Math.min(1.2, pose.drag.pitch + dy * .01));
    } else canvas.style.cursor = hit(event) ? 'pointer' : 'grab';
  };
  canvas.onpointerup = event => {
    if (pose.moved < 5) { const part = hit(event); if (part === 'eye') pose.wantFlip += Math.PI; if (part === 'ptt') pose.press = 1; if (part === 'wheel') pose.wantSpin += .9; }
    pose.drag = null;
  };
  canvas.addEventListener('wheel', event => { event.preventDefault(); pose.wantSpin += event.deltaY * .012; pose.idleAt = performance.now() + 3500; }, { passive: false });

  function frame(time) {
    requestAnimationFrame(frame);
    if (!canvas.isConnected || !canvas.clientWidth) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    if (!pose.drag && time > pose.idleAt) { const near = Math.round(pose.wantYaw / (Math.PI * 2)) * Math.PI * 2; pose.wantYaw = near - .32 + Math.sin(time / 2600) * .22; pose.wantPitch = .1 + Math.sin(time / 3400) * .05; }
    pose.yaw += (pose.wantYaw - pose.yaw) * .1; pose.pitch += (pose.wantPitch - pose.pitch) * .1;
    model.rotation.set(pose.pitch, pose.yaw, 0);
    if (shown.look === 'busy') pose.wantSpin += .02;
    pose.spin += (pose.wantSpin - pose.spin) * .15; if (parts.wheel) parts.wheel.rotation.x = pose.spin;
    pose.flip += (pose.wantFlip - pose.flip) * .09; if (parts.eye) parts.eye.rotation.x = -pose.flip;
    pose.press *= .9; if (parts.ptt) parts.ptt.position.x = -pose.press * .1;
    if (shown.look === 'dash' || shown.look === 'busy') paint(time);
    renderer.render(scene, camera);
  }
  paint(); requestAnimationFrame(frame);
  load().catch(error => console.warn('R1 model did not load:', error));

  return { canvas, show(next) { shown = { ...shown, ...next }; paint(performance.now()); } };
}
