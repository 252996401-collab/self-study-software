/* 闯关地图：样条曲线采样、路面/路肩带、路旁景物与远景（three.js 顶点色批处理） */
(function (root) {
  'use strict';
  const T = root.THREE;
  const PI = Math.PI;

  function mix(a, b, t) { return a + (b - a) * t; }

  // 把若干原始几何凭 3×4 变换烘成一块 BufferGeometry（顶点色），一次绘制。
  function bake(parent, items) {
    const V = new T.Vector3();
    const obj = new T.Object3D();
    const normalMat = new T.Matrix3();
    const tint = new T.Color();
    const pos = [], nor = [], col = [], idx = [];
    for (const it of items) {
      obj.position.set(it.x || 0, it.y || 0, it.z || 0);
      obj.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      obj.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
      obj.updateMatrix();
      normalMat.getNormalMatrix(obj.matrix);
      tint.set(it.color);
      const g = it.geo, base = pos.length / 3;
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        V.fromBufferAttribute(p, i).applyMatrix4(obj.matrix);
        pos.push(V.x, V.y, V.z);
        V.fromBufferAttribute(n, i).applyNormalMatrix(normalMat);
        nor.push(V.x, V.y, V.z);
        col.push(tint.r, tint.g, tint.b);
      }
      if (g.index) {
        for (const j of g.index.array) idx.push(base + j);
      } else {
        for (let i = 0; i < p.count; i++) idx.push(base + i);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }));
    parent.add(m);
    return m;
  }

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

    const group = new T.Group();
    const hw = map.roadHalf;

    // ---- 路面带（7 条横带：路肩、边线、车道、中虚线路）
    const X = [-hw - .95, -hw, -hw + .4, -.18, .18, hw - .4, hw, hw + .95];
    const pos = [], nor = [], col = [], idx = [];
    const tint = new T.Color();
    function stripColor(j, i) {
      if (j === 0 || j === 6) return Math.floor(i / 3) % 2 ? map.curbA : map.curbB;
      if (j === 1 || j === 5) return map.edge;
      if (j === 3) return (i % 9) < 3 ? map.edge : (i % 2 ? map.roadA : map.roadB);
      return i % 2 ? map.roadA : map.roadB;
    }
    for (let i = 0; i < N; i++) {
      const f = frames[i];
      const cx = Math.cos(f.yaw), sx = Math.sin(f.yaw);
      for (let j = 0; j < 7; j++) {
        tint.set(stripColor(j, i));
        const xl = X[j], xr = X[j + 1];
        pos.push(f.p.x + cx * xl, f.p.y + .04, f.p.z + sx * xl, f.p.x + cx * xr, f.p.y + .04, f.p.z + sx * xr);
        nor.push(0, 1, 0, 0, 1, 0);
        col.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
      }
    }
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      for (let j = 0; j < 7; j++) {
        const a = (i * 7 + j) * 2, b = a + 1, d = (i2 * 7 + j) * 2, c = d + 1;
        idx.push(a, b, c, a, c, d);
      }
    }
    const roadGeo = new T.BufferGeometry();
    roadGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    roadGeo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    roadGeo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    roadGeo.setIndex(idx);
    const roadMesh = new T.Mesh(roadGeo, new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: T.DoubleSide }));
    group.add(roadMesh);

    // ---- 路旁景物（雪橇 / 灯杆 / 岩石）
    let seed = map.id === 'snow' ? 20261231 : 77123;
    const rnd = () => (seed = (seed * 16807 + 5) % 2147483647) / 2147483647;
    const items = [];
    const trunk = new T.CylinderGeometry(.16, .24, 1, 7);
    const cone = new T.CylinderGeometry(.02, 1, 1, 9);
    const pole = new T.CylinderGeometry(.1, .12, 1, 6);
    const bulb = new T.SphereGeometry(1, 10, 8);
    const rockG = new T.IcosahedronGeometry(1, 1);
    const isSnow = map.id === 'snow';
    const span = length / Math.max(6, Math.round(length / 16));
    for (let d = 6; d < length - 6; d += span) {
      for (const side of [-1, 1]) {
        if (rnd() < .18) continue;
        const off = hw + 3.0 + rnd() * 6.5;
        const p = at(d + (rnd() - .5) * 8, side * off, 0);
        if (isSnow) {
          const sc = .8 + rnd() * .5;
          items.push({ geo: trunk, color: 0x6c4a34, x: p.x, y: p.y + .55 * sc, z: p.z, sx: sc, sy: 1.25 * sc, sz: sc });
          items.push({ geo: cone, color: 0x2e6d58, x: p.x, y: p.y + 1.75 * sc, z: p.z, sx: 1.95 * sc, sy: 2.1 * sc, sz: 1.95 * sc });
          items.push({ geo: cone, color: 0x3a8a6c, x: p.x, y: p.y + 2.9 * sc, z: p.z, sx: 1.45 * sc, sy: 1.75 * sc, sz: 1.45 * sc });
          items.push({ geo: cone, color: 0xf4faff, x: p.x, y: p.y + 3.9 * sc, z: p.z, sx: .92 * sc, sy: 1.3 * sc, sz: .92 * sc });
          if (rnd() < .35) items.push({ geo: rockG, color: 0xc9dcec, x: p.x + (rnd() - .5) * 2.4, y: p.y + .3, z: p.z + (rnd() - .5) * 2, sx: .8 + rnd() * .7, sy: .5 + rnd() * .4, sz: .7 + rnd() * .6, ry: rnd() * 3 });
        } else {
          if (rnd() < .6) {
            items.push({ geo: pole, color: 0x4d4f66, x: p.x, y: p.y + 2.6, z: p.z, sx: 1, sy: 5.2, sz: 1 });
            items.push({ geo: bulb, color: 0xffe08a, x: p.x, y: p.y + 5.35, z: p.z, sx: .42, sy: .42, sz: .42 });
          } else {
            const sc = .7 + rnd() * .7;
            items.push({ geo: rockG, color: 0xb98b62, x: p.x, y: p.y + .35 * sc, z: p.z, sx: 1.1 * sc, sy: .62 * sc, sz: .95 * sc, ry: rnd() * 3 });
          }
        }
      }
    }

    // ---- 远景山与地面
    let cx = 0, cz = 0;
    for (const f of frames) { cx += f.p.x; cz += f.p.z; }
    cx /= N; cz /= N;
    let far = 0;
    for (const f of frames) far = Math.max(far, Math.hypot(f.p.x - cx, f.p.z - cz));
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * PI * 2 + rnd() * .5;
      const R = far + 130 + rnd() * 95;
      const h = 34 + rnd() * 46;
      items.push({
        geo: cone, color: isSnow ? 0xdcecfa : 0x4b3f62,
        x: cx + Math.cos(a) * R, y: h * .5 - 2, z: cz + Math.sin(a) * R,
        sx: 62 + rnd() * 46, sy: h, sz: 62 + rnd() * 46, ry: rnd() * 3
      });
    }
    const plane = new T.PlaneGeometry();
    items.push({ geo: plane, color: map.ground, y: -.16, rx: -PI / 2, sx: 3200, sy: 3200 });
    bake(group, items);

    return { group, at, length, step, turn, frames, N, hw };
  }

  root.StageTrack = { create };
})(window);
