const assert = require("node:assert/strict");
const fs = require("node:fs");
const makeModel = require("../docs/atlas/route.js");
const source = fs.readFileSync(__dirname+"/../docs/atlas/grid.js","utf8");
const terrain=JSON.parse(source.slice(source.indexOf("{"),source.lastIndexOf("}")+1));
const model=makeModel(terrain);

// Certify a minimax result without using the model's edge or search routines.
// A flood must reach the target through edges <= cap, and fail with edges < cap.
function reachable({z,w,h},start,end,cap,strict) {
  const {north,cell,degree,nodata}=terrain;
  const east=Array.from({length:h},(_,y)=>
    cell*Math.cos((north-(y+.5)*cell)/degree*Math.PI/180));
  const diagonal=east.slice(1).map((d,y)=>Math.hypot((east[y]+d)/2,cell));
  const queue=new Int32Array(z.length), seen=new Uint8Array(z.length);
  let count=1;
  queue[0]=start;
  seen[start]=1;
  for(let pos=0;pos<count;pos++) {
    const from=queue[pos], row=Math.floor(from/w), col=from%w;
    for(let y=Math.max(0,row-1);y<=Math.min(h-1,row+1);y++) {
      for(let x=Math.max(0,col-1);x<=Math.min(w-1,col+1);x++) {
        const to=y*w+x;
        if(seen[to]||z[to]===nodata) continue;
        let distance=cell;
        if(y===row) distance=east[row];
        else if(x!==col) {
          if(z[y*w+col]===nodata||z[row*w+x]===nodata) continue;
          distance=diagonal[Math.min(row,y)];
        }
        const angle=Math.atan(Math.abs(z[to]-z[from])/distance)*180/Math.PI;
        if(strict?angle>=cap:angle>cap) continue;
        if(to===end) return true;
        queue[count++]=to;
        seen[to]=1;
      }
    }
  }
  return false;
}

function checkMinimum(grid,start,end) {
  const cap=grid.minimumLimit(start,end);
  assert(Number.isFinite(cap)&&cap>=0&&cap<90);
  assert(reachable(grid,start,end,cap,false));
  assert(!reachable(grid,start,end,cap,true));
  return cap;
}

for(const [a,b,c,d] of [[552,352,363,237],[580,375,388,284],[531,386,337,255],[485,333,366,254],[488,346,385,291],[600,418,305,219]]) {
  const start=model.index(a,b), end=model.index(c,d);
  const minimum=checkMinimum(model,start,end);
  const paths=[0,5].map(p=>model.route(start,end,12,p));
  assert(paths.every(Boolean));
  assert(paths[0].distance <= paths[1].distance+.001);
  if(a===552) {
    const expected=JSON.parse(fs.readFileSync(__dirname+"/../docs/examples/jezero_routes.json","utf8"));
    paths.forEach((route,j)=>{
      const actual=route.profile.map(p=>{
        const [x,y]=model.xy(p.id);
        return [terrain.west+x*terrain.cell,terrain.north-y*terrain.cell];
      });
      assert.deepEqual(actual,expected.features[j].geometry.paths[0]);
      assert(Math.abs(route.distance-expected.features[j].attributes.dist_m)<1e-5);
    });
  }
  for(const path of paths) {
    assert(path.max>=minimum);
    assert(path.max<=12);
    assert.equal(path.profile[0].id,start);
    assert.equal(path.profile.at(-1).id,end);
    assert(path.profile.every(p=>model.valid(p.id)));
  }
  console.log([a,b,c,d], "minimum",minimum, paths.map(p=>[p.distance,p.climb,p.max,p.exposure].map(Math.round)));
}
function synthetic(heights) {
  return makeModel({...terrain,width:3,height:3,heights:Buffer.from(new Int16Array(heights).buffer).toString("base64")});
}
const u=terrain.nodata;
const isolated=synthetic([0,u,u,u,0,u,u,u,0]);
assert.equal(isolated.route(0,8,15,0),null);
assert.equal(isolated.minimumLimit(0,8),null);
const ridge=synthetic([0,0,0,30,30,30,0,0,0]);
assert.equal(ridge.route(0,8,15,0),null);
const ridgeCap=checkMinimum(ridge,0,8);
assert(ridgeCap>25);
assert.equal(ridge.minimumLimit(8,0),ridgeCap);
assert.equal(ridge.route(0,8,ridgeCap,0).max,ridgeCap);
assert.equal(ridge.route(0,8,ridgeCap-1e-8,0),null);
// A diagonal with a missing flank cannot shortcut a climb, even if both ends are level.
const detour=synthetic([0,u,u,4,0,u,u,u,u]);
assert.equal(checkMinimum(detour,0,4),Math.atan(4/detour.length(3,4))*180/Math.PI);
assert.equal(checkMinimum(synthetic([0,40,0,0,40,0,0,0,0]),0,2),0);
for(const bad of [-1,9,1,0,.5,null,undefined,NaN,"4"]) {
  assert.equal(detour.minimumLimit(0,bad),null);
  assert.equal(detour.minimumLimit(bad,0),null);
}
assert.equal(model.route(-1,0,12,0),null);
assert.equal(model.route(0,0,12,0),null);
