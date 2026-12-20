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

const spec = {"slug": "2022-04-03", "button": "Bend the blue translucent layers", "seconds": 15, "fragment": "// field: signed, bounded warp in source coordinates; phase is periodic.\nfloat val(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\nfloat mask(vec3 c){return smoothstep(.012,.29,max(c.b,c.g)-c.r);}\nvec3 scene(vec2 p,float a,vec2 g,float force){\n vec2 axis=vec2(cos(-0.52000),sin(-0.52000)), cross=vec2(-axis.y,axis.x);\n vec2 d=p-vec2(0.5600,0.5200);\n float u=dot(d,axis), v=dot(d,cross), r=length(d*vec2(1.,.90));\n float edge=smoothstep(.0,.072,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));\n float zone=1.-smoothstep(.0,.27,length(p-g));\n vec2 shift;\n shift=axis*(.39*sin(a+v*15.+.8*cos(u*18.))+.84*force*zone*zone)+cross*.37*cos(a+u*11.-v*7.);\n vec3 c=tex(p), warped=tex(p+shift*0.02200*edge*(1.));\n return mix(c,warped, max(mask(c),mask(warped)));\n}\nfloat marks(vec3 c){return mask(c);}\n", "aspect": 1.0, "kind": "visual-replica", "still": "still.jpg", "texture": "data:image/jpeg;base64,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"};
artworkBundles.set(spec.slug,{...spec,mount:mountReplica});
})();
