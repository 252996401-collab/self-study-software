/* 三辆任务车的 3D 模型（three.js 原始几何拼装，前向 = -z） */
(function (root) {
  'use strict';
  const T = root.THREE;
  const PI = Math.PI;

  function create(spec) {
    const group = new T.Group();
    const body = new T.MeshLambertMaterial({ color: spec.color });
    const dark = new T.MeshLambertMaterial({ color: 0x232840 });
    const white = new T.MeshLambertMaterial({ color: 0xf3f6ff });
    const glass = new T.MeshLambertMaterial({ color: 0x9fdcff });
    const tire = new T.MeshLambertMaterial({ color: 0x14161f });
    const gold = new T.MeshLambertMaterial({ color: 0xffd45e });
    const lampMat = new T.MeshBasicMaterial({ color: 0xffe27a });
    const skin = new T.MeshLambertMaterial({ color: 0xffc9a8 });

    function add(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      group.add(m);
      return m;
    }

    // 车体（前 = -z）
    add(new T.BoxGeometry(1.62, .34, 2.86), body, 0, .52, .05);
    add(new T.BoxGeometry(1.36, .28, .78), body, 0, .49, -1.28);
    add(new T.BoxGeometry(1.5, .18, .62), body, 0, .325, -1.22);
    add(new T.BoxGeometry(1.26, .36, 1.32), dark, 0, .86, .12);
    add(new T.BoxGeometry(1.04, .26, .07), glass, 0, .89, -.46);
    add(new T.BoxGeometry(1.02, .24, .07), glass, 0, .89, .72);
    // 尾翼
    add(new T.BoxGeometry(.1, .36, .1), dark, -.62, .98, 1.22);
    add(new T.BoxGeometry(.1, .36, .1), dark, .62, .98, 1.22);
    add(new T.BoxGeometry(1.6, .09, .44), body, 0, 1.19, 1.28);
    // 车轮
    const wheel = new T.CylinderGeometry(.36, .36, .28, 14);
    const hub = new T.CylinderGeometry(.18, .18, .3, 10);
    for (const zz of [-1.02, 1.0]) {
      for (const s of [-1, 1]) {
        add(wheel, tire, s * .85, .36, zz, 0, 0, PI / 2);
        add(hub, gold, s * .85, .36, zz, 0, 0, PI / 2);
      }
    }
    // 车灯
    add(new T.BoxGeometry(.3, .14, .06), lampMat, -.48, .56, -1.68);
    add(new T.BoxGeometry(.3, .14, .06), lampMat, .48, .56, -1.68);
    // 车手
    add(new T.SphereGeometry(.22, 12, 10), white, 0, 1.13, .12);
    add(new T.SphereGeometry(.21, 12, 10), skin, 0, 1.07, .09);

    // 双喷尾焰（默认隐藏）
    const flames = new T.Group();
    const fam = new T.MeshBasicMaterial({ color: 0x8fe9ff });
    for (const s of [-1, 1]) {
      const f = new T.Mesh(new T.CylinderGeometry(.02, .17, 1, 8), fam);
      f.rotation.x = PI / 2;
      f.position.set(s * .45, .5, 1.95);
      flames.add(f);
    }
    flames.visible = false;
    group.add(flames);
    return { group, flames };
  }

  root.StageCar = { create };
})(window);
