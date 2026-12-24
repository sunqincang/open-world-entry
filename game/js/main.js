/* Emberfall Vale — game loop: movement, driving, commissions, camera.
   ?shot=1..4 stages the four press screenshots; normal play starts at
   golden hour and the light fades as commissions are completed. */
(function () {
  'use strict';
  var EV = window.EV;
  var params = new URLSearchParams(window.location.search);
  var shot = parseInt(params.get('shot') || '0', 10);

  var canvas = document.getElementById('scene');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1900);

  EV.ui.init();
  var world = EV.buildWorld(scene);
  var courier = EV.buildCourier(scene);
  var keepers = EV.buildKeepers(scene);
  var jeep = EV.buildJeep(scene);

  var state = {
    x: EV.START.x, z: EV.START.z, y: 0, vy: 0, heading: 1.79,
    phase: 0, speed01: 0, grounded: true,
    driving: false,
    jeepX: EV.JEEP_START.x, jeepZ: EV.JEEP_START.z, jeepHeading: EV.JEEP_START.heading,
    jeepSpeed: 0, steer: 0, wheelSpin: 0,
    questIndex: 0, questPhase: 'collect', carrying: false,
    delivered: 0, coins: 0, legStart: 1,
    daylight: 0.04, mapOpen: false, introDone: false,
    camYaw: -1.32, camPitch: 0.34, camDist: 15,
    time: 0, fps: 0
  };
  state.y = EV.groundAt(state.x, state.z);

  function currentQuest() {
    return state.questIndex < EV.QUESTS.length ? EV.QUESTS[state.questIndex] : null;
  }
  function targetPlace() {
    var q = currentQuest();
    if (!q) return null;
    return EV.placeById(state.questPhase === 'collect' ? q.from : q.to);
  }
  function targetSpot() {
    var place = targetPlace();
    return place ? EV.keeperSpot(place) : null;
  }
  function focusPos() {
    return state.driving
      ? { x: state.jeepX, z: state.jeepZ }
      : { x: state.x, z: state.z };
  }
  function refreshQuestUI() {
    EV.ui.setQuest(currentQuest(), state.questIndex, state.questPhase);
    EV.ui.setTally(state.delivered, state.coins);
    var place = targetPlace(), spot = targetSpot();
    if (place && spot) {
      world.guides.setTarget(spot.x, spot.z, place.color);
      var f = focusPos();
      state.legStart = Math.max(12, Math.hypot(spot.x - f.x, spot.z - f.z));
    } else {
      world.guides.hide();
    }
    courier.parcel.visible = state.carrying && !state.driving;
  }
  function interact() {
    var q = currentQuest(), spot = targetSpot(), f = focusPos();
    if (q && spot && Math.hypot(spot.x - f.x, spot.z - f.z) < 6.2) {
      var from = EV.placeById(q.from), to = EV.placeById(q.to);
      if (state.questPhase === 'collect') {
        state.questPhase = 'deliver';
        state.carrying = true;
        EV.audio.collect();
        EV.ui.toast('Parcel collected', from.keeper + ' → ' + to.name + ' · +' + q.reward + ' coins on delivery');
      } else {
        state.carrying = false;
        state.delivered += 1;
        state.coins += q.reward;
        state.questIndex += 1;
        state.questPhase = 'collect';
        EV.audio.deliver();
        EV.ui.toast('Parcel delivered: ' + to.name,
          to.keeper + ' signed for it · +' + q.reward + ' coins');
        if (!currentQuest()) {
          setTimeout(function () {
            EV.ui.toast('All seven commissions complete', 'The vale glows ember-red tonight');
          }, 4600);
        }
      }
      refreshQuestUI();
      return true;
    }
    if (state.driving) {
      state.driving = false;
      state.jeepSpeed = 0;
      var side = state.jeepHeading + Math.PI / 2;
      state.x = state.jeepX + Math.sin(side) * 3.1;
      state.z = state.jeepZ + Math.cos(side) * 3.1;
      state.y = EV.groundAt(state.x, state.z);
      state.heading = state.jeepHeading;
      EV.audio.setEngine(0, false);
      refreshQuestUI();
      return true;
    }
    if (Math.hypot(state.jeepX - state.x, state.jeepZ - state.z) < 5.6) {
      state.driving = true;
      EV.ui.toast('Behind the wheel', 'W / S drive · A / D steer · E step out');
      refreshQuestUI();
      return true;
    }
    return false;
  }

  /* ---------- input ---------- */
  var keys = {};
  function dismissIntro() {
    if (!state.introDone) {
      state.introDone = true;
      EV.ui.hideIntro();
    }
  }
  window.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    keys[k] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) >= 0) ev.preventDefault();
    dismissIntro();
    if (k === 'e' && !ev.repeat) interact();
    if (k === 'm' && !ev.repeat) toggleMap();
    if (k === 'escape' && state.mapOpen) toggleMap();
  });
  window.addEventListener('keyup', function (ev) { keys[ev.key.toLowerCase()] = false; });
  function toggleMap() {
    state.mapOpen = !state.mapOpen;
    var q = currentQuest();
    var questText = q
      ? q.title + ' — ' + (state.questPhase === 'collect'
          ? 'collect from ' + EV.placeById(q.from).keeper + ' at ' + EV.placeById(q.from).name
          : 'deliver to ' + EV.placeById(q.to).keeper + ' at ' + EV.placeById(q.to).name) +
        ' (+' + q.reward + ' coins)'
      : 'All seven commissions delivered. The vale is yours to wander.';
    var spot = targetSpot(), f = focusPos();
    var routeText = spot
      ? 'Follow the dashed route and the light pillar. Roads are fastest in the jeep; ' +
        'the river is crossable at the two stone bridges. About ' +
        Math.round(Math.hypot(spot.x - f.x, spot.z - f.z)) + ' m to go.'
      : 'No route set — pick a landmark and enjoy the dusk.';
    EV.ui.setBigMap(state.mapOpen, questText, routeText);
  }
  var dragging = false, lastPX = 0, lastPY = 0;
  canvas.addEventListener('pointerdown', function (ev) {
    dragging = true; lastPX = ev.clientX; lastPY = ev.clientY;
    dismissIntro();
  });
  window.addEventListener('pointerup', function () { dragging = false; });
  window.addEventListener('pointermove', function (ev) {
    if (!dragging) return;
    state.camYaw -= (ev.clientX - lastPX) * 0.0052;
    state.camPitch = EV.clamp(state.camPitch + (ev.clientY - lastPY) * 0.004, 0.06, 1.15);
    lastPX = ev.clientX; lastPY = ev.clientY;
  });
  window.addEventListener('wheel', function (ev) {
    state.camDist = EV.clamp(state.camDist + ev.deltaY * 0.02, 7, 34);
  }, { passive: true });
  document.getElementById('sound-btn').addEventListener('click', function () {
    EV.ui.setSoundLabel(EV.audio.toggle());
  });
  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ---------- movement ---------- */
  function collide(x, z, radius) {
    for (var i = 0; i < EV.colliders.length; i++) {
      var c = EV.colliders[i];
      var dx = x - c.x, dz = z - c.z;
      var rr = c.r + radius;
      var d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 0.0001) {
        var d = Math.sqrt(d2);
        x = c.x + (dx / d) * rr;
        z = c.z + (dz / d) * rr;
      }
    }
    var r = Math.hypot(x, z);
    if (r > 244) { x *= 244 / r; z *= 244 / r; }
    return { x: x, z: z };
  }
  var stepTimer = 0;
  function updateOnFoot(dt) {
    var fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
    var strafe = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
    var moving = fwd !== 0 || strafe !== 0;
    var speed = keys.shift ? 11.6 : 7.0;
    if (EV.inWater(state.x, state.z)) speed *= 0.48;
    if (moving) {
      var camFwdX = -Math.sin(state.camYaw), camFwdZ = -Math.cos(state.camYaw);
      var camRightX = -camFwdZ, camRightZ = camFwdX;
      var mx = camFwdX * fwd + camRightX * strafe;
      var mz = camFwdZ * fwd + camRightZ * strafe;
      var inv = 1 / Math.hypot(mx, mz);
      mx *= inv; mz *= inv;
      var targetHeading = Math.atan2(mx, mz);
      var dh = targetHeading - state.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      state.heading += dh * Math.min(1, dt * 11);
      var next = collide(state.x + mx * speed * dt, state.z + mz * speed * dt, 0.55);
      state.x = next.x; state.z = next.z;
      state.phase += dt * speed * 1.55;
      state.speed01 = EV.lerp(state.speed01, keys.shift ? 1 : 0.62, dt * 8);
      stepTimer -= dt;
      if (stepTimer <= 0 && state.grounded) {
        stepTimer = keys.shift ? 0.3 : 0.42;
        if (EV.inWater(state.x, state.z)) EV.audio.splash(); else EV.audio.step();
      }
    } else {
      state.speed01 = EV.lerp(state.speed01, 0, dt * 8);
    }
    var ground = EV.groundAt(state.x, state.z);
    if (keys[' '] && state.grounded) {
      state.vy = 7.4;
      state.grounded = false;
    }
    if (!state.grounded) {
      state.vy -= 21 * dt;
      state.y += state.vy * dt;
      if (state.y <= ground) {
        state.y = ground; state.vy = 0; state.grounded = true;
      }
    } else {
      state.y = EV.lerp(state.y, ground, Math.min(1, dt * 16));
    }
    courier.group.visible = true;
    courier.group.scale.set(1, 1, 1);
    courier.group.position.set(state.x, state.y, state.z);
    courier.group.rotation.y = state.heading;
    EV.animatePerson(courier, state.phase, state.speed01, state.time, state.carrying);
    courier.parcel.visible = state.carrying;
  }
  function updateDriving(dt) {
    var throttle = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
    var steerInput = (keys.a || keys.arrowleft ? 1 : 0) - (keys.d || keys.arrowright ? 1 : 0);
    var onRoad = EV.nearRoad(state.jeepX, state.jeepZ, 6.5) ||
      EV.bridgeHeightAt(state.jeepX, state.jeepZ) > EV.WATER_Y + 0.4;
    var maxSpeed = onRoad ? 27 : 15;
    if (EV.inWater(state.jeepX, state.jeepZ)) maxSpeed = 6;
    if (throttle > 0) state.jeepSpeed += 13.5 * dt;
    else if (throttle < 0) state.jeepSpeed -= (state.jeepSpeed > 0.5 ? 24 : 8) * dt;
    state.jeepSpeed -= state.jeepSpeed * (onRoad ? 0.32 : 0.85) * dt;
    if (keys[' ']) state.jeepSpeed -= state.jeepSpeed * 2.6 * dt;
    state.jeepSpeed = EV.clamp(state.jeepSpeed, -8, maxSpeed);
    if (Math.abs(state.jeepSpeed) < 0.04 && throttle === 0) state.jeepSpeed = 0;
    state.steer = EV.lerp(state.steer, steerInput * 0.52, Math.min(1, dt * 7));
    if (Math.abs(state.jeepSpeed) > 0.05) {
      state.jeepHeading += state.steer * state.jeepSpeed * dt * 0.085;
    }
    var nx = state.jeepX + Math.sin(state.jeepHeading) * state.jeepSpeed * dt;
    var nz = state.jeepZ + Math.cos(state.jeepHeading) * state.jeepSpeed * dt;
    var next = collide(nx, nz, 1.7);
    if (Math.hypot(next.x - nx, next.z - nz) > 0.4) state.jeepSpeed *= 0.45;
    state.jeepX = next.x; state.jeepZ = next.z;
    state.x = state.jeepX; state.z = state.jeepZ;
    state.heading = state.jeepHeading;
    state.wheelSpin += state.jeepSpeed * dt / 0.62;
    EV.audio.setEngine(Math.abs(state.jeepSpeed) / 27, true);
  }
  function placeJeep(dt) {
    var y = EV.groundAt(state.jeepX, state.jeepZ);
    var fx = Math.sin(state.jeepHeading), fz = Math.cos(state.jeepHeading);
    var ahead = EV.groundAt(state.jeepX + fx * 2.1, state.jeepZ + fz * 2.1);
    var behind = EV.groundAt(state.jeepX - fx * 2.1, state.jeepZ - fz * 2.1);
    var left = EV.groundAt(state.jeepX + fz * 1.2, state.jeepZ - fx * 1.2);
    var right = EV.groundAt(state.jeepX - fz * 1.2, state.jeepZ + fx * 1.2);
    jeep.group.position.set(state.jeepX, y + 0.06, state.jeepZ);
    jeep.group.rotation.set(0, state.jeepHeading, 0);
    jeep.group.rotateX(Math.atan2(behind - ahead, 4.2) * 0.82);
    jeep.group.rotateZ(Math.atan2(left - right, 2.4) * 0.6);
    jeep.wheels.forEach(function (wheel) {
      wheel.pivot.rotation.y = wheel.front ? state.steer : 0;
      wheel.tyre.rotation.x = state.wheelSpin;
      wheel.hubcap.rotation.x = state.wheelSpin;
    });
    jeep.headlight.intensity = state.daylight > 0.42 ? 1.5 : 0;
    if (state.driving) {
      courier.group.visible = true;
      courier.group.scale.set(0.8, 0.8, 0.8);
      courier.group.position.set(
        state.jeepX - fx * 0.25, y + 0.42, state.jeepZ - fz * 0.25);
      courier.group.rotation.y = state.jeepHeading;
      courier.legL.rotation.x = -1.35;
      courier.legR.rotation.x = -1.35;
      courier.armL.rotation.x = -0.95;
      courier.armR.rotation.x = -0.95;
      courier.parcel.visible = false;
    }
    void dt;
  }

  /* ---------- staged screenshots ---------- */
  function stageShot(n) {
    state.introDone = true;
    EV.ui.hideIntro();
    EV.ui.els.controls.classList.add('hidden');
    if (n === 1) {
      state.daylight = 0.05;
      state.questIndex = 1; state.questPhase = 'deliver'; state.carrying = true;
      state.delivered = 1; state.coins = 65;
      state.x = EV.START.x; state.z = EV.START.z; state.heading = 1.72;
      state.jeepX = EV.START.x + 6.5; state.jeepZ = EV.START.z - 6;
      state.jeepHeading = 2.05;
      state.camYaw = -1.42; state.camPitch = 0.15; state.camDist = 16;
    } else if (n === 2) {
      state.daylight = 0.22;
      state.questIndex = 1; state.questPhase = 'deliver'; state.carrying = true;
      state.delivered = 1; state.coins = 65;
      state.x = EV.START.x; state.z = EV.START.z;
      toggleMap();
    } else if (n === 3) {
      state.daylight = 0.72;
      state.questIndex = 4; state.questPhase = 'collect';
      state.delivered = 4; state.coins = 345;
      var shrine = EV.placeById('shrine');
      var spot = EV.keeperSpot(shrine);
      state.x = spot.x - 3.6; state.z = spot.z + 2.4;
      state.heading = Math.atan2(spot.x - state.x, spot.z - state.z);
      state.jeepX = shrine.x - 20; state.jeepZ = shrine.z + 16; state.jeepHeading = 0.8;
      state.camYaw = 0.3;
      state.camPitch = 0.16; state.camDist = 18;
      EV.ui.toast('Parcel delivered: Ember Shrine', 'Sister Wren signed for it · +80 coins');
      setTimeout(function () {
        EV.ui.toast('Parcel delivered: Ember Shrine', 'Sister Wren signed for it · +80 coins');
      }, 2600);
    } else if (n === 4) {
      state.daylight = 0.34;
      state.questIndex = 1; state.questPhase = 'deliver'; state.carrying = true;
      state.delivered = 1; state.coins = 65;
      state.driving = true;
      state.jeepX = 84; state.jeepZ = -18.4; state.jeepHeading = Math.PI / 2 - 0.05;
      state.jeepSpeed = 16.1; state.steer = 0.06;
      state.x = state.jeepX; state.z = state.jeepZ;
      state.camYaw = -0.92; state.camPitch = 0.2; state.camDist = 18;
    }
    state.y = EV.groundAt(state.x, state.z);
    refreshQuestUI();
    if (n === 3) {
      var spot3 = targetSpot();
      if (spot3) world.guides.setTarget(spot3.x, spot3.z, '#e87a9a');
    }
  }

  /* ---------- main loop ---------- */
  var clock = new THREE.Clock();
  var camPos = new THREE.Vector3(state.x - 14, state.y + 8, state.z + 6);
  var frames = 0, fpsTimer = 0, hudTick = 0;
  function promptText() {
    var q = currentQuest(), spot = targetSpot(), f = focusPos();
    if (q && spot && Math.hypot(spot.x - f.x, spot.z - f.z) < 6.2) {
      return state.questPhase === 'collect'
        ? 'Collect the parcel from ' + EV.placeById(q.from).keeper
        : 'Hand the parcel to ' + EV.placeById(q.to).keeper + ' (+' + q.reward + ' coins)';
    }
    if (state.driving) return 'Step out of the jeep';
    if (Math.hypot(state.jeepX - state.x, state.jeepZ - state.z) < 5.6) return 'Drive the jeep';
    return null;
  }
  function tick() {
    requestAnimationFrame(tick);
    var dt = Math.min(clock.getDelta(), 0.1);
    state.time += dt;
    frames++; fpsTimer += dt;
    if (fpsTimer >= 0.5) { state.fps = Math.round(frames / fpsTimer); frames = 0; fpsTimer = 0; }

    if (!shot) {
      state.daylight = EV.clamp(state.daylight + dt / 420, 0, 1);
    }
    world.setDaylight(state.daylight);
    EV.ui.setClock(world.clockLabel());

    if (state.driving) updateDriving(dt); else updateOnFoot(dt);
    placeJeep(dt);

    /* keepers idle, markers bob, faces turn toward a nearby courier */
    Object.keys(keepers).forEach(function (id, i) {
      var keeper = keepers[id];
      EV.animatePerson(keeper.person, 0, 0, state.time + i * 1.7, false);
      keeper.marker.rotation.y = state.time * 1.6 + i;
      keeper.marker.position.y = EV.groundAt(keeper.spot.x, keeper.spot.z) + 4.15 +
        Math.sin(state.time * 2 + i * 1.3) * 0.22;
      var f = focusPos();
      if (Math.hypot(f.x - keeper.spot.x, f.z - keeper.spot.z) < 15) {
        keeper.person.group.rotation.y = Math.atan2(f.x - keeper.spot.x, f.z - keeper.spot.z);
      }
    });

    /* camera */
    var f2 = focusPos();
    var focusY = (state.driving ? EV.groundAt(f2.x, f2.z) : state.y) + 2.3;
    var desired = new THREE.Vector3(
      f2.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * state.camDist,
      focusY + Math.sin(state.camPitch) * state.camDist,
      f2.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * state.camDist
    );
    var minY = EV.groundAt(desired.x, desired.z) + 1.6;
    if (desired.y < minY) desired.y = minY;
    camPos.lerp(desired, shot ? 1 : Math.min(1, dt * 5.5));
    camera.position.copy(camPos);
    camera.lookAt(f2.x, focusY, f2.z);

    world.update(dt, state.time, new THREE.Vector3(f2.x, focusY, f2.z));

    /* HUD */
    var spot = targetSpot();
    var place = targetPlace();
    if (spot && place) {
      var dist = Math.hypot(spot.x - f2.x, spot.z - f2.z);
      EV.ui.setDistance(dist, 1 - dist / state.legStart);
      world.guides.update(state.time, f2.x, f2.z, spot.x, spot.z);
    }
    EV.ui.setPrompt(shot ? (shot === 3 ? promptText() : null) : promptText());
    if (shot === 3 && EV.ui.els.toast.classList.contains('hidden')) {
      EV.ui.toast('Parcel delivered: Ember Shrine', 'Sister Wren signed for it · +80 coins');
    }
    EV.ui.setSpeed(state.jeepSpeed * 3.6, state.driving);
    var heading = state.driving ? state.jeepHeading : state.heading;
    var bearing = Math.atan2(Math.sin(heading), -Math.cos(heading));
    var targetBearing = spot
      ? Math.atan2(spot.x - f2.x, -(spot.z - f2.z)) : null;
    hudTick += 1;
    if (hudTick % 3 === 0 || state.mapOpen) {
      EV.ui.drawCompass(bearing, targetBearing);
      var mapState = {
        x: f2.x, z: f2.z, heading: heading, time: state.time,
        driving: state.driving, jeep: { x: state.jeepX, z: state.jeepZ },
        target: spot && place ? { x: spot.x, z: spot.z, placeId: place.id } : null
      };
      EV.ui.drawMap(EV.ui.minimap, 212, EV.ui.miniBase, mapState, false);
      if (state.mapOpen) EV.ui.drawMap(EV.ui.bigmapCtx, 720, EV.ui.mapBase, mapState, true);
    }

    renderer.render(scene, camera);
  }

  if (shot >= 1 && shot <= 4) stageShot(shot);
  else refreshQuestUI();
  tick();

  /* test hooks: state snapshot + scripted interaction for the local rig */
  window.__EV = {
    state: state,
    interact: interact,
    teleport: function (x, z) {
      state.x = x; state.z = z; state.y = EV.groundAt(x, z);
      state.driving = false;
    },
    snapshot: function () {
      return {
        x: state.x, z: state.z, driving: state.driving,
        questIndex: state.questIndex, questPhase: state.questPhase,
        carrying: state.carrying, delivered: state.delivered, coins: state.coins,
        jeepSpeed: state.jeepSpeed, fps: state.fps, daylight: state.daylight
      };
    }
  };
})();
