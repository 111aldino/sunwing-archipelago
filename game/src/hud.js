// Sunwing Archipelago — HUD: giant ALT/SPD/HDG readouts, compass tape, lit
// instrument gauges, minimap, mission banner, menu and end screens.
(function () {
  'use strict';
  var S = window.SKY;
  var clamp = S.clamp;

  function panel(ctx, x, y, w, h, r, fill) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill || 'rgba(10,32,48,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,220,245,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function text(ctx, str, x, y, size, colour, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = colour; ctx.fillText(str, x, y);
  }
  function shadowText(ctx, str, x, y, size, colour, align, weight) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,20,40,0.65)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    text(ctx, str, x, y, size, colour, align, weight);
    ctx.restore();
  }

  function drawTopReadouts(ctx, w, state) {
    var p = state.plane;
    var alt = Math.max(0, Math.round(p.y - S.terrainHeight(p.x, p.z)));
    var spd = Math.round(p.speed * 3.6);
    var hdg = Math.round(S.headingDeg(p)) % 360;
    var items = [
      ['ALT', alt + ' m'], ['SPD', spd + ' km/h'],
      ['HDG', ('00' + hdg).slice(-3) + '°']
    ];
    var bw = 168, gap = 14, total = bw * 3 + gap * 2, x0 = w / 2 - total / 2;
    items.forEach(function (it, i) {
      var x = x0 + i * (bw + gap);
      panel(ctx, x, 14, bw, 74, 14);
      text(ctx, it[0], x + bw / 2, 34, 17, '#8fd8f2', 'center', 800);
      text(ctx, it[1], x + bw / 2, 64, 34, '#ffffff', 'center', 800);
    });
    // Compass tape under the readouts.
    var tapeW = 380, tx = w / 2 - tapeW / 2, ty = 96;
    panel(ctx, tx, ty, tapeW, 34, 10, 'rgba(10,32,48,0.55)');
    var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    ctx.save(); ctx.beginPath(); ctx.roundRect(tx, ty, tapeW, 34, 10); ctx.clip();
    for (var d = -75; d <= 75; d += 15) {
      var deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
      var offset = ((deg - hdg + 540) % 360) - 180;
      var x = w / 2 + offset * 2.4;
      if (names[deg]) text(ctx, names[deg], x, ty + 17, 19, deg === 0 ? '#ffc21f' : '#dff4ff', 'center', 800);
      else { ctx.fillStyle = 'rgba(200,235,250,0.7)'; ctx.fillRect(x - 1, ty + 12, 2, 10); }
    }
    ctx.restore();
    ctx.fillStyle = '#ffc21f';
    ctx.beginPath(); ctx.moveTo(w / 2 - 8, ty - 2); ctx.lineTo(w / 2 + 8, ty - 2); ctx.lineTo(w / 2, ty + 8); ctx.closePath(); ctx.fill();
  }

  function gauge(ctx, cx, cy, r, frac, label, value, colour) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
    ctx.fillStyle = '#10222f'; ctx.fill();
    ctx.strokeStyle = 'rgba(160,220,245,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    var a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
    ctx.beginPath(); ctx.arc(cx, cy, r - 7, a0, a1);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r - 7, a0, a0 + (a1 - a0) * clamp(frac, 0, 1));
    ctx.strokeStyle = colour; ctx.lineWidth = 5; ctx.stroke();
    for (var i = 0; i <= 8; i++) {
      var a = a0 + (a1 - a0) * i / 8;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
      ctx.lineTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
      ctx.stroke();
    }
    var na = a0 + (a1 - a0) * clamp(frac, 0, 1);
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r - 16), cy + Math.sin(na) * (r - 16)); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fillStyle = '#ffd34d'; ctx.fill();
    text(ctx, label, cx, cy + r * 0.48, 13, '#8fd8f2', 'center', 800);
    text(ctx, value, cx, cy - r * 0.42, 16, '#ffffff', 'center', 800);
  }

  function drawInstrumentPanel(ctx, w, h, state) {
    var p = state.plane;
    var pw = 560, ph = 128, x = w / 2 - pw / 2, y = h - ph - 12;
    // Cockpit mode grows the panel into a proper glareshield.
    if (state.camera === 'cockpit') { pw = 760; ph = 168; x = w / 2 - pw / 2; y = h - ph; }
    panel(ctx, x, y, pw, ph, 20, 'rgba(13,30,42,0.88)');
    var cy = y + ph / 2, r = ph * 0.40;
    var alt = Math.max(0, p.y - S.terrainHeight(p.x, p.z));
    gauge(ctx, x + pw * 0.14, cy, r, p.speed / 105, 'SPEED', Math.round(p.speed * 3.6) + '', '#59d8ff');
    gauge(ctx, x + pw * 0.36, cy, r, alt / 800, 'ALT m', Math.round(alt) + '', '#8dff9a');
    // Artificial horizon in the middle.
    var hx = x + pw * 0.58;
    ctx.save();
    ctx.beginPath(); ctx.arc(hx, cy, r, 0, 7); ctx.clip();
    ctx.translate(hx, cy); ctx.rotate(-p.roll);
    ctx.fillStyle = '#3f9bd8'; ctx.fillRect(-r * 1.6, -r * 1.6 + p.pitch * r * 1.1, r * 3.2, r * 1.6);
    ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r * 1.6, p.pitch * r * 1.1, r * 3.2, r * 1.6);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, p.pitch * r * 1.1 - 1.5, r * 3.2, 3);
    ctx.restore();
    ctx.beginPath(); ctx.arc(hx, cy, r, 0, 7);
    ctx.strokeStyle = 'rgba(160,220,245,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.62, cy); ctx.lineTo(hx - r * 0.2, cy); ctx.lineTo(hx, cy + r * 0.16);
    ctx.lineTo(hx + r * 0.2, cy); ctx.lineTo(hx + r * 0.62, cy); ctx.stroke();
    text(ctx, 'HORIZON', hx, cy + r * 0.62, 12, '#dff4ff', 'center', 800);
    // Throttle lever + gear/flap lamps on the right.
    var tx = x + pw * 0.80;
    text(ctx, 'THROTTLE', tx, y + 22, 13, '#8fd8f2', 'center', 800);
    panel(ctx, tx - 52, y + 36, 104, 18, 9, 'rgba(255,255,255,0.14)');
    ctx.beginPath(); ctx.roundRect(tx - 52, y + 36, 104 * p.throttle, 18, 9);
    ctx.fillStyle = p.throttle > 0.85 ? '#ff9d3c' : '#ffc21f'; ctx.fill();
    text(ctx, Math.round(p.throttle * 100) + '%', tx, y + 45, 15, '#20242a', 'center', 800);
    [['GEAR', p.gear, '#69e58a'], ['FLAP', !!p.flaps, '#69e58a'],
     ['STALL', p.stalled, '#ff5a4d']].forEach(function (lamp, i) {
      var lx = tx - 52 + i * 38;
      ctx.beginPath(); ctx.arc(lx + 14, y + ph - 30, 10, 0, 7);
      ctx.fillStyle = lamp[1] ? lamp[2] : 'rgba(255,255,255,0.16)'; ctx.fill();
      if (lamp[1]) { ctx.shadowColor = lamp[2]; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0; }
      text(ctx, lamp[0], lx + 14, y + ph - 11, 11, '#dff4ff', 'center', 800);
    });
    text(ctx, 'V/S ' + (p.vy >= 0 ? '+' : '') + p.vy.toFixed(1) + ' m/s', x + pw * 0.36, y + ph - 14, 13,
      p.vy < -6 ? '#ff8a7d' : '#bfe9f7', 'center', 700);
  }

  function drawMinimap(ctx, w, state) {
    var size = 196, x = w - size - 16, y = 14;
    panel(ctx, x, y, size, size, 16, 'rgba(10,32,48,0.66)');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, size, size, 16); ctx.clip();
    ctx.fillStyle = '#5da149'; ctx.fillRect(x, y, size, size); // land base
    function mx(wx) { return x + size / 2 + (wx - state.plane.x) * 0.026; }
    function mz(wz) { return y + size / 2 - (wz - state.plane.z) * 0.026; }
    // Sea, coast, river, town, runway painted in world space.
    ctx.fillStyle = '#1f7fb4';
    ctx.beginPath(); ctx.moveTo(x, y);
    for (var zz = state.plane.z + 3800; zz >= state.plane.z - 3800; zz -= 300) {
      ctx.lineTo(mx(S.coastX(zz)), mz(zz));
    }
    ctx.lineTo(x, y + size); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2b93c4'; ctx.lineWidth = 5; ctx.beginPath();
    for (var rz = state.plane.z - 3800; rz <= state.plane.z + 3800; rz += 260) {
      var px = mx(S.riverX(rz)), py = mz(rz);
      if (rz === state.plane.z - 3800) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#e8d9bd';
    ctx.beginPath(); ctx.arc(mx(780), mz(-720), 10, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.beginPath();
    ctx.moveTo(mx(S.RUNWAY.x), mz(S.RUNWAY.z0)); ctx.lineTo(mx(S.RUNWAY.x), mz(S.RUNWAY.z1)); ctx.stroke();
    S.RINGS.forEach(function (ring, i) {
      ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), i === state.ringIndex ? 8 : 5, 0, 7);
      ctx.strokeStyle = i < state.ringIndex ? '#69e58a' : i === state.ringIndex ? '#ffc21f' : 'rgba(220,240,250,0.75)';
      ctx.lineWidth = 3; ctx.stroke();
    });
    // Plane arrow.
    ctx.save();
    ctx.translate(x + size / 2, y + size / 2); ctx.rotate(state.plane.heading);
    ctx.fillStyle = '#ff5a4d';
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 10); ctx.lineTo(0, 5); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    text(ctx, 'N', x + size / 2, y + 15, 16, '#ffc21f', 'center', 800);
  }

  function drawMission(ctx, w, state) {
    var x = 16, y = 14;
    panel(ctx, x, y, 300, 104, 16);
    text(ctx, 'SUNWING ARCHIPELAGO', x + 16, y + 24, 17, '#ffc21f', 'left', 800);
    var goal = state.phase === 'land' ? 'Land on runway 18 (southbound)'
      : 'Ring ' + (state.ringIndex + 1) + '/6 · ' + S.RINGS[state.ringIndex].label;
    text(ctx, goal, x + 16, y + 52, 17, '#ffffff', 'left', 700);
    var mm = Math.floor(state.elapsed / 60), ss = Math.floor(state.elapsed % 60);
    text(ctx, 'Score ' + state.score + '   Time ' + mm + ':' + ('0' + ss).slice(-2) +
      '   Wind ' + Math.round((state.plane.wind || 3) * 3.6) + ' km/h',
      x + 16, y + 80, 16, '#bfe9f7', 'left', 700);
    // Ring pips.
    for (var i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.arc(x + 24 + i * 30, y + 126, 10, 0, 7);
      ctx.strokeStyle = i < state.ringIndex ? '#69e58a' : i === state.ringIndex ? '#ffc21f' : 'rgba(220,240,250,0.55)';
      ctx.lineWidth = 4; ctx.stroke();
      if (i < state.ringIndex) { ctx.fillStyle = '#69e58a'; ctx.fill(); }
    }
  }

  function drawTargetArrow(ctx, w, h, state) {
    if (!state._proj) return;
    var target = state.phase === 'land'
      ? { x: S.RUNWAY.x, y: 40, z: S.RUNWAY.z1 - 120 }
      : S.RINGS[state.ringIndex];
    var dist = Math.hypot(target.x - state.plane.x, target.y - state.plane.y, target.z - state.plane.z);
    var s = state._proj.project(target);
    var cx = w / 2, cy = h / 2;
    var onScreen = s && s.x > 70 && s.x < w - 70 && s.y > 150 && s.y < h - 170;
    if (onScreen) {
      ctx.strokeStyle = 'rgba(255,194,31,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y, 26, 0, 7); ctx.stroke();
      shadowText(ctx, Math.round(dist) + ' m', s.x, s.y - 44, 21, '#ffe9a8', 'center', 800);
      return;
    }
    // Off-screen: clamp an arrow to the screen edge pointing at the goal.
    var cs = state._proj.camSpace(target);
    var ang = Math.atan2(-cs.y, cs.x);
    if (cs.z < 0) ang = Math.atan2(-cs.y, -cs.x) + Math.PI;
    var ex = clamp(cx + Math.cos(ang) * w * 0.36, 70, w - 70);
    var ey = clamp(cy + Math.sin(ang) * h * 0.32, 160, h - 190);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.fillStyle = '#ffc21f';
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-14, -15); ctx.lineTo(-6, 0); ctx.lineTo(-14, 15); ctx.closePath(); ctx.fill();
    ctx.restore();
    shadowText(ctx, Math.round(dist) + ' m', ex, ey + 34, 20, '#ffe9a8', 'center', 800);
  }

  function drawWarnings(ctx, w, h, state) {
    var p = state.plane;
    var msg = null, colour = '#ff5a4d';
    if (p.stalled) msg = '⚠ STALL — nose down, add power';
    else if (state.phase === 'land' && !p.gear) { msg = '⚠ GEAR UP — press G before landing'; colour = '#ffb03c'; }
    else if (p.y - S.terrainHeight(p.x, p.z) < 55 && p.vy < -7) msg = '⚠ TERRAIN — pull up';
    if (msg && Math.sin(state.time * 8) > -0.35) {
      panel(ctx, w / 2 - 270, 142, 540, 48, 14, 'rgba(70,14,10,0.78)');
      text(ctx, msg, w / 2, 166, 23, colour, 'center', 800);
    }
    if (state.banner && state.time < state.bannerUntil) {
      var t = clamp((state.bannerUntil - state.time) / 0.4, 0, 1);
      ctx.globalAlpha = t;
      shadowText(ctx, state.banner, w / 2, h * 0.30, 46, '#ffe9a8', 'center', 800);
      if (state.bannerSub) shadowText(ctx, state.bannerSub, w / 2, h * 0.30 + 44, 22, '#ffffff', 'center', 700);
      ctx.globalAlpha = 1;
    }
  }

  function drawControlsHint(ctx, w, h, state) {
    if (state.elapsed > 26 && state.mode === 'playing') return;
    panel(ctx, 16, h - 118, 318, 104, 14, 'rgba(10,32,48,0.6)');
    var lines = [
      'W/S throttle · ↑↓ pitch · ←→ bank',
      'A/D rudder · drag mouse to steer',
      'C camera · F flaps · G gear · P pause'
    ];
    lines.forEach(function (line, i) {
      text(ctx, line, 32, h - 92 + i * 30, 16.5, '#dff4ff', 'left', 600);
    });
  }

  function drawCockpitFrame(ctx, w, h) {
    // Nose cowling and canopy pillars so cockpit view reads as inside the plane.
    ctx.fillStyle = '#1595a3';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 190, h - 150); ctx.quadraticCurveTo(w / 2, h - 268, w / 2 + 190, h - 150);
    ctx.lineTo(w / 2 + 240, h - 120); ctx.lineTo(w / 2 - 240, h - 120); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 190, h - 150); ctx.quadraticCurveTo(w / 2, h - 268, w / 2 + 190, h - 150);
    ctx.lineTo(w / 2 + 150, h - 148); ctx.quadraticCurveTo(w / 2, h - 238, w / 2 - 150, h - 148);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(16,34,47,0.9)'; ctx.lineWidth = 26; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, h + 6); ctx.lineTo(w * 0.16, h * 0.34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w + 6, h + 6); ctx.lineTo(w * 0.84, h * 0.34); ctx.stroke();
    ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(w * 0.16, h * 0.34); ctx.quadraticCurveTo(w / 2, h * 0.16, w * 0.84, h * 0.34); ctx.stroke();
  }

  S.drawHUD = function (ctx, w, h, state) {
    if (state.camera === 'cockpit') drawCockpitFrame(ctx, w, h);
    drawMission(ctx, w, state);
    drawTopReadouts(ctx, w, state);
    drawMinimap(ctx, w, state);
    drawTargetArrow(ctx, w, h, state);
    drawWarnings(ctx, w, h, state);
    drawInstrumentPanel(ctx, w, h, state);
    drawControlsHint(ctx, w, h, state);
    // Centre reticle.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 20, h / 2); ctx.lineTo(w / 2 - 7, h / 2);
    ctx.moveTo(w / 2 + 7, h / 2); ctx.lineTo(w / 2 + 20, h / 2);
    ctx.moveTo(w / 2, h / 2 - 20); ctx.lineTo(w / 2, h / 2 - 7);
    ctx.moveTo(w / 2, h / 2 + 7); ctx.lineTo(w / 2, h / 2 + 20);
    ctx.stroke();
  };

  S.drawMenu = function (ctx, w, h, state) {
    ctx.fillStyle = 'rgba(6,26,42,0.34)'; ctx.fillRect(0, 0, w, h);
    var x = 64, y = h * 0.13;
    shadowText(ctx, 'SUNWING', x, y, 86, '#ffffff', 'left', 800);
    shadowText(ctx, 'ARCHIPELAGO', x, y + 78, 86, '#ffc21f', 'left', 800);
    shadowText(ctx, 'Thread six golden rings over coast, river and snow peaks —', x + 4, y + 142, 23, '#eaf7ff', 'left', 600);
    shadowText(ctx, 'then grease the landing on runway 18.', x + 4, y + 172, 23, '#eaf7ff', 'left', 600);
    panel(ctx, x, y + 206, 560, 196, 18, 'rgba(10,32,48,0.78)');
    var rows = [
      ['W / S or wheel', 'throttle'], ['↑ ↓  ← →', 'pitch and bank'],
      ['A / D', 'rudder'], ['mouse drag', 'steer'],
      ['C', 'chase / cockpit / tower camera'], ['F · G', 'flaps · landing gear'],
      ['P · R · M', 'pause · restart · mute']
    ];
    rows.forEach(function (row, i) {
      text(ctx, row[0], x + 26, y + 234 + i * 25, 18, '#8fd8f2', 'left', 800);
      text(ctx, row[1], x + 250, y + 234 + i * 25, 18, '#ffffff', 'left', 600);
    });
    var bx = x, by = y + 428;
    ctx.beginPath(); ctx.roundRect(bx, by, 330, 66, 16);
    ctx.fillStyle = '#ffc21f'; ctx.fill();
    text(ctx, '▶  FLY THE CIRCUIT', bx + 165, by + 33, 25, '#26303a', 'center', 800);
    shadowText(ctx, 'or press Enter', bx + 352, by + 33, 19, '#eaf7ff', 'left', 600);
    state._menuButton = { x: bx, y: by, w: 330, h: 66 };
  };

  S.drawEnd = function (ctx, w, h, state) {
    ctx.fillStyle = 'rgba(6,26,42,0.52)'; ctx.fillRect(0, 0, w, h);
    var won = state.mode === 'won';
    panel(ctx, w / 2 - 330, h / 2 - 210, 660, 420, 24, 'rgba(10,32,48,0.9)');
    text(ctx, won ? '🏆 CIRCUIT COMPLETE' : '💥 FLIGHT ENDED', w / 2, h / 2 - 140, 44,
      won ? '#ffc21f' : '#ff8a7d', 'center', 800);
    text(ctx, state.endReason || '', w / 2, h / 2 - 88, 21, '#eaf7ff', 'center', 600);
    if (won) {
      var stars = '★★★☆☆'.slice(0, state.stars) + '☆☆☆'.slice(0, 3 - state.stars);
      text(ctx, stars, w / 2, h / 2 - 28, 58, '#ffc21f', 'center', 800);
    }
    var mm = Math.floor(state.elapsed / 60), ss = Math.floor(state.elapsed % 60);
    var lines = [
      'Rings threaded   ' + state.ringIndex + ' / 6',
      'Score   ' + state.score,
      'Time   ' + mm + ':' + ('0' + ss).slice(-2),
      won ? 'Touchdown   ' + state.landingNote : 'Best tip   keep speed above the stall'
    ];
    lines.forEach(function (line, i) {
      text(ctx, line, w / 2, h / 2 + 34 + i * 36, 22, '#ffffff', 'center', 700);
    });
    ctx.beginPath(); ctx.roundRect(w / 2 - 170, h / 2 + 196, 340, 58, 14);
    ctx.fillStyle = '#ffc21f'; ctx.fill();
    text(ctx, '↻  FLY AGAIN (R)', w / 2, h / 2 + 225, 23, '#26303a', 'center', 800);
    state._menuButton = { x: w / 2 - 170, y: h / 2 + 196, w: 340, h: 58 };
  };

  S.drawPause = function (ctx, w, h) {
    ctx.fillStyle = 'rgba(6,26,42,0.45)'; ctx.fillRect(0, 0, w, h);
    shadowText(ctx, '⏸ PAUSED', w / 2, h / 2 - 20, 54, '#ffffff', 'center', 800);
    shadowText(ctx, 'P to resume · R to restart', w / 2, h / 2 + 34, 22, '#dff4ff', 'center', 600);
  };
})();
