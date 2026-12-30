/* 听页 · 新概念英语 1–4 册 · 首次打开学习页时自动导入（分包版）
   读 nce/parts.json 列出的分包（n ce/NCE*-p*.tingye.zip，每包 ≤ 94 MB，为 Git Hub Pages 的单文件 100 MB 限）。
   第一次打开时依次写入浏览器 IndexedDB（课文 + MP3）；中途断开下次只补没导过的包。 */
(function (root) {
  'use strict';
  const F = root.TingFormats;
  const S = root.TingStorage;
  const DONE = 'nce-auto-v2-done';
  const PROG = 'nce-auto-v2-parts';
  const BIDS = 'nce-auto-v2-books';
  const BUSY = 'nce-auto-v2-busy';

  function partList() {
    try {
      const p = JSON.parse(localStorage.getItem(PROG));
      return Array.isArray(p) ? p : [];
    } catch (e) { return []; }
  }
  function bookmarks() {
    try { return JSON.parse(localStorage.getItem(BIDS)) || {}; } catch (e) { return {}; }
  }

  async function run() {
    if (window.TingPreview) return;
    if (!document.querySelector('#study')) return;
    if (localStorage.getItem(DONE) === '1') return;
    if (localStorage.getItem('nce-auto-v1-done') === '1') {
      localStorage.setItem(DONE, '1');
      return;
    }
    const bus = localStorage.getItem(BUSY);
    if (bus && Date.now() - Number(bus) < 5 * 60 * 1000) return;
    localStorage.setItem(BUSY, String(Date.now()));

    const warn = document.querySelector('#warning');
    function say(s) {
      if (warn) { warn.hidden = false; warn.textContent = s; }
    }

    try {
      const res = await fetch('nce/parts.json');
      if (res.ok === false) throw Error('读取 nce/parts.json 失败（' + res.state + '）');
      const ix = await res.json();
      const vols = ix.volumes || {};
      const all = [];
      for (const v of [1, 2, 3, 4]) {
        const vol = vols[String(v)];
        if (vol && Array.isArray(vol.parts)) for (const p of vol.parts) all.push(p);
      }
      const done = partList();
      const todo = all.filter(p => done.indexOf(p) < 0);
      if (!todo.length) {
        localStorage.setItem(DONE, '1');
        localStorage.removeItem(BUSY);
        return;
      }
      if (!done.length) say('正在初次导入「新概念英语 1–4 册」…约 600 MB，共 ' + todo.length + ' 包，请等 1–4 分钟，别关页面。');
      await F.script('vendor/jszip.min.js');

      const bms = bookmarks();
      let step = 0;
      for (const v of [1, 2, 3, 4]) {
        const vol = vols[String(v)];
        if (!vol || !Array.isArray(vol.parts)) continue;
        if (!bms[String(v)]) {
          bms[String(v)] = S.id();
          localStorage.setItem(BIDS, JSON.stringify(bms));
        }
        const bookId = bms[String(v)];
        for (const part of vol.parts) {
          if (done.indexOf(part) >= 0) continue;
          step++;
          say('正在导入《' + (vol.title || ('新概念英语 ' + v + ' 册')) + '》…（第 ' + step + ' / ' + todo.length + ' 包）');
          const r = await fetch(part);
          if (r.ok === false) throw Error('读取 ' + part + ' 失败（' + r.state + '）');
          const bl = await r.blob();
          const nm = part.split('/').pop();
          const file = new File([bl], nm);
          const zip = await JSZip.loadAsync(file);
          const ent = zip.file('manifest.json');
          if (!ent) throw Error(part + ' 里没有 manifest.json');
          const mf = JSON.parse(await ent.async('string'));
          if (!mf || mf.format !== 'tingye-local' || !Array.isArray(mf.lessons)) throw Error(part + ' 备份格式不符');
          const entries = [];
          for (let n = 0; n < mf.lessons.length; n++) {
            const d = mf.lessons[n];
            const lines = (d.lines || []).map(l => {
              const row = { en: String(l.en || ''), zh: String(l.zh || '') };
              if (Number.isFinite(l.start) && l.start >= 0) row.start = l.start;
              if (Number.isFinite(l.end) && l.end > l.start) row.end = l.end;
              return row;
            });
            let sound = null;
            if (d.audioName) {
              const ae = zip.file('audio/' + n + '.mp3');
              if (!ae) throw Error(part + ' 缺 audio/' + n + '.mp3');
              const bytes = await ae.async('uint8array');
              sound = new File([bytes], d.audioName, { type: 'audio/mpeg' });
            }
            const src = d.book || {};
            const lesson = {
              id: S.id(),
              title: d.title,
              subtitle: d.subtitle || '',
              lines,
              type: 'lrc',
              audioName: d.audioName || null,
              manual: false,
              art: 'picnic',
              demo: false,
              created: Date.now() - n,
              book: {
                id: bookId,
                title: src.title || vol.title || ('新概念英语 ' + v + ' 册'),
                order: Number.isSafeInteger(src.order) ? src.order : v,
                from: Number.isSafeInteger(src.from) ? src.from : (n + 1),
                to: Number.isSafeInteger(src.to) ? src.to : (n + 1),
                total: Number.isSafeInteger(vol.total) ? vol.total : mf.lessons.length
              }
            };
            entries.push({ lesson, audio: sound });
          }
          await S.change(entries);
          done.push(part);
          localStorage.setItem(PROG, JSON.stringify(done));
        }
      }

      localStorage.setItem(DONE, '1');
      localStorage.removeItem(BUSY);
      say('「新概念英语 1–4 册」导入完成，马上刷新进入学习…');
      setTimeout(() => { location.reload(); }, 500);
    } catch (e) {
      localStorage.removeItem(BUSY);
      say('NCE导入失败: ' + String((e && (e.stack || e.message)) || e).slice(0, 260));
    }
  }

  setTimeout(() => { run(); }, 900);
})(window);
