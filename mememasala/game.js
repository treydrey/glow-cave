(function () {
  "use strict";

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var safeEl = document.getElementById("safe");

  var BEST_KEY = "memeMasalaBest";
  var MUTE_KEY = "memeMasalaMute";

  var W = 390;
  var H = 844;
  var dpr = 1;
  var safe = { t: 0, r: 0, b: 0, l: 0 };

  var state = "title";
  var lastTs = 0;
  var time = 0;
  var shake = 0;
  var flash = 0;
  var muted = false;
  var audioCtx = null;

  var score = 0;
  var best = 0;
  var lives = 3;
  var combo = 0;
  var maxCombo = 0;
  var invuln = 0;
  var waveIndex = 0;
  var waveTime = 0;
  var spawnAcc = 0;
  var difficulty = 0;
  var runTime = 0;
  var masala = 0;
  var bonusT = 0;
  var banner = { text: "", sub: "", t: 0 };
  var toast = { text: "", t: 0, color: "#fff4d8" };
  var items = [];
  var particles = [];
  var floats = [];
  var lights = [];

  var player = { x: 195, y: 740, w: 72, h: 78, tx: 195 };
  var pointer = { down: false, id: null, x: 195 };
  var keys = { left: false, right: false };
  var buttons = [];

  var WAVES = [
    {
      name: "CHAI BREAK",
      sub: "Chai is boiling. Catch fast!",
      good: ["cutting", "adrak", "biscuit"],
      bad: ["thandi", "spill"],
      miss: "Chai is boiling. Catch fast!"
    },
    {
      name: "LAST OVER",
      sub: "Last over. Need six!",
      good: ["six", "four", "wide"],
      bad: ["yorker", "runout"],
      miss: "Out. Umpire called no-ball."
    },
    {
      name: "FAMILY GROUP",
      sub: "Maa forwarded 47 msgs.",
      good: ["ghar", "khana"],
      bad: ["gm", "forward", "sticker"],
      miss: "Seen. Nobody replied."
    },
    {
      name: "DANCE BREAK",
      sub: "Dance break. No skipping.",
      good: ["hook", "encore"],
      bad: ["awkward"],
      miss: "Missed the dance step."
    },
    {
      name: "TRAFFIC",
      sub: "Horns only. Light still red.",
      good: ["green", "shortcut"],
      bad: ["horn", "red", "uturn"],
      miss: "Traffic won this round."
    },
    {
      name: "EXAM SEASON",
      sub: "Exam tomorrow. Notes missing.",
      good: ["notes", "water", "break10"],
      bad: ["kalse", "pdf"],
      miss: "Exam tomorrow. Notes missing."
    },
    {
      name: "AUNTY HOUR",
      sub: "Aunty already knows.",
      good: ["khao", "tiffin", "sale"],
      bad: ["shaadi", "phonezyada"],
      miss: "Beta, where are you?"
    }
  ];

  var KINDS = {
    cutting: { good: true, label: "CUTTING", pts: 10, joke: "Score: extra cutting chai" },
    adrak: { good: true, label: "ADRAK", pts: 12, joke: "Score: extra cutting chai" },
    biscuit: { good: true, label: "BISCUIT", pts: 8, joke: "Score: extra cutting chai" },
    thandi: { good: false, label: "THANDI", pts: 0, joke: "Chai is boiling. Catch fast!" },
    spill: { good: false, label: "SPILL", pts: 0, joke: "Chai is boiling. Catch fast!" },
    six: { good: true, label: "SIX", pts: 16, joke: "Score: extra cutting chai" },
    four: { good: true, label: "FOUR", pts: 12, joke: "Score: extra cutting chai" },
    wide: { good: true, label: "WIDE", pts: 8, joke: "Score: extra cutting chai" },
    yorker: { good: false, label: "YORKER", pts: 0, joke: "Out. Umpire called no-ball." },
    runout: { good: false, label: "RUN OUT", pts: 0, joke: "Out. Umpire called no-ball." },
    ghar: { good: true, label: "GHAR AA", pts: 12, joke: "Score: extra cutting chai" },
    khana: { good: true, label: "KHANA", pts: 10, joke: "Beta tried. Maa packed tiffin." },
    gm: { good: false, label: "GOOD MORNING", pts: 0, joke: "Seen. Nobody replied." },
    forward: { good: false, label: "FWD x47", pts: 0, joke: "Maa forwarded 47 msgs." },
    sticker: { good: false, label: "STICKER", pts: 0, joke: "Seen. Nobody replied." },
    hook: { good: true, label: "HOOK STEP", pts: 14, joke: "Score: extra cutting chai" },
    encore: { good: true, label: "ENCORE", pts: 12, joke: "Dance break. No skipping." },
    awkward: { good: false, label: "WRONG STEP", pts: 0, joke: "Missed the dance step." },
    green: { good: true, label: "GREEN", pts: 12, joke: "Score: extra cutting chai" },
    shortcut: { good: true, label: "SHORTCUT", pts: 10, joke: "Score: extra cutting chai" },
    horn: { good: false, label: "HORN", pts: 0, joke: "Horns only. Light still red." },
    red: { good: false, label: "RED LIGHT", pts: 0, joke: "Traffic won this round." },
    uturn: { good: false, label: "U-TURN", pts: 0, joke: "Traffic won this round." },
    notes: { good: true, label: "NOTES", pts: 14, joke: "Score: extra cutting chai" },
    water: { good: true, label: "PAANI", pts: 8, joke: "Score: extra cutting chai" },
    break10: { good: true, label: "10 MIN", pts: 10, joke: "Score: extra cutting chai" },
    kalse: { good: false, label: "KAL SE", pts: 0, joke: "Exam tomorrow. Notes missing." },
    pdf: { good: false, label: "400 PAGE", pts: 0, joke: "Exam tomorrow. Notes missing." },
    khao: { good: true, label: "KHAO", pts: 12, joke: "Aunty already knows." },
    tiffin: { good: true, label: "TIFFIN", pts: 14, joke: "Beta tried. Maa packed tiffin." },
    sale: { good: true, label: "SALE", pts: 10, joke: "Score: extra cutting chai" },
    shaadi: { good: false, label: "SHAADI?", pts: 0, joke: "Aunty already knows." },
    phonezyada: { good: false, label: "PHONE?", pts: 0, joke: "Beta, where are you?" },
    beta: { good: true, label: "BETA", pts: 6, joke: "Beta, where are you?", heal: true }
  };

  var OVER_LINES = [
    "One more over?",
    "Chai refill. Rematch?",
    "Family group is watching.",
    "Retry, beta. Almost there.",
    "Beta tried. Maa packed tiffin.",
    "Traffic won this round."
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function loadBest() {
    try { best = parseInt(localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) { best = 0; }
    try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (e) { muted = false; }
  }
  function saveBest() {
    try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {}
  }
  function saveMute() {
    try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (e) {}
  }

  function unlockAudio() {
    if (muted) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function beep(freq, dur, type, gain) {
    if (muted || !audioCtx) return;
    var t0 = audioCtx.currentTime;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain || 0.05, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function sfxCatch(good) {
    if (good) {
      beep(520, 0.08, "triangle", 0.05);
      beep(780, 0.1, "sine", 0.04);
    } else {
      beep(140, 0.16, "sawtooth", 0.04);
    }
  }
  function sfxStart() { beep(330, 0.1, "triangle", 0.05); beep(495, 0.14, "sine", 0.04); }
  function sfxOver() { beep(220, 0.18, "triangle", 0.05); beep(165, 0.22, "sine", 0.04); }
  function sfxWave() { beep(392, 0.08, "sine", 0.04); beep(523, 0.12, "triangle", 0.04); }

  function readSafe() {
    var cs = window.getComputedStyle(safeEl);
    safe.t = parseFloat(cs.paddingTop) || 0;
    safe.r = parseFloat(cs.paddingRight) || 0;
    safe.b = parseFloat(cs.paddingBottom) || 0;
    safe.l = parseFloat(cs.paddingLeft) || 0;
  }

  function resize() {
    readSafe();
    var cssW = Math.max(320, window.innerWidth || 390);
    var cssH = Math.max(480, window.innerHeight || 844);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    W = cssW;
    H = cssH;
    player.y = H - safe.b - 86;
    player.w = clamp(W * 0.18, 64, 86);
    player.h = player.w * 1.08;
    player.x = clamp(player.x, safe.l + player.w * 0.55, W - safe.r - player.w * 0.55);
    player.tx = player.x;
    if (!lights.length) seedLights();
  }

  function seedLights() {
    lights = [];
    var n = Math.max(8, Math.round(W / 42));
    for (var i = 0; i < n; i++) {
      lights.push({ x: (i + 0.5) * (W / n), y: safe.t + 54 + ((i % 2) * 8), c: i % 3 });
    }
  }

  function resetRun() {
    score = 0;
    lives = 3;
    combo = 0;
    maxCombo = 0;
    invuln = 0;
    waveIndex = 0;
    waveTime = 0;
    spawnAcc = 0;
    difficulty = 0;
    runTime = 0;
    masala = 0;
    bonusT = 0;
    items = [];
    particles = [];
    floats = [];
    player.x = W * 0.5;
    player.tx = player.x;
    showBanner(WAVES[0].name, WAVES[0].sub);
    sfxWave();
  }

  function showBanner(text, sub) {
    banner.text = text;
    banner.sub = sub || "";
    banner.t = 1.8;
  }
  function showToast(text, color) {
    toast.text = text;
    toast.t = 1.15;
    toast.color = color || "#fff4d8";
  }

  function burst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      particles.push({
        x: x, y: y,
        vx: rand(-90, 90),
        vy: rand(-140, -20),
        life: rand(0.3, 0.7),
        age: 0,
        r: rand(2, 4.5),
        color: color
      });
    }
  }

  function floatText(x, y, text, color) {
    floats.push({ x: x, y: y, text: text, color: color, age: 0, life: 0.9 });
  }

  function spawnItem() {
    var wave = WAVES[waveIndex % WAVES.length];
    var kind;
    if (Math.random() < 0.06 && lives < 3) kind = "beta";
    else if (Math.random() < 0.58) kind = pick(wave.good);
    else kind = pick(wave.bad);
    var def = KINDS[kind];
    var w = def.label.length > 8 ? 92 : 76;
    var x = rand(safe.l + w * 0.55, W - safe.r - w * 0.55);
    var speed = 118 + difficulty * 16 + rand(-8, 18) + (def.good ? 0 : 12);
    items.push({
      kind: kind,
      x: x,
      y: safe.t + 78,
      w: w,
      h: 58,
      vy: speed,
      rot: rand(-0.12, 0.12),
      spin: rand(-0.6, 0.6)
    });
  }

  function startGame() {
    unlockAudio();
    sfxStart();
    resetRun();
    state = "play";
  }

  function gameOver() {
    state = "over";
    if (score > best) {
      best = score;
      saveBest();
    }
    sfxOver();
  }

  function hitPlayer(item) {
    var def = KINDS[item.kind];
    if (def.good) {
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      var mult = 1 + Math.min(7, Math.floor((combo - 1) / 3));
      if (bonusT > 0) mult *= 2;
      var gain = def.pts * mult;
      score += gain;
      masala = clamp(masala + 8 + combo, 0, 100);
      if (def.heal && lives < 3) {
        lives += 1;
        showToast("Beta, paani pi lo. +1 chai", "#9be7a8");
      } else {
        showToast(def.joke, "#ffe7a3");
      }
      floatText(item.x, item.y, "+" + gain, "#ffe7a3");
      burst(item.x, item.y, "#f0b429", 10);
      sfxCatch(true);
      if (masala >= 100 && bonusT <= 0) {
        masala = 0;
        bonusT = 6;
        showBanner("MASALA RUSH", "Double points. Dance optional.");
        sfxWave();
      }
    } else {
      if (invuln > 0) return;
      lives -= 1;
      combo = 0;
      invuln = 1.15;
      shake = 10;
      flash = 0.28;
      showToast(def.joke, "#ffb4a2");
      burst(player.x, player.y - 20, "#e85d4c", 14);
      sfxCatch(false);
      if (lives <= 0) gameOver();
    }
  }

  function update(dt) {
    time += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 28);
    if (flash > 0) flash = Math.max(0, flash - dt);
    if (banner.t > 0) banner.t -= dt;
    if (toast.t > 0) toast.t -= dt;

    for (var p = particles.length - 1; p >= 0; p--) {
      var pt = particles[p];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 220 * dt;
      if (pt.age >= pt.life) particles.splice(p, 1);
    }
    for (var f = floats.length - 1; f >= 0; f--) {
      floats[f].age += dt;
      floats[f].y -= 36 * dt;
      if (floats[f].age >= floats[f].life) floats.splice(f, 1);
    }

    if (state !== "play") return;

    runTime += dt;
    difficulty = Math.min(10, runTime / 12);
    if (invuln > 0) invuln -= dt;
    if (bonusT > 0) bonusT -= dt;

    waveTime += dt;
    var waveLen = Math.max(9.5, 13.5 - difficulty * 0.35);
    if (waveTime >= waveLen) {
      waveTime = 0;
      waveIndex += 1;
      var wave = WAVES[waveIndex % WAVES.length];
      showBanner(wave.name, wave.sub);
      sfxWave();
    }

    var target = player.tx;
    if (keys.left) target -= 280 * dt * 4;
    if (keys.right) target += 280 * dt * 4;
    player.tx = clamp(target, safe.l + player.w * 0.55, W - safe.r - player.w * 0.55);
    player.x = lerp(player.x, player.tx, 1 - Math.pow(0.0008, dt));

    spawnAcc += dt;
    var interval = Math.max(0.38, 0.92 - difficulty * 0.05 - (bonusT > 0 ? 0.12 : 0));
    if (spawnAcc >= interval) {
      spawnAcc = 0;
      spawnItem();
      if (difficulty > 4 && Math.random() < 0.28) spawnItem();
    }

    var cupL = player.x - player.w * 0.42;
    var cupR = player.x + player.w * 0.42;
    var cupT = player.y - player.h * 0.55;
    var cupB = player.y + player.h * 0.28;

    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      it.y += it.vy * dt;
      it.rot += it.spin * dt;
      var hit = it.x + it.w * 0.28 > cupL && it.x - it.w * 0.28 < cupR && it.y + it.h * 0.28 > cupT && it.y - it.h * 0.2 < cupB;
      if (hit) {
        hitPlayer(it);
        items.splice(i, 1);
        continue;
      }
      if (it.y - it.h > H + 20) {
        if (KINDS[it.kind].good) combo = 0;
        items.splice(i, 1);
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillRound(x, y, w, h, r, color) {
    roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1a0d22");
    g.addColorStop(0.45, "#3a1820");
    g.addColorStop(1, "#5a2a14");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255, 186, 92, 0.08)";
    ctx.beginPath();
    ctx.arc(W * 0.78, safe.t + 36, 70, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 214, 140, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, safe.t + 48);
    for (var i = 0; i < lights.length; i++) {
      var L = lights[i];
      ctx.quadraticCurveTo(L.x - 18, L.y + 10, L.x, L.y);
    }
    ctx.lineTo(W, safe.t + 48);
    ctx.stroke();

    for (var j = 0; j < lights.length; j++) {
      var b = lights[j];
      var cols = ["#ffcf6a", "#ff8a4a", "#ffe9a8"];
      ctx.fillStyle = cols[b.c];
      ctx.beginPath();
      ctx.arc(b.x, b.y + 6, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#2a140c";
    ctx.fillRect(0, H - safe.b - 46, W, 46 + safe.b);
    ctx.fillStyle = "#c9843a";
    ctx.fillRect(0, H - safe.b - 50, W, 8);
    ctx.fillStyle = "rgba(255, 220, 150, 0.18)";
    ctx.fillRect(0, H - safe.b - 50, W, 2);
  }

  function drawCup() {
    var x = player.x;
    var y = player.y;
    var blink = invuln > 0 && ((time * 16) | 0) % 2 === 0;
    ctx.save();
    ctx.translate(x, y);
    if (blink) ctx.globalAlpha = 0.45;

    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 28, 28, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f3e2c4";
    roundRect(-22, -8, 44, 36, 8);
    ctx.fill();
    ctx.fillStyle = "#d9b48a";
    ctx.fillRect(-22, 18, 44, 10);

    ctx.fillStyle = "#c56a22";
    ctx.beginPath();
    ctx.ellipse(0, -6, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8a04a";
    ctx.beginPath();
    ctx.ellipse(0, -7, 14, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#f3e2c4";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(24, 8, 10, -1.1, 1.2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2;
    for (var s = 0; s < 3; s++) {
      var sx = -8 + s * 8;
      var wob = Math.sin(time * 4 + s) * 3;
      ctx.beginPath();
      ctx.moveTo(sx, -14);
      ctx.quadraticCurveTo(sx + wob, -26, sx - wob, -38);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawItem(it) {
    var def = KINDS[it.kind];
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    fillRound(-it.w * 0.5, -it.h * 0.5, it.w, it.h, 12, def.good ? "#f6d48a" : "#e36a58");
    ctx.strokeStyle = def.good ? "#8a4b12" : "#6d1f18";
    ctx.lineWidth = 2;
    roundRect(-it.w * 0.5, -it.h * 0.5, it.w, it.h, 12);
    ctx.stroke();
    ctx.fillStyle = def.good ? "#3a220c" : "#fff6ee";
    ctx.font = "bold " + (it.w > 84 ? 11 : 12) + "px Trebuchet MS, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(def.label, 0, 1);
    ctx.restore();
  }

  function drawHud() {
    var top = safe.t + 10;
    fillRound(safe.l + 10, top, 118, 36, 12, "rgba(20,8,8,0.55)");
    ctx.fillStyle = "#ffe7a3";
    ctx.font = "bold 16px Trebuchet MS, Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("SCORE " + score, safe.l + 20, top + 18);

    var livesX = W - safe.r - 10;
    for (var i = 0; i < 3; i++) {
      ctx.globalAlpha = i < lives ? 1 : 0.25;
      ctx.fillStyle = "#f3e2c4";
      roundRect(livesX - 22 - i * 26, top + 8, 18, 18, 4);
      ctx.fill();
      ctx.fillStyle = "#c56a22";
      ctx.fillRect(livesX - 20 - i * 26, top + 10, 14, 5);
    }
    ctx.globalAlpha = 1;

    var barW = Math.min(180, W * 0.42);
    var barX = (W - barW) * 0.5;
    fillRound(barX, top + 42, barW, 10, 5, "rgba(20,8,8,0.5)");
    fillRound(barX, top + 42, barW * (masala / 100), 10, 5, bonusT > 0 ? "#ff8a4a" : "#f0b429");

    ctx.fillStyle = "#fff4d8";
    ctx.font = "bold 13px Trebuchet MS, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(combo > 1 ? "COMBO x" + combo : WAVES[waveIndex % WAVES.length].name, W * 0.5, top + 68);
  }

  function addButton(id, x, y, w, h, label) {
    buttons.push({ id: id, x: x, y: y, w: w, h: h, label: label });
    fillRound(x, y, w, h, 16, "#f0b429");
    ctx.fillStyle = "#3a1c08";
    ctx.font = "bold 20px Trebuchet MS, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 1);
  }

  function drawMutePause() {
    buttons.push({ id: "mute", x: W - safe.r - 54, y: safe.t + 86, w: 44, h: 36, label: muted ? "OFF" : "SFX" });
    fillRound(W - safe.r - 54, safe.t + 86, 44, 36, 10, "rgba(20,8,8,0.55)");
    ctx.fillStyle = "#ffe7a3";
    ctx.font = "bold 11px Trebuchet MS, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(muted ? "MUTE" : "SFX", W - safe.r - 32, safe.t + 104);

    if (state === "play") {
      buttons.push({ id: "pause", x: safe.l + 10, y: safe.t + 86, w: 52, h: 36, label: "II" });
      fillRound(safe.l + 10, safe.t + 86, 52, 36, 10, "rgba(20,8,8,0.55)");
      ctx.fillStyle = "#ffe7a3";
      ctx.font = "bold 14px Trebuchet MS, Segoe UI, sans-serif";
      ctx.fillText("PAUSE", safe.l + 36, safe.t + 104);
    }
  }

  function drawTitle() {
    ctx.fillStyle = "#fff4d8";
    ctx.textAlign = "center";
    ctx.font = "bold " + Math.round(clamp(W * 0.12, 36, 56)) + "px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillText("MEME", W * 0.5, H * 0.28);
    ctx.fillStyle = "#f0b429";
    ctx.fillText("MASALA", W * 0.5, H * 0.28 + 52);
    ctx.fillStyle = "#ffd9a0";
    ctx.font = "16px Trebuchet MS, Segoe UI, sans-serif";
    wrapText("Chai is boiling. Catch fast! Last over. Need six!", W * 0.5, H * 0.28 + 96, W - 48, 22);

    ctx.fillStyle = "#ffe7a3";
    ctx.font = "bold 15px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillText("BEST  " + best, W * 0.5, H * 0.52);

    var bw = Math.min(240, W - 64);
    addButton("start", (W - bw) * 0.5, H * 0.58, bw, 56, "START");

    ctx.fillStyle = "#f3d7b0";
    ctx.font = "15px Trebuchet MS, Segoe UI, sans-serif";
    wrapText("Phone: drag anywhere to slide the chai. Desktop: drag or arrow keys.", W * 0.5, H * 0.58 + 84, W - 40, 20);
  }

  function wrapText(text, x, y, maxW, lineH) {
    var words = text.split(" ");
    var line = "";
    var yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy);
        line = words[i];
        yy += lineH;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, yy);
  }

  function drawOver() {
    fillRound(18, H * 0.26, W - 36, H * 0.46, 20, "rgba(24,10,8,0.82)");
    ctx.fillStyle = "#f0b429";
    ctx.textAlign = "center";
    ctx.font = "bold 28px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillText("ONE MORE OVER?", W * 0.5, H * 0.33);
    ctx.fillStyle = "#fff4d8";
    ctx.font = "bold 22px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillText("SCORE  " + score, W * 0.5, H * 0.40);
    ctx.font = "16px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillStyle = "#ffd9a0";
    ctx.fillText("BEST  " + best + "   COMBO  " + maxCombo, W * 0.5, H * 0.40 + 28);
    wrapText(pickStable(OVER_LINES, score + maxCombo), W * 0.5, H * 0.40 + 58, W - 72, 22);
    var bw = Math.min(240, W - 80);
    addButton("start", (W - bw) * 0.5, H * 0.56, bw, 54, "REMATCH");
  }

  function pickStable(arr, n) {
    return arr[Math.abs(n) % arr.length];
  }

  function drawPause() {
    ctx.fillStyle = "rgba(12,6,6,0.62)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff4d8";
    ctx.textAlign = "center";
    ctx.font = "bold 28px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillText("CHAI BREAK", W * 0.5, H * 0.38);
    ctx.font = "16px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillStyle = "#ffd9a0";
    ctx.fillText("The kettle can wait. The score cannot.", W * 0.5, H * 0.38 + 32);
    var bw = Math.min(220, W - 80);
    addButton("resume", (W - bw) * 0.5, H * 0.48, bw, 52, "RESUME");
  }

  function drawBanner() {
    if (banner.t <= 0) return;
    var a = banner.t > 1.4 ? (1.8 - banner.t) / 0.4 : banner.t < 0.35 ? banner.t / 0.35 : 1;
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    fillRound(20, H * 0.34, W - 40, 78, 16, "rgba(20,8,8,0.78)");
    ctx.fillStyle = "#f0b429";
    ctx.textAlign = "center";
    ctx.font = "bold 22px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillText(banner.text, W * 0.5, H * 0.34 + 30);
    ctx.fillStyle = "#fff4d8";
    ctx.font = "14px Trebuchet MS, Segoe UI, sans-serif";
    ctx.fillText(banner.sub, W * 0.5, H * 0.34 + 54);
    ctx.restore();
  }

  function drawToast() {
    if (toast.t <= 0) return;
    ctx.save();
    ctx.globalAlpha = clamp(toast.t / 0.25, 0, 1);
    ctx.fillStyle = toast.color;
    ctx.font = "bold 16px Trebuchet MS, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(toast.text, W * 0.5, player.y - player.h - 18);
    ctx.restore();
  }

  function draw() {
    buttons = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawSky();

    if (state === "title") {
      drawTitle();
      drawMutePause();
    } else {
      for (var i = 0; i < items.length; i++) drawItem(items[i]);
      drawCup();
      drawHud();
      drawMutePause();
      drawBanner();
      drawToast();
      if (state === "play") {
        ctx.fillStyle = "rgba(255,244,216,0.72)";
        ctx.font = "13px Trebuchet MS, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Gold catches. Red dodges.", W * 0.5, H - safe.b - 18);
      }
      for (var p = 0; p < particles.length; p++) {
        var pt = particles[p];
        ctx.globalAlpha = 1 - pt.age / pt.life;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (var f = 0; f < floats.length; f++) {
        var fl = floats[f];
        ctx.globalAlpha = 1 - fl.age / fl.life;
        ctx.fillStyle = fl.color;
        ctx.font = "bold 16px Trebuchet MS, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(fl.text, fl.x, fl.y);
      }
      ctx.globalAlpha = 1;
      if (state === "pause") drawPause();
      if (state === "over") drawOver();
    }

    if (flash > 0) {
      ctx.fillStyle = "rgba(180,30,20," + (flash * 0.45) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  function hitButton(x, y) {
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  }

  function onPointerDown(ev) {
    ev.preventDefault();
    unlockAudio();
    var x = ev.clientX;
    var y = ev.clientY;
    var id = hitButton(x, y);
    if (id === "start") { startGame(); return; }
    if (id === "mute") { muted = !muted; saveMute(); if (!muted) unlockAudio(); return; }
    if (id === "pause" && state === "play") { state = "pause"; return; }
    if (id === "resume" && state === "pause") { state = "play"; lastTs = 0; return; }
    if (state === "play") {
      pointer.down = true;
      pointer.id = ev.pointerId;
      pointer.x = x;
      player.tx = clamp(x, safe.l + player.w * 0.55, W - safe.r - player.w * 0.55);
    }
  }

  function onPointerMove(ev) {
    if (!pointer.down || (pointer.id !== null && ev.pointerId !== pointer.id)) return;
    ev.preventDefault();
    player.tx = clamp(ev.clientX, safe.l + player.w * 0.55, W - safe.r - player.w * 0.55);
  }

  function onPointerUp(ev) {
    if (pointer.id !== null && ev.pointerId !== pointer.id) return;
    pointer.down = false;
    pointer.id = null;
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
  window.addEventListener("pointermove", onPointerMove, { passive: false });
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("touchstart", function (e) { e.preventDefault(); }, { passive: false });
  window.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    if (e.key === " " || e.key === "Enter") {
      if (state === "title" || state === "over") startGame();
      else if (state === "pause") state = "play";
    }
    if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (state === "play") state = "pause";
      else if (state === "pause") state = "play";
    }
  });
  window.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  });
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", function () { setTimeout(resize, 80); });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state === "play") state = "pause";
  });

  loadBest();
  resize();
  canvas.focus();
  requestAnimationFrame(loop);
})();
