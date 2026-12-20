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

const spec = {"slug": "2022-03-25", "button": "Fold the draped red planes", "seconds": 13, "fragment": "// pleat: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.01,.32,c.r-max(c.b*.62,c.g));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(-0.63000),sin(-0.63000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.5000,0.6500);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n shift=cross*(.46*sin(v*19.+a)*cos(u*5.)+.88*force*zone*zone)+axis*.24*sin(2.*a+u*13.);\n vec3 c=tex(p), warped=tex(p+shift*0.02500*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
