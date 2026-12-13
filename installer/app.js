import { Fastboot } from './fastboot.js';
import { entries, sha256 } from './files.js';

const $ = id => document.getElementById(id);
const recipe = await (await fetch('recipe.json')).json();
const state = { link: null, demo: false, files: null, checks: {}, step: 'connect' };
const wait = ms => new Promise(done => setTimeout(done, ms));

// Log: every line goes to the Logs page and the short tail under the progress bar.
const lines = [];
function log(kind, message) {
  const line = new Date().toTimeString().slice(0, 8) + '  ' + kind.padEnd(5) + ' ' + message;
  lines.push(line);
  $('log').textContent = lines.join('\n');
  $('tail').textContent = lines.slice(-40).join('\n');
  $('tail').scrollTop = 1e6;
  $('lines').textContent = lines.length;
}

function toast(text) {
  $('toast').lastElementChild.textContent = text; $('toast').hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').hidden = true, 3500);
}

/** The status pills: one in the top bar, one above the drawn R1 on each page. */
function pill(kind, text, top = text) {
  for (const node of document.querySelectorAll('[data-pill]')) { node.className = 'pill ' + kind; node.lastElementChild.textContent = text; }
  $('pill').className = 'pill ' + kind; $('pill').lastElementChild.textContent = top;
}

// The drawn R1 mirrors what the real one is doing.
function face({ left, right = '', big, word, foot, percent = null, look = '' }) {
  $('s-left').textContent = left; $('s-right').textContent = right; $('s-big').textContent = big;
  $('s-word').textContent = word; $('s-foot').textContent = foot;
  $('ring').style.setProperty('--p', percent ?? 0);
  $('ring').className = 'ring ' + (look === 'ok' ? 'ok' : look === 'dash' ? 'dash' : '');
  $('r1').classList.toggle('busy', look === 'busy');
  $('r1').classList.toggle('done', look === 'ok');
}

// Thickness: a stack of layers behind the front face.
for (let i = 1; i <= 16; i++) $('depth').append(Object.assign(document.createElement('i'), { style: `transform: translateZ(${-i * 1.5}px)` }));

// Turning: follows the pointer over the R1, or a drag. Left alone, it sways.
const turn = { x: 6, y: -18, drag: null, rest: null };
function aim(x, y) {
  turn.x = Math.max(-28, Math.min(28, x)); turn.y = Math.max(-50, Math.min(50, y));
  $('r1').classList.remove('idle');
  $('r1').style.setProperty('--rx', turn.x + 'deg'); $('r1').style.setProperty('--ry', turn.y + 'deg');
  clearTimeout(turn.rest); turn.rest = setTimeout(() => { if (!turn.drag) $('r1').classList.add('idle'); }, 4000);
}
for (const slot of document.querySelectorAll('.slot')) {
  slot.onpointerdown = event => { turn.drag = { x: event.clientX, y: event.clientY, rx: turn.x, ry: turn.y }; slot.setPointerCapture(event.pointerId); };
  slot.onpointerup = slot.onpointercancel = () => { turn.drag = null; };
  slot.onpointermove = event => {
    if (turn.drag) return aim(turn.drag.rx - (event.clientY - turn.drag.y) * .4, turn.drag.ry + (event.clientX - turn.drag.x) * .5);
    const box = slot.getBoundingClientRect();
    aim(-((event.clientY - box.top) / box.height - .5) * 26, ((event.clientX - box.left) / box.width - .5) * 50);
  };
  let spin = 0;
  slot.addEventListener('wheel', event => { event.preventDefault(); spin = (spin + event.deltaY * .2) % 12; $('wheel').style.setProperty('--spin', spin + 'px'); }, { passive: false });
}

function page(name) {
  document.querySelectorAll('nav button, .page').forEach(node => node.classList.remove('on'));
  document.querySelector(`nav [data-page=${name}]`).classList.add('on'); $(name).classList.add('on');
  if (name === 'home') $('slot-home').append($('scene'));
  if (name === 'install') $('slot-install').append($('scene'));
}
for (const button of document.querySelectorAll('nav button')) button.onclick = () => page(button.dataset.page);
for (const button of document.querySelectorAll('[data-go]')) button.onclick = () => page(button.dataset.go);
$('begin').onclick = () => page('install');

function show(step) {
  state.step = step;
  const order = ['connect', 'check', 'run', 'done'];
  order.forEach((name, i) => {
    $('panel-' + name).hidden = name !== step;
    $('steps').children[i].className = i < order.indexOf(step) || step === 'done' && i < 3 ? 'past' : name === step ? 'now' : '';
  });
  $('stage').classList.toggle('solo', step === 'done');
  $('badge').textContent = { connect: 'Idle', check: 'Checks', run: '0%', done: 'Done' }[step];
}

$('save').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
  link.download = 'r1-muse-install-log.txt'; link.click();
};

$('archive-link').textContent = recipe.archive.name;
$('archive-link').href = recipe.archive.page;
$('archive-link').onclick = event => event.stopPropagation();
$('archive-facts').textContent = `${recipe.archive.name}\n${recipe.archive.size.toLocaleString('en')} bytes\nsha256 ${recipe.archive.sha256}`;
$('archive-facts').style.whiteSpace = 'pre-wrap';
if (!('usb' in navigator)) {
  $('connect').disabled = true;
  $('support').textContent = $('connect-note').textContent = 'This browser cannot reach USB devices. Use Chrome or Edge on a computer. The simulator still works.';
}

// What the simulator pretends the device answers.
const pretend = { product: 'k65v1_64_bsp', unlocked: 'yes', 'current-slot': 'a', 'is-userspace': 'no' };
const getvar = name => state.demo ? pretend[name] : state.link.getvar(name);

function simulate(on) {
  if (state.step === 'run') return;
  state.demo = on; $('demo-switch').checked = on; $('demo').classList.toggle('on', on);
  $('mode').textContent = on ? 'CipherOS 6 · Simulator' : 'CipherOS 6';
  if (on) { log('INFO', 'Simulator on: no device is touched.'); page('install'); connected(); }
  else location.reload();
}
$('demo').onclick = () => simulate(!state.demo);
$('demo-switch').onchange = event => simulate(event.target.checked);

$('connect').onclick = async () => {
  try {
    state.link = await Fastboot.request(text => log('R1', text));
    await connected();
  } catch (error) { log('ERR', error.message); $('connect-note').textContent = error.message; }
};

async function connected() {
  const product = await getvar('product'), slot = await getvar('current-slot');
  log('OK', 'Connected: ' + product);
  $('unit').textContent = 'Fastboot · slot ' + String(slot).toUpperCase();
  $('unit-state').textContent = 'ONLINE'; $('unit-state').className = 'on';
  pill('ok', 'Rabbit R1 detected · Ready to begin', 'Rabbit R1 · Fastboot');
  toast('Rabbit R1 connected');
  face({ left: 'R1', right: 'USB', big: '✓', word: 'Rabbit R1', foot: 'SLOT ' + String(slot).toUpperCase() + ' · READY', look: 'ok' });
  await wait(state.demo ? 900 : 300);
  show('check');
  await check();
}

function mark(key, label, ok, detail) {
  state.checks[key] = ok;
  let item = $('check-' + key);
  if (!item) { item = document.createElement('li'); item.id = 'check-' + key; $('checks').append(item); }
  item.className = ok === null ? '' : ok ? 'ok' : 'bad';
  const text = document.createElement('span'); text.append(label, Object.assign(document.createElement('small'), { textContent: detail }));
  item.replaceChildren(text, Object.assign(document.createElement('em'), { textContent: ok === null ? 'WAITING' : ok ? 'PASSED' : 'FAILED' }));
  ready();
}

async function check() {
  $('checks').innerHTML = ''; state.checks = {}; state.files = null; $('file-row').classList.toggle('done', state.demo);
  pill('busy', 'Preflight verification', 'Preflight');
  face({ left: 'CHECK', right: 'CIPHER', big: 'SCAN', word: 'Verifying', foot: 'PREFLIGHT', percent: 30, look: 'busy' });
  const names = { product: 'Device is a Rabbit R1', unlocked: 'Bootloader unlocked', 'current-slot': 'Active slot is A' };
  for (const [name, wanted] of Object.entries(recipe.require)) {
    const got = await getvar(name);
    if (state.demo) await wait(350);
    mark(name, names[name] || name, got === wanted, name + ': ' + (got ?? 'no answer'));
  }
  mark('archive', 'CipherOS archive', state.demo ? true : null, state.demo ? 'simulated' : 'not chosen yet');
}
$('rerun').onclick = check;

$('archive').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  mark('archive', 'CipherOS archive', null, 'checking 0%');
  try {
    if (file.size !== recipe.archive.size) throw new Error('wrong size: not the expected archive');
    const sum = await sha256(file, done => {
      mark('archive', 'CipherOS archive', null, 'checking ' + Math.round(done * 100) + '%');
      face({ left: 'CHECK', right: 'CIPHER', big: Math.round(done * 100) + '%', word: 'Verifying CipherOS', foot: 'PREFLIGHT', percent: done * 100, look: 'busy' });
    });
    if (sum !== recipe.archive.sha256) throw new Error('checksum differs');
    state.files = await entries(file);
    const missing = recipe.steps.filter(step => step.file && !state.files[step.file]).map(step => step.file);
    if (missing.length) throw new Error('missing ' + missing.join(', '));
    mark('archive', 'CipherOS archive', true, 'sha256 ' + sum.slice(0, 12) + '… matches');
    $('file-row').classList.add('done');
    log('OK', 'Archive checksum ' + sum.slice(0, 8) + '…' + sum.slice(-6));
  } catch (error) { mark('archive', 'CipherOS archive', false, error.message); log('ERR', 'Archive: ' + error.message); }
};

function ready() {
  const passed = Object.values(state.checks).every(value => value === true);
  $('start').disabled = !(passed && $('backup').checked && $('word').value.trim() === 'INSTALL');
  if (passed && state.step === 'check') {
    pill('ok', 'Preflight passed', 'Preflight passed');
    face({ left: 'CHECK', right: 'CIPHER', big: '✓', word: 'Ready to install', foot: 'PREFLIGHT', look: 'ok' });
  }
}
$('backup').onchange = ready; $('word').oninput = ready;
$('back').onclick = () => location.reload();
$('restart').onclick = () => location.reload();

/** Waits for the R1 to come back after a restart. A new USB identity needs one click from the person. */
async function reconnect(userspace) {
  for (let tries = 0; ; tries++) {
    await wait(2000);
    const link = await Fastboot.known(text => log('R1', text));
    if (link) {
      if (await link.getvar('is-userspace') === userspace) { state.link = link; $('again').hidden = true; return; }
      await link.close();
    }
    if (tries === 8) {
      $('again').hidden = false;
      log('INFO', 'Waiting for the R1. If it shows fastboot, select Reconnect R1.');
      $('again').onclick = async () => { try { (await Fastboot.request(text => log('R1', text))).close(); } catch (_) { /* cancelled */ } };
    }
  }
}

const short = step => step.chip || (step.partition ? step.partition.replace(/_a$/, '') : step.op);

$('start').onclick = async () => {
  show('run');
  const steps = recipe.steps, began = Date.now();
  const clock = setInterval(() => { $('clock').textContent = Math.round((Date.now() - began) / 1000) + 's elapsed'; }, 1000);
  $('chips').innerHTML = '';
  steps.forEach((step, i) => $('chips').append(Object.assign(document.createElement('li'), { id: 'chip-' + i, textContent: short(step) })));
  pill('busy', 'Installing CipherOS', 'Flashing CipherOS');
  log('INFO', 'Backup confirmed by the operator.');
  const finished = [];
  try {
    for (const [i, step] of steps.entries()) {
      const title = step.say || (step.op === 'flash' ? 'Writing ' + step.partition : step.op === 'erase' ? 'Erasing ' + step.partition : 'Checking');
      $('chip-' + i).className = 'now'; $('run-title').textContent = title;
      const overall = fraction => {
        const percent = Math.round((i + fraction) / steps.length * 100);
        $('bar').style.width = percent + '%'; $('pct').textContent = $('badge').textContent = percent + '%';
        $('pill').lastElementChild.textContent = 'Flashing CipherOS · ' + percent + '%';
        face({ left: 'FLASH', right: 'SLOT A', big: percent + '%', word: title, foot: 'DO NOT UNPLUG', percent, look: 'busy' });
      };
      overall(0); log('INFO', title);
      if (state.demo) { for (let p = 0; p <= 1; p += .25) { overall(p); await wait(220); } }
      else await run(step, overall);
      finished.push(title); $('chip-' + i).className = 'past';
    }
    $('bar').style.width = '100%'; $('pct').textContent = '100%';
    $('tag-keys').hidden = !$('patch-switch').checked;
    face({ left: 'CIPHER', right: '● LIVE', big: '✓', word: 'CipherOS installed', foot: 'STARTING', look: 'ok' });
    pill('ok', 'CipherOS 6 installed', 'Rabbit R1 · CipherOS');
    log('OK', 'Install finished.'); toast('CipherOS installed on Rabbit R1');
    show('done');
  } catch (error) {
    log('ERR', error.message);
    log('ERR', 'Stopped. Finished before the error: ' + (finished.join('; ') || 'nothing') + '.');
    $('run-title').textContent = 'Stopped: ' + error.message;
    pill('bad', 'Stopped', 'Stopped');
    face({ left: 'STOP', big: '!', word: 'Stopped', foot: 'SEE THE LOG' });
  } finally { clearInterval(clock); }
};

/** Swaps a few bytes in an image, after checking the bytes there are the expected ones. */
async function patched(image, { offset, from, to }) {
  if (from.length !== to.length) throw new Error('Patch sizes differ');
  const there = await image.slice(offset, offset + from.length).text();
  if (there !== from) throw new Error('The system image is not the expected one: key map not found');
  return new Blob([image.slice(0, offset), to, image.slice(offset + to.length)]);
}

async function run(step, progress) {
  const link = () => state.link;
  if (step.op === 'mode') {
    if (await link().getvar('is-userspace') === step.userspace) return;
    await link().reboot(step.userspace === 'yes' ? 'fastboot' : 'bootloader');
    await reconnect(step.userspace);
  } else if (step.op === 'check') {
    const got = await link().getvar(step.var);
    if (got !== step.is) throw new Error(step.var + ' is ' + got + ', expected ' + step.is);
  } else if (step.op === 'wipe-super') {
    await link().wipeSuper(await state.files[step.file]());
  } else if (step.op === 'flash') {
    let image = await state.files[step.file]();
    if (step.patch && $('patch-switch').checked) { image = await patched(image, step.patch); log('OK', 'Side button key map patched into ' + step.file); }
    if (step.logical) await link().resize(step.partition, image);
    await link().flash(step.partition, image, progress);
  } else if (step.op === 'erase') {
    await link().erase(step.partition);
  } else if (step.op === 'reboot') {
    await link().reboot();
  } else throw new Error('Unknown step: ' + step.op);
}

face({ left: 'R1', right: 'USB-C', big: '↑', word: 'Waiting for link', foot: 'STANDBY', look: 'dash' });
show('connect');
page('home');
