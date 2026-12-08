// Clima da sessão: seco, nublado ou chuva. Muda durante a sessão e afeta o
// ritmo (segundos por volta) e o desgaste dos pneus. Exibido no selo #wxBadge.
const randRange = (a, b) => a + Math.random() * (b - a);

export const WEATHER = {
  seco:    { label: "Seco",    icon: "☀️", pace: 0.0,  wear: 1.00 },
  nublado: { label: "Nublado", icon: "☁️", pace: 0.35, wear: 1.05 },
  chuva:   { label: "Chuva",   icon: "🌧️", pace: 2.4,  wear: 0.80 },
};

export const weather = { cond: "seco", timeInCond: 0, nextChangeIn: 300 };

export function initWeather(){
  const r = Math.random();
  weather.cond = r < 0.72 ? "seco" : r < 0.9 ? "nublado" : "chuva";
  weather.timeInCond = 0;
  weather.nextChangeIn = randRange(240, 540);
}

// Avança o clima com o tempo de corrida (dt em segundos). Devolve true quando muda.
export function updateWeather(dt){
  weather.timeInCond += dt;
  if(weather.timeInCond < weather.nextChangeIn) return false;
  const from = weather.cond, r = Math.random();
  if(from === "seco") weather.cond = r < 0.7 ? "nublado" : "seco";
  else if(from === "nublado") weather.cond = r < 0.45 ? "chuva" : r < 0.8 ? "seco" : "nublado";
  else weather.cond = r < 0.6 ? "nublado" : "chuva";
  weather.timeInCond = 0;
  weather.nextChangeIn = randRange(240, 600);
  return true;
}

// Segundos somados ao tempo de volta por causa do clima.
export function weatherPace(){ return WEATHER[weather.cond].pace; }
// Multiplicador do desgaste dos pneus (chuva desgasta menos).
export function weatherWearFactor(){ return WEATHER[weather.cond].wear; }
export function weatherLabel(){
  const w = WEATHER[weather.cond];
  return `${w.icon} ${w.label}`;
}
