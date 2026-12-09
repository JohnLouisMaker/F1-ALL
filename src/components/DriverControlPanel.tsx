import type { Car, Tyre } from "../types";
import { S } from "../simulation/engine";
import { emitSim } from "../simulation/simBus";

type Pace = "MEDIO" | "FORTE" | "RUIM" | "ATACAR" | "GERENCIANDO";
const paces: Pace[] = ["MEDIO", "FORTE", "RUIM", "ATACAR", "GERENCIANDO"];

export function DriverControlPanel({ car, onClose }: { car: Car; onClose: () => void }) {
  const pace = car.pace ?? "MEDIO";
  const lap = Math.max(1, Math.floor(car.p) + 1);
  const rival = [...S.cars].filter(c => c !== car && !c.retired && !c.fin)
    .sort((a,b) => Math.abs(a.p-car.p)-Math.abs(b.p-car.p))[0];
  const gap = rival ? Math.abs(rival.p-car.p) : null;
  const advice = car.retired || car.fin
    ? "Sem recomendação: piloto fora da disputa."
    : car.wear > 0.75
      ? "GERENCIAR — desgaste elevado; considere preservar o pneu ou planejar parada."
      : gap !== null && gap < 0.025
        ? "ATACAR — há um piloto próximo. Oportunidade potencial; confirme posição e condições."
        : car.wear > 0.45
          ? "MÉDIO — desgaste moderado. Preserve ritmo e reavalie após a próxima volta."
          : "FORTE — desgaste baixo. Pode manter pressão, sem garantia de ultrapassagem.";
  const change = (fn: () => void) => { fn(); emitSim(); };
  return <section aria-label={`Configurações de ${car.name}`} style={{position:"absolute",zIndex:20,right:12,top:64,width:260,maxWidth:"calc(100% - 24px)",padding:14,background:"var(--panel, #151a22)",color:"var(--text, #fff)",border:"1px solid var(--line, #39414d)",borderRadius:10,boxShadow:"0 8px 28px #0008"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
      <strong>{car.code} · {car.name}</strong><button type="button" onClick={onClose} aria-label="Fechar">✕</button>
    </header>
    <p style={{margin:"8px 0",fontSize:12,opacity:.8}}>{car.team} · Volta {lap} · Desgaste {(car.wear*100).toFixed(0)}%</p>
    <label style={{display:"block",marginTop:8}}>Pneu
      <select value={car.tyre} onChange={e=>change(()=>{car.tyre=e.target.value as Tyre;})} style={{display:"block",width:"100%"}}>
        <option value="S">Macio</option><option value="M">Médio</option><option value="H">Duro</option>
      </select>
    </label>
    <label style={{display:"block",marginTop:8}}>Volta atual
      <input type="number" min="1" max={S.laps} value={lap} onChange={e=>change(()=>{const n=Math.max(1,Math.min(S.laps,Number(e.target.value)||1));car.p=n-1+(car.p%1);})} style={{display:"block",width:"100%"}}/>
    </label>
    <label style={{display:"block",marginTop:8}}>Ritmo
      <select value={pace} onChange={e=>change(()=>{car.pace=e.target.value as Pace;})} style={{display:"block",width:"100%"}}>
        {paces.map(p=><option key={p} value={p}>{p}</option>)}
      </select>
    </label>
    <div style={{marginTop:10,padding:9,background:"#252d38",borderRadius:6,fontSize:12}}><b>IA de estratégia</b><p style={{margin:"5px 0 0"}}>{advice}</p><small>Baseada apenas em desgaste, volta e proximidade simulada; não usa telemetria real.</small></div>
  </section>;
}
