/* 任务车模型：直接用原版的 makeSleigh（圣诞雪橇 + 小熊车手）/ makeKart（卡丁 + 小熊），
   附车底阴影、雪橇灯串与双喷尾焰（双喷时显示）。 */
(function (root) {
  'use strict';
  const T = root.THREE;
  const PI = Math.PI;

  let shadeTex = null;
  function shadowTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    rg.addColorStop(0, '#0b152eeb');
    rg.addColorStop(.65, '#15213aba');
    rg.addColorStop(1, '#18283d00');
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  function create(spec, wintor) {
    const mod = (wintor ? root.makeSleigh : root.makeKart)({ color: spec.color, number: 7, lowDetail: false });
    mod.traverse(m => { if (m.isMesh && !m.material.transparent) m.castShadow = true; });

    const base = new T.Group();
    base.add(mod);

    if (!shadeTex) shadeTex = shadowTexture();
    const shade = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, map: shadeTex, transparent: true, depthWrite: false }));
    shade.position.set(0, .027, 0);
    shade.rotation.x = -PI / 2;
    shade.scale.set(wintor ? 2.63 : 3.03, wintor ? 3.85 : 3.72, 1);
    base.add(shade);

    // 双喷尾焰
    const flames = new T.Group();
    const fam = new T.MeshBasicMaterial({ color: 0x8fe9ff });
    for (const s of [-1, 1]) {
      const f = new T.Mesh(new T.CylinderGeometry(.02, .17, 1, 8), fam);
      f.rotation.x = PI / 2;
      f.position.set(s * .42, .34, 2.45);
      flames.add(f);
    }
    flames.visible = false;
    base.add(flames);

    let lights = null;
    if (wintor && root.TingyeWinter && mod.userData && mod.userData.lights) {
      try { lights = root.TingyeWinter.lights(mod, mod.userData.lights, .76); } catch (e) {}
    }
    return { group: base, mod, lights, wintor, flames };
  }

  root.StageCar = { create };
})(window);
