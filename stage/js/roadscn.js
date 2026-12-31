(function(){
'use strict';
const T=THREE,V=T.Vector3,PI=Math.PI,TAU=2*PI;
const basic=(color,options)=>new T.MeshBasicMaterial({color,...options});
const lit=(color,options)=>new T.MeshLambertMaterial({color,...options});
const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry();
function mesh(parent,geo,mat,x=0,y=0,z=0){
  const m=new T.Mesh(geo,mat);
  m.position.set(x,y,z);parent.add(m);return m;
}
function texture(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
function locate(obj,p,angle=0){
  obj.position.set(p.x,p.y,p.z);
  obj.rotation.set(p.slope,-p.yaw+angle,0,'YXZ');
  return obj;
}
function batch(parent,models,instances=0){
  const v=new V(),n=new T.Matrix3();
  const p=[],normal=[],color=[],idx=[],light=[];
  for(const model of models){
    model.updateMatrixWorld(true);
    model.traverse(m=>{
      if(!m.isMesh)return;
      const g=m.geometry,col=m.material.color,base=p.length/3;
      n.getNormalMatrix(m.matrixWorld);
      const warm=[0xffeea8,0xffda6b].includes(col.getHex())?1:0;
      for(let i=0;i<g.attributes.position.count;i++){
        v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(m.matrixWorld);p.push(v.x,v.y,v.z);
        v.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(n);normal.push(v.x,v.y,v.z);
        color.push(col.r,col.g,col.b);light.push(warm);
      }
      if(g.index)for(const j of g.index.array)idx.push(base+j);
      else for(let j=0;j<g.attributes.position.count;j++)idx.push(base+j);
    });
  }
  const geo=new T.BufferGeometry();
  for(const [name,values] of Object.entries({position:p,normal,color}))geo.setAttribute(name,new T.Float32BufferAttribute(values,3));
  geo.setIndex(idx);
  geo.setAttribute('lamp',new T.Float32BufferAttribute(light,1));
  // 暖窗、树顶星和灯带带有自发光，月光下也保留金色。
  const material=lit(0xffffff,{vertexColors:true});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float lamp;varying float glow;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n glow=lamp;');
    shader.fragmentShader='varying float glow;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=glow*vec3(1.0,.51,.115);');
  };
  const m=instances?new T.InstancedMesh(geo,material,instances):new T.Mesh(geo,material);
  parent.add(m);
  m.castShadow=m.receiveShadow=true;
  return m;
}
function sky(scene){
  const dome=mesh(scene,new T.SphereGeometry(470,38,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{night:{value:0},winter:{value:0}},
    vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec3 dir; uniform float night,winter;
      void main(){
        float y=normalize(dir).y;
        vec3 c=mix(vec3(1.,.91,.884),vec3(.70,.843,.999),smoothstep(-.06,.125,y));
        c=mix(c,vec3(.324,.481,.95),smoothstep(.04,.42,y));
        vec3 moonlight=mix(vec3(.72,.462,.68),vec3(.048,.076,.245),smoothstep(-.08,.23,y));
        if(winter<.5){
          c=mix(vec3(.87,.974,1.),vec3(.52,.807,1.),smoothstep(-.06,.125,y));
          c=mix(c,vec3(.365,.425,.98),smoothstep(.04,.42,y));
          moonlight=mix(vec3(.58,.414,.78),vec3(.09,.067,.26),smoothstep(-.09,.28,y));
        }
        if(night<.5){gl_FragColor=vec4(c,1.);return;}
        vec2 st=vec2(atan(dir.x,dir.z),asin(y))*53.;
        float star=fract(sin(dot(floor(st),vec2(12.9898,78.233)))*43758.5453);
        float wave=.23+.04*sin(dir.x*.008+dir.z*.01);
        moonlight+=winter*vec3(.01,.21,.22)*(1.-smoothstep(.01,.48,abs(y-wave)*4.))*smoothstep(.08,.21,y);
        float sparkle=1.-smoothstep(.018,.113,length(fract(st)-.5));
        moonlight+=step(.955,star)*sparkle*smoothstep(.025,.23,y)*.86;
        gl_FragColor=vec4(mix(c,moonlight,night),1.);
      }`
  }));
  dome.renderOrder=-2;
  const patches=[];
  for(let n=0;n<7;n++){
    const t=texture(1024,320,(c,w,h)=>{
      let g=c.createLinearGradient(0,0,0,h);
      g.addColorStop(0,'white');g.addColorStop(.7,'#fcfeff');g.addColorStop(1,'#bae7fc');
      c.fillStyle=g;
      for(let i=0;i<13;i++){
        const x=100+i*67;
        const r=(.53+.47*Math.sin(PI*i/12))*(61+Math.random()*82);
        c.beginPath();c.ellipse(x,249-r*.64,r*1.12,r,0,0,TAU);c.fill();
      }
      c.beginPath();c.ellipse(512,253,499,34,0,0,TAU);c.fill();
    });
    patches.push(new T.SpriteMaterial({map:t,transparent:true,depthWrite:false,fog:false,opacity:.96}));
  }
  const cloudGroup=new T.Group();scene.add(cloudGroup);
  for(let j=0;j<39;j++){
    const a=j*2.4,s=40+Math.random()*105;
    const cloud=new T.Sprite(patches[j%7]);
    cloud.position.set(Math.cos(a)*285,8+Math.pow(Math.random(),1.9)*95,Math.sin(a)*285);
    cloud.scale.set(s,s*.3125,1);cloud.renderOrder=-1;cloudGroup.add(cloud);
  }
  return (camera,t,night,winter)=>{
    dome.material.uniforms.winter.value=Number(winter);
    if(dome.material.uniforms.night.value!==Number(night)){
      dome.material.uniforms.night.value=Number(night);
      for(const mat of patches){mat.color.set(night?0x8870ce:0xffffff);mat.opacity=night?.27:.96}
    }
    dome.position.copy(camera.position);cloudGroup.position.copy(camera.position);cloudGroup.rotation.y=t*.0016};
}
function buildRoad(scene,track,winter=true){
  const {at,length}=track;
  const tile=texture(1024,1024,(c,w,h)=>{
    let seed=12024;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    if(!winter){
      const z=c.createImageData(w,h),data=z.data;
      for(let i=0;i<data.length;i+=4){
        const v=(random()-.5)*19;
        data[i]=123+v;data[i+1]=122+v;data[i+2]=156+v;data[i+3]=255;
      }
      c.putImageData(z,0,0);
      for(let i=0;i<1100;i++){
        c.fillStyle=i%2?'#52618418':'#aecaff20';
        c.fillRect(random()*1024,random()*1024,random()*3,random()*13);
      }
      for(let i=0;i<2;i++){
        c.fillStyle='#fffcef';c.fillRect(i?979:35,0,11,h);
        c.fillStyle='#eefaffc6';c.fillRect(i?677:339,0,8,307);
        c.fillStyle='#25346013';c.fillRect(i?999:0,0,25,h);
      }
      return;
    }
    // 蓝冰中封住的颗粒、交错划痕和两边的浮雪。
    const z=c.createImageData(w,h),data=z.data;
    for(let i=0;i<data.length;i+=4){
      const x=(i/4)%w,y=Math.floor(i/4/w),f=y/h*TAU;
      const d=Math.min(x,w-x);
      const bank=Math.max(0,1-d/(147+14*Math.sin(f*4)+9*Math.cos(f*9)+random()*14));
      const v=4*Math.sin(f*2+x*.069)+4*Math.cos(x*.067)+Math.sin(x*.165+f*5)*2+(random()-.5)*13;
      data[i]=135+v+96*bank;data[i+1]=185+v+59*bank;data[i+2]=222+v+32*bank;data[i+3]=255;
    }
    c.putImageData(z,0,0);
    c.lineCap='round';
    for(let i=0;i<540;i++){
      const x=random()*w,y=random()*h,stretch=14+random()**4*345;
      const shift=(random()-.5)*stretch*.19;
      c.strokeStyle=['#ecffff20','#4f85ad1c','#c8fcff42'][i%3];c.lineWidth=.35+random()*1.54;
      c.beginPath();
      for(const v of [-h,0,h]){
        c.moveTo(x,y+v);c.quadraticCurveTo(x+shift*.8,y+v+stretch*.33,x+shift,y+v+stretch);
      }
      c.stroke();
    }
    for(let i=0;i<2800;i++){
      const x=i<1000?random()*w:Math.abs(i%2*w-random()**2*125);
      c.fillStyle=i%3?'#e9ffff77':'#ffffff45';
      c.beginPath();c.arc(x,random()*h,.3+random()**2*2.4,0,TAU);c.fill();
    }
    for(let i=0;i<2;i++){
      c.fillStyle='#fffefabe';c.fillRect(i?977:39,0,8,h);
      c.fillStyle='#ffffff5b';c.fillRect(i?679:341,0,5,267);
      // 冰面边缘的雪花路标。
      c.save();c.translate(i?935:89,500);
      c.strokeStyle='#edfaffca';c.lineWidth=4.8;c.scale(1,1.48);
      for(let j=0;j<6;j++){
        c.beginPath();c.moveTo(0,0);c.lineTo(0,-36);c.moveTo(-9,-27);c.lineTo(0,-19);c.lineTo(9,-27);c.stroke();c.rotate(PI/3);
      }
      c.restore();
    }
  });
  const red=texture(64,256,(c,w,h)=>{c.fillStyle='#fffdf4';c.fillRect(0,0,w,h);c.fillStyle=winter?'#ed2546':'#f6af32';c.fillRect(0,0,w,h/2)});
  const rails=texture(64,256,(c,w,h)=>{c.fillStyle='#fafcff';c.fillRect(0,0,w,h);c.fillStyle=winter?'#dd2447':'#8666ee';c.fillRect(0,0,w,h/2);c.fillStyle=winter?'#efe5fa':'#544399';c.fillRect(0,0,9,h);c.fillStyle=winter?'#8c4268':'#543eba';c.fillRect(53,0,11,h)});
  for(const tex of [tile,red,rails])tex.wrapT=T.RepeatWrapping;
  function band(a,b,y1,y2,color,map=null,repeat=8,cast=false){
    const p=[],uv=[],indices=[],N=Math.ceil(length/1.5);
    for(let i=0;i<=N;i++){
      const d=i/N*length,l=at(d,a,y1),r=at(d,b,y2);
      p.push(l.x,l.y,l.z,r.x,r.y,r.z);const v=i/N*Math.round(length/repeat);
      uv.push(0,v,1,v);
      if(i===N)break;
      let n=i*2;
      if(a<b)indices.push(n,n+1,n+2,n+1,n+3,n+2);
      else indices.push(n,n+2,n+1,n+1,n+2,n+3);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    const m=mesh(scene,g,lit(color,{map,side:T.DoubleSide}));m.receiveShadow=true;m.castShadow=cast;
  }
  band(-7.6,7.6,0,0,0xffffff,tile,10);
  for(const dir of [-1,1]){
    band(dir*7.25,dir*7.96,.01,.09,0xffffff,red,4.4);
    band(dir*7.94,dir*7.94,-.04,.79,0xffffff,rails,8,true);
    band(dir*7.94,dir*8.31,.79,.79,0xf8fcff);
    band(dir*8.31,dir*8.31,-.1,.79,winter?0xb94765:0x5645aa);
    band(dir*7.51,dir*14,-.06,-.1,winter?0xe1eefa:0x95d87e);
    band(dir*14,dir*17,-.1,-.84,winter?0xeafaff:0x77b378);
    band(dir*17,dir*20,-.84,-3,winter?0xacc8ec:0xf1bf7e);
    band(dir*20,dir*20,-3,-11,winter?0x7495c4:0xd3915f);
  }
  const checker=texture(1024,128,(c,w,h)=>{
    for(let i=0;i<32;i++)for(let j=0;j<4;j++){
      c.fillStyle=(i+j)%2?'#fffaf2':'#23365f';
      c.fillRect(i*32,j*32,32,32);
    }
  });
  const line=locate(new T.Group(),at(14,0,.025));scene.add(line);
  const mat=lit(0xffffff,{map:checker});
  const flag=mesh(line,plane,mat);flag.rotation.x=-PI*.5;flag.scale.set(14.6,1.825,1);flag.receiveShadow=true;
  const arch=locate(new T.Group(),at(14));scene.add(arch);
  const box=(parent,w,h,d,mat,x,y,z)=>{
    const m=mesh(parent,cube,mat,x,y,z);m.scale.set(w,h,d);m.castShadow=true;return m;
  };
  const blue=lit(0x6247dc),white=lit(0xffffff),gold=lit(0xffc128);
  for(const dir of [-1,1]){
    box(arch,.88,7.1,.95,blue,dir*8.5,3.55,0);
    box(arch,1.09,2.55,1.1,white,dir*8.5,1.27,0);
    box(arch,1.17,.46,1.2,gold,dir*8.5,2.6,0);
    box(arch,1.07,.75,.96,blue,dir*8.5,7.7,0);
    box(arch,4,.22,.62,white,dir*7.1,5.47,0).rotation.z=dir*-.62;
    for(let i=0;i<4;i++)box(arch,.65,.19,.99,gold,dir*8.5,3.1+i*.62,.01);
  }
  box(arch,18.4,2.15,.9,blue,0,7,0);
  box(arch,18.5,.16,1,gold,0,8.1,0);
  let illuminate=()=>{};
  if(winter){
    box(arch,18.66,.27,1.07,white,0,8.29,0);
    const lamps=[],cord=[];
    for(let i=-36;i<=36;i++){
      const x=i*.25, y=5.89-.46*Math.abs(Math.sin(x*PI/4.5));
      cord.push(new V(x,y,.13));
      if(i%2===0)lamps.push([x,y-.1,.13,.137]);
    }
    mesh(arch,new T.TubeGeometry(new T.CatmullRomCurve3(cord),96,.036,5,false),lit(0x125453));
    const bulbs=new T.InstancedMesh(new T.SphereGeometry(.104,10,8),basic(0xffdf82),lamps.length);
    const matrix=new T.Matrix4().makeScale(1,1.36,1);
    lamps.forEach(([x,y,z],i)=>bulbs.setMatrixAt(i,matrix.setPosition(x,y,z)));
    arch.add(bulbs);
    illuminate=TingyeWinter.lights(arch,lamps);
  }
  box(arch,18.6,.15,1,white,0,5.96,0);
  const sign=texture(2048,256,(c,w,h)=>{
    c.fillStyle=winter?'#6242d5':'#7353eb';c.fillRect(0,0,w,h);
    for(let i=0;i<7;i++)for(let j=0;j<4;j++){
      c.fillStyle=(i+j)%2?'#fff':winter?'#ca163d':'#302661';c.fillRect(i*64,j*64,64,64);c.fillRect(w-(i+1)*64,j*64,64,64);
    }
    c.font='bold 131px Arial,"PingFang SC",sans-serif';c.textAlign='left';c.fillStyle='#fff';c.fillText('听页 Tingye',w/2-288,171);
    c.save();c.translate(w/2-469,45);c.scale(4,4);
    c.strokeStyle='#fff';c.lineWidth=3.4;c.lineCap='round';c.stroke(new Path2D('M8 16v8m6-15v22m6-18v14m6-16v18m6-13v8'));c.restore();
  });
  mesh(arch,plane,basic(0xffffff,{map:sign}),0,7,.46).scale.set(18.4,1.94,1);
  const arrow=texture(256,128,(c,w,h)=>{
    c.fillStyle='#3c2c77';c.fillRect(0,0,w,h);c.strokeStyle='#ffdb17';c.lineWidth=26;
    for(let i=0;i<3;i++){c.beginPath();c.moveTo(i*78+24,12);c.lineTo(i*78+68,64);c.lineTo(i*78+24,116);c.stroke()}
  });
  const arrowMat=basic(0xffffff,{map:arrow});
  let prev=-100;
  for(let d=23;d<length;d+=4){
    const k=track.turn(d);if(Math.abs(k)<.013||d-prev<11||track.ramps.some(r=>Math.abs(d-r.d)<10))continue;
    prev=d;
    const side=-Math.sign(k),row=locate(new T.Group(),at(d,side*8.7));scene.add(row);
    row.rotation.y-=side*1.06;
    box(row,.12,1.48,.12,blue,0,.72,0);
    const m=mesh(row,plane,arrowMat,0,1.76,0);m.scale.set(-side*2.95,1.42,1);
  }
  return illuminate;
}
// 触屏设备只合并一次同类装饰。每帧复用矩阵和包围球，视野变化时才更新实例缓冲。
function sceneryInstances(scene,props,placements){
  const groups=[];
  for(const [name,matrices] of placements){
    const model=batch(scene,[props[name]],matrices.length);
    model.geometry.computeBoundingSphere();
    model.frustumCulled=false;
    model.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const bounds=matrices.map(matrix=>model.geometry.boundingSphere.clone().applyMatrix4(matrix));
    groups.push({model,matrices,bounds,visible:[]});
  }
  const view=new T.Frustum(),projection=new T.Matrix4(),horizon=new T.Plane();
  return (camera,fog)=>{
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    // FogExp2 用相机空间深度计算浓度。包围球整体被雾遮挡 99% 后省略绘制。
    camera.getWorldDirection(horizon.normal);
    horizon.constant=-horizon.normal.dot(camera.position)-Math.sqrt(Math.log(100))/fog.density;
    for(const {model,matrices,bounds,visible} of groups){
      let count=0,changed=false;
      for(let i=0;i<matrices.length;i++){
        if(!view.intersectsSphere(bounds[i])||horizon.distanceToSphere(bounds[i])>0)continue;
        if(visible[count]!==i){
          model.setMatrixAt(count,matrices[i]);visible[count]=i;changed=true;
        }
        count++;
      }
      model.visible=count>0;model.count=count;
      if(changed)model.instanceMatrix.needsUpdate=true;
    }
  };
}
function world(scene,track,winter,mobile){
  const props=winter?makeCoastProps():makeSummerProps(),data=new Map(),glow=[];
  const placements=new Map(),transform=new T.Object3D();
  let seed=2027,landmarks=true;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function add(source,x,y,z,scale=1,a=0){
    if(landmarks){x*=track.scale;z*=track.scale}
    const name=typeof source==='string'?source:null;
    const m=name?(mobile?transform:props[name].clone()):source;
    m.position.set(x,y,z);m.rotation.y=a;
    if(Array.isArray(scale))m.scale.set(...scale);else m.scale.setScalar(scale);
    if(winter&&name==='palm'){
      glow.push([x,y+scale*7.23,z,.358*scale]);
      for(let i=0;i<4;i++){
        const sa=a+i*PI/2;
        glow.push([x+scale*2*Math.sin(sa),y+scale*1.514,z+scale*2*Math.cos(sa),.13*scale]);
      }
    }else if(winter&&name==='light')glow.push([x,y+scale*15,z,scale*.93]);
    if(mobile&&name){
      if(!placements.has(name))placements.set(name,[]);
      m.updateMatrix();placements.get(name).push(m.matrix.clone());
    }else{
      const key=Math.floor(x/48)+','+Math.floor(z/48);
      if(!data.has(key))data.set(key,[]);
      data.get(key).push(m);
    }
  }
  const stone=new T.IcosahedronGeometry(1,1);
  function hill(x,z,s,y=-4){
    add(new T.Mesh(stone,lit(winter?0x9ac3ea:0xffe7b3)),x,y,z,[s*1.09,s*.42,s*.88]);
    add(new T.Mesh(stone,lit(winter?0xf5fcff:0x67bd97)),x,y+s*.08,z,[s,s*.42,s*.82]);
  }
  const peaks=winter?[0xa3bfed,0x95b6eb,0xd7e8ff,0xbdd7ff]:[0x65c8a5,0x58b5b9,0x67ced1,0x77d0bd];
  for(let i=0;i<44;i++){
    const a=i*TAU/44,x=136+Math.cos(a)*(300+rand()*76),z=-115+Math.sin(a)*(315+rand()*100),s=26+rand()*54;
    add(new T.Mesh(stone,lit(peaks[i%4])),x,-13,z,[s,27+rand()*52,s*.94],a);
  }
  for(const [x,z,s] of [[-69,-58,19],[78,-67,21],[138,-217,26],[269,-102,22],[53,-184,18],[167,118,27],[331,51,23],[-44,-225,37],[228,-341,31],[-54,52,28]]){
    hill(x,z,s);
    add('palm',x+5,-4+s*.44,z+4,1.6,rand()*TAU);
    add('pine',x-4,-4+s*.44,z-4,1.5,rand()*TAU);
  }
  for(const [x,z,s] of [[136,-217,1.25],[331,52,1.5]])add('light',x,4.88,z,s);
  for(const [x,z] of [[-26,-46],[-37,-70],[46,-37],[146,-126],[8,-230],[264,24],[194,128],[287,-181],[-35,18]]){
    add('boat',x,-2.66,z,1+rand()*.42,rand()*TAU);
  }
  for(const [x,z,y,s] of [[-16,-121,10,1.22],[50,-133,27,1.4],[74,-242,22,1.4],[243,-229,25,1.3],[201,98,32,2],[-104,-8,28,1.65],[129,35,26,1.25]]){
    add('balloon',x,y,z,s,rand()*TAU);
  }
  landmarks=false;
  for(let d=0;d<track.length;d+=6){
    if(track.ramps.some(r=>Math.abs(d-r.d)<8))continue;
    const f=d/track.length;
    for(const side of [-1,1]){
      const put=(type,x,s=1,angle=rand()*TAU)=>{
        const p=track.at(d,side*x,-.12);
        add(type,p.x,p.y,p.z,s,-p.yaw+angle);
      };
      if(d%12===0&&d!==12||d===18){
        const k=(d/12+(side<0?0:2))%5;
        if(!winter)put('bush',9.7,.85+rand()*.5);
        else if(k===0||d===18)put('bush',9.735,.89+rand()*.34,-side*.9);
        else if(k===1||k===3)put('gifts',9.64,.86+rand()*.315,-side*.85);
        else if(d>24)put('rock',10.1,.72+rand()*.37);
      }
      const green=f>.28&&f<.59||f>.78&&f<.89;
      if(d%18===0&&!(d<65&&side===-1)&&!(d<36&&side===1)){
        if(!green&&rand()<.86){
          if(winter)put('palm',11.58,.86+rand()*.32,-side*.59);
          else put('palm',11.2,1+rand()*.36);
        }else if(winter||green||rand()<.35)put('pine',winter?11.64:11,1+rand()*.65);
      }
      if(d%36===6&&d>72&&rand()<(winter?.36:.34)){
        if(winter)put('pine',13.7,1.03+rand()*.42);
        else put('rock',11,1.2+rand()*.32);
      }
      if(side===-1&&d%24===0&&((f>.16&&f<.26)||(f>.48&&f<.55)||(f>.7&&f<.84)))put('house',12.7,1,1.1+rand()*.44);
      if(d%198===72&&d>135&&side===1)put('windmill',13.4,1.2,-.8);
    }
  }
  for(const [d,x,name,scale] of [[29,-11,'palm',1.1],[52,-13,'light',.55],[34,12,'palm',1.18],[64,12,'house',1.06],[83,12,'house',1],[102,12,'palm',1.1]]){
    const p=track.at(d,x);add(name,p.x,p.y-.14,p.z,scale,-p.yaw-(name==='house'?.75:.05));
  }
  for(const a of data.values())batch(scene,a);
  const seaTex=texture(1024,1024,(c,w,h)=>{
    c.fillStyle=winter?'#58bde8':'#20d4eb';c.fillRect(0,0,w,h);
    for(let i=0;i<340;i++){
      c.fillStyle=['#62ecf7','#86f2f7','#29bde6','#3adeeb','#e4ffff'][i%5];
      const x=rand()*w,y=rand()*h,d=9+rand()*43;
      c.beginPath();c.ellipse(x,y,d,1+rand()*2,.03,0,TAU);c.fill();
    }
  });
  seaTex.wrapS=seaTex.wrapT=T.RepeatWrapping;seaTex.repeat.set(22,22);
  const sea=mesh(scene,plane,basic(0xffffff,{map:seaTex}),135,-2.64,-113);sea.scale.set(1300,1300,1);sea.rotation.x=-PI/2;
  return {sea,villageLights:winter?TingyeWinter.lights(scene,glow,.87):()=>{},
    updateScenery:mobile?sceneryInstances(scene,props,placements):null};
}


window.StageScenery={buildRoad,world};
})();
