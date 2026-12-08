// Orquestra a aplicação: seleção de pista/sessão, controles, loop e init.
// É o único módulo que conhece todos os outros.
import { TRACKS } from "../data/tracks.js";
import { SES } from "../data/teams.js";
import { store } from "../services/storage.js";
import { $, S, step, mins } from "../simulation/engine.js";
import { reset } from "../simulation/race.js";
import { events } from "../simulation/events.js";
import { buildTeams, loadTeams, updateTrackUI, updateWeatherBadge, bindPresets } from "../ui/controls.js";
import { renderTower, showResults } from "../ui/timing-tower.js";
import { draw, cv, g } from "../ui/canvas-renderer.js";

const sel = $("#trk");
const sessBox = $("#sess");
let lastTower = 0;
let lastTs = 0;

function selectSession(s){
  S.session = s;
  store.set("session", s);
  document.querySelectorAll("#sess button").forEach(b=>b.classList.toggle("on",b.dataset.s===s));
  resetSession();
}


function resetSession(){
  reset();
  const isRace = S.type==="race";
  updateTrackUI();
  updateLive();
  renderTower();
  draw();
  $("#resCard").hidden = true;
  $("#miniR").textContent = S.type==="race" ? "volta rápida —" : "melhor volta —";
  $("#go").textContent = "▶ Iniciar";
  $("#clock").textContent = isRace ? `1/${S.laps}` : mins(S.dur);
  $("#clockLbl").textContent = isRace ? "volta" : "restante";
  const spd = store.get("speed",20); S.speed=+spd; $("#spd").value = spd;
}

function updateLive(){
  const l=$("#live"), t=$("#liveTxt");
  l.classList.toggle("on", S.running && !S.ended);
  t.textContent = events.sc ? "Safety Car" : events.vsc ? "VSC" : S.ended ? "Encerrado" : S.running ? "Ao vivo" : "Parado";
}

function loop(ts){
  const dtReal = lastTs ? Math.min((ts-lastTs)/1000, 0.12) : 0;
  lastTs = ts;
  if(S.running && !S.ended){
    const dt = dtReal * S.speed;
    // subdivide para manter a física estável
    let rest=dt;
    while(rest>0){ const d=Math.min(rest,0.25); step(d); rest-=d; if(S.ended) break; }
    draw();
    if(S.wxChanged){ updateWeatherBadge(); S.wxChanged = false; }
    if(ts-lastTower > 180){ renderTower(); lastTower=ts; }
  } else if(S.ended && !S._endDrawn){
    updateLive(); renderTower(); showResults(); draw(); S._endDrawn=true;
  }
  requestAnimationFrame(loop);
}

function resizeCanvas(){
  const rect = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio||1, 2);
  S.W = rect.width; S.H = rect.height;
  cv.width = Math.max(1, Math.round(rect.width*dpr));
  cv.height= Math.max(1, Math.round(rect.height*dpr));
  g.setTransform(dpr,0,0,dpr,0,0);
  draw();
}


$("#go").onclick = ()=>{
  if(S.ended){ resetSession(); return; }
  S.running = !S.running;
  $("#go").textContent = S.running ? "⏸ Pausar" : "▶ Continuar";
  updateLive();
  lastTs = 0;
};
$("#rst").onclick = ()=>{ resetSession(); };
$("#ff").onclick = ()=>{
  if(S.ended) resetSession();
  let guard=0;
  while(!S.ended && guard++ < 400000) step(0.25);
  S.running=false; updateLive();
  $("#go").textContent = S.ended ? "▶ Reiniciar" : "▶ Iniciar";
  if(S.ended){ showResults(); S._endDrawn=true; }
  draw(); renderTower();
};
$("#spd").onchange = e=>{ S.speed=+e.target.value; store.set("speed", S.speed); };
$("#lbl").onchange = ()=>draw();
$("#sec").onchange = ()=>draw();
sel.onchange = ()=>{
  S.track = TRACKS[+sel.value]; store.set("track",+sel.value); resetSession();
};
$("#prev").onclick = ()=>{
  const i=(+sel.value - 1 + TRACKS.length)%TRACKS.length; sel.value=i; sel.onchange();
};
$("#next").onclick = ()=>{
  const i=(+sel.value + 1)%TRACKS.length; sel.value=i; sel.onchange();
};
$("#theme").onclick = ()=>{
  const cur=document.documentElement.dataset.theme;
  const nxt = cur==="dark" ? "light" : "dark";
  document.documentElement.dataset.theme = nxt;
  store.set("theme", nxt); draw();
};

document.addEventListener("keydown", e=>{
  if(e.target.matches("input,select,textarea")) return;
  if(e.code==="Space"){ e.preventDefault(); $("#go").click(); }
  else if(e.key==="r"||e.key==="R"){ resetSession(); }
  else if(e.key==="ArrowRight"){ $("#next").click(); }
  else if(e.key==="ArrowLeft"){ $("#prev").click(); }
  else if(/^[1-6]$/.test(e.key)){ selectSession(SES[+e.key-1]); }
});


export function init(){
  TRACKS.forEach((t,i)=>{
    const o=document.createElement("option");
    o.value=i; o.textContent = `${t.flag} ${t.name} — ${t.city}`;
    sel.appendChild(o);
  });
  const prevT = store.get("track", 0) % TRACKS.length;
  sel.value = prevT; S.track = TRACKS[prevT];

  SES.forEach(s=>{
    const b=document.createElement("button");
    b.textContent=s; b.dataset.s=s; b.setAttribute("role","tab");
    b.onclick=()=>selectSession(s);
    sessBox.appendChild(b);
  });
  loadTeams();
  const savedTheme = store.get("theme", "dark");
  document.documentElement.dataset.theme = savedTheme;
  buildTeams();
  bindPresets();
  document.querySelector(`#sess button[data-s="${store.get("session","Corrida")}"]`)?.click() || selectSession("Corrida");
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(loop);
}
