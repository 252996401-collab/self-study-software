/* 单词飞车 · 闯关模式：2 张地图 × 3 辆任务车 × 6 关 + 解锁表 */
(function (root) {
  'use strict';

  const maps = [
    {
      id: 'snow',
      name: '圣诞雪湾',
      sub: '雪橇赛道',
      winter: true,
      fog: 0xb0edfc, fogDensity: 0.0074,
      ground: 0xdff2ff,
      roadA: 0x2c3247, roadB: 0x343b53,
      curbA: 0xd63a4a, curbB: 0xf7f9ff,
      edge: 0xe9eefb,
      roadHalf: 5.4,
      rampFrac: [0.33, 0.56, 0.79],
      points: [[0, 0, 0], [0, 0, -42], [12, .3, -80], [65, 2, -113], [96, 3, -164], [85, 4, -202], [45, 5, -234], [43, 6, -279], [91, 7, -314], [161, 6, -307], [220, 3, -260], [224, 1, -197], [195, 0, -140], [210, 0, -90], [279, 1, -48], [303, 2, 2], [276, 3, 56], [213, 3, 80], [165, 3, 55], [130, 4, 17], [82, 3, 13], [54, 1, 52], [9, 0, 48]],
      scale: { x: 0.52, y: 0.42 }
    },
    {
      id: 'coast',
      name: '日落海岸',
      sub: '海风大道',
      winter: false,
      fog: 0xffd2b6, fogDensity: 0.0064,
      ground: 0x66886e,
      roadA: 0x383246, roadB: 0x403a50,
      curbA: 0xf2a625, curbB: 0xfff4dc,
      edge: 0xffd98a,
      roadHalf: 5.8,
      rampFrac: [0.30, 0.54, 0.77],
      points: [[0, 0, 0], [0, 0, -62], [10, .6, -118], [52, 1.4, -156], [108, 2, -170], [152, 2.6, -196], [172, 3, -246], [158, 3.4, -304], [112, 3.8, -338], [56, 4, -332], [14, 3.6, -290], [-6, 3, -236], [2, 2.4, -182], [30, 1.8, -140], [52, 1.2, -92], [46, .6, -44], [24, .2, -6]],
      scale: { x: 0.86, y: 0.55 }
    }
  ];

  const cars = [
    {
      id: 'sled', name: '雪橇号', tag: '均衡 · 初始任务车',
      color: 0xe20d32, accent: 0xfff3d0,
      speed: 1.0, acc: 1.0, grip: 1.0,
      desc: '起步车：速度、加速、转向都匀，哪关都能跑。'
    },
    {
      id: 'fox', name: '北极狐', tag: '加速猛 · 弯道灵',
      color: 0xf9a325, accent: 0xfff3d0,
      speed: 0.93, acc: 1.28, grip: 1.18,
      desc: '双喷更劲、转向更灵，极速略输雪橇号。'
    },
    {
      id: 'thunder', name: '雷光号', tag: '极速高 · 转向沉',
      color: 0x7654eb, accent: 0x9ff2ff,
      speed: 1.16, acc: 0.88, grip: 0.84,
      desc: '极速最高，加速与转向稍重。'
    }
  ];

  const levels = [
    { id: 'snow-1', mapId: 'snow', no: '1-1', name: '雪湾初驶', words: 7, target: 5, par: 38, reward: null },
    { id: 'snow-2', mapId: 'snow', no: '1-2', name: '雪橇坡道', words: 8, target: 6, par: 42, reward: { car: 'fox' } },
    { id: 'snow-3', mapId: 'snow', no: '1-3', name: '雪湾决战', words: 9, target: 7, par: 46, reward: { map: 'coast' } },
    { id: 'coast-1', mapId: 'coast', no: '2-1', name: '海风起跑', words: 8, target: 6, par: 42, reward: null },
    { id: 'coast-2', mapId: 'coast', no: '2-2', name: '礁岸弯道', words: 10, target: 8, par: 46, reward: { car: 'thunder' } },
    { id: 'coast-3', mapId: 'coast', no: '2-3', name: '日落决战', words: 12, target: 10, par: 50, reward: null }
  ];

  root.StageData = {
    maps, cars, levels,
    mapOf(id) { return maps.find(m => m.id === id); },
    carOf(id) { return cars.find(c => c.id === id); },
    levelOf(id) { return levels.find(l => l.id === id); },
    levelsOf(mapId) { return levels.filter(l => l.mapId === mapId); }
  };
})(window);
