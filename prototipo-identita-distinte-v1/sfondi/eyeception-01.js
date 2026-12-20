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

const spec = {"slug": "eyeception-01", "button": "Twist the silver iris ridges", "seconds": 11, "fragment": "// orbit: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.08,.38,val(c));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(0.00000),sin(0.00000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.4900,0.4900);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n vec2 tang=vec2(-d.y,d.x); vec2 delta=p-g; shift=tang*(.78*sin(a+r*13.)) + (zone*zone*force)*(vec2(-delta.y,delta.x)*4.3+axis*.40);\n vec3 c=tex(p), warped=tex(p+shift*0.05200*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 0.5633802816901409, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
