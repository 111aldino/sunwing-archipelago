// Sunwing Archipelago — flight model: lift, drag, banked turns, stall, wind.
(function () {
  'use strict';
  var S = window.SKY;
  var clamp = S.clamp;

  function freshPlane() {
    return {
      x: 0, y: 225, z: -1180,          // airborne over the south fields, heading north
      heading: 0, pitch: 0.02, roll: 0, // radians; heading 0 = north, clockwise
      speed: 52, vy: 0, throttle: 0.72,
      flaps: 0, gear: true, prop: 0, stalled: false, onGround: false
    };
  }
  S.freshPlane = freshPlane;

  // Orthonormal basis for a heading/pitch/roll attitude.
  function basis(heading, pitch, roll) {
    var sh = Math.sin(heading), ch = Math.cos(heading);
    var sp = Math.sin(pitch), cp = Math.cos(pitch);
    var fwd = { x: sh * cp, y: sp, z: ch * cp };
    var right0 = { x: ch, y: 0, z: -sh };
    var up0 = { // fwd x right = up (heading north: (0,0,1) x (1,0,0) = (0,1,0))
      x: fwd.y * right0.z - fwd.z * right0.y,
      y: fwd.z * right0.x - fwd.x * right0.z,
      z: fwd.x * right0.y - fwd.y * right0.x
    };
    var cr = Math.cos(roll), sr = Math.sin(roll);
    return {
      fwd: fwd,
      right: { x: right0.x * cr + up0.x * sr, y: right0.y * cr + up0.y * sr, z: right0.z * cr + up0.z * sr },
      up: { x: up0.x * cr - right0.x * sr, y: up0.y * cr - right0.y * sr, z: up0.z * cr - right0.z * sr }
    };
  }
  S.basis = basis;

  // input: {pitch:-1..1 (pull +), roll:-1..1 (right +), rudder, throttleDelta}
  function stepFlight(p, input, dt, time) {
    p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);

    // Controls bite harder with airspeed; a stalled wing goes mushy and drops.
    var authority = clamp(p.speed / 46, 0.35, 1.15);
    var targetRoll = input.roll * 1.05;
    p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.4 * authority);
    if (!input.roll) p.roll *= Math.pow(0.55, dt); // gentle self-levelling
    var targetPitch = input.pitch * 0.42;
    p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.0 * authority);
    if (!input.pitch) p.pitch += (0.0 - p.pitch) * Math.min(1, dt * 0.9);

    var stallSpeed = p.flaps ? 24 : 31;
    p.stalled = p.speed < stallSpeed && !p.onGround;
    if (p.stalled) p.pitch -= dt * 0.55; // nose drops until speed returns

    // Banked turn plus a touch of rudder yaw.
    var turn = Math.tan(clamp(p.roll, -1.2, 1.2)) * 9.81 / Math.max(p.speed, 18);
    p.heading += (turn + input.rudder * 0.22) * dt;
    if (p.heading > Math.PI) p.heading -= Math.PI * 2;
    if (p.heading < -Math.PI) p.heading += Math.PI * 2;

    // Thrust vs drag; climbing bleeds speed, diving gains it. Flaps/gear drag.
    var drag = 0.0038 * p.speed * p.speed + (p.flaps ? 1.35 : 0) + (p.gear ? 0.65 : 0);
    var accel = p.throttle * 15.5 - drag - Math.sin(p.pitch) * 9.4;
    p.speed = clamp(p.speed + accel * dt, 8, 108);

    var b = basis(p.heading, p.pitch, p.roll);
    var liftSink = p.stalled ? -7.5 : (p.flaps ? 0.45 : 0);
    p.vy = b.fwd.y * p.speed * 0.92 + liftSink;
    // Valley breeze with slow gusts, pushing the airframe sideways.
    var windX = 3.2 + Math.sin(time * 0.35) * 1.6;
    var windZ = 1.4 + Math.cos(time * 0.27) * 1.1;
    p.wind = Math.hypot(windX, windZ);
    p.x += (b.fwd.x * p.speed + windX) * dt;
    p.z += (b.fwd.z * p.speed + windZ) * dt;
    p.y += p.vy * dt;
    p.prop += dt * (6 + p.throttle * 46);
    // Soft world edge: a kind updraft turns you back toward the valley.
    var edge = Math.hypot(p.x, p.z - 200);
    if (edge > 3600) { p.heading += dt * 0.5; p.y += dt * 4; }
    p.y = Math.min(p.y, 980);
    return p;
  }
  S.stepFlight = stepFlight;

  function headingDeg(p) {
    var d = p.heading * 180 / Math.PI;
    return ((d % 360) + 360) % 360;
  }
  S.headingDeg = headingDeg;
})();
