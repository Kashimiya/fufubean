// Paint the landscape on a low-resolution pixel grid. Only the small details
// (petals, lights, windmill blades, etc.) are repainted while the scene is in view.
(() => {
  "use strict";
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  window.paintLandscape = function (canvas, ambient, theme, night) {
    if (theme==="noel") return window.BeadWinter.landscape(canvas,ambient,night);
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return () => {};
    const tall = width / height < 1.95;
    const H = tall ? 172 : 136;
    const W = Math.round(width / height * H);
    const ground = H - (tall ? 20 : 15);
    const horizon = ground - (tall ? 25 : 19);
    const coast = theme === "soda", space = theme === "orbit", maple = theme === "maple";
    const rnd = random(6403), between = (lo, hi) => Math.floor(rnd() * (hi - lo + 1)) + lo;
    const pick = list => list[Math.floor(rnd() * list.length)];
    const colors = (day, dark) => (night ? dark : day).split(" ").map(c => "#" + c);
    const {round, sin, cos, PI, max, min, floor, abs} = Math;
    const tau = 2 * PI;
    const motion = [];
    canvas.width = ambient.width = W;
    canvas.height = ambient.height = H;
    let ctx = canvas.getContext("2d", {alpha:false});
    let lastInk;
    const box = (x, y, w, h, color) => {
      if (lastInk !== color) ctx.fillStyle = lastInk = color;
      ctx.fillRect(round(x), round(y), round(w), round(h));
    };
    const dot = (x,y,c) => box(x,y,1,1,c);
    function oval(cx, cy, rx, ry, color) {
      for (let y = -floor(ry); y <= ry; y++) {
        const dx = round(rx * Math.sqrt(1 - (y * y) / (ry * ry + .1)));
        box(cx-dx, cy+y, dx*2+1, 1, color);
      }
    }
    function line(x, y, dx, dy, color, thickness = 1) {
      const n = max(1,round(max(abs(dx),abs(dy))));
      for(let j=0;j<=n;j++) box(x+dx*j/n,y+dy*j/n,thickness,thickness,color);
    }
    function gradient(y, end, steps) {
      const g = ctx.createLinearGradient(0,y,0,end);
      steps.forEach((c,i) => g.addColorStop(i/(steps.length-1), c));
      box(0,y,W,end-y,g);
    }
    function glint(x,y,r,c) {
      box(x-r,y,r*2+1,1,c); box(x,y-r,1,r*2+1,c);
      if (r > 2) box(x-1,y-1,3,3,c);
    }

    const sky = space ? colors("9c97ff b9acff e2c1fb ffd1e9 fff1d4","151147 262270 493d9e 914db5 f184bb") :
      coast ? colors("68cffa 96e7ff ccf9ff fffad5","11214c 163e76 215c90 54adc1") :
      maple ? colors("ffb399 ffd198 ffe2ad fff2d2","241b49 533163 ac516c ff9c6e") :
      colors("87c8ff aadaff d5ecff ffefed","181741 293575 6868ac d798c7");
    gradient(0,H,sky);

    // A moon, the sun or a ringed planet in the gap between title and actors.
    const middle = round(W * (tall ? .27 : .485));
    function skyObjects() {
      const stars = night || space;
      const starColors = colors("ffffff ffffe7 ffffff","fffef5 bcc7fb ffe0b4 bfb7ff");
      for(let i=0;i<W*(stars ? .52 : .037);i++) {
        const x = between(1,W-2), y = between(2,horizon-16), phase = rnd()*tau;
        const size = rnd() < .06 ? 2 : rnd() < .17 ? 1 : 0;
        const c = pick(starColors);
        if (size) motion.push(t => glint(x,y,max(0,round((sin(t*2.3+phase)+.52)*size*.67)),c));
        else dot(x,y,c);
      }
      if(space) {
        const x = tall ? round(W*.11) : middle+5, y = tall ? 98 : 37, r = tall ? 10 : 22;
        const planet = colors("ffe8c0 ffc4ce ffa8cb f887c8 ffecf0","ffe5af ffa7b1 e16eac b755aa fff2c9");
        for(let i=6;i>0;i--) oval(x,y,r+i,r+i,"#ffffff09");
        // Back and front halves of the same tilted orbit.
        const ring = half => {
          for (let i=0;i<300;i++) {
            const a = i/300*PI + half, dx = cos(a)*r*1.67, dy = sin(a)*r*.28-dx*.34;
            box(x+dx, y+dy,2,2,planet[4]);
            dot(x+dx,y+dy+2,planet[1]);
            dot(x+dx*1.12,y+dy*1.12,"#faedffab");
          }
        };
        ring(PI);
        oval(x,y,r,r,planet[0]);
        for(let j=-r+2;j<r;j++) {
          const dx=round(Math.sqrt(r*r-j*j));
          for(let i=-dx+1;i<dx;i++) {
            const a = (j+i*.42+i*i*.005)/r;
            const band = a > .5 ? 3 : a > .11 || (a>-.1 && a<.02) || (a<-.39 && a>-.48) ? 2 : 1;
            if (a > -.82) dot(x+i,y+j,planet[band]);
          }
        }
        ring(0); glint(x-r,y-5,3,"#fff");
        const x2 = round(W*.87);
        oval(x2,20,6,6,planet[0]); oval(x2+1,19,5,5,planet[1]);
      } else if (night || maple) {
        const x = tall ? round(W*.13) : middle+5, y = tall ? 100 : 31;
        for(let i=8;i>0;i--) oval(x,y,12+i*2,12+i*2,"#fff0bf0a");
        oval(x,y,12,12,night ? "#fff4cc":"#ffffe5");
        if(night) {
          oval(x+4,y-4,2,2,"#ffe4b2"); oval(x-4,y+6,1,1,"#ffe4b2");
          dot(x+4,y,"#ffe4b2");
        }
      }
      if(stars) motion.push(t => {
        const d = t%12;
        if(d<1.25) {
          const x = W*.88-d*86, y = d*40 - 3;
          for(let i=1;i<26;i++) dot(x+i,y-i*.46, i<9?"#fffce9":"#fffefa66");
          glint(x,y,1,"#fff");
        }
      });
    }
    skyObjects();

    // Paint overlapping banks of sunlit cumulus with stepped, shaded edges.
    const cloudInk = space ? colors("c598e8 e4acf1 f8c4ee ffe7ed","463277 663f97 a157ab eb8ac2") :
      coast ? colors("91d7ef beedfb e1f9ff fffefd","275182 386694 5984ac 80b4c4") :
      maple ? colors("f3ac94 ffbaa3 ffdfb7 fff7d5","6d375f a7506c db7473 ffa57a") :
      colors("bfd3fa d9e6ff f4f5ff ffffff","404782 5a5a9b 7671b1 af9bcf");
    function cloud(x,y,rx,ry) {
      const lobes = [];
      const n = max(4,round(rx/6));
      for(let i=0;i<=n;i++) {
        const k=(i/n)*2-1;
        const size=(.15+(1-k*k)*(.32+rnd()*.53))*ry;
        lobes.push([round(x+k*rx*.87),round(y-size*.38),max(2,round(size*.8)),max(1,round(size*.71))]);
      }
      lobes.sort((a,b)=>b[3]-a[3]);
      for (const [cx,cy,w,h] of lobes) {
        oval(cx,cy,w,h,cloudInk[1]);
        oval(cx,cy-1,w,max(h*.85,1),cloudInk[2]);
        oval(cx-w*.18,cy-h*.28,max(w*.8,1),max(h*.68,1),cloudInk[3]);
      }
      for(let j=0;j<rx*.36;j++) {
        const px=x+between(-rx,rx), py=y-between(-2,round(ry*.17));
        oval(px,py,between(2,8),between(1,3),pick(cloudInk.slice(1,4)));
      }
      for(let j=0;j<6;j++) box(x+between(-rx-6,rx),y+between(-2,5),between(3,round(rx*.67)),1,cloudInk[2]);
    }
    if (!space) {
      for(let i=0;i<W/19;i++) {
        const x=between(-10,W), y=between(4,horizon-20);
        box(x,y,between(3,16),1,night?"#ffe8ff24":"#ffffff54");
      }
      cloud(W*.07, tall ? 56:45,39,19);
      cloud(W*.345, tall ? 92:31,25,9);
      cloud(W*.8, tall ? 56:38,54,22);
      cloud(W*.62, tall ? 82:15,22,7);
    }
    for(let x=-10;x<W+50;x+=between(22,42)) {
      const y = horizon - between(6,12), r = between(21,47);
      box(x-r,y+3,r*2,10,cloudInk[1]);
      cloud(x,y,r,between(8,25)+floor(28*abs(x/W-.5)));
    }
    for(let j=0;j<W*.14;j++)
      box(between(0,W),horizon-between(0,10),between(4,23),1,pick(cloudInk.slice(1,3)));

    function hills(y, amplitude, ink, seed) {
      let variation = 0;
      for(let x=0;x<W;x++) {
        variation = variation*.9+(rnd()-.5)*1.5;
        const top = round(y-amplitude*(.46+.31*sin(x*.047+seed)+.11*sin(x*.1)+.07*cos(x*.22))-variation);
        box(x,top,1,ground-top,ink);
      }
    }

    function water() {
      const sea = coast ? colors("43bfda 63dcec 80eedc b2ffe8 effffe","3263a3 35589d 2984aa 56c7c3 a8f1f0") :
        colors("83c9ed bbe6f7 f9fcff","514f97 7470ba e7dfff");
      gradient(horizon, ground+3, sea.slice(0,-1));
      box(0,horizon,W,1,sea.at(-1));
      for(let i=0;i<W*.55;i++) {
        const x = between(1,W-1), y=between(horizon+1,ground-1);
        const w = between(1,7), a = rnd()*tau;
        if(rnd() < .31) motion.push(t => {
          if(sin(t*2+a)>.08) box(x+sin(t+a)*3,y,1+sin(t*2+a)*w,1,sea.at(-1));
        }); else box(x,y,w,1,pick(sea.slice(1)));
      }
      if(coast) {
        for(let x=0;x<W;x++) {
          box(x,ground-3+sin(x*.11)+sin(x*.2),1,2,sea.at(-1));
        }
      }
    }
    function windmill(x, y, small) {
      const stem = colors("917697 ffb3ab fff6ee 937993 d76281 ffeccc","5d5083 9980b6 ddbcdc 524773 b24785 ffe99e");
      const s = small ? .63 : 1;
      const h = round(19*s), hub = y-h;
      for(let i=0;i<h;i++) {
        const r = round((3+i/7)*s);
        box(x-r,hub+i,2*r+1,1,stem[0]);
        box(x-r+1,hub+i,2*r-1,1,stem[1]);
        box(x-r+1,hub+i,r+1,1,stem[2]);
      }
      box(x-1,y-5,3,5,stem[3]); dot(x+1,y-3,stem[5]);
      box(x-2,hub+5,2,3,night?stem[5]:stem[3]);
      for(let j=0;j<6;j++) {
        const w=round((j+1)*s);
        box(x-w,hub+j-6,2*w+1,1,stem[4]); box(x-w,hub+j-6,w,1,stem[1]);
      }
      motion.push(t => {
        for(let i=0;i<4;i++) {
          const a=t*.42+i*PI/2+.35, dx=cos(a)*s, dy=sin(a)*s;
          line(x,hub,dx*15,dy*15,stem[3]);
          for(let k=1;k<=3;k++) line(x+dx*5-k*dy,hub+dy*5+k*dx,dx*10,dy*10,k<3?stem[2]:stem[1]);
        }
        oval(x,hub,1.5,1.5,stem[3]); dot(x,hub,stem[5]);
      });
    }
    function meadow() {
      const hillsInk = colors("c6c5ed a4b9e4 88b1d9 7da4cd","625994 554f8b 474984 404681");
      if(!coast) hills(horizon,16,hillsInk[0],3);
      hills(horizon+3,coast?8:13,hillsInk[1],.8);
      if(!coast) hills(horizon+6,14,hillsInk[2],5);
      water();
      const cx = middle+(tall ? 0 : 3), y=horizon+(coast?7:4);
      const island = coast ? colors("7bbda9 79d7ae b9eb9e 5f9da6","2a5479 3c81a0 59adab 273e67") :
        colors("7ebc9d a4dba0 d3eb9e 75a3a5","374773 4d7495 809dac 2d335d");
      for(let x=-35;x<=35;x++) {
        const h=round(9*(1-x*x/1225)+rnd());
        if(h<1) continue;
        box(x+cx,y-h,1,h,island[3]);
        box(x+cx,y-h,1,max(1,h-2),island[0]);
        box(x+cx,y-h,1,min(2,h),island[2]);
      }
      for(let i=0;i<13;i++) {
        const dx = between(-28,28), j = round(y-7+abs(dx)*.15);
        oval(cx+dx,j,between(2,6),between(3,6),island[0]);
        oval(cx+dx-1,j-2,between(2,4),between(2,5),island[1]);
      }
      if (!coast) windmill(cx,y-8,tall);
      else lighthouse(cx,y-7);
    }

    function lighthouse(x, y) {
      const ink = colors("567ba1 fdf9e6 bad5de fa696e db5380 ffee8b","272c5d d3d1ed 857ebc d7546d 813467 ffee84");
      const h=tall?18:28;
      for(let i=1;i<=h;i++) {
        const r=round(3+i/h*2), stripe = floor((i-1)/6)%2;
        box(x-r,y-h+i,r*2+1,1,ink[0]);
        box(x-r+1,y-h+i,r*2-1,1,ink[1+stripe*2]);
        box(x+r-2,y-h+i,2,1,ink[2+stripe*2]);
        if(i%9===3) box(x-1,y-h+i,2,2,ink[0]);
      }
      const top = y-h;
      box(x-3,top-5,7,6,ink[0]); box(x-2,top-4,5,4,ink[5]); box(x,top-4,1,4,ink[0]);
      box(x-5,top,11,2,ink[0]); box(x,top-11,1,5,ink[0]);
      for(let i=0;i<=4;i++) box(x-i,top-9+i,i*2+1,1,ink[3]);
      motion.push(t => {
        const dx = cos(t*.9);
        for(let j=1;j<50;j++) {
          const hh=round(j*.12);
          box(x+dx*j,top-3-hh,1,1+hh*2,night?"#fff7b414":"#ffffff0a");
        }
        if(abs(dx)<.35) glint(x,top-3,3,"#fffeca");
      });
      const boat = (x,y,n) => {
        const hull = ["#71658c","#ffe2a3","#f8ffff"];
        line(x,y,-n,0,hull[0],2); line(x-1,y+2,-n+3,0,hull[0]);
        line(x-n/2,y-2,0,-n,hull[0]);
        for(let i=1;i<=n;i++) {
          box(x-n/2-floor(i*.53),y-n-2+i,floor(i*.53),1,hull[2]);
          box(x-n/2+1,y-n-2+i,floor(i*.43),1,hull[1]);
        }
      };
      motion.push(t => boat((W*.24+t*1.5)%W, horizon+8+sin(t*1.3),9));
    }

    function cosmos() {
      const edge = colors("ae87dd 8c7aca 7864bd 6257ae af9be0","38276c 382676 2c215f 211b51 7655b5");
      hills(horizon-6,14,edge[0],2);
      hills(horizon+2,18,edge[1],5);
      for(let x=0;x<W;x+=between(3,8)) {
        const h=between(6,23), w=between(4,12);
        box(x,horizon-h,w,h+3,edge[2]);
        if(rnd()>.8) {
          box(x+2,horizon-h-6,1,6,edge[2]);
          dot(x+2,horizon-h-6,"#fff2a1");
        }
        for(let j=2;j<h;j+=3) for(let i=1;i<w;i+=3) {
          if(rnd()>.47) box(x+i,horizon-h+j,1,2,pick(["#ffe799","#ffb6e3",edge[4]]));
        }
      }
      gradient(horizon,ground+3,[edge[2],edge[1]]);
      for(let j=0;j<3;j++) {
        const y=horizon+7+j*2;
        box(0,y,W,1,edge[3]);
        for(let x=3;x<W;x+=44) {
          line(x,y,0,18,edge[3],3); line(x-9,y,9,9,edge[3]); line(x+9,y,-9,9,edge[3]);
        }
      }
      const train = colors("6e589b fff7ff e88eca ffdd85 f579ac","393156 b19ed8 a562ca ffee98 e569af");
      motion.push(t => {
        const x=round(W-(t*9+W*.44)%(W+144)), y=horizon+6;
        for(let i=0;i<4;i++) {
          const a=x+i*33;
          box(a+2,y-10,27,11,train[0]); box(a,y-9,32,7,train[0]);
          box(a+1,y-9,30,7,train[1]); box(a+1,y-4,30,2,train[4]);
          for(let j=0;j<5;j++) {
            box(a+2+j*6,y-8,4,4,train[2]); box(a+2+j*6,y-8,3,3,train[3]);
          }
          if(i===0) { box(a-1,y-5,3,3,train[3]); glint(a,y-4,1,"#fff"); }
        }
      });
    }

    function cottages() {
      const m = colors("efa193 dd8691 bb6c81 955d75 b65a62 de655a f8835e fff0ca fecc94","ab5975 7d4166 5b365c 402951 763255 9c4458 e36570 ffda80 d18a76");
      hills(horizon-7,22,m[0],1.3); hills(horizon,20,m[1],.47);
      gradient(horizon-4,ground,[m[1],m[2]]);
      function house(x,y,w,h,shade) {
        const peak = round(w*.78);
        box(x-w,y-h,w*2+1,h,m[shade]);
        box(x+1,y-h,w,h,m[shade+1]);
        box(x+floor(w*.4),y-h-peak+1,3,peak,m[4]);
        box(x+floor(w*.4)-1,y-h-peak,5,2,m[3]);
        for(let j=0;j<peak+2;j++) {
          const ww = round(j*w/peak);
          box(x-ww,y-h-peak+j,ww*2+1,1,m[6]);
          box(x-ww,y-h-peak+j,ww,1,m[5]);
          if(j>2) box(x-ww+3,y-h-peak+j,(ww-3)*2+1,1,m[shade]);
        }
        line(x-w-1,y-h+1,w+1,-peak-2,m[3],2); line(x,y-h-peak-1,w+1,peak+2,m[3],2);
        box(x-1,y-h-2,3,3,m[3]); dot(x,y-h-1,m[7]);
        for(let i=-w+2;i<w-3;i+=5) {
          box(x+i,y-h+4,4,6,m[3]); box(x+i+1,y-h+5,2,4,m[7]);
          box(x+i,y-h+7,4,1,m[4]);
        }
        box(x-2,y-7,5,7,m[3]); box(x-1,y-6,3,2,m[7]);
      }
      for(let x=-6;x<W+22;x+=between(13,23)) house(x,horizon+4,between(6,11),between(8,17),1);
      const cx = middle+(tall ? 0 : 6);
      house(cx+16,horizon+10,11,18,1);
      house(cx-7,horizon+10,14,22,7);
      const smoke=night?"#ffe2c64f":"#fffcdacc";
      motion.push(t=>{
        for(let i=0;i<4;i++) {
          const d=(t*3+i*5)%20;
          oval(cx-1+d*.48+sin(.5*d),horizon-24-d,max(1,round(3-d/7)),1.6,smoke);
        }
      });
      hills(horizon+15,12,m[2],5.9);
      for(let x=0;x<W;x+=7) {
        box(x,ground-8,2,10,m[3]); box(x,ground-7,7,1,m[3]);
      }
    }

    if(space) cosmos();
    else if(maple) cottages();
    else meadow();


    const flowers = maple ? colors("ad495c d4554d f76539 ff9850 ffc65f ffea89","632952 963959 c34e57 e76a4d ff9958 ffca6d") :
      colors("bf669b e785ae f69fc3 ffbbd3 ffdaeb fff0f4","603777 813e83 a55195 c863a0 e985b4 ffadd0");
    const leaf = coast ? colors("2c8a88 3da68d 62cb99 7ae996 c4fa90","19446a 215880 347e93 53b5a3 93daaa") :
      maple ? colors("974659 c86049 e68642 f7ad58 ffe285","673455 933752 aa4e47 d87a52 f3ae65") :
      colors("449490 59b692 84d58c aee788 d7f987","254263 345a80 47868d 63ab9e 9dd7b4");

    // Lumps of shaded blossoms. The outside clusters are separately lit so
    // that the silhouette stays crisp at narrow and ultra-wide aspect ratios.
    function foliage(x,y,rx,ry,ink) {
      const sections=[];
      for (let j=0;j<rx*.9;j++) {
        const angle=rnd()*tau, d=Math.sqrt(rnd());
        sections.push([round(x+cos(angle)*rx*d),round(y+sin(angle)*ry*d),between(4,9)]);
      }
      sections.push([x,y,min(ry+2,rx)]);
      sections.sort((a,b)=>a[1]-b[1]);
      for(const [xx,yy,r] of sections) oval(xx,yy,r+1,round(r*.8)+1,ink[0]);
      for(const [xx,yy,r] of sections) {
        const bias=rnd()>.28?1:0, h=round(r*.77);
        oval(xx,yy,r,h,ink[bias+1]);
        oval(xx-1,yy-2,r-1,h-1,ink[bias+2]);
        for(let i=0;i<r*.9;i++) {
          const dx=between(-r,r-1), dy=between(-h,h);
          const inkIndex=dy<0?bias+3:bias+1;
          const c=ink[min(ink.length-1,max(0,inkIndex+between(-1,1)))];
          box(xx+dx,yy+dy,between(1,3),1,c);
          if(rnd()>.45) box(xx+dx+1,yy+dy-1,2,1,c);
        }
      }
      for(let j=0;j<rx*ry*.17;j++) {
        const xx=between(-rx,rx)+x, yy=between(-ry,ry)+y;
        const c=ink[between(2,ink.length-1)];
        box(xx,yy,between(1,3),1,c);
        if (rnd()>.68) box(xx-1,yy-1,2,1,c);
      }
    }
    function tree(side) {
      const left=side===1, edge=left?0:W-1;
      const m = max(.5,min(1.5, W/540));
      const xx = v => edge+side*round(v*m);
      const bark = colors("674967 8d536a c37779 f29989","302351 503160 78416e a6517d");
      const amount = left ? .68:1;
      const base = left?-3:8;
      // Boughs and a crooked trunk.
      for(let y=ground;y>8;y--) {
        const u=ground-y;
        const x=base+sin(u*.063)*4+u*.058+(u>65 ? (u-65)*.25 : 0);
        const w=max(5,round(10-.041*u));
        for(let i=-w;i<=w;i++) {
          const shade = i===w||i===-w?0:i>w*.65?3:i+sin(y*.18)*2>-2?2:1;
          box(xx(x+i),y,Math.ceil(m),1,bark[shade]);
        }
        if(rnd()<.52) box(xx(x+between(-w+1,w-1)),y,1,between(1,5),pick(bark.slice(0,3)));
      }
      const fork=(x,y,dx,dy,r)=>{
        line(xx(x),y,dx*m*side,dy,bark[0],r);
        line(xx(x)+1,y,dx*m*side,dy,bark[2],max(1,r-2));
      };
      fork(6,67,26*amount,-26,7); fork(6,50,47*amount,-10,5);
      fork(34*amount,44,24*amount,-21,4); fork(17,39,4,-20,5);
      fork(6,82,17*amount,-16,4); fork(18*amount,72,14*amount,-2,3);
      foliage(xx(5),64,round(11*m),10,flowers);
      foliage(xx(28*amount),61,round(10*m*amount),6,flowers);
      foliage(xx(13),41,round(16*m),9,flowers);
      foliage(xx(37*amount),30,round(21*amount*m),10,flowers);
      foliage(xx(64*amount),16,round(21*amount*m),11,flowers);
      foliage(xx(98*amount),-3,round(25*amount*m),9,flowers);
      foliage(xx(43*amount),4,round(29*amount*m),14,flowers);
      foliage(xx(8),9,round(35*m),23,flowers);
      for(let k=0;k<45;k++) {
        const d=between(8,round(amount*107)), py=round(82-d*.7+rnd()*19);
        if(py<2)continue;
        const dx=xx(d*(.56+rnd()*.5));
        box(dx,py,2,1,pick(flowers.slice(1,5))); dot(dx-1,py+1,flowers[4]);
      }
    }
    function palm(side) {
      const x=side===1?-4:W+4, y=ground;
      const wood=colors("776077 ae796b f5ac76","2d325f 694668 a4767c");
      let top = 0;
      for(let i=0;i<92;i++) {
        const dx=(i*.53-i*i*.003)*side;
        const w=round(7-i/26);
        top=round(x+dx);
        box(top-w,y-i,w*2,1,wood[0]); box(top-w+1,y-i,w*2-2,1,wood[1]);
        box(top,y-i,w-1,1,i%6>1?wood[2]:wood[1]);
      }
      for(let j=0;j<8;j++) {
        const a=j/8*tau, vx=cos(a)*between(40,60), vy=sin(a)*between(34,57)+17;
        for(let i=0;i<50;i++) {
          const t=i/50, px=top+vx*t, py=y-92+vy*t-12*sin(t*PI), w=round((1-t)*7);
          if(i%6===1) continue;
          line(px,py,-sin(a)*w,cos(a)*w+1,leaf[1],2);
          line(px,py,sin(a)*w,-cos(a)*w,leaf[2],2);
          dot(px,py,leaf[4]);
        }
      }
      for(let i=0;i<3;i++) oval(top+between(-6,6),y-90+between(-3,4),3,4,wood[0]);
    }
    function crystals(x,y,dir) {
      const crystal=colors("9455c9 cb7cee fab5ff eef0ff 7a70dc a5aeff 91deff","512fa0 9056d5 f588ff fff3ff 4b3a9e 7458da 62b7f4");
      for(let i=0;i<12;i++) {
        const d=between(1,52), h=round((59-d)*(.4+rnd()*.7)), w=max(2,round(h*.22)), idx = rnd()>.5?0:4;
        const dx=between(-5,12);
        for(let j=0;j<h;j++) {
          const r = min(w,round((h-j)*.65));
          const cx=x+dir*(d+dx*j/h);
          box(cx-r,y-j,r*2+1,1,crystal[idx]);
          box(cx-r,y-j,r+1,1,crystal[idx+1]);
          if(j>h-w*1.5) box(cx,y-j,r,1,crystal[idx+2]);
          dot(cx-r,y-j,crystal[3]);
        }
        glint(x+(d+dx)*dir,y-h,1,"#fff");
      }
    }
    for(const side of [1,-1]) {
      const x = side===1?0:W-1;
      if(space) crystals(x,ground,side);
      else {
        if(coast) palm(side); else tree(side);
        foliage(x+side*4,ground-7,round(min(38,W*.052)),12,leaf);
        foliage(x+side*round(min(40,W*.09)),ground-2,12,6,leaf);
      }
    }

    function groundCover() {
      const grass = coast ? colors("f8bb77 fbd491 ffe4ac fff2c7 fcfedd","b17287 cc8a8a daac91 f8d4a0 fbe5ad") :
        space ? colors("7954b9 a16cde ba8cf2 dda4ff f3ceff","2e1c69 583496 7142ab 9a61db cd88ed") : leaf;
      for(let x=0;x<W;x++) {
        const y=ground+round(sin(x*.081)*.8)-between(0,2);
        box(x,y,1,H-y,grass[2]);
        box(x,y,1,3,grass[3]);
        if(!coast && rnd()<.35) {
          line(x,y+1,between(-2,2),-between(2,4),pick(grass.slice(2)));
        }
      }
      for(let j=0;j<W*1.12;j++) {
        const x=between(0,W), y=between(ground+1,H-1);
        const col=pick(grass.slice(1));
        box(x,y,between(1,4),1,col);
        if(!coast && rnd()<.22) {dot(x-1,y-1,col); dot(x+1,y-2,col);}
      }
      // Framing flowers, leaf tufts and scattered petals.
      for(let j=0;j<W*.135;j++) {
        const x=between(0,W-2), y=between(ground+1,H-1);
        const col=space?pick(["#ffe887","#ffc4ff","#86e9ff"]):maple?pick(flowers):pick(["#fffef5","#fffac1","#fff","#ffc6df"]);
        if(coast) {
          box(x,y,2,1,col); if(j%11===0)glint(x,y,1,col);
        } else if(rnd()<.54) {
          const stem=between(2,5);
          box(x,y-stem,1,stem,grass[0]); dot(x+1,y-1,grass[1]);
          glint(x,y-stem,1,col); dot(x,y-stem,pick(["#ffac50",flowers[2]]));
        } else box(x,y,2,1,col);
      }
    }
    groundCover();
    const particles=Array.from({length:round(W/(space?12:18))},()=>({
      x:rnd()*W, y:rnd()*H, speed:rnd()+.45, phase:rnd()*tau, tone:between(0,2)
    }));
    motion.push(t => {
      for (const p of particles) {
        const {x,y,speed,phase,tone} = p;
        const px = round((x+t*speed*9+sin(t*1.5+phase)*4+W)%W);
        const py = round((y+t*speed*5+cos(t+phase)*4+H)%H);
        if(space || coast) {
          if(coast && py<ground-24) continue;
          glint(px,py,sin(t*2+phase)>.63 ? 1:0,space?"#fff6cb":"#fff");
        } else {
          const dir = cos(phase+t*3);
          const col=flowers[tone+2];
          box(px,py,2,1,col);
          if(abs(dir)>.4) {dot(px+round(dir),py-1,col);dot(px+1,py-1,flowers[4]);}
        }
      }
    });

    ctx = ambient.getContext("2d");
    return t => {
      lastInk = null;
      ctx.clearRect(0,0,W,H);
      for (const paint of motion) paint(t);
    };
  };
})();
