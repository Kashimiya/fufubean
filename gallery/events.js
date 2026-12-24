// Loaded before the first paint. Event IDs belong to a single run, even
// when another year's edition reuses its artwork and scripts.
(() => {
  "use strict";
  const themes = new Map([
    ["sakura","樱花晴空"], ["soda","苏打海湾"], ["orbit","星糖列车"],
    ["maple","枫糖小镇"], ["noel","平安雪夜"]
  ]);
  const calendar = [
    { id:"noel-2026", from:"2026-12-24", through:"2027-01-01", theme:"noel",
      openingGroup:"noel" }
  ];
  const day = 86400000, offset = 8*3600000; // Beijing time, inclusive calendar dates.
  const date = (now=Date.now()) => new Date(now+offset).toISOString().slice(0,10);
  const untilMidnight = () => day-(Date.now()+offset)%day;
  function current(today=date()) {
    return calendar.find(e=>e.from<=today && today<=e.through);
  }
  function themeFor(preference,event) {
    if (event && preference?.chosenDuring!==event.id) return event.theme;
    return themes.has(preference?.theme) ? preference.theme : "sakura";
  }

  // Matching scripts have weight 1 unless explicitly overridden by ID.
  // "Next" and autoplay use the full programme, as does an empty event pool.
  function opening(scripts,event,random=Math.random) {
    const weights=scripts.map(({id,group})=>{
      const weight=event?.openings?.[id] ?? (group && event?.openingGroup===group ? 1 : 0);
      return Number.isFinite(weight) && weight>0 ? weight : 0;
    });
    const total=weights.reduce((a,b)=>a+b,0);
    if (!total) return Math.floor(random()*scripts.length);
    let pick=random()*total;
    for (let i=0;i<weights.length;i++) {
      if (pick<weights[i]) return i;
      pick-=weights[i];
    }
    return weights.findLastIndex(weight=>weight>0);
  }

  window.BeadEvents={themes,date,current,untilMidnight,themeFor,opening};
})();
