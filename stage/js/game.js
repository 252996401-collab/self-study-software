/* 闯关赛：three.js 追车 3D、题台答题、双喷加速、计时与结算 */
(function (root) {
  'use strict';
  const T = root.THREE;
  const $ = id => document.getElementById(id);

  let renderer = null, canvas = null;
  let race = null, scene = null, camera = null, track = null;
  let carGroup = null, flames = null, skyDome = null;
  let snowFn = null, carMod = null, carLights = null, archLightsFn = null, wldObj = null, jumpLightsFn = null;
  let gen = 0;
  const FM = /fast=(\d+)/.exec(location.search);
  const fastMode = FM ? Math.min(30, Math.max(1, Number(FM[1]))) : 1;
  const autoplay = /autoplay=1/.test(location.search);

  const keys = { left: false, right: false };
  const touches = { left: false, right: false };
  let look = null;

  function init() {
    canvas = $('stage');
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    look = new T.Vector3();
    document.addEventListener('keydown', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    });
    document.addEventListener('keyup', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    });
    const hold = (el, side) => {
      el.addEventListener('pointerdown', e => { touches[side] = true; if (e.preventDefault) e.preventDefault(); });
      el.addEventListener('pointerup', () => { touches[side] = false; });
      el.addEventListener('pointerleave', () => { touches[side] = false; });
      el.addEventListener('pointercancel', () => { touches[side] = false; });
    };
    hold($('left'), 'left');
    hold($('right'), 'right');
    $('gbox').addEventListener('click', e => {
      let el = e.target;
      while (el && el !== document.documentElement) {
        if (el.dataset && el.dataset.opt !== undefined && el.dataset.opt !== null) { answer(Number(el.dataset.opt)); return; }
        el = el.parentElement;
      }
    });
    root.addEventListener('resize', () => size());
    setInterval(() => {
      if (!race) return;
      const now = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
      if (now - (race.last || 0) > 200) {
        try { frameBody(now); } catch (e) { showError(e); return; }
        if (autoplay && race.phase === 'run' && race.active >= 0) answer(race.words[race.active].correctIndex);
      }
    }, 60);
  }

  function size() {
    if (!canvas || !renderer) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = root.devicePixelRatio || 1.5;
    const ratio = Math.max(1, Math.min(dpr, Math.sqrt(1600000 / (w * h))));
    renderer.setDrawingBufferSize(w, h, ratio);
    if (camera) camera.aspect = w / h;
  }

  function buildSky(map) {
    const dome = new T.Mesh(new T.SphereGeometry(480, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: { night: { value: 0 }, winter: { value: map.winter ? 1 : 0 } },
      vertexShader: 'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec3 dir; uniform float night,winter;
      void main(){
        float y=normalize(dir).y;
        vec3 c=mix(vec3(1.,.91,.884),vec3(.70,.843,.999),smoothstep(-.06,.125,y));
        c=mix(c,vec3(.324,.481,.95),smoothstep(.04,.42,y));
        if(winter<.5){
          c=mix(vec3(.87,.974,1.),vec3(.52,.807,1.),smoothstep(-.06,.125,y));
          c=mix(c,vec3(.365,.425,.98),smoothstep(.04,.42,y));
        }
        gl_FragColor=vec4(c,1.);
      }`
    }));
    dome.renderOrder = -2;
    scene.add(dome);
    skyDome = dome;
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtTime(t) {
    const m = Math.floor(t / 60), s = t - m * 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  let toastTimer = 0;
  function toast(msg, cls) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('good', 'badd');
    if (cls) el.classList.add(cls);
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2100);
  }

  function showCount(v) {
    const el = $('count');
    if (!el) return;
    if (v < 0) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = v > .05 ? String(Math.ceil(v)) : '出发!';
  }

  // ---------------- 开局
  function start(opts) {
    if (!renderer) init();
    stop();
    const myGen = ++gen;
    const map = opts.map, level = opts.level, words = opts.words, carSpec = opts.car;

    track = root.StageTrack.create(map);
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(62, 1, .1, 800);
    const sun = new T.DirectionalLight(0xfff2db, 2.15);
    const ambient = new T.HemisphereLight(0xf8fbff, 0xffebeb, 1.9);
    scene.add(ambient, sun, sun.target);
    scene.fog = new T.FogExp2(map.fog, map.fogDensity);
    buildSky(map);

    // 原版赛道与环境：路面/路肩/护栏/起步拱门/转向牌 + 树/屋/灯/船/风车/山丘
    archLightsFn = root.StageScenery.buildRoad(scene, track, map.winter);
    wldObj = root.StageScenery.world(scene, track, map.winter, false);
    snowFn = (map.winter && root.TingyeWinter) ? root.TingyeWinter.flakes(scene, true, false) : null;
    jumpLightsFn = root.buildSleighJumps ? root.buildSleighJumps(scene, track) : null;

    const car = root.StageCar.create(carSpec, map.winter);
    carGroup = car.group;
    carMod = car.mod;
    carLights = car.lights;
    flames = car.flames;
    scene.add(carGroup);

    // 3 位 AI 对手：原版三色车模，按关卡 par 配速（越快越靠前）
    const rivals = [];
    const rivalColors = [0x05b8bf, 0xf9a325, map.winter ? 0x7654eb : 0xff657b];
    const rivalLane = [-3.4, 1.5, 4.3];
    const rf = [0.93, 1.0, 1.07];
    for (let i = 0; i < 3; i++) {
      const act = root.StageCar.create({ color: rivalColors[i] }, map.winter);
      if (act.flames) act.flames.visible = false;
      scene.add(act.group);
      rivals.push({
        i, base: act.group, mod: act.mod,
        d: -3.2 - i * 3.1, x: rivalLane[i], home: rivalLane[i],
        speed: (track.length / (level.par || 42)) * rf[i], phase: i * 2.1 + .4, finished: false
      });
    }

    const n = words.length;
    const gates = words.map(() => ({ d: 0 }));
    for (let i = 0; i < n; i++) gates[i].d = track.length * (.14 + (n === 1 ? 0 : i / (n - 1)) * .74);

    const stars = [];
    const starGeo = new T.SphereGeometry(.34, 12, 8);
    const starMat = new T.MeshBasicMaterial({ color: 0xffe27a });
    for (let i = 1; i < n; i++) {
      const d = (gates[i - 1].d + gates[i].d) / 2;
      const x = (i % 2 ? 1 : -1) * (2.2 + (i % 3) * 1.1);
      const m = new T.Mesh(starGeo, starMat);
      const p = track.at(d, x, 1.15);
      m.position.set(p.x, p.y, p.z);
      scene.add(m);
      stars.push({ d, x, mesh: m, taken: false });
    }

    let flakes = null;

    race = {
      map, level, carSpec, words, gates, stars, flakes, n, rivals,
      air: false, h: 0, vy: 0, airT: 0,
      d: 0, x: 0, speed: 0, boost: 0, qi: 0, active: -1,
      right: 0, streak: 0, score: 0, time: 0, t: 0, lean: 0, shake: 0,
      phase: 'count', count: 2.6, last: 0, onFinish: opts.onFinish, gen: myGen
    };

    size();
    if (camera) camera.aspect = canvas.clientWidth / canvas.clientHeight || 1;
    $('levelTag').textContent = level.no + ' · ' + level.name;
    $('totals').textContent = String(n);
    $('gate').classList.remove('show');
    $('toast').hidden = true;
    updateHud();

    root.requestAnimationFrame(now => frame(now, myGen));
  }

  function stop() {
    gen++;
    race = null; scene = null; track = null; carGroup = null; flames = null; skyDome = null;
    carMod = null; carLights = null; archLightsFn = null; wldObj = null; snowFn = null; jumpLightsFn = null;
    const g = $('gate');
    if (g) g.classList.remove('show');
    const c = $('count');
    if (c) c.hidden = true;
  }

  // ---------------- 主循环
  function showError(e) {
    const el = $('count');
    if (!el) return;
    el.hidden = false;
    el.style.fontSize = '12px';
    el.style.textAlign = 'left';
    el.style.whiteSpace = 'pre-wrap';
    el.textContent = 'ERR ' + String((e && (e.stack || e.message)) || e).slice(0, 700);
  }

  let frames = 0;
  function frame(now, myGen) {
    if (myGen !== gen || !race) return;
    frames++;
    try { frameBody(now); } catch (e) { showError(e); return; }
    try { root.requestAnimationFrame(n => frame(n, myGen)); } catch (e) { showError(e); return; }
    if (fastMode > 1) $('levelTag').textContent = 'f ' + frames + ' t ' + race.t.toFixed(1) + ' d ' + race.d.toFixed(0) + ' air' + (race.air ? '1' : '0') + ' h' + race.h.toFixed(1);
  }

  function frameBody(now) {
    const dt = Math.max(0, Math.min(.05, (now - (race.last || now)) / 1000)) * fastMode;
    race.last = now;
    race.t += dt;
    if (race.phase === 'count') {
      race.count -= dt;
      showCount(race.count);
      if (race.count <= 0) { race.phase = 'run'; showCount(-1); }
    }
    if (race.phase === 'run') stepRun(dt);
    renderFrame(dt);
  }

  function stepRun(dt) {
    const r = race, L = track.length, hw = track.hw;
    r.time += dt;
    if (r.boost > 0) r.boost = Math.max(0, r.boost - dt);
    if (r.shake > 0) r.shake = Math.max(0, r.shake - dt * 1.9);

    if (r.qi < r.n) {
      const g = r.gates[r.qi];
      if (r.active !== r.qi && r.d >= g.d - 55) openQuestion(r.qi);
      if (r.active === r.qi && r.d >= g.d + 6) missed();
    }

    const asking = r.active === r.qi && r.active >= 0;
    const cruise = 19.0 * r.carSpec.speed * (.86 + .14 * r.carSpec.acc);
    const targ = asking ? 4.4 : (r.boost > 0 ? 32.5 * r.carSpec.speed : cruise);
    r.speed += (targ - r.speed) * Math.min(1, dt * (asking ? 2.8 : 1.8));

    let dir = 0;
    if (keys.left || touches.left) dir -= 1;
    if (keys.right || touches.right) dir += 1;
    const lat = 7.4 * (.7 + .3 * r.carSpec.grip) * (.55 + .45 * Math.min(1, r.speed / 24));
    r.x = Math.max(-(hw - 1.05), Math.min(hw - 1.05, r.x + dir * lat * dt));
    r.lean += (dir * .55 - r.lean) * Math.min(1, dt * 6);

    const prevD = r.d;
    r.d += r.speed * dt;

    // 跳台：越过跳台终点且在地面 → 起跳腾空；落回地面 → 双喷奖励
    if (!r.air) {
      for (const rp of track.ramps) {
        if (prevD < rp.d && r.d >= rp.d) {
          r.air = true;
          r.airT = 0;
          r.h = Math.max(r.h, rp.height);
          r.vy = 10.5 + (rp.height - 3) * 1.35 + Math.max(0, Math.min(3.74, (r.speed - 38) * .118));
        }
      }
    }
    if (r.air) {
      r.airT += dt;
      r.h += r.vy * dt;
      r.vy -= 24 * dt;
      if (r.vy < 0 && r.h <= track.rise(r.d)) {
        r.h = track.rise(r.d);
        r.air = false;
        r.score += 5;
        r.boost = Math.max(r.boost, 1.5);
        toast('↷ 腾空落地 · 双喷！ +5', 'good');
      }
    } else {
      r.h = track.rise(r.d);
    }

    // AI 对手前进（各自配速 + 小幅游走）
    for (const rv of r.rivals) {
      if (rv.finished) continue;
      rv.d += rv.speed * dt;
      if (rv.d >= L - 4) { rv.finished = true; rv.d = L - 4; }
      rv.x = rv.home + Math.sin(r.t * .9 + rv.phase) * 1.15;
    }

    for (const s of r.stars) {
      if (!s.taken && Math.abs(s.d - r.d) < 2.6 && Math.abs(s.x - r.x) < 1.25) {
        s.taken = true;
        s.mesh.position.y += 900;
        r.score += 3;
        toast('★ 星标 +3', 'good');
      }
    }

    if (r.d >= L - 2) { finich(); return; }
    updateHud();
  }

  // ---------------- 题台
  function openQuestion(i) {
    const r = race;
    r.active = i;
    const q = r.words[i];
    $('gword').textContent = q.word.en;
    $('gipa').textContent = q.word.ipa || '';
    $('gbox').innerHTML = q.options.map((o, k) =>
      '<button type="button" data-opt="' + k + '" class="opt"><span>' + esc(o.zh) + '</span></button>').join('');
    $('gtip').textContent = '看词选义 · 答对就双喷';
    $('gate').classList.add('show');
  }

  function answer(k) {
    const r = race;
    if (!r || r.phase !== 'run' || r.active < 0) return;
    const q = r.words[r.active];
    r.active = -1;
    $('gate').classList.remove('show');
    if (k === q.correctIndex) {
      r.right++;
      r.streak++;
      const gain = 10 + Math.min(6, r.streak - 1) * 2;
      r.score += gain;
      r.boost = 2.4;
      toast('✓ 正确 · 双喷！ +' + gain, 'good');
    } else {
      r.streak = 0;
      r.speed *= .3;
      r.shake = .5;
      toast('✕ 正确：' + q.options[q.correctIndex].zh + '（' + q.word.en + '）', 'badd');
    }
    r.qi++;
    updateHud();
  }

  function missed() {
    const r = race;
    const q = r.words[r.qi];
    r.active = -1;
    $('gate').classList.remove('show');
    r.streak = 0;
    r.shake = .35;
    toast('✕ 错过题台 · 正确：' + q.options[q.correctIndex].zh, 'badd');
    r.qi++;
    updateHud();
  }

  function finich() {
    const r = race;
    r.phase = 'done';
    r.active = -1;
    $('gate').classList.remove('show');
    const n = r.n, rig = r.right;
    const cleared = rig >= r.level.target;
    const stars = cleared ? (rig === n ? 3 : 2) : 0;
    const place = 1 + r.rivals.filter(rv => rv.finished || rv.d >= r.d).length;
    const result = { cleared, right: rig, total: n, time: r.time, score: r.score, stars, place, levelId: r.level.id };
    if (r.onFinish) r.onFinish(result);
  }

  // ---------------- HUD
  function updateHud() {
    const r = race;
    if (!r) return;
    $('speed').textContent = String(Math.round(r.speed * 3.6));
    $('rights').textContent = String(r.right);
    $('clock').textContent = fmtTime(r.time);
    $('score').textContent = String(r.score);
    $('streak').textContent = String(r.streak);
    const place = 1 + r.rivals.filter(rv => rv.finished || rv.d > r.d).length;
    const pel = $('place');
    if (pel) pel.textContent = '名次 ' + place + ' / 4';
    const pr = Math.max(0, Math.min(1, r.d / track.length));
    $('progBar').style.width = (pr * 100).toFixed(1) + '%';
    $('boostFill').style.width = Math.round(Math.min(1, r.boost / 2.4) * 100) + '%';
    $('boostBox').classList.toggle('on', r.boost > 0);
  }

  // ---------------- 绘制
  let eyeV = null;
  function renderFrame(dt) {
    if (!renderer || !race || !track) return;
    const r = race, at = track.at;
    const p = at(r.d, r.x);
    const bob = Math.sin(r.t * 16) * .014 * Math.min(1, r.speed / 26);
    const airPitch = r.air ? Math.atan2(r.vy, Math.max(12, r.speed)) * .6 : 0;
    carGroup.position.set(p.x, p.y + r.h + .03 + bob, p.z);
    carGroup.rotation.set(p.slop - airPitch, -p.yaw, r.lean * .18, 'YXZ');
    if (carMod && carMod.userData && carMod.userData.drive) carMod.userData.drive(r.t, Math.max(-1, Math.min(1, r.lean / .55)), r.speed, 0);
    for (const rv of r.rivals) {
      const rp = at(rv.d, rv.x);
      rv.base.position.set(rp.x, rp.y + track.rise(rv.d) + .03, rp.z);
      rv.base.rotation.set(rp.slop, -rp.yaw, 0, 'YXZ');
      if (rv.mod && rv.mod.userData && rv.mod.userData.drive) rv.mod.userData.drive(r.t, Math.sin(r.t * 1.1 + rv.phase) * .3, rv.speed, 0);
    }
    if (flames) {
      flames.visible = r.boost > 0;
      if (r.boost > 0) flames.scale.set(1, 1, .75 + .35 * Math.sin(r.t * 36));
    }
    const portrit = camera.aspect < .99;
    const follow = portrit ? 9 : 7.22;
    const eye = at(r.d - follow, r.x * .845, (portrit ? 4.7 : 3.88) + (r.boost > 0 ? .2 : 0) + r.h * .35);
    const lk = at(r.d + 6.7, r.x * .72, .79);
    look.set(lk.x, lk.y, lk.z);
    const sh = r.shake;
    camera.position.set(eye.x + Math.sin(r.t * 87) * sh * .55, eye.y + Math.cos(r.t * 63) * sh * .35, eye.z);
    camera.lookAt(look);
    camera.fov = (portrit ? 68 : 57) + (r.boost > 0 ? 6 : 0);
    camera.rotateZ(r.lean * .03 + sh * .05 * Math.sin(r.t * 63));
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] = portrit ? -.025 : .006;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    if (skyDome) skyDome.position.copy(camera.position);

    if (r.flakes) {
      for (const f of r.flakes) {
        f.m.position.y -= f.vy * dt * 2.2;
        f.m.position.x += Math.sin(r.t * 1.3 + f.ph) * dt * .8;
        if (f.m.position.y < eye.y - 5) {
          f.m.position.y = eye.y + 14 + Math.random() * 6;
          f.m.position.x = eye.x + (Math.random() - .5) * 44;
          f.m.position.z = eye.z + (Math.random() - .5) * 44;
        }
      }
    }
    try {
      if (wldObj) {
        if (wldObj.villageLights) wldObj.villageLights(r.t, false, canvas.clientHeight);
        if (wldObj.sea && wldObj.sea.material && wldObj.sea.material.map) wldObj.sea.material.map.offset.x = r.t * .007;
        if (wldObj.updateScenery) wldObj.updateScenery(camera, scene.fog);
      }
      if (archLightsFn) archLightsFn(r.t, false, canvas.clientHeight);
      if (carLights) carLights(r.t, false, canvas.clientHeight);
      if (jumpLightsFn) jumpLightsFn(r.t, false, false);
      if (snowFn) snowFn(r.t, false, (renderer.getPixelRatio ? renderer.getPixelRatio() : 1), canvas.clientWidth, canvas.clientHeight);
    } catch (e) {}
    renderer.render(scene, camera);
  }

  root.StageGame = { start, stop };
})(window);
