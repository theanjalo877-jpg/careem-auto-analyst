const registry = Symbol.for("atw.intelligence.stages");
if(!globalThis[registry]){
  globalThis[registry]=new Map();
  window.addEventListener("pagehide",event=>{
    if(event.persisted)return;
    for(const controller of globalThis[registry].values())controller.dispose();
    globalThis[registry].clear();
  });
}
const mounted = globalThis[registry];
const T = globalThis.THREE;
const clamp = T.MathUtils.clamp;
const ease = T.MathUtils.lerp;
const palette = [0x10b981,0xc87d4b,0x00e784,0x8f5a37,0x0d8f66,0xe0a37a,0x34d399,0x6e4630,0x5fae92];
const nodes = ["Acquisition", "CAC", "First order", "Retention", "CLTV verdict"];

function element(parent, tag, className, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

function studioLight(renderer) {
  const width = 256, height = 128, rgba = new Float32Array(width*height*4);
  for (let y=0; y<height; y++) {
    const latitude = (y/height-.5)*Math.PI;
    for (let x=0; x<width; x++) {
      const angle = (x/width-.5)*Math.PI*2;
      const softbox = (azimuth, spread) => Math.exp(-(((angle-azimuth)/spread)**2)/2-(latitude/.76)**4);
      const cool = .035 + 1.7*softbox(-.86,.105) + .9*softbox(1.68,.27);
      const warm = .48*softbox(.48,.09);
      const rim = .11*softbox(-2.38,.073);
      rgba.set([cool+warm,cool+warm*.81+rim,cool*1.11+warm*.56+rim*.62,1],(y*width+x)*4);
    }
  }
  const texture = new T.DataTexture(rgba,width,height,T.RGBAFormat,T.FloatType);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  const pmrem = new T.PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(texture);
  pmrem.dispose();
  texture.dispose();
  return environment;
}

function monogram(scene) {
  const center = markOutlines.reduce((sum, glyph)=>sum+glyph[0],0)/2;
  const face = new T.MeshPhysicalMaterial({color:0x28312c,metalness:1,roughness:.08,clearcoat:1,envMapIntensity:4});
  const bevel = new T.MeshPhysicalMaterial({color:0xe2e6e4,metalness:1,roughness:.08,clearcoat:1,envMapIntensity:4});
  let x = -center;
  for (const [advance, commands] of markOutlines) {
    const path = new T.ShapePath();
    const u = value => (value+x)/1100;
    const v = value => (value-670)/1100;
    for (const [op,a,b,c,d,e,f] of commands) {
      if (op==="M") path.moveTo(u(a),v(b));
      if (op==="L") path.lineTo(u(a),v(b));
      if (op==="Q") path.quadraticCurveTo(u(a),v(b),u(c),v(d));
      if (op==="C") path.bezierCurveTo(u(a),v(b),u(c),v(d),u(e),v(f));
      if (op==="Z") path.currentPath.closePath();
    }
    const geometry = new T.ExtrudeGeometry(path.toShapes(),{depth:.10,bevelEnabled:true,bevelSize:.009,bevelThickness:.018,bevelSegments:3,curveSegments:18});
    scene.add(new T.Mesh(geometry,[face,bevel]));
    x += advance;
  }
}

function glass(color, opacity=.82) {
  return new T.MeshPhysicalMaterial({color,metalness:.72,roughness:.17,clearcoat:1,
    clearcoatRoughness:.09,envMapIntensity:1.65,transparent:opacity<1,opacity,depthWrite:opacity>=1,
    side:T.DoubleSide});
}

function textureLabel() {
  const canvas = document.createElement("canvas");
  canvas.width=384; canvas.height=72;
  const context=canvas.getContext("2d");
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
  sprite.scale.set(1.52,.285,1);
  sprite.userData.write = text => {
    if (text===sprite.userData.text) return;
    sprite.userData.text=text;
    context.clearRect(0,0,384,72);
    context.font="500 35px system-ui";
    context.textAlign="center"; context.textBaseline="middle"; context.fillStyle="#cbd5e3";
    context.fillText(text,192,36,368); texture.needsUpdate=true;
  };
  return sprite;
}

function sector(color) {
  const segments=64, geometry=new T.BufferGeometry(), indices=[];
  const vertices=new T.BufferAttribute(new Float32Array((segments+1)*12),3).setUsage(T.DynamicDrawUsage);
  for(let i=0;i<segments;i++){
    for(let face=0;face<4;face++){
      const a=i*4+face,b=i*4+(face+1)%4,c=a+4,d=b+4;
      indices.push(a,c,b,b,c,d);
    }
  }
  const last=segments*4;
  indices.push(0,1,2,0,2,3,last,last+2,last+1,last,last+3,last+2);
  geometry.setIndex(indices);geometry.setAttribute("position",vertices);
  geometry.setAttribute("normal",new T.BufferAttribute(new Float32Array((segments+1)*12),3));
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),2.1);
  const mesh=new T.Mesh(geometry,glass(color,.86));
  Object.assign(mesh.userData,{start:0,span:0,toStart:0,toSpan:0,label:""});
  mesh.frustumCulled=false;
  function update(blend){
    const state=mesh.userData;
    const span=ease(state.span,state.toSpan,blend);
    const start=ease(state.start,state.toStart,blend);
    if(state.lastSpan===span && state.lastStart===start) return;
    state.lastSpan=span;state.lastStart=start;
    mesh.visible=span>.002;
    if(!mesh.visible)return;
    for(let i=0;i<=segments;i++){
      const angle=start+span*i/segments,c=Math.cos(angle),s=Math.sin(angle);
      vertices.setXYZ(i*4,1.87*c,1.87*s,.12);
      vertices.setXYZ(i*4+1,1.05*c,1.05*s,.12);
      vertices.setXYZ(i*4+2,1.05*c,1.05*s,-.12);
      vertices.setXYZ(i*4+3,1.87*c,1.87*s,-.12);
    }
    vertices.needsUpdate=true;
    geometry.computeVertexNormals();
  }
  return {mesh,update};
}

function createAnalytics(T) {
  const groups=Object.fromEntries(["overview","bars","surface","flow","schema"].map(name=>[name,new T.Group()]));
  const ring=palette.map(sector);
  groups.overview.add(...ring.map(entry=>entry.mesh));
  const bars=[];
  const box=new T.BoxGeometry(.20,1,.43);
  for(let i=0;i<9;i++){
    const label=textureLabel();
    label.scale.set(.88,.165,1);
    const pair=[glass(0xc87d4b,.86),glass(0x10b981,.88)].map(material=>new T.Mesh(box,material));
    pair.forEach(mesh=>Object.assign(mesh.userData,{start:0,end:0,label:""}));
    groups.bars.add(label,...pair);
    bars.push({label,pair});
  }
  const surfaceGeometry=new T.PlaneGeometry(5.5,3.3,6,11);
  surfaceGeometry.rotateX(-Math.PI/2);
  const positions=surfaceGeometry.attributes.position;
  const surface=new T.Mesh(surfaceGeometry,glass(0x0f7d5a,.84));
  const wire=new T.Mesh(surfaceGeometry,new T.MeshBasicMaterial({color:0x00e784,wireframe:true,transparent:true,opacity:.24,depthWrite:false}));
  const indices=surfaceGeometry.index;
  const surfaceState={mesh:surface,positions,previous:new Float32Array(84),target:new Float32Array(84),values:[],wire,indices};
  groups.surface.add(surface,wire);
  const ages=[0,2,4,6].map(age=>{
    const label=textureLabel();label.userData.write("Month "+age);
    label.scale.set(1.03,.193,1);label.position.set(-2.75+age*5.5/6,-.07,1.94);return label;
  });
  groups.surface.add(...ages);
  const flow=[],edges=[];
  const positionsFlow=nodes.map((_,i)=>new T.Vector3((i-2)*1.57,i%2?.44:-.12,i%2?.22:-.19));
  for(let i=0;i<nodes.length;i++){
    const position=positionsFlow[i];
    const mesh=new T.Mesh(new T.IcosahedronGeometry(.285,2),glass(0xa4b3ac,1));
    mesh.position.copy(position);mesh.userData.index=i;mesh.userData.label=nodes[i];
    const label=textureLabel();label.userData.write(nodes[i]);label.position.copy(position).add(new T.Vector3(0,-.53,0));
    groups.flow.add(mesh,label);flow.push(mesh);
    if(i>0){
      const before=positionsFlow[i-1];
      const curve=new T.QuadraticBezierCurve3(before,before.clone().lerp(position,.5).add(new T.Vector3(0,.60,.46)),position);
      const edge=new T.Mesh(new T.TubeGeometry(curve,30,.011,5,false),new T.MeshBasicMaterial({color:0x7b9085,transparent:true,opacity:.5}));
      const pulse=new T.Mesh(new T.SphereGeometry(.042,10,8),new T.MeshBasicMaterial({color:0x00e784}));
      groups.flow.add(edge,pulse);edges.push({curve,edge,pulse,index:i});
    }
  }
  const schema=[];
  for(let i=0;i<3;i++){
    const card=new T.Group();
    const block=new T.Mesh(new T.BoxGeometry(1.08,1.34,.10),glass([0x7b9085,0xb3bfb9,0x6a7f75][i],.73));
    block.rotation.z=(i-1)*-.1;
    const marks=new T.LineSegments(new T.EdgesGeometry(block.geometry),new T.LineBasicMaterial({color:0xbbc7c1,transparent:true,opacity:.39}));
    marks.rotation.copy(block.rotation);
    const label=textureLabel();label.userData.write(["CSV","EXCEL","JSON"][i]);label.position.set(0,-.93,.10);
    card.add(block,marks,label);card.position.x=(i-1)*1.65;
    groups.schema.add(card);schema.push(card);
  }
  return {groups,ring,bars,surfaceState,ages,flow,edges,schema};
}

function mount(host, mode, height) {
  const isMark=mode==="emblem";
  const stage=element(host,"div",isMark?"stage emblem":"stage");
  stage.style.setProperty("--stage-height",height+"px");
  const kpis=element(stage,"div","kpis");
  const kpiSlots=Array.from({length:4},()=>{
    const item=element(kpis,"div","kpi");
    return {label:element(item,"span",""),value:element(item,"strong",""),current:0,from:0,to:0,display:""};
  });
  const frame=element(stage,"div","canvas-frame");
  const legend=element(frame,"div","stage-overlay legend");
  const badge=element(frame,"div","stage-overlay badge");
  const gauge=element(frame,"div","stage-overlay ab-gauge");
  gauge.hidden=true;
  const gaugeRows=["Control","Treatment"].map(name=>{
    const row=element(gauge,"div","gauge-row");
    const label=element(row,"span","",name);
    const value=element(row,"span","gauge-value");
    return {row,label,value};
  });
  const hint=element(frame,"div","stage-overlay hint");
  const action=element(frame,"div","stage-overlay action");
  const tooltip=element(frame,"div","stage-overlay tooltip");
  tooltip.hidden=true;
  action.setAttribute("aria-live","polite");
  const controls=element(frame,"div","stage-overlay stage-controls");
  for(const section of [kpis,legend,badge,hint,action,controls])section.hidden=isMark;
  let payload={},view=isMark?"emblem":"overview",started=performance.now(),visible=false;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  function paintKpis(blend){
    for(const item of kpiSlots){
      item.current=item.to===null?0:ease(item.from,item.to,blend);
      if(item.to===null||blend===1){item.value.textContent=item.display;continue;}
      const value=item.display.endsWith("%")?item.current*100:item.current;
      item.value.textContent=(item.display.startsWith("AED")?"AED ":"")
        +value.toLocaleString("en-AE",{maximumFractionDigits:2})+(item.display.endsWith("×")?"×":item.display.endsWith("%")?"%":"");
    }
  }
  function setMetrics(metrics){
    kpis.hidden=!metrics.length;
    metrics.forEach(([label,value,display],i)=>{
      const item=kpiSlots[i];item.label.textContent=label;
      item.from=item.current;item.to=value;item.display=display;
    });
  }
  let renderer;
  try{renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:"high-performance"});}
  catch{
    element(frame,"div","fallback",isMark?"ATW.":"This browser’s 3D stage is unavailable. The analysis remains below.");
    return {stage,update(data){setMetrics(data.metrics||[]);paintKpis(1);},dispose(){}};
  }
  renderer.setClearColor(0,0);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.1;
  const canvas=renderer.domElement;
  canvas.dataset.scene=crypto.randomUUID();
  frame.append(canvas);
  const scene=new T.Scene();
  const environment=studioLight(renderer);
  scene.environment=environment.texture;
  const camera=new T.PerspectiveCamera(41,1,.1,80);
  const model = isMark ? null : createAnalytics(T);
  const root=new T.Group();
  scene.add(root,new T.HemisphereLight(0xf2f5f3,0x29322e,1.15));
  const rim=new T.DirectionalLight(0xf2f5f3,1.25);
  rim.position.set(2,6,7);scene.add(rim);
  if(isMark){
    monogram(root);
    canvas.setAttribute("role","img");canvas.setAttribute("aria-label","ATW. Studio chrome monogram");
  }else{
    root.add(...Object.values(model.groups));
    canvas.tabIndex=0;
    canvas.setAttribute("aria-label","Interactive 3D analysis. Use zoom controls or press 1–5 in the decision flow.");
  }
  let zoom=1,wantedZoom=1,yaw=0,wantedYaw=0,pitch=0,wantedPitch=0,drag=null;
  let hits=[],activeNode=0,animation=0,last=0,blend=1,working=true;
  let resolution=Math.min(devicePixelRatio||1,2), average=16.7, measured=0;
  const ray=new T.Raycaster(),pointer=new T.Vector2(2,2);

  function resize(){
    const width=Math.max(frame.clientWidth,1),height=Math.max(frame.clientHeight,1);
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2,resolution));
    renderer.setSize(width,height,false);
    camera.aspect=width/height;
    const surface=view==="surface";
    const distance=isMark?Math.max(3.1,6.5/camera.aspect):Math.max(8.5,(view==="flow"?10.4:8.6)/camera.aspect);
    camera.position.set(0,isMark?.10:surface?distance*.54:view==="bars"?1.38:.35,distance);
    camera.lookAt(0,view==="bars"?.43:surface?.57:0,0);
    camera.updateProjectionMatrix();
    schedule();
  }

  function selectNode(index){
    activeNode=index;
    action.textContent=nodes[index]+" · "+(payload.actions?.[index]||"No matching evidence.");
    model.flow.forEach((mesh,i)=>{
      mesh.material.color.setHex(i===index?0xe2e6e4:0x6c8176);
      mesh.scale.setScalar(i===index?1.25:1);
    });
    model.edges.forEach(({edge,index:i})=>{
      edge.material.opacity=(i===index||i===index+1)?.92:.35;
      edge.material.color.setHex(payload.healthy?.[i]?0x10b981:0xc87d4b);
    });
  }

  function setSurface(cohorts){
    const {positions,previous,target,indices,mesh}=model.surfaceState;
    const rows=Array.from({length:12},()=>null);
    cohorts.slice(-12).forEach((row,i)=>{rows[i]=row;});
    const index=[];
    for(let z=0;z<12;z++){
      for(let x=0;x<7;x++){
        const i=z*7+x;
        previous[i]=positions.getY(i);
        const value=rows[z]?.[1][x];
        target[i]=value==null?0:value*2.25;
        if(z===11||x===6)continue;
        const [a,b,c,d]=[i,i+1,i+7,i+8];
        if([rows[z]?.[1][x],rows[z]?.[1][x+1],rows[z+1]?.[1][x]].every(v=>v!=null))index.push(a,c,b);
        if([rows[z]?.[1][x+1],rows[z+1]?.[1][x],rows[z+1]?.[1][x+1]].every(v=>v!=null))index.push(b,c,d);
      }
    }
    indices.array.fill(0);indices.array.set(index);indices.needsUpdate=true;
    mesh.geometry.setDrawRange(0,index.length);
    model.surfaceState.values=rows;
    mesh.visible=index.length>0;
    // A sparse dataset may have valid isolated points with no complete face.
    badge.textContent=index.length?"":"More cohort periods are needed for a continuous surface.";
  }

  function update(data){
    if(isMark){schedule();return;}
    const oldView=view;
    payload=data;view=data.view;
    const viewChanged=oldView!==view;
    setMetrics(data.metrics);
    kpis.hidden=view!=="overview";
    badge.textContent="";
    gauge.hidden=true;
    action.hidden=view!=="flow";
    controls.hidden=view==="surface";
    for(const [name,group] of Object.entries(model.groups))group.visible=name===view;
    if(viewChanged){
      wantedYaw=0;wantedPitch=0;wantedZoom=1;
      stage.classList.remove("slide-enter");
      void stage.offsetWidth;
      stage.classList.add("slide-enter");
      requestAnimationFrame(()=>document.querySelector(".st-key-decision_masthead")?.scrollIntoView({block:"start",behavior:"instant"}));
    }
    stage.dataset.view=view;
    tooltip.hidden=true;
    hits=[];
    hint.textContent="Scroll to zoom · drag to orbit · + or − to fine-tune";
    if(view==="overview"){
      legend.textContent="Observed "+data.measure+" by acquisition channel";
      const sum=data.rows.reduce((total,row)=>total+row[data.measure],0);
      let cursor=0;
      model.ring.forEach(({mesh},i)=>{
        const row=data.rows[i];
        const state=mesh.userData;
        const span=sum&&row?row[data.measure]/sum*Math.PI*2:0;
        state.start=state.lastStart??cursor;state.span=state.lastSpan??0;
        state.toStart=cursor+.019;state.toSpan=Math.max(0,span-.038);
        state.label=row&&sum?row.name+" · "+(row[data.measure]/sum*100).toFixed(1)+"% of "+data.measure:"";
        cursor+=span;
        hits.push(mesh);
      });
      if(!sum)badge.textContent="No allocation in this selection";
    }else if(view==="bars"){
      legend.textContent="Dark chrome · CAC     Silver · projected 12-month CLTV";
      const rows=data.rows;
      const max=Math.max(1,...rows.flatMap(row=>[Math.abs(row.cac??0),Math.abs(row.cltv??0)]));
      model.bars.forEach(({pair,label},i)=>{
        const row=rows[i], x=(i-(rows.length-1)/2)*.73;
        label.visible=Boolean(row);label.position.set(x,-.22,(i%2)*.24+.2);
        if(row)label.userData.write(row.name);
        pair.forEach((mesh,j)=>{
          const field=j?"cltv":"cac";
          const value=row?.[field];
          mesh.visible=value!=null;
          mesh.position.x=x+(j-.5)*.25;
          mesh.userData.start=mesh.userData.current??0;
          mesh.userData.end=value==null?0:value/max*2.35;
          if(value!=null){
            mesh.userData.label=row.name+" · "+field.toUpperCase()+": AED "+value.toLocaleString("en-AE",{maximumFractionDigits:2});
            hits.push(mesh);
          }
        });
      });
    }else if(view==="surface"){
      legend.textContent="Observed cohort activity · Most recent 12 cohorts · Month 0–6";
      setSurface(data.cohorts);
      const test=data.experiment;
      if(test){
        const delta=(test.treatment-test.control)*100;
        const lift=Number.isFinite(test.lift)?(test.lift*100).toFixed(1)+"% relative lift":delta.toFixed(2)+" pp lift";
        const verdict=test.srm<.01?"Allocation warning":test.p!=null&&test.p<.05?"95% threshold met":"Inconclusive";
        badge.textContent=lift+" · "+verdict;
        gauge.hidden=false;
        const rates=[test.control,test.treatment], max=Math.max(...rates,.00001);
        rates.forEach((rate,i)=>{
          gaugeRows[i].value.textContent=(rate*100).toFixed(2)+"%";
          gaugeRows[i].row.style.setProperty("--rate",(rate/max)*100+"%");
        });
      }
      hits=[model.surfaceState.mesh];
    }else if(view==="flow"){
      legend.textContent="Decision map · Observed signals and modelled implications";
      hint.textContent="Select a node or focus this stage and press 1–5";
      hits=model.flow;
      selectNode(activeNode);
    }else{
      legend.textContent=data.source+" · Upload or download a template below";
    }
    started=performance.now();
    blend=0;
    resize();
  }

  function locate(event){
    const bounds=canvas.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2);
    ray.setFromCamera(pointer,camera);
    return bounds;
  }
  function hitAtPointer(){return ray.intersectObjects(hits,false).find(hit=>hit.object.visible);}
  canvas.addEventListener("pointermove",event=>{
    const bounds=locate(event);
    if(isMark){
      wantedYaw=pointer.x*.31;wantedPitch=-pointer.y*.20;
    }else if(drag?.id===event.pointerId){
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      drag.moved ||= Math.abs(dx)+Math.abs(dy)>4;
      if(drag.moved){wantedYaw=drag.yaw+dx*.009;wantedPitch=clamp(drag.pitch+dy*.006,-.70,.70);}
    }
    const hit=hitAtPointer();
    tooltip.hidden=!hit||Boolean(drag?.moved);
    if(hit&&!tooltip.hidden){
      let label=hit.object.userData.label;
      if(view==="surface"){
        const point=hit.object.worldToLocal(hit.point.clone());
        const x=clamp(Math.round((point.x+2.75)/5.5*6),0,6);
        const z=clamp(Math.round((point.z+1.65)/3.3*11),0,11);
        const row=model.surfaceState.values[z], value=row?.[1][x];
        label=value==null?"Missing cohort observation":row[0]+" · Month "+x+" · "+(value*100).toFixed(1)+"%";
      }
      tooltip.textContent=label;
      tooltip.style.left=Math.max(0,Math.min(bounds.width-160,event.clientX-bounds.left+11))+"px";
      tooltip.style.top=Math.max(10,event.clientY-bounds.top-33)+"px";
    }
    schedule();
  });
  canvas.addEventListener("pointerleave",()=>{
    tooltip.hidden=true;
    if(isMark){wantedYaw=0;wantedPitch=0;schedule();}
  });
  if(!isMark){
    canvas.addEventListener("pointerdown",event=>{
      locate(event);drag={id:event.pointerId,x:event.clientX,y:event.clientY,yaw:wantedYaw,pitch:wantedPitch,moved:false};
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointerup",event=>{
      locate(event);const hit=hitAtPointer();
      if(view==="flow"&&!drag?.moved&&hit){selectNode(hit.object.userData.index);schedule();}
      drag=null;
    });
    canvas.addEventListener("pointercancel",()=>{drag=null;});
    canvas.addEventListener("keydown",event=>{
      if(view==="flow"&&/^[1-5]$/.test(event.key)){selectNode(Number(event.key)-1);schedule();}
    });
    for(const [label,name,factor] of [["−","Zoom out",.84],["+","Zoom in",1.19]]){
      const button=element(controls,"button","",label);
      button.type="button";button.setAttribute("aria-label",name);
      button.addEventListener("click",()=>{wantedZoom=clamp(wantedZoom*factor,.62,2.4);schedule();});
    }
  }

  function schedule(){
    if(!animation&&working&&visible&&!document.hidden)animation=requestAnimationFrame(paint);
  }
  function paint(now){
    animation=0;
    if(!stage.isConnected||!visible||document.hidden)return;
    const elapsed=last?now-last:16.7;last=now;
    const dt=Math.min(.05,elapsed/1000);
    if(!isMark&&!reduced.matches){
      average=ease(average,Math.min(elapsed,60),.055);
      if(++measured>=45){
        const cap=Math.min(devicePixelRatio||1,2);
        const next=average>21?Math.max(Math.min(1,cap),resolution-.18)
                   :average<17.7?Math.min(cap,resolution+.06):resolution;
        if(next!==resolution){resolution=next;renderer.setPixelRatio(resolution);}
        measured=0;
      }
    }
    const motion=reduced.matches?1:1-Math.exp(-7*dt);
    const step=reduced.matches?1:clamp((now-started)/840,0,1);
    blend=1-(1-step)**3;
    yaw=ease(yaw,wantedYaw,motion);pitch=ease(pitch,wantedPitch,motion);zoom=ease(zoom,wantedZoom,motion);
    const time=now/1000;
    root.rotation.set(pitch+(view==="overview"?-.15:0),yaw+(!reduced.matches&&view==="overview"?Math.sin(time*.50)*.28:0),0);
    root.position.y=0;
    if(isMark&&!reduced.matches){
      root.rotation.y+=Math.sin(time*.60)*.19;
      root.rotation.x+=Math.sin(time*.43)*.12;
      root.position.y=Math.sin(time*.91)*.056;
    }
    if(view==="overview"){
      paintKpis(blend);
      for(const sector of model.ring)sector.update(blend);
      model.groups.overview.rotation.z=reduced.matches?-.43:time*.105;
    }else if(view==="bars"){
      for(const {pair} of model.bars){
        for(const mesh of pair){
          const state=mesh.userData;
          state.current=ease(state.start,state.end,blend);
          mesh.scale.y=Math.max(.015,Math.abs(state.current));
          mesh.position.y=state.current/2;
        }
      }
    }else if(view==="surface"){
      const {mesh,positions,previous,target}=model.surfaceState;
      const ripple=reduced.matches?0:.023;
      if(mesh.visible&&(step<1||ripple)){
        for(let i=0;i<positions.count;i++){
          positions.setY(i,ease(previous[i],target[i],blend)+ripple*Math.sin(i*.28-time*1.20));
        }
        positions.needsUpdate=true;mesh.geometry.computeVertexNormals();
      }else if(mesh.visible){
        for(let i=0;i<positions.count;i++)positions.setY(i,target[i]);
        positions.needsUpdate=true;mesh.geometry.computeVertexNormals();
      }
    }else if(view==="flow"){
      for(const {curve,pulse,index} of model.edges){
        pulse.visible=!reduced.matches;
        if(pulse.visible){
          pulse.position.copy(curve.getPoint((time*.38+index*.19)%1));
          pulse.material.color.setHex(payload.healthy?.[index]?0x00e784:0xc87d4b);
        }
      }
    }else if(view==="schema"){
      model.schema.forEach((card,i)=>{
        card.position.y=reduced.matches?0:Math.sin(time*.65+i*.72)*.16;
        card.rotation.y=reduced.matches?0:Math.sin(time*.61+i*.63)*.22;
      });
    }
    // Scroll-to-zoom: the stage dollies in as it reaches the middle of the viewport and turns with the scroll.
    let scrollZoom=1;
    if(!isMark&&!reduced.matches){
      const box=frame.getBoundingClientRect(),centre=(box.top+box.height/2-innerHeight/2)/Math.max(1,innerHeight);
      scrollZoom=.8+.32*(1-clamp(Math.abs(centre)*1.5,0,1));
      root.rotation.y+=centre*.35;
    }
    const lens=zoom*scrollZoom;
    if(Math.abs(camera.zoom-lens)>.0001){camera.zoom=lens;camera.updateProjectionMatrix();}
    renderer.render(scene,camera);
    if(!reduced.matches||step<1)schedule();
  }
  renderer.compile(scene,camera);
  const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;schedule();});
  visibility.observe(frame);
  const size=new ResizeObserver(resize);size.observe(frame);
  document.addEventListener("visibilitychange",schedule);
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();working=false;
    element(frame,"div","fallback",isMark?"ATW.":"3D paused. Reload to restart the stage or use the figures below.");
    canvas.hidden=true;
  });
  resize();

  return {stage,update,dispose(){
    working=false;
    cancelAnimationFrame(animation);
    size.disconnect();visibility.disconnect();document.removeEventListener("visibilitychange",schedule);
    const geometries=new Set(),materials=new Set();
    scene.traverse(object=>{
      if(object.geometry)geometries.add(object.geometry);
      for(const material of [].concat(object.material||[]))materials.add(material);
    });
    for(const geometry of geometries)geometry.dispose();
    for(const material of materials){material.map?.dispose();material.dispose();}
    environment.dispose();renderer.dispose();
  }};
}

export default function({parentElement,data}) {
  const host=parentElement.querySelector(".stage-host");
  if(!host||!data)return;
  let controller=mounted.get(data.mode);
  if(!controller){
    controller=mount(host,data.mode,data.height);
    mounted.set(data.mode,controller);
  }else if(controller.stage.parentElement!==host){
    host.append(controller.stage);
  }
  controller.update(data.payload);
  // The reactive host is replaced while some Streamlit updates are in flight.
  // Keep the canvas for the lifetime of this document; offscreen work is paused.
}
