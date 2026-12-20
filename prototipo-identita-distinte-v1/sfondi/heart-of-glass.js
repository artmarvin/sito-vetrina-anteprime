(() => {
function mountReplica(root, spec) {
  const area=root.querySelector('[data-art-area]'), still=root.querySelector('[data-art-still]');
  const pause=root.querySelector('[data-art-pause]'), stop=root.querySelector('[data-art-stop]');
  const center=root.querySelector('[data-art-gesture]'), status=root.querySelector('[data-art-status]');
  const rm=matchMedia('(prefers-reduced-motion: reduce)'), narrow=matchMedia('(max-width: 600px), (hover: none) and (pointer: coarse)');
  const listeners=new AbortController(), {signal}=listeners;
  const bind=(node,event,handler,options={})=>node.addEventListener(event,handler,{...options,signal});
  let engine=null, frame=0, start=0, pending=false, visible=false, destroyed=false, off=false, failed='', userPaused=false;
  let state='', samples=[], g=[.5,.5,0], tap=null, touch=null, lastTrail=0, prior=null, last=0;
  let t=0, n=0, fps=0, perfStart=0, perfFrames=0, epoch=0, previousSlot=-1, lastTouch=-Infinity;
  let layoutW, layoutH;
  const small=()=>narrow.matches;
  function mode(){return destroyed||off||rm.matches||narrow.matches||failed?'still': userPaused||document.hidden?'paused':visible?'playing':'waiting';}
  function ui(){
    const next=mode(), real=!!engine, staticOnly=next==='still'||!real;
    if(pause===document.activeElement && staticOnly || stop===document.activeElement && staticOnly || center===document.activeElement && staticOnly){status.tabIndex=-1; status.focus({preventScroll:true});}
    pause.hidden=stop.hidden=center.hidden=staticOnly;
   const help=root.querySelector('[data-art-help]');if(help)help.hidden=staticOnly;
    pause.textContent=next==='paused'?'Resume artwork':'Pause artwork';
    center.disabled=next!=='playing';
    const txt=next==='still'||!real?'Still image':next==='paused'?'Artwork paused':next==='waiting'?'Artwork outside view':'Interactive artwork';
    if(status.textContent!==txt)status.textContent=txt;
    state=next;
  }
  function cancel(){cancelAnimationFrame(frame);cancelAnimationFrame(start);frame=start=0; last=epoch=perfStart=perfFrames=0;previousSlot=-1;}
  function clear(){samples=[]; tap=touch=prior=null;lastTrail=0;}
  function release(){if(engine){const old=engine;engine=null;old.dispose();} clear();g=[.5,.5,0];}
  function fail(reason){failed=reason; reconcile();}
  function paint(){
    if(!engine)return;
    const ratio=spec.aspect, width=layoutW||area.clientWidth,height=layoutH||area.clientHeight;
    const w=Math.min(width,height*ratio),h=w/ratio;
    const dpr=Math.min(devicePixelRatio||1,small()?1.5:1.75,(small()?430:800)/Math.max(w,h));
    engine.paint(Math.max(1,Math.round(w*dpr)),Math.max(1,Math.round(h*dpr)),t/spec.seconds*Math.PI*2,g,samples);
  }
  function step(now){
    frame=0;
    if(mode()!=='playing'||!engine){reconcile();return;}
    const interval=1000/(small()?30:60);
    if(!epoch)epoch=now;
    const slot=Math.floor((now-epoch+interval*.18)/interval);
    if(slot>previousSlot){
      previousSlot=slot;
      const dt=last?Math.min(.10,(now-last)/1000):0;
      last=now; t=(t+dt)%spec.seconds;
      const active=tap && now-tap.at<=170;
      if(!active && tap){tap=null;prior=null;}
      if(!active)g[2]*=Math.exp(-dt*12.5);
      if(g[2]<.006)g[2]=0;
      samples=samples.filter(s=>now-s.at<240);
      for(const s of samples)s.alpha=.18*(1-Math.max(0,now-s.at)/240);
      try{paint();}catch(e){fail(String(e));return;}
      n++;
      if(!perfStart)perfStart=now;
      else {
        perfFrames++;
        if(now-perfStart>=5000){fps=perfFrames*1000/(now-perfStart); perfStart=now; perfFrames=0;
          }
      }
    }
    frame=requestAnimationFrame(step);
  }
  function reconcile(){
    if(destroyed)return;
    const next=mode();
    if(next!=='playing'){
      cancel(); clear();
      if(next==='still')release();
      else if(engine&&state==='playing')try{paint();}catch(e){failed=String(e); release();}
    } else if(!engine&&!pending&&!start){
      start=requestAnimationFrame(()=>{start=requestAnimationFrame(async()=>{
        start=0;
        if(mode()!=='playing')return;
        pending=true;
        try {
          await still.decode();
          if(mode()==='playing'){
            const surface=document.createElement('canvas'); surface.setAttribute('aria-hidden','true');
            surface.style.cssText=`width:min(100%,calc(var(--art-height) * ${spec.aspect}));aspect-ratio:${spec.aspect}`;
            const graphics=spec.fragment?gpu(surface,still,spec.fragment):diamonds(surface);
            const instance={paint:graphics,dispose(){graphics.dispose?.();surface.remove();}};
            bind(surface,'webglcontextlost',()=>{if(engine===instance)fail('WebGL context lost');},{once:true});
            area.append(surface);
            engine=instance;
            paint();
          }
        }catch(e){failed=String(e);release();}
        finally{pending=false;reconcile();}
      });});
    } else if(engine&&!frame)frame=requestAnimationFrame(step);
    ui();
  }
  function apply(x,y,now){
    const dw=layoutW||area.clientWidth,dh=layoutH||area.clientHeight;
    const w=Math.min(dw,dh*spec.aspect),h=w/spec.aspect;
    x=(x-(dw-w)/2)/w;y=(y-(dh-h)/2)/h;
    if(x<0||x>1||y<0||y>1||!(w&&h)){prior=tap=null;return;}
    // Copies of affected marks only, never accumulated while stationary.
    if(prior&&Math.hypot(x-prior[0],y-prior[1])<.009)return;
    g=[x,y,(x<.58?1:-1)*.92];
    if(now-lastTrail>=40){samples.push({x,y,v:g[2],at:now,alpha:.18});if(samples.length>6)samples.shift();lastTrail=now;}
    prior=[x,y];tap={at:now};
  }
  const point=e=>{const r=area.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  bind(area,'pointermove',e=>{
    if(e.pointerType==='mouse'&&state==='playing'&&engine&&!e.sourceCapabilities?.firesTouchEvents&&performance.now()-lastTouch>480)apply(...point(e),performance.now());
    else if(touch&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>10)touch=null;
  });
  bind(area,'pointerleave',()=>{prior=tap=touch=null;});
  bind(area,'pointerdown',e=>{if(state==='playing'&&engine&&e.pointerType!=='mouse'&&e.isPrimary){lastTouch=performance.now();touch={id:e.pointerId,x:e.clientX,y:e.clientY,at:lastTouch};}});
  bind(area,'pointercancel',()=>{touch=null;});
  bind(area,'pointerup',e=>{
    if(!touch||touch.id!==e.pointerId)return;
    if(performance.now()-touch.at<=360&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)<=10){prior=null;apply(...point(e),performance.now());}
    touch=null;
  });
  bind(center,'click',()=>{if(state==='playing'&&engine){prior=null;apply(area.clientWidth/2,area.clientHeight/2,performance.now());}});
  bind(pause,'click',()=>{userPaused=!userPaused;reconcile();});
  bind(stop,'click',()=>{off=true;reconcile();});
  bind(document,'visibilitychange',()=>{if(document.hidden&&(engine||pending||start))userPaused=true;reconcile();});
  bind(window,'pagehide',()=>{userPaused=true;reconcile();});
  bind(rm,'change',reconcile); bind(narrow,'change',reconcile);
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;reconcile();});io.observe(area);
  const ro=new ResizeObserver(([entry])=>{layoutW=entry.contentRect.width;layoutH=entry.contentRect.height;
    area.style.setProperty('--art-height',`${layoutH}px`);
    if(engine&&state!=='playing')try{paint();}catch(e){fail(String(e));}
  });ro.observe(area);
  center.textContent=spec.button;ui();
  return {
    pause(){userPaused=true;reconcile();},
    destroy(){destroyed=true;cancel();release();ro.disconnect();io.disconnect();listeners.abort();ui();},
    info(){return {state,renderedFrames:n,traceSamples:samples.length, fps, error:failed, initialized:!!engine, phase:t};}
  };
}

function gpu(canvas, image, body){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false});
  if(!gl)throw Error('WebGL unavailable');
  const vertex='attribute vec2 p; varying vec2 uv; void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.);}';
  const fragment=`#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec2 uv;
uniform sampler2D ref;
uniform float phase;
uniform vec3 gest;
uniform vec4 traces[6];
uniform int count;
float hash(vec2 p){return fract(sin(dot(mod(p,149.),vec2(127.1,311.7)))*43758.5453);}
vec3 tex(vec2 p){return texture2D(ref,clamp(p,vec2(.001),vec2(.999))).rgb;}
vec2 gesture(vec2 p,vec2 g,float force,float radius){
 vec2 d=(p-g)*vec2(1.,1.24); float r=length(d);
 float f=1.-smoothstep(.0,radius,r);
 return force*f*f*(vec2(-d.y,d.x)*.83+vec2(.093,-.055));
}
${body}
void main(){
 vec3 c=scene(uv,phase,gest.xy,gest.z);
 if(count>0){
  vec3 base=scene(uv,phase,vec2(.5),0.);
  for(int i=0;i<6;i++){
   if(i>=count)break;
   vec4 item=traces[i];
   if(distance(uv,item.xy)<.245){
    vec3 displaced=scene(uv,phase,item.xy,item.z);
    float mask=marks(displaced)*smoothstep(.045,.38,length(displaced-base));
    c=mix(c,displaced,item.w*mask);
   }
  }
 }
 gl_FragColor=vec4(c,1.);
}`;
  gl.getExtension('OES_standard_derivatives');
  const shader=(type,source)=>{
    const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1, 1,-1, -1,1, 1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  for(const name of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,name,gl.CLAMP_TO_EDGE);
  for(const name of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,name,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
  const time=gl.getUniformLocation(p,'phase'), gest=gl.getUniformLocation(p,'gest'), traces=gl.getUniformLocation(p,'traces[0]'), count=gl.getUniformLocation(p,'count');
  const data=new Float32Array(24);
  const draw=(w,h,phase,g,samples)=>{
    if(gl.isContextLost())throw Error('WebGL context lost');
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
    gl.uniform1f(time,phase);gl.uniform3f(gest,...g);gl.uniform1i(count,samples.length);
    if(samples.length){for(let i=0;i<samples.length;i++){const {x,y,v,alpha}=samples[i];data.set([x,y,v,alpha],i*4);}gl.uniform4fv(traces,data);}
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  };
  draw.dispose=()=>{gl.deleteTexture(tex);gl.deleteBuffer(quad);gl.deleteProgram(p); const ext=gl.getExtension('WEBGL_lose_context');if(ext&&!gl.isContextLost())ext.loseContext();};
  return draw;
}

function diamonds(canvas){
  const c=canvas.getContext('2d',{alpha:false});if(!c)throw Error('Canvas 2D unavailable');
  const rand=(n)=>{const a=Math.sin(n*127.1+31.7)*43758.5453;return a-Math.floor(a);};
  const stones=Array.from({length:16},(_,i)=>({x:rand(i)*1.25-.125,y:rand(i+16)*1.2-.1,r:.056+rand(i+33)*.15,k:rand(i+49)*6.283,edges:5+Math.floor(rand(i+66)*4),type:i%5}));
  const facet=['#9810b3','#9e02b8','#a915c7','#8706a7','#af1aca','#790795'];
  function poly(points,fill,stroke){c.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];if(i)c.lineTo(x,y);else c.moveTo(x,y);}c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.0019;c.stroke();}}
  function delta(x,y,g){const dx=x-g[0],dy=y-g[1],f=Math.max(0,1-Math.hypot(dx,dy)/.36);return g[2]*f*f*.26;}
  function jewel(s,x,y,a,shadow){
    const r=s.r*(.94+.08*Math.sin(a+s.k));
    const v=Array.from({length:s.edges},(_,i)=>{const q=s.k+.58*Math.sin(a+s.k*.37)+i*6.28318530718/s.edges, rr=r*(.84+.22*rand(i+s.k));return [x+rr*Math.cos(q),y+rr*Math.sin(q)];});
    if(shadow){poly(v,'#9b08b2','#e49eff');return;}
    if(s.type===0)poly(v.map(([vx,vy])=>[x+(vx-x)*1.31-r*.21,y+(vy-y)*1.38+r*.08]),'#d5badf');
    for(let i=0;i<v.length;i++)poly([[x-.21*r,y+.13*r],v[i],v[(i+1)%v.length]],facet[(i+s.type)%facet.length],'#e49eff');
  }
  return (w,h,a,g,samples)=>{
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    c.setTransform(w,0,0,h,0,0);c.fillStyle='#141423';c.fillRect(0,0,1,1);
    poly([[-.1,.58],[.56,.29],[1,.55],[1,1],[-.1,1]],'#17192a');
    for(const s of stones){
      const x=s.x+.064*Math.sin(a+s.k),y=s.y-.125*Math.abs(Math.sin(a+s.k));
      for(const v of samples){const d=delta(x,y,[v.x,v.y,v.v]);if(Math.abs(d)<.009)continue;c.globalAlpha=v.alpha;jewel(s,x+d,y-d*.54,a,true);}
      c.globalAlpha=1;const d=delta(x,y,g);jewel(s,x+d,y-d*.54,a,false);
    }
    const drift=.27*Math.sin(a+.86);
    poly([[-.15,.85+drift],[.35,.67+drift],[.57,.70+drift],[1.14,.91+drift],[1.1,1.07],[-.13,1.02]],'#08090f');
    poly([[.46+drift,-.13],[.64+drift,-.16],[1.13,.53],[1.11,.75]],'#07080e');
  };
}

const spec = {"slug": "heart-of-glass", "button": "Shift the cyan slivers", "seconds": 13, "fragment": "// shear: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.012,.29,max(c.b,c.g)-c.r);}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(0.00000),sin(0.00000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.5000,0.5200);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n float col=floor(u*16.); float z=hash(vec2(col,8.)); shift=cross*(.48*sin(a+z*8.)+.16*sin(2.*a+v*12.)+.90*zone*zone*force);\n vec3 c=tex(p), warped=tex(p+shift*0.02200*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
