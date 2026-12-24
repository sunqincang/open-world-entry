/* Emberfall Vale — world building: terrain, sky, water, roads, villages.
   All geometry is procedural low-poly; instancing keeps the forest cheap. */
(function () {
  'use strict';
  var EV = window.EV;
  var rand = EV.rng(20261224);

  EV.colliders = [];
  EV.windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe2ae, emissive: 0xffb45e, emissiveIntensity: 0.55, roughness: 0.4
  });
  EV.lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d0, emissive: 0xffc978, emissiveIntensity: 1.1, roughness: 0.3
  });

  function mat(color, rough) {
    return new THREE.MeshStandardMaterial({
      color: color, roughness: rough == null ? 0.92 : rough, flatShading: true
    });
  }
  EV.mat = mat;

  function add(parent, geo, material, x, y, z, ry) {
    var m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  EV.addMesh = add;
  function box(parent, w, h, d, material, x, y, z, ry) {
    return add(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z, ry);
  }
  EV.box = box;

  /* ---------- sky, sun, stars, clouds ---------- */
  function glowTexture(inner, outer) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, inner); grad.addColorStop(1, outer);
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  EV.dotTexture = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');

  function buildSky(scene) {
    var uniforms = {
      topColor: { value: new THREE.Color(0x3d4479) },
      midColor: { value: new THREE.Color(0xc96a7d) },
      horizonColor: { value: new THREE.Color(0xffab63) },
      sunDir: { value: new THREE.Vector3(-0.62, 0.24, -0.45).normalize() },
      sunColor: { value: new THREE.Color(0xffd9a0) },
      sunGlow: { value: 1 }
    };
    var sky = new THREE.Mesh(
      new THREE.SphereGeometry(880, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position);' +
          ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor;' +
          'uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunGlow; varying vec3 vDir;' +
          'void main(){ float h = clamp(vDir.y, -0.08, 1.0);' +
          ' vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.13, h));' +
          ' col = mix(col, topColor, smoothstep(0.1, 0.42, h));' +
          ' float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);' +
          ' col += sunColor * sunGlow * (pow(s, 220.0) * 1.15 + pow(s, 9.0) * 0.34);' +
          ' gl_FragColor = vec4(col, 1.0); }'
      })
    );
    scene.add(sky);

    /* Stars: small round points, faint at golden hour, bright at night. */
    var starGeo = new THREE.BufferGeometry();
    var pos = [];
    var sr = EV.rng(777);
    for (var i = 0; i < 900; i++) {
      var theta = sr() * Math.PI * 2;
      var y = 0.14 + sr() * 0.86;
      var rr = Math.sqrt(1 - y * y) * 840;
      pos.push(Math.cos(theta) * rr, y * 840, Math.sin(theta) * rr);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    var starMat = new THREE.PointsMaterial({
      size: 2.1, sizeAttenuation: false, map: EV.dotTexture, transparent: true,
      opacity: 0.16, depthWrite: false, fog: false, color: 0xfff4dc
    });
    scene.add(new THREE.Points(starGeo, starMat));

    var sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,224,170,0.95)', 'rgba(255,150,80,0)'),
      transparent: true, depthWrite: false, fog: false
    }));
    sunSprite.scale.set(175, 175, 1);
    scene.add(sunSprite);

    var clouds = new THREE.Group();
    var cloudMat = new THREE.MeshBasicMaterial({
      color: 0xc9859b, transparent: true, opacity: 0.42
    });
    var cr = EV.rng(4242);
    for (var c = 0; c < 16; c++) {
      var cloud = new THREE.Group();
      var puffs = 3 + Math.floor(cr() * 3);
      for (var p = 0; p < puffs; p++) {
        var puff = new THREE.Mesh(new THREE.IcosahedronGeometry(9 + cr() * 13, 0), cloudMat);
        puff.position.set(p * 15 - puffs * 7 + cr() * 6, cr() * 4, cr() * 10 - 5);
        puff.scale.y = 0.42;
        cloud.add(puff);
      }
      var ang = cr() * Math.PI * 2, rad = 240 + cr() * 330;
      cloud.position.set(Math.cos(ang) * rad, 165 + cr() * 70, Math.sin(ang) * rad);
      cloud.rotation.y = cr() * Math.PI;
      clouds.add(cloud);
    }
    scene.add(clouds);
    return { uniforms: uniforms, starMat: starMat, sunSprite: sunSprite, clouds: clouds };
  }

  /* ---------- terrain & water ---------- */
  function buildTerrain(scene) {
    var size = 580, seg = 168;
    var geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var p = geo.attributes.position;
    var i, x, z, h;
    for (i = 0; i < p.count; i++) {
      x = p.getX(i); z = p.getZ(i);
      p.setY(i, EV.heightAt(x, z));
    }
    geo.computeVertexNormals();
    var n = geo.attributes.normal;
    var colors = new Float32Array(p.count * 3);
    var cGrassA = new THREE.Color(0x4f8448), cGrassB = new THREE.Color(0x7ba354);
    var cDry = new THREE.Color(0xa88f56), cSand = new THREE.Color(0xd9be82);
    var cRock = new THREE.Color(0x6d6280), cPeak = new THREE.Color(0xb9b2cc);
    var cBed = new THREE.Color(0x5d7d68), tmp = new THREE.Color();
    var nr = EV.rng(99);
    var jitter = [];
    for (i = 0; i < p.count; i++) jitter.push(nr());
    for (i = 0; i < p.count; i++) {
      x = p.getX(i); z = p.getZ(i); h = p.getY(i);
      var slope = 1 - n.getY(i);
      var mixv = 0.5 + 0.5 * Math.sin(x * 0.045 + z * 0.03) * Math.cos(z * 0.05 - x * 0.02);
      tmp.copy(cGrassA).lerp(cGrassB, mixv);
      tmp.lerp(cDry, EV.smooth(9, 17, h) * 0.55);
      if (h < EV.WATER_Y + 0.85) tmp.lerp(cSand, EV.smooth(EV.WATER_Y + 0.85, EV.WATER_Y + 0.15, h));
      if (h < EV.WATER_Y - 0.4) tmp.lerp(cBed, 0.65);
      tmp.lerp(cRock, EV.smooth(0.16, 0.42, slope));
      tmp.lerp(cPeak, EV.smooth(30, 46, h));
      var j = 0.94 + jitter[i] * 0.12;
      colors[i * 3] = tmp.r * j; colors[i * 3 + 1] = tmp.g * j; colors[i * 3 + 2] = tmp.b * j;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 1, flatShading: true
    }));
    terrain.receiveShadow = true;
    scene.add(terrain);

    /* distant silhouette peaks beyond the rim */
    var peakMat = mat(0x554c78);
    var pr = EV.rng(31337);
    for (i = 0; i < 26; i++) {
      var ang = (i / 26) * Math.PI * 2 + pr() * 0.16;
      var rad = 460 + pr() * 130;
      var peakH = 58 + pr() * 58;
      var peak = add(scene, new THREE.ConeGeometry(72 + pr() * 55, peakH, 5), peakMat,
        Math.cos(ang) * rad, peakH / 2 - 20, Math.sin(ang) * rad, pr() * Math.PI);
      peak.castShadow = false; peak.receiveShadow = false;
    }

    /* river ribbon + lake */
    var waterMat = new THREE.MeshStandardMaterial({
      color: 0x1f6f9c, roughness: 0.18, metalness: 0.1,
      transparent: true, opacity: 0.84, flatShading: true
    });
    var verts = [], idx = [], steps = 90;
    for (i = 0; i <= steps; i++) {
      z = -280 + (476 * i) / steps;
      x = EV.riverX(z);
      verts.push(x - 11, EV.WATER_Y, z, x + 11, EV.WATER_Y, z);
      if (i < steps) {
        var a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    var riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    riverGeo.setIndex(idx);
    riverGeo.computeVertexNormals();
    var river = new THREE.Mesh(riverGeo, waterMat);
    river.receiveShadow = true;
    scene.add(river);
    var lake = new THREE.Mesh(new THREE.CircleGeometry(EV.LAKE.r + 8, 36), waterMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(EV.LAKE.x, EV.WATER_Y, EV.LAKE.z);
    lake.receiveShadow = true;
    scene.add(lake);
    return waterMat;
  }

  /* ---------- roads & bridges ---------- */
  EV.roadSamples = [];
  function ribbon(points, width, material, yOff) {
    var curve = new THREE.CatmullRomCurve3(points.map(function (pt) {
      return new THREE.Vector3(pt[0], 0, pt[1]);
    }));
    var samples = Math.max(24, Math.floor(curve.getLength() / 3));
    var verts = [], idx = [];
    for (var i = 0; i <= samples; i++) {
      var t = i / samples;
      var pos = curve.getPoint(t);
      var tan = curve.getTangent(t);
      var nx = -tan.z, nz = tan.x;
      var inv = 1 / Math.max(0.001, Math.hypot(nx, nz));
      nx *= inv; nz *= inv;
      var lx = pos.x + nx * width / 2, lz = pos.z + nz * width / 2;
      var rx = pos.x - nx * width / 2, rz = pos.z - nz * width / 2;
      verts.push(lx, EV.groundAt(lx, lz) + yOff, lz, rx, EV.groundAt(rx, rz) + yOff, rz);
      EV.roadSamples.push([pos.x, pos.z]);
      if (i < samples) {
        var a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }
  function nearRoad(x, z, dist) {
    var d2 = dist * dist;
    for (var i = 0; i < EV.roadSamples.length; i++) {
      if (EV.dist2(x, z, EV.roadSamples[i][0], EV.roadSamples[i][1]) < d2) return true;
    }
    return false;
  }
  EV.nearRoad = nearRoad;

  function buildBridge(scene, b) {
    var group = new THREE.Group();
    var stone = mat(0x9a8fa3), stoneDark = mat(0x7c7189), wood = mat(0x8a5a3b);
    var dirx = Math.sin(b.angle), dirz = Math.cos(b.angle);
    var sidex = Math.cos(b.angle), sidez = -Math.sin(b.angle);
    var segs = 14;
    for (var i = 0; i < segs; i++) {
      var t0 = -1 + (2 * i) / segs, t1 = -1 + (2 * (i + 1)) / segs;
      var tm = (t0 + t1) / 2;
      var along = tm * b.span / 2;
      var deckY = 3.1 + b.rise * (1 - tm * tm);
      var slope = Math.atan2(-2 * b.rise * tm, b.span / 2);
      var seg = box(group, 7.6, 0.7, b.span / segs + 0.35, stone,
        b.x + dirx * along, deckY - 0.35, b.z + dirz * along, b.angle);
      seg.rotation.x = 0; seg.rotateX(-slope);
      [-3.55, 3.55].forEach(function (off) {
        var rail = box(group, 0.32, 0.32, b.span / segs + 0.3, wood,
          b.x + dirx * along + sidex * off, deckY + 1.05, b.z + dirz * along + sidez * off, b.angle);
        rail.rotateX(-slope);
        box(group, 0.3, 1.15, 0.3, stoneDark,
          b.x + dirx * along + sidex * off, deckY + 0.5, b.z + dirz * along + sidez * off, b.angle);
      });
    }
    [-0.55, 0, 0.55].forEach(function (t) {
      var along = t * b.span / 2;
      var pier = add(group, new THREE.CylinderGeometry(2.1, 2.7, 7, 8), stoneDark,
        b.x + dirx * along, 0.4, b.z + dirz * along);
      pier.castShadow = true;
    });
    [-1, 1].forEach(function (s) {
      var along = s * (b.span / 2 + 1.5);
      [-3.8, 3.8].forEach(function (off) {
        var px = b.x + dirx * along + sidex * off, pz = b.z + dirz * along + sidez * off;
        var post = add(group, new THREE.CylinderGeometry(0.16, 0.2, 3.1, 6), wood,
          px, EV.groundAt(px, pz) + 1.55, pz);
        var lamp = add(group, new THREE.SphereGeometry(0.42, 10, 8), EV.lampMat,
          px, EV.groundAt(px, pz) + 3.3, pz);
        lamp.castShadow = false;
      });
    });
    scene.add(group);
  }

  /* ---------- buildings ---------- */
  var WALLS = [0xe8d3ae, 0xe2c69c, 0xdcc09a, 0xecd9b4, 0xd3b58c];
  var ROOFS = [0xa04430, 0x8c382a, 0xb25438, 0x6a4a7c, 0x3f6d7c];
  function house(parent, x, z, ry, s, wallColor, roofColor) {
    var y = EV.heightAt(x, z);
    var g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = ry;
    var w = 6.4 * s, d = 5.4 * s, h = 3.6 * s;
    box(g, w, h, d, mat(wallColor), 0, h / 2, 0);
    box(g, w + 0.5 * s, 0.35 * s, d + 0.5 * s, mat(0x8a5a3b), 0, h + 0.1 * s, 0);
    var roof = add(g, new THREE.ConeGeometry(Math.hypot(w, d) * 0.62, 2.7 * s, 4),
      mat(roofColor), 0, h + 1.45 * s, 0, Math.PI / 4);
    roof.scale.set(w / Math.hypot(w, d) * 1.42, 1, d / Math.hypot(w, d) * 1.42);
    box(g, 1.05 * s, 2.1 * s, 0.14, mat(0x6e452a), 0, 1.05 * s, d / 2 + 0.05);
    [[-w * 0.3, d / 2 + 0.06], [w * 0.3, d / 2 + 0.06]].forEach(function (win) {
      var pane = box(g, 0.95 * s, 0.95 * s, 0.1, EV.windowMat, win[0], h * 0.58, win[1]);
      pane.castShadow = false;
      box(g, 1.15 * s, 0.16 * s, 0.16, mat(0x8a5a3b), win[0], h * 0.58 + 0.58 * s, win[1]);
    });
    var sideWin = box(g, 0.1, 0.9 * s, 0.9 * s, EV.windowMat, w / 2 + 0.05, h * 0.58, 0);
    sideWin.castShadow = false;
    box(g, 0.7 * s, 1.7 * s, 0.7 * s, mat(0x9a8fa3), w * 0.28, h + 1.7 * s, -d * 0.18);
    parent.add(g);
    EV.colliders.push({ x: x, z: z, r: Math.max(w, d) * 0.58 });
    return g;
  }
  function lampPost(parent, x, z) {
    var y = EV.groundAt(x, z);
    add(parent, new THREE.CylinderGeometry(0.13, 0.18, 3.2, 6), mat(0x5d4630), x, y + 1.6, z);
    var bulb = add(parent, new THREE.SphereGeometry(0.4, 10, 8), EV.lampMat, x, y + 3.4, z);
    bulb.castShadow = false;
    var cap = add(parent, new THREE.ConeGeometry(0.72, 0.55, 6), mat(0x4a3a52), x, y + 3.95, z);
    cap.castShadow = false;
  }
  function signpost(parent, x, z, ry, colors) {
    var y = EV.groundAt(x, z);
    add(parent, new THREE.CylinderGeometry(0.14, 0.18, 3.4, 6), mat(0x6e452a), x, y + 1.7, z);
    colors.forEach(function (c, i) {
      var board = box(parent, 2.5, 0.42, 0.12, mat(c), x, y + 2.95 - i * 0.55, z, ry + i * 0.9 - 0.4);
      board.translateX(0.9);
    });
  }
  function fenceRun(parent, x, z, ry, len) {
    var g = new THREE.Group();
    g.position.set(x, EV.heightAt(x, z), z); g.rotation.y = ry;
    var wood = mat(0x8a6242);
    for (var i = 0; i <= len; i += 2.2) box(g, 0.18, 1.15, 0.18, wood, i - len / 2, 0.55, 0);
    box(g, len, 0.14, 0.1, wood, 0, 0.92, 0);
    box(g, len, 0.14, 0.1, wood, 0, 0.5, 0);
    parent.add(g);
  }

  function villageRing(scene, place, count, radius, seed, scaleBase) {
    var vr = EV.rng(seed);
    for (var i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2 + vr() * 0.5;
      var rad = radius + vr() * 9;
      var x = place.x + Math.cos(ang) * rad;
      var z = place.z + Math.sin(ang) * rad;
      if (EV.inWater(x, z)) continue;
      house(scene, x, z, -ang + Math.PI / 2 + (vr() - 0.5) * 0.5,
        scaleBase + vr() * 0.35, WALLS[Math.floor(vr() * WALLS.length)],
        ROOFS[Math.floor(vr() * ROOFS.length)]);
    }
  }

  function buildVillages(scene, animated) {
    var windmill = EV.placeById('windmill'), town = EV.placeById('bridge');
    var light = EV.placeById('lighthouse'), camp = EV.placeById('pinecamp');
    var shrine = EV.placeById('shrine');

    /* Stonebridge Town: houses, market stalls, well, lamps */
    villageRing(scene, town, 8, 17, 101, 1.0);
    var stallColors = [0xc4553f, 0x4f8c7d, 0xe8b04b, 0x7d5a8c];
    for (var i = 0; i < 4; i++) {
      var sx = town.x - 9 + i * 6, sz = town.z + 10 + (i % 2) * 3;
      var sy = EV.heightAt(sx, sz);
      box(scene, 3.6, 1.1, 2.2, mat(0x8a5a3b), sx, sy + 0.55, sz, 0.15 * (i - 1.5));
      var canopy = box(scene, 4.3, 0.18, 3.1, mat(stallColors[i]), sx, sy + 2.75, sz, 0.15 * (i - 1.5));
      canopy.rotation.z = 0.1;
      [[-1.7, -1.2], [1.7, -1.2], [-1.7, 1.2], [1.7, 1.2]].forEach(function (off) {
        add(scene, new THREE.CylinderGeometry(0.09, 0.09, 2.7, 5), mat(0x6e452a),
          sx + off[0], sy + 1.35, sz + off[1]);
      });
      EV.colliders.push({ x: sx, z: sz, r: 2.3 });
    }
    var wellY = EV.heightAt(town.x, town.z);
    add(scene, new THREE.CylinderGeometry(1.7, 1.9, 1.1, 10), mat(0x9a8fa3), town.x, wellY + 0.55, town.z);
    add(scene, new THREE.CylinderGeometry(1.35, 1.35, 0.2, 10), mat(0x2f83ad, 0.2), town.x, wellY + 1.02, town.z);
    box(scene, 0.22, 2.9, 0.22, mat(0x6e452a), town.x - 1.8, wellY + 1.45, town.z);
    box(scene, 0.22, 2.9, 0.22, mat(0x6e452a), town.x + 1.8, wellY + 1.45, town.z);
    var wellRoof = add(scene, new THREE.ConeGeometry(2.9, 1.4, 4), mat(0xb8563f),
      town.x, wellY + 3.6, town.z, Math.PI / 4);
    wellRoof.scale.set(1.25, 1, 0.8);
    EV.colliders.push({ x: town.x, z: town.z, r: 2.4 });
    lampPost(scene, town.x - 13, town.z - 6);
    lampPost(scene, town.x + 14, town.z + 4);
    lampPost(scene, town.x + 2, town.z - 15);
    signpost(scene, town.x + 16, town.z - 10, 0.4, [0xe8b04b, 0xff8a5c, 0x5ec98a]);

    /* Windmill Hill: tower with turning sails, wheat field, hay bales */
    villageRing(scene, windmill, 5, 19, 202, 0.92);
    var wy = EV.heightAt(windmill.x, windmill.z);
    add(scene, new THREE.CylinderGeometry(3.1, 4.3, 13, 10), mat(0xf2e3c8), windmill.x, wy + 6.5, windmill.z);
    add(scene, new THREE.ConeGeometry(4.1, 3.6, 10), mat(0x9c4a3a), windmill.x, wy + 14.8, windmill.z);
    box(scene, 1.3, 2.4, 0.16, mat(0x6e452a), windmill.x, wy + 1.2, windmill.z + 4.05);
    [[0, 5.5, 3.55], [0, 9.5, 3.2]].forEach(function (win) {
      var pane = box(scene, 1.0, 1.1, 0.12, EV.windowMat,
        windmill.x + win[0], wy + win[1], windmill.z + win[2]);
      pane.castShadow = false;
    });
    var sails = new THREE.Group();
    sails.position.set(windmill.x, wy + 11.6, windmill.z + 3.9);
    for (i = 0; i < 4; i++) {
      var arm = new THREE.Group();
      arm.rotation.z = (i / 4) * Math.PI * 2 + 0.4;
      box(arm, 0.28, 8.6, 0.28, mat(0x6e452a), 0, 4.3, 0);
      var cloth = box(arm, 2.1, 6.4, 0.08, mat(0xf6ead2), 1.25, 4.9, 0.1);
      cloth.castShadow = true;
      sails.add(arm);
    }
    add(sails, new THREE.SphereGeometry(0.75, 10, 8), mat(0x8a5a3b), 0, 0, 0.2);
    scene.add(sails);
    animated.sails = sails;
    EV.colliders.push({ x: windmill.x, z: windmill.z, r: 4.6 });
    var field = new THREE.Mesh(new THREE.CircleGeometry(17, 24), mat(0xd9b95e));
    field.rotation.x = -Math.PI / 2;
    field.position.set(windmill.x + 26, EV.heightAt(windmill.x + 26, windmill.z + 16) + 0.22, windmill.z + 16);
    field.receiveShadow = true;
    scene.add(field);
    for (i = 0; i < 5; i++) {
      var hx = windmill.x + 16 + rand() * 20, hz = windmill.z + 6 + rand() * 20;
      var bale = add(scene, new THREE.CylinderGeometry(1.15, 1.15, 1.7, 10), mat(0xe3c878),
        hx, EV.heightAt(hx, hz) + 1.15, hz, rand() * 3);
      bale.rotation.z = Math.PI / 2;
    }
    fenceRun(scene, windmill.x + 12, windmill.z - 14, 0.5, 20);
    lampPost(scene, windmill.x + 8, windmill.z + 9);

    /* Lighthouse Point: striped tower, rotating beam, keeper's cottage */
    var ly = EV.heightAt(light.x, light.z);
    var stripeCols = [0xf6ead2, 0xc4553f, 0xf6ead2, 0xc4553f, 0xf6ead2];
    for (i = 0; i < 5; i++) {
      var rBot = 3.6 - i * 0.34, rTop = 3.6 - (i + 1) * 0.34;
      add(scene, new THREE.CylinderGeometry(rTop, rBot, 4.4, 12), mat(stripeCols[i]),
        light.x, ly + 2.2 + i * 4.4, light.z);
    }
    add(scene, new THREE.CylinderGeometry(2.5, 2.5, 0.7, 12), mat(0x4a3a52), light.x, ly + 22.35, light.z);
    var lampRoom = add(scene, new THREE.CylinderGeometry(1.55, 1.55, 2.4, 8), EV.lampMat,
      light.x, ly + 23.9, light.z);
    lampRoom.castShadow = false;
    add(scene, new THREE.ConeGeometry(2.3, 2.2, 8), mat(0x4a3a52), light.x, ly + 26.2, light.z);
    box(scene, 1.3, 2.5, 0.16, mat(0x4a3a52), light.x, ly + 1.25, light.z + 3.55);
    var beamPivot = new THREE.Group();
    beamPivot.position.set(light.x, ly + 23.9, light.z);
    var beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe3ae, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    [0, Math.PI].forEach(function (a) {
      var beam = new THREE.Mesh(new THREE.ConeGeometry(7, 74, 12, 1, true), beamMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.x = 37;
      var holder = new THREE.Group();
      holder.rotation.y = a;
      holder.rotation.z = -0.045;
      holder.add(beam);
      beamPivot.add(holder);
    });
    scene.add(beamPivot);
    animated.beam = beamPivot;
    animated.beamMat = beamMat;
    EV.colliders.push({ x: light.x, z: light.z, r: 4.2 });
    house(scene, light.x - 13, light.z + 9, 0.7, 0.95, 0xf2e3c8, 0x4f7d8c);
    house(scene, light.x + 11, light.z + 13, -0.5, 0.85, 0xeed9b8, 0xb8563f);
    lampPost(scene, light.x - 7, light.z + 12);

    /* Pinewood Camp: tents around a fire, log benches, watch platform */
    var cy = EV.heightAt(camp.x, camp.z);
    var tentCols = [0x4f8c7d, 0xc47a45, 0x7d8c4f, 0xb8563f, 0x5a7d9c];
    for (i = 0; i < 5; i++) {
      var ang = (i / 5) * Math.PI * 2 + 0.5;
      var tx = camp.x + Math.cos(ang) * 13, tz = camp.z + Math.sin(ang) * 13;
      var ty = EV.heightAt(tx, tz);
      var tent = add(scene, new THREE.ConeGeometry(3.4, 3.6, 4), mat(tentCols[i]),
        tx, ty + 1.8, tz, -ang + Math.PI / 4);
      tent.scale.set(1, 1, 1.35);
      box(scene, 1.1, 1.7, 0.12, mat(0x3a2c22),
        tx - Math.cos(ang) * 2.6, ty + 0.85, tz - Math.sin(ang) * 2.6, -ang + Math.PI / 2);
      EV.colliders.push({ x: tx, z: tz, r: 3.1 });
    }
    add(scene, new THREE.CylinderGeometry(1.9, 2.2, 0.5, 9), mat(0x6b5a52), camp.x, cy + 0.25, camp.z);
    var fireMat = new THREE.MeshStandardMaterial({
      color: 0xff9a4d, emissive: 0xff7a2e, emissiveIntensity: 2.2, flatShading: true
    });
    var flame = add(scene, new THREE.ConeGeometry(0.95, 2.3, 7), fireMat, camp.x, cy + 1.55, camp.z);
    flame.castShadow = false;
    var flame2 = add(scene, new THREE.ConeGeometry(0.55, 1.6, 7),
      new THREE.MeshStandardMaterial({ color: 0xffd97a, emissive: 0xffc94d, emissiveIntensity: 2.6, flatShading: true }),
      camp.x + 0.3, cy + 1.5, camp.z - 0.2);
    flame2.castShadow = false;
    animated.flames = [flame, flame2];
    for (i = 0; i < 4; i++) {
      var ba = i * Math.PI / 2 + 0.4;
      var bench = add(scene, new THREE.CylinderGeometry(0.42, 0.42, 4.2, 7), mat(0x7a5233),
        camp.x + Math.cos(ba) * 4.6, cy + 0.42, camp.z + Math.sin(ba) * 4.6);
      bench.rotation.z = Math.PI / 2; bench.rotation.y = -ba;
    }
    var fireLight = new THREE.PointLight(0xff9a4d, 1.15, 34, 1.6);
    fireLight.position.set(camp.x, cy + 3, camp.z);
    scene.add(fireLight);
    animated.fireLight = fireLight;
    EV.colliders.push({ x: camp.x, z: camp.z, r: 2.6 });
    house(scene, camp.x - 20, camp.z - 8, 1.1, 0.9, 0xe6cfae, 0x4f7d8c);
    lampPost(scene, camp.x + 9, camp.z - 10);
    signpost(scene, camp.x + 15, camp.z + 4, -0.6, [0xe87a9a, 0x7fe0c3]);

    /* Ember Shrine: torii gate, pagoda, stone lanterns, ribbon tree */
    var sy2 = EV.heightAt(shrine.x, shrine.z);
    var vermilion = mat(0xc4452f);
    [[-3.4], [3.4]].forEach(function (off) {
      add(scene, new THREE.CylinderGeometry(0.42, 0.5, 7.6, 8), vermilion,
        shrine.x - 14 + off[0] * 0.28, EV.heightAt(shrine.x - 14, shrine.z - 6) + 3.8, shrine.z - 6 + off[0]);
    });
    var toriiY = EV.heightAt(shrine.x - 14, shrine.z - 6);
    box(scene, 0.55, 0.7, 11.5, vermilion, shrine.x - 14, toriiY + 7.9, shrine.z - 6);
    box(scene, 0.45, 0.55, 9.2, vermilion, shrine.x - 14, toriiY + 6.2, shrine.z - 6);
    box(scene, 0.4, 1.8, 0.4, vermilion, shrine.x - 14, toriiY + 7.0, shrine.z - 6);
    var tiers = [[7.5, 3.4], [6.0, 3.0], [4.5, 2.7]];
    var py = sy2;
    box(scene, 9.5, 0.8, 9.5, mat(0x9a8fa3), shrine.x, py + 0.4, shrine.z);
    py += 0.8;
    tiers.forEach(function (tier, ti) {
      box(scene, tier[0], tier[1], tier[0], mat(ti % 2 ? 0xe8d9c2 : 0xf2e3c8),
        shrine.x, py + tier[1] / 2, shrine.z);
      var pane = box(scene, 1.3, 1.4, 0.12, EV.windowMat, shrine.x, py + tier[1] / 2, shrine.z + tier[0] / 2 + 0.05);
      pane.castShadow = false;
      var roof = add(scene, new THREE.ConeGeometry(tier[0] * 0.86, 1.9, 4), mat(0x4a3a52),
        shrine.x, py + tier[1] + 0.95, shrine.z, Math.PI / 4);
      roof.scale.set(1, 1, 1);
      py += tier[1] + 1.35;
    });
    add(scene, new THREE.CylinderGeometry(0.14, 0.2, 3.4, 6), mat(0xe8b04b), shrine.x, py + 1.2, shrine.z);
    add(scene, new THREE.SphereGeometry(0.55, 10, 8), EV.lampMat, shrine.x, py + 3.0, shrine.z);
    EV.colliders.push({ x: shrine.x, z: shrine.z, r: 5.6 });
    for (i = 0; i < 4; i++) {
      var lx = shrine.x - 12 + i * 5.5, lz = shrine.z + 10 - Math.abs(i - 1.5) * 1.6;
      var lyy = EV.heightAt(lx, lz);
      box(scene, 0.55, 1.7, 0.55, mat(0x9a8fa3), lx, lyy + 0.85, lz);
      var glowBox = box(scene, 0.85, 0.8, 0.85, EV.lampMat, lx, lyy + 2.1, lz);
      glowBox.castShadow = false;
      add(scene, new THREE.ConeGeometry(0.95, 0.7, 4), mat(0x7c7189), lx, lyy + 2.85, lz, Math.PI / 4);
    }
    var treeX = shrine.x + 13, treeZ = shrine.z + 7, treeY = EV.heightAt(treeX, treeZ);
    add(scene, new THREE.CylinderGeometry(0.5, 0.85, 5.4, 7), mat(0x5d4030), treeX, treeY + 2.7, treeZ);
    var blossom = mat(0xe87a9a);
    [[0, 7.2, 0, 3.6], [-2.6, 6.2, 1, 2.6], [2.7, 6.4, -0.8, 2.8], [0.4, 8.6, -1.4, 2.5]].forEach(function (b) {
      add(scene, new THREE.IcosahedronGeometry(b[3], 0), blossom, treeX + b[0], treeY + b[1], treeZ + b[2]);
    });
    var ribbonCols = [0xffb45e, 0x7fe0c3, 0xe87a9a, 0xfff3d0];
    for (i = 0; i < 14; i++) {
      var ra = rand() * Math.PI * 2;
      box(scene, 0.16, 1.15, 0.05, mat(ribbonCols[i % 4]),
        treeX + Math.cos(ra) * (2.4 + rand() * 1.6), treeY + 4.6 + rand() * 1.6,
        treeZ + Math.sin(ra) * (2.4 + rand() * 1.6), ra);
    }
    EV.colliders.push({ x: treeX, z: treeZ, r: 1.4 });
    house(scene, shrine.x + 4, shrine.z - 16, 0.3, 0.88, 0xf6ead2, 0x7d5a8c);
    lampPost(scene, shrine.x - 9, shrine.z + 6);
  }

  /* ---------- vegetation & rocks (instanced) ---------- */
  function scatter(count, seed, accept) {
    var sr = EV.rng(seed), out = [], guard = 0;
    while (out.length < count && guard++ < count * 30) {
      var x = (sr() * 2 - 1) * 238, z = (sr() * 2 - 1) * 238;
      var r = Math.hypot(x, z);
      if (r > 238) continue;
      var h = EV.heightAt(x, z);
      if (h < EV.WATER_Y + 0.7 || h > 26) continue;
      if (nearRoad(x, z, 7.5)) continue;
      var clear = true;
      for (var i = 0; i < EV.PLACES.length; i++) {
        if (EV.dist2(x, z, EV.PLACES[i].x, EV.PLACES[i].z) < 27 * 27) { clear = false; break; }
      }
      if (!clear) continue;
      if (EV.dist2(x, z, EV.START.x, EV.START.z) < 25 * 25) continue;
      if (accept && !accept(x, z, h, sr)) continue;
      out.push({ x: x, z: z, h: h, s: 0.75 + sr() * 0.75, rot: sr() * Math.PI * 2, v: sr() });
    }
    return out;
  }
  function fillInstances(mesh, spots, yFn, scaleFn) {
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(),
      e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    spots.forEach(function (spot, i) {
      e.set(0, spot.rot, 0); q.setFromEuler(e);
      v.set(spot.x, yFn(spot), spot.z);
      var s = scaleFn(spot);
      sc.set(s[0], s[1], s[2]);
      m.compose(v, q, sc);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true; mesh.receiveShadow = true;
  }
  function buildVegetation(scene) {
    var dummyColor = new THREE.Color();
    /* pines: trunk + two stacked cones, denser in the west and south */
    var pines = scatter(760, 5150, function (x, z, h, sr) {
      var density = 0.35 + (x < 0 ? 0.4 : 0) + (z > 40 ? 0.25 : 0);
      return sr() < density;
    });
    var trunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6), mat(0x6e4a30), pines.length);
    fillInstances(trunkMesh, pines,
      function (s) { return s.h + 1.1 * s.s; },
      function (s) { return [s.s, s.s, s.s]; });
    scene.add(trunkMesh);
    var pineLow = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.15, 4.6, 7), mat(0xffffff), pines.length);
    fillInstances(pineLow, pines,
      function (s) { return s.h + 4.1 * s.s; },
      function (s) { return [s.s, s.s, s.s]; });
    var pineHigh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.45, 3.6, 7), mat(0xffffff), pines.length);
    fillInstances(pineHigh, pines,
      function (s) { return s.h + 6.6 * s.s; },
      function (s) { return [s.s, s.s, s.s]; });
    pines.forEach(function (spot, i) {
      dummyColor.setHSL(0.37 + spot.v * 0.04, 0.5, 0.17 + spot.v * 0.09);
      pineLow.setColorAt(i, dummyColor);
      dummyColor.offsetHSL(0, 0, 0.045);
      pineHigh.setColorAt(i, dummyColor);
    });
    if (pineLow.instanceColor) pineLow.instanceColor.needsUpdate = true;
    if (pineHigh.instanceColor) pineHigh.instanceColor.needsUpdate = true;
    scene.add(pineLow); scene.add(pineHigh);

    /* autumn round trees, warmer near the river and town */
    var rounds = scatter(300, 6160, function (x, z, h, sr) {
      var density = 0.3 + (Math.abs(x - EV.riverX(z)) < 60 ? 0.45 : 0);
      return sr() < density;
    });
    var roundTrunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.26, 0.42, 2.8, 6), mat(0x7a5233), rounds.length);
    fillInstances(roundTrunks, rounds,
      function (s) { return s.h + 1.4 * s.s; },
      function (s) { return [s.s, s.s, s.s]; });
    scene.add(roundTrunks);
    var canopies = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(2.35, 0), mat(0xffffff), rounds.length);
    fillInstances(canopies, rounds,
      function (s) { return s.h + 4.5 * s.s; },
      function (s) { return [s.s, s.s * 0.88, s.s]; });
    var autumn = [0xc97436, 0xb25438, 0xd18f3e, 0xa88f3e, 0x74984a];
    rounds.forEach(function (spot, i) {
      dummyColor.set(autumn[Math.floor(spot.v * autumn.length) % autumn.length]);
      dummyColor.offsetHSL(0, 0, (spot.v - 0.5) * 0.05);
      canopies.setColorAt(i, dummyColor);
    });
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    scene.add(canopies);

    /* rocks + flower specks */
    var rocks = scatter(240, 7170, null);
    var rockMesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.15, 0), mat(0x9a8fa3), rocks.length);
    fillInstances(rockMesh, rocks,
      function (s) { return s.h + 0.35 * s.s; },
      function (s) { return [s.s * (0.7 + s.v), s.s * 0.72, s.s]; });
    scene.add(rockMesh);
    var flowers = scatter(420, 8180, function (x, z, h) { return h < 14; });
    var flowerMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.3, 6, 5),
      new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true }), flowers.length);
    fillInstances(flowerMesh, flowers,
      function (s) { return s.h + 0.42; },
      function () { return [1, 0.8, 1]; });
    var flowerCols = [0xffb45e, 0xe87a9a, 0xfff3d0, 0xb48ce8];
    flowers.forEach(function (spot, i) {
      flowerMesh.setColorAt(i, dummyColor.set(flowerCols[i % flowerCols.length]));
    });
    if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
    flowerMesh.castShadow = false;
    scene.add(flowerMesh);
  }

  /* ---------- quest beacon + route dots ---------- */
  function buildGuides(scene) {
    var group = new THREE.Group();
    var pillarMat = new THREE.MeshBasicMaterial({
      color: 0xffc978, transparent: true, opacity: 0.045,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    var pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.7, 46, 18, 1, true), pillarMat);
    pillar.position.y = 23;
    group.add(pillar);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.16, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.85, fog: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;
    group.add(ring);
    var diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffb45e, emissive: 0xff9a4d, emissiveIntensity: 0.85, flatShading: true
      }));
    diamond.position.y = 5.4;
    group.add(diamond);
    scene.add(group);

    var dotCount = 34;
    var dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.27, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x4fd8bc, transparent: true, opacity: 0.88, fog: false }),
      dotCount);
    dots.castShadow = false; dots.receiveShadow = false;
    dots.frustumCulled = false;
    scene.add(dots);

    var m = new THREE.Matrix4();
    return {
      group: group, ring: ring, diamond: diamond, pillarMat: pillarMat,
      setTarget: function (x, z, color) {
        group.position.set(x, EV.groundAt(x, z), z);
        pillarMat.color.set(color);
        ring.material.color.set(color);
        diamond.material.color.set(color);
        diamond.material.emissive.set(color);
        group.visible = true;
      },
      hide: function () { group.visible = false; dots.visible = false; },
      update: function (t, fromX, fromZ, toX, toZ) {
        diamond.rotation.y = t * 1.8;
        diamond.position.y = 5.4 + Math.sin(t * 2.1) * 0.45;
        var pulse = 1 + Math.sin(t * 2.6) * 0.07;
        ring.scale.set(pulse, pulse, 1);
        var legDist = Math.hypot(toX - fromX, toZ - fromZ);
        dots.visible = legDist > 26;
        if (!dots.visible) return;
        for (var i = 0; i < dotCount; i++) {
          var f = (i + 0.5) / dotCount;
          var x = EV.lerp(fromX, toX, f) + Math.sin(f * 9 + t * 2.2) * 0.7;
          var z = EV.lerp(fromZ, toZ, f);
          var y = Math.max(EV.groundAt(x, z), EV.WATER_Y) + 1.15
            + Math.sin(f * Math.PI) * 0.9 + Math.sin(t * 3 - i * 0.55) * 0.22;
          var s = 0.65 + Math.sin(f * Math.PI) * 0.6;
          m.makeScale(s, s, s);
          m.setPosition(x, y, z);
          dots.setMatrixAt(i, m);
        }
        dots.instanceMatrix.needsUpdate = true;
      }
    };
  }

  /* ---------- daylight: golden hour -> dusk -> starlit night ---------- */
  var DAY_KEYS = [
    { t: 0, sun: new THREE.Color(0xffc98a), sunI: 1.32, hemiI: 0.46, fog: new THREE.Color(0xe0a37e),
      top: new THREE.Color(0x46508c), mid: new THREE.Color(0xd97a7d), hor: new THREE.Color(0xffb066),
      elev: 0.30, stars: 0.10, windows: 0.5, beam: 0.07, clock: 'Golden hour · 18:40' },
    { t: 0.5, sun: new THREE.Color(0xff9a66), sunI: 0.95, hemiI: 0.4, fog: new THREE.Color(0xc98a8a),
      top: new THREE.Color(0x353a6e), mid: new THREE.Color(0xb85f7d), hor: new THREE.Color(0xff9558),
      elev: 0.13, stars: 0.38, windows: 1.0, beam: 0.14, clock: 'Dusk · 19:50' },
    { t: 1, sun: new THREE.Color(0x9ab4e8), sunI: 0.38, hemiI: 0.3, fog: new THREE.Color(0x4a4470),
      top: new THREE.Color(0x1d2247), mid: new THREE.Color(0x3d3566), hor: new THREE.Color(0x8a5a72),
      elev: 0.5, stars: 0.95, windows: 1.7, beam: 0.24, clock: 'Starlight · 21:20' }
  ];
  function keyLerp(a, b, f, field) {
    if (a[field] && a[field].isColor) return a[field].clone().lerp(b[field], f);
    return EV.lerp(a[field], b[field], f);
  }

  EV.buildWorld = function (scene) {
    scene.fog = new THREE.FogExp2(0xd98f6e, 0.00092);
    var sky = buildSky(scene);
    var waterMat = buildTerrain(scene);
    var roadMat = mat(0xd9bd8a);
    EV.ROADS.forEach(function (road) { scene.add(ribbon(road, 5.6, roadMat, 0.16)); });
    EV.BRIDGES.forEach(function (b) { buildBridge(scene, b); });
    var animated = {};
    buildVillages(scene, animated);
    buildVegetation(scene);
    var guides = buildGuides(scene);

    var hemi = new THREE.HemisphereLight(0xffd9b8, 0x4a5a44, 0.46);
    scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xffc98a, 1.55);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -95; sun.shadow.camera.right = 95;
    sun.shadow.camera.top = 95; sun.shadow.camera.bottom = -95;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 520;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.55;
    scene.add(sun);
    scene.add(sun.target);

    var state = { clockLabel: DAY_KEYS[0].clock };
    function setDaylight(t) {
      t = EV.clamp(t, 0, 1);
      var a = DAY_KEYS[0], b = DAY_KEYS[DAY_KEYS.length - 1];
      for (var i = 0; i < DAY_KEYS.length - 1; i++) {
        if (t >= DAY_KEYS[i].t && t <= DAY_KEYS[i + 1].t) { a = DAY_KEYS[i]; b = DAY_KEYS[i + 1]; break; }
      }
      var f = (t - a.t) / Math.max(0.0001, b.t - a.t);
      var elev = keyLerp(a, b, f, 'elev');
      var az = -2.25;
      var sunDir = new THREE.Vector3(
        Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
      sky.uniforms.sunDir.value.copy(sunDir);
      sky.uniforms.topColor.value.copy(keyLerp(a, b, f, 'top'));
      sky.uniforms.midColor.value.copy(keyLerp(a, b, f, 'mid'));
      sky.uniforms.horizonColor.value.copy(keyLerp(a, b, f, 'hor'));
      sky.uniforms.sunColor.value.copy(keyLerp(a, b, f, 'sun'));
      sky.starMat.opacity = keyLerp(a, b, f, 'stars');
      sky.sunSprite.position.copy(sunDir).multiplyScalar(820);
      sky.sunSprite.material.opacity = 1 - EV.smooth(0.32, 0.68, t);
      sky.uniforms.sunGlow.value = 1 - EV.smooth(0.3, 0.72, t) * 0.92;
      sun.color.copy(keyLerp(a, b, f, 'sun'));
      sun.intensity = keyLerp(a, b, f, 'sunI');
      hemi.intensity = keyLerp(a, b, f, 'hemiI');
      scene.fog.color.copy(keyLerp(a, b, f, 'fog'));
      EV.windowMat.emissiveIntensity = keyLerp(a, b, f, 'windows');
      EV.lampMat.emissiveIntensity = 0.7 + keyLerp(a, b, f, 'windows') * 0.8;
      if (animated.beamMat) animated.beamMat.opacity = keyLerp(a, b, f, 'beam');
      state.clockLabel = f < 0.5 ? a.clock : b.clock;
      state.sunDir = sunDir;
    }
    setDaylight(0);

    return {
      guides: guides,
      setDaylight: setDaylight,
      clockLabel: function () { return state.clockLabel; },
      update: function (dt, t, focus) {
        if (animated.sails) animated.sails.rotation.z += dt * 0.32;
        if (animated.beam) animated.beam.rotation.y += dt * 0.22;
        if (animated.flames) {
          animated.flames[0].scale.set(1, 1 + Math.sin(t * 11) * 0.16, 1);
          animated.flames[1].scale.set(1, 1 + Math.cos(t * 13.7) * 0.2, 1);
          animated.fireLight.intensity = 1.1 + Math.sin(t * 9.3) * 0.18;
        }
        sky.clouds.children.forEach(function (cloud, i) {
          cloud.position.x += dt * (1.1 + (i % 4) * 0.35);
          if (cloud.position.x > 620) cloud.position.x = -620;
        });
        waterMat.opacity = 0.82 + Math.sin(t * 1.4) * 0.045;
        if (focus && state.sunDir) {
          sun.position.copy(focus).addScaledVector(state.sunDir, 260);
          sun.target.position.copy(focus);
        }
      }
    };
  };
})();
