const assert=require("node:assert/strict");
const fs=require("node:fs");
const measure=require("../docs/atlas/corridor.js");

const near=(actual,expected,epsilon)=>{
  assert(Math.abs(actual-expected)<epsilon,actual+" differs from "+expected);
};
const horizontal=[[-1000,0],[1000,0]],vertical=[[0,-1000],[0,1000]];
const r=100;
const capsule=2*r*2000+Math.PI*r*r;

// Two perpendicular strokes share a 2r by 2r square. Verify that the
// round caps are included and the intersection contributes only once.
const cross=measure([horizontal,vertical],r);
near(cross.intersection,4*r*r,1e-6);
near(cross.union,2*capsule-4*r*r,21);
assert.equal(measure([horizontal,[[0,300],[0,1000]]],r).iou,0);

for (const end of [[1000,500],[-500,1000],[-500,-1000],[0,2000],[2000,0]]) {
  const line=[[0,0],end],reverse=[end,[0,0],end,end];
  const same=measure([line,reverse],r);
  near(same.iou,1,1e-10);
  near(same.union,2*r*Math.hypot(...end)+Math.PI*r*r,11);
}

// An 800 m square loop has a square hole. A vertical line through the
// centre cuts the ring in two disconnected squares.
const ring=[[-400,-400],[400,-400],[400,400],[-400,400],[-400,-400]];
const loop=measure([ring,vertical],r);
near(loop.intersection,8*r*r,1e-6);
near(loop.union,800**2+4*800*r+Math.PI*r*r-(800-2*r)**2+capsule-8*r*r,21);
assert.throws(()=>measure([horizontal,vertical],r,0),RangeError);

// Reference input is the exact Mars EQC export (northing increases up).
const example=JSON.parse(fs.readFileSync(__dirname+"/../docs/examples/jezero_routes.json","utf8"));
const origins=example.features[0].geometry.paths[0][0];
const lines=example.features.map(f=>f.geometry.paths[0].map(([x,y])=>[x-origins[0],origins[1]-y]));
// Independent vector reference from Shapely: build each LineString
// buffer(radius, 128), then divide intersection.area by union.area.
for (const [radius,percent,area] of [
  [50,6.55812201,118949.258],
  [100,15.70384301,527878.136],
  [250,32.57460861,2435948.797],
  [500,54.98761923,7280726.587]
]) {
  const result=measure(lines,radius);
  near(result.iou*100,percent,.001);
  near(result.intersection/area,1,.0002);
  // 100 and 250 m also agree at display precision with the GeoScene
  // geometryEngine runs. Step comparisons are empirical, not bounds.
  for (const step of [1,4]) {
    const ref=measure(lines,radius,step);
    near(result.iou,ref.iou,.0001);
    near(result.intersection/ref.intersection,1,.001);
  }
  console.log(radius+" m",(result.iou*100).toFixed(4)+"%",result.intersection.toFixed(2)+" m²");
}
