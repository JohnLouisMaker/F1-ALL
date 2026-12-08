// Desenho da pista no canvas: traçado, setores, carros, nomes e largada.
import { $, S, clamp } from "../simulation/engine.js";
import { SES_META } from "../data/teams.js";

export const cv = $("#cv");
export const g = cv.getContext("2d");


let map={sx:1,sy:1,ox:0,oy:0};
export function fitTrack(){
  const t=S.track, W=S.W, H=S.H;
  const pad = clamp(Math.min(W,H)*(W<600?0.155:0.11), 16, 64);
  const aw = Math.max(10,W-pad*2), ah = Math.max(10,H-pad*2);
  let sx=aw/t.w, sy=ah/t.h;
  const m=Math.min(sx,sy);
  sx=Math.min(sx,m*1.45); sy=Math.min(sy,m*1.45);
  map = {sx, sy, ox:(W-t.w*sx)/2, oy:(H-t.h*sy)/2};
}
export const px = p => map.ox + p[0]*map.sx;
export const py = p => map.oy + p[1]*map.sy;

export function ptAt(f){
  const pts=S.track.pts, n=pts.length;
  let x=((f%1)+1)%1*n;
  const i=Math.floor(x)%n, a=pts[i], b=pts[(i+1)%n], u=x-Math.floor(x);
  return [a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u];
}
export function tangentAt(f){
  const a=ptAt(f-0.002), b=ptAt(f+0.002);
  const dx=(b[0]-a[0])*map.sx, dy=(b[1]-a[1])*map.sy;
  const l=Math.hypot(dx,dy)||1; return [dx/l,dy/l];
}
export function strokePath(ctx){
  const pts=S.track.pts;
  ctx.beginPath();
  ctx.moveTo(px(pts[0]),py(pts[0]));
  for(let i=1;i<pts.length;i++) ctx.lineTo(px(pts[i]),py(pts[i]));
  ctx.closePath();
}

export function draw(){
  const W=S.W,H=S.H; if(!W) return;
  fitTrack();
  g.clearRect(0,0,W,H);

  const cssv = getComputedStyle(document.documentElement);
  const cTrack=cssv.getPropertyValue("--track").trim();
  const cEdge =cssv.getPropertyValue("--edge").trim();
  const cTxt  =cssv.getPropertyValue("--tx").trim();
  const cAc   =cssv.getPropertyValue("--ac").trim();
  const cMu   =cssv.getPropertyValue("--mu").trim();

  const lw = clamp(W/78, 9, 18);

  // grid de fundo
  g.save();
  g.strokeStyle = cssv.getPropertyValue("--grid").trim();
  g.lineWidth = 1;
  const step = 34;
  g.beginPath();
  for(let x=step;x<W;x+=step){ g.moveTo(x,0); g.lineTo(x,H); }
  for(let y=step;y<H;y+=step){ g.moveTo(0,y); g.lineTo(W,y); }
  g.stroke();
  g.restore();

  // pista
  g.lineJoin="round"; g.lineCap="round";
  strokePath(g);
  g.strokeStyle=cEdge; g.lineWidth=lw*1.62; g.globalAlpha=.55; g.stroke(); g.globalAlpha=1;
  g.strokeStyle=cTrack; g.lineWidth=lw; g.stroke();
  g.strokeStyle=cEdge; g.lineWidth=Math.max(1,lw*0.14); g.globalAlpha=.35; g.stroke(); g.globalAlpha=1;

  // setores
  if($("#sec").checked){
    [1/3,2/3].forEach(f=>{
      const p=ptAt(f), t=tangentAt(f), n=[-t[1],t[0]];
      const L=lw*0.85;
      g.beginPath();
      g.moveTo(px(p)-n[0]*L, py(p)-n[1]*L);
      g.lineTo(px(p)+n[0]*L, py(p)+n[1]*L);
      g.strokeStyle=cMu; g.globalAlpha=.55; g.lineWidth=2; g.stroke(); g.globalAlpha=1;
    });
  }

  // setas de sentido
  [0.12,0.37,0.62,0.87].forEach(f=>{
    const p=ptAt(f), t=tangentAt(f);
    const x=px(p), y=py(p), a=Math.atan2(t[1],t[0]), s=lw*0.62;
    g.save(); g.translate(x,y); g.rotate(a);
    g.beginPath(); g.moveTo(s,0); g.lineTo(-s*0.6,s*0.55); g.lineTo(-s*0.6,-s*0.55); g.closePath();
    g.fillStyle=cTxt; g.globalAlpha=.28; g.fill(); g.restore(); g.globalAlpha=1;
  });

  // linha de largada / chegada (xadrez)
  {
    const p=ptAt(0), t=tangentAt(0), a=Math.atan2(t[1],t[0]);
    const cell=lw*0.34, cols=4, rows=2;
    g.save(); g.translate(px(p),py(p)); g.rotate(a);
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      g.fillStyle = ((r+c)%2===0) ? "#f4f4f8" : "#16161e";
      g.fillRect((r-rows/2)*cell, (c-cols/2)*cell, cell, cell);
    }
    g.restore();
  }

  // carros
  const showNames = $("#lbl").checked;
  const r = clamp(lw*0.52, 4.5, 8.5);
  const center = [W/2, H/2];
  const labelRects = [];
  // carros que já terminaram ficam estacionados lado a lado na linha de chegada
  const fins = S.cars.filter(c=>c.fin).sort((a,b)=>a.finishTime-b.finishTime);
  const sfP = ptAt(0), sfT = tangentAt(0);
  const sfN = [-sfT[1], sfT[0]];
  const finPos = new Map();
  fins.forEach((c,i)=> finPos.set(c, (i-(fins.length-1)/2)*3.4));
  const cars = [...S.cars].sort((a,b)=>{
    if(a.fin&&!b.fin) return -1; if(b.fin&&!a.fin) return 1;
    return a.p-b.p;
  });
  for(const c of cars){
    if(c.retired) continue;
    if(c.p < 0 && S.type!=="race") continue;
    let f=c.p; if(f<0) f = f - Math.floor(f);
    let x, y;
    if(c.fin && finPos.has(c)){
      x = px(sfP) + sfN[0]*finPos.get(c)*3.4;
      y = py(sfP) + sfN[1]*finPos.get(c)*3.4;
    } else {
      const p=ptAt(f);
      x=px(p); y=py(p);
    }
    if(x<-20||y<-20||x>W+20||y>H+20) continue;
    const isLeader = !c.fin && S.cars.some(o=>o!==c && !o.retired && !o.fin && o.p>c.p) === false;

    // halo
    g.beginPath(); g.arc(x,y,r+2.6,0,7); g.fillStyle="rgba(0,0,0,.45)"; g.fill();
    g.beginPath(); g.arc(x,y,r,0,7);
    g.fillStyle=c.col; g.fill();
    g.lineWidth=1.6; g.strokeStyle = isLeader ? "#ffffff" : "rgba(0,0,0,.55)"; g.stroke();
    if(isLeader && S.type==="race"){
      g.beginPath(); g.arc(x,y,r+4.5,0,7); g.strokeStyle=c.col; g.globalAlpha=.45; g.lineWidth=2; g.stroke(); g.globalAlpha=1;
    }
    if(showNames && !(c.fin && finPos.has(c))){
      const t=tangentAt(f); let n=[-t[1],t[0]];
      if((x-center[0])*n[0]+(y-center[1])*n[1] < 0) n=[-n[0],-n[1]];
      const off=r+9;
      const lx=x+n[0]*off, ly=y+n[1]*off;
      g.font="700 9.5px ui-monospace,monospace";
      const w=g.measureText(c.code).width+8;
      const bx = clamp(n[0]>=0 ? lx : lx-w, 3, W-w-3);
      const by = clamp(ly, 10, H-10);
      const rect=[bx-1, by-8.5, w+2, 17];
      const hit = labelRects.some(r=> !(rect[0]+rect[2]<r[0] || rect[0]>r[0]+r[2] || rect[1]+rect[3]<r[1] || rect[1]>r[1]+r[3]));
      if(!hit){
        labelRects.push(rect);
        g.fillStyle="rgba(8,8,14,.78)";
        g.beginPath(); g.roundRect(bx, by-7.5, w, 15, 4); g.fill();
        g.fillStyle="#fff"; g.textAlign="left"; g.textBaseline="middle";
        g.fillText(c.code, bx+4, by+0.5);
      }
    }
  }

  // marca d'água da sessão
  g.font="800 11px ui-monospace,monospace";
  g.fillStyle=cAc; g.globalAlpha=.5; g.textAlign="right"; g.textBaseline="bottom";
  g.fillText(SES_META[S.session].badge, W-12, H-12);
  g.globalAlpha=1;
}

