/* 听页 · 新概念英语 1–4 册 · 补上中英译文与单词（只一次）
   把 nce/NCE-zh.json（按句重建的 en/zh + 本课词表）写回已导入的课程记录；不动录音。 */
(function (root) {
  'use strict';
  const S = root.TingStorage;
  const DONE = 'nce-zh-v1-done';
  const BUSY = 'nce-zh-v1-busy';

  async function run() {
    if (window.TingPreview) return;
    if (!document.querySelector('#study')) return;
    if (localStorage.getItem(DONE) === '1') return;
    if (localStorage.getItem('nce-auto-v2-done') !== '1' && localStorage.getItem('nce-auto-v1-done') !== '1') {
      setTimeout(() => { run(); }, 1500);
      return;
    }
    if (localStorage.getItem(BUSY) === '1') return;
    localStorage.setItem(BUSY, '1');

    const warn = document.querySelector('#warning');
    function say(s) {
      if (warn) { warn.hidden = false; warn.textContent = s; }
    }

    try {
      say('正在为「新概念英语 1–4 册」补上中文译文与单词…（只这一次）');
      const r = await fetch('nce/NCE-zh.json');
      if (r.ok === false) throw Error('读取 nce/NCE-zh.json 失败（' + r.state + '）');
      const data = await r.json();
      const books = data.books || {};
      const live = await S.open();
      const entries = [];
      for (const v of [1, 2, 3, 4]) {
        const zhBook = books[String(v)] || [];
        const mine = live.filter(l => Number(l.book ? l.book.order : 0) === v &&
          String(l.book ? l.book.title : '').includes('新概念英语'));
        mine.sort((a, b) => Number(a.book && a.book.from || 0) - Number(b.book && b.book.from || 0) || b.created - a.created);
        if (!mine.length) {
          if (zhBook.length) say('译文：第 ' + v + ' 册还没导入，先跳过。');
          continue;
        }
        if (mine.length !== zhBook.length) {
          throw Error('第 ' + v + ' 册课数不符：库里 ' + mine.length + ' / 译文 ' + zhBook.length);
        }
        for (let n = 0; n < mine.length; n++) {
          const src = zhBook[n];
          const lesson = Object.assign({}, mine[n], { lines: src.lines || [], words: src.words || [] });
          entries.push({ lesson, audio: undefined });
        }
      }
      if (!entries.length) throw Error('资料库里没有找到新概念英语的课。');
      await S.change(entries);
      localStorage.setItem(DONE, '1');
      localStorage.removeItem(BUSY);
      say('译文与单词已补上，马上刷新…');
      setTimeout(() => { location.reload(); }, 500);
    } catch (e) {
      localStorage.removeItem(BUSY);
      say('译料补齐失败: ' + String((e && (e.stack || e.message)) || e).slice(0, 260));
    }
  }

  setTimeout(() => { run(); }, 1500);
})(window);
