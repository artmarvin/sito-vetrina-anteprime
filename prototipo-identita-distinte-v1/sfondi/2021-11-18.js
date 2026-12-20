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

const spec = {"slug": "2021-11-18", "button": "Shift the dark bevel highlights", "seconds": 14, "fragment": "// perspective: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.08,.38,val(c));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(-0.90000),sin(-0.90000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.5000,0.5300);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n float par=smoothstep(-.40,.38,v); shift=axis*((.21+.53*par)*sin(a+v*8.)+.82*force*zone*zone)+cross*.24*cos(a+r*11.);\n vec3 c=tex(p), warped=tex(p+shift*0.02000*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 0.5625, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
