// Sunwing Archipelago — software 3D renderer on Canvas 2D: projected terrain
// mesh, painter-sorted scenery, a polygon Sunwing aircraft, rings and runway.
(function () {
  'use strict';
  var S = window.SKY;
  var clamp = S.clamp, lerp = S.lerp;

  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp(((n >> 16) & 255) * f, 0, 255), g = clamp(((n >> 8) & 255) * f, 0, 255), b = clamp((n & 255) * f, 0, 255);
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  function fogMix(hex, t) { // blend toward warm horizon haze
    var n = parseInt(hex.slice(1), 16);
    var r = lerp((n >> 16) & 255, 196, t), g = lerp((n >> 8) & 255, 224, t), b = lerp(n & 255, 238, t);
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  S.shade = shade;

  function makeCamera(state) {
    var p = state.plane, mode = state.camera;
    var b = S.basis(p.heading, p.pitch, p.roll);
    var pos, look;
    if (mode === 'cockpit') {
      pos = { x: p.x + b.fwd.x * 4 + b.up.x * 2.2, y: p.y + b.fwd.y * 4 + b.up.y * 2.2, z: p.z + b.fwd.z * 4 + b.up.z * 2.2 };
      return { pos: pos, right: b.right, up: b.up, fwd: b.fwd };
    }
    if (mode === 'tower') {
      pos = { x: S.RUNWAY.x + 150, y: 86, z: 60 };
      var dx = p.x - pos.x, dy = p.y - pos.y, dz = p.z - pos.z;
      var len = Math.hypot(dx, dy, dz) || 1;
      var fwd = { x: dx / len, y: dy / len, z: dz / len };
      var right = norm(cross({ x: 0, y: 1, z: 0 }, fwd));
      return { pos: pos, right: right, up: cross(fwd, right), fwd: fwd };
    }
    // Chase: behind and slightly above, easing toward the plane's attitude.
    var back = 47, up = 8;
    pos = {
      x: p.x - b.fwd.x * back + b.up.x * up,
      y: p.y - b.fwd.y * back + b.up.y * up,
      z: p.z - b.fwd.z * back + b.up.z * up
    };
    var groundY = S.terrainHeight(pos.x, pos.z) + 7;
    if (pos.y < groundY) pos.y = groundY;
    look = { x: p.x + b.fwd.x * 110, y: p.y + b.fwd.y * 110 + 9, z: p.z + b.fwd.z * 110 };
    var lx = look.x - pos.x, ly = look.y - pos.y, lz = look.z - pos.z;
    var ll = Math.hypot(lx, ly, lz) || 1;
    var f2 = { x: lx / ll, y: ly / ll, z: lz / ll };
    // Keep some of the plane's roll so banking tilts the horizon.
    var r0 = norm(cross({ x: 0, y: 1, z: 0 }, f2));
    var u0 = cross(f2, r0);
    var cr = Math.cos(p.roll * 0.55), sr = Math.sin(p.roll * 0.55);
    return {
      pos: pos, fwd: f2,
      right: { x: r0.x * cr + u0.x * sr, y: r0.y * cr + u0.y * sr, z: r0.z * cr + u0.z * sr },
      up: { x: u0.x * cr - r0.x * sr, y: u0.y * cr - r0.y * sr, z: u0.z * cr - r0.z * sr }
    };
  }
  function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
  function norm(a) { var l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; }

  function Projector(cam, w, h) {
    this.cam = cam; this.w = w; this.h = h; this.focal = h * 1.02;
  }
  Projector.prototype.camSpace = function (pt) {
    var dx = pt.x - this.cam.pos.x, dy = pt.y - this.cam.pos.y, dz = pt.z - this.cam.pos.z;
    var c = this.cam;
    return {
      x: dx * c.right.x + dy * c.right.y + dz * c.right.z,
      y: dx * c.up.x + dy * c.up.y + dz * c.up.z,
      z: dx * c.fwd.x + dy * c.fwd.y + dz * c.fwd.z
    };
  };
  Projector.prototype.toScreen = function (cs) {
    return { x: this.w / 2 + cs.x / cs.z * this.focal, y: this.h / 2 - cs.y / cs.z * this.focal, z: cs.z };
  };
  Projector.prototype.project = function (pt) {
    var cs = this.camSpace(pt);
    if (cs.z < 1.5) return null;
    return this.toScreen(cs);
  };

  // Clip a camera-space polygon against the near plane (z >= 2).
  function clipNear(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var ain = a.z >= 2, bin = b.z >= 2;
      if (ain) out.push(a);
      if (ain !== bin) {
        var t = (2 - a.z) / (b.z - a.z);
        out.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: 2 });
      }
    }
    return out;
  }

  function DrawList(proj) { this.proj = proj; this.items = []; }
  DrawList.prototype.poly = function (worldPts, colour, alpha) {
    var cs = worldPts.map(function (p) { return this.proj.camSpace(p); }, this);
    var clipped = clipNear(cs);
    if (clipped.length < 3) return;
    var depth = 0; clipped.forEach(function (p) { depth += p.z; });
    depth /= clipped.length;
    if (depth > 5200) return;
    var scr = clipped.map(function (p) { return this.proj.toScreen(p); }, this);
    this.items.push({ kind: 'poly', pts: scr, colour: colour, alpha: alpha == null ? 1 : alpha, depth: depth });
  };
  DrawList.prototype.line = function (a, b, colour, width, alpha) {
    var ca = this.proj.camSpace(a), cb = this.proj.camSpace(b);
    if (ca.z < 2 && cb.z < 2) return;
    if (ca.z < 2 || cb.z < 2) {
      var t = (2 - ca.z) / (cb.z - ca.z);
      var mid = { x: lerp(ca.x, cb.x, t), y: lerp(ca.y, cb.y, t), z: 2 };
      if (ca.z < 2) ca = mid; else cb = mid;
    }
    this.items.push({
      kind: 'line', a: this.proj.toScreen(ca), b: this.proj.toScreen(cb),
      colour: colour, width: width, alpha: alpha == null ? 1 : alpha,
      depth: (ca.z + cb.z) / 2
    });
  };
  DrawList.prototype.glow = function (pt, radiusM, colour, alpha) {
    var s = this.proj.project(pt);
    if (!s || s.z > 5200) return;
    this.items.push({ kind: 'glow', x: s.x, y: s.y, r: Math.max(1.5, radiusM / s.z * this.proj.focal), colour: colour, alpha: alpha, depth: s.z });
  };
  DrawList.prototype.flush = function (ctx) {
    this.items.sort(function (a, b) { return b.depth - a.depth; });
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      ctx.globalAlpha = it.alpha;
      if (it.kind === 'poly') {
        ctx.beginPath();
        ctx.moveTo(it.pts[0].x, it.pts[0].y);
        for (var j = 1; j < it.pts.length; j++) ctx.lineTo(it.pts[j].x, it.pts[j].y);
        ctx.closePath(); ctx.fillStyle = it.colour; ctx.fill();
      } else if (it.kind === 'line') {
        ctx.beginPath(); ctx.moveTo(it.a.x, it.a.y); ctx.lineTo(it.b.x, it.b.y);
        ctx.strokeStyle = it.colour; ctx.lineWidth = it.width; ctx.lineCap = 'round'; ctx.stroke();
      } else {
        var g = ctx.createRadialGradient(it.x, it.y, 0, it.x, it.y, it.r);
        g.addColorStop(0, it.colour); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };

  function box(dl, cx, cy, cz, w, h, d, rot, colours) {
    var cs = Math.cos(rot || 0), sn = Math.sin(rot || 0);
    function corner(lx, ly, lz) {
      return { x: cx + lx * cs + lz * sn, y: cy + ly, z: cz - lx * sn + lz * cs };
    }
    var hw = w / 2, hd = d / 2;
    var v = [
      corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, 0, hd), corner(-hw, 0, hd),
      corner(-hw, h, -hd), corner(hw, h, -hd), corner(hw, h, hd), corner(-hw, h, hd)
    ];
    dl.poly([v[4], v[5], v[6], v[7]], colours[0]);           // roof
    dl.poly([v[0], v[1], v[5], v[4]], colours[1]);           // south
    dl.poly([v[1], v[2], v[6], v[5]], colours[2]);           // east
    dl.poly([v[2], v[3], v[7], v[6]], colours[1]);           // north
    dl.poly([v[3], v[0], v[4], v[7]], colours[2]);           // west
  }

  function drawTerrain(dl, camPos) {
    var cell = 105, radius = 2350;
    var gx0 = Math.floor((camPos.x - radius) / cell), gx1 = Math.ceil((camPos.x + radius) / cell);
    var gz0 = Math.floor((camPos.z - radius) / cell), gz1 = Math.ceil((camPos.z + radius) / cell);
    var heights = {};
    function H(gx, gz) {
      var k = gx + ',' + gz;
      if (heights[k] == null) heights[k] = S.terrainHeight(gx * cell, gz * cell);
      return heights[k];
    }
    for (var gz = gz0; gz < gz1; gz++) {
      for (var gx = gx0; gx < gx1; gx++) {
        var x = gx * cell, z = gz * cell;
        var cx = x + cell / 2, cz = z + cell / 2;
        var dist = Math.hypot(cx - camPos.x, cz - camPos.z);
        if (dist > radius + cell) continue;
        var h00 = H(gx, gz), h10 = H(gx + 1, gz), h11 = H(gx + 1, gz + 1), h01 = H(gx, gz + 1);
        var hAvg = (h00 + h10 + h11 + h01) / 4;
        var slope = clamp(1 + ((h10 + h11) - (h00 + h01)) / 260, 0.72, 1.22);
        var base = S.groundColour(cx, cz, hAvg);
        var fog = clamp((dist - 950) / 1900, 0, 0.82);
        var colour = fog > 0.02 ? fogMix(shadeHex(base, slope), fog) : shade(base, slope);
        dl.poly([
          { x: x, y: h00, z: z }, { x: x + cell, y: h10, z: z },
          { x: x + cell, y: h11, z: z + cell }, { x: x, y: h01, z: z + cell }
        ], colour);
      }
    }
  }
  function shadeHex(hex, f) { // shade() returns rgb(); fogMix needs hex — convert back
    var n = parseInt(hex.slice(1), 16);
    function c(v) { var s = clamp(Math.round(v * f), 0, 255).toString(16); return s.length < 2 ? '0' + s : s; }
    return '#' + c((n >> 16) & 255) + c((n >> 8) & 255) + c(n & 255);
  }

  function drawRunway(dl, state) {
    var R = S.RUNWAY, y = 16.6, hw = R.width / 2;
    dl.poly([
      { x: R.x - hw - 26, y: y - 0.4, z: R.z0 - 40 }, { x: R.x + hw + 26, y: y - 0.4, z: R.z0 - 40 },
      { x: R.x + hw + 26, y: y - 0.4, z: R.z1 + 40 }, { x: R.x - hw - 26, y: y - 0.4, z: R.z1 + 40 }
    ], '#7d8a72');
    dl.poly([
      { x: R.x - hw, y: y, z: R.z0 }, { x: R.x + hw, y: y, z: R.z0 },
      { x: R.x + hw, y: y, z: R.z1 }, { x: R.x - hw, y: y, z: R.z1 }
    ], '#3c4148');
    // Edge stripes, centreline dashes, threshold piano keys, big 18 numerals zone.
    dl.line({ x: R.x - hw + 2, y: y + 0.2, z: R.z0 }, { x: R.x - hw + 2, y: y + 0.2, z: R.z1 }, '#f5f2e6', 3);
    dl.line({ x: R.x + hw - 2, y: y + 0.2, z: R.z0 }, { x: R.x + hw - 2, y: y + 0.2, z: R.z1 }, '#f5f2e6', 3);
    for (var z = R.z0 + 70; z < R.z1 - 50; z += 78) {
      dl.poly([
        { x: R.x - 2.4, y: y + 0.25, z: z }, { x: R.x + 2.4, y: y + 0.25, z: z },
        { x: R.x + 2.4, y: y + 0.25, z: z + 38 }, { x: R.x - 2.4, y: y + 0.25, z: z + 38 }
      ], '#ffffff');
    }
    [-1, 1].forEach(function (end) {
      var ze = end < 0 ? R.z0 + 8 : R.z1 - 46;
      for (var i = -3; i <= 3; i++) {
        dl.poly([
          { x: R.x + i * 8 - 2.6, y: y + 0.25, z: ze }, { x: R.x + i * 8 + 2.6, y: y + 0.25, z: ze },
          { x: R.x + i * 8 + 2.6, y: y + 0.25, z: ze + 38 }, { x: R.x + i * 8 - 2.6, y: y + 0.25, z: ze + 38 }
        ], '#ffffff');
      }
    });
    // Apron + taxiway to the hangars.
    dl.poly([
      { x: R.x + hw, y: y - 0.2, z: -210 }, { x: R.x + 250, y: y - 0.2, z: -210 },
      { x: R.x + 250, y: y - 0.2, z: 370 }, { x: R.x + hw, y: y - 0.2, z: 370 }
    ], '#565d63');
    // Pulsing approach lights when the landing phase is live.
    if (state.phase === 'land') {
      var pulse = 0.55 + 0.45 * Math.sin(state.time * 6);
      for (var i = 1; i <= 6; i++) {
        dl.glow({ x: R.x, y: y + 2, z: R.z1 + i * 55 }, 9, 'rgba(120,255,170,0.95)', pulse);
        dl.glow({ x: R.x - hw - 6, y: y + 2, z: R.z1 - i * 110 }, 6, 'rgba(255,230,140,0.95)', pulse);
        dl.glow({ x: R.x + hw + 6, y: y + 2, z: R.z1 - i * 110 }, 6, 'rgba(255,230,140,0.95)', pulse);
      }
    }
  }

  var ROOFS = ['#b5523c', '#c96f45', '#8a5a44', '#a8483a', '#d08a4e'];
  var WALLS = ['#f2e4c8', '#e8d9bd', '#f6ecd8', '#dcc7a8', '#efe0cc'];

  function drawScenery(dl, state) {
    var cam = dl.proj.cam.pos;
    S.scenery.items.forEach(function (it) {
      var dist = Math.hypot(it.x - cam.x, it.z - cam.z);
      if (dist > 2500) return;
      if (it.kind === 'tree') {
        if (dist > 1700) return;
        var h = 26 * it.s, w = 9 * it.s;
        var green = it.v > 0.5 ? '#2f6e35' : '#3a7d3c';
        dl.poly([{ x: it.x - w, y: it.y, z: it.z }, { x: it.x + w, y: it.y, z: it.z }, { x: it.x, y: it.y + h, z: it.z }], green);
        dl.poly([{ x: it.x, y: it.y, z: it.z - w }, { x: it.x, y: it.y, z: it.z + w }, { x: it.x, y: it.y + h, z: it.z }], shade('#2f6e35', 0.82));
        dl.poly([{ x: it.x - w * 0.62, y: it.y + h * 0.42, z: it.z }, { x: it.x + w * 0.62, y: it.y + h * 0.42, z: it.z }, { x: it.x, y: it.y + h * 1.28, z: it.z }], shade('#3a7d3c', 1.12));
      } else if (it.kind === 'house') {
        var idx = Math.floor(it.v * 997) % 5;
        box(dl, it.x, it.y - 1, it.z, it.w, it.hgt, it.d, it.rot,
          [ROOFS[idx], WALLS[idx], shade(WALLS[idx], 0.84)]);
        if (it.hgt > 40) { // lit windows on towers
          for (var wy = 14; wy < it.hgt - 6; wy += 15) {
            dl.glow({ x: it.x, y: it.y + wy, z: it.z - it.d / 2 - 1 }, 3.2, 'rgba(255,214,120,0.9)', 0.75);
          }
        }
      } else if (it.kind === 'lighthouse') {
        for (var seg = 0; seg < 5; seg++) {
          box(dl, it.x, it.y + seg * 17, it.z, 15 - seg * 1.1, 17, 15 - seg * 1.1, 0,
            [seg % 2 ? '#d64541' : '#f7f3e8', seg % 2 ? '#d64541' : '#f7f3e8', seg % 2 ? '#b93a36' : '#e3dcc9']);
        }
        dl.glow({ x: it.x, y: it.y + 92, z: it.z }, 26, 'rgba(255,240,170,0.95)', 0.55 + 0.4 * Math.sin(state.time * 2.2));
      } else if (it.kind === 'tower') {
        box(dl, it.x, it.y, it.z, 17, 52, 17, 0, ['#5b6b7a', '#e9e2d2', '#cfc4ae']);
        box(dl, it.x, it.y + 52, it.z, 30, 13, 30, 0, ['#33424f', '#7fd4e8', '#5fb6cc']);
        dl.glow({ x: it.x, y: it.y + 70, z: it.z }, 8, 'rgba(255,90,80,0.95)', 0.4 + 0.6 * Math.abs(Math.sin(state.time * 2.6)));
      } else if (it.kind === 'hangar') {
        box(dl, it.x, it.y, it.z, 86 * it.s, 30 * it.s, 64 * it.s, 0, ['#7a8b99', '#c8cfd4', '#a9b4bc']);
        dl.poly([
          { x: it.x - 34 * it.s, y: it.y + 2, z: it.z - 32.5 * it.s },
          { x: it.x + 34 * it.s, y: it.y + 2, z: it.z - 32.5 * it.s },
          { x: it.x + 34 * it.s, y: it.y + 24 * it.s, z: it.z - 32.5 * it.s },
          { x: it.x - 34 * it.s, y: it.y + 24 * it.s, z: it.z - 32.5 * it.s }
        ], '#42525f');
      } else if (it.kind === 'turbine') {
        dl.line({ x: it.x, y: it.y, z: it.z }, { x: it.x, y: it.y + 74, z: it.z }, '#eef2f4', 5);
        var ang = state.time * 1.7 + it.v;
        for (var bl = 0; bl < 3; bl++) {
          var a = ang + bl * Math.PI * 2 / 3;
          dl.line({ x: it.x, y: it.y + 74, z: it.z },
            { x: it.x + Math.cos(a) * 34, y: it.y + 74 + Math.sin(a) * 34, z: it.z - 3 }, '#f7fafb', 4);
        }
      } else if (it.kind === 'boat') {
        var bob = Math.sin(state.time * 1.3 + it.v * 9) * 0.8;
        dl.poly([
          { x: it.x - 13 * it.s, y: 1 + bob, z: it.z }, { x: it.x + 13 * it.s, y: 1 + bob, z: it.z },
          { x: it.x + 8 * it.s, y: 5 + bob, z: it.z }, { x: it.x - 8 * it.s, y: 5 + bob, z: it.z }
        ], '#8a4a34');
        dl.poly([
          { x: it.x, y: 5 + bob, z: it.z }, { x: it.x, y: 34 * it.s + bob, z: it.z },
          { x: it.x + 15 * it.s, y: 6 + bob, z: it.z }
        ], '#ffffff');
      }
    });
  }

  function drawRings(dl, state) {
    S.RINGS.forEach(function (ring, i) {
      var done = i < state.ringIndex, active = i === state.ringIndex && state.phase === 'rings';
      var colour = done ? 'rgba(120,230,160,0.5)' : active ? '#ffc21f' : 'rgba(190,220,235,0.55)';
      var width = active ? 13 : 7;
      var seg = 36, prev = null, first = null;
      for (var k = 0; k <= seg; k++) {
        var a = k / seg * Math.PI * 2;
        // Rings face the incoming pilot: plane of the circle is vertical, axis along route.
        var next = S.RINGS[Math.min(i + 1, S.RINGS.length - 1)];
        var prevR = S.RINGS[Math.max(i - 1, 0)];
        var ax = (i === 0 ? ring.x - state.startX : next.x - prevR.x);
        var az = (i === 0 ? ring.z - state.startZ : next.z - prevR.z);
        var al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
        var rx = az, rz = -ax; // horizontal radius direction
        var pt = {
          x: ring.x + rx * Math.cos(a) * ring.r,
          y: ring.y + Math.sin(a) * ring.r,
          z: ring.z + rz * Math.cos(a) * ring.r
        };
        if (prev) dl.line(prev, pt, colour, width, done ? 0.5 : 1);
        if (!first) first = pt;
        prev = pt;
      }
      if (active) {
        var pulse = 0.5 + 0.5 * Math.sin(state.time * 5);
        dl.glow({ x: ring.x, y: ring.y, z: ring.z }, ring.r * 0.95, 'rgba(255,194,31,0.55)', 0.28 + pulse * 0.22);
        for (var s2 = 0; s2 < 8; s2++) { // orbiting sparkles mark the live ring
          var aa = state.time * 2.4 + s2 * Math.PI / 4;
          dl.glow({
            x: ring.x + Math.cos(aa) * ring.r, y: ring.y + Math.sin(aa) * ring.r, z: ring.z
          }, 7, 'rgba(255,240,180,0.95)', 0.9);
        }
      }
    });
  }

  // The Sunwing: cream fuselage, scarlet wings, teal accents, spinning prop.
  function drawPlane(dl, state) {
    var p = state.plane;
    if (state.camera === 'cockpit') return;
    var b = S.basis(p.heading, p.pitch, p.roll);
    function L(lx, ly, lz) {
      return {
        x: p.x + b.right.x * lx + b.up.x * ly + b.fwd.x * lz,
        y: p.y + b.right.y * lx + b.up.y * ly + b.fwd.y * lz,
        z: p.z + b.right.z * lx + b.up.z * ly + b.fwd.z * lz
      };
    }
    // Soft shadow on the ground below.
    var gy = S.terrainHeight(p.x, p.z);
    var alt = Math.max(0, p.y - gy);
    var shR = clamp(16 - alt * 0.02, 5, 16);
    var shadow = [];
    for (var si = 0; si < 10; si++) {
      var sa = si / 10 * Math.PI * 2;
      shadow.push({ x: p.x + Math.cos(sa) * shR * 1.7, y: gy + 1.2, z: p.z + Math.sin(sa) * shR * 0.62 });
    }
    dl.poly(shadow, '#10240f', clamp(0.42 - alt * 0.0011, 0.08, 0.42));

    var cream = '#fff4dc', creamD = '#e8d9b8', red = '#d64541', redD = '#b23632', teal = '#1595a3';
    // Main wing (low-wing monoplane) with scarlet top and cream underside.
    dl.poly([L(-19, 0.4, 2.6), L(19, 0.4, 2.6), L(17.4, 0.4, -2.4), L(-17.4, 0.4, -2.4)], red);
    dl.poly([L(-19, -0.5, 2.6), L(19, -0.5, 2.6), L(17.4, -0.5, -2.4), L(-17.4, -0.5, -2.4)], creamD);
    dl.poly([L(-19, 0.4, 2.6), L(-19, -0.5, 2.6), L(-17.4, -0.5, -2.4), L(-17.4, 0.4, -2.4)], redD);
    dl.poly([L(19, 0.4, 2.6), L(19, -0.5, 2.6), L(17.4, -0.5, -2.4), L(17.4, 0.4, -2.4)], redD);
    // Fuselage as tapered segments.
    var sections = [
      [10.5, 1.7, 0.2], [7, 2.5, 0.5], [2, 2.9, 0.7], [-4, 2.4, 0.9], [-9, 1.5, 1.2], [-13, 0.7, 1.6]
    ];
    for (var i = 0; i < sections.length - 1; i++) {
      var a = sections[i], c = sections[i + 1];
      dl.poly([L(-a[1], a[2] + a[1] * 0.72, a[0]), L(a[1], a[2] + a[1] * 0.72, a[0]),
               L(c[1], c[2] + c[1] * 0.72, c[0]), L(-c[1], c[2] + c[1] * 0.72, c[0])], i === 0 ? teal : cream);
      dl.poly([L(-a[1], a[2] - a[1] * 0.72, a[0]), L(-a[1], a[2] + a[1] * 0.72, a[0]),
               L(-c[1], c[2] + c[1] * 0.72, c[0]), L(-c[1], c[2] - c[1] * 0.72, c[0])], creamD);
      dl.poly([L(a[1], a[2] + a[1] * 0.72, a[0]), L(a[1], a[2] - a[1] * 0.72, a[0]),
               L(c[1], c[2] - c[1] * 0.72, c[0]), L(c[1], c[2] + c[1] * 0.72, c[0])], shade('#fff4dc', 0.9));
      dl.poly([L(-a[1], a[2] - a[1] * 0.72, a[0]), L(a[1], a[2] - a[1] * 0.72, a[0]),
               L(c[1], c[2] - c[1] * 0.72, c[0]), L(-c[1], c[2] - c[1] * 0.72, c[0])], shade('#e8d9b8', 0.92));
    }
    // Scarlet cheatline stripe along both flanks.
    dl.poly([L(-2.92, 0.55, 6), L(-2.92, 1.25, 6), L(-1.55, 1.55, -9), L(-1.55, 0.95, -9)], red);
    dl.poly([L(2.92, 1.25, 6), L(2.92, 0.55, 6), L(1.55, 0.95, -9), L(1.55, 1.55, -9)], red);
    // Bubble canopy, glossy sky blue.
    dl.poly([L(-1.7, 2.4, 5.4), L(1.7, 2.4, 5.4), L(1.9, 3.6, 1.6), L(-1.9, 3.6, 1.6)], '#2b6f8e');
    dl.poly([L(-1.9, 3.6, 1.6), L(1.9, 3.6, 1.6), L(1.2, 3.1, -2.6), L(-1.2, 3.1, -2.6)], '#3f93b8');
    dl.poly([L(-1.7, 2.4, 5.4), L(-1.9, 3.6, 1.6), L(-1.2, 3.1, -2.6)], '#245d78');
    dl.poly([L(1.7, 2.4, 5.4), L(1.2, 3.1, -2.6), L(1.9, 3.6, 1.6)], '#245d78');
    // Tail: scarlet fin (with thickness, so it reads from behind) and stabiliser.
    dl.poly([L(-0.38, 1.8, -9), L(-0.38, 6.6, -12.4), L(-0.38, 1.9, -13.2)], redD);
    dl.poly([L(0.38, 1.8, -9), L(0.38, 6.6, -12.4), L(0.38, 1.9, -13.2)], red);
    dl.poly([L(-0.38, 6.6, -12.4), L(0.38, 6.6, -12.4), L(0.38, 1.9, -13.2), L(-0.38, 1.9, -13.2)], red);
    dl.poly([L(-7.2, 1.7, -11.4), L(7.2, 1.7, -11.4), L(6.4, 1.7, -13.4), L(-6.4, 1.7, -13.4)], red);
    // Landing gear with wheel spats when down.
    if (p.gear) {
      [-4.6, 4.6].forEach(function (lx) {
        dl.line(L(lx, -0.4, 1.2), L(lx, -3.4, 1.2), '#3c4148', 5);
        dl.poly([L(lx - 0.9, -3.2, 2.6), L(lx + 0.9, -3.2, 2.6), L(lx + 0.9, -4.6, 0), L(lx - 0.9, -4.6, 0)], teal);
      });
      dl.line(L(0, -1, 8), L(0, -3.6, 8.4), '#3c4148', 4);
    }
    // Propeller: translucent disc plus two blurred blades.
    var disc = [];
    for (var di = 0; di < 18; di++) {
      var da = di / 18 * Math.PI * 2;
      disc.push(L(Math.cos(da) * 5.6, 0.4 + Math.sin(da) * 5.6, 11.1));
    }
    dl.poly(disc, '#2c343c', 0.28);
    var pa = p.prop;
    dl.line(L(Math.cos(pa) * 5.4, 0.4 + Math.sin(pa) * 5.4, 11.2),
            L(-Math.cos(pa) * 5.4, 0.4 - Math.sin(pa) * 5.4, 11.2), '#22282e', 6, 0.85);
    dl.glow(L(0, 0.4, 11.4), 1.7, 'rgba(255,244,220,0.95)', 0.9);
    // Navigation lights: port red, starboard green, tail white strobe.
    dl.glow(L(-19, 0.4, 0.4), 2.6, 'rgba(255,60,50,0.95)', 0.95);
    dl.glow(L(19, 0.4, 0.4), 2.6, 'rgba(60,255,130,0.95)', 0.95);
    if (Math.sin(state.time * 7) > 0.55) dl.glow(L(0, 2, -13.4), 3, 'rgba(255,255,255,0.98)', 1);
    // Wingtip vapour trails at speed.
    if (state.trail && state.trail.length > 2) {
      for (var ti = 1; ti < state.trail.length; ti++) {
        var t0 = state.trail[ti - 1], t1 = state.trail[ti];
        var fade = ti / state.trail.length;
        dl.line(t0.l, t1.l, '#ffffff', 2.5, fade * 0.34);
        dl.line(t0.r, t1.r, '#ffffff', 2.5, fade * 0.34);
      }
    }
  }

  function drawSky(ctx, w, h, cam, state) {
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#2f7fd0');
    grad.addColorStop(0.42, '#6db6e8');
    grad.addColorStop(0.68, '#bfe4f4');
    grad.addColorStop(1, '#e8f3e2');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    // Sun with warm halo, fixed in the north-east sky.
    var proj = new Projector(cam, w, h);
    var sunDir = { x: cam.pos.x + 2600, y: cam.pos.y + 1900, z: cam.pos.z + 4200 };
    var sun = proj.project(sunDir);
    if (sun) {
      var g = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 190);
      g.addColorStop(0, 'rgba(255,252,220,0.98)');
      g.addColorStop(0.16, 'rgba(255,240,180,0.85)');
      g.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sun.x, sun.y, 190, 0, 7); ctx.fill();
      ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, 7); ctx.fill();
    }
    // Horizon haze so terrain edges melt into distance (soft, no hard band).
    var haze = ctx.createLinearGradient(0, h * 0.40, 0, h * 0.72);
    haze.addColorStop(0, 'rgba(205,232,242,0)');
    haze.addColorStop(0.55, 'rgba(205,232,242,0.38)');
    haze.addColorStop(1, 'rgba(205,232,242,0)');
    ctx.fillStyle = haze; ctx.fillRect(0, h * 0.40, w, h * 0.32);
    return proj;
  }

  function drawClouds(ctx, proj, state) {
    var cam = proj.cam.pos;
    var list = [];
    S.scenery.clouds.forEach(function (c) {
      // Wrap clouds around the camera so the sky never empties.
      var span = 6800;
      var x = c.x + Math.round((cam.x - c.x) / span) * span + state.time * 4 % span;
      var z = c.z + Math.round((cam.z - c.z) / span) * span;
      var s = proj.project({ x: x, y: c.y + 190, z: z });
      if (!s || s.z > 4600 || s.z < 620) return;
      list.push({ s: s, c: c });
    });
    list.sort(function (a, b) { return b.s.z - a.s.z; });
    list.forEach(function (it) {
      var r = it.c.s * 0.62 / it.s.z * proj.focal;
      if (r < 6 || r > 150) return;
      ctx.globalAlpha = clamp(0.82 - it.s.z / 5200, 0.22, 0.82);
      ctx.fillStyle = '#ffffff';
      [[0, 0, 1], [-0.62, 0.14, 0.68], [0.62, 0.16, 0.72], [-0.3, -0.2, 0.6], [0.34, -0.18, 0.64]].forEach(function (puff) {
        ctx.beginPath();
        ctx.ellipse(it.s.x + puff[0] * r, it.s.y + puff[1] * r * 0.5, r * puff[2], r * puff[2] * 0.42, 0, 0, 7);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    });
  }

  function drawParticles(dl, state) {
    state.particles.forEach(function (pt) {
      dl.glow({ x: pt.x, y: pt.y, z: pt.z }, pt.r, pt.colour, clamp(pt.life, 0, 1));
    });
  }

  S.renderWorld = function (ctx, w, h, state) {
    var cam = makeCamera(state);
    var proj = drawSky(ctx, w, h, cam, state);
    drawClouds(ctx, proj, state);
    var dl = new DrawList(proj);
    drawTerrain(dl, cam.pos);
    drawRunway(dl, state);
    drawScenery(dl, state);
    drawRings(dl, state);
    drawParticles(dl, state);
    drawPlane(dl, state);
    dl.flush(ctx);
    state._proj = proj; // HUD reuses it for the target arrow
    return proj;
  };
})();
