import { Fastboot } from './fastboot.js';
import { entries, sha256 } from './files.js';

const $ = id => document.getElementById(id);
const recipe = await (await fetch('recipe.json')).json();
const state = { link: null, demo: false, files: null, checks: {} };
const wait = ms => new Promise(done => setTimeout(done, ms));

// Log: every line goes to the Logs page and the short tail under the progress bar.
const lines = [];
function log(kind, message) {
  const line = new Date().toTimeString().slice(0, 8) + '  ' + kind.padEnd(5) + ' ' + message;
  lines.push(line);
  $('log').textContent = lines.join('\n');
  $('tail').textContent = lines.slice(-6).join('\n');
  $('tail').scrollTop = 1e6;
  $('lines').textContent = lines.length;
}

// The drawn R1 mirrors what the real one is doing.
function face({ left, right = '', big, word, foot, percent = null, ok = false, busy = false }) {
  $('s-left').textContent = left; $('s-right').textContent = right; $('s-big').textContent = big;
  $('s-word').textContent = word; $('s-foot').textContent = foot;
  $('ring').style.setProperty('--p', percent ?? 0);
  $('ring').classList.toggle('ok', ok);
  $('r1').classList.toggle('busy', busy);
}

function show(step) {
  const order = ['connect', 'check', 'run', 'done'];
  order.forEach((name, i) => {
    $('panel-' + name).hidden = name !== step;
    const item = $('steps').children[i];
    item.className = i < order.indexOf(step) ? 'past' : name === step ? 'now' : '';
  });
  $('badge').textContent = { connect: 'Ready', check: 'Checks', run: 'Working', done: 'Done' }[step];
}

for (const button of document.querySelectorAll('nav button')) button.onclick = () => {
  document.querySelectorAll('nav button, .page').forEach(node => node.classList.remove('on'));
  button.classList.add('on'); $(button.dataset.page).classList.add('on');
};
$('save').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
  link.download = 'r1-muse-install-log.txt'; link.click();
};

$('archive-link').textContent = recipe.archive.name;
$('archive-link').href = recipe.archive.page;
if (!('usb' in navigator)) {
  $('connect').disabled = true;
  $('support').textContent = 'This browser cannot reach USB devices. Use Chrome or Edge on a computer.';
}

// What the demo pretends the device answers.
const pretend = { product: 'k65v1_64_bsp', unlocked: 'yes', 'current-slot': 'a', 'is-userspace': 'no' };
const getvar = name => state.demo ? pretend[name] : state.link.getvar(name);

$('connect').onclick = async () => {
  try {
    state.link = await Fastboot.request(text => log('R1', text));
    state.demo = false;
    await connected();
  } catch (error) { log('ERR', error.message); $('support').textContent = error.message; }
};
$('demo').onclick = async () => { state.demo = true; $('mode').textContent = 'Demo'; log('INFO', 'Demo: no device is touched.'); await connected(); };

async function connected() {
  const product = await getvar('product');
  log('OK', 'Connected: ' + product);
  $('unit').textContent = 'Fastboot · slot ' + await getvar('current-slot');
  face({ left: 'R1', right: 'USB', big: 'OK', word: 'Connected', foot: 'FASTBOOT' });
  show('check');
  await check();
}

function mark(key, label, ok, detail) {
  state.checks[key] = ok;
  let item = $('check-' + key);
  if (!item) { item = document.createElement('li'); item.id = 'check-' + key; $('checks').append(item); }
  item.className = ok === null ? '' : ok ? 'ok' : 'bad';
  item.innerHTML = '';
  item.append(label, Object.assign(document.createElement('b'), { textContent: detail }));
  ready();
}

async function check() {
  $('checks').innerHTML = ''; state.checks = {}; state.files = null;
  for (const [name, wanted] of Object.entries(recipe.require)) {
    const got = await getvar(name);
    mark(name, { product: 'Device is a Rabbit R1', unlocked: 'Bootloader unlocked', 'current-slot': 'Active slot is A' }[name] || name, got === wanted, got ?? 'no answer');
  }
  mark('archive', 'CipherOS archive', state.demo ? true : null, state.demo ? 'demo' : 'not chosen');
}

$('archive').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  mark('archive', 'CipherOS archive', null, 'checking 0%');
  try {
    if (file.size !== recipe.archive.size) throw new Error('wrong size');
    const sum = await sha256(file, done => mark('archive', 'CipherOS archive', null, 'checking ' + Math.round(done * 100) + '%'));
    if (sum !== recipe.archive.sha256) throw new Error('checksum differs');
    state.files = await entries(file);
    const missing = recipe.steps.filter(step => step.file && !state.files[step.file]).map(step => step.file);
    if (missing.length) throw new Error('missing ' + missing.join(', '));
    mark('archive', 'CipherOS archive', true, 'checksum matches');
    log('OK', 'Archive checksum ' + sum.slice(0, 8) + '…' + sum.slice(-6));
  } catch (error) { mark('archive', 'CipherOS archive', false, error.message); log('ERR', 'Archive: ' + error.message); }
};

function ready() {
  const passed = Object.values(state.checks).every(value => value === true);
  $('start').disabled = !(passed && $('backup').checked && $('word').value.trim() === 'INSTALL');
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

$('start').onclick = async () => {
  show('run');
  const steps = recipe.steps;
  $('chips').innerHTML = '';
  steps.forEach((step, i) => $('chips').append(Object.assign(document.createElement('li'), { id: 'chip-' + i, textContent: step.partition || step.op })));
  let finished = [];
  try {
    for (const [i, step] of steps.entries()) {
      const title = step.say || (step.op === 'flash' ? 'Writing ' + step.partition : step.op === 'erase' ? 'Erasing ' + step.partition : 'Checking');
      $('chip-' + i).className = 'now'; $('run-title').textContent = title;
      const overall = fraction => {
        const percent = Math.round((i + fraction) / steps.length * 100);
        $('bar').style.width = percent + '%';
        face({ left: 'FLASH', right: 'SLOT A', big: percent + '%', word: title, foot: 'DO NOT UNPLUG', percent, busy: true });
      };
      overall(0); log('INFO', title);
      if (state.demo) { for (let p = 0; p <= 1; p += .25) { overall(p); await wait(180); } }
      else await run(step, overall);
      finished.push(title); $('chip-' + i).className = 'past';
    }
    $('bar').style.width = '100%';
    face({ left: 'CIPHER', right: '', big: '✓', word: 'Installed', foot: 'STARTING', ok: true });
    log('OK', 'Install finished.');
    show('done');
  } catch (error) {
    log('ERR', error.message);
    log('ERR', 'Stopped. Finished before the error: ' + (finished.join('; ') || 'nothing') + '.');
    $('run-title').textContent = 'Stopped: ' + error.message;
    face({ left: 'STOP', big: '!', word: 'Stopped', foot: 'SEE THE LOG' });
  }
};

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
    const image = await state.files[step.file]();
    if (step.logical) await link().resize(step.partition, image);
    await link().flash(step.partition, image, progress);
  } else if (step.op === 'erase') {
    await link().erase(step.partition);
  } else if (step.op === 'reboot') {
    await link().reboot();
  } else throw new Error('Unknown step: ' + step.op);
}

face({ left: 'R1', big: 'USB', word: 'Waiting', foot: 'PLUG IN' });
show('connect');
