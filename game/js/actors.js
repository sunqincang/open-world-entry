/* Emberfall Vale — actors: the courier, village keepers and the jeep. */
(function () {
  'use strict';
  var EV = window.EV;
  var mat = EV.mat, box = EV.box, add = EV.addMesh;

  function limb(parent, w, len, d, material, x, y, z) {
    var pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    box(pivot, w, len, d, material, 0, -len / 2, 0);
    parent.add(pivot);
    return pivot;
  }

  /* A stylised low-poly person. Returns joints so main can animate gait. */
  function makePerson(opts) {
    var g = new THREE.Group();
    var coat = mat(opts.coat), trousers = mat(opts.trousers), skin = mat(opts.skin || 0xf0c8a0);
    var legL = limb(g, 0.34, 0.95, 0.38, trousers, -0.24, 1.0, 0);
    var legR = limb(g, 0.34, 0.95, 0.38, trousers, 0.24, 1.0, 0);
    box(legL, 0.38, 0.22, 0.62, mat(0x4a3428), 0, -0.92, 0.1);
    box(legR, 0.38, 0.22, 0.62, mat(0x4a3428), 0, -0.92, 0.1);
    var torso = box(g, 0.98, 1.15, 0.58, coat, 0, 1.58, 0);
    box(g, 1.02, 0.22, 0.62, mat(opts.belt || 0x6e452a), 0, 1.08, 0);
    var armL = limb(g, 0.3, 0.95, 0.34, coat, -0.66, 2.05, 0);
    var armR = limb(g, 0.3, 0.95, 0.34, coat, 0.66, 2.05, 0);
    box(armL, 0.3, 0.26, 0.32, skin, 0, -0.98, 0);
    box(armR, 0.3, 0.26, 0.32, skin, 0, -0.98, 0);
    var head = add(g, new THREE.SphereGeometry(0.46, 12, 10), skin, 0, 2.62, 0);
    head.scale.y = 1.08;
    /* simple friendly face: two eyes and a smile, readable in close shots */
    var eyeMat = mat(0x2c2233, 0.5);
    [-0.16, 0.16].forEach(function (ex) {
      var eye = add(g, new THREE.SphereGeometry(0.055, 6, 5), eyeMat, ex, 2.68, 0.43);
      eye.castShadow = false;
    });
    var nose = add(g, new THREE.SphereGeometry(0.07, 6, 5), mat(0xe0aa7e), 0, 2.58, 0.46);
    nose.castShadow = false;
    if (opts.hat === 'cap') {
      add(g, new THREE.CylinderGeometry(0.5, 0.54, 0.3, 10), mat(opts.hatColor), 0, 3.02, 0);
      box(g, 0.72, 0.09, 0.5, mat(opts.hatColor), 0, 2.9, 0.55);
      box(g, 1.04, 0.14, 0.14, mat(0xffb45e), 0, 2.88, 0);
    } else if (opts.hat === 'wide') {
      add(g, new THREE.CylinderGeometry(0.86, 0.92, 0.1, 12), mat(opts.hatColor), 0, 2.96, 0);
      add(g, new THREE.CylinderGeometry(0.44, 0.5, 0.42, 10), mat(opts.hatColor), 0, 3.18, 0);
    } else if (opts.hat === 'hood') {
      var hood = add(g, new THREE.ConeGeometry(0.66, 1.05, 9), mat(opts.hatColor), 0, 2.95, -0.08);
      hood.rotation.x = 0.14;
    } else if (opts.hat === 'bun') {
      var hair = add(g, new THREE.SphereGeometry(0.5, 10, 8), mat(opts.hatColor), 0, 2.78, -0.1);
      hair.scale.set(1, 0.82, 1);
      add(g, new THREE.SphereGeometry(0.24, 8, 7), mat(opts.hatColor), 0, 3.14, -0.3);
    }
    if (opts.scarf) {
      var scarf = add(g, new THREE.TorusGeometry(0.4, 0.17, 7, 14), mat(opts.scarf), 0, 2.24, 0);
      scarf.rotation.x = Math.PI / 2 - 0.25;
      box(g, 0.34, 0.85, 0.12, mat(opts.scarf), 0.3, 1.78, -0.36);
    }
    if (opts.satchel) {
      box(g, 0.72, 0.62, 0.3, mat(0x9c6a3f), -0.62, 1.28, -0.1);
      box(g, 0.76, 0.2, 0.34, mat(0x7a5233), -0.62, 1.56, -0.1);
      var strap = box(g, 0.16, 1.5, 0.06, mat(0x6e452a), 0.05, 1.66, 0.32);
      strap.rotation.z = 0.62;
    }
    return { group: g, legL: legL, legR: legR, armL: armL, armR: armR, torso: torso, head: head };
  }
  EV.makePerson = makePerson;

  /* Gait: swing limbs by phase, settle to a gentle idle sway. */
  EV.animatePerson = function (person, phase, speed01, t, carrying) {
    var swing = Math.sin(phase) * (0.25 + speed01 * 0.75);
    person.legL.rotation.x = swing;
    person.legR.rotation.x = -swing;
    if (carrying) {
      person.armL.rotation.x = -1.18 + Math.sin(phase * 2) * 0.05;
      person.armR.rotation.x = -1.18 - Math.sin(phase * 2) * 0.05;
      person.armL.rotation.z = 0.34;
      person.armR.rotation.z = -0.34;
    } else {
      person.armL.rotation.x = -swing * 0.82 + Math.sin(t * 1.6) * 0.045;
      person.armR.rotation.x = swing * 0.82 - Math.sin(t * 1.6) * 0.045;
      person.armL.rotation.z = 0.07;
      person.armR.rotation.z = -0.07;
    }
    person.group.position.y += Math.abs(Math.cos(phase)) * 0.09 * speed01;
  };

  EV.buildCourier = function (scene) {
    var person = makePerson({
      coat: 0x3f6d9c, trousers: 0x44506e, hat: 'cap', hatColor: 0x2f567e,
      scarf: 0xff9a4d, satchel: true
    });
    /* parcel held out front, visible while carrying a commission */
    var parcel = new THREE.Group();
    parcel.position.set(0, 1.62, 0.62);
    box(parcel, 0.86, 0.66, 0.6, mat(0xc9a06a), 0, 0, 0);
    box(parcel, 0.9, 0.13, 0.64, mat(0xa87f4e), 0, 0.1, 0);
    box(parcel, 0.14, 0.7, 0.64, mat(0x8a5a3b), 0, 0, 0);
    box(parcel, 0.34, 0.26, 0.05, mat(0xfff3d0), 0.18, 0.08, 0.32);
    parcel.visible = false;
    person.group.add(parcel);
    person.parcel = parcel;
    scene.add(person.group);
    return person;
  };

  var KEEPER_STYLE = {
    windmill: { coat: 0xc47a45, trousers: 0x6e5540, hat: 'wide', hatColor: 0xe3c878, scarf: 0xfff3d0 },
    bridge: { coat: 0x4f8c7d, trousers: 0x3d4a52, hat: 'bun', hatColor: 0x5d4030, scarf: 0xffb45e },
    lighthouse: { coat: 0xc4553f, trousers: 0x44506e, hat: 'cap', hatColor: 0x8c3a2e, scarf: 0xf2e3c8 },
    pinecamp: { coat: 0x5a7d4f, trousers: 0x54432e, hat: 'wide', hatColor: 0x7a6242, scarf: 0xe87a9a },
    shrine: { coat: 0xe8d9c2, trousers: 0x9c4a5a, hat: 'hood', hatColor: 0xe87a9a, scarf: 0xc4452f }
  };
  /* Keeper stands a few paces from each landmark centre, facing the road. */
  EV.keeperSpot = function (place) {
    var offsets = {
      windmill: [7, 8], bridge: [6, 7], lighthouse: [-7, 10],
      pinecamp: [6, 6], shrine: [-8, 8]
    };
    var o = offsets[place.id] || [6, 6];
    return { x: place.x + o[0], z: place.z + o[1] };
  };
  EV.buildKeepers = function (scene) {
    var keepers = {};
    EV.PLACES.forEach(function (place) {
      var spot = EV.keeperSpot(place);
      var person = makePerson(KEEPER_STYLE[place.id]);
      person.group.position.set(spot.x, EV.groundAt(spot.x, spot.z), spot.z);
      person.group.rotation.y = Math.atan2(place.x - spot.x, place.z - spot.z) + Math.PI;
      scene.add(person.group);
      var marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(place.color), emissive: new THREE.Color(place.color),
          emissiveIntensity: 0.45, flatShading: true
        }));
      marker.position.set(spot.x, EV.groundAt(spot.x, spot.z) + 4.15, spot.z);
      scene.add(marker);
      keepers[place.id] = { person: person, marker: marker, spot: spot, place: place };
    });
    return keepers;
  };

  /* The little jeep: rounded body, parcel crate, roof rack, headlights. */
  EV.buildJeep = function (scene) {
    var g = new THREE.Group();
    var bodyMat = mat(0xe8a33d, 0.55), trimMat = mat(0x4a3a52, 0.6);
    box(g, 2.3, 0.85, 4.3, bodyMat, 0, 0.95, 0);
    box(g, 2.34, 0.34, 4.34, trimMat, 0, 0.55, 0);
    box(g, 2.05, 0.75, 1.5, bodyMat, 0, 1.55, 1.28);
    var glass = box(g, 1.95, 0.85, 1.9, new THREE.MeshStandardMaterial({
      color: 0x9fd4e8, roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.82
    }), 0, 2.05, -0.25);
    glass.castShadow = false;
    box(g, 2.2, 0.22, 2.3, mat(0xf2e3c8, 0.7), 0, 2.6, -0.25);
    [[-1.02, 0.78], [1.02, 0.78], [-1.02, -1.28], [1.02, -1.28]].forEach(function (post) {
      box(g, 0.16, 1.05, 0.16, trimMat, post[0], 2.05, post[1]);
    });
    /* cargo: crates and a rolled map in the back */
    box(g, 1.5, 0.9, 1.15, mat(0xc9a06a), -0.25, 1.85, -1.62);
    box(g, 1.54, 0.16, 1.19, mat(0xa87f4e), -0.25, 2.2, -1.62);
    box(g, 0.8, 0.62, 0.8, mat(0xb48a58), 0.62, 1.72, -1.7);
    var roll = add(g, new THREE.CylinderGeometry(0.17, 0.17, 1.7, 8), mat(0xfff3d0), 0, 2.86, -0.25);
    roll.rotation.z = Math.PI / 2;
    /* face: headlights, grille, bumper, mirrors, spare wheel */
    [-0.78, 0.78].forEach(function (hx) {
      var lamp = add(g, new THREE.CylinderGeometry(0.3, 0.34, 0.22, 10), EV.lampMat, hx, 1.28, 2.18);
      lamp.rotation.x = Math.PI / 2;
      lamp.castShadow = false;
      box(g, 0.14, 0.42, 0.3, trimMat, hx * 1.52, 2.15, 0.72);
    });
    box(g, 0.95, 0.5, 0.12, trimMat, 0, 1.05, 2.17);
    box(g, 2.45, 0.34, 0.3, trimMat, 0, 0.48, 2.28);
    box(g, 2.45, 0.34, 0.3, trimMat, 0, 0.48, -2.28);
    var spare = add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.34, 12), mat(0x33303e, 0.85), 0, 1.5, -2.32);
    spare.rotation.x = Math.PI / 2;
    var hub = add(g, new THREE.CylinderGeometry(0.3, 0.3, 0.38, 10), mat(0xd9c9a8), 0, 1.5, -2.32);
    hub.rotation.x = Math.PI / 2;

    var wheels = [];
    var wheelGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.48, 14);
    var hubGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.52, 10);
    [[-1.18, 1.42, true], [1.18, 1.42, true], [-1.18, -1.42, false], [1.18, -1.42, false]]
      .forEach(function (w) {
        var pivot = new THREE.Group();
        pivot.position.set(w[0], 0.62, w[1]);
        var tyre = add(pivot, wheelGeo, mat(0x33303e, 0.9), 0, 0, 0);
        tyre.rotation.z = Math.PI / 2;
        var hubcap = add(pivot, hubGeo, mat(0xd9c9a8, 0.5), 0, 0, 0);
        hubcap.rotation.z = Math.PI / 2;
        g.add(pivot);
        wheels.push({ pivot: pivot, tyre: tyre, hubcap: hubcap, front: w[2] });
      });

    var headlight = new THREE.SpotLight(0xffd9a0, 0, 46, 0.52, 0.55, 1.2);
    headlight.position.set(0, 1.5, 2.1);
    headlight.target.position.set(0, 0.4, 26);
    g.add(headlight);
    g.add(headlight.target);

    scene.add(g);
    return { group: g, wheels: wheels, headlight: headlight };
  };
})();
