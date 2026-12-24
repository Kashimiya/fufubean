// Run with node --test tests/events.test.cjs. No browser or third-party modules required.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const scope = {window:{}};
vm.runInNewContext(readFileSync(join(__dirname,"../gallery/events.js"),"utf8"),scope);
const {date,current,themeFor,opening} = scope.window.BeadEvents;
const event = current("2026-12-24");

test("the holiday includes all of January 1 in Beijing",()=>{
  const active = utc => current(date(Date.parse(utc)));
  assert.equal(active("2026-12-23T15:59:59.999Z"),undefined);
  assert.equal(active("2026-12-23T16:00:00Z").id,"noel-2026");
  assert.equal(active("2027-01-01T15:59:59.999Z"),event);
  assert.equal(active("2027-01-01T16:00:00Z"),undefined);
});

test("automatic skin is temporary, explicit choice survives until the next event",()=>{
  const original = {theme:"soda",mode:"dark",view:"list"};
  assert.equal(themeFor(original,event),"noel");
  assert.equal(themeFor(original,undefined),"soda");
  const picked = {theme:"orbit",chosenDuring:event.id};
  assert.equal(themeFor(picked,event),"orbit");
  assert.equal(themeFor(picked,undefined),"orbit");
  assert.equal(themeFor(picked,{...event,id:"different"}),"noel");
  assert.equal(themeFor({},event),"noel");
  assert.equal(themeFor({theme:"unknown"}),"sakura");
});

// These are plain IDs to exercise scheduling, independent of which acts exist.
const regular = [{id:"a"},{id:"b"},{id:"c"}];
const combined = [...regular,...["d","e","f"].map(id=>({id,group:"noel"}))];
const draw = (scripts,campaign,n) => Array.from({length:n},(_,i)=>
  scripts[opening(scripts,campaign,()=>(i+.5)/n)].id).join("");

test("no registered holiday acts falls back to all available acts",()=>{
  assert.equal(draw(regular,event,6),"aabbcc");
  assert.equal(draw(regular,{openings:{missing:4}},3),"abc");
});
test("only the matching group opens during the event, all can open afterwards",()=>{
  assert.equal(draw(combined,event,6),"ddeeff");
  assert.equal(draw(combined,undefined,6),"abcdef");
});
test("per-act weights override defaults and leave the programme intact",()=>{
  assert.equal(draw(combined,{...event,openings:{d:0,e:3}},4),"eeef");
  assert.equal(draw(combined,{openings:{a:1,f:2}},3),"aff");
  assert.equal(draw(combined,undefined,6),"abcdef");
});
