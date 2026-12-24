/* Emberfall Vale — HUD: minimap, big map, compass and quest card.
   Maps are painted from the same height field the 3D world uses. */
(function () {
  'use strict';
  var EV = window.EV;
  var $ = function (id) { return document.getElementById(id); };

  EV.ui = {
    els: {},
    init: function () {
      ['brand-clock', 'quest-tag', 'quest-step', 'quest-title', 'quest-body',
       'quest-dest', 'quest-dist', 'quest-bar-fill', 'tally-done', 'tally-coins',
       'prompt', 'prompt-text', 'toast', 'toast-main', 'toast-sub',
       'speedo', 'speedo-num', 'controls', 'intro', 'bigmap', 'bigmap-quest',
       'bigmap-legend', 'bigmap-route', 'sound-btn'].forEach(function (id) {
        EV.ui.els[id] = $(id);
      });
      EV.ui.minimap = $('minimap').getContext('2d');
      EV.ui.bigmapCtx = $('bigmap-canvas').getContext('2d');
      EV.ui.compass = $('compass-canvas').getContext('2d');
      EV.ui.mapBase = EV.ui.paintMapBase(720);
      EV.ui.miniBase = EV.ui.paintMapBase(424);
      var legend = EV.ui.els['bigmap-legend'];
      EV.PLACES.forEach(function (place) {
        var li = document.createElement('li');
        var dot = document.createElement('span');
        dot.className = 'legend-dot';
        dot.style.background = place.color;
        li.appendChild(dot);
        li.appendChild(document.createTextNode(place.name + ' — ' + place.keeper));
        legend.appendChild(li);
      });
    },

    /* Paint terrain, river, lake and roads once onto an offscreen canvas. */
    paintMapBase: function (size) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var g = c.getContext('2d');
      var toPx = function (x) { return (x / (EV.WORLD * 2) + 0.5) * size; };
      var cell = size / 144;
      for (var i = 0; i < 144; i++) {
        for (var j = 0; j < 144; j++) {
          var x = (i / 143 - 0.5) * EV.WORLD * 2;
          var z = (j / 143 - 0.5) * EV.WORLD * 2;
          var h = EV.heightAt(x, z);
          var col;
          if (h < EV.WATER_Y - 0.7) col = '#3d84ad';
          else if (h < 3.4) col = '#8fae5e';
          else if (h < 8) col = '#6d9c50';
          else if (h < 13) col = '#a9b06a';
          else if (h < 20) col = '#b39a72';
          else if (h < 30) col = '#8a7f92';
          else col = '#cfc9dd';
          g.fillStyle = col;
          g.fillRect(i * cell - 0.5, j * cell - 0.5, cell + 1, cell + 1);
        }
      }
      /* lake */
      g.fillStyle = '#3d84ad';
      g.beginPath();
      g.arc(toPx(EV.LAKE.x), toPx(EV.LAKE.z), (EV.LAKE.r / (EV.WORLD * 2)) * size, 0, Math.PI * 2);
      g.fill();
      /* river */
      g.strokeStyle = '#4a97bd';
      g.lineWidth = size * 0.017;
      g.lineCap = 'round';
      g.beginPath();
      for (var z = -260; z <= 198; z += 8) {
        var px = toPx(EV.riverX(z)), py = toPx(z);
        if (z === -260) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
      /* roads */
      g.strokeStyle = '#e8d3a0';
      g.lineWidth = Math.max(2, size * 0.006);
      EV.ROADS.forEach(function (road) {
        g.beginPath();
        road.forEach(function (pt, k) {
          if (k === 0) g.moveTo(toPx(pt[0]), toPx(pt[1]));
          else g.lineTo(toPx(pt[0]), toPx(pt[1]));
        });
        g.stroke();
      });
      /* soft vignette */
      var grad = g.createRadialGradient(size / 2, size / 2, size * 0.32, size / 2, size / 2, size * 0.72);
      grad.addColorStop(0, 'rgba(30,20,50,0)');
      grad.addColorStop(1, 'rgba(30,20,50,0.34)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return c;
    },

    drawMap: function (g, size, base, state, labelled) {
      var toPx = function (v) { return (v / (EV.WORLD * 2) + 0.5) * size; };
      g.clearRect(0, 0, size, size);
      g.drawImage(base, 0, 0, size, size);
      /* route to the current target */
      if (state.target) {
        g.save();
        g.strokeStyle = '#ffe9c9';
        g.lineWidth = labelled ? 3.4 : 2.2;
        g.setLineDash([size * 0.016, size * 0.012]);
        g.lineDashOffset = -state.time * size * 0.02;
        g.beginPath();
        g.moveTo(toPx(state.x), toPx(state.z));
        var midX = toPx((state.x + state.target.x) / 2);
        var midY = toPx((state.z + state.target.z) / 2) - size * 0.03;
        g.quadraticCurveTo(midX, midY, toPx(state.target.x), toPx(state.target.z));
        g.stroke();
        g.restore();
      }
      /* landmarks */
      EV.PLACES.forEach(function (place) {
        var px = toPx(place.x), py = toPx(place.z);
        var isTarget = state.target && state.target.placeId === place.id;
        g.save();
        g.translate(px, py);
        g.rotate(Math.PI / 4);
        var s = labelled ? 8.5 : 5.5;
        g.fillStyle = place.color;
        g.strokeStyle = 'rgba(24,18,38,0.85)';
        g.lineWidth = 2;
        g.beginPath();
        g.rect(-s / 2, -s / 2, s, s);
        g.fill(); g.stroke();
        g.restore();
        if (isTarget) {
          g.strokeStyle = '#ffe9c9';
          g.lineWidth = 2.4;
          g.beginPath();
          g.arc(px, py, (labelled ? 17 : 12) + Math.sin(state.time * 3.4) * 2.4, 0, Math.PI * 2);
          g.stroke();
        }
        if (labelled) {
          g.font = '700 17px "Avenir Next", "Segoe UI", system-ui, sans-serif';
          g.textAlign = 'center';
          g.fillStyle = 'rgba(24,18,38,0.75)';
          var label = place.name;
          var w = g.measureText(label).width;
          g.beginPath();
          g.roundRect(px - w / 2 - 8, py + 12, w + 16, 25, 8);
          g.fill();
          g.fillStyle = '#ffe9c9';
          g.fillText(label, px, py + 30);
        }
      });
      /* jeep marker when on foot */
      if (!state.driving && state.jeep) {
        g.fillStyle = '#e8a33d';
        g.strokeStyle = 'rgba(24,18,38,0.85)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(toPx(state.jeep.x), toPx(state.jeep.z), labelled ? 6 : 4.2, 0, Math.PI * 2);
        g.fill(); g.stroke();
      }
      /* player arrow */
      g.save();
      g.translate(toPx(state.x), toPx(state.z));
      g.rotate(Math.atan2(Math.sin(state.heading), -Math.cos(state.heading)) + Math.PI);
      var a = labelled ? 13 : 9.5;
      g.fillStyle = '#fff6e6';
      g.strokeStyle = 'rgba(24,18,38,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -a);
      g.lineTo(a * 0.68, a * 0.85);
      g.lineTo(0, a * 0.42);
      g.lineTo(-a * 0.68, a * 0.85);
      g.closePath();
      g.fill(); g.stroke();
      g.restore();
      /* north */
      g.font = '800 ' + (labelled ? 19 : 13) + 'px "Avenir Next", system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(255,233,201,0.92)';
      g.fillText('N', size - (labelled ? 26 : 17), labelled ? 32 : 21);
    },

    drawCompass: function (heading, targetBearing) {
      var g = EV.ui.compass;
      var W = 420, H = 34;
      g.clearRect(0, 0, W, H);
      var points = [
        [0, 'N'], [Math.PI / 4, 'NE'], [Math.PI / 2, 'E'], [3 * Math.PI / 4, 'SE'],
        [Math.PI, 'S'], [5 * Math.PI / 4, 'SW'], [3 * Math.PI / 2, 'W'], [7 * Math.PI / 4, 'NW']
      ];
      var span = Math.PI * 0.95;
      function rel(angle) {
        var d = angle - heading;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return d;
      }
      g.textAlign = 'center';
      points.forEach(function (pt) {
        var d = rel(pt[0]);
        if (Math.abs(d) > span / 2) return;
        var x = W / 2 + (d / span) * W;
        var major = pt[1].length === 1;
        g.font = (major ? '800 15px' : '600 11.5px') + ' "Avenir Next", system-ui, sans-serif';
        g.fillStyle = pt[1] === 'N' ? '#ffb45e' : 'rgba(246,234,216,0.88)';
        g.fillText(pt[1], x, 22);
      });
      for (var i = -8; i <= 8; i++) {
        var tick = rel(heading + i * Math.PI / 16);
        var tx = W / 2 + (i * Math.PI / 16 / span) * W;
        g.fillStyle = 'rgba(246,234,216,0.35)';
        g.fillRect(tx - 0.75, 27, 1.5, i % 4 === 0 ? 6 : 4);
        void tick;
      }
      if (targetBearing != null) {
        var td = rel(targetBearing);
        if (Math.abs(td) <= span / 2) {
          var x2 = W / 2 + (td / span) * W;
          g.save();
          g.translate(x2, 15);
          g.rotate(Math.PI / 4);
          g.fillStyle = '#7fe0c3';
          g.fillRect(-4.6, -4.6, 9.2, 9.2);
          g.restore();
        }
      }
      g.fillStyle = '#ffe9c9';
      g.beginPath();
      g.moveTo(W / 2 - 5, 1); g.lineTo(W / 2 + 5, 1); g.lineTo(W / 2, 8);
      g.closePath(); g.fill();
    },

    setQuest: function (quest, index, phase) {
      var els = EV.ui.els;
      if (!quest) {
        els['quest-tag'].textContent = 'Complete';
        els['quest-step'].textContent = 'All 7 commissions';
        els['quest-title'].textContent = 'The vale glows ember-red';
        els['quest-body'].textContent = 'Every parcel delivered before full dark. ' +
          'Free-roam the vale, or reload to run the round again.';
        els['quest-dest'].textContent = '◆ Emberfall Vale';
        els['quest-dist'].textContent = '—';
        els['quest-bar-fill'].style.width = '100%';
        return;
      }
      var from = EV.placeById(quest.from), to = EV.placeById(quest.to);
      els['quest-tag'].textContent = phase === 'collect' ? 'Collect parcel' : 'Deliver parcel';
      els['quest-step'].textContent = 'Commission ' + (index + 1) + ' / ' + EV.QUESTS.length;
      els['quest-title'].textContent = quest.title;
      els['quest-body'].textContent = phase === 'collect'
        ? 'Collect the parcel from ' + from.keeper + ' at ' + from.name + '. ' + quest.body
        : quest.body;
      els['quest-dest'].textContent = '◆ ' + (phase === 'collect' ? from.name : to.name);
    },
    setDistance: function (metres, progress01) {
      EV.ui.els['quest-dist'].textContent = Math.round(metres) + ' m';
      EV.ui.els['quest-bar-fill'].style.width = Math.round(EV.clamp(progress01, 0, 1) * 100) + '%';
    },
    setTally: function (done, coins) {
      EV.ui.els['tally-done'].textContent = done;
      EV.ui.els['tally-coins'].textContent = coins;
    },
    setClock: function (label) { EV.ui.els['brand-clock'].textContent = label; },
    setPrompt: function (text) {
      var p = EV.ui.els.prompt;
      if (!text) { p.classList.add('hidden'); return; }
      EV.ui.els['prompt-text'].textContent = text;
      p.classList.remove('hidden');
    },
    toastTimer: null,
    toast: function (main, sub) {
      var t = EV.ui.els.toast;
      EV.ui.els['toast-main'].textContent = main;
      EV.ui.els['toast-sub'].textContent = sub || '';
      t.classList.remove('hidden');
      if (EV.ui.toastTimer) clearTimeout(EV.ui.toastTimer);
      EV.ui.toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 6500);
    },
    setSpeed: function (kmh, driving) {
      var s = EV.ui.els.speedo;
      if (!driving) { s.classList.add('hidden'); return; }
      s.classList.remove('hidden');
      EV.ui.els['speedo-num'].textContent = Math.round(Math.abs(kmh));
    },
    setBigMap: function (open, questText, routeText) {
      EV.ui.els.bigmap.classList.toggle('hidden', !open);
      if (open) {
        EV.ui.els['bigmap-quest'].textContent = questText;
        EV.ui.els['bigmap-route'].textContent = routeText;
      }
    },
    hideIntro: function () { EV.ui.els.intro.classList.add('hidden'); },
    setSoundLabel: function (on) {
      EV.ui.els['sound-btn'].textContent = on ? 'Sound on' : 'Sound off';
    }
  };
})();
