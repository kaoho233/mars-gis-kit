/* Mars EQC X and northing in kilometres, z relative to -2500 m.
   Mesh vertices are cell centres. Missing cells are never filled. */
function reliefMesh(m,cell){
  const vertices=new Float32Array(m.w*m.h*5),faces=[];
  for(let i=0;i<m.z.length;i++){
    if(!m.valid(i)) continue;
    const [x,y]=m.xy(i),j=i+m.w;
    vertices.set([(x-m.w/2)*cell/1000,(m.h/2-y)*cell/1000,(m.z[i]+2500)/1000,x/m.w,y/m.h],5*i);
    if(x+1>=m.w||y+1>=m.h) continue;
    if(m.valid(i+1)&&m.valid(j)&&m.valid(j+1)){
      faces.push(i,j,i+1,i+1,j,j+1);
    }
  }
  return {vertices,indices:new Uint32Array(faces)};
}

function createRelief(canvas,mesh,photo) {
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl) throw Error("WebGL 2");
  const program=gl.createProgram();
  function shader(type,source){
    const obj=gl.createShader(type);
    gl.shaderSource(obj,source);gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(obj));
    gl.attachShader(program,obj);gl.deleteShader(obj);
  }
  shader(gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec3 pos;
    layout(location=1) in vec2 tex;
    uniform vec3 focus, side, up, forward;
    uniform vec4 camera;
    out vec2 uv;
    out vec3 ground;
    out float depth;
    void main(){
      uv=tex;
      ground=pos;
      vec3 offset=(pos-focus)*vec3(1.,1.,camera.z);
      depth=camera.w+dot(offset,forward);
      gl_Position=vec4(dot(offset,side)*camera.x,dot(offset,up)*camera.y,depth*1.0004-0.04,depth);
    }`);
  shader(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform sampler2D orbital;
    uniform float contours;
    in vec2 uv;
    in vec3 ground;
    in float depth;
    out vec4 frag;
    void main(){
      vec3 n=normalize(cross(dFdx(ground),dFdy(ground)));
      if(n.z<0.) n=-n;
      n=normalize(n*vec3(2.9,2.9,1.));
      float light=max(0.,dot(n,normalize(vec3(-0.64,0.55,0.52))));
      vec3 base=texture(orbital,uv).rgb;
      vec3 color=base*(0.58+0.83*light)+vec3(0.045,0.021,0.017);
      float band=ground.z*20.;
      float width=max(0.002,fwidth(band));
      float line=1.-smoothstep(0.,width,abs(fract(band+.5)-.5));
      color=mix(color,vec3(1.,.81,.45),line*contours*.68*smoothstep(.002,.018,width));
      color=mix(color,vec3(.60,.43,.35),smoothstep(8.,36.,depth)*.33);
      frag=vec4(color,1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffers=[];
  function buffer(target,data){
    const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);
  }
  buffer(gl.ARRAY_BUFFER,mesh.vertices);
  buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);gl.enableVertexAttribArray(1);
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.enable(gl.DEPTH_TEST);
  const uniform=name=>gl.getUniformLocation(program,name);
  return {
    draw({focus,side,up,forward,lens,mult,range,contours}){
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      for(const [key,v] of Object.entries({focus,side,up,forward})) gl.uniform3fv(uniform(key),v);
      gl.uniform4f(uniform("camera"),lens*canvas.height/canvas.width,lens,mult,range);
      gl.uniform1f(uniform("contours"),Number(contours));
      gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_INT,0);
    },
    dispose(){
      for(const b of buffers) gl.deleteBuffer(b);
      gl.deleteTexture(tex);gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  };
}
if(typeof module!=="undefined") module.exports=reliefMesh;
