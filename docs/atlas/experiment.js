/* Compact, versioned experiment snapshots. Decode only data from the grid. */
const experiments = (() => {
  const layers = ["footprint","lines","geology","mask"];
  const modes = ["image","elev","slope"];
  function encode({endpoints,limit,weight,selection,mode,overlays,budget=300,target=1000}) {
    const mask=layers.reduce((v,name,i)=>overlays.includes(name)?v|(1<<i):v,0);
    return "#j1="+[...endpoints,limit,weight,selection,modes.indexOf(mode),mask,budget,target].join(",");
  }
  function decode(hash,model) {
    if(!/^#j1=\d{1,6}(,\d{1,6}){8}$/.test(hash)) return null;
    const [a,b,limit,weight,selection,mode,mask,budget,target]=hash.slice(4).split(",").map(Number);
    if(a===b||!model.valid(a)||!model.valid(b)||limit>25||weight<1||weight>12||
      selection>1||!modes[mode]||mask>15) return null;
    return {endpoints:[a,b],limit,weight,selection,mode:modes[mode],budget,target,
      overlays:layers.filter((_,i)=>mask&(1<<i))};
  }
  return {encode,decode};
})();
if(typeof module!=="undefined") module.exports=experiments;
