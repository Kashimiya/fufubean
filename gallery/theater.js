// Small, silent plays made out of the studio's actual pattern sprites.
// Coordinates below are local to the cropped pixel art, never the printable chart.
(() => {
  "use strict";
  const {PI,round,floor,min,max,sin,cos,abs} = Math;
  const clamp = (x,a,b) => max(a,min(b,x));
  const ease = x => 1-(1-clamp(x,0,1))**3;
  const jump = (t,from,duration,height) => {
    const u = clamp((t-from)/duration,0,1);
    return 4*u*(1-u)*height;
  };
  const roles = {
    cat:"bouquet-cat-40-", marine:"djmax-marine-to-jealousy-32-", rance:"rance10-rance-front-32-",
    piyo:"djmax-cursor-piyo-", kaiju:"miku-kaiju-long-armed-monster-", doroc:"doroc-jaken-cheering-",
    clear:"djmax-thinking-clear-", play:"djmax-thinking-play-", fail:"djmax-thinking-fail-",
    shizuka:"rance10-shizuka-", diein:"djmax-die-in-diein-original-front-40-", sill:"rance10-sill-"
  };

  async function prepare(name,record) {
    const img = new Image();
    img.src = record.thumb;
    await img.decode();
    const make = () => {
      const c = document.createElement("canvas");
      c.width=record.width; c.height=record.height;
      return c.getContext("2d");
    };
    const base = make(), prop = make();
    base.drawImage(img,0,0);
    const move = (x,y,w,h) => {
      prop.drawImage(img,x,y,w,h,x,y,w,h);
      base.clearRect(x,y,w,h);
    };
    const is = (w,h) => record.width===w && record.height===h;
    let rig;
    if (name==="rance" && is(30,32)) {
      // Separate the hilt, guard and blade. Complete the gauntlet behind them.
      rig = name;
      move(0,13,7,6); move(0,19,10,3); move(0,22,8,10);
      base.fillStyle="#1b1213"; base.fillRect(7,18,3,11);
      base.fillStyle="#3fae7c"; base.fillRect(8,19,2,4);
      base.fillStyle="#1a6e3d"; base.fillRect(8,23,2,2);
      base.fillStyle="#0a4241"; base.fillRect(8,25,2,4);
    } else if(name==="marine" && is(31,31)) {
      rig = name;
      move(0,18,4,11); move(4,20,4,9); move(27,18,4,11); move(23,20,4,9);
    } else if(name==="cat" && is(30,34)) {
      rig = name;
      move(24,25,6,6); move(27,21,3,4);
    } else if(name==="play" && is(28,30)) {
      rig=name;
      move(0,16,6,6); move(22,16,6,6);
    } else if(name==="kaiju" && is(21,37)) {
      rig=name;
      move(0,13,6,15); move(15,13,6,15);
    } else if(name==="piyo" && is(11,12)) rig=name;
    return {name,record,rig,img:base.canvas,prop:prop.canvas};
  }

  window.mountTheatre = function({$,button,icon,openArt,current}) {
    const root = document.documentElement.dataset;
    const actors=$("actors"), ctx=actors.getContext("2d"), cast=$("featured");
    const talk=$("speech"), spots=$("hotspots");
    const scripts = [
      {parts:["cat","marine","rance"], label:"兰斯的应援剑"},
      {parts:["kaiju","piyo","doroc"], label:"谁动了我的黄豆"},
      {parts:["clear","play","fail"], label:"三人打歌会"},
      {parts:["shizuka","diein","sill"], label:"召唤六翼天使"}
    ];
    const sprites = {};
    let paint=()=>{}, ready=false, shown=true, active=true;
    let W=124, H=68, floorY, time=.5, since=0, previous=0, frame=0;
    let show=0, hovered=-1, sparkleStart=-10, once=false;
    let lineup=[];
    const dark = () => root.tone==="dark";
    const moving = () => root.motion==="on";

    // The outgoing landscape breaks into rows of tiny beads. Use the existing
    // ambient layer, leaving the search controls, type, and sprites untouched.
    function beadWipe() {
      const old = document.createElement("canvas");
      const {width:w,height:h}=$("landscape");
      old.width=w; old.height=h;
      const saved=old.getContext("2d");
      saved.drawImage($("landscape"),0,0);
      saved.drawImage($("ambient"),0,0);
      const grid=$("ambient").getContext("2d");
      const colors={
        sakura:["#ff9fc4","#ffddd5","#fff6a6"],
        soda:["#9ff0ff","#65e6ca","#f9fbbe"],
        orbit:["#ac9ffa","#ffbbe3","#fff0ae"],
        maple:["#ff996e","#ffd893","#d86273"]
      }[root.theme];
      const start=time, size=8;
      return () => {
        const elapsed=time-start;
        if(elapsed>.61 || !moving()) return null;
        for(let j=0;j<h;j+=size) for(let i=0;i<w;i+=size) {
          const delay=.29*(1-i/w)+.1*j/h+.026*sin(i*2.31+j*1.27);
          const t=clamp((elapsed-delay)/.18,0,1);
          if(t===1) continue;
          if(!t) { grid.drawImage(old,i,j,size,size,i,j,size,size); continue; }
          const inset=round(t*4), span=size-2*inset;
          if(span<1) continue;
          const x=i+inset, y=j+inset;
          grid.fillStyle=colors[(i+j*2)/size%3];
          grid.fillRect(x+1,y,span-2,span);
          grid.fillRect(x,y+1,span,span-2);
          if(span>=6) {
            grid.fillStyle="#fff";
            grid.fillRect(x+1,y+1,2,1);
            grid.fillStyle="#47345e80";
            grid.fillRect(i+3,j+3,2,2);
          }
        }
        return true;
      };
    }
    let transition = null;
    const box = (x,y,w,h,color) => {
      ctx.fillStyle=color;
      ctx.fillRect(round(x),round(y),w,h);
    };
    function glint(x,y,size,color) {
      if(size<1) return;
      box(x-size,y,size*2+1,1,color);
      box(x,y-size,1,size*2+1,color);
      if(size>1) box(x,y,1,1,"white");
    }
    function heart(x,y,s=1) {
      ctx.save();
      ctx.translate(round(x),round(y)); ctx.scale(s,s);
      const outline="#893462", pink="#fc6890", hi="#ffc7df";
      box(-4,-4,3,1,outline); box(1,-4,3,1,outline);
      box(-5,-3,10,4,outline); box(-4,1,8,1,outline); box(-3,2,6,1,outline); box(-2,3,4,1,outline); box(-1,4,2,1,outline);
      box(-4,-3,3,3,pink); box(1,-3,3,3,pink); box(-4,-2,8,2,pink);
      for(let i=0;i<4;i++) box(i-4,i,8-2*i,1,pink);
      box(-3,-2,2,1,hi); box(-3,-1,1,1,hi);
      ctx.restore();
    }
    function note(x,y,color) {
      box(x,y,1,6,color); box(x,y,4,2,color);
      box(x-2,y+5,3,2,color);box(x-1,y+4,2,1,color);
    }
    const bright=["#ff738c","#ffdd6f","#fff","#82fff2","#d698ff"];
    function glitter(x,y,t,r=13) {
      if(t<0 || t>1) return;
      for(let i=0;i<14;i++) {
        const a=i*PI/7, len=(.24+ease(t)*.76)*(r+i%4);
        const px=x+len*cos(a), py=y+len*sin(a)+t*t*8;
        if((i%3)===0) glint(px,py,round(2*(1-t)),bright[i%5]);
        else box(px,py,1,t>.7?1:2,bright[i%5]);
      }
    }
    function shadow(x,size) {
      box(x-size,floorY-1,size*2,2,"#35275633");
      box(x-size+3,floorY+1,size*2-6,1,"#3527562b");
    }
    function swingWing(layer, side, hingeX, hingeY, turn) {
      ctx.save();
      ctx.translate(hingeX,hingeY);
      ctx.rotate(turn*side);
      const w=floor(layer.width/2), x=side===1?layer.width-w:0;
      ctx.drawImage(layer,x,0,w,layer.height,x-hingeX,-hingeY,w,layer.height);
      ctx.restore();
    }
    function sword(t,actor,held,light) {
      if (held>.1) {
        box(3,16,6,4,"#1b1213"); box(2,16,4,3,"#1b1213");
        box(3,16,5,2,"#b9f1cc"); box(4,18,4,1,"#1a6e3d");
      }
      const waving = light ? sin(t*10)*.37 : 0;
      const angle=held*2.63+waving;
      const x=5-held*2, y=17-held*1.5;
      ctx.save(); ctx.translate(round(x),round(y)); ctx.rotate(angle);
      ctx.drawImage(actor.prop,-5,-17);
      if(light) {
        box(-2,5,3,7,"#ff63b6"); box(-1,5,1,8,"#fff4bd");
        box(-3,5,1,7,"#fff"); box(1,5,1,7,"#ffcbf3");
        box(-1,13,1,1,"white");
      }
      ctx.restore();
      const tipX=x-14*sin(angle), tipY=y+14*cos(angle);
      if(light) heart(tipX,tipY,.7);
      else if(held>.8) {
        glint(tipX,tipY,2+round(sin(t*8)),"#ffe461");
        glint(tipX+4,tipY-3,1,"white");
      } else if(t%2.7<.54) glint(4,23+t%2.7*10,1,"white");
    }
    function expression(rig, blink, excited) {
      if (rig==="rance" && blink) {
        for(const x of [14,21]) {
          box(x,13,1,3,"#ffe4d3"); box(x-1,14,3,1,"#281719");
        }
      }
      if (rig==="marine" && (blink || excited)) {
        for (const x of [12,17]) {
          box(x,12,2,2,"#ffe4d3");
          box(x,12,2,1,"#364a89");
          if(excited) { box(x-1,13,1,1,"#364a89");box(x+2,13,1,1,"#364a89"); }
        }
        if(excited) box(15,14,1,1,"#f47195");
      }
      if(rig==="cat" && (blink || excited)) {
        for (const x of [6,19]) {
          box(x,10,3,3,"#fff"); box(x,11,3,1,"#2c2c2c");
          if(excited) { box(x-1,12,1,1,"#2c2c2c"); box(x+3,12,1,1,"#2c2c2c"); }
        }
      }
      if(rig==="piyo" && blink) box(3,6,5,1,"#fae393");
      if(rig==="kaiju" && blink) { box(9,3,4,2,"#b2e694");box(9,4,1,1,"#343b1a");box(12,4,1,1,"#343b1a"); }
    }
    function actor(i,x,size,bounce=0,opts={}) {
      const a=lineup[i];
      if (!a) return;
      const {img,prop,rig}=a;
      const t=since;
      const scale=size/img.height, bw=img.width*scale;
      const react=hovered===i && moving();
      const dy=react ? 1.5+abs(sin(time*7))*2 : 0;
      const breath=sin(time*3.1+i*2.1)>.32?1:0;
      const px=round((x-bw/2)*2)/2;
      const py=round((floorY-size-bounce-dy)*2)/2;
      shadow(x,max(6,round(bw*.42-bounce*.08)));
      ctx.save(); ctx.translate(px,py); ctx.scale(scale,scale);
      if(rig==="marine" || rig==="play" || rig==="kaiju") {
        const wings=rig==="marine";
        const yy=wings?21:rig==="play"?18:13, xx=wings?8:rig==="play"?6:4;
        const turn=(opts.wave ? .48 : .13)*sin(time*(opts.wave?10:4.2)+i)+(wings?-.09:0);
        swingWing(prop,-1,xx,yy,turn);
        swingWing(prop,1,img.width-xx,yy,turn);
      }
      if(rig==="cat") {
        ctx.save();ctx.translate(24,29);ctx.rotate(.17*sin(time*4));ctx.drawImage(prop,-24,-29);ctx.restore();
      }
      // Upper and lower body move on whole source pixels. A one-row overlap
      // keeps the silhouettes connected throughout each breathing cycle.
      const joint=floor(img.height*.72);
      ctx.drawImage(img,0,joint-1,img.width,img.height-joint+1,0,joint-1,img.width,img.height-joint+1);
      ctx.translate(0,breath);
      ctx.drawImage(img,0,0,img.width,joint,0,0,img.width,joint);
      expression(rig,(time+.75*i)%3.75<.15,opts.cheer || react);
      if(rig==="rance") sword(t,a,opts.lift || 0,opts.light);
      ctx.restore();
      const hit=spots.children[i];
      if(hit){
        // Ignore small bobs, but let the target travel with a flying character.
        const top=round(floorY-size-max(0,bounce-3)-2);
        const key=[round(x),top,round(size),W,H].join();
        hit.hidden=false;
        if(hit.dataset.bounds!==key){
          hit.dataset.bounds=key;
          Object.assign(hit.style,{left:px/W*100+"%",top:top/H*100+"%",width:bw/W*100+"%",height:(size+3)/H*100+"%"});
        }
      }
      if(react) heart(x,py-5,.72);
      return py;
    }
    function say(x,y,words) {
      talk.hidden=false;
      if(talk.textContent!==words) talk.textContent=words;
      talk.style.left=clamp(x/W*100,21,78)+"%";
      talk.classList.toggle("right-line",x>W*.64);
      talk.style.setProperty("--y",clamp((y-4)/H*100,18,80)+"%");
    }

    // Episodes run for a few seconds, then leave a quiet, clickable tableau.
    function encore(t) {
      const cat=W*.133, marine=W*.418, home=W*.786;
      const entrance=1-ease(t/.95);
      const rance=home+entrance*(W+22-home);
      const lifted=ease((t-1.36)/.72)-ease((t-9.7)/.88);
      const cheering=t>5.45 && t<9.5;
      const beat=cheering?abs(sin((t-5.45)*5)):0;
      const tap=(t%.32)/.32;
      if(t<1) for(let i=0;i<4;i++) box(rance+14+i*3,floorY-2-i+(i%2),2,1,"#ffffed");
      const yc=actor(0,cat,23,1.8*beat,{cheer:cheering});
      const ym=actor(1,marine,34,2+sin(time*3)*1.25+jump(t,3.46,.56,4.5)+beat*3,{wave:cheering,cheer:t>3.75 && t<8});
      const yr=actor(2,rance,35,jump(t,.68,.38,3)+(t<.68?tap*(1-tap)*9:beat),{lift:lifted,light:cheering});
      if(t<1) note(marine+17,ym+1+sin(time*4),"#e35093");
      if(t>=1.03 && t<3.55) say(home,yr,"Marine，看我的剑！");
      if(t>=3.58 && t<5.62) say(marine,ym,"好棒的应援棒 ♪");
      if(t>=6.06 && t<8.35) say(home,yr,"这可是魔剑啊！");
      if(cheering) {
        for(let j=0;j<5;j++) {
          const y=(t*11+j*5)%25;
          note(marine-21+j*10+sin(y/6)*3,ym-y+2,bright[j]);
        }
        glitter(home-18,yr+3,t-5.45);
        glitter(marine,ym+16,t-8.6,19);
      }
      if(t>=8.5 && t<10.8) say(cat+2,yc,"再来一首喵！");
      if(t<8.4 || t>10.9) heart(cat+2,yc-7+sin(time*3.6));
      if(t>10) {
        note(marine+16,ym+1+sin(time*4),"#e35093");
        glint(home+16,yr+7,2,"#ffde6b");
      }
      glint(marine-17,ym+10,round(1.2+sin(time*4)),"white");
    }
    function snack(t) {
      const left=W*.175, right=W*.785;
      const fly=clamp((t-5.4)/1.2,0,1)-clamp((t-10.2)/.9,0,1);
      const x=W*.464+(left-W*.464)*fly;
      const h=jump(t,5.4,1.2,14)+jump(t,10.2,.9,12);
      const a=actor(0,left,35,jump(t,1,.6,3),{wave:t>5&&t<8});
      const b=actor(1,x,min(17,floorY-39),fly*34+h+jump(t,2.7,.72,9)+abs(sin(time*4))*1.6);
      const c=actor(2,right,33,jump(t,4,.58,5));
      if(t>1&&t<3) say(left,a,"这颗黄豆能吃吗？");
      else if(t>=3&&t<4.25) say(x,b,"啾？！");
      else if(t>=4.25&&t<6.2) say(right,c,"那是 PIYO 啦！");
      else if(t>=7&&t<9.8) say(right,c,"变成鸡冠了……");
      else if(t>11) heart(x,b-8+sin(time*3),1);
      glitter(left,a,t-6.5);
      if(t>6.6&&t<10) note(left+10,b+1+sin(time*4),"#ed5174");
    }
    function rhythm(t) {
      const beat=clamp((t-2.5)*2,0,1)-clamp((t-9)*2,0,1);
      const xs=[.157,.48,.807].map(x=>x*W);
      const y=[];
      for(let i=0;i<3;i++){
        const phase=((t+i*.21)%1.2)/1.2;
        y.push(actor(i,xs[i],i===1?34:31,beat*6*abs(sin((t+i*.11)*5.2)),{wave:!!beat}));
        if(beat && t>3) {
          if(phase<.56) note(xs[i]+sin(phase*6)*5,phase*max(12,y[i]-7)*1.6,bright[i]);
          else glitter(xs[i],y[i]-2,(phase-.56)*2.3,9);
        }
      }
      if(t>.5&&t<2.6) say(xs[1],y[1],"三、二、一，开打！");
      if(t>=9.3&&t<11.8) say(xs[1],y[1],"MAX COMBO ♪");
      if(t>11.9 || t<.5) for(let i=0;i<3;i++) note(xs[i]+5,y[i]-11+sin(time*4+i),bright[i]);
    }
    function spell(t) {
      const left=W*.16, right=W*.813, middle=W*.48;
      const cast=ease((t-3.8)/.58);
      const a=actor(0,left,34,jump(t,2.4,.8,4));
      const b=actor(2,right,33,jump(t,4.3,.68,5));
      if(t<4.4) {
        const distance=max(1,27*(1-clamp((t-1.7)/2.3,0,1)));
        for(let i=0;i<15;i++) {
          const theta=i*2*PI/15+t*3;
          const x=middle+distance*cos(theta), y=floorY-18+distance*sin(theta)*.6;
          box(x,y,2,2,bright[i%5]);
        }
      }
      if(t>.35&&t<2.8) say(left,a,"来只小天使吧！");
      if(t>=2.8&&t<4.15) say(right,b,"召唤！");
      if(cast>.1) {
        const c=actor(1,middle,38,cast*(3+sin(time*3))-(1-cast)*42);
        if(t>4.55&&t<6.83) say(middle,c,"……叫我？");
        if(t>6.83&&t<9.3) say(right,b,"翅膀好多！");
        if(t>9.5) heart(middle,c-6,.85);
        glitter(middle,c+9,t-4.12,21);
      } else spots.children[1].hidden=true;
    }
    const episodes=[encore,snack,rhythm,spell];
    function draw() {
      paint(time);
      if(transition && !transition()) transition=null;
      if(!ready) return;
      ctx.clearRect(0,0,W,H);
      talk.hidden=true;
      episodes[show](since);
      if(time-sparkleStart<1) for(let i=1;i<4;i++) glitter(W*i/4,H*.65,time-sparkleStart,18);
    }
    function select(index,start) {
      show=(index+scripts.length)%scripts.length;
      since=start;
      hovered=-1;
      lineup=scripts[show].parts.map(key=>sprites[key]);
      cast.setAttribute("aria-label","拼豆小剧场 · "+scripts[show].label);
      $("replay").title="重播小剧场 · "+scripts[show].label;
      $("next-show").title="下一幕 · "+scripts[(show+1)%scripts.length].label;
      spots.replaceChildren(...lineup.map((part,i)=>{
        const b = button("",null,"查看"+part.record.title+"的图纸");
        b.addEventListener("pointerenter",()=>{hovered=i;});
        b.addEventListener("pointerleave",()=>{hovered=-1;});
        b.addEventListener("focus",()=>{hovered=i;});
        b.addEventListener("blur",()=>{hovered=-1;});
        b.addEventListener("click",()=>openArt(part.record.id,lineup.map(a=>a.record)));
        return b;
      }));
      draw();
    }
    function tick(now) {
      if(!active) return;
      frame=requestAnimationFrame(tick);
      if(previous && now-previous<1000/24) return;
      const dt=previous?min((now-previous)/1000,.1):0;
      previous=now;
      time+=dt;
      if(ready) since+=dt;
      if(once && since>=12.2) stopPreview();
      // Do not replace a character under a pointer or keyboard focus.
      if (since>20 && hovered<0 && moving()) select(show+1,0);
      else draw();
    }
    function sync() {
      active=shown && !document.hidden && !document.querySelector("dialog[open]") && (moving() || once);
      cancelAnimationFrame(frame);
      previous=0;
      if(active) frame=requestAnimationFrame(tick);
      else draw();
    }
    let painted="";
    function refresh() {
      const {width,height}=$("banner").getBoundingClientRect();
      const key=[width,height,root.theme,root.tone].join();
      if(key!==painted) {
        transition=active && moving() && painted.startsWith(width+","+height+",") ? beadWipe() : null;
        painted=key;
        paint=window.paintLandscape($("landscape"),$("ambient"),root.theme,dark());
        const rect=cast.getBoundingClientRect();
        const step=min(rect.width/121,rect.height/65);
        W=max(1,round(rect.width/step)); H=max(1,round(rect.height/step));
        const padding=height-rect.height>120 ? 35 : height*.073;
        floorY=round(H-padding/step);
        actors.width=W*2; actors.height=H*2;
        ctx.scale(2,2); ctx.imageSmoothingEnabled=false;
      }
      if(moving()) once=false;
      if(once) previewControl(true);
      else if(!moving() && since<1) since=12.6;
      sync();
      draw();
    }
    function previewControl(playing) {
      const control=$("pause");
      control.title=playing?"暂停本幕":"开启动效";
      control.setAttribute("aria-label",control.title);
      control.replaceChildren(icon(playing?"pause":"play"));
    }
    function stopPreview() {
      if (!once) return false;
      once=false; previewControl(false); sync();
      return true;
    }
    function play(index) {
      if(!ready) return;
      once=!moving();
      if(once) previewControl(true);
      select(index,0); sync();
    }
    $("replay").onclick=()=>play(show);
    $("next-show").onclick=()=>play(show+1);
    new ResizeObserver(refresh).observe($("banner"));
    new IntersectionObserver(([e])=>{ shown=e.isIntersecting; sync(); }).observe($("banner"));
    const modals = new MutationObserver(sync);
    document.querySelectorAll("dialog").forEach(dialog=>modals.observe(dialog,{attributes:true,attributeFilter:["open"]}));
    document.addEventListener("visibilitychange",sync);
    refresh();
    Promise.all(Object.entries(roles).map(async ([key,prefix])=>{
      const r=current.find(r=>r.id.startsWith(prefix));
      if(r) sprites[key]=await prepare(key,r);
    })).then(()=>{
      // Approved-only archives omit the example cat. Keep the rest of the cast usable.
      sprites.cat ||= sprites.piyo;
      const first=Object.values(sprites)[0];
      if(!first) { cast.hidden=true; return; }
      for(const key of Object.keys(roles)) sprites[key] ||= first;
      ready=true;
      select(0,moving() ? .08 : 12.6);
      sync();
    });
    return {refresh,stopPreview,celebrate() { if(moving()) sparkleStart=time; }};
  };
})();
