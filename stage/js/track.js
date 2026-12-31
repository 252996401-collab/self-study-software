/* 闯关赛道：样条曲线采样（弧长/切线/朝向），原版道路与景物构造共用这份 track 对象 */
(function (root) {
  'use strict';
  const T = root.THREE;

  function mix(a, b, t) { return a + (b - a) * t; }

  function create(map) {
    const s = map.scale || { x: 1, y: 1 };
    const pts = map.points.map(([x, y, z]) => new T.Vector3(x * s.x, y * s.y, z * s.x));
    const curve = new T.CatmullRomCurve3(pts, true);
    curve.arcLengthDivisions = 2400;
    const length = curve.getLength();
    const N = Math.ceil(length / 2.2);
    const step = length / N;
    const samples = curve.getSpacedPoints(N);
    const frames = samples.slice(0, N).map((p, i) => {
      const v = samples[(i + 1) % N].clone().sub(samples[(i + N - 1) % N]).normalize();
      return { p, yaw: Math.atan2(v.x, -v.z), slop: Math.asin(v.y) };
    });
    const wrap = n => (n % N + N) % N;
    const diff = x => Math.atan2(Math.sin(x), Math.cos(x));
    function at(d, x = 0, h = 0) {
      const n = (((d / step) % N) + N) % N;
      const i = Math.floor(n), f = n - i;
      const l = frames[i], r = frames[(i + 1) % N];
      const yaw = l.yaw + diff(r.yaw - l.yaw) * f;
      return {
        x: mix(l.p.x, r.p.x, f) + Math.cos(yaw) * x,
        y: mix(l.p.y, r.p.y, f) + h,
        z: mix(l.p.z, r.p.z, f) + Math.sin(yaw) * x,
        yaw, slop: mix(l.slop, r.slop, f)
      };
    }
    function turn(d) {
      const i = Math.round(d / step);
      return diff(frames[wrap(i + 10)].yaw - frames[wrap(i - 10)].yaw) / (20 * step);
    }
    // 跳台：f 为跳台终点在赛道上的比例位置（原版 ramps 结构 {d, run, height}）
    const ramps = (map.rampFrac || []).map((f, i) => ({ id: i, d: Math.round(length * f), run: 15 + (i % 2), height: 2.7 + (i % 3) * .36 }));
    const rampAt = d => ramps.find(r => d >= r.d - r.run && d <= r.d);
    const rise = d => {
      const r = rampAt(d);
      if (!r) return 0;
      const f = (d - r.d + r.run) / r.run;
      return r.height * f * f * (1.62 - .62 * f);
    };
    // 原版道路带宽 ±7.6m（护栏 ±7.94），可行驶范围取 ±6.7m。
    return { at, length, step, turn, frames, N, ramps, rise, rampAt, scale: 1, hw: 6.7 };
  }

  root.StageTrack = { create };
})(window);
