const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true});
const MAX_BYTES = 256 * 1024 * 1024;
const crcTable = Uint32Array.from({length: 256}, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function inflate(bytes, expected) {
  if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザーは ZIP の展開に対応していません。');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const output = new Uint8Array(expected);
  const reader = stream.getReader();
  let offset = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      if (offset + value.length > expected) throw new Error('ZIP の展開サイズが一致しません。');
      output.set(value, offset);
      offset += value.length;
    }
  } finally {
    await reader.cancel();
  }
  if (offset !== expected) throw new Error('ZIP の展開サイズが一致しません。');
  return output;
}

export async function readZip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length > MAX_BYTES) throw new Error('読み込めるファイルは 256 MiB までです。');
  const u16 = offset => view.getUint16(offset, true);
  const u32 = offset => view.getUint32(offset, true);
  let end = bytes.length - 22;
  const first = Math.max(0, end - 65535);
  while (end >= first && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  if (end < first) throw new Error('有効な ZIP ファイルを読み込んでください。');
  const count = u16(end + 10);
  let cursor = u32(end + 16);
  const centralEnd = cursor + u32(end + 12);
  if (u16(end + 4) || u16(end + 6) || count !== u16(end + 8) || centralEnd > end)
    throw new Error('分割 ZIP または ZIP64 には対応していません。');
  let total = 0;
  const entries = new Map();
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > centralEnd || u32(cursor) !== 0x02014b50) throw new Error('ZIP の目録が壊れています。');
    const flags = u16(cursor + 8);
    const method = u16(cursor + 10);
    const checksum = u32(cursor + 16);
    const compressed = u32(cursor + 20);
    const size = u32(cursor + 24);
    const nameLength = u16(cursor + 28);
    const start = u32(cursor + 42);
    const nameStart = cursor + 46;
    cursor = nameStart + nameLength + u16(cursor + 30) + u16(cursor + 32);
    if (cursor > centralEnd || start + 30 > centralEnd || u32(start) !== 0x04034b50 || flags & 1)
      throw new Error('暗号化された項目、または壊れた ZIP 項目があります。');
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    const dataStart = start + 30 + u16(start + 26) + u16(start + 28);
    if (dataStart + compressed > centralEnd || entries.has(name) || (total += size) > MAX_BYTES)
      throw new Error('ZIP 項目が重複しているか、展開サイズの上限を超えています。');
    const packed = bytes.subarray(dataStart, dataStart + compressed);
    if (method !== 0 && method !== 8) throw new Error('未対応の ZIP 圧縮形式です。');
    const data = method === 8 ? await inflate(packed, size) : packed;
    if (data.length !== size || crc32(data) !== checksum) throw new Error(`ZIP 項目が壊れています：${name}`);
    entries.set(name, data);
  }
  return entries;
}

function header(length, signature) {
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, signature, true);
  return {bytes, u16: (offset, value) => view.setUint16(offset, value, true),
    u32: (offset, value) => view.setUint32(offset, value, true)};
}

export function writeZip(entries) {
  if (entries.size >= 65535) throw new Error('ZIP に保存できる項目数を超えています。');
  const files = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [name, data] of entries) {
    const filename = encoder.encode(name);
    const crc = crc32(data);
    if (filename.length > 65535 || offset + data.length > MAX_BYTES) throw new Error('ZIP の保存サイズの上限を超えています。');
    const local = header(30, 0x04034b50);
    local.u16(4, 20); local.u16(6, 0x0800); local.u16(12, 33);
    local.u32(14, crc); local.u32(18, data.length); local.u32(22, data.length); local.u16(26, filename.length);
    const central = header(46, 0x02014b50);
    central.u16(4, 20); central.u16(6, 20); central.u16(8, 0x0800); central.u16(14, 33);
    central.u32(16, crc); central.u32(20, data.length); central.u32(24, data.length);
    central.u16(28, filename.length); central.u32(42, offset);
    files.push(local.bytes, filename, data);
    directory.push(central.bytes, filename);
    directorySize += central.bytes.length + filename.length;
    offset += local.bytes.length + filename.length + data.length;
  }
  const end = header(22, 0x06054b50);
  end.u16(8, entries.size); end.u16(10, entries.size);
  end.u32(12, directorySize); end.u32(16, offset);
  if (offset + directorySize + end.bytes.length > MAX_BYTES) throw new Error('ZIP の保存サイズの上限を超えています。');
  return new Blob([...files, ...directory, end.bytes], {type: 'application/zip'});
}

export async function readSb3(buffer) {
  const entries = await readZip(buffer);
  if (!entries.has('project.json')) throw new Error('ZIP に project.json がありません。');
  const project = JSON.parse(decoder.decode(entries.get('project.json')));
  entries.delete('project.json');
  return {project, assets: entries};
}

export function writeSb3(project, assets) {
  const entries = new Map(assets);
  for (const target of project.targets) {
    for (const asset of [...(target.costumes ?? []), ...(target.sounds ?? [])]) {
      const name = asset.md5ext ?? `${asset.assetId}.${asset.dataFormat}`;
      if (!entries.has(name)) throw new Error(`素材「${name}」が見つかりません。元の .sb3 を開いてからテキストを読み込んでください。`);
    }
  }
  entries.set('project.json', encoder.encode(JSON.stringify(project)));
  return writeZip(entries);
}
