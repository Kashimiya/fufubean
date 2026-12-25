// A public release and a design revision have separate identities. In
// particular, a historical 17th drawing is not a semantic version 17.0.0.
(() => {
  "use strict";
  const editionLabel = r => r.legacy ? "第 "+r.design_revision+" 稿" : "v"+r.version;
  function newestFirst(a,b) {
    if (!!a.legacy !== !!b.legacy) return a.legacy ? 1 : -1;
    if (a.legacy) return b.released_on.localeCompare(a.released_on) || Number(b.design_revision)-Number(a.design_revision);
    const av=a.version.split(".").map(Number), bv=b.version.split(".").map(Number);
    return bv[0]-av[0] || bv[1]-av[1] || bv[2]-av[2];
  }

  function difference(before,after) {
    const cells=[], counts={added:0,removed:0,changed:0};
    for(let y=0;y<Math.max(before.length,after.length);y++) {
      const row=[];
      for(let x=0;x<Math.max(before[y]?.length||0,after[y]?.length||0);x++) {
        const a=before[y]?.[x]||null,b=after[y]?.[x]||null;
        const kind=a===b ? "" : !a ? "added" : !b ? "removed" : "changed";
        if(kind) counts[kind]++;
        row.push(kind);
      }
      cells.push(row);
    }
    return {cells,counts};
  }

  const marks={added:"#19876a",removed:"#dd4171",changed:"#bd6b07"};
  const names={added:"新增",removed:"移除",changed:"换色"};
  function drawGrid(canvas,grid,palette,mask) {
    const n=Math.max(grid.length,grid[0].length), unit=Math.max(1,Math.floor(450/n));
    canvas.width=unit*grid[0].length; canvas.height=unit*grid.length;
    const c=canvas.getContext("2d");
    grid.forEach((row,j)=>row.forEach((code,i)=>{
      const kind=mask?.[j]?.[i],x=i*unit,y=j*unit;
      if(!code && !kind) return;
      c.globalAlpha=mask && !kind ? .23 : 1;
      c.fillStyle=kind ? marks[kind] : palette.get(code)||"#9a8cba";
      c.fillRect(x,y,unit,unit);
      if(kind && unit>=6) {
        const bar=Math.max(1,Math.floor(unit/8)), pad=Math.ceil(unit*.22);
        c.fillStyle="#fff";
        if(kind==="changed") c.fillRect(x+pad,y+pad,unit-2*pad,unit-2*pad);
        else {
          c.fillRect(x+pad,y+Math.floor(unit/2),unit-2*pad,bar);
          if(kind==="added") c.fillRect(x+Math.floor(unit/2),y+pad,bar,unit-2*pad);
        }
      }
    }));
    c.globalAlpha=1;
  }

  // History uses absolute board coordinates. The separate similarity tool
  // calls this after orientation and alignment have already been resolved.
  function pair(host,description,items,{el,button},highlight=false) {
    host.replaceChildren(); description.replaceChildren();
    const two=items.length===2;
    const equalSize=two && items[0].grid.length===items[1].grid.length &&
      items[0].grid[0].length===items[1].grid[0].length;
    const diff=equalSize && difference(items[0].grid,items[1].grid);
    const canvases=items.map(({name,grid,palette})=>{
      const tile=el("figure"),canvas=el("canvas","pixel");
      canvas.setAttribute("role","img"); canvas.setAttribute("aria-label",name);
      drawGrid(canvas,grid,palette);
      tile.append(canvas,el("figcaption","",name));host.append(tile);
      return canvas;
    });
    if(!two) return;
    if(!diff) {description.append(el("p","","两版画布格数不同，按各自底板展示。"));return;}
    const summary=el("div","delta-legend");
    for(const [key,count] of Object.entries(diff.counts)) {
      const label=el("span","",names[key]+" "+count);
      label.style.setProperty("--mark",marks[key]); summary.append(label);
    }
    description.append(summary);
    if(!Object.values(diff.counts).some(Boolean)) {
      description.append(el("p","","两张图的占格和色号完全一致。"));return;
    }
    const toggle=button("plain diff-toggle");
    function paint(active) {
      toggle.setAttribute("aria-pressed",active);
      toggle.textContent=active?"显示原色":"标出差异";
      drawGrid(canvases[1],items[1].grid,items[1].palette,active?diff.cells:null);
    }
    paint(highlight);
    toggle.onclick=()=>paint(toggle.getAttribute("aria-pressed")!=="true");
    description.append(toggle);
  }

  function setup({$,el,button,icon,downloadLink,editionsOf,decode,select}) {
    for (const text of (window.BEAD_TERMS||"").trim().split(/\r?\n\r?\n/)) {
      if(!text || text.startsWith("# ")) continue;
      const block=el(text.startsWith("## ")?"h3":"p");
      for(const part of text.replace(/^## /,"").split(/(https:\/\/github\.com\/Kashimiya\/fufubean\/issues)/)) {
        if(part==="https://github.com/Kashimiya/fufubean/issues") {
          const link=el("a","","项目反馈页");link.href=part;link.target="_blank";link.rel="noopener";
          block.append(link);
        } else block.append(part);
      }
      $("terms-body").append(block);
    }
    let sequence=0;
    function open(r) {
      const records=editionsOf(r), list=$("edition-list");
      const latest=records.find(item=>item.current)||records[0];
      $("work-name").textContent=latest.title+" · "+latest.n+" 格";
      list.replaceChildren();
      const choose=async (item,initial=false)=>{
        const seq=++sequence;
        if(!initial) {
          select(item,false);
          if($("detail").scrollTop>80) $("detail").scrollTop=0;
        }
        const pos=records.indexOf(item);
        Array.from(list.children).forEach((node,i)=>{
          node.classList.toggle("selected",pos===i);
          node.firstChild.setAttribute("aria-pressed",pos===i);
        });
        const older=item===latest?records[1]:item;
        const chosen=editionLabel(item);
        $("save-edition").replaceChildren(icon("download"),document.createTextNode("下载 "+chosen));
        downloadLink($("save-edition"),item);
        $("save-edition").setAttribute("aria-label","下载 "+chosen+" · "+item.title);
        $("edition-original").href=$("save-edition").href;
        $("edition-original").hidden=true;
        $("view-edition").onclick=()=>select(item,true);
        $("view-edition").textContent="查看 "+chosen;
        $("edition-author").textContent=item.author+" · "+item.model+" · "+
          (item.pattern_license==="MIT"?"MIT 示例":item.feedback==="saved"?"仅本机":"免费非商用，转载须获准并署名");
        const source=$("edition-source");
        source.hidden=!item.source_commit;
        if(!source.hidden) {
          source.href="https://github.com/Kashimiya/fufubean/blob/"+item.source_commit+
            "/library/finished/"+encodeURIComponent(item.id)+"/pattern.json";
          source.replaceChildren(icon("github"),document.createTextNode(item.source_date+" 公开记录 · "+item.source_commit.slice(0,7)),icon("out"));
        }
        const host=$("edition-art"),description=$("edit-summary");
        host.replaceChildren(); description.textContent="正在读取格纸…";
        try {
          const items=await Promise.all((older?[older,latest]:[latest]).map(async record=>({
            name:editionLabel(record)+(record.current?" · 当前":"")+" · "+record.qty.toLocaleString("zh-CN")+" 粒",
            grid:await decode(record),palette:new Map(record.colors)
          })));
          if(seq!==sequence) return;
          pair(host,description,items,{el,button});
          if(!older) description.textContent=item.feedback==="saved"?"本机暂存，尚未发布。":"目前只有这一版。新版本发布后，可在这里对照两版图纸。";
        } catch {
          if(seq===sequence) description.textContent="图纸预览暂时不可用，仍可下载查看。";
        }
      };
      for(const record of records) {
        const row=el("li","release-item"), pick=button("release-pick");
        const art=el("img","pixel");art.alt="";art.src=record.thumb;
        const info=el("span","release-data");
        const head=el("span","release-name");
        head.append(el("strong","",editionLabel(record)),el("small","",
          record.feedback==="saved"?"暂存":record.current?"当前版":record.legacy?"编号前公开稿":"历史版本"));
        info.append(head,el("span","release-date",[record.released_on||record.date,
          record.colors.length+" 色",record.qty.toLocaleString("zh-CN")+" 粒"].filter(Boolean).join(" · ")),
          el("span","release-note",record.changes||""));
        pick.append(art,info);pick.onclick=()=>choose(record);
        const download=el("a","icon-only release-download");download.append(icon("download"));
        downloadLink(download,record);download.title="下载 "+editionLabel(record);
        row.append(pick,download);list.append(row);
      }
      choose(r,true);
      $("detail").scrollTop=0;list.scrollTop=0;
      const active=list.querySelector(".selected");
      if(active && list.scrollHeight>list.clientHeight) list.scrollTop=active.offsetTop-list.offsetTop-20;
    }
    return {open};
  }
  window.BeadEditions={editionLabel,newestFirst,pair,setup,difference};
})();
