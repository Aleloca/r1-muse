// Fastboot over WebUSB: the part of the protocol an install needs.
// One command at a time. Every reply is a 4-byte status (INFO, OKAY, FAIL, DATA) and a payload.

const FILTER = { classCode: 0xff, subclassCode: 0x42, protocolCode: 0x03 };
const BLOCK = 4096;
const SPARSE_MAGIC = 0xed26ff3a;
const RAW = 0xcac1, FILL = 0xcac2, SKIP = 0xcac3, CRC = 0xcac4;
const text = new TextDecoder();
const bytes = new TextEncoder();

export class FastbootError extends Error {}

export class Fastboot {
  constructor(device, log = () => {}) { this.device = device; this.log = log; }

  /** Asks the person to pick the device. Must run from a click. */
  static async request(log) {
    const device = await navigator.usb.requestDevice({ filters: [FILTER] });
    const link = new Fastboot(device, log);
    await link.open();
    return link;
  }

  /** A device the person already allowed, if one is attached in fastboot now. */
  static async known(log) {
    for (const device of await navigator.usb.getDevices()) {
      const link = new Fastboot(device, log);
      try { await link.open(); return link; } catch (_) { /* not in fastboot, or busy */ }
    }
    return null;
  }

  async open() {
    const d = this.device;
    await d.open();
    if (!d.configuration) await d.selectConfiguration(1);
    for (const face of d.configuration.interfaces) {
      const alt = face.alternates.find(a => a.interfaceClass === FILTER.classCode &&
        a.interfaceSubclass === FILTER.subclassCode && a.interfaceProtocol === FILTER.protocolCode);
      if (!alt) continue;
      await d.claimInterface(face.interfaceNumber);
      this.in = alt.endpoints.find(e => e.direction === 'in' && e.type === 'bulk').endpointNumber;
      this.out = alt.endpoints.find(e => e.direction === 'out' && e.type === 'bulk').endpointNumber;
      return;
    }
    await d.close();
    throw new FastbootError('This device is not in fastboot.');
  }

  async close() { try { await this.device.close(); } catch (_) { /* already gone */ } }

  async reply() {
    for (;;) {
      const got = await this.device.transferIn(this.in, 256);
      const line = text.decode(got.data);
      const status = line.slice(0, 4), rest = line.slice(4);
      if (status === 'INFO') { this.log(rest); continue; }
      if (status === 'TEXT') continue;
      if (status === 'OKAY' || status === 'DATA') return { status, rest };
      throw new FastbootError(rest || 'The device refused the command.');
    }
  }

  async command(line) {
    await this.device.transferOut(this.out, bytes.encode(line));
    return this.reply();
  }

  /** A variable's value, or null when the device does not know it. */
  async getvar(name) {
    try { return (await this.command('getvar:' + name)).rest.trim(); }
    catch (error) { if (error instanceof FastbootError) return null; throw error; }
  }

  async download(blob, progress = () => {}) {
    const size = blob.size.toString(16).padStart(8, '0');
    const answer = await this.command('download:' + size);
    if (answer.status !== 'DATA') throw new FastbootError('The device did not ask for data.');
    const step = 1 << 20;
    for (let at = 0; at < blob.size; at += step) {
      await this.device.transferOut(this.out, await blob.slice(at, at + step).arrayBuffer());
      progress(Math.min(at + step, blob.size));
    }
    await this.reply();
  }

  /** Writes an image to a partition, in pieces when it is larger than the device takes at once. */
  async flash(partition, blob, progress = () => {}) {
    const limit = parseInt(await this.getvar('max-download-size') || '0x8000000', 16);
    const pieces = blob.size <= limit ? [blob] : await split(blob, Math.floor(limit * 0.9));
    const total = pieces.reduce((sum, piece) => sum + piece.size, 0);
    let done = 0;
    for (const piece of pieces) {
      await this.download(piece, sent => progress((done + sent) / total));
      await this.command('flash:' + partition);
      done += piece.size;
    }
  }

  async erase(partition) { await this.command('erase:' + partition); }

  /** Sets the size of a logical partition to fit an image. Only in fastbootd. */
  async resize(partition, blob) {
    const { blocks } = await runs(blob);
    await this.command('resize-logical-partition:' + partition + ':' + (blocks * BLOCK));
  }

  /** Rebuilds the table of logical partitions from an empty layout. Erases every logical partition. */
  async wipeSuper(layout) {
    await this.download(layout);
    await this.command('update-super:super:wipe');
  }

  /** Asks for a restart. The device leaves USB, so no answer may come. */
  async reboot(to = '') {
    const line = to ? 'reboot-' + to : 'reboot';
    try { await this.device.transferOut(this.out, bytes.encode(line)); await this.reply(); } catch (_) { /* gone */ }
    await this.close();
  }
}

/** Reads an image as a list of runs: data, a repeated value, or nothing. */
async function runs(blob) {
  const head = new DataView(await blob.slice(0, 28).arrayBuffer());
  if (blob.size < 28 || head.getUint32(0, true) !== SPARSE_MAGIC) {
    const blocks = Math.ceil(blob.size / BLOCK);
    return { blocks, list: [{ kind: RAW, blocks, data: blob }] };
  }
  const fileHeader = head.getUint16(8, true), chunkHeader = head.getUint16(10, true);
  if (head.getUint32(12, true) !== BLOCK) throw new FastbootError('Unexpected block size in the image.');
  const blocks = head.getUint32(16, true), count = head.getUint32(20, true);
  const list = [];
  let at = fileHeader;
  for (let i = 0; i < count; i++) {
    const h = new DataView(await blob.slice(at, at + 12).arrayBuffer());
    const kind = h.getUint16(0, true), size = h.getUint32(4, true), whole = h.getUint32(8, true);
    const body = blob.slice(at + chunkHeader, at + whole);
    if (kind === RAW) list.push({ kind, blocks: size, data: body });
    else if (kind === FILL) list.push({ kind, blocks: size, data: body });
    else if (kind === SKIP) list.push({ kind, blocks: size });
    else if (kind !== CRC) throw new FastbootError('Unknown part in the image.');
    at += whole;
  }
  return { blocks, list };
}

/** Cuts an image into sparse images no larger than limit, each covering the whole partition. */
async function split(blob, limit) {
  const { blocks, list } = await runs(blob);
  const room = Math.floor((limit - 28 - 3 * 12) / BLOCK);
  const pieces = [];
  let current = [], used = 0, start = 0, position = 0;
  const close = () => {
    if (!current.length) return;
    const parts = [];
    if (start > 0) parts.push({ kind: SKIP, blocks: start });
    parts.push(...current);
    const end = start + current.reduce((sum, run) => sum + run.blocks, 0);
    if (end < blocks) parts.push({ kind: SKIP, blocks: blocks - end });
    pieces.push(pack(parts, blocks));
    current = []; used = 0;
  };
  for (const run of list) {
    if (run.kind === SKIP) {
      // Kept inside the piece, so an image full of gaps does not become hundreds of pieces.
      if (current.length) current.push({ kind: SKIP, blocks: run.blocks });
      position += run.blocks;
      continue;
    }
    let offset = 0;
    while (offset < run.blocks) {
      if (used >= room) close();
      if (!current.length) start = position;
      const take = run.kind === RAW ? Math.min(run.blocks - offset, room - used) : run.blocks - offset;
      current.push(run.kind === RAW
        ? { kind: RAW, blocks: take, data: run.data.slice(offset * BLOCK, (offset + take) * BLOCK) }
        : { kind: FILL, blocks: take, data: run.data });
      used += run.kind === RAW ? take : 1;
      offset += take; position += take;
    }
  }
  close();
  return pieces;
}

function pack(parts, blocks) {
  const out = [];
  const head = new DataView(new ArrayBuffer(28));
  head.setUint32(0, SPARSE_MAGIC, true); head.setUint16(4, 1, true); head.setUint16(6, 0, true);
  head.setUint16(8, 28, true); head.setUint16(10, 12, true); head.setUint32(12, BLOCK, true);
  head.setUint32(16, blocks, true); head.setUint32(20, parts.length, true); head.setUint32(24, 0, true);
  out.push(head.buffer);
  for (const part of parts) {
    const h = new DataView(new ArrayBuffer(12));
    const body = part.kind === RAW ? part.blocks * BLOCK : part.kind === FILL ? 4 : 0;
    h.setUint16(0, part.kind, true); h.setUint32(4, part.blocks, true); h.setUint32(8, 12 + body, true);
    out.push(h.buffer);
    if (part.kind === RAW) {
      out.push(part.data);
      const short = part.blocks * BLOCK - part.data.size;
      if (short > 0) out.push(new Uint8Array(short));
    } else if (part.kind === FILL) out.push(part.data);
  }
  return new Blob(out);
}

export const internals = { runs, split, pack };
