// Torre de tempos ao vivo e classificação final com pontos.
import { $, S, order, fmtTime, fmtGap, mins } from "../simulation/engine.js";
import { SES_META, PTS } from "../data/teams.js";


export function renderTower(){
  const o=order();
  const isRace=S.type==="race";
  const bestAll = S.cars.reduce((m,c)=> c.best!=null && (m==null||c.best<m) ? c.best : m, null);
  const leader = o[0];
  let html="";
  o.forEach((c,i)=>{
    const pos=i+1;
    let gapTxt="", cls="";
    if(isRace){
      if(c.retired){ gapTxt="DNF"; cls="out"; }
      else if(c.fin){
        if(pos===1) gapTxt="Vencedor";
        else gapTxt = fmtGap(c.finishTime - (leader.fin?leader.finishTime:0));
      } else if(leader && !leader.retired){
        if(pos===1) gapTxt="Líder";
        else {
          const diff = leader.p - c.p;
          if(diff >= 1) gapTxt="+"+Math.floor(diff)+"v";
          else gapTxt = "+"+(diff*c.lt).toFixed(1)+"s";
        }
      }
    } else {
      if(c.best==null){ gapTxt="—"; cls="out"; }
      else if(pos===1) gapTxt = S.session==="Qualy" ? "Pole" : "Líder";
      else gapTxt="+"+(c.best-(leader.best??c.best)).toFixed(3);
    }
    const bestCls = c.best!=null && c.best===bestAll ? "purple" : "";
    const pb = c.last!=null && c.best!=null && c.last===c.best && c.laps.length>1 ? "pb" : "";
    const tyre = isRace ? `<span class="ttyre ${c.tyre}" title="Composto">${c.tyre}</span>` : `<span></span>`;
    html += `<div class="trow${i===0?' lead':''}">
      <span class="tpos">${pos}</span>
      <span class="tbar2" style="background:${c.col}"></span>
      <span class="tdrv"><b>${c.code}</b><i>${c.team}</i></span>
      ${tyre}
      <span class="tgap ${cls}">${gapTxt}</span>
      <span class="tbest ${bestCls}">${c.best!=null?fmtTime(c.best):"—"}</span>
      <span class="tsmall"></span>
    </div>`;
  });
  $("#tower").innerHTML = html;
  const clockEl = $("#clock");
  if(S.type==="race"){
    const leadLap = Math.min(S.laps, Math.max(1, Math.floor(Math.max(...S.cars.map(c=>Math.min(c.p,S.laps))))+1));
    clockEl.textContent = S.ended ? "FIM" : `${leadLap}/${S.laps}`;
    $("#cnt").textContent = `${S.ended?S.laps:Math.max(0,leadLap-1)}/${S.laps} voltas`;
  } else {
    clockEl.textContent = mins(Math.max(0,S.dur-S.clock));
    $("#cnt").textContent = `${mins(Math.max(0,S.dur-S.clock))} restantes`;
  }
}



export function showResults(){
  const o=order(); const isRace=S.type==="race";
  $("#resTitle").textContent = `Classificação final · ${SES_META[S.session].label} — ${S.track.name}`;
  const ptsTable = S.session==="Sprint" ? PTS.sprint : S.session==="Corrida" ? PTS.race : null;
  const bestAll = S.cars.reduce((m,c)=> c.best!=null && (m==null||c.best<m) ? c.best : m, null);
  $("#resList").innerHTML = o.slice(0,22).map((c,i)=>{
    const p = ptsTable && i < ptsTable.length && !c.retired && (isRace) ? ptsTable[i] : 0;
    return `<div class="res-row${i===0?' win':''}">
      <span class="p">${i+1}</span>
      <span class="dot" style="width:9px;height:9px;border-radius:50%;background:${c.col};flex:none"></span>
      <span class="c">${c.code}</span>
      <span class="n">${c.team}</span>
      <span class="pts">${c.retired ? "DNF" : p?("+"+p+" pts"):""}</span>
    </div>`;
  }).join("");
  $("#resCard").hidden = false;
  // marca volta mais rápida
  const fl = S.cars.find(c=>c.best===bestAll);
  if(fl) $("#miniR").textContent = `Volta rápida · ${fl.code} ${fmtTime(bestAll)}`;
}

