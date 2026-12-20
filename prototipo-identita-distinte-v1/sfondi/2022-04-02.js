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

const spec = {"slug": "2022-04-02", "button": "Bend the red translucent mass", "seconds": 14, "fragment": "// field: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.01,.32,c.r-max(c.b*.62,c.g));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(-0.37000),sin(-0.37000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.4800,0.5000);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n shift=axis*(.39*sin(a+v*15.+.8*cos(u*18.))+.84*force*zone*zone)+cross*.37*cos(a+u*11.-v*7.);\n vec3 c=tex(p), warped=tex(p+shift*0.02300*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
