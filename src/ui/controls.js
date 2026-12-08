// Painel de equipes e pilotos (força, presets, nomes editáveis) e dados da pista.
// Os nomes editáveis ficam salvos no navegador (mesma chave "f1rc:teams").
import { $, S, recalcForm, rnd, clamp, fmtTime } from "../simulation/engine.js";
import { TEAMS, BASE_TEAMS, SES_META } from "../data/teams.js";
import { store } from "../services/storage.js";
import { renderTower, showResults } from "./timing-tower.js";
import { draw } from "./canvas-renderer.js";
import { weatherLabel } from "../simulation/weather.js";

export function updateWeatherBadge(){
  const el = $("#wxBadge");
  if(el) el.textContent = weatherLabel();
}

export function updateTrackUI(){
  const t=S.track, meta=SES_META[S.session];
  $("#tn").textContent = t.name;
  $("#flag").textContent = t.flag;
  $("#sessBadge").textContent = meta.badge;
  updateWeatherBadge();
  $("#sessName").textContent = meta.short;
  $("#fLen").textContent = (t.length/1000).toFixed(3).replace(".",",")+" km";
  const laps = S.type==="race" ? S.laps : "—";
  $("#fLaps").textContent = laps;
  $("#fDist").textContent = S.type==="race" ? (t.length*S.laps/1000).toFixed(0)+" km" : "—";
  $("#fPole").textContent = fmtTime(t.pole);
  $("#miniL").textContent = `${t.city} · ${t.country}`;
  $("#hint").textContent = S.type==="race"
    ? `${meta.label} em ${t.name}: ${S.laps} voltas. Ajuste as forças e dê o play.`
    : `${meta.label} em ${t.name}: todos buscam a melhor volta.`;
}


export function buildTeams(){
  const box=$("#tm"); box.innerHTML="";
  TEAMS.forEach((tm,ti)=>{
    const d=document.createElement("div"); d.className="team";
    d.innerHTML =
      `<div class="team-top">
         <span class="sw" style="background:${tm.color}"></span>
         <input class="tname-in" value="${esc(tm.name)}" maxlength="20" data-t="${ti}" data-k="team" aria-label="Nome da equipe" spellcheck="false">
         <span class="tval" data-v="car-${ti}">${tm.car}</span>
       </div>
       <div class="carline">
         <span class="carlbl">carro</span>
         <input type="range" min="40" max="100" value="${tm.car}" data-t="${ti}" data-k="car" style="--thumb:${tm.color}" aria-label="Carro ${esc(tm.name)}">
       </div>` +
      tm.d.map((dr,di)=>
        `<div class="drv">
           <input class="dcode-in" value="${esc(dr.code)}" maxlength="3" data-t="${ti}" data-k="drv" data-d="${di}" aria-label="Código do piloto" spellcheck="false">
           <input type="range" min="40" max="100" value="${dr.r}" data-t="${ti}" data-k="drv" data-d="${di}" style="--thumb:${tm.color}" aria-label="Piloto ${esc(dr.code)}">
           <span class="tval" data-v="drv-${ti}-${di}">${dr.r}</span>
         </div>`).join("");
    box.appendChild(d);
  });
  box.querySelectorAll("input[type=range]").forEach(inp=>{
    inp.addEventListener("input",()=>{
      const ti=+inp.dataset.t, v=+inp.value;
      if(inp.dataset.k==="car"){
        TEAMS[ti].car=v; box.querySelector(`[data-v="car-${ti}"]`).textContent=v;
      } else {
        const di=+inp.dataset.d; TEAMS[ti].d[di].r=v;
        box.querySelector(`[data-v="drv-${ti}-${di}"]`).textContent=v;
      }
      saveTeams(); if(S.cars.length) { S.cars.forEach(recalcForm); if(!S.running) renderTower(); }
    });
  });
  box.querySelectorAll("input.tname-in, input.dcode-in").forEach(inp=>{
    inp.addEventListener("change",()=>{
      const ti=+inp.dataset.t;
      if(inp.dataset.k==="team"){
        const v=cleanName(inp.value, 20);
        if(!v){ inp.value=TEAMS[ti].name; return; }
        TEAMS[ti].name=v; inp.value=v;
        S.cars.forEach(c=>{ if(c.ti===ti) c.team=v; });
      } else {
        const di=+inp.dataset.d;
        const v=cleanCode(inp.value);
        if(!v){ inp.value=TEAMS[ti].d[di].code; return; }
        TEAMS[ti].d[di].code=v; inp.value=v;
        S.cars.forEach(c=>{ if(c.ti===ti&&c.di===di) c.code=v; });
      }
      saveTeams();
      if(S.cars.length){ if(!S.running) renderTower(); if(S.ended) showResults(); draw(); }
    });
  });
}
const esc = s => String(s).replace(/[&<>"]/g, ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
const cleanName = (s,max)=> String(s||"").replace(/[<>&"']/g,"").trim().slice(0,max);
const cleanCode = s => String(s||"").replace(/[^A-Za-z0-9]/g,"").toUpperCase().slice(0,3);
export function saveTeams(){ store.set("teams", TEAMS.map(t=>({name:t.name, car:t.car, d:t.d.map(x=>({code:x.code, r:x.r}))}))); }
export function loadTeams(){
  const saved = store.get("teams", null);
  if(saved && saved.length===TEAMS.length){
    saved.forEach((t,i)=>{
      if(typeof t.name==="string" && cleanName(t.name,20)) TEAMS[i].name=cleanName(t.name,20);
      if(typeof t.car==="number") TEAMS[i].car=t.car;
      TEAMS[i].d.forEach((d,j)=>{
        const sd = t.d && t.d[j];
        if(sd && typeof sd==="object"){ if(typeof sd.code==="string" && cleanCode(sd.code)) d.code=cleanCode(sd.code); if(typeof sd.r==="number") d.r=sd.r; }
        else if(typeof sd==="number"){ d.r=sd; }
      });
    });
  }
}
export function bindPresets(){
  document.querySelectorAll("[data-preset]").forEach(b=>{
  b.onclick=()=>{
    const p=b.dataset.preset;
    if(p==="random"){
      TEAMS.forEach(t=>{ t.car=clamp(Math.round(rnd(52,98)),40,100); t.d.forEach(d=>d.r=clamp(Math.round(rnd(55,99)),40,100)); });
    } else if(p==="even"){
      TEAMS.forEach(t=>{ t.car=85; t.d.forEach(d=>d.r=85); });
    } else if(p==="invert"){
      TEAMS.forEach((t,i)=>{ const src=BASE_TEAMS[TEAMS.length-1-i]; t.car=src.car; t.d.forEach((d,j)=>d.r=src.d[j].r); });
    } else {
      TEAMS.forEach((t,i)=>{ t.car=BASE_TEAMS[i].car; t.name=BASE_TEAMS[i].name; t.d.forEach((d,j)=>{ d.r=BASE_TEAMS[i].d[j].r; d.code=BASE_TEAMS[i].d[j].code; }); });
    }
    S.cars.forEach(c=>{ c.team=TEAMS[c.ti].name; c.code=TEAMS[c.ti].d[c.di].code; });
    buildTeams(); saveTeams(); if(S.cars.length){ S.cars.forEach(recalcForm); if(!S.running) renderTower(); if(S.ended) showResults(); draw(); }
  };
});
}
