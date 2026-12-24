// Small plays made out of the studio's actual pattern sprites.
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
    const make = (density=1) => {
      const c = document.createElement("canvas");
      c.width=record.width*density; c.height=record.height*density;
      const layer=c.getContext("2d");
      layer.imageSmoothingEnabled=false;
      layer.scale(density,density);
      return layer;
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
    // Precompose the whole head before it moves. At the stage's 2x density,
    // half-cell curves stay crisp without leaving any original lashes behind.
    const faces={};
    if(rig==="marine") for(const mood of ["blink","happy","sing"]) {
      const face=make(2);
      face.drawImage(base.canvas,0,0);
      face.fillStyle="#7ec5f9";
      face.fillRect(10,11,1,1); face.fillRect(20,11,1,1);
      face.fillStyle="#ffe4d3";
      face.fillRect(11,11,3,3); face.fillRect(17,11,3,3);
      face.fillStyle="#364a89";
      // Leave row 13 entirely skin-coloured between the eyes and mouth.
      for(const x of [11,17]) {
        face.fillRect(x+.5,mood==="blink"?12:11.5,2,1);
        if(mood!=="blink") {
          face.fillRect(x,12,1,1); face.fillRect(x+2,12,1,1);
        }
      }
      if(mood!=="blink") {
        face.fillStyle="#ffacc0";
        face.fillRect(11,14,2,1); face.fillRect(18,14,2,1);
        if(mood==="sing") {
          face.fillStyle="#d6436b";
          face.fillRect(14,14,3,1);
          face.fillStyle="#f47591";
        } else {
          face.fillStyle="#eb5481";
          face.fillRect(14,14,1,1); face.fillRect(16,14,1,1);
        }
        face.fillRect(14.5,14.5,2,1);
      }
      faces[mood]=face.canvas;
    }
    return {name,record,rig,img:base.canvas,prop:prop.canvas,faces};
  }

  window.mountTheatre = function({$,button,icon,openArt,current}) {
    const root = document.documentElement.dataset;
    const actors=$("actors"), ctx=actors.getContext("2d"), cast=$("featured");
    const talk=$("speech"), spots=$("hotspots");
    const scripts = [
      {id:"encore",run:encore,parts:["cat","marine","rance"], label:"兰斯的应援剑"},
      {id:"snack",run:snack,parts:["kaiju","piyo","doroc"], label:"谁动了我的黄豆"},
      {id:"rhythm",run:rhythm,parts:["clear","play","fail"], label:"三人打歌会"},
      {id:"spell",run:spell,parts:["shizuka","diein","sill"], label:"召唤六翼天使"}
    ];
    const sprites = {};
    let paint=()=>{}, ready=false, shown=true, active=true;
    let W=124, H=68, floorY, time=.5, since=0, previous=0, frame=0;
    let show=0, hovered=-1, sparkleStart=-10, once=false;
    let lineup=[];
    const playbill=$("playbill"), chooser=$("choose-show");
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
        maple:["#ff996e","#ffd893","#d86273"],
        noel:["#ff415f","#ffd258","#57dbb2"]
      }[root.theme];
      const start=time, size=8;
      return () => {
        const elapsed=time-start;
        if(elapsed>.61 || !moving()) return null;
        // The winter banner includes a knitted border. Map the old frame
        // onto the new canvas even when its logical pixel grid has changed.
        grid.save();
        grid.scale(grid.canvas.width/w,grid.canvas.height/h);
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
        grid.restore();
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
      const {img}=a;
      const t=since;
      const react=hovered===i && moving();
      const blink=(time+.75*i)%3.75<.15, cheer=opts.cheer || react;
      const scale=size/img.height, bw=img.width*scale;
      const dy=react ? 1.5+abs(sin(time*7))*2 : 0;
      const px=round((x-bw/2)*2)/2;
      const py=round((floorY-size-bounce-dy)*2)/2;
      shadow(x,max(6,round(bw*.42-bounce*.08)));
      ctx.save(); ctx.translate(px,py); ctx.scale(scale,scale);
      if(a.perform) a.perform(ctx,t,{...opts,cheer,blink:!opts.speaking && (t+.71*i)%4.35<.12});
      else classicActor(a,i,t,blink,cheer,opts);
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
    function classicActor(a,i,t,blink,cheer,opts) {
      const {img,prop,rig}=a;
      const head=a.faces[opts.sing?"sing":cheer?"happy":blink?"blink":""] || img;
      const breath=sin(time*3.1+i*2.1)>.32?1:0;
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
      ctx.drawImage(head,0,0,head.width,joint*head.height/img.height,0,0,img.width,joint);
      expression(rig,blink,cheer);
      if(rig==="rance") sword(t,a,opts.lift || 0,opts.light);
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
      const speaking=t>=3.58 && t<5.62;
      const ym=actor(1,marine,34,2+sin(time*3)*1.25+jump(t,3.46,.56,4.5)+beat*3,{
        wave:cheering, cheer:t>=3.58 && t<8, sing:speaking && (t-3.58)%.32<.18
      });
      const yr=actor(2,rance,35,jump(t,.68,.38,3)+(t<.68?tap*(1-tap)*9:beat),{lift:lifted,light:cheering});
      if(t<1) note(marine+17,ym+1+sin(time*4),"#e35093");
      if(t>=1.03 && t<3.55) say(home,yr,"Marine，看我的剑！");
      if(speaking) say(marine,ym,"好棒的应援棒 ♪");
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
    // Six lanes, two per performer. All visuals follow one 150 BPM chart.
    // Each event is [eighth note, lane, optional length in eighths].
    const phrase = [
      [0,0,5],[0,2],[1,4],[2,3],[3,5],[4,2,6],[4,1],[5,4],[6,0],[7,3],
      [8,5,5],[8,1],[9,4],[10,0],[11,3],[12,1,5],[12,4],[13,2],[14,5],[15,0],
      [16,2],[16,4,6],[17,3],[18,1],[19,5],[20,3,5],[20,0],[21,2],[22,5],[23,1],
      [24,0,4],[24,4],[25,2],[26,5],[27,1],[28,3],[28,4],[29,2],[30,0],[30,5]
    ];
    const chart = Array.from({length:3},(_,loop)=>phrase.map(([step,lane,len=0])=>
      [1+(loop*32+step)*.2,loop===1?5-lane:lane,len*.2]
    )).flat().filter(([head])=>head<=17.8);
    const laneInk=["#52edff","#ff72c0","#fff093","#66f4ff","#ff79c7","#ffe786"];
    function rhythm(t) {
      const size=min(28,round(floorY*.47)), judge=floorY-size-5, top=2, travel=1.12;
      const edge=(col,y)=>W*(.48+(col-3)*(.079+.060*clamp((y-top)/(judge-top),0,1)));
      const position=delay=>top+(judge-top)*(1-delay/travel);
      const pulse=Array(6).fill(0), held=Array(6).fill(false);
      let combo=0;
      // Scanlines keep the sloped edges and key caps on the scene's pixel grid.
      function band(from,to,a,b,tint,gap=0) {
        for(let y=max(top,round(from));y<=round(to);y++) {
          const start=round(edge(a,y))+gap;
          box(start,y,round(edge(b,y))-gap-start,1,tint);
        }
      }
      band(top,judge+3,-.09,6.09,"#282047");
      band(top,judge+2,0,6,"#393263");
      for(let i=0;i<6;i++) {
        band(top+1,judge,i,i+1,i%2?"#241f45":"#191937",.5);
        band(top,top,i,i+1,laneInk[i],.5);
      }
      for(let i=0;i<44;i++) {
        const y=position(1+i*.4-t);
        if(y>top && y<judge) band(y,y,0,6,i%4===0?"#c2b7ff4d":"#b8afff24");
      }
      for(const [head,lane,duration] of chart) {
        const age=t-head;
        if(age>=0) combo++;
        if(age<-travel || age>duration+.26) continue;
        const col=laneInk[lane];
        const end=min(judge,position(-age)), start=position(duration-age);
        if(duration && age<duration) {
          band(start,end,lane+.12,lane+.88,col+"99");
          band(start,end,lane+.2,lane+.3,"#ffffffae");
          band(start,start+1,lane,lane+1,col,1);
          if(age>=0) held[lane]=true;
        }
        if(age<0) {
          band(end-2,end,lane,lane+1,col,1);
          band(end-2,end-2,lane,lane+1,"#ffffff",1);
        } else {
          pulse[lane]=max(pulse[lane],1-max(0,age-duration)/.26);
        }
      }
      band(judge,judge,0,6,"#fff");
      for(let i=0;i<6;i++) {
        const v=pulse[i], x=edge(i+.5,judge), color=laneInk[i];
        band(judge+1,judge+2,i,i+1,v>.4?color:"#7972ae",1);
        if(!v) continue;
        ctx.globalAlpha=v*.36;
        band(judge-7,judge,i,i+1,color,.5);
        ctx.globalAlpha=1;
        glint(x,judge,round(v*3),"#fff");
        for(let j=0;j<4;j++) {
          const angle=(j+1)*PI/5, d=held[i]?3+(t*24+j*3)%6:2+9*(1-v);
          box(x+cos(angle)*d,judge-sin(angle)*d,1,1,color);
        }
      }
      const badge=$("combo");
      badge.textContent=combo?String(combo).padStart(3,"0"):"GO!";
      badge.classList.toggle("perfect",pulse.some(v=>v>.65));
      for(let i=0;i<3;i++) {
        const lane=i*2, v=max(pulse[lane],pulse[lane+1]);
        actor(i,edge(lane+1,judge),size-(i===1?0:1),v*2+abs(sin(t*PI*2.5)),{wave:v>.2});
      }
      if(t>18.55) say(W*.48,judge+2,"MAX COMBO ♪");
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
    function draw() {
      paint(time);
      if(transition && !transition()) transition=null;
      if(!ready) return;
      ctx.clearRect(0,0,W,H);
      talk.hidden=true;
      scripts[show].run(since);
      if(time-sparkleStart<1) for(let i=1;i<4;i++) glitter(W*i/4,H*.65,time-sparkleStart,18);
    }
    function select(index,start) {
      show=(index+scripts.length)%scripts.length;
      since=start;
      hovered=-1;
      const script=scripts[show];
      lineup=script.parts.map(key=>sprites[key]);
      $("score").hidden=script.run!==rhythm;
      $("winter-line").hidden=$("winter-cue").hidden=true;
      cast.dataset.show=script.id;
      cast.setAttribute("aria-label","拼豆小剧场 · "+script.label);
      $("replay").querySelector("span").textContent=script.series || "小剧场";
      $("replay").title="重播小剧场 · "+script.label;
      $("next-show").title="下一幕 · "+scripts[(show+1)%scripts.length].label;
      $("replay").setAttribute("aria-label",$("replay").title);
      $("next-show").setAttribute("aria-label",$("next-show").title);
      Array.from(playbill.children).forEach((item,i)=>item.setAttribute("aria-pressed",i===show));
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
      if(previous && now-previous<(scripts[show].run===rhythm?15:1000/24)) return;
      const dt=previous?min((now-previous)/1000,.1):0;
      previous=now;
      time+=dt;
      if(ready) since+=dt;
      if(once && since>=(scripts[show].still || 12.2)) stopPreview();
      // Do not replace a character under a pointer or keyboard focus.
      if (since>(scripts[show].duration || 20) && hovered<0 && moving()) select(show+1,0);
      else draw();
    }
    function sync() {
      active=shown && playbill.hidden && !document.hidden && !document.querySelector("dialog[open]") && (moving() || once);
      cancelAnimationFrame(frame);
      previous=0;
      if(active) frame=requestAnimationFrame(tick);
      else draw();
    }
    let painted="", palette="";
    function refresh() {
      const {width,height}=$("banner").getBoundingClientRect();
      const nextPalette=[root.theme,root.tone].join();
      const key=[width,height,nextPalette].join();
      if(key!==painted) {
        const changing=palette && palette!==nextPalette && !document.documentElement.classList.contains("snow-change");
        transition=active && moving() && changing ? beadWipe() : null;
        palette=nextPalette;
        painted=key;
        paint=window.paintLandscape($("landscape"),$("ambient"),root.theme,dark());
        const rect=cast.getBoundingClientRect();
        const step=min(rect.width/121,rect.height/65);
        W=max(1,round(rect.width/step)); H=max(1,round(rect.height/step));
        const padding=matchMedia("(max-width:740px)").matches ? 36 : height*.073;
        floorY=round(H-padding/step);
        actors.width=W*2; actors.height=H*2;
        ctx.scale(2,2); ctx.imageSmoothingEnabled=false;
      }
      if(moving()) once=false;
      if(once) previewControl(true);
      else if(!moving() && since<1) since=scripts[show].still || 12.6;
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
    function newOpening(requested) {
      if (!ready) return;
      const events=window.BeadEvents;
      const found=scripts.findIndex(s=>s.id===requested);
      const index=found<0?events.opening(scripts,events.current()):found;
      select(index,moving() ? .08 : scripts[index].still || 12.6);
      sync();
    }
    function toggleBill(open,focus=false) {
      playbill.hidden=!open;
      chooser.setAttribute("aria-expanded",open);
      if(open)playbill.children[show].focus({preventScroll:true});
      else if(focus)chooser.focus({preventScroll:true});
      sync();
    }
    chooser.onclick=()=>{ if(ready)toggleBill(playbill.hidden); };
    playbill.addEventListener("keydown",e=>{
      const step={ArrowRight:1,ArrowLeft:-1,ArrowUp:-2,ArrowDown:2}[e.key];
      if(!step)return;
      e.preventDefault();
      const options=Array.from(playbill.children);
      options[(options.indexOf(e.target)+step+options.length)%options.length].focus({preventScroll:true});
    });
    document.addEventListener("keydown",e=>{
      if(!playbill.hidden && e.key==="Escape"){e.preventDefault();toggleBill(false,true);}
    });
    for(const event of ["pointerdown","focusin"])document.addEventListener(event,e=>{
      if(!playbill.hidden && !playbill.contains(e.target) && !chooser.contains(e.target))toggleBill(false);
    });
    const requestedShow=()=>new URLSearchParams(location.hash.slice(1)).get("show");
    window.addEventListener("hashchange",e=>{
      if(requestedShow() && !new URLSearchParams(new URL(e.oldURL).hash.slice(1)).has("art"))newOpening(requestedShow());
    });
    $("replay").onclick=()=>play(show);
    $("next-show").onclick=()=>play(show+1);
    new ResizeObserver(refresh).observe($("banner"));
    new IntersectionObserver(([e])=>{ shown=e.isIntersecting; sync(); }).observe($("banner"));
    const modals = new MutationObserver(sync);
    document.querySelectorAll("dialog").forEach(dialog=>modals.observe(dialog,{attributes:true,attributeFilter:["open"]}));
    document.addEventListener("visibilitychange",sync);
    refresh();
    const winter=window.makeWinterPlays({$,ctx,actor,box,glint,heart,glitter,jump,clamp,ease,
      stage:()=>({W,H,floorY})});
    async function loadPlays() {
      const extras=await Promise.all(winter.map(async script=>{
        // A missing or withdrawn member takes this act out of rotation.
        const records=script.parts.map(key=>current.find(r=>r.work_id===script.works[key] &&
          r.current && !r.legacy && (r.feedback==="accepted" || r.published)));
        if(records.some(r=>!r))return null;
        try {
          const actors=await Promise.all(records.map((r,i)=>prepare(script.parts[i],r)));
          for(const part of actors){
            part.perform=script.rig(part);
            sprites[part.name]=part;
          }
          return script;
        } catch {
          console.warn("无法加载小剧场所需的图纸",script.label);
          return null;
        }
      }));
      scripts.push(...extras.filter(Boolean));
    }
    const original=Object.entries(roles).map(async ([key,prefix])=>{
      const r=current.find(r=>r.id.startsWith(prefix));
      if(r) sprites[key]=await prepare(key,r);
    });
    Promise.all([...original,loadPlays()]).then(()=>{
      // Approved-only archives omit the example cat. Keep the rest of the cast usable.
      sprites.cat ||= sprites.piyo;
      const first=Object.values(sprites)[0];
      if(!first) { cast.hidden=true; return; }
      for(const key of Object.keys(roles)) sprites[key] ||= first;
      playbill.replaceChildren(...scripts.map((script,i)=>{
        const option=button("",script.label);
        const image=document.createElement("img");
        image.src=sprites[script.parts[0]].record.thumb;image.alt="";image.className="pixel";
        option.prepend(image);
        option.onclick=()=>{toggleBill(false,true);play(i);};
        return option;
      }));
      ready=true;
      newOpening(requestedShow());
    });
    return {refresh,stopPreview,newOpening,celebrate() { if(moving()) sparkleStart=time; }};
  };
})();
