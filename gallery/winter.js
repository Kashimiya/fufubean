// Original winter scenery. The village, lights and shelf decorations
// share a pixel grid. No remote images or fonts are needed offline.
(() => {
  "use strict";
  const {sin,cos,PI,round,floor,max,min,abs,sqrt}=Math;
  const snow="#fffefa", honey="#ffdc76";
  const bulbs=["#ff576b","#ffc44f","#59ebc4","#fff3bc","#f998db","#77d9ff"];
  function canvasOf(w,h) {
    const c=document.createElement("canvas");
    c.width=w; c.height=h;
    return c;
  }
  function paint(c,w,h,seed=1224) {
    c.width=w; c.height=h;
    const ctx=c.getContext("2d");
    ctx.imageSmoothingEnabled=false;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const int=(a,b)=>floor(rand()*(b-a+1))+a;
    const pick=list=>list[int(0,list.length-1)];
    function box(x,y,a,b,color) {
      ctx.fillStyle=color; ctx.fillRect(round(x),round(y),round(a),round(b));
    }
    const dot=(x,y,color)=>box(x,y,1,1,color);
    function oval(x,y,rx,ry,color) {
      for(let j=-floor(ry);j<=ry;j++) {
        const r=round(rx*sqrt(max(0,1-j*j/(ry*ry+.4))));
        box(x-r,y+j,2*r+1,1,color);
      }
    }
    function gradient(start,end,colors) {
      const g=ctx.createLinearGradient(0,start,0,end);
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
      box(0,start,w,end-start,g);
    }
    function glow(x,y,r,color) {
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+"00");
      box(x-r,y-r,r*2,r*2,g);
    }
    function spark(x,y,r,color=snow) {
      box(x-r,y,r*2+1,1,color); box(x,y-r,1,r*2+1,color);
      if(r>2)box(x-1,y-1,3,3,snow);
    }
    function star(x,y,r) {
      glow(x,y,r*2.7,"#ffe775b0");
      for(let j=-r;j<=r;j++) {
        const span=round(j< -r*.28 ? (j+r)*.5 : j<r*.24 ? r-(j+r*.28)*.94 : j*.32+r*.38);
        box(x-span,y+j,span*2+1,1,j<1?"#fff29a":"#ffb331");
        if(j>r*.47)box(x-round(j-r*.47),y+j,round(j-r*.47)*2+1,1,"#f08139");
      }
      spark(x,y,round(r*.48));
    }
    function present(x,y,r,i) {
      const [light,shade,tie]=[
        ["#ec4056","#992f55","#ffd365"],["#2ac4a0","#137e77","#fffcca"],
        ["#ffba44","#e37e39","#e73754"],["#a490fb","#615ab2","#ffbbdb"]
      ][i%4];
      const band=max(1,round(r*.4));
      box(x-r,y-r*1.6,2*r,r*1.6,shade);
      box(x-r,y-r*1.6,1.6*r,r*1.6,light);
      box(x-r-1,y-r*1.6,2*r+2,band+1,shade);
      box(x-r-1,y-r*1.6,2*r+2,band,light);
      box(x-band*.6,y-r*1.6,band,r*1.6,tie);
      for(const dir of [-1,1]) {
        box(x+dir*band-band/2,y-r*1.6-band,band,band,tie);
        dot(x+dir*band,y-r*1.6-1,light);
      }
    }
    function fir(x,y,height,near=false,decorated=false) {
      const h=round(height), base=y-h;
      const greens=decorated?["#103e50","#115c59","#09856b","#40b993"]:
        near?["#132d50","#17475a","#21646b","#539699"]:["#254567","#396387","#4b7d97","#77aab9"];
      const ice=near||decorated?["#8fb0d5","#c4def0","#f6ffff"]:["#7694bf","#98badd","#cbe6f7"];
      const levels=h>55?6:4;
      const trunk=max(1,round(h*.04));
      box(x-trunk,y-h*.21,trunk*2,h*.21,"#492f46");
      for(let tier=levels-1;tier>=0;tier--) {
        const f=tier/(levels-1), start=round(base+f*h*.55),
          size=round(h*(.27+f*.11)), half=round(h*(.115+.165*f));
        for(let dx=-half;dx<=half;dx++) {
          const u=abs(dx)/half;
          const v=round(sin(dx*.92+tier)*.82+sin(dx*.43)*1.1);
          const a=round(start+u*size*.82+v*.4);
          const z=round(start+size*(.76+.21*u)+v);
          box(x+dx,a,1,max(2,z-a+2),greens[0]);
          box(x+dx,a,1,max(1,z-a),greens[dx<0?2:1]);
          if(rand()>.48)box(x+dx,z-int(1,3),1,2,pick(greens));
          const depth=max(1,round((1-u*.6)*size*(decorated ? .27 : .43)+v));
          box(x+dx,a-1,1,depth+1,ice[0]);
          box(x+dx,a-2,1,depth,ice[dx<half*.44?2:1]);
          if(rand()>.77)dot(x+dx,a+depth,ice[1]);
        }
      }
      if(!decorated)return;
      for(let k=0;k<4;k++) {
        const radius=round(h*(.076+k*.046)), top=round(base+h*(.155+.187*k));
        for(let dx=-radius;dx<=radius;dx++) {
          const yy=round(top+radius*.35*(1-(dx/radius)**2)+dx*(k%2?-.17:.17));
          dot(x+dx,yy,"#ffdb6e");
          if((dx+radius)%6===1) {
            const shade=bulbs[(k+floor((dx+radius)/6))%bulbs.length];
            glow(x+dx,yy+1,5,shade+"88");
            oval(x+dx,yy+1,1,1,shade); dot(x+dx,yy,snow);
          }
        }
      }
      for(let k=0;k<round(h*.22);k++) {
        const v=rand()*.65+.2, dx=round((rand()-.5)*h*v*.48), yy=round(base+v*h);
        const xx=x+dx;
        oval(xx,yy,2,2,"#722d52"); oval(xx,yy-1,2,1.6,pick(["#ef385e","#ffa941","#ee5385","#48cacf"]));
        dot(xx-1,yy-2,snow);
      }
      star(x,base-2,max(3,round(h*.075)));
      for(let i=-2;i<=2;i++)present(x+i*h*.095,y+abs(i)%2,h*.055,i+2);
    }
    // Pitched eaves, striped timber, lit panes and a snowy chimney.
    function cottage(x,y,r,style=0) {
      const wall=["#9b4760","#45588a","#ab644b","#3d7684"][style%4];
      const dark="#342c52", roof=["#be3a50","#275779","#c65345","#167275"][style%4];
      box(x-r,y-r*1.18,r*2+1,r*1.18,dark);
      box(x-r+1,y-r,r*2-1,r,wall);
      box(x+r*.43,y-2*r,round(r*.27),r,"#6c4051");
      box(x+r*.43-1,y-2*r-1,round(r*.27)+2,2,snow);
      for(let i=0;i<=r+2;i++) {
        const yy=y-r*2+i;
        box(x-i,yy,2*i+1,1,dark);
        if(i>2)box(x-i+2,yy,2*i-3,1,roof);
        if(i>5)box(x-i+5,yy,2*i-9,1,wall);
        if(i<r+2)for(const s of [-1,1]) {
          box(x+i*s-1,yy-2,3,3,"#a8c9e7");
          box(x+i*s-1,yy-3,3,2,snow);
        }
      }
      const pane=(cx,cy,s)=>{
        glow(cx,cy,s*4,"#ff994d99");
        box(cx-s-1,cy-s-1,2*s+3,2*s+3,dark);
        box(cx-s,cy-s,2*s+1,2*s+1,"#ff923d");
        box(cx-s,cy-s,2*s+1,s+1,"#fff4a2");
        if(s>=2){ box(cx,cy-s,1,2*s+1,"#af4e38"); box(cx-s,cy,2*s+1,1,"#af4e38"); }
        box(cx-s-1,cy+s+1,2*s+3,1,snow);
      };
      if(r>8)pane(x,y-1.24*r,max(1,round(.12*r)));
      const s=max(1,round(.14*r));
      for(const d of [-1,1])pane(x+d*round(.57*r),y-round(.48*r),s);
      box(x-s,y-.52*r,s*2+1,.52*r,dark);dot(x+s-1,y-2,honey);
      box(x-r-1,y-1,r*2+3,2,"#e1f1ff");
    }
    function lamp(x,y) {
      const ink="#252d4e";
      box(x-1,y-21,3,21,ink); box(x-3,y-2,7,3,ink);
      glow(x,y-23,18,"#ffb446cc");
      box(x-4,y-27,9,10,ink);box(x-3,y-26,7,7,honey);
      box(x-2,y-26,5,5,"#fffccd");
      for(let i=1;i<=5;i++)box(x-i,y-31+i,2*i+1,1,i===5?ink:snow);
      box(x-4,y-16,4,4,"#d62651");box(x+1,y-16,4,4,"#ec4255");
      box(x-1,y-15,3,2,honey);
    }
    return {w,h,ctx,rand,pick,int,box,dot,oval,gradient,glow,spark,star,present,fir,cottage,lamp};
  }

  function sky(p,night,horizon) {
    const {w,box,dot,gradient,int,rand,pick,spark,glow}=p;
    gradient(0,horizon,night?["#091538","#152858","#245289","#685a98","#eba1af"]:
      ["#143571","#3666aa","#8681c4","#f1a1b5","#ffcd98"]);
    for(let x=0;x<w;x++) {
      const a=x/w, y=horizon*(.41+.125*sin(a*11)+.06*sin(a*25)+.022*cos(a*46));
      const n=round(horizon*(.2+.07*sin(a*19)));
      const strength=(.65+.35*cos(a*24))*max(.18,abs(sin(a*6+.6)));
      for(let i=0;i<n;i++) {
        p.ctx.globalAlpha=(1-i/n)**1.45*strength*(night ? .56 : .32);
        box(x,y-i,1,1,i>n*.57?"#b196ff":"#60f8d3");
      }
      p.ctx.globalAlpha=1;
    }
    for(let i=0;i<w*horizon/102;i++) {
      const x=int(0,w), y=int(1,horizon);
      const color=pick(["#efffff","#b8cfff","#fde99b","#ffffff99"]);
      if(rand()<.055){glow(x,y,5,"#ffdd7855");spark(x,y,1,color);}
      else dot(x,y,color);
    }
  }
  function ridge(p,baseline,depth,tint,snowTint,phase) {
    let jitter=0;
    for(let x=0;x<p.w;x++) {
      jitter=.82*jitter+(p.rand()-.5)*1.8;
      const y=baseline-depth*(.5+.24*sin(phase+x*.079)+.22*sin(phase+x*.025))+jitter;
      p.box(x,y,1,baseline-y+3,tint);
      p.box(x,y,1,1+abs(jitter),snowTint);
    }
  }
  function landscape(canvas,ambient,night) {
    const {width,height}=canvas.getBoundingClientRect();
    if(!width || !height)return ()=>{};
    const tall=width/height<2.1, h=tall?174:144,w=round(h*width/height);
    const p=paint(canvas,w,h), a=paint(ambient,w,h);
    const {box,int,rand,oval,glow,fir,cottage,gradient}=p;
    const ground=h-(tall?19:13), town=ground-25;
    const tree=round(w*(tall ? .934 : .475)), th=tall?57:91;
    const moon=round(w*(tall ? .105 : .64)), my=tall?95:30, radius=tall?10:13;
    const lights=[],chimneys=[];
    sky(p,night,town);
    glow(moon,my,36,"#ffda85ad");
    oval(moon,my,radius,radius,"#ffe699"); oval(moon-1,my-1,radius-1,radius-1,"#fff6cc");
    oval(moon+4,my-5,2,2,"#ffe9af"); oval(moon-4,my+4,3,2,"#ffe9af");
    ridge(p,town,tall?25:42,night?"#343e72":"#68669a","#c8c2f1",.6);
    ridge(p,town+3,26,night?"#1a385d":"#435b8b","#86a1d1",2.2);
    for(let i=-4;i<w;i+=int(2,5)){
      const y=town+4, top=int(5,18);
      for(let k=0;k<top;k++)box(i-k*.21,y-top+k,k*.42+1,1,night?"#15294e":"#354a76");
    }
    gradient(town,ground+5,[night?"#5c75ac":"#99b4d5","#e3f4ff"]);
    for(let x=-8;x<w+15;){
      const r=int(6,11),y=town+int(0,5);
      cottage(x,y,r,int(0,3));x+=r+int(5,13);
    }
    for(let x=-7;x<w+22;){
      const r=int(9,18),y=ground-int(10,15);
      cottage(x,y,r,int(0,3));
      if(rand()>.32)chimneys.push([x+r*.54,y-2*r-2]);
      for(let i=-r;i<=r;i+=4)lights.push([x+i,y-r*2+abs(i)+2,p.pick(bulbs)]);
      x+=r+int(17,32);
    }
    for(let i=0;i<w;i++){
      const top=ground-14+round(1.6*sin(i*.08)+sin(i*.024));
      box(i,top,1,h-top,night?"#92b3da":"#ccdef4");
      box(i,top,1,3,"#e5f4fc");
    }
    for(let i=0;i<w;i++)box(int(0,w),int(ground-10,h),int(1,6),1,p.pick([snow,"#bad8f7","#7497c858"]));
    for(const dir of [-1,1]){
      const edge=dir===1?0:w-1;
      fir(edge+dir*(tall?2:26),ground+2,tall?50:72);
      fir(edge+dir*4,ground+6,tall?62:109,true);
      if(!tall)p.lamp(edge+dir*52,ground+2);
    }
    fir(tree,ground,th,true,true);
    if(!tall) {
      p.lamp(tree-36,ground);
      p.lamp(tree+35,ground);
    }
    // The skyline has a separate particle layer so only moving pixels redraw.
    const flakes=Array.from({length:round(w*.42)},()=>[rand()*w,rand()*h,rand()*6+4,rand()*PI*2]);
    return t=>{
      a.ctx.clearRect(0,0,w,h);
      for(const [x,y,c] of lights) if(sin(t*2+x)>.1) {
        a.dot(x,y,c); if(sin(t*2+x)>.88)a.glow(x,y,3,c+"a0");
      }
      for(const [x,y] of chimneys)for(let j=0;j<3;j++){
        const d=(t*4+j*5)%15;
        a.oval(x+d*.38+sin(t+d*.4),y-d,1+d*.13,1+d*.1,"#fce8ed48");
      }
      a.spark(tree,ground-th-2,round(3+sin(3*t)*2),"#fffcda");
      for(let j=0;j<12;j++) {
        const f=.22+j*.055;
        if(sin(t*2.5+j*7)>.78)a.spark(tree+th*f*.24*cos(j*18),ground-th*(1-f),1,j%3?"#fffab0":snow);
      }
      const comet=(t+1.8)%11;
      if(comet<2.1) {
        const x=w*.82-comet*61, y=comet*19+2;
        for(let i=0;i<26;i++)a.dot(x+i,y-.31*i,i<7?"#ffe7a8":"#fff0bf77");
        a.spark(x,y,2);
      }
      for(const [x,y,s,f] of flakes){
        const left=(x+t*s*.27+sin(f+t)*2+w)%w,top=(y+t*s)%h;
        if(s>9.4)a.box(left,top,2,2,"#ffffffb5");
        else a.dot(left,top,s>7?snow:"#dcebffaa");
      }
    };
  }


  const threads={
    k:"#432740",b:"#7e3749",r:"#d72b4f",p:"#ff5b69",l:"#ffadb2",
    w:"#fffdf6",i:"#dcebf8",s:"#98b5dd",y:"#ffde6c",g:"#d78533",t:"#0c6257",m:"#31b087",
    c:"#84ead7",d:"#315377",a:"#a55c41",o:"#dc8956",f:"#ffbc7c",n:"#ffdfbd"
  };
  function stamp(rows) {
    const c=canvasOf(max(...rows.map(r=>r.length)),rows.length),ctx=c.getContext("2d");
    rows.forEach((line,y)=>[...line].forEach((v,x)=>{
      if(threads[v]) { ctx.fillStyle=threads[v];ctx.fillRect(x,y,1,1); }
    }));
    return c;
  }
  const stamps={
    hat:[
      "........bbbbb","......bbpppppbb","....bbppprrrrrrb","...bpppprrrrrrrrb",
      "..bppprrrrrbrrrbb","..bpppprrrbbrrb.b","..bpprrrrbbrrrb.sss",
      ".bpprrrrrbrrrbswwws",".bprrrrrrrrrrbswwws","brrrrrrrrrrrrrbsis",
      "brrrrrrrrrrrrrrb","sswwwwwwwwwwwwss","swwwwwwwwwwwwwws","swiiiwwwwwwwwwis",".ssssssssssssss"
    ],
    holly:[
      "..t...........t","..ttt.......ttt","ttmmmt.....tmmt.t",
      ".tmcmmt...tmmcmtt",".tmmcmtt.ttmcmmmt","..tttmmtttmmttt",
      "...tmmbbbbmmt","....tbpwrbrbb","....bprrrbpwrb",".....brrbbrrrb",
      "......bb..bbb"
    ],
    orb:[
      "....gggg","....gyyg","...bbbbbb","..bppppprb",".bplwprrrrb","bpwwprrrrrrb",
      "bplprrrrrrrb","brpyyryyryrb","brywwyywwyyb","brryyryyryrb",".brrrrrrrrb",
      ".bbrrrrrrbb","...bbbbbb"
    ],
    cane:[
      "....kkkkk","...kwwrrwk","..krrwwrwik","..krrikwwrk","..kiik.krwk",
      "..krrk..kk","..krrk",".kiiwk",".kwwik",".krrk","kiirk","kwwik","krrrk","krrk",".kk"
    ],
    bell:[
      "..bb....bb",".bprb..bprb",".brrrbbrrrb","..bbbrrbbb","....gggg",
      "...gywwyg","..gywwyyyg","..gywyyyyg","..gywyyyyg","..gyyyyyyg",
      ".gyyyyyyyyg","gggggggggggg","gywwyyyyyyyg",".gggggggggg",".....gg"
    ],
    stocking:[
      "...ssssssssss","..swwwwwwwwws","..swwwwwwwwis","...siiiiiiiss",
      "....brrrrrrb","....bprrrrrb","....bprwrrrb","....bpwwwrrb","...bprrwrrrb",
      "..brrrprrrrb",".bwwrrrrriib","bwwwprrrriib","bwiirrrrrrb",".bbirrrrbb","...bbbbb"
    ],
    pine:[
      ".....y","....yyy",".....y",".....t","....tmt","...tmmmt","..tmyrmmt",
      "....tmt","...tmymt","..trmmmmt",".ttmmyrmtt","...tmmmt","..tmyrmmt",".tmmmmmyyt",
      "tttmrmrmttt","....aaa"
    ],
    flake:[
      ".....d.d.....","......d......","..d...d...d..","...d..d..d...",
      ".dddd.d.dddd.",".....ddd.....","ddddddwdddddd",".....ddd.....",
      ".dddd.d.dddd.","...d..d..d...","..d...d...d..","......d......",".....d.d....."
    ]
  };
  const art=Object.fromEntries(Object.entries(stamps).map(([key,rows])=>[key,stamp(rows)]));
  // Compose just the transient Easter egg. The original chart stays untouched.
  function santaPortrait(portrait) {
    const {width:w,height:h}=portrait;
    const rise=round(h*.39), pad=round(w*.09);
    const c=canvasOf(w+2*pad,h+rise), ctx=c.getContext("2d");
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(portrait,pad,rise);
    const width=round(w*.8), height=round(width*art.hat.height/art.hat.width);
    ctx.translate(round(c.width*.5),rise+round(h*.16));
    ctx.rotate(.17);
    ctx.drawImage(art.hat,-round(width*.41),-round(height*.8),width,height);
    return c;
  }
  function decorations(style) {
    const tile=(key,c)=>style.setProperty("--winter-"+key,'url("'+c.toDataURL()+'")');
    for(const key of ["orb","cane","bell","stocking","pine","holly"])tile(key,art[key]);
    const motif=paint(canvasOf(156,96),156,96);
    motif.ctx.globalAlpha=.09;
    motif.ctx.drawImage(art.flake,20,19);motif.ctx.drawImage(art.flake,98,67);
    motif.spark(20,72,3,"#1fa897");motif.spark(97,22,2,"#1fa897");
    tile("motif",motif.ctx.canvas);
    const wool=paint(canvasOf(48,10),48,10);
    wool.box(0,0,48,10,"#a51f42"); wool.box(0,1,48,8,"#d5354e");
    for(let x=0;x<48;x+=2) {
      wool.dot(x,1,"#ffbd98"); wool.dot(x+1,8,"#ffbd98");
    }
    for(let x=4;x<48;x+=12){
      wool.spark(x,5,2,"#fff7db");
      for(const s of [-1,1])for(const d of [-1,1])wool.dot(x+s*2,5+d*2,"#fff7db");
      wool.box(x+5,4,2,2,"#ffdd80");
    }
    tile("wool",wool.ctx.canvas);
    const shimmer=paint(canvasOf(40,40),40,40);
    for(let j=0;j<4;j++)for(let i=0;i<4;i++) {
      const x=i*10+5,y=j*10+5;
      if((i===1 && j===2) || (i===3 && j===0)) {
        shimmer.spark(x,y,4,"#fff19b");
      } else {
        const color=bulbs[(i+2*j)%bulbs.length];
        shimmer.oval(x,y+1,3,3,"#15294c");
        shimmer.oval(x,y,3,3,color);
        shimmer.box(x-2,y-2,2,1,snow);
        shimmer.oval(x,y,1,1,"#3e415f");
      }
    }
    tile("shimmer",shimmer.ctx.canvas);
    const ledge=paint(canvasOf(110,15),110,15);
    for(let x=0;x<110;x++){
      const y=6+round(2*sin(x*.12)+1.45*cos(x*.24));
      ledge.box(x,y,1,16,"#ebf6ff");
      ledge.box(x,y,1,3,snow);
      if(x%9<4)ledge.dot(x,11,"#b8d5ec");
    }
    tile("ledge",ledge.ctx.canvas);
  }

  function valley(c,night) {
    const w=round(innerWidth/2.5),h=round(innerHeight/2.5);
    const p=paint(c,w,h,746);
    const {gradient,box,dot,rand,int,fir,oval}=p;
    if(night)sky(p,true,h*1.14);
    else gradient(0,h,["#c1e1f3","#d7eff8","#ffefe0","#9ed4de"]);
    for(let i=0;i<w*h/650;i++){
      const x=int(0,w),y=int(0,h);
      if(rand()<.27)p.spark(x,y,1,night?"#ffeba5":"#fff");
      else dot(x,y,night?"#93adc8":"#fff");
    }
    const baseline=h*.86;
    ridge(p,baseline,round(h*.22),night?"#253c65":"#9fbfd7",night?"#6972a0":"#fff",7);
    for(let x=-10;x<w+20;x+=int(5,13))fir(x,baseline+7,int(14,42));
    gradient(baseline-1,h,night?["#4e6892","#afbedd"]:["#cbe5ed","#ffffff"]);
    for(let x=-6;x<w+22;x+=int(30,50)) {
      const y=baseline+int(8,17);
      p.cottage(x,y,int(11,23),int(0,3));
      fir(x-15,y+2,int(21,49),true);
    }
    for(const dir of [-1,1]) {
      const x=dir===1?0:w-1;
      const size=min(144,round(h*.41));
      fir(x+dir*27,h-11,size*.72,true);
      fir(x+dir*2,h-7,size,true,w>390);
      if(w>560) p.lamp(x+dir*46,h-8);
      for(let i=0;i<7;i++)oval(x+dir*i*19,h+1,24,int(4,9),snow);
    }
    for(let j=0;j<round(w*.24);j++)box(int(0,w),int(baseline+10,h),int(1,5),1,"#fff6");
  }
  function postcard(c) {
    const w=round(c.clientWidth/2), h=46;
    const p=paint(c,w,h);
    for(let i=0;i<w;i+=p.int(21,36)){
      p.fir(i,h-4,p.int(16,29),true);
      if(i>w*.17 && i<w*.83)p.cottage(i+12,h-4,p.int(7,13),p.int(0,3));
    }
    p.fir(w*.5,h-2,36,true,true);
    p.lamp(w*.5-30,h-4); p.lamp(w*.5+30,h-4);
    p.present(w*.5-17,h-2,5,1); p.present(w*.5+16,h-2,4,0);
    for(let i=0;i<w;i++)p.box(i,h-3+sin(i/12),1,4,"#f9fcff");
  }
  function garland(c) {
    const w=round(innerWidth/2), h=13;
    const p=paint(c,w,h);
    const count=max(2,round(w/96)), step=w/count;
    const lights=[];
    for(let x=0;x<w;x++) {
      const u=x/step, y=1+round(5*sin((u-floor(u))*PI));
      p.box(x,y-1,1,2,"#144845");
      if(x%5===0) p.dot(x,y-1,"#2a856a");
      if(x%12===5) lights.push([x,y,bulbs[floor(x/12)%bulbs.length]]);
    }
    const wire=canvasOf(w,h);
    wire.getContext("2d").drawImage(c,0,0);
    return t=>{
      p.ctx.clearRect(0,0,w,h); p.ctx.drawImage(wire,0,0);
      for(const [x,y,v] of lights){
        p.box(x-1,y,2,2,"#28403a");
        p.ctx.globalAlpha=.8+.2*sin(t*3+x);
        p.glow(x,y+3,5,v+"ce");
        p.box(x-2,y+2,4,2,v);p.box(x-1,y+1,2,4,v); p.dot(x-1,y+2,snow);
      }
      p.ctx.globalAlpha=1;
    };
  }
  function mount($) {
    const root=document.documentElement;
    let installed=false,frame=0,lights,previous=0,elapsed=0,nextLamp=0;
    let sheet,flakes,geometry;
    function render(t) {
      const {ctx,w,h,box,spark}=sheet;
      ctx.clearRect(0,0,w,h);
      for(const f of flakes){
        const x=(w+f.x+8*sin(f.angle+t*.7)+t*f.speed*.42)%w;
        const y=(h+f.y+t*f.speed)%h;
        const edge=x<max(w*.055,10)||x>w-max(w*.055,10);
        ctx.globalAlpha=edge ? .92 : .34;
        if(edge && f.big)spark(x,y,1);
        else box(x,y,f.big?2:1,f.big?2:1,snow);
      }
      ctx.globalAlpha=1;
      if(t>=nextLamp){ lights(t);nextLamp=t+.12; }
    }
    function tick(now) {
      frame=requestAnimationFrame(tick);
      if(now-previous<42)return;
      elapsed+=min(75,now-previous)/1000;
      previous=now;
      render(elapsed);
    }
    function sync() {
      cancelAnimationFrame(frame);
      previous=0;
      if(root.dataset.theme!=="noel" || document.hidden || document.querySelector("dialog[open]"))return;
      if(root.dataset.motion==="on")frame=requestAnimationFrame(tick);
    }
    function refresh() {
      if(root.dataset.theme==="noel") {
        if(!installed){decorations(root.style);installed=true;}
        const night=root.dataset.tone==="dark";
        const key=[innerWidth,innerHeight,night].join();
        if(key!==geometry){
          geometry=key;
          valley($("snow-valley"),night);
          postcard($("winter-post"));
          lights=garland($("light-string"));
          sheet=paint($("snowfall"),round(innerWidth/2),round(innerHeight/2),541);
          flakes=Array.from({length:min(210,round(innerWidth*innerHeight/7500))},()=>({
            x:sheet.rand()*sheet.w,y:sheet.rand()*sheet.h,speed:sheet.int(7,24),
            big:sheet.rand()<.16,angle:sheet.rand()*PI*2
          }));
          nextLamp=0;
          render(elapsed);
        }
      }
      sync();
    }
    window.addEventListener("resize",refresh);
    document.addEventListener("visibilitychange",sync);
    const observer=new MutationObserver(sync);
    document.querySelectorAll("dialog").forEach(m=>observer.observe(m,{attributes:true,attributeFilter:["open"]}));
    let reveal, ripple;
    function changeTheme(target,apply) {
      // A pending snapshot already reveals the live page. Reuse it for a
      // second selection rather than racing two browser captures.
      if(reveal) { apply(); return; }
      ripple?.cancel();
      const winter=target==="noel" || root.dataset.theme==="noel";
      if(!winter || root.dataset.motion==="off" || document.hidden) {
        apply();
        return;
      }
      const button=$("theme-toggle").getBoundingClientRect();
      const x=round(button.left+button.width/2),y=round(button.top+button.height/2);
      const reach=Math.ceil(Math.hypot(max(x,innerWidth-x),max(y,innerHeight-y)));
      const origin=x+"px "+y+"px";
      // Avoid snapping a long, scrolled list (unstable on mobile WebKit).
      // Gecko can also paint the bead backing over both snapshots.
      if(scrollY>0 || !document.startViewTransition || CSS.supports("-moz-appearance:none")) {
        const trail=CSS.registerProperty && Element.prototype.animate &&
          CSS.supports("mask-image:radial-gradient(black,transparent)");
        root.classList.toggle("bead-change",!!trail);
        apply(); // Keep the live landscape wipe.
        if(!trail)return;
        const band=document.createElement("div");
        band.className="bead-trail";
        band.setAttribute("aria-hidden","true");
        band.style.setProperty("--sweep-from",origin);
        document.body.append(band);
        const wave=band.animate([{"--sweep-radius":"0px"},{"--sweep-radius":reach+44+"px"}],
          {duration:740,easing:"cubic-bezier(.37,.05,.37,1)"});
        ripple=wave;
        wave.onfinish=wave.oncancel=()=>{
          band.remove();
          if(ripple===wave) {
            root.classList.remove("bead-change");
            ripple=null;
          }
        };
        return;
      }
      root.style.setProperty("--sweep-from",origin);
      root.style.setProperty("--sweep-to",reach+"px");
      root.classList.add("snow-change");
      const current=document.startViewTransition(apply);
      reveal=current;
      // A hidden tab or a resized viewport can skip the animation.
      // The update callback and finished promise still run in that case.
      current.ready.catch(()=>{});
      current.finished.finally(()=>{
        if(reveal!==current)return;
        root.classList.remove("snow-change");
        root.style.removeProperty("--sweep-from");
        root.style.removeProperty("--sweep-to");
        reveal=null;
      });
    }
    return {refresh,changeTheme};
  }
  window.BeadWinter={mount,landscape,santaPortrait};
})();
