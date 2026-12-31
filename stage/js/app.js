/* 闯关大厅：地图 / 任务车 / 关卡选择、存档与解锁、开赛与结算 */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const D = root.StageData;
  const KEY = 'tingye-stage-v1';
  let save = null, currentLevel = null;

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function fmtTime(t) {
    const m = Math.floor(t / 60), s = t - m * 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  function defaultSave() {
    return { clea: {}, cars: ['sled'], maps: ['snow'], car: 'sled', map: 'snow', pick: {}, book: 'nce1' };
  }
  function load() {
    const d = defaultSave();
    try {
      const raw = root.localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          d.clea = s.clea || {};
          if (Array.isArray(s.cars) && s.cars.length) d.cars = s.cars;
          if (Array.isArray(s.maps) && s.maps.length) d.maps = s.maps;
          if (s.car) d.car = s.car;
          if (s.map) d.map = s.map;
          if (s.pick) d.pick = s.pick;
          if (s.book) d.book = s.book;
        }
      }
    } catch (e) {}
    return d;
  }
  function persist() {
    try { root.localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {}
  }

  function books() { return (root.KartWords && root.KartWords.packs) || []; }
  function pack(id) {
    const list = books();
    return list.find(p => p.id === id) || list[0];
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      const t = a[k]; a[k] = a[i]; a[i] = t;
    }
    return a;
  }

  function cleanIpa(s) {
    return String(s || '').replace(/&#0?39;/g, "'").replace(/&#0?34;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
  }

  function questions(level) {
    const p = pack(save.book);
    if (!p) return [];
    const pool = p.words.filter(w => w.zh);
    const n = Math.min(level.words, pool.length);
    const pick = shuffle(pool).slice(0, n);
    pick.forEach(w => { w.ipa = cleanIpa(w.ipa); });
    return pick.map(w => {
      const opts = [w];
      const used = new Set([w.zh]);
      for (const c of shuffle(pool)) {
        if (used.has(c.zh)) continue;
        used.add(c.zh);
        opts.push(c);
        if (opts.length === 4) break;
      }
      const mixed = shuffle(opts);
      return { word: w, options: mixed, correctIndex: mixed.indexOf(w) };
    });
  }

  function isUnlocked(levelId) {
    const list = D.levels;
    const i = list.findIndex(l => l.id === levelId);
    if (i <= 0) return true;
    return !!save.clea[list[i - 1].id];
  }

  function firstToPlay(list) {
    const open = list.filter(l => isUnlocked(l.id));
    return (open.find(l => !save.clea[l.id]) || open[open.length - 1] || list[0]).id;
  }

  function currentPick() {
    const list = D.levelsOf(save.map);
    const pick = save.pick[save.map];
    if (pick && list.some(l => l.id === pick) && isUnlocked(pick)) return pick;
    return firstToPlay(list);
  }

  function starsHtml(n) {
    return '<b class="on">' + '★'.repeat(n) + '</b>' + '<b>' + '☆'.repeat(3 - n) + '</b>';
  }

  // ---------------- 大厅渲染
  function renderBooks() {
    const sel = $('booksel');
    sel.innerHTML = books().map(p =>
      '<option value="' + p.id + '"' + (p.id === save.book ? ' selected' : '') + '>' +
      escapeHtml(p.title) + ' · ' + p.words.length + ' 词</option>').join('');
  }

  function renderMaps() {
    $('maps').innerHTML = D.maps.map(m => {
      const open = save.maps.includes(m.id);
      const on = save.map === m.id;
      const list = D.levelsOf(m.id);
      const done = list.filter(l => save.clea[l.id]).length;
      return '<button type="button" class="mapcard ' + m.id + (on ? ' on' : '') + '" data-map="' + m.id + '"' + (open ? '' : ' disabled') + '>' +
        '<b>' + escapeHtml(m.name) + '</b>' +
        '<small>' + (open ? m.sub + ' · 已通 ' + done + '/' + list.length : '通关上一地图解锁') + '</small>' +
        '</button>';
    }).join('');
  }

  function renderCars() {
    $('cars').innerHTML = D.cars.map(c => {
      const open = save.cars.includes(c.id);
      const on = save.car === c.id;
      const bar = (v) => Math.min(100, Math.round(v * 66)) + '%';
      return '<button type="button" class="carcard' + (on ? ' on' : '') + '" data-car="' + c.id + '"' + (open ? '' : ' disabled') + '>' +
        '<span class="carmain"><b>' + escapeHtml(c.name) + '</b><small>' + escapeHtml(open ? c.tag : '过关解锁') + '</small></span>' +
        (open ? '<span class="stbars">' +
          '<i><u>速</u><em style="width:' + bar(c.speed) + '"></em></i>' +
          '<i><u>加</u><em style="width:' + bar(c.acc) + '"></em></i>' +
          '<i><u>控</u><em style="width:' + bar(c.grip) + '"></em></i>' +
          '</span>' : '') +
        '</button>';
    }).join('');
    const c = D.carOf(save.car) || D.cars[0];
    const hex = '#' + ('000000' + c.color.toString(16)).slice(-6);
    $('carPreview').innerHTML =
      '<svg viewBox="0 0 220 120" aria-hidden="true">' +
      '<circle cx="110" cy="118" r="86" fill="#ffffff12"/>' +
      '<path d="M22 84h176l-14-22-46-9-22-20h-48l-16 20-30 7z" fill="' + hex + '"/>' +
      '<path d="M80 40h42l14 18h-58z" fill="#9fdcff" opacity=".9"/>' +
      '<rect x="34" y="82" width="152" height="12" rx="6" fill="#14161f"/>' +
      '<circle cx="58" cy="96" r="18" fill="#14161f"/><circle cx="58" cy="96" r="8" fill="#ffd45e"/>' +
      '<circle cx="160" cy="96" r="18" fill="#14161f"/><circle cx="160" cy="96" r="8" fill="#ffd45e"/>' +
      '<rect x="20" y="20" width="14" height="46" rx="4" fill="#232840"/>' +
      '<rect x="8" y="18" width="40" height="10" rx="4" fill="' + hex + '"/>' +
      '<circle cx="108" cy="38" r="13" fill="#f3f6ff"/>' +
      '</svg>' +
      '<div class="cpname"><b>' + escapeHtml(c.name) + '</b><small>' + escapeHtml(c.desc) + '</small></div>';
  }

  function renderLevels() {
    const list = D.levelsOf(save.map);
    const pick = currentPick();
    $('levels').innerHTML = list.map(l => {
      const open = isUnlocked(l.id);
      const best = save.clea[l.id];
      const on = pick === l.id;
      const sub = open
        ? (best ? '最佳 ' + fmtTime(best.time) + ' · 得分 ' + best.score : '答对 ' + l.target + ' / ' + l.words + ' 词过关')
        : '先通上一关';
      const rw = l.reward ? '<em class="rw">' + (l.reward.car ? '解锁 ' + D.carOf(l.reward.car).name : '解锁 ' + D.mapOf(l.reward.map).name) + '</em>' : '';
      return '<button type="button" class="levelrow' + (on ? ' on' : '') + '" data-level="' + l.id + '"' + (open ? '' : ' disabled') + '>' +
        '<span class="lvno">' + l.no + '</span>' +
        '<span class="lvname"><b>' + escapeHtml(l.name) + '</b><small>' + escapeHtml(sub) + rw + '</small></span>' +
        '<span class="lvstars">' + (open ? starsHtml(best ? best.stars : 0) : '🔒') + '</span>' +
        '</button>';
    }).join('');
  }

  function syncGo() {
    const pick = currentPick();
    const level = D.levelOf(pick);
    const btn = $('go');
    btn.disabled = !pick || !isUnlocked(pick);
    btn.textContent = level ? ('出发 · ' + level.no + ' ' + level.name + ' →') : '出发 →';
  }

  function render() {
    renderBooks(); renderMaps(); renderCars(); renderLevels(); syncGo();
  }

  // ---------------- 交互
  function pickFrom(e, attr) {
    let el = e.target;
    while (el && el !== document.documentElement) {
      if (el.dataset && el.dataset[attr] !== undefined && el.dataset[attr] !== null) return el;
      el = el.parentElement;
    }
    return null;
  }

  function wire() {
    $('maps').addEventListener('click', e => {
      const b = pickFrom(e, 'map');
      if (!b) return;
      const id = b.dataset.map;
      if (!save.maps.includes(id)) return;
      save.map = id; persist(); render();
    });
    $('cars').addEventListener('click', e => {
      const b = pickFrom(e, 'car');
      if (!b) return;
      const id = b.dataset.car;
      if (!save.cars.includes(id)) return;
      save.car = id; persist(); render();
    });
    $('levels').addEventListener('click', e => {
      const b = pickFrom(e, 'level');
      if (!b) return;
      const id = b.dataset.level;
      if (!isUnlocked(id)) return;
      save.pick[save.map] = id; persist(); render();
    });
    $('booksel').addEventListener('change', () => {
      save.book = $('booksel').value; persist();
    });
    $('go').addEventListener('click', () => { startRace(); });
    $('quit').addEventListener('click', () => { quitRace(); });
    $('again').addEventListener('click', () => {
      $('result').close();
      startRace(currentLevel && currentLevel.id);
    });
    $('next').addEventListener('click', () => {
      $('result').close();
      const list = D.levels;
      const i = list.findIndex(l => l.id === (currentLevel && currentLevel.id));
      const nxt = list[i + 1];
      if (nxt && isUnlocked(nxt.id)) {
        save.map = nxt.mapId;
        save.pick[nxt.mapId] = nxt.id;
        persist(); render(); startRace(nxt.id);
      } else quitRace();
    });
    $('tolobby').addEventListener('click', () => {
      $('result').close();
      quitRace();
    });
  }

  function startRace(levelId) {
    try { startGo(levelId); } catch (e) { const msg = 'ERR: ' + String((e && (e.stack || e.message)) || e).slice(0, 600); $('go').textContent = msg; $('levelTag').textContent = msg; }
  }
  function startGo(levelId) {
    if (!levelId) levelId = currentPick();
    if (!levelId || !isUnlocked(levelId)) return;
    const level = D.levelOf(levelId);
    const map = D.mapOf(level.mapId);
    const car = D.carOf(save.car);
    const qs = questions(level);
    if (!qs.length) return;
    currentLevel = level;
    document.body.dataset.scene = 'race';
    $('lobby').hidden = true;
    $('race').hidden = false;
    root.StageGame.start({
      map, level, car, words: qs,
      onFinish: result => onFinish(level, result)
    });
  }

  function quitRace() {
    root.StageGame.stop();
    document.body.dataset.scene = 'lobby';
    $('race').hidden = true;
    $('lobby').hidden = false;
    render();
  }

  function onFinish(level, result) {
    const rew = [];
    const prev = save.clea[level.id];
    if (result.cleared) {
      save.clea[level.id] = {
        time: prev ? Math.min(prev.time, result.time) : result.time,
        score: prev ? Math.max(prev.score, result.score) : result.score,
        stars: prev ? Math.max(prev.stars, result.stars) : result.stars
      };
      if (level.reward) {
        if (level.reward.car && !save.cars.includes(level.reward.car)) {
          save.cars.push(level.reward.car);
          rew.push('新任务车：' + D.carOf(level.reward.car).name);
        }
        if (level.reward.map && !save.maps.includes(level.reward.map)) {
          save.maps.push(level.reward.map);
          rew.push('新地图：' + D.mapOf(level.reward.map).name);
        }
      }
    }
    persist();
    render();

    $('resTitle').textContent = result.cleared ? '过关！' : '没过关';
    $('resTitle').dataset.state = result.cleared ? 'good' : 'badd';
    $('resStars').innerHTML = result.cleared ? starsHtml(result.stars) : '<span class="nofail">差 ' + Math.max(0, level.target - result.right) + ' 题过关</span>';
    $('resStats').innerHTML =
      '<div><span>答对</span><b>' + result.right + ' / ' + result.total + '</b></div>' +
      '<div><span>用时</span><b>' + fmtTime(result.time) + '</b></div>' +
      '<div><span>名次</span><b>' + (result.place || '—') + ' / 4</b></div>' +
      '<div><span>得分</span><b>' + result.score + '</b></div>';
    $('resReward').innerHTML = rew.length ? rew.map(r => '<span>' + escapeHtml(r) + '</span>').join('') : '';
    $('resReward').hidden = rew.length === 0;

    const list = D.levels;
    const i = list.findIndex(l => l.id === level.id);
    const nxt = list[i + 1];
    $('next').hidden = !(nxt && isUnlocked(nxt.id));
    $('result').showModal();
  }

  function boot() {
    save = load();
    wire();
    render();
    if (/auto=1/.test(location.search)) startRace();
  }
  boot();
})(window);
