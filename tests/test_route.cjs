const assert = require("node:assert/strict");
const fs = require("node:fs");
const makeModel = require("../docs/atlas/route.js");
const source = fs.readFileSync(__dirname+"/../docs/atlas/grid.js","utf8");
const terrain=JSON.parse(source.slice(source.indexOf("{"),source.lastIndexOf("}")+1));
const model=makeModel(terrain);
for(const [a,b,c,d] of [[552,352,363,237],[580,375,388,284],[531,386,337,255],[485,333,366,254],[488,346,385,291],[600,418,305,219]]) {
  const start=model.index(a,b), end=model.index(c,d);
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
    assert(path.max<=12);
    assert.equal(path.profile[0].id,start);
    assert.equal(path.profile.at(-1).id,end);
    assert(path.profile.every(p=>model.valid(p.id)));
  }
  console.log([a,b,c,d], paths.map(p=>[p.distance,p.climb,p.max,p.exposure].map(Math.round)));
}
function synthetic(heights) {
  return makeModel({...terrain,width:3,height:3,heights:Buffer.from(new Int16Array(heights).buffer).toString("base64")});
}
const u=terrain.nodata;
assert.equal(synthetic([0,u,u,u,0,u,u,u,0]).route(0,8,15,0),null);
assert.equal(synthetic([0,0,0,30,30,30,0,0,0]).route(0,8,15,0),null);
assert.equal(model.route(-1,0,12,0),null);
assert.equal(model.route(0,0,12,0),null);
