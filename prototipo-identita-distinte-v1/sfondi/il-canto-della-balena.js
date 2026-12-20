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

const spec = {"slug": "il-canto-della-balena", "button": "Bend the silver waves below the moon", "seconds": 15, "fragment": "// ribbon: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.08,.38,val(c));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(0.00000),sin(0.00000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.4800,0.8300);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n shift=axis*(.43*sin(a+v*12.)+.80*force*zone*zone)+cross*(.26*sin(2.*a-u*8.+v*6.));\n vec3 c=tex(p), warped=tex(p+shift*0.03000*edge*(smoothstep(.66,.79,p.y)));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
