(() => {
  "use strict";
  const data = window.BEAD_CATALOG;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, label) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (label !== undefined) n.textContent = label;
    return n;
  };
  if (!Array.isArray(data)) {
    $("grid").textContent = "未找到作品目录。请把作品库完整解压后再打开首页。";
    return;
  }
  const all = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement.dataset;
  const fmt = value => value.toLocaleString("zh-CN");
  const button = (cls, label, title) => {
    const b = el("button", cls, label);
    b.type = "button";
    if (title) { b.title = title; b.setAttribute("aria-label", title); }
    return b;
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    return svg;
  }
  all("[data-icon]").forEach(node => node.replaceWith(icon(node.dataset.icon)));

  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem("beads:" + key)) ?? fallback; }
    catch { return fallback; }
  };
  function write(key, value) {
    try { localStorage.setItem("beads:" + key, JSON.stringify(value)); return true; }
    catch { return false; }
  }
  let notice;
  function toast(text) {
    const node = $("toast");
    clearTimeout(notice);
    (all("dialog[open]").at(-1) || document.body).append(node);
    node.textContent = text;
    node.hidden = false;
    notice = setTimeout(() => { node.hidden = true; }, 2300);
  }
  async function copy(text, message) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const input = el("textarea", "sr");
      const focus = document.activeElement;
      input.value = text;
      (focus.closest("dialog") || document.body).append(input);
      input.select();
      let success;
      try { success = document.execCommand("copy"); } catch { success = false; }
      input.remove();
      focus.focus({preventScroll:true});
      if (!success) { window.prompt("请手动复制", text); return; }
    }
    toast(message);
  }

  // Appearance and motion are independent. Respect the system until the user
  // explicitly chooses a setting, and apply changes without reloading the grid.
  const events = window.BeadEvents, skies = events.themes;
  const winter = window.BeadWinter.mount($);
  let activeEvent = events.current(), rollover;
  const appearance = read("appearance", {});
  let userTheme = appearance.theme, chosenDuring = appearance.chosenDuring;
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const systemStill = matchMedia("(prefers-reduced-motion: reduce)");
  let motionPreference = appearance.motion;
  let theatre;
  const saveLook = () => write("appearance", {
    theme:userTheme, chosenDuring, mode:root.mode, view:root.view, motion:motionPreference
  });
  function popup(id, onShow) {
    const trigger = $(id+"-toggle"), panel = $(id+"-panel");
    const hide = (focus = false) => {
      panel.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      if (focus) trigger.focus({preventScroll:true});
    };
    trigger.addEventListener("click", () => {
      if (!panel.hidden) return hide();
      panel.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      onShow?.();
    });
    $(id+"-close").addEventListener("click", () => hide(true));
    document.addEventListener("click", e => {
      if (!panel.hidden && !trigger.contains(e.target) && !panel.contains(e.target)) hide();
    });
    document.addEventListener("focusin", e => {
      if (!panel.hidden && !trigger.contains(e.target) && !panel.contains(e.target)) hide();
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && !panel.hidden) { e.preventDefault(); hide(true); }
    });
    return hide;
  }
  const hideTheme = popup("theme", drawSkies);
  const hideSeries = popup("series");
  function drawSkies() {
    for (const node of $("theme-options").children) {
      if (node.dataset.tone === root.tone) continue;
      const [sky, sparkles] = node.querySelectorAll("canvas");
      window.paintLandscape(sky, sparkles, node.dataset.theme, root.tone === "dark")(0);
      node.dataset.tone = root.tone;
    }
  }
  const themeButtons=[];
  for (const [id,name] of skies) {
    const opt = button("theme-option");
    opt.dataset.theme = id;
    const art = el("span", "mini-scene");
    art.append(el("canvas","pixel"), el("canvas","pixel"));
    opt.append(art,el("span","",name),icon("check"));
    opt.addEventListener("click", () => {
      userTheme = id;
      chosenDuring = events.current()?.id;
      saveLook();
      hideTheme(true);
      if (root.theme!==id) winter.changeTheme(id,()=>{
        updateLook();
        theatre?.celebrate();
      });
    });
    themeButtons.push(opt);
  }
  function orderThemes() {
    const featured=themeButtons.find(b=>b.dataset.theme===activeEvent?.theme);
    for (const b of themeButtons) b.classList.toggle("featured-theme",b===featured);
    $("theme-options").replaceChildren(...themeButtons);
    if (featured) $("theme-options").prepend(featured);
  }
  orderThemes();
  function updateLook() {
    root.theme = events.themeFor({theme:userTheme,chosenDuring},activeEvent);
    root.tone = root.mode === "auto" ? (systemDark.matches ? "dark" : "light") : root.mode;
    if (typeof motionPreference === "boolean") root.motion = motionPreference ? "on" : "off";
    else root.motion = systemStill.matches ? "off" : "on";
    const night = root.tone === "dark", paused = root.motion === "off";
    $("theme-name").textContent = skies.get(root.theme);
    $("theme-toggle").setAttribute("aria-label", "切换主题，当前为" + skies.get(root.theme));
    for (const b of themeButtons) b.setAttribute("aria-pressed", b.dataset.theme === root.theme);
    if (!$("theme-panel").hidden) drawSkies();
    for (const b of all(".mode-switch button")) b.setAttribute("aria-pressed", b.dataset.mode === root.mode);
    const toggle = $("mode-toggle");
    toggle.title = night ? "切换到浅色模式" : "切换到深色模式";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.replaceChildren(icon(night ? "sun" : "moon"));
    $("motion-setting").setAttribute("aria-checked", !paused);
    $("pause").title = paused ? "开启动效" : "暂停动效";
    $("pause").setAttribute("aria-label", $("pause").title);
    $("pause").replaceChildren(icon(paused ? "play" : "pause"));
    const grid = root.view !== "list";
    for (const b of all("[data-layout]")) b.setAttribute("aria-pressed", b.dataset.layout === (grid ? "grid" : "list"));
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
    winter.refresh();
    theatre?.refresh();
  }
  function checkEvent() {
    const next=events.current();
    if (activeEvent!==next) {
      activeEvent=next;
      orderThemes();
      updateLook();
      theatre?.newOpening();
    }
    clearTimeout(rollover);
    rollover=setTimeout(checkEvent,events.untilMidnight()+50);
  }
  window.addEventListener("pageshow",checkEvent);
  document.addEventListener("visibilitychange",()=>{ if (!document.hidden) checkEvent(); });
  checkEvent();
  function setMode(mode) { root.mode = mode; updateLook(); saveLook(); }
  function toggleMotion(event) {
    if (event.currentTarget===$("pause") && theatre?.stopPreview()) return;
    motionPreference = root.motion === "off"; updateLook(); saveLook();
  }
  systemDark.addEventListener("change", updateLook);
  systemStill.addEventListener("change", updateLook);
  $("mode-toggle").onclick = () => setMode(root.tone === "dark" ? "light" : "dark");
  for (const b of all(".mode-switch button")) b.onclick = () => setMode(b.dataset.mode);
  $("motion-setting").onclick = $("pause").onclick = toggleMotion;
  for (const b of all("[data-layout]")) b.onclick = () => {
    root.view = b.dataset.layout;
    for (const item of all("[data-layout]")) item.setAttribute("aria-pressed", item === b);
    saveLook();
  };

  const byId = new Map(data.map(r => [r.id, r]));
  const {editionLabel, newestFirst} = window.BeadEditions;
  const editionsOf = r => data.filter(item=>item.work_id===r.work_id && (item.feedback==="saved")===(r.feedback==="saved")).sort(newestFirst);
  const current = data.filter(r => r.current);
  const sets = (window.BEAD_SETS || []).filter(set => set.members.every(id => byId.has(id)));
  const hasHistory = data.some(r => !r.current);
  $("history-tab").hidden = !hasHistory;
  $("sets-tab").hidden = !sets.length;
  const seriesList = [...new Set(data.map(r => r.series))].sort((a,b) => a.localeCompare(b,"zh-CN"));
  const sizes = [...new Set(data.map(r => r.n))].sort((a,b) => a - b);
  sizes.forEach(n => $("size").add(new Option(n + "×" + n + " 格", String(n))));
  const normalize = str => String(str || "").normalize("NFKC").toLowerCase()
    .replace(/[×＊*]/g, "x").replace(/[\s\p{P}]/gu, "");
  // Keep the material source separate from the chart author's credit.
  const cursorSource = $("cursor-source");
  const fromCursorSeries = r => r.series === cursorSource.dataset.series &&
    r.source_url === cursorSource.lastElementChild.href;
  const cursorCredit = Array.from(cursorSource.childNodes,node =>
    node.href ? node.textContent+"（"+node.href+"）" : node.textContent).join("");
  function sourceLinks(r) {
    const links=[];
    const account=r.source_credit?.match(/（X @([A-Za-z0-9_]+)）/);
    if (account) links.push(["X 主页","https://x.com/"+account[1]]);
    if (/^https?:\/\//i.test(r.source_url)) links.push([account?"频道头像":"查看来源",r.source_url]);
    return links;
  }
  function sourceNote(node,r) {
    node.replaceChildren();
    node.hidden=!r?.source_credit;
    if (node.hidden) return;
    if (fromCursorSeries(r)) {
      node.append(...cursorSource.cloneNode(true).childNodes);
      return;
    }
    node.append("素材来源 · ",r.source_credit);
    for (const [name,url] of sourceLinks(r)) {
      const a=el("a","",name);
      a.href=url; a.target="_blank"; a.rel="noopener noreferrer";
      node.append(" · ",a);
    }
  }
  function sourceText(r) {
    if (!r.source_credit) return [];
    if (fromCursorSeries(r)) return [cursorCredit];
    return ["素材来源 "+r.source_credit,...sourceLinks(r).map(([name,url])=>name+" "+url)];
  }
  const keywords = new Map(data.map(r => {
    const labels = [r.title, r.series, r.author, r.model, ...r.tags, r.id, r.n+"x"+r.n, r.n+"格", r.qty+"粒",
                    r.colors.length+"色", editionLabel(r), r.changes, "MARD 221"];
    if(r.design_revision) labels.push("v"+r.design_revision,"第"+r.design_revision+"稿");
    const hay = labels.join(" ").toLowerCase();
    if (hay.includes("kobaryo")) labels.push("koba","kobayro");
    if (hay.includes("doroc")) labels.push("doro");
    if (r.id.startsWith("miku-kaiju-") && !r.id.includes("monster")) labels.push("初音未来","miku","Hatsune Miku");
    if (r.id.startsWith("joe-fight")) labels.push("JoeFight","DJ Myosuke");
    if (r.id.startsWith("sausage-fattener")) labels.push("大香肠","Dada Life","Sausage Fattener","饱和器");
    if (r.id.startsWith("djmax-marine-")) labels.push("玛琳", "马琳", "玛丽娜");
    labels.push(...sourceText(r));
    return [r.id, labels.map(normalize).join(" ")];
  }));
  // Numeric searches must not match a suffix of another value (e.g. H1/H16).
  const colorCodes = new Set(data.flatMap(r => r.colors.map(([code]) => code.toLowerCase())));
  function contains(r, token) {
    if (colorCodes.has(token) || /^[a-hm]\d+$/u.test(token))
      return r.colors.some(([code])=>code.toLowerCase() === token);
    if (/^\d+色$/u.test(token)) return parseInt(token,10) === r.colors.length;
    if (/^\d+粒$/u.test(token)) return parseInt(token,10) === r.qty;
    if (/^\d+格$/u.test(token) || sizes.includes(Number(token))) return parseInt(token,10) === r.n;
    return keywords.get(r.id).includes(token);
  }
  // A source-only reprint keeps the original design's place in the gallery.
  // Release dates and history still refer to the actual editions.
  const design = r => {
    const prior=byId.get(r.previous_id);
    return prior && prior.matrix_sha256===r.matrix_sha256 ? prior : r;
  };
  const recent = (a,b) => (design(b).date || "").localeCompare(design(a).date || "") ||
    (Number(b.feedback === "accepted") - Number(a.feedback === "accepted")) || design(b).order-design(a).order;
  const groups = [
    ["Cytus II","cytus2-paff-"],
    ["Arcaea","arcaea-hikari-"],
    ["兰斯","rance10-rance-"], ["DJMAX","djmax-marine-to-jealousy-32-"], ["Sewerslvt","sewerslvt-qipao-"],
    ["Kobaryo","kobaryo-32-classic-"], ["邪剑","doroc-jaken-avatar-"], ["想成为怪兽","miku-kaiju-monster-head-"],
    ["小动物","bouquet-cat-"]
  ];
  const progressSeries = "拼豆进度";
  const completed = new Map();
  function loadProgress(r) {
    const codes = read("progress:"+r.id,[]);
    const done = Array.isArray(codes) ? r.colors.reduce((n,[code,,qty])=>n+(codes.includes(code)?qty:0),0) : 0;
    if (done) completed.set(r.id,done);
    else completed.delete(r.id);
  }
  data.forEach(loadProgress);
  const inSeries = (r, s) => !s || r.series === s || (s === progressSeries && completed.has(r.id)) ||
    (s === "DJMAX" && r.series.startsWith("DJMAX")) ||
    (s === "Kobaryo" && r.id.startsWith("kobaryo-"));
  const groupNames = [progressSeries,...groups.map(pair => pair[0])];
  const initial = () => {
    const params = new URLSearchParams(location.hash.slice(1));
    // Keep links shared before the two editions were grouped under one series.
    if (/^兰斯\s*(?:6|10)$/u.test(params.get("series"))) {
      params.set("series", "兰斯");
      history.replaceState(history.state, "", "#" + params.toString());
    }
    const art = byId.get(params.get("art")), scope = params.get("scope");
    const series = params.get("series");
    return {
      scope: hasHistory && (scope === "history" || (!scope && art && !art.current)) ? "history" :
        scope === "favorites" || (scope === "sets" && sets.length) ? scope : "current",
      q: params.get("q") || "",
      series: (seriesList.includes(series) || groupNames.includes(series)) ? series : "",
      size: sizes.includes(Number(params.get("size"))) ? params.get("size") : "",
      sort: ["name","beads","colors"].includes(params.get("sort")) ? params.get("sort") : "recent",
      art: art?.id || "",
      editions: !!art && params.get("editions")==="1"
    };
  };
  let state = initial();
  let visible = [], suggestionsSource = [];
  const favoriteIds = () => {
    const ids = read("favorites", []);
    return new Set(Array.isArray(ids) ? ids.filter(id => byId.has(id)) : []);
  };
  let favorites = favoriteIds();
  let focusAfterClose, neighbors = [];
  function save(push = false, stamp = history.state) {
    const params = new URLSearchParams();
    if (state.scope !== "current") params.set("scope",state.scope);
    for (const k of ["q","series","size","art"]) if (state[k]) params.set(k,state[k]);
    if(state.art && state.editions) params.set("editions","1");
    if (state.sort !== "recent") params.set("sort",state.sort);
    const url = new URL(location.href);
    url.hash = params.toString();
    if (url.href !== location.href) history[push ? "pushState" : "replaceState"](stamp,"",url.href);
  }
  function sprite(r) {
    const img = el("img","pixel");
    img.width = r.width; img.height = r.height;
    img.alt = "";
    img.src = r.thumb;
    return img;
  }
  function styleArt(node,r) {
    // Vary the board behind neighboring designs while keeping each piece's
    // backdrop stable when it is sorted, filtered, or opened in the viewer.
    const shades = ["lilac","rose","mint","sky","peach","lemon","aqua","lilac"];
    const keyed = {kanami:"lilac",lia:"sky",feliss:"mint",athena:"peach",kenshin:"rose",
      rance:"mint",sill:"rose",shizuka:"lemon",maria:"sky",crook:"peach",
      rizna:"rose",urza:"mint",kou:"lilac",reset:"sky",sheila:"peach"};
    node.dataset.shade = (r.id.startsWith("rance10-") && keyed[r.id.split("-")[1]]) || shades[r.order % shades.length];
  }
  function swatch(col) {
    const node = el("i","bead");
    node.style.setProperty("--swatch", col);
    node.setAttribute("aria-hidden","true");
    return node;
  }
  function downloadLink(anchor,r) {
    // A corrected chart can keep its version and filename. Use the PNG digest for cache invalidation.
    const digest = r.offline?.match(/\/([a-f0-9]{64})\.js$/)?.[1];
    anchor.href = r.chart + (location.protocol !== "file:" && digest ? "?v="+digest.slice(0,12) : "");
    anchor.dataset.downloadId = r.id;
    const filename = r.title.replace(/[<>:"/\\|?*\p{Cc}]/gu,"").trim();
    anchor.download = filename+"-"+r.n+"x"+r.n+"-"+(r.legacy?"legacy-"+r.design_revision:editionLabel(r))+".png";
    anchor.setAttribute("aria-label","下载图纸 · "+r.title+" "+editionLabel(r)+" "+r.n+"×"+r.n+" 高清 PNG");
  }
  // An HTTP(S) download uses the PNG directly. For a double-clicked local
  // page, make a same-origin Blob from the selected chart's exact PNG bytes.
  const localFiles = new Map();
  function localPNG(r) {
    if (localFiles.has(r.id)) return localFiles.get(r.id);
    const loading = new Promise((resolve,reject) => {
      const source = document.createElement("script");
      source.src = r.offline;
      source.onload = () => {
        try {
          if (!source.beadPNG) throw new Error("没有图纸数据");
          const bytes = Uint8Array.from(atob(source.beadPNG), c => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], {type:"image/png"}));
          setTimeout(() => { localFiles.delete(r.id); URL.revokeObjectURL(url); }, 90000);
          resolve(url);
        } catch (error) { reject(error); }
        finally { source.beadPNG = ""; source.remove(); }
      };
      source.onerror = () => { source.remove(); reject(new Error("没有找到离线图纸")); };
      document.head.append(source);
    }).catch(error => { localFiles.delete(r.id); throw error; });
    localFiles.set(r.id,loading);
    return loading;
  }
  if (location.protocol === "file:") {
    document.addEventListener("click", async event => {
      const anchor = event.target.closest("a[data-download-id]");
      if (!anchor) return;
      event.preventDefault();
      const r = byId.get(anchor.dataset.downloadId);
      if (!r || anchor.getAttribute("aria-busy") === "true") return;
      anchor.setAttribute("aria-busy","true");
      const name = anchor.download;
      try {
        const href = await localPNG(r), link = document.createElement("a");
        link.href = href; link.download = name;
        document.body.append(link); link.click(); link.remove();
      } catch {
        if (state.art !== r.id) openArt(r.id);
        if(state.editions) { $("edition-original").hidden=false; $("edition-original").focus(); }
        else { $("download-error").hidden = false; $("original").focus(); }
      } finally { anchor.removeAttribute("aria-busy"); }
    });
  }
  function statusLabel(r) {
    if (r.legacy) return "编号前公开稿";
    if (!r.current) return "历史版本";
    if (r.published && r.feedback === "unreviewed") return "已发布";
    if (r.feedback === "example") return "工坊示例";
    if (r.feedback === "saved") return r.current ? "已暂存" : "曾暂存的版本";
    if (r.current) return r.feedback === "accepted" ? "已确认" : "待确认";
    if (r.feedback === "not-selected") return "未选用";
    return r.feedback === "accepted" ? "曾确认的版本" : "历史版本";
  }

  function favoriteButton(node,r) {
    const liked = favorites.has(r.id);
    node.dataset.like = r.id;
    node.setAttribute("aria-pressed", liked);
    node.title = liked ? "取消收藏" : "收藏图纸";
    const status = liked ? "已收藏" : "收藏";
    node.setAttribute("aria-label", status + " · " + r.title);
    if (node.id === "like-art") node.querySelector("span").textContent = status;
    node.onclick = event => {
      const like = !favorites.has(r.id);
      if (like) favorites.add(r.id); else favorites.delete(r.id);
      if (!write("favorites", [...favorites])) toast("当前浏览器限制存储，收藏仅在本页有效");
      if (like && root.motion === "on") burst(event.currentTarget);
      syncFavorites();
      if (state.scope === "favorites") render();
    };
  }
  function burst(anchor) {
    const dots = el("span","burst");
    dots.setAttribute("aria-hidden", "true");
    for(let i=0;i<8;i++) {
      const fleck = el("i");
      fleck.style.setProperty("--angle", i*45+"deg");
      dots.append(fleck);
    }
    anchor.append(dots);
    setTimeout(()=>dots.remove(), 640);
  }
  function syncFavorites() {
    $("like-count").hidden = !favorites.size;
    $("like-count").textContent = favorites.size;
    for (const btn of all("[data-like]")) favoriteButton(btn,byId.get(btn.dataset.like));
  }
  window.addEventListener("storage", e => {
    if (e.key==="beads:appearance" || e.key===null) {
      const next=read("appearance",{});
      userTheme=next.theme; chosenDuring=next.chosenDuring;
      updateLook();
    }
    if (e.key?.startsWith("beads:progress:") || e.key===null) {
      data.forEach(loadProgress);
      if (!$("board").open) render();
    }
    if (e.key !== "beads:favorites" && e.key !== null) return;
    favorites = favoriteIds(); syncFavorites();
    if (state.scope === "favorites") render();
  });
  const exampleFor = (s,prefix) => current.find(r => prefix && r.id.startsWith(prefix)) ||
    current.find(r => inSeries(r,s)) || data.find(r => inSeries(r,s));
  function seriesOption(name, img, compact) {
    const b = button("series-option");
    b.dataset.series = name;
    if (img) b.append(sprite(img)); else b.append(icon("grid"));
    b.append(el("span","",name || (compact ? "全部" : "全部系列")));
    if (!compact) b.append(el("small","",current.filter(r=>inSeries(r,name)).length));
    b.onclick = () => {
      if (!compact) hideSeries(true);
      state.series = name;
      save(); render();
      if (compact) b.scrollIntoView({block:"nearest", inline:"nearest", behavior:behavior()});
    };
    return b;
  }
  const progressChip = seriesOption(progressSeries,null,true);
  progressChip.firstChild.replaceWith(icon("size"));
  $("chips").append(seriesOption("",null,true),progressChip);
  for (const [name,prefix] of groups) {
    const example = exampleFor(name,prefix);
    if (example) $("chips").append(seriesOption(name, example, true));
  }
  $("series").append(seriesOption("",null,false));
  for (const s of seriesList) $("series").append(seriesOption(s,exampleFor(s),false));

  const shortName = r => r.title.replace(/\s*·\s*正面站姿$/u,"")
    .replace(/^Sewerslvt\s+\d+\s*\/\s*/u,"Jvnko · ").replace(/\s+A\s*·/u," ·")
    .replace(/^DJMAX · /u,"").replace(/\s*·\s*封面版$/u,"").replace(/\s+/g," ");

  function progressLabel(node,r) {
    node.querySelector(".built")?.remove();
    const done=completed.get(r.id);
    if (!done) return;
    const percent=Math.min(99,Math.max(1,Math.round(done/r.qty*100)));
    const label=el("span","built",done===r.qty?"已完成":percent+"%");
    label.title="已拼 "+fmt(done)+" / "+fmt(r.qty)+" 粒";
    label.style.setProperty("--percent",done===r.qty?"100%":percent+"%");
    node.append(label);
  }

  function byline(records) {
    const line = el("p","byline");
    for (const [key,label,unit] of [["author","图纸作者","位作者"],["model","制图模型","种模型"]]) {
      const values = [...new Set(records.map(r=>r[key] || "未记录"))];
      const part = el("span");
      part.title = label+" · "+values.join("、");
      part.append(icon(key),el("span","sr",label+" "),el("bdi","",values.length===1 ? values[0] : values.length+" "+unit));
      line.append(part);
    }
    const r=records[0];
    if (records.length===1 && r.source_kind==="direct" && r.source_credit) {
      const ref=el("span");
      ref.title="素材来源 · "+r.source_credit;
      const short=fromCursorSeries(r) ? "Ttic3（B 站）" :
        r.source_credit.match(/（X (@\w+)）/)?.[1] || r.source_credit.split(" · ")[0];
      ref.append(icon("link"),el("bdi","","来源 · "+short));
      line.append(ref);
    }
    return line;
  }
  function card(r) {
    const article = el("article","card");
    styleArt(article,r);
    article.dataset.art = r.id;
    const preview = el("div","art-zone");
    const art = button("art-button",null,"查看"+r.title+"详情");
    art.append(sprite(r));
    if (r.current && r.feedback !== "accepted" && !r.published) {
      art.append(el("span","status",statusLabel(r)));
      art.setAttribute("aria-label", art.title + " · " +statusLabel(r));
    }
    const like = button("like icon-only");
    like.append(icon("heart")); favoriteButton(like,r);
    preview.append(art,like);
    const content = el("div","card-content");
    const series = el("div","eyebrow");
    const version=button("version-tag");
    const count=editionsOf(r).length;
    version.title="查看版本记录 · "+count+" 版";
    version.setAttribute("aria-label",r.title+" · "+editionLabel(r)+" · 查看版本记录");
    version.append(icon("history"),document.createTextNode(editionLabel(r)));
    version.onclick=()=>openArt(r.id,visible,false,true);
    if(count>1) version.classList.add("multiple");
    series.append(el("span","series-name",r.series),version);
    progressLabel(series,r);
    const header = el("h3"), title = button("card-title",shortName(r));
    title.title = r.title;
    header.append(title);
    const meta=el("p","meta");
    meta.append(el("span","",r.n+"×"+r.n),el("span","",r.colors.length+" 色"),el("span","",fmt(r.qty)+" 粒"));
    const footer=el("div","card-footer"), colors=el("div","swatches");
    colors.setAttribute("aria-hidden","true");
    for (const [,hex] of r.colors.slice(0,5)) colors.append(swatch(hex));
    const link=el("a","download");
    link.append(icon("download"), el("span","","下载图纸")); downloadLink(link,r);
    footer.append(colors,link);
    content.append(series,header,byline([r]),meta,footer);
    article.append(preview,content);
    art.onclick = title.onclick = () => openArt(r.id);
    return article;
  }
  function setCard(set) {
    const members = set.members.map(id=>byId.get(id));
    const card = el("article","card bundle");
    card.dataset.shade = ["mint","sky","rose","peach","lilac","lemon","aqua"][sets.indexOf(set)%7];
    const group = el("div","art-zone");
    for (const r of members) {
      const b = button("cast-member",null,"查看" + r.title + " " + r.n + "格");
      b.append(sprite(r)); b.onclick = () => openArt(r.id, members);
      group.append(b);
    }
    const content = el("div","card-content"), footer = el("div","card-footer");
    const dimensions = [...new Set(members.map(r=>r.n))].sort((a,b)=>a-b).join(" / ");
    const meta = el("p","meta");
    meta.append(el("span","",members.length+" 款"), el("span","",dimensions+" 格"), el("span","",fmt(members.reduce((a,r)=>a+r.qty,0))+" 粒"));
    const revision = location.protocol === "file:" ? "" : "?v="+set.bytes;
    const materials = el("a","plain","备豆清单");
    materials.prepend(icon("out")); materials.href = set.materials+revision; materials.target = "_blank"; materials.rel = "noopener";
    const link = el("a","download","下载套装");
    link.prepend(icon("download")); link.href = set.zip+revision; link.download = set.title+".zip";
    link.title = "下载 "+set.title+" · ZIP "+(set.bytes/1048576).toFixed(1)+" MB";
    footer.append(materials,link);
    content.append(el("h3","",set.title),byline(members),meta,footer);
    card.append(group,content);
    return card;
  }

  function render() {
    const scope = state.scope, packs = scope === "sets", liked = scope === "favorites";
    // Match edition tags as a whole so “兰斯 6” cannot match incidental digits in bead counts.
    const tokens = state.q.trim().replace(/兰斯\s+(6|10)(?=\s|$)/gu, "兰斯$1")
      .split(/\s+/).map(normalize).filter(Boolean);
    const scores = new Map();
    // A character can share a name with its entire series (notably 兰斯).
    // Put exact names ahead of series and tag matches in a text search.
    const rank = r => {
      if (!scores.has(r)) {
        const name = normalize(shortName(r).split("·")[0]);
        const words = r.id.toLowerCase().split("-");
        scores.set(r,tokens.reduce((score,t)=>score + (name===t ? 3 : words.includes(t) ? 2 : name.includes(t) ? 1 : 0),0));
      }
      return scores.get(r);
    };
    $("sort").options[0].textContent = tokens.length ? "相关优先" : "最近更新";
    const match = r => inSeries(r, state.series) && (!state.size || String(r.n) === state.size) &&
      tokens.every(t => contains(r,t));
    const matches = data.filter(match);
    const items = matches.filter(r => liked ? favorites.has(r.id) : r.current === (scope !== "history")).sort((a,b) => {
      if (state.sort === "beads") return a.qty-b.qty || recent(a,b);
      if (state.sort === "colors") return a.colors.length-b.colors.length || recent(a,b);
      if (state.sort === "name") return a.title.localeCompare(b.title,"zh-CN",{numeric:true}) || newestFirst(a,b);
      return (tokens.length && rank(b)-rank(a)) || (scope==="history" ? newestFirst(a,b) : 0) || recent(a,b);
    });
    const displayed = packs ? sets.filter(s => s.members.some(id => match(byId.get(id)))) : items;
    suggestionsSource = displayed;
    visible = packs ? displayed.flatMap(s => s.members.map(id=>byId.get(id)).filter(match)) : items;
    for (const b of all("[data-scope]")) b.setAttribute("aria-pressed", b.dataset.scope === scope);
    for (const b of all(".series-option")) b.setAttribute("aria-pressed", b.dataset.series === state.series);
    const otherSeries = state.series && !groupNames.includes(state.series);
    $("series-toggle").classList.toggle("chosen", !!otherSeries);
    $("series-toggle").querySelector("span").textContent = otherSeries ? state.series : "更多系列";
    $("series-toggle").setAttribute("aria-label", otherSeries ? "更多系列，当前为" + state.series : "更多系列");
    $("categories").hidden = packs;
    $("history-note").hidden = scope!=="history";
    const first=visible[0];
    sourceNote($("series-credit"),first?.source_credit && visible.every(r=>
      r.source_credit===first.source_credit && r.source_url===first.source_url) ? first : null);
    const pool=scope==="history" ? data.filter(r=>!r.current) : liked ? data.filter(r=>favorites.has(r.id)) : current;
    for(const b of all(".series-option")) {
      const amount=pool.filter(r=>inSeries(r,b.dataset.series)).length;
      if(b.querySelector("small")) b.querySelector("small").textContent=amount;
      if(b!==progressChip) b.hidden=scope==="history" && !amount;
    }
    progressChip.hidden = !completed.size && state.series!==progressSeries;
    $("result-title").textContent = packs ? "系列套装" : liked ? "我的收藏" : scope === "history" ? "历史版本" :
      state.q.trim() ? "搜索结果" : (state.series || state.size) ? "筛选结果" : "全部作品";
    $("result-count").textContent = displayed.length + (packs ? " 套" : " 款");
    $("grid").classList.toggle("sets", packs);
    $("grid").replaceChildren(...displayed.map(packs ? setCard : card));
    $("empty").hidden = !!displayed.length;
    const switchButton = $("empty-scope");
    const alternative = matches.filter(r=>r.current === (scope !== "current")).length;
    switchButton.hidden = !alternative || (!hasHistory && scope === "current");
    switchButton.textContent = scope === "current" ? "查看历史版本" : "查看作品库";
    const noLikes = liked && !favorites.size;
    $("empty-title").textContent = noLikes ? "还没有收藏图纸" : packs ? "没有匹配的套装" : "没有找到匹配的图纸";
    $("empty-tip").textContent = noLikes ? "点图纸上的爱心，把想拼的作品放在这里。" : "试试换个关键词，或放宽筛选条件。";
    $("empty-reset").textContent = noLikes ? "去作品库逛逛" : "清除筛选";
    if (noLikes) switchButton.hidden = true;
    $("sort").parentElement.hidden = packs;
    $("view-switch").hidden = packs;
    document.querySelector(".filters .divider").hidden = packs;
    $("combine").hidden = !liked || !items.length;
    $("random").disabled = !visible.length;
    $("clear-query").hidden = !state.q;
    const filters = [state.q && "“"+state.q+"”",state.series,state.size && state.size+" 格"].filter(Boolean);
    $("active-filters").hidden = !filters.length;
    $("filter-description").textContent = filters.join(" · ");
    $("query").placeholder = packs ? "搜索套装里的角色…" : liked ? "在收藏里搜索…" : "搜索角色、系列或色号…";
    suggest();
  }

  function syncControls() {
    $("query").value = state.q; $("size").value = state.size; $("sort").value = state.sort;
  }
  const behavior = () => root.motion === "off" ? "instant" : "smooth";
  function scrollHome() { window.scrollTo({top:0,behavior:behavior()}); }
  function changeScope(scope,keep = false) {
    if (state.scope === scope && !state.art && !state.q && !state.series && !state.size) { scrollHome(); return; }
    state.scope = scope;
    if (!keep) Object.assign(state, {q:"",series:"",size:""});
    state.art = ""; state.editions=false; save(true,null); syncControls(); render(); showArt();
    $("chips").scrollLeft = 0;
    if (window.scrollY>0) $("works").scrollIntoView({block:"start",behavior:behavior()});
  }
  function reset() {
    if (state.scope === "favorites" && !favorites.size) { changeScope("current"); return; }
    Object.assign(state,{q:"",series:"",size:"",sort:"recent"});
    syncControls(); save(); render(); $("chips").scrollLeft = 0;
  }
  function goSearch() {
    $("query").focus({preventScroll:true}); $("query").select(); scrollHome();
  }
  // On phones the keyboard often covers the grid. Keep a compact set of
  // real matches next to the field, with the same order and filters as below.
  const field = $("query"), suggestions = $("suggestions"), options = $("search-options");
  let highlight = -1;
  function hideSuggestions() {
    highlight = -1;
    suggestions.hidden = true;
    field.setAttribute("aria-expanded","false");
    field.removeAttribute("aria-activedescendant");
  }
  function positionSuggestions() {
    if (suggestions.hidden) return;
    const anchor = $("search-form").getBoundingClientRect();
    const viewport = window.visualViewport;
    const bottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
    if (anchor.top < document.querySelector(".mast").offsetHeight - 4 || bottom <= anchor.bottom+44)
      return hideSuggestions();
    const beforeCards = $("grid").getBoundingClientRect().top-anchor.bottom-18;
    Object.assign(suggestions.style, {
      top:anchor.bottom+scrollY+9+"px", left:anchor.left+scrollX+"px",
      width:Math.min(Math.max(290,anchor.width),innerWidth-anchor.left-10)+"px",
      maxHeight:Math.min(310,bottom-anchor.bottom-16,beforeCards)+"px"
    });
  }
  function chooseMatch(index) {
    const match = suggestionsSource[index];
    if (!match) return;
    hideSuggestions(); field.blur();
    if (state.scope==="sets") {
      const card = $("grid").children[index];
      card.querySelector(".cast-member").focus({preventScroll:true});
      card.scrollIntoView({block:"center",behavior:behavior()});
    } else openArt(match.id);
  }
  function suggest() {
    hideSuggestions();
    if (state.art || !state.q.trim() || document.activeElement !== field) return;
    const packs = state.scope==="sets";
    options.setAttribute("aria-label",packs ? "匹配的套装" : "匹配的图纸");
    options.replaceChildren(...suggestionsSource.slice(0,4).map((entry,index) => {
      const r = packs ? byId.get(entry.members[0]) : entry;
      const row = el("li");
      row.id = "match-"+index;
      row.setAttribute("role","option");
      row.setAttribute("aria-selected","false");
      row.append(sprite(r),el("span","",packs ? entry.title : shortName(r)),
        el("small","",packs ? entry.members.length+" 款" : r.n+"×"+r.n),icon("right"));
      row.onclick = () => chooseMatch(index);
      return row;
    }));
    $("show-results").textContent = visible.length ? "查看全部 "+$("result-count").textContent : "没有匹配的图纸，试试其他关键词";
    suggestions.hidden = false;
    field.setAttribute("aria-expanded","true");
    positionSuggestions();
  }
  field.addEventListener("input", e => {
    if (!e.isComposing) { state.q=field.value; save(); render(); }
  });
  field.addEventListener("compositionend", () => {
    if (state.q!==field.value) { state.q=field.value; save(); render(); }
  });
  field.addEventListener("focus", suggest);
  field.addEventListener("blur", hideSuggestions);
  field.addEventListener("keydown", e => {
    if (suggestions.hidden || e.isComposing) return;
    const n=options.childElementCount;
    if (e.key==="Escape") { e.preventDefault(); hideSuggestions(); }
    else if (n && (e.key==="ArrowDown" || e.key==="ArrowUp")) {
      e.preventDefault();
      if (highlight>=0) options.children[highlight].setAttribute("aria-selected","false");
      const down=e.key==="ArrowDown";
      highlight=highlight<0 ? (down?0:n-1) : (highlight+(down?1:-1)+n)%n;
      const active=options.children[highlight];
      active.setAttribute("aria-selected","true");
      active.scrollIntoView({block:"nearest"});
      field.setAttribute("aria-activedescendant",active.id);
    } else if (e.key==="Enter" && highlight>=0) {
      e.preventDefault(); chooseMatch(highlight);
    }
  });
  // Keep focus in the combobox until the click. Cancelling pointerdown
  // instead would suppress the synthetic click after a tap in WebKit.
  suggestions.addEventListener("mousedown", e => e.preventDefault());
  $("show-results").onclick = () => $("search-form").requestSubmit();
  window.addEventListener("scroll",()=>{
    if (!suggestions.hidden && field.getBoundingClientRect().bottom < document.querySelector(".mast").offsetHeight)
      hideSuggestions();
  },{passive:true});
  window.addEventListener("resize",positionSuggestions);
  window.visualViewport?.addEventListener("resize",positionSuggestions);
  function visitGrid() {
    hideSuggestions();
    $("works").focus({preventScroll:true});
    $("works").scrollIntoView({behavior:behavior()});
  }
  document.querySelector(".skip").onclick = e => { e.preventDefault(); visitGrid(); };
  $("search-form").addEventListener("submit", e => {
    e.preventDefault();
    visitGrid();
  });
  $("clear-query").onclick = () => {
    $("query").value = ""; state.q = ""; save(); render(); $("query").focus();
  };
  for (const k of ["size","sort"]) $(k).onchange = () => { state[k]=$(k).value; save(); render(); };
  for (const b of all("[data-scope]")) b.onclick = () => changeScope(b.dataset.scope);
  $("empty-scope").onclick = () => changeScope(state.scope === "current" ? "history" : "current",true);
  $("reset").onclick = $("empty-reset").onclick = reset;
  const piyo=current.find(r=>r.id.startsWith("djmax-cursor-piyo-"));
  if(piyo) $("back-top").prepend(sprite(piyo));
  $("back-top").onclick = scrollHome;
  $("quick-search").onclick = goSearch;
  let lastRandom;
  $("random").onclick = () => {
    const choices=visible.length>1 ? visible.filter(r => r.id !== lastRandom) : visible;
    if (!choices.length) return;
    lastRandom = choices[Math.floor(Math.random()*choices.length)].id;
    openArt(lastRandom,visible,true);
  };
  const checkScroll = () => {
    $("back-top").hidden = window.scrollY < window.innerHeight*.8;
    document.querySelector(".mast").classList.toggle("scrolled",window.scrollY>240);
  };
  window.addEventListener("scroll", checkScroll, {passive:true});
  checkScroll();

  // Details and the parts list share the exact same MARD quantities.
  const lines = rows => rows.map(([code,,qty])=>code+"\t"+qty).join("\n");
  const materialLabel = code => ({H1:"H1 透明豆",H2:"H2 白豆",G1:"G1 偏黄",G18:"G18 浅肤参考"})[code] || code;
  function materials(node,colors) {
    const note = $(node.id === "materials" ? "material-note" : "shopping-note");
    const codes = new Set(colors.map(([code])=>code));
    const hints = [];
    if (codes.has("H1")) hints.push("H1 是透明豆，H2 是白豆，空格不放豆。");
    if (codes.has("G1")) hints.push("G1 实物偏黄，浅肤可参考 G18。");
    note.textContent = hints.join(" ");
    note.hidden = !hints.length;
    node.replaceChildren(...colors.map(([code,hex,qty]) => {
      const li = el("li");
      li.title = materialLabel(code);
      li.append(swatch(hex),el("span","",code),el("span","quantity",fmt(qty)+" 粒"));
      return li;
    }));
  }
  function shoppingList() {
    if (!visible.length) return;
    const rows = new Map();
    for (const r of visible) for (const [code,hex,n] of r.colors) {
      if (!rows.has(code)) rows.set(code,[code,hex,0]);
      rows.get(code)[2] += n;
    }
    const colors = [...rows.values()].sort((a,b)=>b[2]-a[2] || a[0].localeCompare(b[0],"en",{numeric:true}));
    const total = colors.reduce((sum,row)=>sum+row[2],0);
    const summary = visible.length+" 款 · "+colors.length+" 色 · "+fmt(total)+" 粒";
    $("shopping-summary").textContent = summary;
    $("shopping-about").textContent = "当前筛选中的每款各拼一份，未计余量";
    $("shopping-names").replaceChildren(...visible.map(r => el("li","",r.title+" · "+r.n+" 格")));
    materials($("shopping-colors"),colors);
    $("shopping-copy").onclick = () => copy("MARD 221 · "+summary+"\n"+lines(colors), "已复制合并清单");
    $("shopping-save").onclick = () => {
      const csv = "\uFEFFMARD 色号,粒数\r\n"+colors.map(([code,,n])=>code+","+n).join("\r\n")+"\r\n合计,"+total+"\r\n";
      const link = el("a");
      link.href = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
      link.download = "MARD-合并备豆清单-"+visible.length+"款.csv";
      document.body.append(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    };
    $("shopping").showModal();
    $("shopping").scrollTop = 0;
  }

  const modal = $("detail");
  const termsNotice = $("terms-notice");
  function showTermsNotice() {
    // Compare the published text, independently of catalog and artwork versions.
    // A correction without a version bump should still reach returning readers.
    const text=(window.BEAD_TERMS || "").trim();
    const agreement=text.replace(/\s+/g," ");
    const key="terms-notice";
    const seen=read(key,"");
    if (!agreement || seen===agreement) return;
    if (seen) $("notice-title").textContent="图纸使用公约已更新";
    const edition=text.match(/^第\s*[\d.]+\s*版[^\r\n]*/m)?.[0] || "";
    for (const part of edition.replace("（北京时间）","").split(" · ")) {
      if (part) $("notice-edition").append(el("span","",part));
    }

    // Only an explicit acknowledgement persists. Escape dismisses this visit.
    $("notice-ack").onclick=()=>{
      write(key,agreement);
      termsNotice.close();
    };
    const syncNotice=e=>{
      if (e.key==="beads:"+key && read(key,"")===agreement) termsNotice.close();
    };
    // Native fragment navigation to #terms or #compare can clear autofocus.
    const focusNotice=()=>{
      if (termsNotice.open && !termsNotice.contains(document.activeElement)) {
        $("notice-title").focus({preventScroll:true});
      }
    };
    window.addEventListener("pageshow",focusNotice);
    window.addEventListener("hashchange",focusNotice);
    window.addEventListener("storage",syncNotice);
    termsNotice.addEventListener("close",()=>{
      window.removeEventListener("pageshow",focusNotice);
      window.removeEventListener("hashchange",focusNotice);
      window.removeEventListener("storage",syncNotice);
      // Resume the requested link, without inserting a step into Back history.
      showArt(); syncLayer();
    },{once:true});
    termsNotice.showModal();
  }
  let preview = "pixel";
  const surface = window.createBeadBoard({$,el,button,icon,read,write,fmt,swatch,materialLabel,toast,downloadLink,
    openPanel:panel=>pushLayer("board",panel),closePanel:closeLayer});
  const editions = window.BeadEditions.setup({$,el,button,icon,downloadLink,editionsOf,decode:surface.decode,
    select(r,open){
      state.art=r.id;
      sourceNote($("edition-credit"),r);
      state.editions=!open;
      save();
      if(open) { neighbors=editionsOf(r); showArt(); }
    }
  });
  window.setupCompare({$,el,button,icon,decode:surface.decode,data:data.filter(r=>r.feedback!=="saved"),
    select(r) { $("compare").close(); openArt(r.id,editionsOf(r)); }
  });
  $("compare-launch").onclick=()=>pushLayer("compare");
  document.querySelectorAll('a[href="#terms"]').forEach(a=>a.onclick=e=>{ e.preventDefault();pushLayer("terms"); });
  $("versions-toggle").onclick=()=>{ state.editions=true; save(); showArt(); };
  $("back-detail").onclick=()=>{ state.editions=false; save(); showArt(); };
  // The device Back button should dismiss only the topmost layer. Local
  // progress and shopping state never become part of a shared pattern link.
  function syncLayer() {
    if (termsNotice.open) return;
    const layer=history.state?.layer || location.hash.slice(1);
    const r=byId.get(state.art);
    if (layer==="board" && r?.origin && modal.open) {
      if (!$("board").open) surface.open(r);
      else surface.syncPanel();
    } else if ($("board").open) $("board").close();
    if (layer==="shopping" && !r && state.scope==="favorites") {
      if (!$("shopping").open) shoppingList();
    } else if ($("shopping").open) $("shopping").close();
    for(const name of ["terms","compare"]){
      const pane=$(name);
      if(layer===name && !pane.open){ pane.showModal(); pane.scrollTop=0; }
      else if(layer!==name && pane.open) pane.close();
    }
  }
  function pushLayer(layer,panel) {
    history.pushState({layer,panel},"",location.href);
    syncLayer();
  }
  function closeLayer() {
    if (history.state?.layer) history.back();
    else {
      if(["#terms","#compare"].includes(location.hash)) history.replaceState(null,"",location.pathname+location.search);
      syncLayer();
    }
  }
  $("combine").onclick = () => pushLayer("shopping");
  $("start-board").onclick = () => pushLayer("board");
  $("board-back").onclick = $("shopping-close").onclick = closeLayer;
  for (const dialog of [$("board"),$("shopping"),$("terms"),$("compare")]) {
    dialog.addEventListener("cancel", e => { e.preventDefault(); closeLayer(); });
  }
  for(const b of all("[data-dismiss]")) b.onclick=closeLayer;
  function boardLabel(r) {
    const done=completed.get(r.id);
    $("start-board").lastChild.textContent = !done ? "开始拼豆" : done===r.qty ? "查看格纸" : "继续拼豆";
  }
  $("board").addEventListener("close",()=>{
    const r = byId.get($("board-download").dataset.downloadId);
    if (!r) return;
    loadProgress(r);
    if (state.art===r.id) boardLabel(r);
    progressChip.hidden = !completed.size && state.series!==progressSeries;
    if (state.series===progressSeries) render();
    else {
      const label=all(".card[data-art]").find(card=>card.dataset.art===r.id)?.querySelector(".eyebrow");
      if (label) progressLabel(label,r);
    }
    $("toast").hidden=true;
  });
  function openArt(id,group = visible,surprise = false,versions = false) {
    if (!byId.has(id)) return;
    focusAfterClose = document.activeElement;
    neighbors = group.some(r=>r.id===id) ? group : [byId.get(id)];
    state.art = id;
    state.editions=versions;
    save(true, {openedArt:true});
    showArt(surprise);
  }
  function closeArt() {
    if (!state.art) return;
    if (history.state?.openedArt) history.back();
    else { state.art = ""; state.editions=false; save(false,null); showArt(); }
  }
  function shiftArt(direction) {
    if (neighbors.length < 2) return;
    const index = neighbors.findIndex(r=>r.id === state.art);
    state.art = neighbors[(index+direction+neighbors.length)%neighbors.length].id;
    save(); showArt();
  }
  function showPreview(r,surprise) {
    const art = $("detail-art");
    const image = sprite(r);
    image.alt = r.title+"拼豆成品";
    art.replaceChildren(image);
    for (const b of all("[data-preview]")) b.setAttribute("aria-pressed", b.dataset.preview === preview);
    const animate = surprise && root.motion === "on";
    if (preview === "bead" || animate) surface.preview(r,art,preview==="bead",animate);
  }
  for (const b of all("[data-preview]")) b.onclick = () => {
    preview = b.dataset.preview; showPreview(byId.get(state.art));
  };
  function showArt(surprise) {
    if (termsNotice.open) return;
    const r = byId.get(state.art);
    if (!r) {
      if (modal.open) {
        if ($("board").open) $("board").close();
        modal.close();
        if (focusAfterClose?.isConnected) focusAfterClose.focus({preventScroll:true});
        else if (focusAfterClose?.closest?.(".card")) $("works").focus({preventScroll:true});
      }
      return;
    }
    if (!neighbors.some(item=>item.id===state.art)) neighbors = visible.includes(r) ? visible : [r];
    modal.querySelector(".detail-body").hidden=state.editions;
    $("editions").hidden=!state.editions;
    modal.setAttribute("aria-labelledby",state.editions?"editions-heading":"detail-title");
    for (const id of ["detail-credit","edition-credit","board-credit"]) sourceNote($(id),r);
    if(state.editions){
      if(!modal.open) modal.showModal();
      editions.open(r);
      $("back-detail").focus({preventScroll:true});
      return;
    }
    $("edition-count").textContent = editionsOf(r).length;
    $("detail-title").textContent = r.title;
    $("detail-series").textContent = r.series;
    $("detail-author").textContent = r.author || "未记录";
    $("detail-model").textContent = r.model || "未记录";
    $("copy-credit").hidden = !r.author || !r.model;
    $("copy-credit").onclick = () => copy([
      "《"+r.title+"》 "+r.n+"×"+r.n+" · "+editionLabel(r),
      "图纸作者 "+r.author+" · 制图模型 "+r.model,
      "使用 fufubean 的 bead-patterns Skill 制作",
      ...sourceText(r),
      r.feedback==="saved"?"https://github.com/Kashimiya/fufubean":"https://kashimiya.github.io/fufubean/#art="+encodeURIComponent(r.id)
    ].join("\n"),"已复制署名。转载前请先确认授权。");
    $("detail-state").textContent = [statusLabel(r),editionLabel(r),r.released_on||r.date].filter(Boolean).join(" · ");
    const rights=$("detail-rights");
    rights.replaceChildren();
    if(r.pattern_license==="MIT"){
      const mit=el("a","","MIT 许可");mit.href="LICENSE";mit.target="_blank";mit.rel="noopener";
      rights.append("工坊原创示例，沿用 ",mit);
    }else if(r.pattern_license){
      const use=button("plain","图纸使用公约");
      use.onclick=()=>pushLayer("terms");
      rights.append("免费非商用 · 转载须获准并署名　",use);
    }else rights.textContent="本机暂存 · 尚未公开";
    styleArt($("detail-preview"),r);
    $("page-number").textContent = (neighbors.indexOf(r)+1)+" / "+neighbors.length;
    document.querySelector(".pager").hidden = neighbors.length < 2;
    showPreview(r,surprise);
    const numbers=$("detail-numbers"); numbers.replaceChildren();
    for (const [label,value] of [["格数",r.n+"×"+r.n],["MARD 色数",r.colors.length+" 色"],["用豆总数",fmt(r.qty)+" 粒"]]) {
      const pair=el("div"); pair.append(el("dt","",label),el("dd","",value)); numbers.append(pair);
    }
    materials($("materials"),r.colors);
    downloadLink($("download"),r);
    $("original").href=$("download").href; $("download-error").hidden=true;
    $("copy-art").onclick = () => copy(r.title+" · "+r.n+"×"+r.n+" · MARD 221 · "+r.qty+" 粒\n"+lines(r.colors),"已复制用豆清单");
    favoriteButton($("like-art"),r);
    $("share-art").hidden = r.feedback === "saved";
    $("share-art").onclick = () => {
      const base = location.protocol === "file:" ? "https://kashimiya.github.io/fufubean/" : location.href.split("#")[0];
      copy(base+"#art="+encodeURIComponent(r.id),"已复制图纸链接");
    };
    $("start-board").hidden = !r.origin;
    boardLabel(r);
    const prior = r.current && r.feedback === "unreviewed" && byId.get(r.approved_fallback);
    const priorLink = $("prior-download");
    priorLink.hidden = !prior || prior.feedback !== "accepted";
    if (!priorLink.hidden) {
      downloadLink(priorLink,prior);
      priorLink.textContent = "下载已确认版 "+editionLabel(prior);
      priorLink.setAttribute("aria-label",priorLink.textContent+" · "+prior.title+" "+prior.n+"×"+prior.n);
    }
    if (!modal.open) modal.showModal();
    $("detail").scrollTop = 0;
    document.querySelector(".detail-info").scrollTop = 0;
  }
  $("prev-art").onclick = () => shiftArt(-1);
  $("next-art").onclick = () => shiftArt(1);
  $("close").onclick = closeArt;
  modal.addEventListener("cancel",e=>{e.preventDefault();closeArt();});
  for (const dialog of [modal,$("shopping"),$("terms"),$("compare")]) {
    dialog.addEventListener("click", e => {
      if (e.target === dialog) dialog === modal ? closeArt() : closeLayer();
    });
  }

  function restore() {
    const next = initial();
    if (JSON.stringify(state) === JSON.stringify(next)) { syncLayer(); return; }
    const changedScope = ["q","scope","series","sort","size"].some(key=>state[key]!==next[key]);
    state = next;
    if (changedScope) { neighbors = []; syncControls(); render(); }
    showArt(); syncLayer();
  }
  window.addEventListener("popstate", restore);
  window.addEventListener("hashchange", restore);
  document.addEventListener("keydown",e=>{
    if (termsNotice.open) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || $("board").open || $("shopping").open || $("terms").open || $("compare").open || state.editions) return;
    if (modal.open) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault(); shiftArt(e.key === "ArrowLeft"?-1:1);
      }
    } else if (e.key === "/" && !["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName)) {
      e.preventDefault(); goSearch();
    }
  });
  const stats = $("collection-stats");
  stats.replaceChildren();
  for (const label of [current.length+" 款作品",new Set(current.map(r=>r.series)).size+" 个系列","MARD 221 色板"])
    stats.append(el("span","",label));
  updateLook(); syncControls(); render(); syncFavorites();
  showTermsNotice(); showArt(); syncLayer();
  theatre = window.mountTheatre({$,button,icon,openArt,current});
  window.mountDrop({$,current,read,write});
})();
