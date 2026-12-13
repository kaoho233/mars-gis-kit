/* GeoScene web adapter. All service and graphics coordinates are Mars EQC metres. */
let sdkPromise;
function loadSdk() {
  if(sdkPromise) return sdkPromise;
  const {sdk}=window.atlasConfig;
  sdkPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    const css=document.createElement("link");
    css.rel="stylesheet";css.href=sdk+"geoscene/themes/dark/main.css";
    script.src=sdk;
    script.onerror=()=>reject(new Error("SDK 请求失败"));
    script.onload=()=>window.require([
      "geoscene/Map","geoscene/views/MapView","geoscene/layers/GraphicsLayer",
      "geoscene/Graphic","geoscene/geometry/Polyline","geoscene/geometry/SpatialReference",
      "geoscene/geometry/Extent","geoscene/geometry/geometryEngine","geoscene/layers/MediaLayer",
      "geoscene/layers/support/ImageElement","geoscene/layers/support/ExtentAndRotationGeoreference",
      "geoscene/layers/MapImageLayer"
    ],(...modules)=>resolve(modules),reject);
    document.head.append(css,script);
  }).catch(error=>{
    sdkPromise=undefined;
    throw error;
  });
  return sdkPromise;
}
async function openScene(model,routes,data,status,container) {
  let closed=false, view;
  const alarm=setTimeout(()=>{
    status.textContent="加载较慢，请检查网络或使用离线推演。";
  },18000);
  window.clearScene=()=>{
    closed=true;clearTimeout(alarm);
    if(view) {view.destroy();view=null;}
  };
  try {
    const [Map,MapView,GraphicsLayer,Graphic,Polyline,SR,Extent,engine,MediaLayer,
           ImageElement,Georef,MapImageLayer]=await loadSdk();
    if(closed) return;
    const spatialReference=new SR({wkt:data.wkt});
    const extent=new Extent({xmin:data.west,ymax:data.north,xmax:data.west+model.w*data.cell,
                             ymin:data.north-model.h*data.cell,spatialReference});
    const image=new ImageElement({image:new URL("atlas/jezero.jpg",location.href).href,
      georeference:new Georef({extent})});
    const photoLayer=new MediaLayer({source:[image],spatialReference,title:"Jezero CTX"});
    const geometry=routes.map(route=>new Polyline({spatialReference,paths:[route.profile.map(sample=>{
      const [x,y]=model.xy(sample.id);
      return [data.west+x*data.cell,data.north-y*data.cell];
    })]}));
    const overlays=new GraphicsLayer();
    const layers=[photoLayer];
    let server;
    if(window.atlasConfig.mapServer) {
      server=new MapImageLayer({url:window.atlasConfig.mapServer,opacity:.55});
      layers.push(server);
    }
    layers.push(overlays);
    const map=new Map({layers});
    const bounds=geometry[0].extent.union(geometry[1].extent);
    const frame=new Extent({xmin:bounds.xmin-540,ymin:bounds.ymin-540,
      xmax:bounds.xmax+540,ymax:bounds.ymax+540,spatialReference});
    view=new MapView({map,container,spatialReference,extent:frame.expand(1.25),
                      constraints:{snapToZoom:false,rotationEnabled:false}});
    await view.when();
    if(closed) return;
    await photoLayer.load();
    if(closed) return;
    if(server) await server.load();
    if(closed) return;
    clearTimeout(alarm);
    const control=document.getElementById("radius");
    const update=()=>{
      overlays.removeAll();
      const radius=Number(control.value);
      const areas=geometry.map(g=>engine.buffer(g,radius,"meters"));
      const common=engine.intersect(areas[0],areas[1]);
      if(!common) throw new Error("走廊交集计算失败");
      const intersection=Math.abs(engine.planarArea(common,"square-meters"));
      const union=Math.abs(engine.planarArea(engine.union(areas),"square-meters"));
      for(const [j,geom] of geometry.entries()) {
        const color=["#ffe2a0","#69f4e3"][j];
        overlays.add(new Graphic({geometry:areas[j],symbol:{type:"simple-fill",color:color+"55",outline:null}}));
        overlays.add(new Graphic({geometry:geom,symbol:{type:"simple-line",color,width:2.5}}));
      }
      overlays.add(new Graphic({geometry:common,symbol:{type:"simple-fill",color:[248,248,255,.44],outline:null}}));
      status.textContent="两条路线各向外缓冲 "+radius+" 投影米，走廊交并比 "+(100*intersection/union).toFixed(1)+
        "%，共用面积 "+(intersection/1e6).toFixed(2)+" km²。按投影平面计算。"+(server?"已连接 GeoScene Server。":"已加载本地 CTX。");
    };
    control.onchange=update;
    update();
  } catch(error) {
    clearTimeout(alarm);
    if(closed) return;
    status.textContent="GeoScene 图层或分析加载失败。可切换“离线估算”，或检查服务地址、网络和 WebGL 支持。";
    console.error(error);
  }
}
