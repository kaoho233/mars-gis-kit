"use strict";
const $ = id=>document.getElementById(id);
const m=makeModel(terrain);
const colors=["#ffe2a0","#69f4e3"], names=["距离优先","缓坡优先"];
const cases=[[552,352,363,237],[485,333,366,254],[600,418,305,219]];
const photo=new Image();
const canvas=$("view"), profile=$("profile");
let budget=300,target=1000;
let endpoints, paths=[], selection=1, picking=-1, mode="image", cursor=null;
let center=[450,315], zoom=2, timer=0, anim=0, probe=null, drag=null;
const fmtKm=d=>d<1000?Math.round(d)+" m":(d/1000).toFixed(2)+" km";
const fmtPoint=i=>m.lonlat(i).map((n,k)=>n.toFixed(4)+(k?"°N":"°E")).join("  ");
const selected=()=>paths[selection];
const layerCache={};
const overlays=()=>[...document.querySelectorAll("#checks input:checked")].map(el=>el.id);
const settings=()=>({budget,target,endpoints,selection,mode,overlays:overlays(),limit:+$("limit").value,weight:+$("weight").value});
let thresholdKey="", threshold=null;
function minimum() {
  const key=endpoints.join(",");
  if(key!==thresholdKey) {
    threshold=m.minimumLimit(...endpoints);
    thresholdKey=key;
  }
  return threshold;
}
function caption(value) {
  if(value===null) return "有效高程区不连通";
  return "最低通行坡角约 "+value.toFixed(3)+"°";
}
function fitBounds() {
  const pts=endpoints.map(m.xy);
  for(const path of paths) if(path) for(const v of path.profile) pts.push(m.xy(v.id));
  const xs=pts.map(v=>v[0]),ys=pts.map(v=>v[1]);
  return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
}
function surface(key) {
  if(layerCache[key]) return layerCache[key];
  const c=document.createElement("canvas");
  c.width=m.w; c.height=m.h;
  const ctx=c.getContext("2d"), im=ctx.createImageData(m.w,m.h);
  const ramp=key==="elev"?[[38,88,127],[68,170,166],[241,210,138],[160,70,36]] :
    [[60,148,136],[228,208,117],[230,117,58],[155,38,70]];
  for(let i=0;i<m.z.length;i++) {
    if(!m.valid(i)) {
      if(key==="footprint") im.data.set([11,14,22,140],4*i);
      continue;
    }
    if(key==="footprint") continue;
    if(key==="mask") {
      if(m.slope[i]>Number($("limit").value)) im.data.set([255,31,77,190],4*i);
      continue;
    }
    const v=key==="elev"?(m.z[i]+2665)/1023:m.slope[i]/20;
    if(!Number.isFinite(v)) continue;
    const f=Math.max(0,Math.min(2.999,v*3)), j=Math.floor(f);
    for(let k=0;k<3;k++) im.data[i*4+k]=ramp[j][k]+(ramp[j+1][k]-ramp[j][k])*(f-j);
    im.data[i*4+3]=198;
  }
  ctx.putImageData(im,0,0);
  layerCache[key]=c;
  return c;
}
function setup(c) {
  const ratio=Math.min(2,devicePixelRatio||1);
  const w=c.clientWidth, h=c.clientHeight;
  if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)) {
    c.width=Math.round(w*ratio); c.height=Math.round(h*ratio);
  }
  const ctx=c.getContext("2d");
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  return [ctx,w,h];
}
function viewport() {
  const top=innerWidth<=850?63:95;
  const bottom=canvas.clientHeight-$("chart").offsetHeight-(innerWidth<=850?51:66);
  return [canvas.clientWidth/2,(top+bottom)/2,Math.max(100,bottom-top)];
}
function transform() {
  const [cx,cy]=viewport();
  return [cx-center[0]*zoom,cy-center[1]*zoom];
}
function locate() {
  const [x0,y0,x1,y1]=fitBounds();
  center=[(x0+x1)/2,(y0+y1)/2];
  zoom=Math.max(.2,Math.min(15,(canvas.clientWidth-94)/(x1-x0+95),(viewport()[2]-44)/(y1-y0+42)));
  render();
}
function mapPoint(e) {
  const rect=canvas.getBoundingClientRect(),[dx,dy]=transform();
  return [(e.clientX-rect.left-dx)/zoom,(e.clientY-rect.top-dy)/zoom];
}
function paint(ctx,dx,dy,s) {
  ctx.save();
  ctx.translate(dx,dy);ctx.scale(s,s);
  ctx.fillStyle="#211914";
  ctx.fillRect(0,0,m.w,m.h);
  if(photo.naturalWidth) ctx.drawImage(photo,0,0,m.w,m.h);
  if(mode!=="image") ctx.drawImage(surface(mode),0,0);
  for(const key of ["footprint","mask"]) if($(key).checked) ctx.drawImage(surface(key),0,0);
  function line(points,color,px,dash=[]) {
    ctx.beginPath();
    for(const [x,y] of points) ctx.lineTo(x,y);
    ctx.strokeStyle=color;ctx.lineWidth=px/s;ctx.setLineDash(dash.map(d=>d/s));ctx.stroke();
    ctx.setLineDash([]);
  }
  if($("lines").checked) for(const [z,pts] of terrain.contours) line(pts,"#28190eaa",z%250===0?1.8:.7);
  if($("geology").checked) for(const [code,desc,pts] of terrain.units) {
    line(pts,"#ebd7ff",2,[9,5]);
    ctx.fillStyle="#eedcfa24";ctx.fill();
  }
  ctx.lineJoin="round";ctx.lineCap="round";
  for(const j of [1-selection,selection]) {
    if(!paths[j]) continue;
    const pts=paths[j].profile.map(p=>m.xy(p.id)), dash=j===selection?[]:[6,6];
    line(pts,"#10181acc",j===selection?6.4:4.6,dash);
    line(pts,colors[j],j===selection?3.7:2.9,dash);
  }
  endpoints.forEach((id,j)=>{
    const [x,y]=m.xy(id);
    ctx.fillStyle=j?"#ffac6e":"#73f7e7";
    ctx.strokeStyle="#172225";ctx.lineWidth=2/s;
    ctx.beginPath();ctx.arc(x,y,14/s,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.font="bold "+15/s+"px Arial";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillStyle="#162127";ctx.fillText(j?"B":"A",x,y+.5/s);
  });
  if(probe) {
    const [x,y]=m.xy(probe.id);
    ctx.beginPath();ctx.arc(x,y,6/s,0,Math.PI*2);
    ctx.fillStyle="#fff";ctx.fill();ctx.stroke();
  }
  ctx.restore();
}
function render() {
  if(!endpoints) return;
  const [ctx,w,h]=setup(canvas);
  paint(ctx,...transform(),zoom);
  const fade=ctx.createLinearGradient(0,0,0,h);
  for(const [t,c] of [[0,"#100c0a88"],[.18,"#100c0a00"],[.6,"#100c0a00"],[1,"#100c0a77"]]) fade.addColorStop(t,c);
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);
  const units=terrain.cell*m.cos(center[1])/zoom;
  const len=[20,50,100,200,500,1000,2000,5000,10000].filter(d=>d/units<Math.min(124,w*.26)).pop()||100;
  $("scale").style.width=len/units+"px";$("scale").textContent=len>=1000?len/1000+" km":len+" m";
  readout(probe?.id??cursor??endpoints[0]);
  drawProfile();
}
function readout(i) {
  const parts=i<0?["影像范围外"]:[fmtPoint(i)];
  if(m.valid(i)) parts.push(m.z[i]+" m",Number.isFinite(m.slope[i])?m.slope[i].toFixed(1)+"°":"边缘");
  else if(i>=0) parts.push("无高程");
  $("readout").firstElementChild.textContent=parts.join("  ·  ");
}
function drawProfile() {
  const [ctx,w,h]=setup(profile), path=selected();
  profile.tabIndex=path?0:-1;
  profile.setAttribute("aria-valuemax",path?path.profile.length-1:0);
  profile.setAttribute("aria-valuenow",probe&&path?Math.max(0,path.profile.indexOf(probe)):0);
  if(!h||!path) return;
  const values=path.profile.map(p=>p.elevation);
  const min=Math.min(...values), max=Math.max(...values);
  const x=p=>54+(w-82)*p.distance/path.distance;
  const y=p=>10+(h-38)*(max-p.elevation)/Math.max(1,max-min);
  ctx.font="11px Consolas";ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillStyle="#afbbc6";
  for(let j=0;j<=(min===max?0:2);j++) {
    const v=10+(h-38)*j/2;
    ctx.fillText(Math.round(max-(max-min)*j/2)+" m",0,v);
    ctx.fillStyle="#ffffff1b";ctx.fillRect(54,v,w-82,1);ctx.fillStyle="#afbbc6";
  }
  ctx.textAlign="center";
  const short=path.distance<1000, divisions=w<380?3:4;
  for(let j=0;j<=divisions;j++){
    const value=path.distance*j/divisions;
    const label=short?Math.round(value):(value/1000).toFixed(1);
    ctx.fillText(label+(j===divisions?(short?" m":" km"):""),54+(w-82)*j/divisions,h-10);
  }
  ctx.beginPath();
  for(const p of path.profile) ctx.lineTo(x(p),y(p));
  ctx.lineWidth=2;ctx.strokeStyle=colors[selection];ctx.stroke();
  ctx.lineTo(w-28,h-28);ctx.lineTo(54,h-28);ctx.closePath();
  const gradient=ctx.createLinearGradient(0,0,0,h);
  gradient.addColorStop(0,colors[selection]+"65");gradient.addColorStop(1,colors[selection]+"00");
  ctx.fillStyle=gradient;ctx.fill();
  ctx.fillStyle="#ff9b68";
  path.profile.forEach((p,i)=>{
    if(p.grade>=5) {
      const start=x(path.profile[i-1]);
      ctx.fillRect(start,h-28,Math.max(1,x(p)-start),3);
    }
  });
  if(probe) {
    ctx.fillStyle="white";ctx.fillRect(x(probe),5,1,h-28);
    ctx.beginPath();ctx.arc(x(probe),y(probe),4,0,Math.PI*2);ctx.fill();
  }
}
function message(str) {
  $("hint").hidden=!str;$("hint").textContent=str;
}
function follow(p) {
  probe=p;
  if(p) profile.setAttribute("aria-valuetext",fmtKm(p.distance)+"，高程 "+p.elevation+" 米，行进坡角 "+p.grade.toFixed(1)+" 度");
  else profile.removeAttribute("aria-valuetext");
  $("probe").textContent=!selected()?"":p?fmtKm(p.distance)+" · "+p.elevation+" m · "+p.grade.toFixed(1)+"°":"橙色标记为 ≥5° 路段";
  render();
}
function stop() {
  cancelAnimationFrame(anim);anim=0;
  $("play").textContent="▷　沿线回放";
  follow(null);
}
function choose(j) {
  selection=j;stop();
  $("profileName").textContent=selected()?names[j]:"无可行路线";
  $("profileName").style.color=colors[j];
  for(const [k,btn] of [...$("options").children].entries()) {
    btn.classList.toggle("chosen",k===j);btn.setAttribute("aria-pressed",k===j);
  }
}
function cancelPick() {
  picking=-1;canvas.classList.remove("pick");
  for(const key of ["start","end"]) $(key).classList.remove("active");
  message("");
}
function solve() {
  clearTimeout(timer);timer=0;
  cursor=null;cancelPick();stop();delete layerCache.mask;
  const limit=Number($("limit").value), weight=Number($("weight").value);
  $("limitText").textContent=limit+"°";$("weightText").textContent=weight;
  const direct=m.route(...endpoints,limit,0);
  paths=[direct,direct&&m.route(...endpoints,limit,weight)];
  $("map").classList.toggle("blocked",!direct);
  ["start","end"].forEach((key,j)=>$(key).querySelector("small").textContent=fmtPoint(endpoints[j]));
  $("options").replaceChildren();
  for(const [j,p] of paths.entries()) {
    if(!p) continue;
    const btn=document.createElement("button");
    btn.className="choice";btn.style.setProperty("--color",colors[j]);
    btn.innerHTML='<span class="row"><strong>'+names[j]+'</strong><span class="spacer"></span><b>'+fmtKm(p.distance)+'</b></span><span class="details"><span>爬升 '+p.climb+' m</span><span>最大 '+p.max.toFixed(1)+'°</span><span>≥5° '+Math.round(p.exposure)+' m</span></span>';
    btn.onclick=()=>choose(j);$("options").append(btn);
  }
  const [a,b]=paths;
  for(const id of ["play","export","geo","peak","terrain3d","optimise"]) $(id).disabled=!a;
  $("recover").hidden=true;
  if(!a) {
    const value=minimum();
    const recover=value!==null && value<=25;
    $("insight").textContent=caption(value)+(recover?"。当前坡角上限过低。":"。请在同一片有效区域内重选端点。");
    if(recover) {
      const cap=Math.ceil(value);
      $("recover").hidden=false;
      $("recover").textContent="调至 "+cap+"° 并重新规划";
      $("recover").onclick=()=>applyLimit(cap);
    }
    message(caption(value)+(recover?" · 建议上限 "+Math.ceil(value)+"°":" · 请重选端点"));
  } else {
    const delta=Math.round(a.exposure-b.exposure);
    const extra=Math.round(b.distance-a.distance);
    const change=delta>0?"减少 "+delta+"\u00a0m":delta<0?"增加 "+(-delta)+"\u00a0m":"基本相同";
    $("insight").textContent=(extra?"缓坡方案多走 "+extra+"\u00a0m":"两方案路程相近")+"，坡角 ≥5° 的路段"+change+"。";
  }
  choose(selection);
}
function applyLimit(cap) {
  $("limit").value=cap;
  solve();locate();
}
function example(j) {
  const [x,y,u,v]=cases[j];
  endpoints=[m.index(x,y),m.index(u,v)];
  $("scenario").selectedIndex=j;selection=1;
  solve();locate();
}
function togglePick(j) {
  if(picking===j) return cancelPick();
  stop();cancelPick();picking=j;canvas.classList.add("pick");
  $(j?"end":"start").classList.add("active");
  message("在有效高程区点击选择"+(j?"终点 B":"起点 A")+" · Esc 取消");
  if(innerWidth<=850) $("map").scrollIntoView({block:"center"});
}
function scaleBy(factor,anchor=center) {
  const next=Math.max(.2,Math.min(15,zoom*factor));
  center=center.map((v,k)=>anchor[k]+(v-anchor[k])*zoom/next);
  zoom=next;render();
}
canvas.onwheel=e=>{e.preventDefault();scaleBy(Math.exp(-e.deltaY*.0014),mapPoint(e));};
const touches=new Map();
function pinch() {
  const [a,b]=[...touches.values()];
  const clientX=(a.x+b.x)/2,clientY=(a.y+b.y)/2;
  return {distance:Math.hypot(a.x-b.x,a.y-b.y),pos:mapPoint({clientX,clientY})};
}
canvas.onpointerdown=e=>{
  if(e.button!==0) return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  drag={x:e.clientX,y:e.clientY,center:[...center],moved:touches.size>1};
};
canvas.onpointermove=e=>{
  if(touches.has(e.pointerId)){
    const old=touches.size===2?pinch():null;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(old) {
      const current=pinch();
      if(old.distance>2&&current.distance>2) {
        center=center.map((v,k)=>v+old.pos[k]-current.pos[k]);
        scaleBy(current.distance/old.distance,old.pos);
      }
      return;
    }
  }
  const pos=mapPoint(e);cursor=m.index(...pos);readout(probe?.id??cursor);
  if(!drag||!touches.has(e.pointerId)||touches.size!==1) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>4) drag.moved=true;
  if(drag.moved) {
    center=[Math.max(0,Math.min(m.w,drag.center[0]-dx/zoom)),Math.max(0,Math.min(m.h,drag.center[1]-dy/zoom))];
    render();
  }
};
canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(touches.delete(e.pointerId)) drag=null;
};
canvas.onpointerup=e=>{
  if(!touches.delete(e.pointerId)) return;
  const click=drag&&!drag.moved;drag=null;
  if(touches.size===1) drag={...[...touches.values()][0],center:[...center],moved:true};
  if(!click) return;
  const [x,y]=mapPoint(e), i=m.index(x,y);
  if(picking<0) {
    if(!selected()) return readout(i);
    let nearest=null,dist=14/zoom;
    for(const p of selected().profile){
      const [u,v]=m.xy(p.id),d=Math.hypot(x-u,y-v);
      if(d<dist) {nearest=p;dist=d;}
    }
    stop();cursor=i;follow(nearest);
    return;
  }
  if(!m.valid(i)) return message("该位置缺少高程，请在有效覆盖区内重选");
  if(i===endpoints[1-picking]) return message("起终点需要位于不同网格");
  endpoints[picking]=i;$("scenario").selectedIndex=3;solve();locate();
};
$("start").onclick=()=>togglePick(0);$("end").onclick=()=>togglePick(1);
$("scenario").onchange=e=>example(e.target.selectedIndex);
$("plus").onclick=()=>scaleBy(1.4);$("minus").onclick=()=>scaleBy(1/1.4);$("home").onclick=locate;
$("fold").onclick=()=>{$("map").classList.toggle("folded");$("fold").textContent=$("map").classList.contains("folded")?"⌃":"⌄";locate();};
function showLayers(show) {
  $("checks").hidden=!show;$("layers").setAttribute("aria-expanded",String(show));
}
$("layers").onclick=()=>showLayers($("checks").hidden);
document.addEventListener("pointerdown",e=>{
  if(!e.target.closest("#layers,#checks")) showLayers(false);
});
for(const box of document.querySelectorAll("#checks input")) box.onchange=render;
function setMode(key) {
  mode=key;
  for(const b of $("base").children) {
    b.classList.toggle("on",b.dataset.mode===mode);
    b.setAttribute("aria-pressed",b.dataset.mode===mode);
  }
  $("legend").hidden=mode==="image";
  $("legend").innerHTML=mode==="elev"?"高程 · m<i style='background:linear-gradient(90deg,#26587f,#44aaa6,#f1d28a,#a04624)'></i>−2665　　　　 −1642":"地表坡度<i style='background:linear-gradient(90deg,#3c9488,#e4d075,#e6753a,#9b2646)'></i>0°　　　　　　 20°+";
  render();
}
for(const btn of $("base").children) btn.onclick=()=>setMode(btn.dataset.mode);
for(const key of ["limit","weight"]) $(key).oninput=()=>{
  $(key+"Text").textContent=$(key).value+(key==="limit"?"°":"");
  clearTimeout(timer);timer=setTimeout(solve,140);
};
for(const key of ["limit","weight"]) $(key).onchange=()=>{if(timer) solve();locate();};
$("reset").onclick=()=>{
  budget=300;target=1000;
  $("limit").value=12;$("weight").value=5;
  for(const el of document.querySelectorAll("#checks input")) el.checked=el.id==="footprint";
  $("map").classList.remove("folded");$("fold").textContent="⌄";
  showLayers(false);setMode("image");example(0);
  if(location.hash) history.replaceState(null,"",location.href.split("#")[0]);
};
document.addEventListener("keydown",e=>{if(e.key==="Escape") {cancelPick();showLayers(false);}});
function probeAt(ratio) {
  if(!selected()) return;
  const at=ratio*selected().distance;
  follow(selected().profile.find(p=>p.distance>=at)??selected().profile.at(-1));
}
profile.onpointerdown=profile.onpointermove=e=>{if(!anim) probeAt((e.offsetX-54)/(profile.clientWidth-82));};
profile.onkeydown=e=>{
  if(!selected()||!["ArrowRight","ArrowLeft","Home","End"].includes(e.key)) return;
  e.preventDefault();
  const pts=selected().profile, last=pts.length-1, i=Math.max(0,pts.indexOf(probe));
  const j={Home:0,End:last,ArrowLeft:Math.max(0,i-1),ArrowRight:Math.min(last,i+1)}[e.key];
  stop();follow(pts[j]);
};
$("peak").onclick=()=>{
  stop();cancelPick();
  const p=selected().profile.reduce((a,b)=>a.grade>=b.grade?a:b);
  center=m.xy(p.id);
  zoom=Math.max(zoom,Math.min(canvas.clientWidth/75,8));
  follow(p);
};
profile.onpointerleave=()=>{if(!anim) follow(null);};
$("play").onclick=()=>{
  if(anim) return stop();
  cancelPick();locate();
  const t=performance.now();
  $("play").textContent="Ⅱ　停止回放";
  function frame(now) {
    const f=(now-t)/12000;
    probeAt(Math.min(f,1));
    if(f<1) anim=requestAnimationFrame(frame);
    else {anim=0;$("play").textContent="▷　沿线回放";}
  }
  anim=requestAnimationFrame(frame);
};
$("terrain3d").onclick=()=>openLab();
$("optimise").onclick=()=>openLab(true);
function dialog(title,html,wide=false) {
  if(timer) solve();
  stop();cancelPick();
  $("info").classList.remove("sensitivity");
  $("info").classList.toggle("wide",wide);
  $("dialogTitle").textContent=title;$("body").innerHTML=html;$("info").showModal();$("info").scrollTop=0;
}
$("close").onclick=()=>$("info").close();
function clearSceneView(){
  if(window.clearScene) window.clearScene();
  window.clearScene=null;
}
$("info").onclose=clearSceneView;
$("sweep").onclick=async()=>{
  const weight=Number($("weight").value);
  const current=+$("limit").value;
  const caps=[...new Set([3,5,7,10,12,15,20,25,current])].sort((a,b)=>a-b);
  dialog("坡角上限敏感性",`
    <p id="threshold" role="status">正在计算两点之间的最低通行坡角…</p>
    <div class="criteria"><label>最多绕行 <input id="budget" type="number" min="0" step="1" max="999999" value="${budget}"> m</label>
      <label>陡段至少减少 <input id="target" type="number" min="0" step="1" max="999999" value="${target}"> m</label>
      <output id="matches" role="status"></output></div>
    <div class="matrix"><table><thead><tr><th>上限</th><th>距离优先</th><th>缓坡优先</th><th>绕行增量</th><th>≥5° 路程减少</th><th>达标</th></tr></thead><tbody id="rows"></tbody></table></div>
    <p id="sweepNote" role="status">正在比较候选路线…</p><button disabled id="sweepCsv">导出情景表 CSV</button>`,true);
  $("info").classList.add("sensitivity");
  const table=$("rows"), results=[];
  const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const active=()=>$("info").open&&table.isConnected;
  await tick();
  if(!active()) return;
  const bound=minimum();
  $("threshold").textContent=caption(bound)+"。固定当前端点与权重 "+weight+"，点击上限可查看该组路线。";
  function compare(){
    const valid=[$("budget"),$("target")].every(el=>el.value!==""&&el.validity.valid);
    if(valid) {
      budget=$("budget").valueAsNumber;
      target=$("target").valueAsNumber;
    }
    let n=0;
    for(const r of results){
      const meets=valid&&r.ok&&r.extra<=budget&&r.saved>=target;
      r.match=valid&&r.ok?(meets?"是":"否"):"";
      r.tr.classList.toggle("pass",meets);
      r.outcome.textContent=r.match||"—";
      n+=Number(meets);
    }
    $("matches").textContent=valid?n+" / "+results.length+" 组达标":"请填写 0 至 999999 内的整数";
    $("sweepCsv").disabled=!valid||results.length!==caps.length;
  }
  $("budget").oninput=$("target").oninput=compare;
  const meters=v=>(Math.abs(v)<.5&&v!==0?v.toFixed(2):Math.round(v))+" m";
  for(const cap of caps) {
    await tick();
    if(!active()) return;
    const a=bound!==null&&cap>=bound&&m.route(...endpoints,cap,0);
    const b=a&&m.route(...endpoints,cap,weight);
    const tr=table.insertRow();
    const action=document.createElement("button");
    action.textContent=cap+"°";
    action.setAttribute("aria-pressed",current===cap);
    action.onclick=()=>{$("info").close();applyLimit(cap);};
    tr.insertCell().append(action);
    const r={tr,cap,ok:!!b};
    if(!b){
      const cell=tr.insertCell();
      cell.colSpan=4;cell.textContent="无连通路径";
    }else{
      r.direct=a.distance;r.gentle=b.distance;
      r.extra=b.distance-a.distance;r.saved=a.exposure-b.exposure;
      for(const value of [fmtKm(a.distance),fmtKm(b.distance),meters(r.extra),meters(r.saved)]) tr.insertCell().textContent=value;
    }
    r.outcome=tr.insertCell();
    results.push(r);compare();
  }
  const peak=Math.max(1,...results.map(r=>Math.abs(r.saved||0)));
  for(const r of results) if(r.ok){
    r.tr.cells[4].style.setProperty("--pct",100*Math.abs(r.saved)/peak+"%");
    r.tr.cells[4].classList.add(r.saved<0?"negative":"positive");
  }
  $("sweepNote").textContent="以同一上限的距离优先方案为基准。色条表示陡段路程变化量，负值表示增加。按未取整数值判断，仅比较表中候选方案。";
  $("sweepCsv").onclick=()=>{
    const rows=["起点E,起点N,终点E,终点N,权重,上限deg,距离优先m,缓坡优先m,绕行增量m,陡坡减少m,可达,最低通行坡角deg,绕行预算m,最少减少m,达标"];
    for(const r of results) rows.push([...endpoints.flatMap(m.lonlat),weight,r.cap,r.direct,r.gentle,
      r.extra,r.saved,r.ok?"是":"否",bound,$("budget").valueAsNumber,$("target").valueAsNumber,r.match].join(","));
    save("jezero_scenarios.csv",new Blob(["\ufeff"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  };
};
$("about").onclick=()=>dialog("数据与方法",`
  <h3>哪些地方可以计算路线？</h3>
  <p>影像来自 CTX V01，采用地貌增强伪彩色。亮区为 USGS HiRISE 立体地形覆盖，40 m 网格，垂直基准为 MOLA areoid。地质单元来自 1:2000 万 SIM3292，其接触线只供区域解释。</p>
  <h3>两条线如何产生？</h3>
  <p>在八邻域网格上运行 A*，排除无高程格、对角穿越空洞和超过上限的边。火星半径 3396190 m，东西向距离按纬度余弦校正。距离优先最小化水平距离，缓坡优先累加 d × [1 + 权重 × (行进坡角 / 10°)²]。权重为情景参数。</p>
  <p>行进坡角取相邻像元高差绝对值与水平距离的反正切。坡度图与红色超限坡面使用东西、南北中心差分描述地表最陡方向，沿等高线行进可穿过陡坡面。≥5° 指达到该行进坡角的水平路程。整数米高程会使微小起伏量化。</p>
  <h3>最低通行坡角怎样计算？</h3>
  <p>在同一张网格上，每条候选路线的最大行进坡角就是它需要的上限。取所有可达路线中最小的上限，用未取整的坡角判断连通性。最低上限与缓坡偏好权重无关。</p>
  <h3>预算选线与缓坡优先有何区别？</h3>
  <p>预算选线固定坡角上限，以最短路加允许绕行量作为总距离上限，在可行路径中最小化行进坡角达到 5° 的路程。它可能经过少数更陡的路段。预算选线独立重算，坡角敏感性表仍比较原来的两条候选路线。</p>
  <p>地质单元　${terrain.units.map(u=>u[0]+" "+u[1]).join(" / ")}</p>
  <p><a href="https://github.com/kaoho233/mars-gis-kit" target="_blank" rel="noopener">来源、复现步骤与验证记录 ↗</a></p>`);
function save(name,blob) {
  const url=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function exportRoutes(routes,allowance=null){
  const spatialReference={wkt:terrain.wkt};
  const keys=["mode_id","dist_m","gain_m","peak_deg","steep_m","limit_deg","weight"];
  if(routes.length===3) keys.push("budget_m");
  const fields=keys.map(name=>({name,alias:name,type:"esriFieldTypeDouble"}));
  const features=routes.map((p,j)=>{
    const attributes={mode_id:j,dist_m:p.distance,gain_m:p.climb,peak_deg:p.max,
      steep_m:p.exposure,limit_deg:+$("limit").value,weight:j===1?+$("weight").value:0};
    if(routes.length===3) attributes.budget_m=j===2?allowance:-1;
    const line=p.profile.map(v=>{
      const [x,y]=m.xy(v.id);
      return [terrain.west+x*terrain.cell,terrain.north-y*terrain.cell];
    });
    return {attributes,geometry:{paths:[line],spatialReference}};
  });
  const content=JSON.stringify({geometryType:"esriGeometryPolyline",spatialReference,fields,features});
  save(routes.length===3?"jezero_three.json":"jezero_routes.json",new Blob([content],{type:"application/json"}));
}
$("export").onclick=()=>{
  stop();
  dialog("导出分析成果",'<p>保留当前起终点、两套方案及参数，便于复现实验。</p><button id="csv">逐点高程与行进坡角　CSV</button><button id="gis">火星投影路线　Esri JSON</button><button id="png">地图与双剖面对照图　PNG</button>');
  $("csv").onclick=()=>{
    const rows=["方案,经度E,纬度N,累计水平距离m,高程m,行进坡角deg,上限deg,权重"];
    paths.forEach((p,j)=>p.profile.forEach(v=>rows.push([names[j],...m.lonlat(v.id),v.distance.toFixed(3),v.elevation,v.grade.toFixed(3),$("limit").value,j?$("weight").value:0].join(","))));
    save("jezero_profile.csv",new Blob(["\ufeff"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  };
  $("gis").onclick=()=>exportRoutes(paths);
  $("png").onclick=async()=>{
    const button=$("png");
    button.disabled=true;button.textContent="正在生成对照图…";
    try {
      if(!photo.complete) await photo.decode();
      if(!photo.naturalWidth) throw new Error("image");
      const poster=makePoster({m,terrain,paths,colors,names,paint,...settings()});
      const blob=await new Promise(resolve=>poster.toBlob(resolve));
      if(!blob) throw new Error("png");
      save("jezero.png",blob);
      button.textContent="再次导出路线对照图　PNG";
    } catch(err) {
      button.textContent=err.name==="SecurityError"?"请用单文件版、start.cmd 或在线版出图":"影像或出图失败，点击重试";
    } finally {button.disabled=false;}
  };
};
$("geo").onclick=()=>{
  dialog("走廊重合分析",`
    <div id="corridorTools">
      <div class="tabs"><button id="web">GeoScene 联动</button><button id="local">离线估算</button></div>
      <label>单侧半径<select id="radius"><option value="50">50 m</option><option selected value="100">100 m</option><option value="250">250 m</option><option value="500">500 m</option></select></label>
    </div>
    <div id="corridorBody"></div>`,true);
  const radius=$("radius");
  function switchMode(online) {
    clearSceneView();radius.onchange=null;
    for(const button of [$("web"),$("local")]){
      const active=online===(button.id==="web");
      button.classList.toggle("on",active);button.setAttribute("aria-pressed",active);
    }
    $("corridorBody").innerHTML='<p id="status" role="status"></p><div id="scene"></div>';
    const status=$("status"),container=$("scene");
    if(online){
      status.textContent="正在加载 GeoScene Maps SDK 4.33，网络不稳定时可切换离线估算。";
      openScene(m,paths,terrain,status,container);
    } else {
      const refresh=()=>renderCorridor({model:m,routes:paths,data:terrain,radius:+radius.value,container,status,image:photo});
      radius.onchange=refresh;refresh();
    }
  }
  $("web").onclick=()=>switchMode(true);
  $("local").onclick=()=>switchMode(false);
  switchMode(navigator.onLine && location.protocol!=="file:");
};
$("share").onclick=()=>{
  dialog("分享实验",`
    <p>打开链接会用同一对端点、坡角上限、权重、底图、图层和达标条件重新计算，并选中当前方案。</p>
    <input id="url" readonly aria-label="实验链接">
    <button id="copyUrl">复制实验链接</button>
    <p class="note">链接只包含实验参数。接收者可在公开演示中复算，离线版也可以在下方粘贴链接。</p>
    <label for="restore">复现其他实验</label>
    <input id="restore" placeholder="粘贴实验链接或 #j1= 开头的参数">
    <button id="replay">载入并重算</button><p id="feedback" role="status"></p>`);
  $("url").value="https://kaoho233.github.io/mars-gis-kit/"+experiments.encode(settings());
  $("copyUrl").onclick=async()=>{
    const output=$("feedback"),url=$("url");
    try{await navigator.clipboard.writeText(url.value);output.textContent="已复制，可发给同学复算。";}
    catch{url.select();output.textContent="链接已选中，请手动复制。";}
  };
  $("replay").onclick=()=>{
    const value=$("restore").value.trim();
    const trial=experiments.decode(value.slice(value.indexOf("#")),m);
    if(!trial) {$("feedback").textContent="链接无效。请检查版本、端点和参数是否完整。";return;}
    $("info").close();restore(trial);
  };
};
function restore(trial) {
  budget=trial.budget;target=trial.target;
  endpoints=trial.endpoints;selection=trial.selection;
  $("limit").value=trial.limit;$("weight").value=trial.weight;
  const i=cases.findIndex(([x,y,u,v])=>m.index(x,y)===endpoints[0]&&m.index(u,v)===endpoints[1]);
  $("scenario").selectedIndex=i<0?3:i;
  for(const el of document.querySelectorAll("#checks input")) el.checked=trial.overlays.includes(el.id);
  setMode(trial.mode);solve();locate();
}
function fromLink(){
  const trial=experiments.decode(location.hash,m);
  if($("info").open) $("info").close();
  if(trial) restore(trial);
  else {
    example(0);
    if(location.hash) message("实验链接无效，已显示默认示例");
  }
}
window.addEventListener("hashchange",fromLink);
photo.onload=render;photo.src="atlas/jezero.jpg";
fromLink();
const initialView=new URLSearchParams(location.search).get("view");
if(paths[0]&&["terrain","budget"].includes(initialView)) openLab(initialView==="budget");
new ResizeObserver(locate).observe(canvas);
