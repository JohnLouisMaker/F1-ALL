// Acesso ao localStorage (chaves "f1rc:*"). Mesmas chaves da versão
// anterior, para os saves do usuário continuarem valendo.
export const store = {
  get<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem("f1rc:" + k);
      return v ? (JSON.parse(v) as T) : d;
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown): void {
    try {
      localStorage.setItem("f1rc:" + k, JSON.stringify(v));
    } catch {
      /* armazenamento indisponível: ignora */
    }
  },
};
