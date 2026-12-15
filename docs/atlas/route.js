/* All distances are on a 3,396,190 m sphere, with grid coordinates at cell centres. */
function makeModel(data) {
  const {width:w, height:h, cell, degree, west, north, nodata} = data;
  const bytes = Uint8Array.from(atob(data.heights), c => c.charCodeAt(0));
  const z = new Int16Array(bytes.buffer);
  const valid = i => Number.isInteger(i) && i >= 0 && i < z.length && z[i] !== nodata;
  const index = (x,y) => x>=0 && x<w && y>=0 && y<h ? Math.floor(y)*w+Math.floor(x) : -1;
  const xy = i => [i%w+.5,Math.floor(i/w)+.5];
  const lonlat = i => {
    const [x,y] = xy(i);
    return [(west+x*cell)/degree,(north-y*cell)/degree];
  };
  const cos = y => Math.cos((north-y*cell)/degree*Math.PI/180);
  const rowScale = Array.from({length:h},(_,y)=>cell*cos(y+.5));
  const diagonal = Array.from({length:h-1},(_,y)=>Math.hypot((rowScale[y]+rowScale[y+1])/2,cell));
  const minCell = Math.min(...rowScale);
  const steps = [[0,-1],[1,0],[0,1],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]];
  const slope = new Float32Array(z.length).fill(NaN);
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const i=y*w+x;
    if(valid(i)&&valid(i-1)&&valid(i+1)&&valid(i-w)&&valid(i+w)) {
      const gx=(z[i+1]-z[i-1])/(2*rowScale[y]);
      const gy=(z[i+w]-z[i-w])/(2*cell);
      slope[i]=Math.atan(Math.hypot(gx,gy))*180/Math.PI;
    }
  }
  function length(a,b) {
    const y1=Math.floor(a/w), y2=Math.floor(b/w);
    return Math.hypot((a%w-b%w)*(rowScale[y1]+rowScale[y2])/2,(y1-y2)*cell);
  }
  function metrics(ids) {
    let distance=0, climb=0, max=0, exposure=0;
    const profile=ids.map((id,k)=>{
      const prev=ids[k-1]??id;
      const d=length(prev,id), dh=z[id]-z[prev];
      const grade=d ? Math.atan(Math.abs(dh)/d)*180/Math.PI : 0;
      distance+=d;
      climb+=Math.max(0,dh);
      max=Math.max(max,grade);
      exposure+=grade>=5 ? d : 0;
      return {id,distance,grade,elevation:z[id]};
    });
    return {distance,climb,max,exposure,profile};
  }
  function route(start,goal,limit,penalty) {
    return search(start,goal,limit,penalty,false);
  }
  // Minimax Dijkstra: the cost of a path is its steepest edge. Extending a path
  // cannot lower that value, so the goal's first settled cost is the exact cap.
  function minimumLimit(start,goal) {
    return search(start,goal,Infinity,0,true);
  }
  function search(start,goal,limit,penalty,minimax) {
    if (!valid(start)||!valid(goal)||start===goal) return null;
    const cost=new Float64Array(z.length).fill(Infinity);
    const prev=minimax?null:new Int32Array(z.length).fill(-1);
    const heap=[], level=[];
    const gx=goal%w,gy=Math.floor(goal/w);
    function queue(i,g) {
      const f=minimax?g:g+Math.hypot((i%w-gx)*minCell,(Math.floor(i/w)-gy)*cell);
      let k=heap.length;
      while(k>0) {
        const parent=(k-1)>>1;
        if(heap[parent].f<=f) break;
        heap[k]=heap[parent];
        k=parent;
      }
      heap[k]={i,g,f};
    }
    function pop() {
      const first=heap[0], end=heap.pop();
      if(heap.length) {
        let k=0;
        while(2*k+1<heap.length) {
          let child=2*k+1;
          if(child+1<heap.length && heap[child+1].f<heap[child].f) child++;
          if(heap[child].f>=end.f) break;
          heap[k]=heap[child];
          k=child;
        }
        heap[k]=end;
      }
      return first;
    }
    cost[start]=0;
    queue(start,0);
    while(heap.length || level.length) {
      // In minimax mode all cells reached without raising the current cap
      // have equal, settled priority. Flood those before another heap pop.
      const {i,g}=level.length?level.pop():pop();
      if(g>cost[i]) continue;
      if(i===goal) {
        if(minimax) return g;
        const ids=[];
        for(let j=i;j!==-1;j=prev[j]) ids.push(j);
        return metrics(ids.reverse());
      }
      const x=i%w,y=Math.floor(i/w);
      for(const [dx,dy] of steps) {
        const j=index(x+dx,y+dy);
        if(!valid(j)||cost[j]<=g) continue;
        if(dx && dy && (!valid(i+dx)||!valid(i+dy*w))) continue;
        const d=!dx?cell:!dy?rowScale[y]:diagonal[dy<0?y-1:y];
        const grade=Math.atan(Math.abs(z[j]-z[i])/d)*180/Math.PI;
        if(grade>limit) continue;
        const candidate=minimax?Math.max(g,grade):g+d*(1+penalty*(grade/10)**2);
        if(candidate+(minimax?0:1e-8)<cost[j]) {
          cost[j]=candidate;
          if(prev) prev[j]=i;
          if(minimax && candidate===g) level.push({i:j,g});
          else queue(j,candidate);
        }
      }
    }
    return null;
  }
  return {z,w,h,slope,valid,xy,index,lonlat,route,minimumLimit,cos,length,metrics};
}
if(typeof module!=="undefined") module.exports=makeModel;
