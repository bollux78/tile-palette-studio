// MDread Studio: per-map inventory (textures, flats, sector lights, sprites).
// Each map gets its own palette; assets that never appear in the map
// (weapons, HUD, fonts, static screens) stay out of the palette search.
(function (root) {
  'use strict';
  const MAP_LUMPS = ['THINGS', 'LINEDEFS', 'SIDEDEFS', 'VERTEXES', 'SEGS', 'SSECTORS', 'NODES', 'SECTORS'];
  const nm = (a, o) => { let s = ''; for (let i = 0; i < 8 && a[o + i]; i++) s += String.fromCharCode(a[o + i]); return s.toUpperCase(); };

  // Thing type -> sprite prefixes (incl. projectiles/effects the thing spawns).
  const DOOM = {
    3004: 'POSS', 9: 'SPOS', 65: 'CPOS', 3001: 'TROO BAL1', 3002: 'SARG', 58: 'SARG', 3006: 'SKUL',
    3005: 'HEAD BAL2', 3003: 'BOSS BAL7', 69: 'BOS2 BAL7', 16: 'CYBR MISL', 7: 'SPID', 64: 'VILE FIRE',
    66: 'SKEL FATB', 67: 'FATT MANF', 68: 'BSPI APLS APBX', 71: 'PAIN SKUL', 84: 'SSWV', 72: 'KEEN',
    2011: 'STIM', 2012: 'MEDI', 2014: 'BON1', 2015: 'BON2', 2018: 'ARM1', 2019: 'ARM2', 2013: 'SOUL',
    2022: 'PINV', 2023: 'PSTR', 2024: 'PINS', 2025: 'SUIT', 2026: 'PMAP', 2045: 'PVIS', 83: 'MEGA',
    5: 'BKEY', 6: 'YKEY', 13: 'RKEY', 40: 'BSKU', 39: 'YSKU', 38: 'RSKU',
    2007: 'CLIP', 2048: 'AMMO', 2008: 'SHEL', 2049: 'SBOX', 2010: 'ROCK', 2046: 'BROK', 2047: 'CELL',
    17: 'CELP', 8: 'BPAK', 2001: 'SHOT', 82: 'SGN2', 2002: 'MGUN', 2003: 'LAUN MISL', 2004: 'PLAS PLSS PLSE',
    2006: 'BFUG BFS1 BFE1 BFE2', 2005: 'CSAW', 2035: 'BAR1 BEXP', 2028: 'COLU', 48: 'ELEC',
    30: 'COL1', 31: 'COL2', 32: 'COL3', 33: 'COL4', 36: 'COL5', 37: 'COL6', 34: 'CAND', 35: 'CBRA',
    41: 'CEYE', 42: 'FSKU', 43: 'TRE1', 54: 'TRE2', 44: 'TBLU', 45: 'TGRN', 46: 'TRED', 55: 'SMBT',
    56: 'SMGT', 57: 'SMRT', 47: 'SMIT', 70: 'FCAN', 85: 'TLMP', 86: 'TLP2',
    10: 'PLAY', 12: 'PLAY', 15: 'PLAY', 18: 'POSS', 19: 'SPOS', 20: 'TROO', 21: 'SARG', 22: 'HEAD', 23: 'SKUL',
    24: 'POL5', 25: 'POL1', 26: 'POL6', 27: 'POL4', 28: 'POL2', 29: 'POL3',
    49: 'GOR1', 50: 'GOR2', 51: 'GOR3', 52: 'GOR4', 53: 'GOR5', 59: 'GOR2', 60: 'GOR4', 61: 'GOR3', 62: 'GOR5', 63: 'GOR1',
    73: 'HDB1', 74: 'HDB2', 75: 'HDB3', 76: 'HDB4', 77: 'HDB5', 78: 'HDB6', 79: 'POB1', 80: 'POB2', 81: 'BRS1'
  };
  const DOOM_ALWAYS = 'PUFF BLUD TFOG IFOG';
  const HERETIC = {
    66: 'IMPX', 5: 'IMPX FX10', 68: 'MUMM', 69: 'MUMM FX15', 45: 'MUMM', 46: 'MUMM FX15',
    64: 'KNIG SPAX', 65: 'KNIG SPAX RAXE', 70: 'BEAS FRB1', 90: 'CLNK', 6: 'HEAD FX05 FX06 FX07',
    9: 'MNTR FX12 FX13', 7: 'SRCR FX14', 92: 'SNKE SNFX', 15: 'WZRD FX11',
    81: 'PTN1', 82: 'PTN2', 8: 'BAGH', 85: 'SHLD', 31: 'SHD2', 30: 'EGGC', 33: 'TRCH', 34: 'FBMB',
    35: 'SPMP', 32: 'SPHL', 36: 'ATLP', 83: 'SOAR', 84: 'INVU', 75: 'INVS', 86: 'PWBK',
    73: 'AKYY', 79: 'BKYY', 80: 'CKYY', 10: 'AMG1', 12: 'AMG2', 13: 'AMM1', 16: 'AMM2', 18: 'AMC1',
    19: 'AMC2', 20: 'AMS1', 21: 'AMS2', 22: 'AMP1', 23: 'AMP2', 54: 'AMB1', 55: 'AMB2',
    2001: 'WBOW', 2002: 'WMCE', 2003: 'WPHX', 2004: 'WSKL', 2005: 'WGNT', 53: 'WBLS', 2035: 'PPOD'
  };
  // Wolfenstein 3D e Rise of the Triad, já convertidos (jogos.js): monstros que não são os do Doom.
  const WOLF = { ...DOOM, 9: 'CPOS', 58: 'SKEL', 71: 'PAIN', 3005: 'FATT', 3003: 'BOSS MISL', 16: 'CYBR' };
  const HERETIC_ALWAYS = 'PUF2 BLOD TELE';

  function isMapMarker(dir, i) {
    return i + 4 < dir.length && dir[i + 1].k === 'THINGS' && dir[i + 2].k === 'LINEDEFS' && dir[i + 3].k === 'SIDEDEFS';
  }
  function list(w) {
    const out = [];
    for (let i = 0; i < w.dir.length; i++) if (isMapMarker(w.dir, i)) out.push(w.dir[i].k);
    return out;
  }
  function lumps(w, map) {
    const i = w.dir.findIndex((e, j) => e.k === map && isMapMarker(w.dir, j));
    if (i < 0) throw new Error('Mapa ausente: ' + map);
    const r = {};
    for (let j = i + 1; j < Math.min(w.dir.length, i + 12); j++) { if (!MAP_LUMPS.includes(w.dir[j].k) && !['REJECT', 'BLOCKMAP', 'BEHAVIOR'].includes(w.dir[j].k)) break; r[w.dir[j].k] = w.dir[j].bytes; }
    if (r.BEHAVIOR) throw new Error('Formato Hexen não suportado: ' + map);
    return r;
  }
  function isHeretic(w) { return w.lumps.has('IMPXA1') || w.lumps.has('E1M1') && w.lumps.has('MUMMA1'); }

  function isWolf(w) { return w.defs.has('SW1ELEV') || w.defs.has('SW1ROTT'); }

  // Returns {walls:[[name,light]], flats:[[name,light]], spritePrefixes:Set, unknownThings:[type], lights:[...]}
  function inventory(w, map) {
    const L = lumps(w, map), dv = a => new DataView(a.buffer, a.byteOffset, a.byteLength);
    const sec = L.SECTORS, sd = L.SIDEDEFS, th = L.THINGS;
    const sectors = [];
    for (let o = 0; o + 26 <= sec.length; o += 26) sectors.push({ floor: nm(sec, o + 4), ceil: nm(sec, o + 12), light: Math.max(0, Math.min(255, dv(sec).getInt16(o + 20, true))) });
    const walls = new Set(), flats = new Set(), lights = new Set();
    const okTex = n => n && n !== '-' && w.defs.has(n) && !/^SKY\d+$/.test(n);
    for (let o = 0; o + 30 <= sd.length; o += 30) {
      const s = sectors[dv(sd).getUint16(o + 28, true)]; if (!s) continue;
      for (const t of [nm(sd, o + 4), nm(sd, o + 12), nm(sd, o + 20)]) if (okTex(t)) walls.add(t + '\0' + s.light);
    }
    for (const s of sectors) {
      lights.add(s.light);
      for (const f of [s.floor, s.ceil]) if (w.flats.has(f) && f !== 'F_SKY1') flats.add(f + '\0' + s.light);
    }
    const heretic = isHeretic(w), table = heretic ? HERETIC : isWolf(w) ? WOLF : DOOM;
    const prefixes = new Set((heretic ? HERETIC_ALWAYS : DOOM_ALWAYS).split(' ')), unknown = new Set();
    for (let o = 0; o + 10 <= th.length; o += 10) {
      const t = dv(th).getUint16(o + 6, true), flags = dv(th).getUint16(o + 8, true);
      if (flags & 16) continue; // multiplayer only
      if (table[t]) for (const p of table[t].split(' ')) prefixes.add(p);
      else if (t > 4 && t !== 11 && !(t >= 1 && t <= 4) && t !== 14) unknown.add(t);
    }
    const pairs = s => [...s].map(k => { const [n, l] = k.split('\0'); return [n, +l]; }).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
    return { walls: pairs(walls), flats: pairs(flats), spritePrefixes: prefixes, unknownThings: [...unknown].sort((a, b) => a - b), lights: [...lights].sort((a, b) => a - b), heretic };
  }
  function sprites(w, inv) { return w.sprites.filter(n => inv.spritePrefixes.has(n.slice(0, 4))); }

  const api = { list, inventory, sprites, DOOM, HERETIC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MDreadMaps = api;
})(this);
