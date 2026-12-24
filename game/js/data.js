/* Emberfall Vale — shared data: geography, landmarks, commissions.
   Everything visual and playable derives from the height field defined here,
   so terrain, roads, actors and the map always agree with each other. */
(function () {
  'use strict';
  var EV = window.EV = window.EV || {};

  /* Deterministic RNG (mulberry32) so the vale is identical on every load
     and screenshots are reproducible. */
  EV.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  EV.clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  EV.lerp = function (a, b, t) { return a + (b - a) * t; };
  EV.smooth = function (a, b, v) {
    var t = EV.clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  EV.dist2 = function (ax, az, bx, bz) {
    var dx = ax - bx, dz = az - bz;
    return dx * dx + dz * dz;
  };

  /* World extent: a 520 x 520 vale ringed by mountains. North is -Z. */
  EV.WORLD = 260;

  /* The river runs north to a southern lake, bending as it goes. */
  EV.riverX = function (z) { return 78 + 26 * Math.sin(z * 0.011 + 0.6); };
  EV.LAKE = { x: 96, z: 212, r: 58 };
  EV.WATER_Y = 0.55;

  /* Five landmark villages. base = the flattened terrace height. */
  EV.PLACES = [
    { id: 'windmill', name: 'Windmill Hill', x: -152, z: -124, base: 9.5, color: '#e8b04b',
      keeper: 'Marta the miller', blurb: 'Flour, gossip and the best sunset in the vale.' },
    { id: 'bridge', name: 'Stonebridge Town', x: 26, z: -14, base: 4.6, color: '#7fe0c3',
      keeper: 'Mayor Elin', blurb: 'The market town where the east road crosses the river.' },
    { id: 'lighthouse', name: 'Lighthouse Point', x: 172, z: -152, base: 13.5, color: '#ff8a5c',
      keeper: 'Old Tomas', blurb: 'A striped tower watching over the northern narrows.' },
    { id: 'pinecamp', name: 'Pinewood Camp', x: -146, z: 128, base: 6.2, color: '#5ec98a',
      keeper: 'Ranger June', blurb: 'Tents, a campfire and resin-sweet air.' },
    { id: 'shrine', name: 'Ember Shrine', x: 152, z: 138, base: 15.5, color: '#e87a9a',
      keeper: 'Sister Wren', blurb: 'A hilltop shrine where couriers leave a ribbon.' }
  ];
  EV.placeById = function (id) {
    for (var i = 0; i < EV.PLACES.length; i++) if (EV.PLACES[i].id === id) return EV.PLACES[i];
    return null;
  };

  /* Where the courier starts: a grassy shoulder above Stonebridge. */
  EV.START = { x: -58, z: 34 };
  EV.JEEP_START = { x: -50, z: 27, heading: 2.25 };

  /* Road network as waypoint chains. Two bridges carry the east road and
     the southern track over the river. */
  EV.ROADS = [
    [[-58, 34], [-34, 22], [-8, 6], [26, -14]],                       // start -> town
    [[26, -14], [-30, -48], [-92, -88], [-152, -124]],                // town -> windmill
    [[26, -14], [58, -16], [88, -18], [118, -34], [146, -88], [172, -152]], // town -> lighthouse (bridge)
    [[26, -14], [-24, 40], [-84, 88], [-146, 128]],                   // town -> pine camp
    [[118, -34], [132, 30], [140, 86], [152, 138]],                   // east road -> shrine
    [[-146, 128], [-70, 150], [10, 152], [70, 150], [104, 150], [152, 138]] // south track (bridge)
  ];
  EV.BRIDGES = [
    { x: 88, z: -18, angle: Math.PI / 2 - 0.06, span: 56, rise: 3.4 },
    { x: 96, z: 150, angle: Math.PI / 2, span: 48, rise: 2.8 }
  ];

  function rawHeight(x, z) {
    var h = 3.2
      + 2.3 * Math.sin(x * 0.017 + 1.3) * Math.cos(z * 0.014 - 0.6)
      + 1.5 * Math.sin((x + z) * 0.028)
      + 0.8 * Math.sin(x * 0.055) * Math.sin(z * 0.047);
    /* landmark hills */
    h += 7.5 * Math.exp(-EV.dist2(x, z, 152, 138) / 5200);
    h += 6.0 * Math.exp(-EV.dist2(x, z, 172, -152) / 4600);
    h += 4.5 * Math.exp(-EV.dist2(x, z, -152, -124) / 5200);
    h += 3.2 * Math.exp(-EV.dist2(x, z, -58, 34) / 2600);
    /* river carve + lake basin */
    var rd = Math.abs(x - EV.riverX(z));
    if (z < 196) h -= 7.0 * Math.exp(-(rd * rd) / 175);
    var ld = Math.sqrt(EV.dist2(x, z, EV.LAKE.x, EV.LAKE.z));
    h -= 4.6 * EV.smooth(EV.LAKE.r + 26, EV.LAKE.r - 18, ld);
    /* mountain rim */
    var r = Math.sqrt(x * x + z * z);
    var rim = EV.smooth(196, 262, r);
    h += rim * rim * (30 + 13 * Math.sin(Math.atan2(z, x) * 7 + 1.7)
      + 8 * Math.sin(Math.atan2(z, x) * 13));
    return h;
  }

  /* Final height: raw field terraced flat around each village and the
     start shoulder so buildings, NPCs and the jeep sit level. */
  var terraces = EV.PLACES.map(function (p) { return { x: p.x, z: p.z, base: p.base, r: 30 }; });
  terraces.push({ x: EV.START.x, z: EV.START.z, base: 6.4, r: 22 });
  EV.heightAt = function (x, z) {
    var h = rawHeight(x, z);
    for (var i = 0; i < terraces.length; i++) {
      var t = terraces[i];
      var d = Math.sqrt(EV.dist2(x, z, t.x, t.z));
      if (d < t.r) h = EV.lerp(t.base, h, EV.smooth(t.r * 0.45, t.r, d));
    }
    return h;
  };

  /* Bridge deck height at a point, or -Infinity away from bridges.
     Roads and actors sample this so crossing the river rides the arch. */
  EV.bridgeHeightAt = function (x, z) {
    var best = -Infinity;
    for (var i = 0; i < EV.BRIDGES.length; i++) {
      var b = EV.BRIDGES[i];
      var dx = x - b.x, dz = z - b.z;
      var along = dx * Math.sin(b.angle) + dz * Math.cos(b.angle);
      var across = dx * Math.cos(b.angle) - dz * Math.sin(b.angle);
      if (Math.abs(along) < b.span / 2 && Math.abs(across) < 5.2) {
        var t = along / (b.span / 2);
        var deck = 3.1 + b.rise * (1 - t * t);
        if (deck > best) best = deck;
      }
    }
    return best;
  };
  EV.groundAt = function (x, z) {
    return Math.max(EV.heightAt(x, z), EV.bridgeHeightAt(x, z));
  };
  EV.inWater = function (x, z) {
    if (EV.bridgeHeightAt(x, z) > EV.WATER_Y + 0.4) return false;
    return EV.heightAt(x, z) < EV.WATER_Y + 0.25;
  };

  /* Seven commissions chain the courier around the whole vale:
     collect from the sender, deliver to the keeper, earn coins. */
  EV.QUESTS = [
    { from: 'bridge', to: 'windmill', title: 'Morning flour, by dusk', reward: 65,
      body: 'Mayor Elin has a sack of stone-milled flour for Marta. Take the north-west road up Windmill Hill.' },
    { from: 'windmill', to: 'lighthouse', title: 'Lamp oil for Tomas', reward: 85,
      body: 'Marta packed lamp oil for the lighthouse. Cross Stonebridge and follow the east road to the point.' },
    { from: 'lighthouse', to: 'pinecamp', title: 'Charts for the rangers', reward: 95,
      body: 'Old Tomas charted the southern shallows. Ranger June at Pinewood Camp is waiting for the maps.' },
    { from: 'pinecamp', to: 'shrine', title: 'Resin candles', reward: 80,
      body: 'June pressed resin candles for the shrine. The south track crosses the river to Ember Shrine.' },
    { from: 'shrine', to: 'bridge', title: 'Ribbons for the market', reward: 70,
      body: 'Sister Wren dyed market ribbons in ember red. Mayor Elin will want them before the stalls close.' },
    { from: 'bridge', to: 'shrine', title: 'The mayor\'s apology cake', reward: 90,
      body: 'Elin forgot the shrine festival. Again. The cake must arrive un-squashed, whatever the road does.' },
    { from: 'shrine', to: 'lighthouse', title: 'One last light', reward: 120,
      body: 'A shrine lantern for Tomas, so the point glows ember-red tonight. Finish the round, courier.' }
  ];
})();
