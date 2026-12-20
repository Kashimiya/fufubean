// A short, user-triggered hardcore break. The avatar, Joe, USAO and the
// Sausage Fattener are the studio's own bead sprites. No sampled audio.
(() => {
  "use strict";
  const beat = 60 / 180;
  const strikes = [0,1,2,3,3.5,4,5,5.5,6,6.5,7].map(n=>n*beat);
  const last = strikes.at(-1);
  const intro = .35;
  const clamp = (n,a,b)=>Math.max(a,Math.min(b,n));
  const {sin,cos,PI,exp,tanh} = Math;

  // Synthesize the pitch drop, distorted midrange, bright click and sub together.
  // A single sample timeline keeps the rolls in time even if rendering stalls.
  function makeBreak(rate) {
    const pcm=new Float32Array(Math.ceil(rate*(intro+last+.72)));
    const tones=[49,49,49,55,52,49,49,49,55,58.27,49];
    let seed=17;
    strikes.forEach((at,i)=>{
      const start=Math.round((intro+at)*rate);
      const tail=i===strikes.length-1;
      const length=tail ? .65 : Math.min(.31,strikes[i+1]-at-.008);
      const base=tones[i], drive=tail ? 6.8 : 5.3;
      let phase=0, prev=0, filtered=0;
      for(let j=0;j<length*rate;j++) {
        const t=j/rate;
        const freq=base+1280*exp(-t*510)+195*exp(-t*52)+23*exp(-t*16);
        phase+=2*PI*freq/rate;
        seed=(1664525*seed+1013904223)>>>0;
        const noise=(seed/2147483648-1);
        const body=sin(phase+.38*sin(phase*2.01))+.38*sin(phase*3+.9)+.18*sin(phase*5.01);
        const crunch=tanh(drive*body);
        const snap=(.64*noise+.5*sin(phase*5.58))*exp(-t*106);
        // DC blocker followed by a short release on every hit.
        filtered=crunch-prev+filtered*exp(-2*PI*35/rate);
        prev=crunch;
        const tone=.58*filtered+.35*sin(phase)+snap+.08*noise*exp(-t*25);
        const gate=Math.min(1,t/.001,(length-t)/.028);
        pcm[start+j]=.45*gate*tanh(tone*1.75)*exp(-t*(tail ? 3.9 : 3.2));
      }
    });
    return pcm;
  }

  // Some embedded browsers expose an audio element without Web Audio.
  function wavClip() {
    const rate=44100, pcm=makeBreak(rate);
    const data=new DataView(new ArrayBuffer(44+pcm.length*2));
    const label=(pos,s)=>[...s].forEach((c,i)=>data.setUint8(pos+i,c.charCodeAt(0)));
    label(0,"RIFF"); label(8,"WAVEfmt "); label(36,"data");
    data.setUint32(4,data.byteLength-8,true);
    data.setUint32(16,16,true); data.setUint16(20,1,true); data.setUint16(22,1,true);
    data.setUint32(24,rate,true); data.setUint32(28,rate*2,true);
    data.setUint16(32,2,true); data.setUint16(34,16,true);
    data.setUint32(40,pcm.length*2,true);
    pcm.forEach((sample,i)=>data.setInt16(44+i*2,Math.round(sample*32767),true));
    return new Audio(URL.createObjectURL(new Blob([data],{type:"audio/wav"})));
  }

  function sprite(record) {
    const image=new Image();
    image.src=record.thumb;
    return image.decode().then(()=>{
      const tile=document.createElement("canvas");
      tile.width=image.width+4; tile.height=image.height+4;
      const c=tile.getContext("2d");
      for(const [dx,dy] of [[1,2],[3,2],[2,1],[2,3]]) c.drawImage(image,dx,dy);
      c.globalCompositeOperation="source-in";
      c.fillStyle="#fff"; c.fillRect(0,0,tile.width,tile.height);
      c.globalCompositeOperation="source-over"; c.drawImage(image,2,2);
      return tile;
    });
  }

  window.mountDrop = function({$,current,read,write}) {
    const get=prefix=>current.find(r=>r.id.startsWith(prefix));
    const records=["joe-fight-portrait-60-","sausage-fattener-","usao-pink-rabbit-"].map(get);
    const button=$("mascot"), avatar=button.querySelector("img");
    const setting=$("sound-setting"), favicon=document.querySelector('link[rel="icon"][type="image/svg+xml"]');
    const normal=avatar.getAttribute("src");
    if(!records.every(Boolean)) {
      setting.parentElement.hidden=true;
      button.disabled=true;
      return;
    }
    const images=Promise.all(records.map(sprite));
    const stage=document.createElement("canvas");
    stage.id="impact"; stage.hidden=true; stage.setAttribute("aria-hidden","true");
    document.body.append(stage);
    const ctx=stage.getContext("2d");
    const motion=()=>document.documentElement.dataset.motion==="on";
    let sound=read("drop-sound",true)!==false;
    let audio, track, clip, source, scheduled, raf, dwell, started, running=false, generation=0;
    let stamps,origin,center,width,height,scale,pieces,flashes,shakes;
    let hover=false;
    const random=(lo,hi)=>lo+(hi-lo)*Math.random();
    const colors=["#6beeff","#fff","#ffdc56","#ff548d","#d699ff"];
    const swap=active=>{
      button.classList.toggle("showtime",active);
      const path=active?records[0].thumb:normal;
      if(avatar.getAttribute("src")===path) return;
      avatar.src=path;
      if(favicon) {
        favicon.type=active?"image/png":"image/svg+xml";
        favicon.href=path;
      }
    };

    function silence() {
      if(source) { source.stop(); source.disconnect(); source=null; }
      clip?.pause();
    }
    function stop() {
      clearTimeout(dwell);
      generation++;
      running=false;
      cancelAnimationFrame(raf);
      silence();
      shakes?.forEach(a=>a.cancel());
      stage.hidden=true;
      stage.width=stage.height=1;
      button.classList.remove("silent");
      swap(hover);
    }
    setting.setAttribute("aria-checked",sound);
    setting.onclick=()=>{
      sound=!sound;
      write("drop-sound",sound);
      setting.setAttribute("aria-checked",sound);
      if(!sound) silence();
    };

    function triggerAudio(clicked) {
      const Context=window.AudioContext || window.webkitAudioContext;
      if(!sound || (!clicked && !navigator.userActivation?.hasBeenActive)) return;
      try {
        if(!Context) {
          clip ||= wavClip();
          clip.currentTime=0;
          clip.play().catch(()=>{ if(!clicked && running) button.classList.add("silent"); });
          return;
        }
        if(!audio || audio.state==="closed") {
          audio=new Context({latencyHint:"interactive"});
          const pcm=makeBreak(audio.sampleRate);
          track=audio.createBuffer(1,pcm.length,audio.sampleRate);
          track.getChannelData(0).set(pcm);
        }
        if(audio.state!=="running") audio.resume().catch(()=>{});
        source=audio.createBufferSource();
        source.buffer=track; source.connect(audio.destination);
        scheduled=audio.currentTime+.022;
        source.start(scheduled);
      } catch { silence(); }
    }
    function setup(){
      width=innerWidth; height=innerHeight;
      const dpr=Math.min(devicePixelRatio||1,1.75);
      stage.width=Math.round(width*dpr); stage.height=Math.round(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.imageSmoothingEnabled=false;
      const bounds=button.getBoundingClientRect();
      origin={x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2};
      center={x:width*.5,y:Math.min(height*.42,410)};
      scale=clamp(Math.min(width*.36,height*.24),85,218);
      pieces=[]; flashes=[]; shakes=[];
      stage.hidden=false;
    }

    function strike(index,at) {
      const final=at===last;
      const strength=final?1.55:index<4?1:.78;
      const sign=index%2 ? -1 : 1;
      flashes.push({at,strength});
      const count=(width>700?9:6)+(final?10:0);
      for(let i=0;i<count;i++){
        const a=(i+random(-.34,.34))*2*PI/count;
        const dx=cos(a),dy=sin(a);
        const size=scale*random(.24,.54);
        pieces.push({
          at,x:center.x+dx*scale*.28,y:center.y+dy*scale*.25,
          vx:dx*random(.29,.8)*Math.min(width,1600)*strength,
          vy:dy*random(.42,1)*height-height*.36,
          spin:random(-8,8),size,angle:random(-.4,.4),
          sprite:stamps[1+(index+i)%2],life:random(.68,1.3)
        });
      }
      if(!Element.prototype.animate) return;
      shakes.forEach(animation=>animation.cancel());
      const hit=width<640?4.5:7;
      const frames=[[0,0],[1,1],[-.88,-.7],[.52,.35],[-.28,-.22],[0,0]].map(([x,y])=>({
        transform:"translate("+x*hit*strength*sign+"px,"+y*hit*strength+"px)"
      }));
      shakes=[...document.querySelectorAll(".banner > *, .works, .tabs, .tools, .credit-line")].map(el=>
        el.animate(frames,{duration:final?265:145,easing:"ease-out"}));
    }

    function stamp(pic,x,y,h,rotation) {
      const w=h*pic.width/pic.height;
      ctx.save();
      ctx.translate(x,y); ctx.rotate(rotation);
      ctx.drawImage(pic,-w/2,-h/2,w,h);
      ctx.restore();
    }
    function wave(t,{at,strength}) {
      const k=(t-at)/.38;
      if(k<0 || k>=1) return;
      const r=scale*(.41+1.12*(1-(1-k)**3))*strength;
      ctx.save();ctx.translate(center.x,center.y);
      ctx.globalAlpha=(1-k)**2;
      ctx.lineWidth=Math.max(2,scale*.06*(1-k));
      ctx.strokeStyle="#fff";
      ctx.beginPath(); ctx.arc(0,0,r,0,2*PI);ctx.stroke();
      for(let i=0;i<22;i++) {
        const a=2*PI*i/22, len=r*(1.2+.22*sin(i*13));
        ctx.fillStyle=colors[i%5];
        ctx.beginPath();
        ctx.moveTo(r*cos(a-.04),r*sin(a-.04));
        ctx.lineTo(len*cos(a),len*sin(a));
        ctx.lineTo(r*cos(a+.04),r*sin(a+.04));
        ctx.fill();
      }
      ctx.restore();
    }

    function play(now) {
      if(!running) return;
      const t=(source && audio.state==="running" ? audio.currentTime-scheduled-(audio.outputLatency||0) :
        clip && !clip.paused && clip.currentTime>0 ? clip.currentTime : (now-started)/1000)-intro;
      if(t>last+1.35 || !motion()) { stop(); return; }
      while(flashes.length<strikes.length && t>=strikes[flashes.length]) strike(flashes.length,strikes[flashes.length]);
      ctx.clearRect(0,0,width,height);
      flashes.forEach(f=>wave(t,f));
      for(const p of pieces) {
        const age=t-p.at;
        if(age<0 || age>p.life) continue;
        const x=p.x+p.vx*age, y=p.y+p.vy*age+height*age*age;
        if(x < -p.size || x>width+p.size || y>height+p.size) continue;
        ctx.globalAlpha=Math.min(1,(p.life-age)*6);
        stamp(p.sprite,x,y,p.size,p.angle+p.spin*age);
      }
      ctx.globalAlpha=1;
      const enter=clamp(1+t/intro,0,1);
      const exit=clamp((t-last-.25)/.48,0,1);
      const f=enter*enter;
      const x=origin.x+(center.x-origin.x)*f;
      const impact=flashes.at(-1);
      const dt=impact?Math.max(0,t-impact.at):0;
      const pump=impact ? impact.strength*exp(-dt*11) : 0;
      const size=(40+(scale-40)*f)*(1+.48*pump)*(1-.25*exit);
      const y=origin.y+(center.y-origin.y)*f-sin(enter*PI)*scale*.25+exit*exit*height;
      const tilt=(1-f)*-.5+sin(45*t)*pump*.17+exit*2;
      if(pump>.1) {
        for(const d of [-1,1]) {
          ctx.globalAlpha=pump*.52;
          stamp(stamps[0],x+d*pump*scale*.21,y,size,tilt);
        }
      }
      ctx.globalAlpha=1;
      stamp(stamps[0],x,y,size,tilt);
      raf=requestAnimationFrame(play);
    }
    async function start(clicked) {
      stop();
      if(document.hidden || document.querySelector("dialog[open]")) return;
      swap(true);
      if(!motion() && !clicked) return;
      const id=generation;
      running=true;
      triggerAudio(clicked);
      if(!clicked && sound && !clip && (!source || audio.state!=="running")) button.classList.add("silent");
      try { stamps=await images; } catch { stop(); return; }
      if(id!==generation) return;
      if(!motion()) { dwell=setTimeout(stop,Math.ceil((intro+last+.72)*1000)); return; }
      setup();
      started=performance.now();
      raf=requestAnimationFrame(play);
    }
    button.addEventListener("pointerenter",e=>{
      if(e.pointerType!=="mouse") return;
      hover=true;
      if(!running) { swap(true); dwell=setTimeout(()=>start(false),200); }
    });
    button.addEventListener("pointerleave",e=>{
      if(e.pointerType!=="mouse") return;
      hover=false;
      if(!running) { clearTimeout(dwell); swap(false); }
    });
    button.addEventListener("click",()=>start(true));
    document.addEventListener("keydown",e=>{ if(e.key==="Escape" && running) stop(); });
    document.addEventListener("visibilitychange",()=>{ if(document.hidden) { hover=false; stop(); } });
    window.addEventListener("pagehide",stop);
    window.addEventListener("resize",()=>{ if(running) stop(); });
    document.querySelectorAll("dialog").forEach(el=>el.addEventListener("beforetoggle",()=>{if(running) stop();}));
  };
})();
