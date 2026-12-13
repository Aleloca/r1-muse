// The Rabbit R1 as a 3D model, built from simple shapes. Units are centimetres: the body is 7.8 x 7.8 x 1.3.
// Drag to turn it, scroll to spin the wheel, click the camera to flip it, click the side button to press it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const ORANGE = 0xff4300, DEEP = 0xe02c00;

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

/** A cylinder lying along the X axis. */
function barrel(radius, length, material, sides = 56) {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, sides, 1);
  geometry.rotateZ(Math.PI / 2);
  return new THREE.Mesh(geometry, material);
}

function ridges() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 8 }), pen = canvas.getContext('2d');
  for (let x = 0; x < 512; x += 16) { const shade = pen.createLinearGradient(x, 0, x + 16, 0); shade.addColorStop(0, '#fff'); shade.addColorStop(.55, '#bbb'); shade.addColorStop(.8, '#222'); shade.addColorStop(1, '#fff'); pen.fillStyle = shade; pen.fillRect(x, 0, 16, 8); }
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = THREE.RepeatWrapping; texture.repeat.set(1, 1);
  return texture;
}

export function createR1() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82;
  const canvas = renderer.domElement; canvas.className = 'r1-view';
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 100); camera.position.set(0, 0, 25);
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-6, 9, 12); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a2a, 1.4); rim.position.set(8, -3, -8); scene.add(rim);

  const shell = new THREE.MeshPhysicalMaterial({ color: ORANGE, roughness: .38, clearcoat: .45, clearcoatRoughness: .35 });
  const pit = new THREE.MeshStandardMaterial({ color: 0x8a1f04, roughness: .7 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 });
  const model = new THREE.Group(); scene.add(model);
  const parts = {};

  model.add(new THREE.Mesh(new RoundedBoxGeometry(7.8, 7.8, 1.3, 10, .62), shell));

  // Screen: black glass with the lit display on it.
  const front = .652;
  const bezel = panel(5.05, 7.2, .5, glass); bezel.position.set(-1.12, 0, front); model.add(bezel);
  const art = Object.assign(document.createElement('canvas'), { width: 400, height: 580 });
  const picture = new THREE.CanvasTexture(art); picture.colorSpace = THREE.SRGBColorSpace; picture.anisotropy = 8;
  const display = panel(4.75, 6.9, .4, new THREE.MeshBasicMaterial({ map: picture, toneMapped: false })); display.position.set(-1.12, 0, front + .004); model.add(display);
  const sheen = panel(4.75, 6.9, .4, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .05, roughness: .05, metalness: 1 })); sheen.position.set(-1.12, 0, front + .008); model.add(sheen);

  // Camera: a barrel that turns over inside its bay, lens to the front or to the back.
  const bay = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(1.8, 1.8, .38), { depth: .06, bevelEnabled: false }), pit); bay.position.set(2.72, 2.72, front - .05); model.add(bay);
  const eye = new THREE.Group(); eye.position.set(2.72, 2.72, .12); model.add(eye); parts.eye = eye;
  const eyeSkin = new THREE.MeshPhysicalMaterial({ color: DEEP, roughness: .35, clearcoat: .5 });
  eye.add(barrel(.74, 1.5, eyeSkin));
  for (const side of [-1, 1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(.74, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), eyeSkin); cap.scale.y = .12; cap.rotation.z = -side * Math.PI / 2; cap.position.x = side * .75; eye.add(cap); }
  const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(.36, .4, .1, 40), new THREE.MeshStandardMaterial({ color: 0x15100f, roughness: .3, metalness: .6 })); lensRing.rotation.x = Math.PI / 2; lensRing.position.z = .72; eye.add(lensRing);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(.26, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x0a0d18, roughness: 0, clearcoat: 1, metalness: .4 })); lens.rotation.x = Math.PI / 2; lens.scale.y = .45; lens.position.z = .76; eye.add(lens);
  const glint = new THREE.Mesh(new THREE.CircleGeometry(.05, 16), new THREE.MeshBasicMaterial({ color: 0xbfd4ff })); glint.position.set(-.08, .09, .88); eye.add(glint);

  // Scroll wheel: a ridged barrel in its own bay.
  const wheelBay = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(1.8, 2.0, .34), { depth: .06, bevelEnabled: false }), pit); wheelBay.position.set(2.72, .55, front - .05); model.add(wheelBay);
  const grooves = ridges(); grooves.repeat.set(1, 1);
  const wheel = barrel(.86, 1.5, new THREE.MeshPhysicalMaterial({ color: 0xff4c08, roughness: .42, clearcoat: .3, bumpMap: grooves, bumpScale: 2.2 }), 96); wheel.position.set(2.72, .55, .1); model.add(wheel); parts.wheel = wheel;
  for (const side of [-1, 1]) { const hub = barrel(.8, .06, new THREE.MeshStandardMaterial({ color: 0xb53605, roughness: .5 })); hub.position.set(2.72 + side * .78, .55, .1); model.add(hub); }

  // Side button on the right edge.
  const ptt = new THREE.Mesh(new RoundedBoxGeometry(.3, 1.7, .62, 4, .14), new THREE.MeshPhysicalMaterial({ color: 0xf3f1ec, roughness: .35, clearcoat: .4 })); ptt.position.set(3.92, .55, 0); model.add(ptt); parts.ptt = ptt;

  // Bottom edge: USB-C. Back: speaker holes.
  const port = new THREE.Mesh(new RoundedBoxGeometry(.95, .08, .34, 3, .04), new THREE.MeshStandardMaterial({ color: 0x120805, roughness: .6 })); port.position.set(-1.1, -3.9, 0); model.add(port);
  const hole = new THREE.InstancedMesh(new THREE.CircleGeometry(.06, 12), new THREE.MeshBasicMaterial({ color: 0x5a1802 }), 40), spot = new THREE.Object3D();
  for (let i = 0; i < 40; i++) { spot.position.set(-2.9 + (i % 8) * .26, -2.9 + Math.floor(i / 8) * .26, -front); spot.rotation.y = Math.PI; spot.updateMatrix(); hole.setMatrixAt(i, spot.matrix); }
  model.add(hole);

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
    pen.fillStyle = '#fff'; pen.font = '700 30px system-ui, sans-serif'; pen.fillText(shown.word, cx, cy + 112, w - 40);
    pen.fillStyle = shown.look === 'busy' ? '#f5b13d' : '#c9ccd6'; pen.font = mono; pen.fillText(shown.foot, cx, h - 46);
    picture.needsUpdate = true;
  }

  // Turning.
  const pose = { yaw: -.42, pitch: .12, wantYaw: -.42, wantPitch: .12, drag: null, moved: 0, idleAt: 0, spin: 0, wantSpin: 0, flip: 0, wantFlip: 0, press: 0 };
  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  const hit = event => {
    const box = canvas.getBoundingClientRect();
    point.set((event.clientX - box.left) / box.width * 2 - 1, -(event.clientY - box.top) / box.height * 2 + 1);
    ray.setFromCamera(point, camera);
    const found = ray.intersectObjects([parts.eye, parts.wheel, parts.ptt], true)[0]?.object;
    for (const name of Object.keys(parts)) { let node = found; while (node) { if (node === parts[name]) return name; node = node.parent; } }
    return null;
  };
  canvas.onpointerdown = event => { pose.drag = { x: event.clientX, y: event.clientY, yaw: pose.wantYaw, pitch: pose.wantPitch }; pose.moved = 0; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => {
    pose.idleAt = performance.now() + 3500;
    if (pose.drag) {
      const dx = event.clientX - pose.drag.x, dy = event.clientY - pose.drag.y; pose.moved = Math.max(pose.moved, Math.hypot(dx, dy));
      pose.wantYaw = pose.drag.yaw + dx * .012; pose.wantPitch = Math.max(-1.1, Math.min(1.1, pose.drag.pitch + dy * .01));
    } else {
      const box = canvas.getBoundingClientRect(), near = Math.round(pose.wantYaw / (Math.PI * 2)) * Math.PI * 2;
      pose.wantYaw = near + ((event.clientX - box.left) / box.width - .5) * .7; pose.wantPitch = ((event.clientY - box.top) / box.height - .5) * .5;
      canvas.style.cursor = hit(event) ? 'pointer' : 'grab';
    }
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
    pose.spin += (pose.wantSpin - pose.spin) * .15; parts.wheel.rotation.x = pose.spin;
    pose.flip += (pose.wantFlip - pose.flip) * .09; parts.eye.rotation.x = -pose.flip;
    pose.press *= .9; parts.ptt.position.x = 3.92 - pose.press * .12;
    if (shown.look === 'dash' || shown.look === 'busy') paint(time);
    renderer.render(scene, camera);
  }
  paint(); requestAnimationFrame(frame);

  return { canvas, show(next) { shown = { ...shown, ...next }; paint(performance.now()); } };
}
