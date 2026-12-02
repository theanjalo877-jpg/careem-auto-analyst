(() => {
  const {mode, payload, previous} = JSON.parse(document.querySelector('#state').textContent);
  const stage = document.querySelector('#stage');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function add(tag, text, className, parent = stage) {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = className;
    parent.append(element);
    return element;
  }

  if (mode === 'counters') {
    const counters = payload.map(([name, value, formatted], i) => {
      const kpi = add('div', '', 'kpi');
      add('span', name, '', kpi);
      const strong = add('strong', formatted, '', kpi);
      return {strong, value, before: previous[i]?.[1] ?? 0, formatted};
    });
    if (!reduce) {
      const started = performance.now();
      function tick(now) {
        const progress = Math.min(1, (now-started)/650);
        for (const {strong,value,before,formatted} of counters) {
          if (value === null || progress === 1 || before === value) {
            strong.textContent = formatted;
            continue;
          }
          const number = before + (value-before)*(1-(1-progress)**3);
          strong.textContent = (formatted.startsWith('AED') ? 'AED ' : '')
            + number.toLocaleString('en-AE',{maximumFractionDigits:formatted.includes('.') ? 2 : 0})
            + (formatted.endsWith('×') ? '×' : '');
        }
        if (progress < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
    return;
  }

  const T = window.THREE;
  let renderer;
  try {
    renderer = new T.WebGLRenderer({alpha:true, antialias:true, powerPreference:'high-performance'});
  } catch {
    add('div', mode==='emblem' ? 'ATW.' : '3D is unavailable. Open Accessible data and decision actions below.', 'emblem-fallback');
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1,2));
  renderer.setClearColor(0,0);
  stage.append(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(42,1,.1,100);
  const root = new T.Group();
  scene.add(root,new T.HemisphereLight(0xd9ffed,0x152e23,2.0));
  const key = new T.DirectionalLight(0xf0fff6,2.3);
  key.position.set(-4,6,8);
  const rim = new T.DirectionalLight(0x60ffae,2.6);
  rim.position.set(2,3,-5);
  scene.add(key,rim);
  const ray = new T.Raycaster(), mouse = new T.Vector2(2,2);
  const hits = [], bars = [], paths = [], ring = [];
  let action, drawNegativeBars = false;
  let yaw = .02, pitch = .19, wantedYaw = yaw, wantedPitch = pitch, zoom = 1, wantedZoom = 1, drag;
  const palette = [0x00d27a,0x67d8ad,0xb1e8d1,0x357d67,0xe6b75d,0x49a18a,0x90b7a9,0x508a79,0xa8d65a];
  const material = color => new T.MeshStandardMaterial({color,roughness:.36,metalness:.34});
  const tooltip = add('div','','stage-overlay tooltip');
  tooltip.hidden = true;

  function stageLabel(text, x, y, z, width) {
    const image = document.createElement('canvas');
    image.width = 384;
    image.height = 72;
    const ink = image.getContext('2d');
    ink.font = '500 36px system-ui';
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.fillStyle = '#c5e2d2';
    ink.fillText(text, 192, 36, 360);
    const texture = new T.CanvasTexture(image);
    texture.colorSpace = T.SRGBColorSpace;
    const label = new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
    label.position.set(x,y,z);
    label.scale.set(width,width*72/384,1);
    root.add(label);
  }

  if (mode === 'emblem') {
    // A single extruded outline keeps the monogram legible at header size.
    const outlines = [
      [[-2,-.64],[-1.51,.63],[-1.28,.63],[-.79,-.64],[-1.08,-.64],[-1.18,-.35],[-1.61,-.35],[-1.71,-.64]],
      [[-.75,.59],[.26,.59],[.26,.35],[-.1,.35],[-.1,-.64],[-.39,-.64],[-.39,.35],[-.75,.35]],
      [[.36,.59],[.63,.59],[.82,-.25],[1,.44],[1.23,.44],[1.42,-.25],[1.6,.59],[1.87,.59],[1.55,-.64],[1.3,-.64],[1.12,-.01],[.95,-.64],[.68,-.64]],
      [[2,-.64],[2.22,-.64],[2.22,-.41],[2,-.41]],
    ];
    for (const [i, points] of outlines.entries()) {
      const shape = new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
      if (i===0) shape.holes.push(new T.Path([new T.Vector2(-1.51,-.1),new T.Vector2(-1.28,-.1),new T.Vector2(-1.395,.22)]));
      const geometry = new T.ExtrudeGeometry(shape,{depth:.23,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2});
      root.add(new T.Mesh(geometry,[
        new T.MeshStandardMaterial({color:0x274139,metalness:.67,roughness:.27,emissive:0x133a29,emissiveIntensity:.9}),
        material(0x00d27a)
      ]));
    }
    stage.setAttribute('role','img');
    stage.setAttribute('aria-label','ATW. Studio');
  } else if (mode === 'bars') {
    add('div','Emerald · CAC    /    Pearl · projected contribution CLTV    /    Ring · '+payload.share,'stage-overlay legend');
    add('div','Drag to orbit · Scroll or use + / − to zoom · Hover for values','stage-overlay hint');
    const {rows,share} = payload;
    const previousRows = new Map(previous.rows.map(row=>[row.name,row]));
    const max = Math.max(1,...rows.flatMap(row=>[Math.abs(row.cac||0),Math.abs(row.cltv||0)]));
    drawNegativeBars = rows.some(row => row.cltv < 0);
    for (const [index,row] of rows.entries()) {
      const x = (index-(rows.length-1)/2) * .58 - 1.45;
      const abbreviated = row.name.length > 15 ? row.name.slice(0,13)+'…' : row.name;
      stageLabel(abbreviated,x,-.18,index%2 ? .43 : .20,.88);
      for (const [side, field] of ['cac','cltv'].entries()) {
        if (row[field]===null) continue;
        const mesh = new T.Mesh(new T.BoxGeometry(.21,1,.38),material(side ? 0xc0e8d7 : 0x00d27a));
        mesh.position.x=x+(side-.5)*.24;
        mesh.userData={label:row.name+' · '+(side?'CLTV':'CAC')+': AED '+row[field].toLocaleString('en-AE',{maximumFractionDigits:2})};
        root.add(mesh);
        hits.push(mesh);
        bars.push({mesh,start:(previousRows.get(row.name)?.[field]??0)/max*2.6,end:row[field]/max*2.6});
      }
    }
    const sum=rows.reduce((total,row)=>total+row[share],0);
    const oldSum=previous.rows.reduce((total,row)=>total+(row[share]||0),0);
    let start=0, oldStart=0;
    for (const [index,row] of rows.entries()) {
      if (sum<=0||row[share]<=0) continue;
      const fraction=row[share]/sum;
      const oldFraction=oldSum>0?(previousRows.get(row.name)?.[share]||0)/oldSum:0;
      const shape=new T.Shape();
      const slices=28;
      for(let i=0;i<=slices;i++){
        const angle=i/slices*fraction*Math.PI*2;
        const x=1.11*Math.cos(angle), y=1.11*Math.sin(angle);
        if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);
      }
      for(let i=slices;i>=0;i--){
        const angle=i/slices*fraction*Math.PI*2;
        shape.lineTo(.64*Math.cos(angle),.64*Math.sin(angle));
      }
      shape.closePath();
      const pivot=new T.Group();
      const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.16,bevelEnabled:false}),material(palette[index]));
      mesh.userData.label=row.name+' · '+(fraction*100).toFixed(1)+'% of '+share;
      pivot.add(mesh);pivot.position.set(2.42,1.24,0);
      root.add(pivot);hits.push(mesh);
      const vertices=mesh.geometry.attributes.position;
      const angles=[],radii=[];
      for(let i=0;i<vertices.count;i++){
        const x=vertices.getX(i),y=vertices.getY(i);
        const angle=Math.atan2(y,x);
        angles.push(angle<-.00001?angle+Math.PI*2:Math.max(0,angle));
        radii.push(Math.hypot(x,y));
      }
      ring.push({pivot,mesh,angles,radii,start:oldStart,end:start,oldFraction,fraction});
      start+=fraction*2*Math.PI;
      oldStart+=oldFraction*2*Math.PI;
    }
  } else {
    add('div','Growth decision flow · Select a node to inspect its implications','stage-overlay legend');
    add('div','Drag to orbit | Keyboard: 1–4 selects a node','stage-overlay hint');
    action = add('div','','stage-overlay action');
    action.setAttribute('aria-live','polite');
    const names=['Acquisition','CAC & funnel','Cohort retention','CLTV & verdict'];
    const positions=names.map((_,i)=>new T.Vector3((i-1.5)*1.75,i%2?.46:-.22,(i%2-.5)*.63));
    for(const [i,position] of positions.entries()){
      const color=payload.healthy[i]?0x10b981:0xf59e0b;
      const mesh=new T.Mesh(new T.IcosahedronGeometry(.31,2),new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.45,roughness:.42}));
      mesh.position.copy(position);mesh.userData={label:names[i],index:i};
      root.add(mesh);hits.push(mesh);
      stageLabel(names[i],position.x,position.y-.55,position.z,1.62);
      if(i===0) continue;
      const from=positions[i-1], middle=from.clone().lerp(position,.5).add(new T.Vector3(0,.8,.32));
      const curve=new T.QuadraticBezierCurve3(from,middle,position);
      const edge=new T.Mesh(new T.TubeGeometry(curve,30,.022,7,false),new T.MeshBasicMaterial({color,transparent:true,opacity:.65}));
      const pulse=new T.Mesh(new T.SphereGeometry(.061,10,8),new T.MeshBasicMaterial({color:0xe5fff0}));
      root.add(edge,pulse);
      paths.push({curve,pulse,edge,index:i});
    }
    renderer.domElement.tabIndex=0;
    renderer.domElement.setAttribute('aria-label','Decision flow. Use keys 1 to 4 to explore each stage.');
    function select(index){
      action.textContent=names[index]+' · '+payload.actions[index];
      hits.forEach((mesh,i)=>{mesh.material.emissiveIntensity=i===index?1.25:i<index?.57:.35;});
      paths.forEach(path=>{path.edge.material.opacity=path.index<=index?.95:.42;});
    }
    renderer.domElement.addEventListener('keydown',event=>{
      if(/^[1-4]$/.test(event.key))select(Number(event.key)-1);
    });
    renderer.domElement.addEventListener('click',()=>{
      if(drag?.moved) return;
      const hit=ray.intersectObjects(hits)[0];
      if(hit)select(hit.object.userData.index);
    });
    select(0);
  }

  function resize(){
    const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);
    camera.aspect=width/height;
    camera.position.set(mode==='bars'?.08:0,mode==='bars'?1.48:.18,mode==='emblem'?Math.max(3.4,6.4/camera.aspect):Math.max(8.4,9.9/camera.aspect));
    camera.lookAt(0,mode==='bars'&&!drawNegativeBars?1.26:0,0);
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
  }
  const canvas=renderer.domElement;
  function position(event){
    const rect=canvas.getBoundingClientRect();
    mouse.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(mouse,camera);
    return rect;
  }
  canvas.addEventListener('pointermove',event=>{
    const rect=position(event);
    if(drag?.id===event.pointerId){
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;
      if(drag.moved){
        wantedYaw=drag.yaw+dx*.009;
        wantedPitch=T.MathUtils.clamp(drag.pitch+dy*.007,-.85,.85);
      }
    }else if(mode==='emblem'){
      wantedYaw=mouse.x*.30;
      wantedPitch=-mouse.y*.21;
    }
    const hit=ray.intersectObjects(hits)[0];
    tooltip.hidden=!hit;
    if(hit){
      tooltip.textContent=hit.object.userData.label;
      tooltip.style.left=Math.max(3,Math.min(rect.width-127,event.clientX-rect.left+9))+'px';
      tooltip.style.top=Math.max(4,event.clientY-rect.top-32)+'px';
    }
  });
  canvas.addEventListener('pointerleave',()=>{
    tooltip.hidden=true;
    if(mode==='emblem'){wantedYaw=0;wantedPitch=.11;}
  });
  if(mode!=='emblem'){
    canvas.addEventListener('pointerdown',event=>{
      position(event);
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,yaw:wantedYaw,pitch:wantedPitch,moved:false};
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointerup',event=>{
      position(event);
      setTimeout(()=>{if(drag?.id===event.pointerId)drag=undefined;},0);
    });
    canvas.addEventListener('pointercancel',()=>{drag=undefined;});
    canvas.addEventListener('wheel',event=>{
      event.preventDefault();
      wantedZoom=T.MathUtils.clamp(wantedZoom*Math.exp(-event.deltaY*.0014),.65,2.35);
    },{passive:false});
    const zoomControls=add('div','','stage-overlay zoom-control');
    for(const [label,factor] of [['−',.83],['+',1.2]]){
      const button=add('button',label,'',zoomControls);
      button.type='button';button.setAttribute('aria-label',factor>1?'Zoom in':'Zoom out');
      button.addEventListener('click',()=>{wantedZoom=T.MathUtils.clamp(wantedZoom*factor,.65,2.35);});
    }
  }
  let visible=false, frame=0;
  function schedule(){
    if(visible&&!document.hidden&&!frame)frame=requestAnimationFrame(paint);
  }
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    schedule();
  }).observe(stage);
  document.addEventListener('visibilitychange',schedule);
  new ResizeObserver(resize).observe(stage);
  resize();
  const started=performance.now();
  function paint(now){
    frame=0;
    if(!visible||document.hidden)return;
    const seconds=(now-started)/1000;
    const t=reduce?1:1-Math.exp(-4.5*seconds);
    const damping=reduce?1:.085;
    yaw=T.MathUtils.lerp(yaw,wantedYaw,damping);
    pitch=T.MathUtils.lerp(pitch,wantedPitch,damping);
    zoom=T.MathUtils.lerp(zoom,wantedZoom,damping);
    root.rotation.set(pitch,yaw+(mode==='emblem'&&!reduce?Math.sin(seconds*.85)*.16:0),0);
    camera.zoom=zoom;camera.updateProjectionMatrix();
    for(const bar of bars){
      const h=T.MathUtils.lerp(bar.start,bar.end,t);
      bar.mesh.scale.y=Math.max(.018,Math.abs(h));bar.mesh.position.y=h/2;
    }
    for(const segment of ring){
      segment.pivot.rotation.z=T.MathUtils.lerp(segment.start,segment.end,t);
      if(segment.finished)continue;
      const fraction=T.MathUtils.lerp(segment.oldFraction,segment.fraction,t);
      const factor=fraction/segment.fraction;
      const vertices=segment.mesh.geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        const angle=segment.angles[i]*factor;
        vertices.setXY(i,segment.radii[i]*Math.cos(angle),segment.radii[i]*Math.sin(angle));
      }
      vertices.needsUpdate=true;
      if(t>.999){segment.finished=true;}
    }
    for(const {curve,pulse,index} of paths){
      pulse.visible=!reduce;
      if(!reduce)pulse.position.copy(curve.getPoint((seconds*.48+index*.26)%1));
    }
    renderer.render(scene,camera);
    schedule();
  }
})();
