/* 闯关大厅的 DOM 桩测试：加载 data.js + app.js，跑 render() 与 questions() 逻辑 */
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..', 'js');

function el(id) {
  const handlers = {};
  return {
    id, textContent: '', innerHTML: '', innerText: '', hidden: false, disabled: false,
    clientWidth: 800, clientHeight: 600, style: {}, dataset: {}, listeners: handlers,
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    showModal() {}, close() {}
  };
}
const els = {};
global.document = {
  documentElement: el('html'),
  body: el('body'),
  getElementById(id) { if (!els[id]) els[id] = el(id); return els[id]; },
  addEventListener() {}
};
const mem = {};
global.localStorage = {
  getItem(k) { return mem[k] === undefined ? null : mem[k]; },
  setItem(k, v) { mem[k] = String(v); }
};
const words = [];
for (let i = 0; i < 30; i++) words.push({ en: 'word' + i, zh: '词' + i, ipa: '/w' + i + '/', example: 'Ex ' + i + '.', transletion: '例' + i });
global.KartWords = { packs: [{ id: 'nce1', title: '新概念英语 1 册', words }] };
global.window = global;
global.location = { search: '' };

for (const f of ['data.js', 'app.js']) {
  const code = fs.readFileSync(path.join(BASE, f), 'utf-8');
  eval(code);
}
console.log('lobby levels html length =', els['levels'].innerHTML.length, 'maps', els['maps'].innerHTML.length, 'cars', els['cars'].innerHTML.length);
console.log('go label =', els['go'].textContent);

let caught = null;
global.StageGame = {
  start(o) {
    console.log('race start: words =', o.words.length, 'level =', o.level.id, 'map =', o.map.id, 'car =', o.car.id);
    console.log('options ok =', o.words.every(q => q.options.length === 4 && q.correctIndex >= 0 && q.options[q.correctIndex] === q.word));
    caught = o;
  },
  stop() {}
};
els['go'].listeners.click();
if (!caught) console.log('GO CLICK FAILED');

// 过关存档测试：模拟结算 → 解锁 1-2 → 1-2 奖励 car fox
const level1 = global.StageData.levelOf('snow-1');
caught.onFinish({ cleared: true, right: 5, total: 7, time: 42.3, score: 88, stars: 2, levelId: 'snow-1' });

// 下一关 + 奖励解锁：点「下一关」→ 1-2 开赛 → 过关 → 解锁北极狐；再清 1-3 → 解锁日落海岸
els['next'].listeners.click();
if (!caught || caught.level.id !== 'snow-2') console.log('NEXT FAILED', caught && caught.level.id);
caught.onFinish({ cleared: true, right: 7, total: 8, time: 35.5, score: 120, stars: 3, levelId: 'snow-2' });
console.log('after 1-2: cars =', JSON.parse(global.localStorage.getItem('tingye-stage-v1')).cars);
els['next'].listeners.click();
console.log('now level =', caught.level.id);
caught.onFinish({ cleared: true, right: 8, total: 9, time: 38.2, score: 140, stars: 2, levelId: 'snow-3' });
const s3 = JSON.parse(global.localStorage.getItem('tingye-stage-v1'));
console.log('after 1-3: maps =', s3.maps, 'cars =', s3.cars);
console.log('lact lobby maps html has coast unlocked?', !els['maps'].innerHTML.includes('data-map="coast" disabled'));
console.log('saved =', global.localStorage.getItem('tingye-stage-v1'));
console.log('next hidden =', els['next'].hidden, '| resTitle =', els['resTitle'].textContent);
