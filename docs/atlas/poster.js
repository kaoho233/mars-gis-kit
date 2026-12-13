/* Self-contained print layout. All positions below are in output pixels. */
function makePoster({m,terrain,paths,selection,endpoints,limit,weight,mode,overlays,paint,colors,names}) {
  const sheet=document.createElement("canvas");
  sheet.width=2240;sheet.height=1600;
  const g=sheet.getContext("2d");
  const white="#f6f5f1",muted="#bac6ce",hot="#ffab70",rule="#3a4952",dark="#10191f";
  const x=56,y=164,w=1500,h=958,rail=1606,right=2184;
  const on=key=>overlays.includes(key);
  const order=[1-selection,selection];
  const dashes=j=>selection===j?[]:[10,10];
  const num=n=>Math.round(n).toLocaleString("en-US");
  function text(str,u,v,size,color=white,bold=false,align="left") {
    g.font=(bold?"bold ":"")+size+'px Arial,"Microsoft YaHei","PingFang SC",sans-serif';
    g.textAlign=align;g.textBaseline="middle";g.fillStyle=color;g.fillText(str,u,v);
  }
  function rect(u,v,width,height,color) {
    g.fillStyle=color;g.fillRect(u,v,width,height);
  }
  function line(u,v,b,c,color=rule,width=2,dash=[]) {
    g.beginPath();g.moveTo(u,v);g.lineTo(b,c);g.strokeStyle=color;
    g.lineWidth=width;g.setLineDash(dash);g.stroke();g.setLineDash([]);
  }
  function heading(u,v,tag,title) {
    text(tag,u,v,22,hot,true);text(title,u+48,v,30,white,true);
  }
  function mapFrame() {
    let left=Infinity,top=Infinity,bottom=-Infinity,east=-Infinity;
    for(const path of paths) for(const sample of path.profile) {
      const [u,v]=m.xy(sample.id);
      left=Math.min(left,u);east=Math.max(east,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
    }
    const cx=(left+east)/2,cy=(top+bottom)/2;
    // Reserve clear space for the north arrow, scale bar and endpoint symbols.
    const scale=Math.min((w-290)/(east-left),(h-246)/(bottom-top),96);
    const [a,b]=endpoints.map(m.xy);
    const separation=scale*Math.hypot(a[0]-b[0],a[1]-b[1]);
    const ink=Math.min(1.65,Math.max(.8,separation/38));
    g.save();g.translate(x,y);g.beginPath();g.rect(0,0,w,h);g.clip();
    rect(0,0,w,h,"#232d34");
    g.save();g.scale(ink,ink);
    paint(g,(w/2-cx*scale)/ink,(h/2-cy*scale)/ink,scale/ink);
    g.restore();
    // Horizontal bar measures ground distance at the centre parallel (Mars EQC).
    const units=terrain.cell*m.cos(cy)/scale;
    const distance=[10,20,50,100,200,500,1000,2000,5000,10000].filter(v=>v<=units*260).pop();
    const span=distance/units;
    rect(24,h-84,span+48,60,"#0b131ce0");
    text(distance<1000?distance+" m":distance/1000+" km",48+span/2,h-61,21,white,true,"center");
    line(48,h-42,48+span,h-42,white,3);
    for(const f of [0,.5,1]) line(48+span*f,h-42,48+span*f,h-(f===.5?49:54),white,3);
    g.translate(w-64,78);
    g.fillStyle="#0b131cd9";g.beginPath();g.arc(0,0,47,0,Math.PI*2);g.fill();
    text("N",0,-23,22,white,true,"center");
    for(const side of [-1,1]) {
      g.beginPath();g.moveTo(0,-8);g.lineTo(14*side,30);g.lineTo(0,20);
      g.fillStyle=side<0?white:"#a6b8c5";g.fill();
    }
    g.restore();
    g.strokeStyle=rule;g.lineWidth=2;g.strokeRect(x,y,w,h);
  }
  function comparison() {
    heading(rail,184,"01","路线对照");
    const cols=[1905,2097];
    paths.forEach((p,j)=>{
      const u=cols[j];
      line(u-52,253,u+52,253,colors[j],6,dashes(j));
      text(names[j],u,291,27,colors[j],true,"center");
    });
    const fields=[
      ["水平距离",p=>num(p.distance)+" m"],["累计爬升",p=>num(p.climb)+" m"],
      ["最大行进坡角",p=>p.max.toFixed(1)+"°"],["≥5° 路程",p=>num(p.exposure)+" m"]
    ];
    fields.forEach(([label,format],k)=>{
      const v=357+k*73;
      line(rail,v-37,right,v-37);
      text(label,rail,v,24,muted);
      paths.forEach((p,j)=>text(format(p),cols[j],v,30,white,true,"center"));
    });
    const [a,b]=paths;
    rect(rail,632,right-rail,226,"#192830");
    text("缓坡优先相对距离优先的变化",rail+26,672,25,white,true);
    text("先作差再取整",right-26,672,20,muted,false,"right");
    const changes=[b.distance-a.distance,b.exposure-a.exposure];
    changes.forEach((n,j)=>{
      const u=rail+26+282*j;
      const rounded=Math.round(n);
      const value=(rounded<0?"−":rounded>0?"+":"")+num(Math.abs(rounded));
      text(value+" m",u,747,43,j===0?colors[0]:colors[1],true);
      text(j===0?"水平距离":"≥5° 路程",u,809,25,muted);
    });
    heading(rail,928,"02","端点坐标");
    endpoints.forEach((id,j)=>{
      const v=1009+j*77;
      g.fillStyle=j?hot:colors[1];g.beginPath();g.arc(rail+23,v,21,0,Math.PI*2);g.fill();
      text(j?"B":"A",rail+23,v+1,24,dark,true,"center");
      const [lon,lat]=m.lonlat(id);
      text(lon.toFixed(4)+"°E    "+lat.toFixed(4)+"°N",rail+66,v,25);
      text(m.z[id]+" m",right,v,25,muted,false,"right");
    });
  }
  function profiles() {
    heading(x,1188,"03","沿线高程对照");
    const length=Math.max(...paths.map(p=>p.distance));
    const km=length>=1000;
    text("高程 (m)    /    累计水平距离 ("+(km?"km":"m")+")",x+w,1188,23,muted,false,"right");
    const lo=x+98,hi=x+w-34,floor=1430;
    let low=Infinity,high=-Infinity;
    for(const path of paths) for(const p of path.profile) {
      low=Math.min(low,p.elevation);high=Math.max(high,p.elevation);
    }
    // Both curves use identical scales. Leave a non-zero span for flat routes.
    const mid=Math.round((high+low)/2),half=Math.max(high-mid,mid-low,1);
    const extent=Math.ceil(half/10)*10;
    const range=half<10?half:extent;
    const px=d=>lo+(hi-lo)*d/length;
    const py=z=>floor-90-(z-mid)*90/range;
    for(const z of [mid+range,mid,mid-range]) {
      line(lo,py(z),hi,py(z));
      text(z,lo-20,py(z),23,muted,false,"right");
    }
    for(let i=0;i<=5;i++) {
      const d=length*i/5;
      line(px(d),floor,px(d),floor+10,muted);
      text(km?(d/1000).toFixed(2):num(d),px(d),floor+41,23,muted,false,"center");
    }
    g.save();g.lineJoin="round";
    for(const j of order) {
      g.beginPath();
      for(const p of paths[j].profile) g.lineTo(px(p.distance),py(p.elevation));
      g.setLineDash(dashes(j));g.lineWidth=selection===j?4:6;
      g.strokeStyle=colors[j];g.stroke();
    }
    g.restore();
  }
  function legend() {
    heading(rail,1188,"04","图层说明");
    if(mode==="image") {
      text("CTX 轨道影像 · 地貌增强伪彩色",rail,1263,25);
    } else {
      const elev=mode==="elev";
      const ramp=elev?["#26587f","#44aaa6","#f1d28a","#a04624"]:["#3c9488","#e4d075","#e6753a","#9b2646"];
      const gradient=g.createLinearGradient(rail+193,0,right-80,0);
      ramp.forEach((c,j)=>gradient.addColorStop(j/3,c));
      text(elev?"高程 (m)":"地表坡度",rail,1263,24);
      text(elev?"−2665":"0°",rail+181,1263,22,muted,false,"right");
      rect(rail+193,1254,right-rail-273,18,gradient);
      text(elev?"−1642":"≥20°",right,1263,22,muted,false,"right");
    }
    const labels=[
      ["footprint","无高程区","#0b0e16"],["mask","地表坡度 > "+limit+"°","#f12f53"],
      ["lines","50 m 等高线","#3f2c20"],["geology","地质界线","#ebd7ff"]
    ];
    labels.filter(([id])=>on(id)).forEach(([id,label,color],j)=>{
      const u=rail+j%2*279,v=1330+Math.floor(j/2)*57;
      if(id==="geology") line(u,v,u+48,v,color,4,[10,6]);
      else if(id==="lines") {
        rect(u,v-10,48,20,"#d3b68e");line(u,v,u+48,v,color,3);
      } else {
        rect(u,v-10,48,20,rule);rect(u+1,v-9,46,18,color);
      }
      text(label,u+64,v,23,muted);
    });
    const same=paths[0].profile.length===paths[1].profile.length &&
      paths[0].profile.every((p,j)=>p.id===paths[1].profile[j].id);
    if(same) text("两条路线完全重合，图中实线覆盖虚线",rail,1436,22,colors[selection]);
    text("比例尺按图幅中央纬线的东西向距离计算",rail,1474,23,muted);
  }
  rect(0,0,sheet.width,sheet.height,dark);
  rect(x,46,9,70,hot);
  text("赤迹",x+32,82,48,hot,true);
  text("杰泽罗陨石坑路径对照",x+167,82,48,white,true);
  text("火星   /   "+terrain.cell+" m 网格      ·      行进坡角上限 "+limit+"°      ·      缓坡权重 "+weight,right,85,28,muted,false,"right");
  mapFrame();comparison();profiles();legend();
  line(x,1518,right,1518);
  text("CTX  ·  NASA/JPL/MSSS/The Murray Lab       HiRISE DTM  ·  USGS"+(on("geology")?"       地质  ·  USGS SIM 3292":""),x,1558,21,muted);
  text("Mars EQC    /    MOLA 高程基准    /    教学推演",right,1558,21,muted,false,"right");
  return sheet;
}
