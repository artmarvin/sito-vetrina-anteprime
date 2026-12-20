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

const spec = {"slug": "2021-12-08", "button": "Disturb the red and ivory beads", "seconds": 12, "fragment": "// ring: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.08,.38,val(c));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(0.00000),sin(0.00000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.4600,0.5200);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n vec2 radial=d/max(.08,r); shift=radial*(.47*sin(17.*r-a)+.23*sin(2.*a+r*9.)) + force*zone*zone*(radial*.65+axis*.37);\n vec3 c=tex(p), warped=tex(p+shift*0.03600*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
