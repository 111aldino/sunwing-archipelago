// Sunwing Archipelago — world geography: terrain height, biomes, landmarks, rings.
// Coordinates: x = east, y = up, z = north. All metres. Fully deterministic.
(function () {
  'use strict';
  var S = window.SKY = window.SKY || {};

  function hash2(a, b) {
    var n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  S.clamp = clamp; S.lerp = lerp; S.smooth = smooth; S.hash2 = hash2;

  // Snow peaks ringing the valley to the east and north.
  var PEAKS = [
    [2300, 300, 430, 900], [2600, 1300, 520, 1050], [2100, 2200, 460, 900],
    [900, 2900, 480, 1000], [-300, 3100, 420, 950], [-1500, 2600, 380, 900],
    [2900, -700, 400, 950], [2500, -1800, 360, 900], [-2100, 1500, 300, 800]
  ];
  // The runway: a north-south strip west of the start, final approach heads south.
  var RUNWAY = { x: -650, z0: -260, z1: 540, width: 64, heading: 180 };
  S.RUNWAY = RUNWAY;

  function coastX(z) { return -1050 + 320 * Math.sin(z / 1500) + 120 * Math.sin(z / 620); }
  function riverX(z) { return 260 + 520 * Math.sin(z / 980 + 0.6); }
  S.coastX = coastX; S.riverX = riverX;

  function terrainHeight(x, z) {
    var h = 14
      + 10 * Math.sin(x / 700) * Math.cos(z / 820)
      + 7 * Math.sin((x + z) / 430)
      + 4 * Math.sin(x / 190) * Math.sin(z / 230);
    // Sea floor drops away west of the curving coast.
    var coast = coastX(z);
    if (x < coast) h = lerp(h, -26, smooth(coast, coast - 520, x));
    // River channel carved through the fields.
    var rd = Math.abs(x - riverX(z));
    if (rd < 130 && x > coast + 80) h = lerp(-3, h, smooth(34, 130, rd));
    // Mountain massifs.
    for (var i = 0; i < PEAKS.length; i++) {
      var p = PEAKS[i], dx = x - p[0], dz = z - p[1];
      var d2 = (dx * dx + dz * dz) / (p[3] * p[3]);
      if (d2 < 4) h += p[2] * Math.exp(-d2 * 1.6);
    }
    // Gentle eastern foothills so the valley wall reads before the peaks.
    h += 90 * smooth(1500, 2600, x) + 70 * smooth(2100, 3100, z);
    // Flatten the airfield pad and the town shelf.
    var padD = Math.max(Math.abs(x - RUNWAY.x) - 150, Math.abs(z - 140) - 560, 0);
    h = lerp(16, h, smooth(0, 340, padD));
    var townD = Math.hypot(x - 780, z + 720);
    h = lerp(20, h, smooth(240, 620, townD));
    return h;
  }
  S.terrainHeight = terrainHeight;

  var FIELD = ['#79b84a', '#8fca55', '#c9d45e', '#e3c95c', '#67a843', '#a8cf62', '#d9b84f', '#5f9e46'];
  var GRASS = ['#6db356', '#63a94e', '#77bc5c', '#5da149'];

  // Biome colour for one terrain quad, shaded by height and a stable dither.
  function groundColour(x, z, h) {
    var coast = coastX(z);
    if (h < 1.5 && x < coast + 30) {
      var wave = hash2(Math.floor(x / 90), Math.floor(z / 90));
      return wave > 0.72 ? '#2e9bc6' : wave > 0.4 ? '#2387b8' : '#1b74a8';
    }
    if (Math.abs(x - riverX(z)) < 40 && x > coast + 60 && h < 12) return '#2b93c4';
    if (x < coast + 95 && h < 20) return '#ecd9a0'; // beach
    if (h > 300) return '#ffffff';                  // snow
    if (h > 215) return '#cfd6dd';                  // pale rock
    if (h > 130) return '#8b93a0';                  // rock
    if (h > 82) return '#6f8f5e';                   // alpine meadow
    // Town shelf: warm streets and roofs seen from above.
    if (Math.hypot(x - 780, z + 720) < 330) {
      var tb = hash2(Math.floor(x / 72), Math.floor(z / 72));
      return tb > 0.66 ? '#c9b18c' : tb > 0.36 ? '#b7a58e' : '#9aa08f';
    }
    // Patchwork farm fields across the valley floor.
    if (x > coast + 130 && x < 1250 && z > -1900 && z < 1650 && h < 74) {
      var cell = hash2(Math.floor(x / 300), Math.floor(z / 300));
      if (cell > 0.16) return FIELD[Math.floor(cell * 997) % FIELD.length];
    }
    // Forest belts.
    var forest = Math.sin(x / 520 + 2.1) * Math.cos(z / 610 - 0.7) + hash2(Math.floor(x / 180), Math.floor(z / 180)) * 0.55;
    if (forest > 0.86) return '#3e7d3a';
    if (forest > 0.68) return '#4c8f42';
    return GRASS[Math.floor(hash2(Math.floor(x / 140), Math.floor(z / 140)) * 997) % GRASS.length];
  }
  S.groundColour = groundColour;

  // ---- Deterministic scenery: trees, town, lighthouse, boats, turbines, clouds.
  function buildScenery() {
    var items = [], i, x, z, h, tries = 0;
    while (items.length < 620 && tries < 6000) { // pine forest
      tries++;
      x = -1500 + hash2(tries, 11) * 4300; z = -2400 + hash2(tries, 23) * 5200;
      h = terrainHeight(x, z);
      if (h < 6 || h > 190) continue;
      if (Math.abs(x - RUNWAY.x) < 190 && z > -520 && z < 820) continue;
      if (Math.hypot(x - 780, z + 720) < 360) continue;
      if (Math.abs(x - riverX(z)) < 70) continue;
      var belt = Math.sin(x / 520 + 2.1) * Math.cos(z / 610 - 0.7);
      if (belt < 0.25 && hash2(tries, 37) > 0.24) continue;
      items.push({ kind: 'tree', x: x, z: z, y: h, s: 0.8 + hash2(tries, 41) * 0.9, v: hash2(tries, 43) });
    }
    for (i = 0; i < 120; i++) { // town of Port Saffron: houses and a few towers
      var a = hash2(i, 51) * Math.PI * 2, r = 40 + hash2(i, 53) * 285;
      x = 780 + Math.cos(a) * r; z = -720 + Math.sin(a) * r * 0.82;
      var tall = r < 120 && hash2(i, 59) > 0.55;
      items.push({
        kind: 'house', x: x, z: z, y: terrainHeight(x, z),
        w: tall ? 30 : 20 + hash2(i, 61) * 16, d: tall ? 30 : 18 + hash2(i, 67) * 14,
        hgt: tall ? 62 + hash2(i, 71) * 70 : 13 + hash2(i, 73) * 15,
        rot: Math.floor(hash2(i, 79) * 4) * Math.PI / 2 + (hash2(i, 83) - 0.5) * 0.24,
        v: hash2(i, 89)
      });
    }
    for (i = 0; i < 16; i++) { // farm barns and silos near the fields
      x = -350 + hash2(i, 97) * 1350; z = -1500 + hash2(i, 101) * 2800;
      if (Math.abs(x - RUNWAY.x) < 220) continue;
      items.push({ kind: 'house', x: x, z: z, y: terrainHeight(x, z), w: 30, d: 20, hgt: 15, rot: hash2(i, 103) * 3, v: 0.12 });
    }
    items.push({ kind: 'lighthouse', x: coastX(420) + 30, z: 420, y: 8, s: 1 });
    items.push({ kind: 'tower', x: RUNWAY.x + 150, z: 60, y: 16, s: 1 }); // control tower
    items.push({ kind: 'hangar', x: RUNWAY.x + 185, z: -140, y: 16, s: 1 });
    items.push({ kind: 'hangar', x: RUNWAY.x + 185, z: 300, y: 16, s: 0.85 });
    for (i = 0; i < 7; i++) { // wind turbines on the eastern ridge
      x = 1520 + i * 130; z = -900 + i * 330;
      items.push({ kind: 'turbine', x: x, z: z, y: terrainHeight(x, z), s: 1, v: i * 0.9 });
    }
    for (i = 0; i < 9; i++) { // sailboats on the bay
      z = -1700 + i * 430; x = coastX(z) - 260 - hash2(i, 107) * 620;
      items.push({ kind: 'boat', x: x, z: z, y: 0, s: 0.9 + hash2(i, 109) * 0.7, v: hash2(i, 113) });
    }
    var clouds = [];
    for (i = 0; i < 70; i++) {
      clouds.push({
        x: -3200 + hash2(i, 127) * 6800, z: -3200 + hash2(i, 131) * 6800,
        y: 520 + hash2(i, 137) * 300, s: 90 + hash2(i, 139) * 190, v: hash2(i, 149)
      });
    }
    return { items: items, clouds: clouds };
  }
  S.scenery = buildScenery();

  // Mission rings: a scenic circuit — valley, town, river bend, coast, then home.
  S.RINGS = [
    { x: 0, y: 225, z: -430, r: 58, label: 'Valley Gate' },
    { x: 620, y: 300, z: 180, r: 56, label: 'Saffron Turn' },
    { x: 1180, y: 390, z: 980, r: 56, label: 'River Bend' },
    { x: 300, y: 340, z: 1720, r: 58, label: 'North Meadow' },
    { x: -720, y: 285, z: 1420, r: 58, label: 'Coast Swing' },
    { x: RUNWAY.x, y: 205, z: 880, r: 54, label: 'Final Approach' }
  ];
})();
