// The chart and the bead simulation use the same lossless thumbnail. Restore
// its original origin, then verify every color count before displaying a grid.
(() => {
  "use strict";
  const cache = new Map();
  async function decode(r) {
    if (cache.has(r)) return cache.get(r);
    const source = new Image();
    source.src = r.thumb;
    await source.decode();
    const grid = document.createElement("canvas");
    grid.width = source.naturalWidth; grid.height = source.naturalHeight;
    const ctx = grid.getContext("2d");
    ctx.drawImage(source,0,0);
    const pixels = ctx.getImageData(0,0,grid.width,grid.height).data;
    const palette = new Map(r.colors.map(([code,hex]) => [parseInt(hex.slice(1),16),code]));
    const counts = new Map();
    const cells = Array.from({length:r.n},()=>Array(r.n).fill(null));
    const [left,top] = r.origin || [0,0];
    for (let p=0;p<pixels.length;p+=4) {
      if (pixels[p+3] === 0) continue;
      const rgb = (pixels[p]<<16) | (pixels[p+1]<<8) | pixels[p+2];
      const code = palette.get(rgb);
      const x = (p/4)%grid.width, y = Math.floor(p/4/grid.width);
      if (!code || x+left>=r.n || y+top>=r.n) throw Error("格纸与色板不匹配");
      cells[top+y][left+x] = code;
      counts.set(code,(counts.get(code)||0)+1);
    }
    if (r.colors.some(([code,,qty])=>counts.get(code)!==qty)) throw Error("用豆数量不匹配");
    cache.set(r,cells);
    return cells;
  }

  // Make a small shaded ring for each color. Cut out the hole to let the
  // actual pegboard show through instead of treating white as transparency.
  function ring(hex) {
    const bead = document.createElement("canvas");
    bead.width = 36; bead.height = 38;
    const ctx = bead.getContext("2d");
    const circle = (cx,cy,r,color) => {
      ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2);
      ctx.fillStyle = color; ctx.fill();
    };
    circle(18,20,17.95,"#271c3959");
    circle(18,19,17.9,hex); circle(18,19,17.9,"#190f2a40");
    circle(18,17.5,17.5,hex);
    const light = ctx.createLinearGradient(6,2,29,32);
    for (const [at,color] of [[0,"#ffffff90"],[.18,"#ffffff19"],[.46,"#ffffff00"],[.9,"#170b2414"],[1,"#2c17354a"]])
      light.addColorStop(at,color);
    circle(18,17.5,17.5,light);
    circle(18,18.7,8.8,"#ffffff65");
    circle(18,17.5,8.7,hex);
    const shadow = ctx.createLinearGradient(15,9,20,25);
    shadow.addColorStop(0,"#120b1977"); shadow.addColorStop(1,"#120b1925");
    circle(18,17.5,8.7,shadow);
    ctx.globalCompositeOperation = "destination-out";
    circle(18,19,7.4,"#000");
    return bead;
  }

  window.createBeadBoard = function({$,el,button,icon,read,write,fmt,swatch,toast,downloadLink}) {
    // The random draw assembles the exact piece from its individual beads.
    // Stop immediately if the user moves on to a different preview or chart.
    function assemble(r, host, finalArt, cells, stamps, showRings) {
      const film=el("canvas","assembly");
      const step=Math.max(6,Math.floor(600/Math.max(r.width,r.height)));
      film.width=r.width*step; film.height=r.height*step;
      film.setAttribute("aria-hidden","true");
      const ctx=film.getContext("2d");
      const [left,top]=r.origin || [0,0];
      const palette = new Map(r.colors.map(([code,hex])=>[code,hex]));
      const beads=[];
      for (let j=0;j<r.height;j++) for (let i=0;i<r.width;i++) {
        const code=cells[top+j][left+i];
        if (!code) continue;
        beads.push({
          x:i*step,y:j*step,stamp:stamps.get(code),color:palette.get(code),
          delay:(1-j/r.height)*220+Math.random()*130,
          drift:(Math.random()-.5)*14*step, rise:(3+Math.random()*12)*step
        });
      }
      const start=performance.now();
      host.replaceChildren(film);
      function frame(now) {
        if (host.firstChild!==film) return;
        const age=now-start;
        if (age>710 || !$("detail").open || $("board").open || document.documentElement.dataset.motion==="off") {
          host.replaceChildren(finalArt);
          return;
        }
        ctx.clearRect(0,0,film.width,film.height);
        for(const bead of beads) {
          const t=(age-bead.delay)/340;
          if(t<0) continue;
          if (t>=1 && !showRings) {
            ctx.fillStyle=bead.color;
            ctx.fillRect(bead.x,bead.y,step,step);
            continue;
          }
          const distance=Math.max(0,1-t)**3;
          const size=Math.ceil(step*(1-distance*.74));
          ctx.drawImage(bead.stamp,bead.x+bead.drift*distance,bead.y-bead.rise*distance,size,size);
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }
    async function preview(r,host,showRings,surprise) {
      const previous = host.firstElementChild;
      try {
        const cells = await decode(r);
        if (host.firstElementChild !== previous) return;
        const stamps = new Map(r.colors.map(([code,hex]) => [code,ring(hex)]));
        let art=previous;
        if (showRings) {
          art = el("canvas","bead-preview");
          const [left,top] = r.origin || [0,0];
          art.width = r.width*36;
          art.height = r.height*36+2;
          const ctx = art.getContext("2d");
          cells.forEach((row,y)=>row.forEach((code,x)=>{
            if (code) ctx.drawImage(stamps.get(code),(x-left)*36,(y-top)*36);
          }));
          art.setAttribute("role","img"); art.setAttribute("aria-label",r.title+"拼豆效果模拟");
        }
        if(surprise) assemble(r,host,art,cells,stamps,showRings);
        else host.replaceChildren(art);
      } catch { toast("拼豆预览暂时不可用，请查看原图"); }
    }

    const modal = $("board"), canvas = $("chart"), ctx = canvas.getContext("2d");
    const clamp = (n,a,b) => Math.min(Math.max(n,a),b);
    const axis = 25;
    const points = new Map();
    let record, cells, ink, done, chosen, marked, origin, unit, fit, w, h, request, dragging, moved;
    function draw() {
      request = 0;
      if (!modal.open || !cells) return;
      const n = record.n, ratio = Math.min(3,window.devicePixelRatio || 1);
      const night = document.documentElement.dataset.tone==="dark";
      const {x,y} = origin;
      const bw = n*unit;
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.clearRect(0,0,w,h);
      const x0=clamp(Math.floor(-x/unit),0,n), x1=clamp(Math.ceil((w-x)/unit),0,n);
      const y0=clamp(Math.floor(-y/unit),0,n), y1=clamp(Math.ceil((h-y)/unit),0,n);
      ctx.fillStyle = night ? "#474460" : "#fafafd";
      ctx.fillRect(x,y,bw,bw);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "bold "+clamp(Math.floor(unit*.43),8,25)+"px Segoe UI, sans-serif";
      for(let j=y0;j<y1;j++) for(let i=x0;i<x1;i++) {
        const code = cells[j][i];
        const left=x+i*unit, top=y+j*unit;
        if (!code) {
          ctx.fillStyle = night ? "#73728a" : "#e7e6ef";
          ctx.fillRect(left+unit/2-1,top+unit/2-1,2,2);
          continue;
        }
        const [hex,fg] = ink.get(code);
        const dim = chosen ? code!==chosen : done.size<record.colors.length && done.has(code);
        ctx.globalAlpha = dim ? .18 : 1;
        ctx.fillStyle = hex;
        ctx.fillRect(left,top,unit+.1,unit+.1);
        if (unit>=17 && !dim) {
          ctx.fillStyle = fg;
          ctx.fillText(code,left+unit/2,top+unit/2,unit-3);
        }
        ctx.globalAlpha = 1;
      }
      function gridLine(a,b,dx,dy,major) {
        const stroke = (color,thickness) => {
          ctx.beginPath(); ctx.moveTo(a,b); ctx.lineTo(a+dx,b+dy);
          ctx.strokeStyle=color; ctx.lineWidth=thickness; ctx.stroke();
        };
        if(major) { stroke("#ffffffb0",unit>=20 ? 3.5:2); stroke("#2b2845c9",unit>=20?1.65:1); }
        else stroke(night ? "#cfcae47a" : "#69678070",unit>=18 ? .8 : .5);
      }
      for (let i=x0;i<=x1;i++) gridLine(x+i*unit,y,0,bw,i%5===0 || i===n);
      for (let j=y0;j<=y1;j++) gridLine(x,y+j*unit,bw,0,j%5===0 || j===n);
      if (marked) {
        const px=x+marked.i*unit, py=y+marked.j*unit;
        ctx.fillStyle="#ffc94b36";
        ctx.fillRect(x,py,bw,unit);
        ctx.fillRect(px,y,unit,bw);
        ctx.strokeStyle="#38274e"; ctx.lineWidth=5; ctx.strokeRect(px,py,unit,unit);
        ctx.strokeStyle="#ffda54"; ctx.lineWidth=3; ctx.strokeRect(px,py,unit,unit);
      }
      // Keep both axes on screen even after zooming into a corner.
      const tx=Math.max(0,x-axis), ty=Math.max(0,y-axis);
      ctx.fillStyle="#383552"; ctx.fillRect(tx,ty,axis,y+bw-ty); ctx.fillRect(tx,ty,x+bw-tx,axis);
      ctx.font="bold 11px Segoe UI, sans-serif";
      const tick = (idx,left,top,highlight) => {
        const v=idx+1;
        if (unit<16 && v%5!==0 && v!==1 && v!==n && !highlight) return;
        ctx.fillStyle=highlight?"#ffcd72": v%5===0?"#fff":"#dbd7f2";
        ctx.fillText(v,left,top);
      };
      for (let i=x0;i<x1;i++) if (x+(i+.5)*unit>tx+axis) tick(i,x+(i+.5)*unit,ty+axis/2,marked?.i===i);
      for (let j=y0;j<y1;j++) if (y+(j+.5)*unit>ty+axis) tick(j,tx+axis/2,y+(j+.5)*unit,marked?.j===j);
      $("zoom-level").textContent = Math.round(unit/fit*100)+"%";
      $("zoom-level").setAttribute("aria-label",$("zoom-level").textContent+" · 调整到易读字号");
      $("zoom-out").disabled = unit <= fit+.01;
      $("zoom-in").disabled = unit >= Math.max(80,fit*3);
    }
    function redraw() {
      if (request || !modal.open) return;
      request = requestAnimationFrame(draw);
    }
    function constrain() {
      const length = record.n*unit;
      const center = (screen,pos) => length+axis<=screen ? (screen-length+axis)/2 :
        clamp(pos,screen-length-10,axis+10);
      origin.x = center(w,origin.x);
      origin.y = center(h,origin.y);
      redraw();
    }
    function zoom(next, x=w/2, y=h/2) {
      next=clamp(next,fit,Math.max(80,fit*3));
      origin.x = x-(x-origin.x)*next/unit;
      origin.y = y-(y-origin.y)*next/unit;
      unit=next; constrain();
    }
    function resize() {
      if(!modal.open || !cells) return;
      const scale=Math.min(3,window.devicePixelRatio || 1);
      const bounds=canvas.getBoundingClientRect();
      w=bounds.width; h=bounds.height;
      canvas.width=Math.round(w*scale); canvas.height=Math.round(h*scale);
      fit=Math.max(1,(Math.min(w,h)-axis-16)/record.n);
      origin={x:0,y:0}; unit=fit; constrain();
    }
    new ResizeObserver(resize).observe(canvas);
    $("zoom-in").onclick = () => zoom(unit<17 ? Math.max(19,unit*1.4) : unit*1.4);
    $("zoom-out").onclick = () => zoom(unit / 1.4);
    $("zoom-fit").onclick = resize;
    $("zoom-level").onclick = () => zoom(Math.max(fit,26));
    canvas.addEventListener("wheel",e=>{
      e.preventDefault();
      zoom(unit*Math.exp(clamp(-e.deltaY*.0025,-.55,.55)),e.offsetX,e.offsetY);
    },{passive:false});
    canvas.addEventListener("keydown",e=>{
      if (e.key==="+" || e.key==="=") $("zoom-in").click();
      else if (e.key==="-") $("zoom-out").click();
      else if (e.key==="Home") resize();
      else if (e.key==="ArrowRight") origin.x-=unit*3;
      else if (e.key==="ArrowLeft") origin.x+=unit*3;
      else if (e.key==="ArrowUp") origin.y+=unit*3;
      else if (e.key==="ArrowDown") origin.y-=unit*3;
      else return;
      e.preventDefault(); constrain();
    });

    function gesture() {
      const [a,b] = [...points.values()];
      if (!a) return null;
      return b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.hypot(a.x-b.x,a.y-b.y)} : a;
    }
    canvas.addEventListener("pointerdown",e=>{
      if(e.button!==0 || points.size>=2) return;
      canvas.setPointerCapture(e.pointerId);
      points.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
      dragging = gesture();
      moved = points.size>1;
    });
    canvas.addEventListener("pointermove",e=>{
      if(!points.has(e.pointerId)) return;
      points.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
      const g=gesture(), dx=g.x-dragging.x, dy=g.y-dragging.y;
      if (!moved && Math.hypot(dx,dy)<4) return;
      moved = true;
      if(g.dist && dragging.dist) zoom(unit*g.dist/dragging.dist,dragging.x,dragging.y);
      origin.x+=dx; origin.y+=dy;
      dragging=g; constrain();
    });
    function endGesture(e) {
      if (!points.has(e.pointerId)) return;
      points.delete(e.pointerId);
      dragging=gesture();
      if(e.type!=="pointerup" || moved || points.size) return;
      const i=Math.floor((e.offsetX-origin.x)/unit), j=Math.floor((e.offsetY-origin.y)/unit);
      const inside = e.offsetX>=axis && e.offsetY>=axis && i>=0 && j>=0 && i<record.n && j<record.n;
      marked=inside && !(marked?.i===i && marked?.j===j) ? {i,j} : null;
      $("cell-tip").hidden=!marked;
      if(marked) $("cell-tip").textContent="第 "+(j+1)+" 行 · 第 "+(i+1)+" 列  /  "+(cells[j][i] || "留空");
      redraw();
    }
    for (const event of ["pointerup","pointercancel","lostpointercapture"]) canvas.addEventListener(event,endGesture);
    function updateProgress() {
      const count = record.colors.reduce((n,[code,,qty])=>n+(done.has(code)?qty:0),0);
      $("progress").max=record.qty;
      $("progress").value=count;
      $("progress-label").textContent=fmt(count)+" / "+fmt(record.qty)+" 粒";
      $("show-all").setAttribute("aria-pressed",!chosen);
      $("progress-tip").textContent=count===record.qty?"全部拼好啦！":chosen?"已高亮 "+chosen:"点色号高亮，拼完一色就勾选";
      for (const li of $("board-colors").children) {
        const code=li.dataset.code;
        li.firstChild.setAttribute("aria-pressed",code===chosen);
        li.lastChild.setAttribute("aria-checked",done.has(code));
        li.classList.toggle("complete",done.has(code));
      }
      redraw();
    }
    function celebrate() {
      toast("完成啦！共拼好 "+fmt(record.qty)+" 粒");
      if(document.documentElement.dataset.motion==="off" || !Element.prototype.animate) return;
      for(let i=0;i<42;i++) {
        const piece=swatch(record.colors[i%record.colors.length][1]);
        const direction=i%2===0?1:-1;
        piece.classList.add("confetti");
        piece.style.left=(direction>0?16:84)+"%";
        $("board-space").append(piece);
        const dx=direction*(6+Math.random()*38), dy=-16-Math.random()*49;
        const animation=piece.animate([
          { transform:"translate(0,0)", opacity:1 },
          { transform:"translate("+dx+"vw,"+dy+"vh) rotateX(240deg)", offset:.43, opacity:1 },
          { transform:"translate("+dx*1.8+"vw,12vh) rotateX(530deg)", opacity:0 }
        ],{duration:860+Math.random()*430,delay:Math.random()*200,fill:"backwards"});
        animation.onfinish=()=>piece.remove();
      }
    }
    function track(code) {
      if (done.has(code)) done.delete(code);
      else {
        done.add(code);
        if(chosen===code) chosen=null;
        if(done.size===record.colors.length) celebrate();
      }
      const saved = write("progress:"+record.id,[...done]);
      $("board-note").textContent = saved ? "进度自动保存在当前浏览器" : "浏览器限制存储，本次进度无法保存";
      updateProgress();
    }
    $("show-all").onclick = () => { chosen=null; updateProgress(); };
    modal.addEventListener("close",()=>{
      points.clear(); cells=null;
      cancelAnimationFrame(request); request=0;
    });
    async function open(r) {
      try {
        const decoded = await decode(r);
        if (history.state?.layer!=="board" || !$("detail").open || $("download").dataset.downloadId!==r.id) return;
        cells=decoded; record=r;
      } catch {
        if (history.state?.layer==="board") history.back();
        toast("色号校验未通过，请打开原图查看"); return;
      }
      ink=new Map(); chosen=marked=null;
      const saved = read("progress:"+r.id,[]);
      done = new Set(Array.isArray(saved)?saved.filter(c=>r.colors.some(([code])=>code===c)):[]);
      $("board-title").textContent = r.title+" · "+r.n+"×"+r.n+" · "+window.BeadEditions.editionLabel(r);
      $("board-credit").textContent = [r.author,r.model].filter(Boolean).join("  ·  ");
      $("board-credit").title = $("board-credit").textContent;
      $("board-note").textContent = "进度自动保存在当前浏览器";
      $("cell-tip").hidden=true;
      downloadLink($("board-download"),r);
      $("board-colors").replaceChildren(...r.colors.map(([code,hex,qty])=>{
        const [red,green,blue] = hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
          .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
        const text = .2126*red+.7152*green+.0722*blue>.179 ? "#181521":"#fff";
        ink.set(code,[hex,text]);
        const li = el("li");
        li.dataset.code = code;
        const select = button("select-color");
        select.title = "高亮 "+code;
        select.append(swatch(hex),el("strong","",code),el("span","quantity",fmt(qty)+" 粒"));
        select.onclick = () => { chosen=chosen===code?null:code; updateProgress(); };
        const check = button("check-color",null,code+" 已拼好");
        check.setAttribute("role","checkbox");
        check.append(icon("check"));
        check.onclick = () => track(code);
        li.append(select,check);
        return li;
      }));
      modal.showModal();
      $("board-colors").scrollTop=$("board-colors").scrollLeft=0;
      resize(); updateProgress();
    }
    return {preview,open,decode};
  };
})();
