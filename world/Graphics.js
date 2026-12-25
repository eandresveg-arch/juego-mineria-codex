import * as T from "../vendor/three/build/three.module.min.js";

// Position is local on vehicles and world-relative on the identity terrain tiles.
function surfaceShader(m,key,code,token="map_fragment"){
  m.customProgramCacheKey=()=>key;
  m.onBeforeCompile=s=>{
    const v="varying vec3 mineralP, mineralN;\n";
    s.vertexShader=v+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n mineralP=position; mineralN=normal;");
    s.fragmentShader=v+s.fragmentShader.replace("#include <"+token+">",code);
  };
}
export function desert(m){
  surfaceShader(m,"strata",`
    vec3 p=mineralP;
    vec3 w=pow(abs(normalize(mineralN)),vec3(4.));
    w/=max(dot(w,vec3(1.)),.001);
    mat2 turn=mat2(.8,.6,-.6,.8);
    vec2 uv0=turn*p.xz;
    float broad=texture2D(map,uv0*.0027).r-.51;
    float mid=texture2D(map,p.xz*.011+vec2(broad*.11)).r-.51;
    vec3 uvw=p*.057+vec3(mid*.12);
    vec3 grit=texture2D(map,uvw.zy).rgb*w.x+texture2D(map,uvw.xy).rgb*w.z+texture2D(map,uvw.xz).rgb*w.y;
    float dip=p.y*.84+p.x*.056-p.z*.023+mid*4.+broad*8.;
    float bed=sin(dip)+.4*sin(dip*3.6);
    float slope=1.-smoothstep(.56,.99,abs(mineralN.y));
    vec3 stain=mix(vec3(.89,.86,.83),vec3(1.11,.93,.76),smoothstep(-.14,.16,broad+mid*.55));
    diffuseColor.rgb*=mix(vec3(.49),grit,.57)*stain*(1.+broad*.58+mid*.51+slope*(.16*bed-.17));
  `);
}
export function weatherMachine(obj){
  const done=new Set();
  obj.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [].concat(o.material)){
      if(!m?.isMeshStandardMaterial||done.has(m))continue;
      done.add(m);
      const glass=/Glass/i.test(m.name),metal=/Steel|Chrome|Iron|Metal|Silver|Brass/.test(m.name);
      if(!glass&&!metal&&!/Yellow|Tire|Rubber|Orange|Frame|Hose/.test(m.name))continue;
      m.roughness=glass?.12:/Chrome/.test(m.name)?.21:metal?.54:/Tire|Rubber/.test(m.name)?.89:.48;
      m.metalness=metal?.67:.035;
      surfaceShader(m,"wear"+glass+metal,`
        vec3 q=mineralP;
        vec3 wr=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
        float dust=(.5+.22*sin(dot(q,vec3(12.,18.,5.)))+.22*sin(q.z*32.+q.x*17.))*abs(mineralN.y);
        float scratches=smoothstep(.96,1.,sin(dot(q,vec3(44.,373.,28.))+sin(32.*q.z)))*(1.-smoothstep(.006,.03,length(fwidth(q))));
        outgoingLight*=1.-${glass?"0.":"(.31*dust+.16*scratches)"};
        outgoingLight+=vec3(.19,.134,.08)*dust*${glass?".01":".11"};
        vec3 sky=mix(vec3(.085,.062,.046),vec3(.38,.53,.72),smoothstep(-.13,.26,wr.y));
        outgoingLight+=sky*(.1+rim)*${glass?".78":metal?".3":".085"}*(cameraPosition.y<0.?.28:1.);
        #include <opaque_fragment>
      `,"opaque_fragment");
    }
  });
}
const clock={value:0};
export function water(m){
  m.onBeforeCompile=s=>{
    s.uniforms.cgTime=clock;
    s.fragmentShader="uniform float cgTime;\n"+s.fragmentShader.replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      vec3 pt=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      float wave=sin(length(mod(pt.xz,1.)-.5)*53.-cgTime*2.2);
      normal=normalize(normal+mat3(viewMatrix)*vec3(wave*.026,0.,sin(pt.z*31.+cgTime)*.019));
    `).replace("#include <opaque_fragment>",`
      float fres=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
      outgoingLight+=vec3(.14,.17,.19)*fres;
      #include <opaque_fragment>
    `);
  };
}
export function presentation(renderer,scene,camera){
  const sun={value:new T.Vector3()},day={value:1};
  const cover={value:0},randomTexels=new Uint8Array(128*128);
  let seed=256;
  for(let i=0;i<randomTexels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    randomTexels[i]=seed>>>24;
  }
  const cloud=new T.DataTexture(randomTexels,128,128,T.RedFormat);
  cloud.wrapS=cloud.wrapT=T.RepeatWrapping;cloud.minFilter=cloud.magFilter=T.LinearFilter;cloud.needsUpdate=true;
  const sky=new T.Mesh(new T.SphereGeometry(1,40,16),new T.ShaderMaterial({
    uniforms:{sun,day,wind:clock,cloud:{value:cloud},cover},side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
    fragmentShader:`varying vec3 dir;uniform vec3 sun;uniform float day,wind,cover;uniform sampler2D cloud;
      void main(){
        vec3 d=normalize(dir);
        float a=max(0.,dot(d,sun));
        vec3 col=mix(vec3(.84,.79,.69),vec3(.075,.24,.52),smoothstep(-.06,.39,d.y));
        col+=vec3(1.,.8,.53)*(.5*pow(a,12.)+2.*pow(a,240.)+9.*smoothstep(.99989,.99996,a));
        if(d.y>.045){
          vec2 st=d.xz*.021/(d.y+.11)+vec2(.00029,.00008)*wind;
          vec2 warp=texture2D(cloud,st*1.8).rr*.006;
          float f=.48*texture2D(cloud,st+warp).r+.28*texture2D(cloud,st*2.32).r+
            .15*texture2D(cloud,st*5.08).r+.09*texture2D(cloud,st*11.46).r;
          float opacity=smoothstep(.48,.79,f+cover*.21)*smoothstep(.045,.2,d.y);
          col=mix(col,mix(vec3(1.27,1.22,1.16),vec3(.34,.39,.43),cover),opacity*.84);
        }
        float ridge=.046+.031*sin(8.*d.x+5.*d.z)+.016*sin(31.*d.z-12.*d.x+sin(24.*d.x))+
           .007*sin(113.*d.x+55.*d.z)+.004*sin(261.*d.z+213.*d.x)+.0018*sin(846.*d.x);
        col=mix(vec3(.48,.48,.51),col,smoothstep(ridge-.002,ridge+.002,d.y));
        gl_FragColor=vec4(mix(vec3(.004,.009,.022),col,day),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled=false;sky.renderOrder=12;scene.add(sky);
  // Sparse motes inside the headlamp. Depth testing stops them behind the walls.
  const seeds=new Float32Array(360*3);
  for(let i=0;i<seeds.length;i++)seeds[i]=((Math.sin(15+i*74.37)*6421)%1+1)%1;
  const motes=new T.BufferGeometry();
  motes.setAttribute("position",new T.BufferAttribute(seeds,3));
  const dust=new T.Points(motes,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:clock},
    vertexShader:`uniform float t;varying float alpha;
    void main(){
      float z=fract(position.z+t*.032);
      vec2 r=position.xy-.5;
      vec4 p=modelViewMatrix*vec4(r*(2.+z*9.)+.23*sin(t+position.yx*7.),-z*15.-.4,1.);
      alpha=.27*(1.-smoothstep(.21,.5,length(r)))*sin(z*3.14159);
      gl_PointSize=clamp(17./max(-p.z,.2),1.,4.);
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`varying float alpha;void main(){gl_FragColor=vec4(1.,.89,.72,alpha*(1.-smoothstep(.1,.5,length(gl_PointCoord-.5))));}`
  }));
  dust.frustumCulled=false;scene.add(dust);
  const size=new T.Vector2(),quad=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const u={beam:{value:0},origin:{value:new T.Vector3()},axis:{value:new T.Vector3()},slope:{value:new T.Vector2()},rgb:{value:null},depthTex:{value:null},px:{value:new T.Vector2()},clipRange:{value:new T.Vector2()}};
  quad.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:u,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 tc;uniform sampler2D rgb,depthTex;uniform vec2 px,clipRange,slope;
    uniform vec3 origin,axis;uniform float beam;
    float zAt(vec2 t){return clipRange.x*clipRange.y/(clipRange.y-texture2D(depthTex,t).r*(clipRange.y-clipRange.x));}
    void main(){
      vec3 c=texture2D(rgb,tc).rgb,blur=vec3(0.),halo=vec3(0.);
      float z=zAt(tc),ao=0.;
      for(int i=0;i<4;i++){
        vec2 d=px*vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.);
        blur+=texture2D(rgb,tc+d).rgb;
        vec3 l=texture2D(rgb,tc+d*3.).rgb;
        halo+=clamp(l-1.1,0.,3.);
        float dz=z-zAt(tc+d*5.);
        ao+=smoothstep(.04,.25,dz)*(1.-smoothstep(.32,1.7,dz));
      }
      blur*=.25;
      float edge=smoothstep(.06,.4,length(c-blur));
      c=mix(c,blur,.27*edge)*(1.-.075*ao)+.013*halo;
      // Integrate scattering only up to the opaque depth, in view space.
      if(beam>0.){
        vec3 ray=vec3((tc*2.-1.)*slope,-1.);
        float stepLen=min(z,28.)/8.;
        float f=0.;
        for(int i=0;i<8;i++){
          vec3 p=ray*((float(i)+.5)*stepLen)-origin;
          float along=dot(p,axis);
          float radius=length(p-axis*along);
          f+=smoothstep(.1,2.,along)*(1.-smoothstep(.08,.79,radius/max(.1,along)))/(1.+dot(p,p)*.08);
        }
        c+=vec3(.009,.008,.006)*f*stepLen;
      }
      gl_FragColor=vec4(c*vec3(1.017,1.,.986),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })));
  let target;
  renderer.info.autoReset=false;
  return {
    light(inside,k,source,dt,weather=0){
      cover.value=weather*.5;
      clock.value+=dt;
      sky.visible=!inside;day.value=k;
      sun.value.subVectors(source.position,source.target.position).normalize();
      renderer.toneMappingExposure=T.MathUtils.lerp(renderer.toneMappingExposure,inside?1.29:1.02,dt?1-Math.exp(-dt*3):1);
    },
    draw(profile,light){
      const lit=!sky.visible&&light.intensity>0&&profile!=="low";
      dust.visible=lit;
      u.beam.value=lit?1:0;
      if(lit){
        dust.position.copy(light.position);dust.lookAt(light.target.position);
        dust.rotateY(Math.PI);
        camera.updateMatrixWorld();
        u.origin.value.copy(light.position).applyMatrix4(camera.matrixWorldInverse);
        u.axis.value.subVectors(light.target.position,light.position).transformDirection(camera.matrixWorldInverse);
        u.slope.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
      }
      renderer.info.reset();
      if(!["high","ultra"].includes(profile)||!renderer.extensions.has("EXT_color_buffer_float")){
        if(target){target.dispose();target=null;u.rgb.value=u.depthTex.value=null;}
        renderer.render(scene,camera);return;
      }
      renderer.getDrawingBufferSize(size);
      if(!target||target.width!==size.x||target.height!==size.y){
        target?.dispose();
        target=new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(size.x,size.y)});
        u.rgb.value=target.texture;u.depthTex.value=target.depthTexture;
        u.px.value.set(1/size.x,1/size.y);
      }
      u.clipRange.value.set(camera.near,camera.far);
      renderer.setRenderTarget(target);
      try{renderer.render(scene,camera);}finally{renderer.setRenderTarget(null);}
      renderer.render(quad,ortho);
    }
  };
}
