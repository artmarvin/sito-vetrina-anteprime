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

const spec = {"slug": "eyeception-04", "button": "Fold the eyelid shadows", "seconds": 14, "fragment": "// pleat: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.08,.38,val(c));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(-0.45000),sin(-0.45000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.4300,0.5300);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n shift=cross*(.46*sin(v*19.+a)*cos(u*5.)+.88*force*zone*zone)+axis*.24*sin(2.*a+u*13.);\n vec3 c=tex(p), warped=tex(p+shift*0.01700*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 0.5625, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
