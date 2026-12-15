/* Resource constrained shortest path. Budget is relative to the distance optimum.
   Both passes use the original eight-neighbour graph and the same edge units. */
function budgetRoute(m,start,end,limit,extra,maxStates=900000) {
  if (!m.valid(start)||!m.valid(end)||start===end||!Number.isFinite(extra)||extra<0||
      !Number.isFinite(limit)||limit<0) return null;
  const {z,w,h}=m;
  const steps=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
  function visit(i,fn) {
    const x=i%w;
    for(const [dx,dy] of steps){
      const j=i+dx+w*dy;
      if(x+dx<0||x+dx>=w||!m.valid(j)) continue;
      if(dx&&dy&&(!m.valid(i+dx)||!m.valid(i+w*dy))) continue;
      const d=m.length(i,j),s=Math.atan(Math.abs(z[i]-z[j])/d)*180/Math.PI;
      if(s<=limit) fn(j,d,s>=5?d:0);
    }
  }
  const heap=[];
  const before=(a,b)=>a.f<b.f||(a.f===b.f&&a.d<b.d);
  function push(state){
    let i=heap.length;
    while(i>0){
      const j=(i-1)>>1;
      if(!before(state,heap[j])) break;
      heap[i]=heap[j];i=j;
    }
    heap[i]=state;
  }
  function pop(){
    const first=heap[0],last=heap.pop();
    if(heap.length){
      let i=0;
      while(2*i+1<heap.length){
        let j=2*i+1;
        if(j+1<heap.length&&before(heap[j+1],heap[j])) j++;
        if(!before(heap[j],last)) break;
        heap[i]=heap[j];i=j;
      }
      heap[i]=last;
    }
    return first;
  }
  const remain=new Float64Array(w*h).fill(Infinity);
  remain[end]=0;push({i:end,f:0,d:0});
  let ceiling=Infinity;
  while(heap.length){
    const {i,d}=pop();
    if(d>ceiling) break;
    if(d>remain[i]) continue;
    if(i===start) ceiling=d+extra+1e-7;
    visit(i,(j,len)=>{
      if(d+len<remain[j]&&d+len<=ceiling){
        remain[j]=d+len;push({i:j,f:0,d:d+len});
      }
    });
  }
  if(!Number.isFinite(ceiling)) return null;
  // The unconstrained exposure-to-go is consistent on the entire feasible
  // distance ball. Every suffix of a feasible path lies in that ball.
  heap.length=0;
  const floor=new Float64Array(w*h).fill(Infinity);
  floor[end]=0;push({i:end,f:0,d:0});
  while(heap.length){
    const {i,d}=pop();
    if(d>floor[i]) continue;
    visit(i,(j,len,risk)=>{
      if(remain[j]<=ceiling&&d+risk<floor[j]){
        floor[j]=d+risk;push({i:j,f:0,d:d+risk});
      }
    });
  }
  // On long crossings use a Lagrange lower bound for every suffix.
  // min(E + kD) - k * remainingBudget <= E for every feasible suffix.
  // Retain feasible supporting paths if the label limit is reached.
  let dual=null,k=0;
  let incumbent=null;
  function record(a){
    const ids=[];
    for(let p=a;p;p=p.prev) ids.push(p.i);
    const route=m.metrics(ids.reverse());
    if(!incumbent||route.exposure<incumbent.exposure||
        (route.exposure===incumbent.exposure&&route.distance<incumbent.distance)) incumbent=route;
  }
  if(remain[start]>10000 && extra>0){
    const next=new Int32Array(w*h);
    let feasible=m.route(start,end,limit,0),other=null;
    incumbent=feasible;
    k=1;
    for(let rep=0;rep<6;rep++){
      dual=new Float64Array(w*h).fill(Infinity);
      heap.length=0;dual[end]=0;push({i:end,d:0,f:0});
      while(heap.length){
        const {i,d}=pop();
        if(d>dual[i]) continue;
        visit(i,(j,len,e)=>{
          const value=d+e+k*len;
          if(remain[j]<=ceiling&&value<dual[j]){
            dual[j]=value;next[j]=i;
            push({i:j,d:value,f:0});
          }
        });
      }
      const ids=[start];
      while(ids.at(-1)!==end) ids.push(next[ids.at(-1)]);
      const r=m.metrics(ids);
      if(r.distance<=ceiling){
        feasible=r;
        if(r.exposure<incumbent.exposure) incumbent=r;
      }else other=r;
      const adjusted=other?(feasible.exposure-other.exposure)/(other.distance-feasible.distance):k/4;
      if(rep===5||adjusted<=0||Math.abs(adjusted-k)<1e-9) break;
      k=adjusted;
    }
  }
  // A settled prefix with no longer distance already has no greater exposure.
  heap.length=0;
  const best=new Float64Array(w*h).fill(Infinity);
  let generated=1,expanded=0;
  push({i:start,d:0,f:floor[start],e:0,prev:null});
  while(heap.length){
    const a=pop();
    if(best[a.i]<=a.d+1e-8) continue;
    if(a.i===end){
      const ids=[];
      for(let p=a;p;p=p.prev) ids.push(p.i);
      return {route:m.metrics(ids.reverse()),expanded,shortest:remain[start]};
    }
    best[a.i]=a.d;expanded++;
    if(generated>maxStates) return {route:incumbent,shortest:remain[start],exhausted:true,expanded};
    visit(a.i,(i,len,risk)=>{
      const d=a.d+len;
      if(dual&&a.e+risk+dual[i]-k*(ceiling-d)>incumbent.exposure+1e-6) return;
      if(d+remain[i]<=ceiling&&d+1e-8<best[i]){
        const next={i,d,f:a.e+risk+floor[i],e:a.e+risk,prev:a};
        if(i===end) record(next);
        push(next);generated++;
      }
    });
  }
  return incumbent?{route:incumbent,expanded,shortest:remain[start],exhausted:true}:null;
}
if(typeof module!=="undefined") module.exports=budgetRoute;
