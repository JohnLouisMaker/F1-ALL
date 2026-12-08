// Acesso ao localStorage (chaves "f1rc:*"). Mesmas chaves do original,
// para os saves do usuário continuarem valendo.
export const store = {
  get(k,d){ try{const v=localStorage.getItem("f1rc:"+k); return v?JSON.parse(v):d}catch(e){return d} },
  set(k,v){ try{localStorage.setItem("f1rc:"+k,JSON.stringify(v))}catch(e){} }
};
