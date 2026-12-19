// Sunwing Archipelago — game shell: state, input (keyboard + mouse), main loop,
// camera modes, debug screenshot poses (?shot=cover|cockpit|approach|ring).
(function () {
  'use strict';
  var S = window.SKY;
  var canvas = document.getElementById('sky');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720;

  function fitCanvas() {
    var scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  function freshState() {
    return {
      mode: 'menu', // menu | playing | paused | won | lost
      phase: 'rings', ringIndex: 0, score: 0, elapsed: 0, time: 0,
      plane: S.freshPlane(), camera: 'chase',
      particles: [], trail: [], banner: '', bannerSub: '', bannerUntil: -1,
      endReason: '', landingNote: '', stars: 0,
      startX: 0, startZ: -1180, stallBeepAt: 0
    };
  }
  var state = freshState();
  var keys = {};
  var mouse = { down: false, x: 0, y: 0, steerX: 0, steerY: 0, active: false };

  function startGame() {
    var keepCamera = state.camera;
    state = freshState();
    state.mode = 'playing';
    state.camera = keepCamera;
    S.audio.start(); S.audio.click();
    S.showBanner(state, 'THREAD THE GOLDEN RINGS', 'Ring 1 · Valley Gate — follow the arrow');
  }

  // Debug poses for screenshots: real game state, posed mid-flight, no menu.
  function applyShotPose(name) {
    state = freshState();
    state.mode = 'playing';
    state.time = 12.4; state.elapsed = 38;
    var p = state.plane;
    if (name === 'cover') {
      p.x = 0; p.y = 228; p.z = -980; p.heading = 0.03; p.pitch = 0.03; p.roll = -0.10;
      p.speed = 56; p.throttle = 0.78; p.gear = true; state.score = 0;
    } else if (name === 'cockpit') {
      p.x = 240; p.y = 285; p.z = -160; p.heading = 0.42; p.pitch = 0.02; p.roll = 0.18;
      p.speed = 58; p.throttle = 0.8; p.gear = false;
      state.camera = 'cockpit'; state.ringIndex = 1; state.score = 640; state.elapsed = 74;
    } else if (name === 'approach') {
      p.x = S.RUNWAY.x; p.y = 104; p.z = 930; p.heading = Math.PI; p.pitch = -0.055; p.roll = 0.04;
      p.speed = 39; p.throttle = 0.34; p.gear = true; p.flaps = 1;
      state.phase = 'land'; state.ringIndex = 6; state.score = 3720; state.elapsed = 196;
    } else if (name === 'ring') {
      p.x = 430; p.y = 302; p.z = -60; p.heading = 0.72; p.pitch = 0.05; p.roll = 0.52;
      p.speed = 61; p.throttle = 0.84; p.gear = false;
      state.ringIndex = 1; state.score = 655; state.elapsed = 82;
    } else if (name === 'menu') {
      state.mode = 'menu';
      p.x = 0; p.y = 228; p.z = -980; p.speed = 56; p.throttle = 0.78;
    }
    state.frozen = true; // hold the pose; rendering is still the live game
    window.__sunwing = state;
  }

  var params = new URLSearchParams(window.location.search);
  if (params.get('shot')) applyShotPose(params.get('shot'));
  window.__sunwing = state;
  window.__sunwingStart = startGame;

  function readInput() {
    var pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (keys.ArrowUp) pitch -= 1;      // push: nose down
    if (keys.ArrowDown) pitch += 1;    // pull: nose up (stick convention)
    if (keys.ArrowLeft) roll -= 1;
    if (keys.ArrowRight) roll += 1;
    if (keys.KeyA) rudder -= 1;
    if (keys.KeyD) rudder += 1;
    if (keys.KeyW || keys.ShiftLeft || keys.ShiftRight) throttleDelta += 1;
    if (keys.KeyS || keys.ControlLeft || keys.ControlRight) throttleDelta -= 1;
    if (mouse.down) {
      roll += S.clamp(mouse.steerX, -1, 1);
      pitch += S.clamp(-mouse.steerY, -1, 1);
    }
    return {
      pitch: S.clamp(pitch, -1, 1), roll: S.clamp(roll, -1, 1),
      rudder: rudder, throttleDelta: throttleDelta
    };
  }

  function update(dt) {
    state.time += dt;
    if (state.mode === 'menu') {
      // Attract flight behind the menu: gentle autopilot straight and level.
      S.stepFlight(state.plane, { pitch: 0, roll: Math.sin(state.time * 0.24) * 0.24, rudder: 0, throttleDelta: 0 }, dt, state.time);
      if (state.plane.z > 1500) { state.plane = S.freshPlane(); state.trail = []; }
      S.stepParticles(state, dt);
      return;
    }
    if (state.mode !== 'playing') { S.stepParticles(state, dt); return; }
    state.elapsed += dt;
    S.stepFlight(state.plane, readInput(), dt, state.time);
    S.stepParticles(state, dt);
    if (state.plane.stalled && state.time > state.stallBeepAt) {
      state.stallBeepAt = state.time + 0.85;
      S.audio.stall();
    }
    var event = S.checkMission(state, dt);
    if (event === 'ring' || event === 'final-ring') S.audio.ring(state.ringIndex);
    if (event === 'landed') { state.mode = 'won'; S.audio.fanfare(); }
    if (event === 'crashed') { state.mode = 'lost'; S.audio.crash(); }
    S.audio.update(state.plane, state.mode === 'playing');
  }

  function draw() {
    S.renderWorld(ctx, W, H, state);
    if (state.mode === 'menu') {
      S.drawHUD(ctx, W, H, state);
      S.drawMenu(ctx, W, H, state);
    } else if (state.mode === 'won' || state.mode === 'lost') {
      S.drawHUD(ctx, W, H, state);
      S.drawEnd(ctx, W, H, state);
    } else {
      S.drawHUD(ctx, W, H, state);
      if (state.mode === 'paused') S.drawPause(ctx, W, H);
    }
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!state.frozen) update(dt);
    draw();
    window.__sunwing = state;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === 'Enter' && state.mode !== 'playing') startGame();
    if (e.code === 'KeyR' && state.mode !== 'menu') startGame();
    if (e.code === 'KeyP') {
      if (state.mode === 'playing') state.mode = 'paused';
      else if (state.mode === 'paused') state.mode = 'playing';
    }
    if (e.code === 'KeyC') {
      state.camera = state.camera === 'chase' ? 'cockpit' : state.camera === 'cockpit' ? 'tower' : 'chase';
      S.showBanner(state, state.camera.toUpperCase() + ' CAMERA', '');
    }
    if (e.code === 'KeyF' && state.mode === 'playing') {
      state.plane.flaps = state.plane.flaps ? 0 : 1;
      S.audio.gear();
      S.showBanner(state, state.plane.flaps ? 'FLAPS DOWN' : 'FLAPS UP', '');
    }
    if (e.code === 'KeyG' && state.mode === 'playing') {
      state.plane.gear = !state.plane.gear;
      S.audio.gear();
      S.showBanner(state, state.plane.gear ? 'GEAR DOWN ✓' : 'GEAR UP', '');
    }
    if (e.code === 'KeyM') S.showBanner(state, S.audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', '');
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  function canvasPoint(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
  }
  canvas.addEventListener('pointerdown', function (e) {
    var pt = canvasPoint(e);
    S.audio.start();
    var btn = state._menuButton;
    if (state.mode !== 'playing' && btn && pt.x >= btn.x && pt.x <= btn.x + btn.w &&
        pt.y >= btn.y && pt.y <= btn.y + btn.h) {
      startGame();
      return;
    }
    mouse.down = true; mouse.x = pt.x; mouse.y = pt.y;
    mouse.steerX = 0; mouse.steerY = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!mouse.down) return;
    var pt = canvasPoint(e);
    mouse.steerX = (pt.x - mouse.x) / 190;
    mouse.steerY = (pt.y - mouse.y) / 160;
  });
  function endPointer() { mouse.down = false; mouse.steerX = 0; mouse.steerY = 0; }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (state.mode === 'playing') {
      state.plane.throttle = S.clamp(state.plane.throttle - Math.sign(e.deltaY) * 0.07, 0, 1);
    }
  }, { passive: false });
})();
