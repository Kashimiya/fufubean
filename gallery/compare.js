// The reference is always a public catalogue grid. Nothing selected in this
// dialog leaves the browser, and private workshop saves are never candidates.
(() => {
  "use strict";
  function cells(grid) {
    const points=[];
    for(const [y,row] of grid.entries()) for(const [x,code] of row.entries()) if(code) points.push({x,y,code});
    if(!points.length) throw Error("没有识别到拼豆，请核对留空方式。");
    return points;
  }
  function shape(points) {
    let xs=0,ys=0,loX=Infinity,loY=Infinity,hiX=-Infinity,hiY=-Infinity;
    for(const {x,y} of points) {
      xs+=x; ys+=y;
      loX=Math.min(loX,x);loY=Math.min(loY,y);hiX=Math.max(hiX,x);hiY=Math.max(hiY,y);
    }
    return {points,anchors:[[xs/points.length,ys/points.length],[loX,loY],[hiX,hiY],
      [(loX+hiX)/2,(loY+hiY)/2]]};
  }
  function orientations(grid) {
    const list=[];
    for(const mirror of [false,true]) {
      let pts=cells(grid).map(({x,y,code})=>({x:mirror?-x:x,y,code}));
      for(let i=0;i<4;i++) {
        list.push({...shape(pts),mirror,rotation:90*i});
        pts=pts.map(({x,y,code})=>({x:-y,y:x,code}));
      }
    }
    return list;
  }
  // Compare occupied cells only. Preserve a separate one-to-one color
  // correspondence score so a global palette substitution is still findable.
  function closest(variants,reference) {
    const target=shape(cells(reference));
    let best=null;
    for(const variant of variants) {
      const used=new Set();
      for(let i=0;i<target.anchors.length;i++) {
        const dx=Math.round(target.anchors[i][0]-variant.anchors[i][0]);
        const dy=Math.round(target.anchors[i][1]-variant.anchors[i][1]);
        const key=dx+","+dy;
        if(used.has(key)) continue;
        used.add(key);
        let overlap=0,exact=0;
        for(const cell of variant.points) {
          const code=reference[cell.y+dy]?.[cell.x+dx];
          if(!code) continue;
          overlap++;
          if(code===cell.code) exact++;
        }
        const total=target.points.length+variant.points.length-overlap;
        if(best && (.68*overlap+.32*exact)/total<=best.rank) continue;
        const pairs=new Map();
        if(exact!==overlap) {
          for(const cell of variant.points) {
            const code=reference[cell.y+dy]?.[cell.x+dx];
            if(!code)continue;
            const k=code+"|"+cell.code;
            pairs.set(k,1+(pairs.get(k)||0));
          }
        }
        let mapped=exact===overlap?overlap:0;
        const seenA=new Set(),seenB=new Set();
        for (const [k,n] of [...pairs].sort((a,b)=>b[1]-a[1])) {
          const [a,b]=k.split("|");
          if(seenA.has(a)||seenB.has(b))continue;
          seenA.add(a);seenB.add(b);mapped+=n;
        }
        const rank=(.28*overlap+.40*mapped+.32*exact)/total;
        if(!best || rank>best.rank) best={rank,overlap,exact,mapped,total,variant,dx,dy};
        if(exact===total) return best;
      }
    }
    return best;
  }

  function align(match,reference) {
    const {variant,dx,dy}=match;
    let left=0,top=0,right=reference[0].length,bottom=reference.length;
    for(const pt of variant.points) {
      left=Math.min(left,pt.x+dx);top=Math.min(top,pt.y+dy);
      right=Math.max(right,pt.x+dx+1);bottom=Math.max(bottom,pt.y+dy+1);
    }
    const blank=()=>Array.from({length:bottom-top},()=>Array(right-left).fill(null));
    const ref=blank(),input=blank(),diff=[];
    for(const pt of cells(reference)) ref[pt.y-top][pt.x-left]=pt.code;
    for(const pt of variant.points) input[pt.y+dy-top][pt.x+dx-left]=pt.code;
    for(let j=0;j<ref.length;j++) for(let i=0;i<ref[j].length;i++) {
      if(ref[j][i]!==input[j][i]) diff.push({row:j+top+1,column:i+left+1,from:ref[j][i],to:input[j][i]});
    }
    return {ref,input,diff};
  }

  function parseMatrix(data) {
    const grid=Array.isArray(data)?data:data?.grid;
    if(!Array.isArray(grid)||!grid.length||grid.length>300||grid.some(row=>
      !Array.isArray(row)||row.length!==grid.length||row.some(code=>
        code!==null && (typeof code!=="string" || !/^[A-Z]{1,4}\d{1,4}$/i.test(code)))))
      throw Error("需要 1 至 300 格的正方形矩阵，用色号表示拼豆，空格填 null。");
    return grid.map(row=>row.map(c=>c?.toUpperCase()||null));
  }

  // Same six strips as bead_credits.py. Use the mark only for attribution,
  // never to choose a candidate or compute the independent comparison score.
  function readWatermark(ctx,W,H) {
    if(W<1304 || H<696) return "";
    const marks=[];
    function read(x,y,w,h) {
      const bytes=ctx.getImageData(x,y,w,h).data;
      const packet=new Uint8Array(w*h/8);
      for(let i=0;i<w*h;i++) packet[i>>3]|=(bytes[4*i+2]&1)<<(7-i%8);
      const header=new DataView(packet.buffer);
      if(header.getUint32(0)!==0x46464231) return;
      const size=header.getUint16(4), body=packet.slice(10,10+size);
      let crc=0xffffffff;
      for(const b of body){
        crc^=b;
        for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
      if(size!==body.length || ((~crc)>>>0)!==header.getUint32(6)) return;
      try {
        const value=JSON.parse(new TextDecoder().decode(body));
        if(value?.schema==="fufubean-mark/v1" && value.skill==="bead-patterns") marks.push(value);
      } catch { return; }
    }
    for(const x of [12,W-652])for(const y of [10,H-26])read(x,y,640,16);
    for(const x of [10,W-26])read(x,Math.floor((H-640)/2),16,640);
    if(!marks.length)return "";
    const mark=marks[0];
    if(marks.some(m=>JSON.stringify(m)!==JSON.stringify(mark)))return "暗水印副本不一致，请核对原件。";
    return ["读到 "+marks.length+" 份像素水印",mark.author,mark.model,mark.software,
      mark.version?"v"+mark.version:mark.design_revision?"第 "+mark.design_revision+" 稿":"",
      mark.draft?"草图":""].filter(Boolean).join(" · ");
  }
  // A native fufubean sheet has a fixed top ruler. For an external chart,
  // select the square grid area before import, and supply its cell count.
  async function sampleImage(file,requested,blank,palette,readMark) {
    const url=URL.createObjectURL(file), img=new Image();
    img.src=url;
    try { await img.decode(); } catch { throw Error("无法读取图片，请使用 PNG、JPEG 或 WebP。"); }
    finally { URL.revokeObjectURL(url); }
    const W=img.naturalWidth,H=img.naturalHeight;
    if(W*H>40000000) throw Error("图片过大，请先裁出方格区。");
    const canvas=document.createElement("canvas");
    canvas.width=W;canvas.height=H;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    readMark(readWatermark(ctx,W,H));
    const bytes=ctx.getImageData(0,0,W,H).data;
    const rgb=(x,y)=>{
      const p=(Math.min(H-1,Math.floor(y))*W+Math.min(W-1,Math.floor(x)))*4;
      return bytes[p+3]<126?-1:(bytes[p]<<16)|(bytes[p+1]<<8)|bytes[p+2];
    };
    let x0=0,y0=0,n=requested,w=W,h=H;
    if(W>=1500 && H>=735) {
      let a=0,b=W-1;
      while(a<W && rgb(a,260)!==0x344554)a++;
      while(b>=0 && rgb(b,260)!==0x344554)b--;
      if(b-a>30 && Math.abs(a+b-W)<=8 && rgb(a+8,261)===0x344554) {
        const span=b-a-4;
        n=n||Math.round(span/56);
        w=h=Math.round(span/n)*n;
        x0=Math.floor((W-w)/2);y0=260;
        if(x0<0 || y0+h>H || Math.abs(span-w)>4) throw Error("格数与图纸边框不符，请填写实际格数。");
      }
    }
    if(!n && W===H && W>300) {
      // Infer the pitch of a nearest-neighbor pixel preview.
      const gcd=(a,b)=>b?gcd(b,a%b):a;
      let step=W;
      for(let y=0;y<H && step>1;y+=Math.max(1,Math.floor(H/41))) {
        let previous=rgb(0,y);
        for(let x=1;x<W && step>1;x++){
          const color=rgb(x,y);
          if(color!==previous) step=gcd(step,x);
          previous=color;
        }
      }
      if(step>1 && step<W) n=W/step;
    }
    if(!n && W<=300 && H<=300) {
      n=Math.max(W,H);w=h=n;
    }
    if(!n || n>300 || n<1 || (requested && (n>W || n>H))) throw Error("未识别格数，请填写每边格数。外部图纸只保留方格区。");
    const swatches=[...palette].map(([c,hex])=>[parseInt(hex.slice(1),16),c]);
    const known=new Map(swatches);
    const corner=rgb(x0+.25*w/n,y0+.25*h/n);
    const classify=v=>{
      if(v<0 || (blank==="corner" && v===corner) || (blank==="auto" && [0xf1f3f5,0xf6f4ef].includes(v))) return null;
      if(known.has(v))return known.get(v);
      const delta=(a,b)=>((a>>16)-(b>>16))**2+(((a>>8)&255)-((b>>8)&255))**2+((a&255)-(b&255))**2;
      let lowest=27**2, code="#"+v.toString(16).padStart(6,"0");
      for(const [color,key] of swatches) {
        const d=delta(color,v);if(d<lowest){lowest=d;code=key;}
      }
      known.set(v,code);
      if(code[0]==="#")palette.set(code,code);
      return code;
    };
    const values=[.18,.28,.4,.6,.72,.82];
    return Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>{
      if(x0+x*w/n>=W || y0+y*h/n>=H)return null;
      const counts=new Map();
      let best=-1,highest=0;
      for(const dy of values)for(const dx of values) {
        const color=rgb(x0+(x+dx)*w/n,y0+(y+dy)*h/n);
        const count=(counts.get(color)||0)+1;
        counts.set(color,count);
        if(count>highest){highest=count;best=color;}
      }
      return classify(best);
    }));
  }

  window.BeadCompare = {orientations,closest,align,parseMatrix};
  window.setupCompare=function({$,el,button,decode,data,select}) {
    const {editionLabel,pair}=window.BeadEditions;
    const file=$("compare-file"), status=$("compare-status"), results=$("compare-result"), list=$("matches");
    const percent=(x,n)=>(x*100/n).toFixed(2)+"%";
    let sequence=0;
    async function run(demo=false) {
      const f=file.files[0],ticket=++sequence;
      if(!f && !demo) return;
      results.hidden=true;
      $("compare-mark").hidden=true;
      status.textContent="正在读取图纸…";
      try{
        const palette=new Map(data.flatMap(r=>r.colors));
        const json=demo || /\.json$/i.test(f.name);
        if(!demo && f.size>(json?6:36)*1024*1024) throw Error("文件过大，请先精简矩阵或裁出方格区。");
        const n=$("compare-n").value;
        if(n && !/^(?:[1-9]\d?|[12]\d{2}|300)$/.test(n))throw Error("格数应为 1 至 300 的整数。");
        let grid;
        if(demo){
          const sample=data.find(r=>r.current && r.id.startsWith("rance10-rance-front-32-")) || data[0];
          grid=(await decode(sample)).map(row=>row.slice());
          const first=grid[15]?.[15]?{x:15,y:15}:cells(grid)[0];
          const row=grid[first.y];
          row[first.x]=row[first.x]==="F5"?"H2":"F5";
        } else if(json) {
          grid=parseMatrix(JSON.parse((await f.text()).replace(/^\uFEFF/,"")));
        } else {
          grid=await sampleImage(f,Number(n),$("compare-blank").value,palette,mark=>{
            if(ticket!==sequence) return;
            $("compare-mark").hidden=!mark;
            $("compare-mark").textContent=mark;
          });
        }
        if(ticket!==sequence)return;
        const variants=orientations(grid);
        const found=[];
        let i=0;
        for(const r of data) {
          if(ticket!==sequence)return;
          if((i++%10)===0){
            status.textContent="正在比对 "+i+" / "+data.length+" 张图纸…";
            await new Promise(requestAnimationFrame);
          }
          const ref=await decode(r);
          found.push({r,ref,...closest(variants,ref)});
        }
        if(ticket!==sequence)return;
        found.sort((a,b)=>b.rank-a.rank || b.exact-a.exact || Number(b.r.current)-Number(a.r.current));
        status.textContent=(demo?"示例只改了一颗豆 · ":"")+grid.length+" 格 · "+variants[0].points.length+" 粒 · 已比对 "+found.length+" 张图纸"+
          (json?"":" · 图片采色结果请人工复核");
        list.replaceChildren();
        const choose=(match,index)=>{
          const {r,exact,overlap,total,mapped,variant,dx,dy}=match;
          [...list.children].forEach((li,i)=>li.firstChild.setAttribute("aria-pressed",i===index));
          const {ref,input,diff}=align(match,match.ref);
          pair($("comparison-art"),$("comparison-diff"),[
            {grid:ref,palette,name:"作品库 · "+editionLabel(r)},{grid:input,palette,name:"本地图纸 · 对齐后"}
          ],{el,button},true);
          const box=$("comparison-diff");
          const transform=[variant.mirror?"左右镜像":"",variant.rotation?"顺时针 "+variant.rotation+"°":""].filter(Boolean);
          box.append(el("p","match-info","同色 "+exact+" / "+total+" 格 · 轮廓重合 "+percent(overlap,total)+
            (transform.length?" · "+transform.join("、"):"")));
          if(diff.length) {
            const first=diff[0];
            box.append(el("p","match-info","首处差异在对齐后第 "+first.row+" 行、第 "+first.column+" 列，"+
              (first.from||"空格")+" → "+(first.to||"空格")+"。"));
          }
          $("view-match").onclick=()=>select(r);
          $("report-match").onclick=()=>{
            const report={title:r.title,id:r.id,work_id:r.work_id,version:editionLabel(r),
              original_record:r.source_commit,release:r.released_on,author:r.author,model:r.model,
              reference_matrix_sha256:r.matrix_sha256,reference_url:"https://kashimiya.github.io/fufubean/#art="+encodeURIComponent(r.id),
              input_type:demo?"one-bead demo":json?"matrix":"sampled image",alignment:{mirror:variant.mirror,rotation:variant.rotation,dx,dy},
              occupied_union:total,both_occupied:overlap,same_color:exact,after_color_mapping:mapped,
              note:"行列从 1 开始，以作品库原图为准。仅辅助核对，不是权属或侵权结论。",
              differences:diff};
            const a=el("a");
            a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
            a.download="比对-"+r.id+".json";document.body.append(a);a.click();a.remove();
            setTimeout(()=>URL.revokeObjectURL(a.href),30000);
          };
        };
        found.slice(0,5).forEach((match,index)=>{
          const {r}=match,li=el("li"),pick=button("match-choice");
          const img=el("img","pixel");img.src=r.thumb;img.alt="";
          const caption=el("span");
          caption.append(el("strong","",r.title),el("small","",editionLabel(r)+" · "+r.n+" 格 · 同色 "+percent(match.exact,match.total)));
          pick.append(img,caption);pick.onclick=()=>choose(match,index);
          li.append(pick);list.append(li);
        });
        if(!found.length)throw Error("作品库为空。");
        choose(found[0],0); results.hidden=false;
      }catch(e){
        if(ticket===sequence) status.textContent=e instanceof SyntaxError?"请输入有效的 JSON 矩阵。":e.message;
      }
    }
    file.onchange=()=>run();
    $("compare-n").onchange=()=>run();$("compare-blank").onchange=()=>run();
    $("compare-demo").onclick=()=>{file.value="";$("compare-n").value="";run(true);};
    $("compare").addEventListener("close",()=>{sequence++;});
  };
})();
