// Two original side stories using only the workshop's published winter charts.
// Masks use coordinates in the cropped thumbnail, not the chart's outer margins.
(() => {
  "use strict";
  const {sin,cos,PI,min,max,round,abs}=Math;
  const ink="#211932",skin="#ffe4d3",white="#fffdf4",rose="#ff749d",gold="#ffdc61",cyan="#86faff";
  const arcCast={
    luna:"arcaea-luna-winter-front-32", eto:"arcaea-eto-winter-front-32",
    nonoka:"arcaea-nonoka-winter-front-32", hikari:"arcaea-hikari-christmas-front-32",
    tairitsu:"arcaea-tairitsu-christmas-front-32"
  };
  const radioCast={
    neko:"cytus2-neko-christmas-front-32", robo:"cytus2-robo-head-christmas-front-32",
    nora:"cytus2-nora-christmas-front-32", paff:"cytus2-paff-winter-games-front-32"
  };
  // Never cut a new costume at the previous edition's joints.
  const masks={
    luna:"991b2684",eto:"0774e7bd",nonoka:"0c78daf2",hikari:"f8d1f9c0",
    tairitsu:"450486ab",neko:"3b3a457d",robo:"baa47e2d",nora:"aa4e14fa",paff:"57ace6bd"
  };

  function spriteLayer(image,copy=false) {
    const canvas=document.createElement("canvas");
    canvas.width=image.width;canvas.height=image.height;
    const g=canvas.getContext("2d");
    if(copy)g.drawImage(image,0,0);
    return g;
  }
  function rect(g,color,x,y,w=1,h=1) {
    g.fillStyle=color;g.fillRect(x,y,w,h);
  }
  function light(g,x,y,r,rgb) {
    const grad=g.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,rgb+"eb");grad.addColorStop(.35,rgb+"68");grad.addColorStop(1,rgb+"00");
    rect(g,grad,x-r,y-r,r*2,r*2);
  }
  function hinge(g,layer,x,y,turn,dx=0,dy=0) {
    g.save();g.translate(x+dx,y+dy);g.rotate(turn);
    g.drawImage(layer,-x,-y);g.restore();
  }
  function paintEyes(layer,name,happy) {
    // Keep the twins' face markings, PAFF's microphone and Nora's fringe.
    const left=name==="nora"||name==="tairitsu"?10:11;
    const eyes=name==="eto"?[17]:name==="luna"?[11]:[left,left===10?18:19];
    for(const x of eyes) {
      rect(layer,skin,x,13,2,3);
      const start=x===17 || x>16 ? x-1 : x;
      rect(layer,ink,start,14,happy?1:3);
      if(happy) {
        rect(layer,ink,start+1,13);
        rect(layer,ink,start+2,14);
      }
    }
    if(happy && name!=="paff" && name!=="nora")rect(layer,"#ce5376",15,16,1,1);
  }
  function face(g,state) {
    if(!state)return;
    rect(g,"#abf8fe",9,9,13,8);
    rect(g,white,10,10,2,1);
    if(state==="love") {
      for(const [y,bits] of ["0110110","1111111","1111111","0111110","0011100","0001000"].entries()){
        for(let x=0;x<bits.length;x++)if(bits[x]==="1")rect(g,"#ed315c",12+x,10+y);
      }
      rect(g,"#fff7da",13,11);return;
    }
    for(const x of [11,18]){
      if(state==="blink")rect(g,ink,x,12,3);
      if(state==="wait")rect(g,ink,x+1,11,1,2);
      if(state==="blush"){
        rect(g,ink,x+1,11);rect(g,ink,x,12);rect(g,ink,x+2,12);
        rect(g,rose,x-1,13,3);
      }
    }
    rect(g,ink,14,15,3);
    if(state==="blush"){rect(g,ink,13,14);rect(g,ink,17,14);}
  }
  function drum(g,beat) {
    // Each mallet pivots at a hand. The tip meets the white drumhead on impact.
    for(const s of [-1,1]) {
      const hit=beat[s===-1?0:1];
      const x=s===-1?6:25;
      g.save();g.translate(x,24);
      g.scale(-s,1);g.rotate(-.93+.71*hit);
      rect(g,"#582037",0,-1,9,2);rect(g,"#ffc45b",0,-1,9);
      rect(g,"#e28846",7,-2,3,3);rect(g,white,7,-2,2,2);
      g.restore();
      if(hit>.65)light(g,x-s*7,22,5,gold);
    }
  }
  function rig({name,img,record}) {
    if(!record.matrix_sha256?.startsWith(masks[name]))return g=>g.drawImage(img,0,0);
    const body=spriteLayer(img,true);
    function cut(...boxes) {
      const layer=spriteLayer(img);
      for(const [x,y,w,h] of boxes){
        layer.drawImage(img,x,y,w,h,x,y,w,h);
        body.clearRect(x,y,w,h);
      }
      return layer.canvas;
    }
    let before,after;
    if(name==="luna") {
      const staff=cut([0,16,6,4],[0,20,7,7],[0,27,9,5]);
      before=(g,t,o)=>hinge(g,staff,7,23,.07*sin(t*3)+o.lift*.16,0,-o.lift);
    } else if(name==="eto") {
      const bear=cut([4,18,8,2],[2,20,11,7],[3,27,8,2]);
      rect(body,"#c6b2bb",7,20,6,7);rect(body,"#fffdf6",8,21,5,5);
      after=(g,t,o)=>hinge(g,bear,10,24,-.05*sin(t*3)-o.lift*.2,-o.lift*1.8,-o.lift*4);
    } else if(name==="nonoka") {
      const coda=cut([27,17,5,3],[23,20,9,5],[24,25,8,4]);
      rect(body,"#1e334e",22,21,2,9);
      rect(body,"#ffe4d3",22,23,2,2);
      after=(g,t,o)=>{
        const y=-2-o.lift*21+sin(t*4);
        const x=o.lift*2;
        hinge(g,coda,26,23,.07*sin(t*5),x,y);
        light(g,28+x,22+y,3,o.flash?white:cyan);
      };
    } else if(name==="hikari") {
      const parcel=cut([11,21,10,5],[10,26,12,1]);
      rect(body,"#911932",11,21,10,7);
      after=(g,t,o)=>hinge(g,parcel,16,25,.04*cos(3*t),o.lift,-2*o.lift);
    } else if(name==="tairitsu") {
      const lamp=cut([4,22,4,2],[3,24,6,5],[3,29,6,1],[5,30,2,1]);
      after=(g,t,o)=>{
        const angle=.11*sin(3*t)+.27*o.step*sin(10*t);
        hinge(g,lamp,6,22,angle);
        light(g,6-4*sin(angle),26,5+o.lit*6,"#ffb832");
        rect(g,"#ffffd2",5-4*sin(angle),26,2);
      };
    } else if(name==="neko") {
      const bell=cut([0,12,8,6],[0,18,7,1],[0,19,6,2]);
      after=(g,t,o)=>{
        const swing=o.ring*.55*sin(t*14);
        hinge(g,bell,7,19,swing);
        if(o.ring>.2)light(g,4+4*sin(swing),16,4,gold);
      };
    } else if(name==="robo") {
      const key=cut([0,10,5,9]);
      before=(g,t,o)=>{
        g.save();g.translate(5,14);g.scale(1,.3+.7*abs(cos(t*3)));
        g.drawImage(key,-5,-14);g.restore();
        if(o.face==="blush")for(let i=0;i<3;i++){
          const y=(t*5+i*2)%7;
          rect(g,"#f1fcffba",7+i*7+round(sin(y)),1-y,2,1.5);
        }
      };
      after=(g,t,o)=>{face(g,o.face || (o.blink?"blink":null));drum(g,o.beat);};
    } else if(name==="nora") {
      after=(g,t,o)=>{
        if(o.send>0) {
          rect(g,"#136b81",11,5,7,3);
          for(let k=0;k<5;k++)rect(g,cyan,12+k,7,1,-(1+round(sin(t*12+k))));
          light(g,14,5,6*o.send,cyan);
          light(g,15,25,5*o.send,"#ff576d");
          rect(g,white,14,25);
        }
      };
    } else if(name==="paff") {
      const halo=cut([8,0,16,5]);
      const left=cut([0,16,5,4],[0,20,7,6],[0,26,6,1]);
      const right=cut([27,16,5,4],[25,20,7,6],[26,26,6,1]);
      before=(g,t,o)=>{
        const lift=(.08+o.sing*.19)*sin(t*5);
        hinge(g,left,7,21,lift);hinge(g,right,25,21,-lift);
        hinge(g,halo,16,4,.04*sin(t*3),0,-1+sin(t*3));
      };
      after=(g,t,o)=>{
        if(o.sing>.1){
          light(g,14,17,4,cyan);
          rect(g,"#c94070",17,16,1,1);
        }
      };
    }
    const closed=spriteLayer(body.canvas,true),smile=spriteLayer(body.canvas,true);
    if(name!=="robo"){paintEyes(closed,name,false);paintEyes(smile,name,true);}
    return (g,t,o)=>{
      g.save();
      g.translate(16,30);g.rotate(o.lean||0);g.translate(-16,-30);
      before?.(g,t,o);
      g.drawImage(o.cheer?smile.canvas:o.blink?closed.canvas:body.canvas,0,0);
      after?.(g,t,o);
      g.restore();
    };
  }


  window.makeWinterPlays=function({$,ctx,actor,stage,box,glint,heart,glitter,jump,clamp,ease}) {
    const line=$("winter-line"), badge=$("winter-cue"), meter=$("winter-meter");
    const lamps=meter.querySelectorAll("i");
    const arcNames=["露娜","爱托","野乃香","光","对立"];
    const radioNames=["NEKO#ΦωΦ","ROBO_Head","Nora · 初号机","PAFF"];
    // Timing is relative to the scene. There are no audio or network dependencies.
    const photo=[
      [0,2.25,2,"科达，合照模式！"],
      [2.35,4.56,1,"露娜，往姐姐这边靠！"],
      [4.67,7.08,0,"姐，小熊也占一个位子？"],
      [7.21,7.77,2,"三！"],[7.77,8.33,2,"二！"],[8.33,8.99,2,"一！"],
      [10.05,12.61,4,"……站远了也判 FAR？"],
      [12.72,15.18,3,"那就再靠近我一点！"],
      [17.84,20.58,4,"这片回忆，我想留着。"],
      [20.7,23.09,3,"嗯，五个人都有份！"]
    ];
    const broadcast=[
      [0,2.48,0,"NEKO 主唱，目标 MM！"],
      [2.60,5.12,3,"好呀，我给你唱和声。"],
      [6.26,8.76,0,"萝卜头！你漏了一拍！"],
      [8.92,11.6,1,"本机，给 Nora 留了一拍。"],
      [11.73,13.93,2,"那就……用我的心跳吧。"],
      [16.88,19.48,0,"咦？机器人也会脸红喵？"],
      [19.64,22.65,1,"本机，只是在散热。"]
    ];
    function speech(t,lines,names) {
      const active=lines.find(([a,b])=>t>=a&&t<b);
      line.hidden=!active;
      if(!active)return -1;
      const [, ,who,words]=active;
      if(line.lastElementChild.textContent!==words) {
        line.firstElementChild.textContent=names[who];
        line.lastElementChild.textContent=words;
        line.dataset.voice=who;
      }
      return who;
    }
    function cue(text) {
      badge.hidden=!text;
      if(text && badge.textContent!==text)badge.textContent=text;
    }
    function talkArrow(x,y,t,color) {
      const top=y-6+round(sin(t*6)*.7);
      for(let k=0;k<3;k++){
        box(x-3+k,top+k,7-2*k,2,ink);
        box(x-2+k,top+k,5-2*k,1,color);
      }
    }
    function surprise(x,y,elapsed) {
      if(elapsed<0 || elapsed>=1.05)return;
      ctx.save();
      ctx.globalAlpha=clamp((1.05-elapsed)*4,0,1);
      ctx.translate(round(x),round(y-jump(elapsed,0,.38,3)));
      ctx.rotate(.3);
      box(-1,-4,3,6,ink);box(0,-3,1,4,gold);
      box(-1,3,3,3,ink);box(0,4,1,1,white);
      ctx.restore();
    }
    function shard(x,y,r,theta,bright) {
      const w=max(1,r*(.34+.28*abs(cos(theta*2))));
      ctx.save();ctx.translate(round(x),round(y));ctx.rotate(theta);
      for(let j=-r;j<=r;j++){
        const half=max(0,round((1-abs(j)/r)*w));
        box(-half,j,half+1,1,bright?"#fffbe1":"#d3faff");
        box(0,j,half+1,1,bright?"#ffb7ae":"#92b4ff");
        if(j>0)box(-half,j,1,1,"#aa76ce");
      }
      ctx.restore();
    }
    function flash(t,w,h) {
      if(t>=0 && t<.43) {
        ctx.save();ctx.globalAlpha=.44*(1-t/.43)**2;
        box(0,0,w,h,white);ctx.restore();
      }
    }
    function frame(x1,y1,x2,y2,color,length) {
      for(const a of [-1,1])for(const b of [-1,1]){
        const x=a===-1?x1:x2,y=b===-1?y1:y2;
        box(a===-1?x:x-length,y,length,1,color);
        box(x,b===-1?y:y-length,1,length,color);
      }
    }
    function backdrop(w,y,height,radio) {
      const tint=radio?"#101d40":"#3c2259";
      const grad=ctx.createLinearGradient(0,y-12,0,y+height+7);
      grad.addColorStop(0,tint+"00");
      grad.addColorStop(.34,tint+"b0");
      grad.addColorStop(.75,tint+"83");
      grad.addColorStop(1,tint+"00");
      ctx.save();
      for(let x=0;x<w;x+=2){
        ctx.globalAlpha=min(1,x/10,(w-x)/10);
        box(x,y-12,2,height+20,grad);
      }
      ctx.restore();
    }
    // The souvenir comes from this exact pose on the theatre canvas. The
    // thumbnail folds down into a memory shard and flies to the lantern.
    function souvenir(t,w,top,ground,target) {
      const fold=ease((t-17.05)/.92);
      const travel=ease((t-17.64)/1.46);
      const x=w*.5+(target-w*.5)*travel;
      const y=top-7+(ground-top+2)*travel-3*sin(PI*travel);
      if(t<17.83){
        const width=(1-fold)*min(42,w*.32)*ease((t-15.6)/.56);
        const height=width*(ground-top+3)/w;
        if(width>1){
          ctx.save();ctx.translate(round(x),round(y));ctx.rotate(-.09+.19*fold);
          box(-width/2-2,-height/2-2,width+4,height+5,ink);
          box(-width/2-1,-height/2-1,width+2,height+3,white);
          box(-width/2,-height/2,width,height,"#887cb7");
          const scale=ctx.canvas.width/w;
          ctx.drawImage(ctx.canvas,0,top*scale,ctx.canvas.width,(ground-top+3)*scale,
            -width/2,-height/2,width,height);
          ctx.restore();
        }
      }
      if(t>=17.2 && travel<1) {
        light(ctx,x,y,10,gold);shard(x,y,4,1.7*travel,true);
      }
      glitter(target,ground-5,t-18.86,12);
    }
    function arcaea(t) {
      const {W,H,floorY:ground}=stage(), who=speech(t,photo,arcNames);
      const near=ease((t-12.96)/2.12), twins=ease((t-2.68)/1.3);
      const framed=ease((t-15.53)/.78);
      const lost=t>=9.06&&t<12.63, complete=t>=15.66;
      const size=min(29,W*.184);
      const memory=round(30+30*twins+39*ease((t-6.7)/2.5)+framed);
      const value="回忆率 "+memory+"%";
      if(meter.firstElementChild.textContent!==value) {
        meter.firstElementChild.textContent=value;
        meter.style.setProperty("--memory",memory+"%");
      }
      const xs=[.097+twins*.025,.296-twins*.003,.481,.659+near*.014,.913-near*.077].map(f=>W*f);
      const sizes=[.97,.98,1,1,.78+.21*near].map(f=>f*size);
      const top=ground-size-3;
      backdrop(W,top,size+3,false);
      // Two streams of memory glass drift in from the sides. Joining the
      // group draws the blue and pink trails together into one picture.
      for(let i=0;i<14;i++){
        const f=(t*.085+i*.379)%1;
        const x=W*(.015+.97*((i*.618+sin(i+t*.84)*.04+1)%1));
        const y=ground+5-f*min(ground,49);
        ctx.globalAlpha=(.45+.43*framed)*sin(f*PI);
        shard(x,y,2+i%3,t*.55+i,i%2);
      }
      ctx.globalAlpha=1;
      if(t>1.2){
        const right=lost?xs[4]-sizes[4]*.56:W-2;
        frame(2,top,right,ground+4,complete?"#fff0ad":lost?"#ffb042":"#e9faff",5);
        frame(3,top+1,right-1,ground+3,complete?"#d39942":"#698db1",3);
      }
      if(t>13){
        for(let i=0;i<2;i++) {
          const color=i?"#ff80b4":"#53e4ff";
          const k=clamp((t-13)/2.6,0,1);
          for(let j=0;j<34;j++) {
            const f=k*j/33;
            const px=W*(i?1-.50*f:.50*f),py=ground+2-(ground-top+3)*f+sin(PI*f)*7;
            box(px,py,2,1,color);
            if(j===33)glint(px,py,2,white);
          }
        }
      }
      const bear=ease((t-3)/.55)-ease((t-6.2)/.65);
      const steps=sin(10*(t-12.96))*sin(near*PI);
      const bounce=[
        jump(t,2.72,.64,3)+jump(t,4.65,.56,2),jump(t,3.36,.74,2),
        jump(t,.4,.65,3)+jump(t,7.3,.6,2),jump(t,12.72,.6,3)+jump(t,20.7,.55,2),
        (1-near)*3+jump(t,9.2,.54,3.3)+abs(steps)*2
      ];
      const tilt=[twins*.065,-twins*.06,-.04*sin(t*2),near*.072,-.12*near+steps*.09];
      let speakerY;
      for(const i of [4,0,1,2,3]){
        const speaking=who===i;
        const y=actor(i,xs[i],sizes[i],bounce[i]+(speaking?1:.08)+.37*sin(t*2+i),{
          speaking,lean:tilt[i],step:abs(steps),lit:near,
          lift:[bear,bear,ease((t-.8)/1.2)*(1-framed),near,0][i],
          flash:abs(t-9)<.19||abs(t-15.7)<.2,
          cheer:complete || (i===1 && bear>.6) || (i===3 && t>12.9)
        });
        if(speaking)speakerY=y;
      }
      if(who>=0)talkArrow(xs[who],speakerY,t,who===4?cyan:gold);
      if(t>2.9 && t<7) {
        glint(xs[1]+2,top-2+sin(t*4),2,gold);
        glint(xs[0]-4,top-2-sin(t*4),1,"#c39bff");
      }
      if(lost) {
        const x=xs[4],y=ground-sizes[4]-4;
        frame(x-7,y-4,x+7,y+3,"#ffac53",3);
        glint(x,y,1,gold);
      }
      surprise(xs[4]-sizes[4]*.57,ground-size*.8,t-9.08);
      if(t>15.53) {
        souvenir(t,W,top,ground,xs[4]-size*.29);
        glitter(W*.5,top-4,t-15.6,20);
        if(t>19.3)heart((xs[3]+xs[4])/2,top-2+sin(t*2),.72);
      }
      flash(t-9.02,W,H);flash(t-15.58,W,H);
      const memoryCue=(t>=15.66 && t<17.84) || t>=23.09;
      cue(t>=9.04 && t<10.05?"FAR":memoryCue?"PURE MEMORY":"");
    }

    function radio(t) {
      const {W,H,floorY:ground}=stage(), who=speech(t,broadcast,radioNames);
      const xs=[.139,.383,.627,.862].map(v=>W*v);
      const size=min(32,W*.223), top=ground-size;
      backdrop(W,top,size,true);
      const held=t>=5.86 && t<15.45, end=t>=15.45, red=t>=16.85;
      const ring=t<5.86 ? 1 : red ? .42 : 0;
      const beat=(shift)=>t<5.86?max(0,cos((t-shift)*PI*2))**5:0;
      const tap=beat(.28),second=beat(.78);
      const last=max(0,1-abs(t-15.44)*4);
      const send=ease((t-11.66)/1.1)-ease((t-15.72)/1.05);
      // ROBO_Radio's signal falls silent on the last beat. Its horizontal
      // readout keeps the missing fourth pulse visible until Nora replies.
      for(let j=0;j<38;j++){
        const m=(.6+.4*cos(t*3+j*1.4))*(.6+.4*sin(j));
        const amplitude=held?1:3+round(5*abs(sin(t*6.28))+last*5);
        const h=1+round(m*amplitude);
        const color=j%4<2?"#6eece5":"#ffa4c2";
        box(1+j*(W-2)/38,ground-h+3,2,h,color);
      }
      const ys=[];
      const moves=[jump(t,.08,.65,3)+jump(t,6.26,.55,4)+jump(t,16.85,.55,3),
        .85*(tap+second)+last*2, jump(t,11.8,.66,2)+jump(t,14,.61,2.75),
        jump(t,2.7,.75,2)];
      const snare=end && !red?"love":red?"blush":held?"wait":null;
      for(const i of [0,3,1,2]){
        const speaking=i===who;
        const lean=[.045*sin(t*6)*ring,.02*(tap-second),send*-.09,-.058+.027*sin(t*3)][i];
        const bounce=moves[i]+.5+.42*sin(4*t+i)+(end?jump(t,15.6+i*.075,.6,2.7):0);
        ys[i]=actor(i,xs[i],size*(i===0 ? .96 : 1),bounce,{
          speaking,lean,ring,sing:held ? .18 : 1,send,
          face:snare,beat:[tap+last,second+last],
          cheer:end||i===0&&t<2.35||i===3&&t>2.9&&t<5.65
        });
      }
      if(who>=0)talkArrow(xs[who],ys[who],t,who===0?rose:cyan);
      surprise(xs[0]+size*.48,ys[0]+3,t-5.88);
      // Four indicators, one for each performer. The last waits for a message.
      if(meter.firstElementChild.textContent!=="ROBO_Radio")meter.firstElementChild.textContent="ROBO_Radio";
      for(let i=0;i<4;i++){
        const on=(i<3 && t>=2.9+i) || end;
        lamps[i].classList.toggle("on",on);
        lamps[i].classList.toggle("wait",i===3 && held && sin(t*7)>-.25);
      }
      if(t>13.7 && t<15.52) {
        const f=clamp((t-13.7)/1.78,0,1);
        const x=xs[2]+(xs[1]-xs[2])*f;
        const y=ys[2]+5+f*size*.57-4*f*(1-f)*16;
        for(let j=0;j<4;j++)box(x+j*1.1,y-j*.7,1,1,j%2?rose:white);
        heart(x,y,.67);
      }
      if(t>15.36) {
        glitter(xs[1],ground-8,t-15.4,17);
        if(end && t<16.9)flash(t-15.5,W,H);
        if(red)heart((xs[1]+xs[2])/2,top-3+sin(3*t),.74);
      }
      if(!held) {
        for(const i of [0,3]) {
          const f=(t*.89+.5*i)%1;
          const x=xs[i]+(i===0?-1:1)*(size*.39+sin(f*PI)*2);
          const y=top+9-f*15;
          glint(x,y,1+round(f),i===0?gold:cyan);
        }
      }
      const perfect=(t>=15.46 && t<16.88) || t>=22.65;
      cue(t>=5.86 && t<6.26?"…":perfect?"MILLION MASTER":"");
    }
    return [
      {id:"arcaea",group:"noel",series:"Arcaea",label:"Arcaea · 五个人，一片回忆",run:arcaea,
        parts:Object.keys(arcCast),works:arcCast,rig,still:23.25,duration:25},
      {id:"cytus2",group:"noel",series:"Cytus II",label:"Cytus II · 留给你的一拍",run:radio,
        parts:Object.keys(radioCast),works:radioCast,rig,still:22.9,duration:24.6}
    ];
  };
})();
