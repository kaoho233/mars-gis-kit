/* The lab owns its camera, worker and playback. It never changes the DEM or
   the two main route records. All three paths share the same profile units. */
function openLab(startOnBudget=false){
  if(timer) solve();
  if(!paths[0]) return;
  dialog("杰泽罗 · 三维推演",`
    <div class="labTop">
      <div class="labTabs" id="plans"></div>
      <form id="allowance"><label>最多绕行 <input id="extra" type="number" min="0" max="999999" required value="${budget}"> 米</label>
      <button id="compute">预算选线</button></form>
    </div>
    <div id="labMsg" role="status"></div>
    <div id="mount">
      <canvas id="land"></canvas>
      <canvas id="track" tabindex="0" aria-label="拖动旋转，滚轮缩放。方向键调整视角"></canvas>
      <div id="terrainControls">
        <button id="overview">全线</button><button id="planView">俯视</button>
        <button id="iso" aria-pressed="false">50 m 等高线</button>
        <label>高程放大<select id="factor"><option value="1">1×</option><option value="3" selected>3×</option><option value="5">5×</option></select></label>
      </div>
      <div id="rangeControls"><button id="near" aria-label="放大">＋</button><button id="far" aria-label="缩小">−</button></div>
      <div id="flightStats"></div>
    </div>
    <div id="flightBar"><button id="fly">▷ 沿线漫游</button>
      <div id="elevationBar"><canvas id="flightProfile"></canvas><input type="range" aria-label="沿线位置" min="0" max="1000" value="0" id="station"></div>
      <button id="labCsv">路线 CSV</button><button id="labGis">Esri JSON</button><button id="labPng">视图 PNG</button></div>
    <div id="labCredit">HiRISE 40 m 网格 · CTX 伪彩影像 · 拖动旋转，滚轮缩放。路线以投影线标示，高程放大仅影响显示。</div>`,true);
  $("info").classList.add("lab");
  const ground=$("land"),track=$("track"),g=track.getContext("2d");
  const controls=$("terrainControls"),slider=$("station"),msg=$("labMsg");
  const records=[...paths],labels=[...names,"预算方案"],inks=[...colors,"#e6b5ff"];
  const {limit}=settings(),meters=n=>Math.round(n).toLocaleString("en-US")+" m";
  const mesh=reliefMesh(m,terrain.cell);
  const xyz=id=>Array.from(mesh.vertices.subarray(5*id,5*id+3));
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  let index=selection,amount=null,job=null,renderer=null,closed=false;
  let azimuth=0.12,pitch=.59,mag=1,progress=0,following=false,flat=false;
  let frame=0,dirty=0,drag=null,playing=false,lastTime=0;
  let axis,focus,span;
  const observer=new ResizeObserver(queue);
  observer.observe(track);
  window.clearScene=()=>{
    closed=true;observer.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(dirty);
    job?.terminate();renderer?.dispose();$("info").classList.remove("lab");
  };
  function stopFlight(){
    playing=false;cancelAnimationFrame(frame);
    $("fly").textContent=progress>0&&progress<1?"▷ 继续漫游":"▷ 沿线漫游";
  }
  function fit(){
    const points=records.flatMap(r=>r.profile.map(v=>xyz(v.id)));
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity);
    for(const p of points) for(let k=0;k<3;k++) {
      lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);
    }
    focus=lo.map((v,k)=>(v+hi[k])/2);
    span=hi.map((v,k)=>v-lo[k]);
  }
  function cards(){
    $("plans").replaceChildren();
    records.forEach((p,j)=>{
      const b=document.createElement("button");
      b.style.setProperty("--ink",inks[j]);b.setAttribute("aria-pressed",index===j);
      b.innerHTML="<b>"+labels[j]+"<span>"+fmtKm(p.distance)+"</span></b><small>陡段 "+meters(p.exposure)+"<span>峰值 "+p.max.toFixed(1)+"°</span></small>";
      b.onclick=()=>{index=j;progress=0;slider.value=0;home();cards();};
      $("plans").append(b);
    });
  }
  function home(){
    stopFlight();following=false;flat=!renderer;azimuth=-.13;pitch=.59;mag=1;
    queue();
  }
  function queue(){
    if(closed||dirty) return;
    dirty=requestAnimationFrame(()=>{dirty=0;draw();});
  }
  function sample(){
    const p=records[index],d=p.distance*progress,pts=p.profile;
    let i=pts.findIndex(v=>v.distance>=d);
    if(i<0) i=pts.length-1;
    const a=pts[Math.max(0,i-1)],b=pts[i],u=xyz(a.id),v=xyz(b.id);
    const t=(d-a.distance)/Math.max(1e-9,b.distance-a.distance);
    return {pos:u.map((x,k)=>x+(v[k]-x)*t),d,grade:b.grade};
  }
  function draw(){
    if(closed) return;
    const w=track.clientWidth,h=track.clientHeight;
    if(!w||!h) return;
    const ratio=Math.min(1.5,devicePixelRatio||1);
    for(const c of [ground,track]){
      if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){
        c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
      }
    }
    g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
    const {pos,d,grade}=sample(),mult=flat?0:+$("factor").value;
    const aim=following?pos:focus;
    const a=flat?0:azimuth,p=flat?Math.PI/2:pitch;
    const s=Math.sin(a),c=Math.cos(a),sn=Math.sin(p),cs=Math.cos(p);
    const side=[c,s,0],up=[-s*sn,c*sn,cs],forward=[-s*cs,c*cs,-sn];
    const lens=2.24,aspect=w/h;
    const across=Math.abs(c)*span[0]+Math.abs(s)*span[1];
    const north=Math.abs(s)*span[0]+Math.abs(c)*span[1];
    const high=north*sn+span[2]*mult*cs;
    const fitRange=Math.max(1.5,lens*.69*Math.max(across/aspect,high*1.14)+north*cs*.34);
    const range=(following?Math.min(fitRange,4.2):fitRange)/mag;
    function project(v){
      const delta=[v[0]-aim[0],v[1]-aim[1],(v[2]-aim[2])*mult];
      const depth=range+dot(forward,delta);
      if(depth<.02) return null;
      const k=lens*h/(2*depth);
      return [w/2+dot(delta,side)*k,h/2-dot(delta,up)*k];
    }
    axis={mult};
    ground.hidden=!renderer;
    if(renderer) renderer.draw({focus:aim,side,up,forward,lens,mult,range,contours:$("iso").getAttribute("aria-pressed")==="true"});
    else if(photo.naturalWidth){
      const cell=terrain.cell/1000;
      const [x,y]=project([-m.w*cell/2,m.h*cell/2,0]),k=lens*h/(2*range);
      g.drawImage(photo,x,y,m.w*cell*k,m.h*cell*k);
    }
    g.lineCap=g.lineJoin="round";
    for(const j of [...records.keys()].filter(j=>j!==index).concat(index)){
      const active=j===index;
      g.beginPath();
      let first=true;
      for(const q of records[j].profile){
        const r=project(xyz(q.id));
        if(!r){first=true;continue;}
        if(first) g.moveTo(...r);else g.lineTo(...r);
        first=false;
      }
      g.setLineDash(active?[]:[6,5]);
      g.strokeStyle="#110d11b0";g.lineWidth=active?6:4;g.stroke();
      g.strokeStyle=inks[j];g.lineWidth=active?3.2:1.9;g.stroke();
    }
    g.setLineDash([]);
    function pin(at,label,color){
      const pt=project(at);if(!pt) return;
      const [x,y]=pt;
      g.beginPath();g.arc(x,y,label?12:6,0,Math.PI*2);
      g.fillStyle=color;g.fill();g.strokeStyle="#122129";g.lineWidth=2;g.stroke();
      if(label){
        g.fillStyle="#101920";g.font="bold 13px Arial";g.textBaseline="middle";g.textAlign="center";g.fillText(label,x,y);
      }
    }
    endpoints.forEach((id,j)=>pin(xyz(id),j?"B":"A",j?"#ffac6e":"#73f7e7"));
    if(progress>0&&progress<1) pin(pos,"","white");
    g.save();g.translate(w-34,h-40);g.rotate(Math.atan2(s,c*sn));
    g.shadowColor="#000";g.shadowBlur=4;g.fillStyle="white";g.font="bold 13px Arial";g.textAlign="center";
    g.fillText("N",0,-19);g.beginPath();g.moveTo(0,-10);g.lineTo(7,11);g.lineTo(0,6);g.lineTo(-7,11);g.fill();g.restore();
    $("flightStats").textContent=labels[index]+"　"+fmtKm(d)+"　"+Math.round(pos[2]*1000-2500)+" m　"+grade.toFixed(1)+"°";
    $("flightStats").style.borderLeftColor=inks[index];
    const chart=$("flightProfile"),dw=chart.clientWidth,dh=chart.clientHeight;
    if(dw&&dh){
      const ctx=chart.getContext("2d"),path=records[index];
      chart.width=dw*2;chart.height=dh*2;ctx.scale(2,2);
      const zs=path.profile.map(v=>v.elevation),min=Math.min(...zs),max=Math.max(...zs);
      const px=d=>9+(dw-18)*d/path.distance;
      ctx.beginPath();
      for(const v of path.profile) ctx.lineTo(px(v.distance),5+(dh-12)*(max-v.elevation)/Math.max(1,max-min));
      ctx.lineWidth=1.5;ctx.strokeStyle=inks[index];ctx.stroke();
      ctx.lineTo(dw-9,dh);ctx.lineTo(9,dh);ctx.closePath();ctx.fillStyle=inks[index]+"30";ctx.fill();
      ctx.fillStyle="white";ctx.fillRect(px(d),0,1,dh);
    }
  }

  function zoomBy(factor){mag=Math.max(.55,Math.min(5,mag*factor));queue();}
  $("overview").onclick=home;
  $("planView").onclick=()=>{home();flat=true;};
  $("factor").onchange=()=>{flat=false;queue();};
  $("iso").onclick=()=>{
    $("iso").setAttribute("aria-pressed",$("iso").getAttribute("aria-pressed")!=="true");
    queue();
  };
  $("near").onclick=()=>zoomBy(1.22);$("far").onclick=()=>zoomBy(1/1.22);
  track.onwheel=e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0014));};
  track.onpointerdown=e=>{
    track.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,azimuth,pitch};
  };
  track.onpointermove=e=>{
    if(!drag||!renderer) return;
    flat=false;azimuth=drag.azimuth+(e.clientX-drag.x)*.006;
    pitch=Math.min(1.53,Math.max(.26,drag.pitch+(e.clientY-drag.y)*.006));queue();
  };
  track.onpointerup=track.onpointercancel=track.onlostpointercapture=()=>drag=null;
  track.onkeydown=e=>{
    if(!renderer||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();flat=false;
    azimuth+=e.key==="ArrowLeft"?-.12:e.key==="ArrowRight"?.12:0;
    pitch=Math.min(1.53,Math.max(.26,pitch+(e.key==="ArrowUp"?.08:e.key==="ArrowDown"?-.08:0)));
    queue();
  };
  slider.oninput=()=>{progress=+slider.value/1000;stopFlight();following=true;queue();};
  $("fly").onclick=()=>{
    if(playing){stopFlight();return;}
    if(progress>=1) progress=0;
    playing=true;following=true;lastTime=performance.now();
    $("fly").textContent="Ⅱ 暂停";
    function advance(now){
      if(!playing||closed) return;
      progress=Math.min(1,progress+Math.min(200,now-lastTime)/24000);lastTime=now;
      slider.value=Math.round(progress*1000);
      draw();
      if(progress<1) frame=requestAnimationFrame(advance);
      else stopFlight();
    }
    frame=requestAnimationFrame(advance);
  };
  $("labGis").onclick=()=>exportRoutes(records,amount);
  $("labCsv").onclick=()=>{
    const rows=["方案,经度E,纬度N,累计水平距离m,高程m,行进坡角deg,上限deg,权重,绕行预算m"];
    for(const v of records[index].profile) rows.push([labels[index],...m.lonlat(v.id),v.distance,v.elevation,v.grade,limit,index===1?+$("weight").value:"",index===2?amount:""].join(","));
    save("jezero_"+["short","gentle","budget"][index]+".csv",new Blob(["\ufeff"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  };
  $("labPng").onclick=()=>{
    draw();
    const out=document.createElement("canvas");
    out.width=Math.max(1280,track.width);const h=Math.round(track.height*out.width/track.width);
    out.height=h+130;
    const ctx=out.getContext("2d");ctx.fillStyle="#131d24";ctx.fillRect(0,0,out.width,out.height);
    if(renderer) ctx.drawImage(ground,0,60,out.width,h);
    ctx.drawImage(track,0,60,out.width,h);
    ctx.font="bold 24px Microsoft YaHei";ctx.fillStyle=inks[index];
    ctx.fillText("赤迹　杰泽罗　 /　"+labels[index]+"　"+fmtKm(records[index].distance)+"　陡段 "+meters(records[index].exposure)+"　坡角上限 "+limit+"°　"+(flat?"俯视":"高程放大 "+axis.mult+"×")+(index===2?"　绕行预算 "+amount+" m":""),25,39);
    ctx.font="18px Microsoft YaHei";ctx.fillStyle="#d8e4ee";
    ctx.fillText("CTX · NASA/JPL/MSSS/The Murray Lab　 /　HiRISE · USGS　 /　Mars EQC 40 m　 /　实线为选中方案，虚线为对照",25,h+105);
    try{out.toBlob(b=>{if(b)save("jezero_relief.png",b);});}
    catch{msg.textContent="请用单文件版或 HTTP 打开后出图。";}
  };
  function complete(result,cap){
    job?.terminate();job=null;$("compute").disabled=false;
    $("extra").disabled=false;$("compute").textContent="预算选线";
    if(!result?.route||result.exhausted){
      msg.textContent="搜索达到资源上限，尚未验证最优解。请缩短端点距离或调整绕行预算。";
      return;
    }
    budget=amount=cap;records[2]=result.route;
    const extra=result.route.distance-records[0].distance;
    msg.textContent="预算 "+cap+" m 内实际多走 "+extra.toFixed(1)+" m，≥5° 路段比最短路线少 "+(records[0].exposure-result.route.exposure).toFixed(1)+" m。此目标不保证最大坡角最低。";
    index=2;slider.value=progress=0;fit();cards();home();
  }
  function compute(){
    if(job||!$("allowance").reportValidity()) return;
    const cap=+$("extra").value;
    stopFlight();$("extra").disabled=true;$("compute").disabled=true;$("compute").textContent="求解中…";
    msg.textContent="固定 "+limit+"° 上限，在可行路线中最小化 ≥5° 路段的水平长度…";
    if(records.length===3){records.pop();index=selection;slider.value=progress=0;fit();cards();home();}
    const source=makeModel.toString()+"\n"+budgetRoute.toString()+
      "\nonmessage=({data})=>postMessage(budgetRoute(makeModel(data.dem),...data.args));";
    const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    const fallback=()=>{
      job?.terminate();job=null;
      if(!closed) complete(budgetRoute(m,...endpoints,limit,cap),cap);
    };
    try{
      job=new Worker(url);
      job.onmessage=e=>{if(!closed) complete(e.data,cap);};
      job.onerror=e=>{e.preventDefault();fallback();};
      const {width,height,cell,degree,west,north,nodata,heights}=terrain;
      job.postMessage({dem:{width,height,cell,degree,west,north,nodata,heights},args:[...endpoints,limit,cap]});
    }catch{fallback();}finally{URL.revokeObjectURL(url);}
  }
  $("allowance").onsubmit=e=>{e.preventDefault();compute();};
  function fallbackView(){
    flat=true;renderer=null;
    controls.hidden=true;
    $("labCredit").textContent="当前设备未加载三维图层，已切换为二维俯视。可继续选线和回放。推荐使用支持 WebGL 2 的浏览器与单文件版。";
    queue();
  }
  ground.addEventListener("webglcontextlost",()=>{if(!closed) fallbackView();});
  msg.textContent="坡角上限 "+limit+"°。设置相对最短路线可多走的距离，求出 ≥5° 路段最短的方案。";
  cards();fit();
  photo.decode().then(()=>{
    if(closed) return;
    renderer=createRelief(ground,mesh,photo);
    queue();
  }).catch(()=>{if(!closed) fallbackView();});
  if(startOnBudget) compute();
}
