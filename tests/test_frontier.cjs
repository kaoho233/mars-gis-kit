const assert=require("node:assert/strict");
const fs=require("node:fs");
const route=require("../docs/atlas/route.js");
const budget=require("../docs/atlas/frontier.js");
const relief=require("../docs/atlas/relief.js");
const src=fs.readFileSync(__dirname+"/../docs/atlas/grid.js","utf8");
const grid=JSON.parse(src.slice(src.indexOf("{"),src.lastIndexOf("}")+1));
const m=route(grid);
const mesh=relief(m,grid.cell);
assert(mesh.indices.length>900000);
for(const i of mesh.indices) assert(m.valid(i));
for(const [x,y,u,v] of [[552,352,363,237],[485,333,366,254],[600,418,305,219]]){
  const a=m.index(x,y),b=m.index(u,v);
  const direct=m.route(a,b,12,0);
  let last=Infinity;
  for(const cap of x===552?[0,100,200,300,500]:[300]){
    const result=budget(m,a,b,12,cap);
    assert(!result.exhausted);
    const r=result.route;
    assert(r.distance<=direct.distance+cap+1e-6&&r.max<=12);
    assert(r.exposure<=last+1e-7);
    last=r.exposure;
    assert.equal(r.profile[0].id,a);assert.equal(r.profile.at(-1).id,b);
    if(x===552&&cap===300){
      assert.equal(r.exposure,80);
      assert(Math.abs(r.distance-9442.96482)<1e-4);
    }
    for(const {id,elevation} of r.profile){
      assert(Math.abs(mesh.vertices[5*id+2]*1000-2500-elevation)<.001);
      assert(Math.abs(mesh.vertices[5*id+3]*m.w-m.xy(id)[0])<.0001);
    }
    console.log(x,cap,r.distance,r.exposure);
  }
}
function model(z){
  return route({...grid,width:3,height:3,heights:Buffer.from(new Int16Array(z).buffer).toString("base64")});
}
// Enumerate every simple path on small grids, without using the solver's graph or heap.
function enumerate(m,i,ids,d,e,all){
  if(i===8){all.push([d,e]);return;}
  const x=i%3,y=Math.floor(i/3);
  for(let j=0;j<9;j++){
    const u=j%3,v=Math.floor(j/3);
    if(ids.has(j)||!m.valid(j)||Math.abs(x-u)>1||Math.abs(y-v)>1) continue;
    if(!m.valid(y*3+u)||!m.valid(v*3+x)) continue;
    const len=m.length(i,j),s=Math.atan2(Math.abs(m.z[i]-m.z[j]),len)*180/Math.PI;
    if(s>12) continue;
    ids.add(j);enumerate(m,j,ids,d+len,e+(s>=5?len:0),all);ids.delete(j);
  }
}
let seed=41;
for(let n=0;n<64;n++){
  const z=Array.from({length:9},()=>((seed=seed*16807%2147483647)%16));
  if(n%3===0) z[1+n%7]=grid.nodata;
  const small=model(z),all=[];
  enumerate(small,0,new Set([0]),0,0,all);
  for(const cap of [0,15,40,120]){
    const result=budget(small,0,8,12,cap);
    if(!all.length){assert.equal(result,null);continue;}
    const maximum=Math.min(...all.map(p=>p[0]))+cap+1e-7;
    const expected=Math.min(...all.filter(p=>p[0]<=maximum).map(p=>p[1]));
    assert(Math.abs(result.route.exposure-expected)<1e-6);
    assert(result.route.distance<=maximum);
  }
}
const tiny=model(Array(9).fill(0));
assert(budget(tiny,0,8,12,0,0).exhausted);
assert.equal(budget(tiny,0,8,12,-1),null);
assert.equal(budget(tiny,0,0,12,300),null);
assert.equal(relief(model([0,0,0,0,grid.nodata,0,0,0,0]),40).indices.length,0);
console.log("Validated mesh, three presets and 256 exhaustive comparisons.");
