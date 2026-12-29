'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

// Empire PFH0. Read only the matching fragments, even in the large patch archives.
function unpack(file, wanted = () => true) {
  const fd = fs.openSync(file, 'r');
  function read(pos, size) {
    const data = Buffer.alloc(size);
    assert.equal(fs.readSync(fd, data, 0, size, pos), size, file);
    return data;
  }
  try {
    const h = read(0, 24);
    assert.equal(h.toString('ascii', 0, 4), 'PFH0');
    const start = 24 + h.readUInt32LE(12);
    const index = read(start, h.readUInt32LE(20));
    let p = 0, offset = start + index.length;
    const files = new Map();
    for (let i = 0; i < h.readUInt32LE(16); i++) {
      const size = index.readUInt32LE(p);
      const end = index.indexOf(0, p + 4);
      assert.ok(end > p + 4);
      const name = index.toString('utf8', p + 4, end);
      if (wanted(name)) {
        assert.ok(!files.has(name), name);
        files.set(name, read(offset, size));
      }
      p = end + 1;
      offset += size;
    }
    assert.equal(p, index.length);
    assert.equal(offset, fs.fstatSync(fd).size);
    return files;
  } finally { fs.closeSync(fd); }
}

const types = {b: ['UInt8',1], h: ['UInt16LE',2], i: ['Int32LE',4], f: ['FloatLE',4]};
function number(type, value) {
  const [method, size] = types[type];
  const b = Buffer.alloc(size);
  b['write' + method](value);
  return b;
}
const int = n => number('i', n);
function pack(files) {
  const index = Buffer.concat([...files].flatMap(([name,data]) => [int(data.length), Buffer.from(name+'\0')]));
  return Buffer.concat([Buffer.from('PFH0'), int(3), int(0), int(0), int(files.size),
    int(index.length), index, ...files.values()]);
}

// Field order from the installed PFM DBFileTypes files. ? is a flagged string.
const schemas = {
  warscape_naval_lod: [0,'ssis'],
  units: [3, 'ssssiiiiiibssss?isbbbibi'],
  unit_stats_naval: [2, 'siii????????ss???iiiiisfffifiiiifffiii'+'f'.repeat(22)+'b'+'iif'.repeat(18)+'bbbsi'],
  factions: [2, 'sissssss?bbbss??'+'f'.repeat(18)+'s?fff?sbbss'],
  units_to_exclusive_faction_permissions: [0,'ssb'],
  units_to_groupings_military_permissions: [0,'ss'],
  unit_required_technology_junctions: [0,'ss'],
  building_units_allowed: [0,'ssib'],
  gun_types: [0, 'ssssssss'],
  gun_type_to_projectiles: [0,'sss'],
  projectiles: [0,'ssss???si?siiiffff???hfii?ffss???'],
  loc: [1, 'ssb']
};
function header(key) {
  const [version] = schemas[key];
  if (key === 'loc') return Buffer.from('fffe4c4f430001000000','hex');
  return version ? Buffer.concat([Buffer.from('fcfdfeff','hex'),int(version),Buffer.of(1)]) : Buffer.of(1);
}
function decode(key, buf) {
  const prefix = header(key);
  assert.ok(buf.subarray(0,prefix.length).equals(prefix), 'Unexpected schema for '+key);
  let p = prefix.length;
  function read(type) {
    if (type === '?') return read('b') ? read('s') : null;
    if (type === 's') {
      const size = read('h') * 2;
      p += size;
      assert.ok(p <= buf.length, key);
      return buf.toString('utf16le',p-size,p);
    }
    const [method,size] = types[type];
    const value = buf['read'+method](p);
    assert.ok(Number.isFinite(value) && (type !== 'b' || value < 2), key+' @ '+p);
    p += size;
    return value;
  }
  const count = read('i');
  assert.ok(count >= 0 && count <= buf.length);
  const rows = Array.from({length: count}, () => Array.from(schemas[key][1], read));
  assert.equal(p,buf.length,key);
  return rows;
}
function encode(key, rows) {
  const chunks = [header(key), int(rows.length)];
  const fmt = schemas[key][1];
  for (const row of rows) {
    assert.equal(row.length, fmt.length);
    for (let i=0; i<fmt.length; i++) {
      const type = fmt[i], value = row[i];
      if (type === '?') {
        chunks.push(Buffer.of(value === null ? 0 : 1));
        if (value === null) continue;
      }
      if (type === '?' || type === 's') {
        chunks.push(number('h',value.length),Buffer.from(value,'utf16le'));
      } else chunks.push(number(type,value));
    }
  }
  return Buffer.concat(chunks);
}
module.exports = {pack, unpack, decode, encode};
