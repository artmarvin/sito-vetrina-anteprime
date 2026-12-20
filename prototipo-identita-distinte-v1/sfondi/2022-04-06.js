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

const spec = {"slug": "2022-04-06", "button": "Shift the turquoise panes", "seconds": 13, "fragment": "// perspective: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.012,.29,max(c.b,c.g)-c.r);}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(-0.51000),sin(-0.51000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.5300,0.4800);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n float par=smoothstep(-.40,.38,v); shift=axis*((.21+.53*par)*sin(a+v*8.)+.82*force*zone*zone)+cross*.24*cos(a+r*11.);\n vec3 c=tex(p), warped=tex(p+shift*0.03300*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
