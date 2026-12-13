const assert=require("node:assert/strict");
const {encode,decode}=require("../docs/atlas/experiment.js");
const model={valid:i=>i>0&&i<659490&&i!==33};
for (const mode of ["elev","image","slope"]) for (const selection of [0,1]) {
  for (const overlays of [[],["lines","mask"],["footprint","lines","geology","mask"]]) {
    const trial={endpoints:[313832,211293],limit:0,weight:12,budget:255,target:800,selection,mode,overlays};
    assert.deepEqual(decode(encode(trial),model),trial);
  }
}
for(const v of ["","1,2,3,4,1,2,0","#j1=1,2,5,4,0,1,2,3",
  ...["1,1,3,4,0,1,1","1,2,26,4,0,1,1","1,33,5,4,0,1,1","1,999999,3,4,0,1,0",
  "1,2,5,0,0,1,0","1,2,5,4,2,0,0","1,2,5,4,1,3,0","1,2,5,4,0,1,16",
  "1,2,5,4,0,0,-1","1,2,3.2,4,0,0,0","1,2,3,4,0,0,<b>"].map(s=>"#j1="+s+",300,1000")]) {
  assert.equal(decode(v,model),null);
}
console.log("Experiment snapshots and invalid fragments verified.");
