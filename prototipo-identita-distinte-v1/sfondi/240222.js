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

const spec = {"slug": "240222", "button": "Bend the red tendrils", "seconds": 13, "fragment": "// field: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.01,.32,c.r-max(c.b*.62,c.g));}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(-0.60000),sin(-0.60000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.5600,0.2700);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n shift=axis*(.39*sin(a+v*15.+.8*cos(u*18.))+.84*force*zone*zone)+cross*.37*cos(a+u*11.-v*7.);\n vec3 c=tex(p), warped=tex(p+shift*0.02800*edge*(1.-smoothstep(.46,.79,p.y)));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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X0al6F+XXJh1LMBY84AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//2Q=="};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
