// Sunwing Archipelago — mission rules: ring threading, landing judgement,
// scoring, crash detection and celebration particles.
(function () {
  'use strict';
  var S = window.SKY;

  function burst(state, x, y, z, colour, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 2;
      state.particles.push({
        x: x, y: y, z: z,
        vx: Math.cos(a) * speed * Math.random(), vy: e * speed * 0.7, vz: Math.sin(a) * speed * Math.random(),
        r: 3.5 + Math.random() * 4, life: 1, colour: colour
      });
    }
  }
  S.burst = burst;

  function stepParticles(state, dt) {
    state.particles = state.particles.filter(function (pt) {
      pt.life -= dt * 0.85;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= dt * 9;
      return pt.life > 0;
    });
    // Wingtip trail history for the vapour ribbons.
    var p = state.plane, b = S.basis(p.heading, p.pitch, p.roll);
    function tip(side) {
      return {
        x: p.x + b.right.x * side * 19, y: p.y + b.right.y * side * 19,
        z: p.z + b.right.z * side * 19
      };
    }
    state.trail.push({ l: tip(-1), r: tip(1) });
    if (state.trail.length > 26) state.trail.shift();
  }
  S.stepParticles = stepParticles;

  function showBanner(state, title, sub) {
    state.banner = title; state.bannerSub = sub || '';
    state.bannerUntil = state.time + 2.6;
  }
  S.showBanner = showBanner;

  // Returns 'ring' | 'landed' | 'crashed' | null for the caller to announce.
  function checkMission(state, dt) {
    var p = state.plane;
    if (state.phase === 'rings') {
      var ring = S.RINGS[state.ringIndex];
      var d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
      if (d < ring.r * 0.92) {
        var centred = 1 - d / ring.r;
        var gained = 400 + Math.round(centred * 300);
        state.score += gained;
        burst(state, ring.x, ring.y, ring.z, 'rgba(255,210,80,0.95)', 42, 26);
        state.ringIndex++;
        if (state.ringIndex >= S.RINGS.length) {
          state.phase = 'land';
          showBanner(state, 'ALL RINGS CLEAR! ✈', 'Line up on runway 18 — gear down, gentle sink');
          return 'final-ring';
        }
        showBanner(state, 'RING ' + state.ringIndex + ' CLEAR  +' + gained,
          'Next: ' + S.RINGS[state.ringIndex].label);
        return 'ring';
      }
    }

    // Ground contact: runway landing, rough field, or a crash.
    var ground = S.terrainHeight(p.x, p.z);
    var R = S.RUNWAY;
    var onRunway = Math.abs(p.x - R.x) < R.width / 2 && p.z > R.z0 && p.z < R.z1;
    var floorY = onRunway ? 19.5 : ground + 3.4;
    if (p.y <= floorY) {
      var hdg = S.headingDeg(p);
      var aligned = Math.abs(((hdg - 180 + 540) % 360) - 180) < 28 ||
                    Math.abs(((hdg + 540) % 360) - 180) > 152;
      if (onRunway && state.phase === 'land' && p.gear && aligned &&
          p.speed < 58 && p.vy > -7.5 && Math.abs(p.roll) < 0.35) {
        var sinkBonus = Math.round(Math.max(0, 7.5 + p.vy) * 70);
        var speedBonus = Math.round(Math.max(0, 58 - p.speed) * 9);
        var timeBonus = Math.max(0, Math.round(900 - state.elapsed * 2.2));
        state.score += 800 + sinkBonus + speedBonus + timeBonus;
        state.landingNote = p.vy > -2.2 ? 'butter-smooth 🧈' : p.vy > -4.5 ? 'firm and safe' : 'heavy, but home';
        state.stars = state.score > 4300 ? 3 : state.score > 3300 ? 2 : 1;
        state.endReason = 'You brought the Sunwing home over the archipelago.';
        burst(state, p.x, p.y + 6, p.z, 'rgba(140,255,180,0.95)', 60, 30);
        return 'landed';
      }
      if (onRunway && state.phase !== 'land') {
        state.endReason = 'Touched down early — the rings still wait. Fly the circuit first!';
      } else if (!p.gear) {
        state.endReason = 'Belly landing with the gear up. Press G next time.';
      } else if (p.vy <= -7.5) {
        state.endReason = 'Came down too hard — flare gently above the threshold.';
      } else if (p.speed >= 58) {
        state.endReason = 'Too fast at touchdown — throttle back and use flaps (F).';
      } else if (!aligned && onRunway) {
        state.endReason = 'Landed across the runway instead of along it.';
      } else if (ground < 2) {
        state.endReason = 'Ditched in the bay. The lighthouse keeper sends regards.';
      } else {
        state.endReason = 'Met the terrain at ' + Math.round(p.speed * 3.6) + ' km/h.';
      }
      burst(state, p.x, p.y + 4, p.z, 'rgba(255,140,80,0.95)', 70, 34);
      return 'crashed';
    }
    return null;
  }
  S.checkMission = checkMission;
})();
