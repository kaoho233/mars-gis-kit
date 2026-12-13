/* Planar buffer comparison. Coordinates are projected metres relative to
   the raster NW corner, with y increasing southward. Translation and
   reflection leave planar areas unchanged. No screen pixels enter the sum. */
(function () {
  "use strict";

  // Each row holds sorted, disjoint [left, right] pairs. Merge overlaps
  // within a route first, including loops and retraced segments.
  function insert(row, left, right) {
    let i=0;
    while (i<row.length && row[i+1]<left) i+=2;
    let k=i;
    while (k<row.length && row[k]<=right) k+=2;
    if (i===k) {
      row.splice(i,0,left,right);
    } else {
      row[i]=Math.min(row[i],left);
      row[i+1]=Math.max(row[k-1],right);
      if (k>i+2) row.splice(i+2,k-i-2);
    }
  }

  function slices(points, radius, step) {
    const rows=new Map(), r2=radius*radius;
    for (let i=1;i<points.length;i++) {
      let [ax,ay]=points[i-1], [bx,by]=points[i];
      if (ay>by) { [ax,bx]=[bx,ax]; [ay,by]=[by,ay]; }
      const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
      const offset=dy ? radius*dx/len : 0;
      const half=dy ? radius*len/dy : 0;
      // A segment dilated by a disk is a capsule. At fixed y its
      // extremes lie on an end disk or on a parallel tangent segment.
      // Anchor the rows at -radius so the 40 m grid's horizontal
      // tangents fall on strip *boundaries* for both 2 m and 4 m.
      const first=Math.ceil(ay/step-.5),last=Math.floor((by+2*radius)/step-.5);
      for (let k=first;k<=last;k++) {
        const y=(k+.5)*step-radius;
        let left=Infinity,right=-Infinity;
        if (Math.abs(y-ay)<=radius) {
          const d=Math.sqrt(Math.max(0,r2-(y-ay)**2));
          left=ax-d; right=ax+d;
        }
        if (Math.abs(y-by)<=radius) {
          const d=Math.sqrt(Math.max(0,r2-(y-by)**2));
          left=Math.min(left,bx-d); right=Math.max(right,bx+d);
        }
        if (dy) {
          const middle=ax+(y-ay)*dx/dy;
          if (ay<=y-offset && y-offset<=by) left=middle-half;
          if (ay<=y+offset && y+offset<=by) right=middle+half;
        }
        if (left>=right) continue;
        const row=rows.get(k);
        if (row) insert(row,left,right);
        else rows.set(k,[left,right]);
      }
    }
    return rows;
  }

  function measureCorridor(lines, radius, step=2) {
    if (!(radius>0 && step>0 && Number.isFinite(radius) && Number.isFinite(step)))
      throw new RangeError("Expected a positive radius and scan spacing");
    const [a,b]=lines.map(line=>slices(line,radius,step));
    let intersection=0,total=0;
    for (const rows of [a,b]) for (const row of rows.values()) {
      for (let i=0;i<row.length;i+=2) total+=row[i+1]-row[i];
    }
    for (const [k,x] of a) {
      const y=b.get(k);
      if (!y) continue;
      let i=0,j=0;
      while (i<x.length && j<y.length) {
        intersection+=Math.max(0,Math.min(x[i+1],y[j+1])-Math.max(x[i],y[j]));
        if (x[i+1]<y[j+1]) i+=2;
        else j+=2;
      }
    }
    const union=Math.max(intersection,total-intersection)*step;
    intersection*=step;
    return {intersection,union,iou:union ? intersection/union : 0};
  }

  function draw(canvas,lines,radius,data,image) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w || !h) return;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(w*ratio);
    canvas.height=Math.round(h*ratio);
    const ctx=canvas.getContext("2d");
    ctx.scale(ratio,ratio);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for (const line of lines) for (const [x,y] of line) {
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    const scale=Math.min((w-48)/(x1-x0+2*radius),(h-104)/(y1-y0+2*radius));
    if (scale<=0) return;
    const tx=(w-(x0+x1)*scale)/2,ty=(h-(y0+y1)*scale)/2;
    const strokes=lines.map(line=>{
      const path=new Path2D();
      for (const [x,y] of line) path.lineTo(tx+x*scale,ty+y*scale);
      return path;
    });
    const colors=["#ffe2a0","#69f4e3","#ffffff"];
    ctx.fillStyle="#162129";ctx.fillRect(0,0,w,h);
    if (image?.naturalWidth) {
      ctx.globalAlpha=.48;
      ctx.drawImage(image,tx,ty,data.width*data.cell*scale,data.height*data.cell*scale);
      ctx.globalAlpha=1;
    }
    const overlap=document.createElement("canvas");
    overlap.width=canvas.width;overlap.height=canvas.height;
    const mask=overlap.getContext("2d");
    mask.scale(ratio,ratio);
    for (const g of [ctx,mask]) {
      g.lineCap=g.lineJoin="round";g.lineWidth=radius*2*scale;
    }
    mask.strokeStyle=colors[2];
    strokes.forEach((path,j)=>{
      ctx.strokeStyle=colors[j]+"80";ctx.stroke(path);
      if (j) mask.globalCompositeOperation="source-in";
      mask.stroke(path);
    });
    ctx.globalAlpha=.8;ctx.drawImage(overlap,0,0,w,h);ctx.globalAlpha=1;
    for (const pass of [0,1]) strokes.forEach((path,j)=>{
      ctx.lineWidth=pass ? 2 : 4;
      ctx.strokeStyle=pass ? colors[j] : "#19242b";
      ctx.setLineDash(j ? [] : [6,5]); ctx.stroke(path);
    });
    ctx.setLineDash([]);
    ctx.font="bold 12px Arial";ctx.textAlign="center";ctx.textBaseline="middle";
    const ends=[lines[0][0],lines[0].at(-1)];
    const near=Math.hypot(ends[0][0]-ends[1][0],ends[0][1]-ends[1][1])*scale<25;
    ends.forEach(([x,y],j)=>{
      const u=tx+x*scale,v=ty+y*scale;
      ctx.fillStyle=j?"#ffad71":"#69f4e3";ctx.strokeStyle="#182126";ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(u,v,near?3:11,0,Math.PI*2);ctx.fill();ctx.stroke();
      if (!near) {ctx.fillStyle="#162127";ctx.fillText(j?"B":"A",u,v+1);}
    });
    ctx.fillStyle="#111a21df";ctx.fillRect(0,0,w,36);ctx.fillRect(0,h-36,w,36);
    ctx.textAlign="left";ctx.font='12px "Microsoft YaHei",sans-serif';
    ["距离优先","缓坡优先","共享区"].forEach((text,j)=>{
      const x=14+j*Math.min(100,(w-16)/3);
      ctx.fillStyle=colors[j];ctx.fillRect(x,13,10,10);
      ctx.fillStyle="#f5f8fc";ctx.fillText(text,x+16,18);
    });
    const length=[1,2,5,10,20,50,100,200,500,1000,2000,5000,10000]
      .filter(n=>n*scale<=Math.min(112,w*.36)).pop()||1;
    ctx.fillStyle="#ffffff";
    const bar=length*scale;
    ctx.fillRect(14,h-14,bar,1);ctx.fillRect(14,h-20,1,6);ctx.fillRect(14+bar,h-20,1,7);
    ctx.fillText(length>=1000?length/1000+" km":length+" m",22+bar,h-18);
    ctx.textAlign="right";ctx.fillText(w<360?"投影距离   N ↑":"Mars EQC   /   投影距离      N ↑",w-14,h-18);
  }

  function renderCorridor({model,routes,data,radius,container,status,image}) {
    const lines=routes.map(route=>route.profile.map(({id})=>model.xy(id).map(v=>v*data.cell)));
    const result=measureCorridor(lines,radius),coarse=measureCorridor(lines,radius,4);
    const diff=Math.abs(result.iou-coarse.iou)*100;
    const area=n=>(n/1e6).toFixed(n<1e5?4:2)+" km²";
    status.textContent="离线估算 · 单侧 "+radius+" 投影米，走廊交并比 "+(100*result.iou).toFixed(1)+
      "%，共用面积 "+area(result.intersection)+"，并集 "+area(result.union)+
      "。扫描线间距 2 m，与 4 m 复算的交并比相差"+(diff<.01?"不足 0.01":" "+diff.toFixed(2))+" 个百分点。";
    let canvas=container.querySelector("canvas[data-corridor]");
    if (!canvas) {
      canvas=document.createElement("canvas");
      canvas.dataset.corridor="";canvas.style.cssText="display:block;width:100%;height:100%;border-radius:9px";
      canvas.setAttribute("role","img");
      container.replaceChildren(canvas);
      const observer=new ResizeObserver(()=>canvas.redraw());
      observer.observe(canvas);
    }
    canvas.setAttribute("aria-label","两条路线的缓冲区，白色表示共享区域。"+status.textContent);
    const base=image ?? (typeof photo==="undefined"?null:photo);
    canvas.redraw=()=>draw(canvas,lines,radius,data,base);
    canvas.redraw();
    return result;
  }
  if (typeof module!=="undefined") module.exports=measureCorridor;
  else window.renderCorridor=renderCorridor;
})();
