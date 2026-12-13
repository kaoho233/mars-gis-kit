"use strict";
const $ = id=>document.getElementById(id);
const m=makeModel(terrain);
const colors=["#ffe2a0","#69f4e3"], names=["距离优先","缓坡优先"];
const cases=[[552,352,363,237],[485,333,366,254],[600,418,305,219]];
const photo=new Image();
const canvas=$("view"), profile=$("profile");
let endpoints, paths=[], selection=1, picking=-1, mode="image", cursor=null;
let center=[450,315], zoom=2, timer=0, anim=0, probe=null, drag=null;
const fmtKm=d=>(d/1000).toFixed(2)+" km";
const fmtPoint=i=>m.lonlat(i).map((n,k)=>n.toFixed(4)+(k?"°N":"°E")).join("  ");
const selected=()=>paths[selection];
const layerCache={};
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
function transform() {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  const available=h-($("map").classList.contains("folded")?75:Math.min(180,h*.26));
  return [w/2-center[0]*zoom,(available+60)/2-center[1]*zoom];
}
function locate() {
  const [a,b]=endpoints.map(m.xy);
  center=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  zoom=Math.min(canvas.clientWidth/(Math.abs(a[0]-b[0])+145),
    (canvas.clientHeight-($("map").classList.contains("folded")?130:235))/(Math.abs(a[1]-b[1])+108));
  zoom=Math.max(.8,zoom);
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
  const len=[100,200,500,1000,2000,5000,10000].filter(d=>d/units<Math.min(124,w*.26)).pop()||100;
  $("scale").style.width=len/units+"px";$("scale").textContent=len>=1000?len/1000+" km":len+" m";
  readout(cursor??endpoints[0]);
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
  if(!h||!path) return;
  const values=path.profile.map(p=>p.elevation);
  const min=Math.min(...values), max=Math.max(...values);
  const x=p=>54+(w-72)*p.distance/path.distance;
  const y=p=>10+(h-38)*(max-p.elevation)/Math.max(1,max-min);
  ctx.font="11px Consolas";ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillStyle="#afbbc6";
  for(let j=0;j<=2;j++) {
    const v=10+(h-38)*j/2;
    ctx.fillText(Math.round(max-(max-min)*j/2)+" m",0,v);
    ctx.fillStyle="#ffffff1b";ctx.fillRect(54,v,w-72,1);ctx.fillStyle="#afbbc6";
  }
  ctx.textAlign="center";
  for(let j=0;j<=4;j++) ctx.fillText((path.distance*j/4000).toFixed(1)+(j===4?" km":""),54+(w-72)*j/4,h-10);
  ctx.beginPath();
  for(const p of path.profile) ctx.lineTo(x(p),y(p));
  ctx.lineWidth=2;ctx.strokeStyle=colors[selection];ctx.stroke();
  ctx.lineTo(w-18,h-28);ctx.lineTo(54,h-28);ctx.closePath();
  const gradient=ctx.createLinearGradient(0,0,0,h);
  gradient.addColorStop(0,colors[selection]+"65");gradient.addColorStop(1,colors[selection]+"00");
  ctx.fillStyle=gradient;ctx.fill();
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
  $("probe").textContent=p?fmtKm(p.distance)+" · "+p.elevation+" m · "+p.grade.toFixed(1)+"°":"移动光标查看沿线读数";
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
  cancelPick();stop();delete layerCache.mask;
  const limit=Number($("limit").value), weight=Number($("weight").value);
  $("limitText").textContent=limit+"°";$("weightText").textContent=weight;
  paths=[0,weight].map(p=>m.route(...endpoints,limit,p));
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
  for(const id of ["play","export","geo"]) $(id).disabled=!a;
  if(!a) {
    $("insight").textContent="当前坡角上限下，两点之间没有连通路径。可调高坡角上限或重选端点。";
    message("无可行路线 · 请调整参数");
  } else {
    const delta=Math.round(a.exposure-b.exposure);
    $("insight").textContent="缓坡方案多走 "+Math.round(b.distance-a.distance)+" m，坡角 ≥5° 的路段"+(delta>=0?"减少 ":"增加 ")+Math.abs(delta)+" m。";
  }
  choose(selection);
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
  const next=Math.max(.6,Math.min(15,zoom*factor));
  center=center.map((v,k)=>anchor[k]+(v-anchor[k])*zoom/next);
  zoom=next;render();
}
canvas.onwheel=e=>{e.preventDefault();scaleBy(Math.exp(-e.deltaY*.0014),mapPoint(e));};
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,center:[...center],moved:false};
};
canvas.onpointermove=e=>{
  const pos=mapPoint(e);cursor=m.index(...pos);readout(cursor);
  if(!drag) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>4) drag.moved=true;
  if(drag.moved) {
    center=[Math.max(0,Math.min(m.w,drag.center[0]-dx/zoom)),Math.max(0,Math.min(m.h,drag.center[1]-dy/zoom))];
    render();
  }
};
canvas.onpointercancel=()=>drag=null;
canvas.onpointerup=e=>{
  const click=drag&&!drag.moved;drag=null;
  if(!click) return;
  const i=m.index(...mapPoint(e));
  if(picking<0) return readout(i);
  if(!m.valid(i)) return message("该位置缺少高程，请在亮色覆盖区内重选");
  if(i===endpoints[1-picking]) return message("起终点需要位于不同网格");
  endpoints[picking]=i;$("scenario").selectedIndex=3;solve();
};
$("start").onclick=()=>togglePick(0);$("end").onclick=()=>togglePick(1);
$("scenario").onchange=e=>example(e.target.selectedIndex);
$("plus").onclick=()=>scaleBy(1.4);$("minus").onclick=()=>scaleBy(1/1.4);$("home").onclick=locate;
$("fold").onclick=()=>{$("map").classList.toggle("folded");$("fold").textContent=$("map").classList.contains("folded")?"⌃":"⌄";locate();};
$("layers").onclick=()=>$("checks").hidden=!$("checks").hidden;
for(const box of document.querySelectorAll("#checks input")) box.onchange=render;
function setMode(key) {
  mode=key;
  for(const b of $("base").children) b.classList.toggle("on",b.dataset.mode===mode);
  $("legend").hidden=mode==="image";
  $("legend").innerHTML=mode==="elev"?"高程 · m<i style='background:linear-gradient(90deg,#26587f,#44aaa6,#f1d28a,#a04624)'></i>−2665　　　　 −1642":"地表坡度<i style='background:linear-gradient(90deg,#3c9488,#e4d075,#e6753a,#9b2646)'></i>0°　　　　　　 20°+";
  render();
}
for(const btn of $("base").children) btn.onclick=()=>setMode(btn.dataset.mode);
for(const key of ["limit","weight"]) $(key).oninput=()=>{
  $(key+"Text").textContent=$(key).value+(key==="limit"?"°":"");
  clearTimeout(timer);timer=setTimeout(solve,80);
};
for(const key of ["limit","weight"]) $(key).onchange=()=>{clearTimeout(timer);solve();};
$("reset").onclick=()=>{
  $("limit").value=12;$("weight").value=5;
  for(const el of document.querySelectorAll("#checks input")) el.checked=el.id==="footprint";
  $("checks").hidden=true;setMode("image");example(0);
};
document.addEventListener("keydown",e=>{if(e.key==="Escape") {cancelPick();$("checks").hidden=true;}});
function probeAt(ratio) {
  if(!selected()) return;
  const target=ratio*selected().distance;
  follow(selected().profile.find(p=>p.distance>=target)??selected().profile.at(-1));
}
profile.onpointermove=e=>{if(!anim) probeAt((e.offsetX-54)/(profile.clientWidth-72));};
profile.onpointerleave=()=>{if(!anim) follow(null);};
$("play").onclick=()=>{
  if(anim) return stop();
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
function dialog(title,html,wide=false) {
  $("info").classList.toggle("wide",wide);
  $("dialogTitle").textContent=title;$("body").innerHTML=html;$("info").showModal();
}
$("close").onclick=()=>$("info").close();
$("info").onclose=()=>{if(window.clearScene) window.clearScene();};
$("sweep").onclick=async()=>{
  stop();cancelPick();
  const weight=Number($("weight").value);
  const caps=[...new Set([3,5,7,10,12,15,20,25,+$("limit").value])].sort((a,b)=>a-b);
  dialog("坡角上限敏感性",`
    <p>固定当前起终点和权重 ${weight}，逐组重算两条路径。点击上限可以在主地图复核。</p>
    <div class="matrix"><table><thead><tr><th>上限</th><th>距离优先</th><th>缓坡优先</th><th>绕行增量</th><th>≥5° 路程减少</th></tr></thead><tbody id="rows"></tbody></table></div>
    <p id="sweepNote" role="status">计算中…</p><button disabled id="sweepCsv">导出情景表 CSV</button>`);
  const table=$("rows"), rows=["起点E,起点N,终点E,终点N,权重,上限deg,距离优先m,缓坡优先m,绕行增量m,陡坡减少m,可达"];
  const feasible=[];
  for(const cap of caps) {
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(!$("info").open||!table.isConnected) return;
    const a=m.route(...endpoints,cap,0);
    const b=a&&m.route(...endpoints,cap,weight);
    const tr=table.insertRow();
    const action=document.createElement("button");
    action.textContent=cap+"°";
    action.onclick=()=>{$("info").close();$("limit").value=cap;solve();};
    tr.insertCell().append(action);
    const record=[...endpoints.flatMap(m.lonlat),weight,cap];
    if(!b) {
      const cell=tr.insertCell();
      cell.colSpan=4;cell.textContent="无连通路径";
      rows.push([...record,"","","","","否"].join(","));
      continue;
    }
    feasible.push(cap);
    const extra=b.distance-a.distance,saved=a.exposure-b.exposure;
    for(const value of [fmtKm(a.distance),fmtKm(b.distance),Math.round(extra)+" m",Math.round(saved)+" m"]) tr.insertCell().textContent=value;
    rows.push([...record,a.distance,b.distance,extra,saved,"是"].join(","));
  }
  $("sweepNote").textContent=feasible.length?"本次测试中最低可达上限为 "+feasible[0]+"°。增量与减少量均以同一上限的距离优先方案为基准。":"本次测试均未连通，请在有效覆盖区内调整端点。";
  $("sweepCsv").disabled=false;
  $("sweepCsv").onclick=()=>save("jezero_scenarios.csv",new Blob(["\ufeff"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
};
$("about").onclick=()=>dialog("数据与方法",`
  <h3>哪些地方可以计算路线？</h3>
  <p>影像来自 CTX V01，采用地貌增强伪彩色。亮区为 USGS HiRISE 立体地形覆盖，40 m 网格，垂直基准为 MOLA areoid。地质单元来自 1:2000 万 SIM3292，其接触线只供区域解释。</p>
  <h3>两条线如何产生？</h3>
  <p>在八邻域网格上运行 A*，排除无高程格、对角穿越空洞和超过上限的边。火星半径 3396190 m，东西向距离按纬度余弦校正。距离优先最小化水平距离，缓坡优先累加 d × [1 + 权重 × (行进坡角 / 10°)²]。权重为情景参数。</p>
  <p>行进坡角取相邻像元高差绝对值与水平距离的反正切。坡度图与红色超限坡面使用东西、南北中心差分描述地表最陡方向，沿等高线行进可穿过陡坡面。≥5° 指达到该行进坡角的水平路程。整数米高程会使微小起伏量化。</p>
  <p>地质单元　${terrain.units.map(u=>u[0]+" "+u[1]).join(" / ")}</p>
  <p><a href="https://github.com/kaoho233/mars-gis-kit" target="_blank" rel="noopener">来源、复现步骤与验证记录 ↗</a></p>`);
function save(name,blob) {
  const url=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
$("export").onclick=()=>{
  stop();
  dialog("导出分析成果",'<p>保留当前起终点、两套方案及参数，便于复现实验。</p><button id="csv">逐点高程与行进坡角　CSV</button><button id="gis">火星投影路线　Esri JSON</button><button id="png">路线对照图　PNG</button>');
  $("csv").onclick=()=>{
    const rows=["方案,经度E,纬度N,累计水平距离m,高程m,行进坡角deg,上限deg,权重"];
    paths.forEach((p,j)=>p.profile.forEach(v=>rows.push([names[j],...m.lonlat(v.id),v.distance.toFixed(3),v.elevation,v.grade.toFixed(3),$("limit").value,j?$("weight").value:0].join(","))));
    save("jezero_profile.csv",new Blob(["\ufeff"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  };
  $("gis").onclick=()=>{
    const spatialReference={wkt:terrain.wkt};
    const fields=["mode_id","dist_m","gain_m","peak_deg","steep_m","limit_deg","weight"].map(name=>({name,alias:name,type:"esriFieldTypeDouble"}));
    const features=paths.map((p,j)=>({attributes:{mode_id:j,dist_m:p.distance,gain_m:p.climb,peak_deg:p.max,steep_m:p.exposure,limit_deg:+$("limit").value,weight:j?+$("weight").value:0},geometry:{paths:[p.profile.map(v=>{const [x,y]=m.xy(v.id);return [terrain.west+x*40,terrain.north-y*40];})],spatialReference}}));
    save("jezero_routes.json",new Blob([JSON.stringify({geometryType:"esriGeometryPolyline",spatialReference,fields,features})],{type:"application/json"}));
  };
  $("png").onclick=()=>{
    const c=document.createElement("canvas");c.width=1600;c.height=1160;
    const g=c.getContext("2d");g.fillStyle="#101920";g.fillRect(0,0,1600,1160);
    const pts=paths.flatMap(p=>p.profile.map(v=>m.xy(v.id)));
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    const s=Math.min(1500/(x1-x0+60),830/(y1-y0+60));
    g.save();g.beginPath();g.rect(0,90,1600,850);g.clip();
    paint(g,800-(x0+x1)/2*s,515-(y0+y1)/2*s,s);g.restore();
    g.font="bold 30px Microsoft YaHei";g.fillStyle="#fff";g.fillText("赤迹   /   杰泽罗路径对照　　上限 "+$("limit").value+"°　　权重 "+$("weight").value,45,57);
    g.fillText("N ↑",1480,57);g.font="23px Microsoft YaHei";
    paths.forEach((p,j)=>{g.fillStyle=colors[j];g.fillText(names[j]+"　"+fmtKm(p.distance)+"　爬升 "+p.climb+" m　最大坡角 "+p.max.toFixed(1)+"°　≥5° 路段 "+Math.round(p.exposure)+" m",45,990+j*42);});
    g.fillStyle="#ddd";g.font="20px Microsoft YaHei";g.fillText("A  "+fmtPoint(endpoints[0])+"     B  "+fmtPoint(endpoints[1])+"     /     40 m 网格 · "+$("base").querySelector(".on").textContent+"底图",45,1085);
    g.fillText("CTX: NASA/JPL/MSSS/The Murray Lab     ·     HiRISE: USGS     ·     Mars EQC     /     教学模拟",45,1124);
    try {
      c.toBlob(b=>save("jezero.png",b));
    } catch(err) {
      if(err.name!=="SecurityError") throw err;
      $("png").textContent="浏览器限制本地图片导出，请通过 start.cmd 或在线版出图";
    }
  };
};
$("geo").onclick=()=>{
  dialog("GeoScene 空间复核",'<div class="row"><span>单侧缓冲距离</span><select id="radius" aria-label="单侧缓冲距离"><option value="50">50 m</option><option selected value="100">100 m</option><option value="250">250 m</option><option value="500">500 m</option></select></div><p id="status">正在加载 GeoScene Maps SDK 4.33…</p><div id="scene"></div>',true);
  openScene(m,paths,terrain,$("status"),$("scene"));
};
photo.onload=render;photo.src="atlas/jezero.jpg";
example(0);
new ResizeObserver(locate).observe(canvas);
