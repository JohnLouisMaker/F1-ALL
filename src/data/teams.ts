// Equipes, pilotos e pontos do F1 Race Control.
import type { Team } from "../types";

export const BASE_TEAMS: Team[] = [
  { name: "McLaren", color: "#FF8000", car: 96, d: [{ code: "NOR", num: 4, r: 93 }, { code: "PIA", num: 81, r: 91 }] },
  { name: "Ferrari", color: "#E8002D", car: 93, d: [{ code: "LEC", num: 16, r: 92 }, { code: "HAM", num: 44, r: 91 }] },
  { name: "Mercedes", color: "#27F4D2", car: 92, d: [{ code: "RUS", num: 63, r: 90 }, { code: "ANT", num: 12, r: 85 }] },
  { name: "Red Bull", color: "#3671C6", car: 90, d: [{ code: "VER", num: 1, r: 97 }, { code: "HAD", num: 6, r: 78 }] },
  { name: "Williams", color: "#64C4FF", car: 80, d: [{ code: "ALB", num: 23, r: 85 }, { code: "SAI", num: 55, r: 86 }] },
  { name: "Aston Martin", color: "#229971", car: 78, d: [{ code: "ALO", num: 14, r: 91 }, { code: "STR", num: 18, r: 75 }] },
  { name: "Racing Bulls", color: "#6692FF", car: 76, d: [{ code: "LAW", num: 30, r: 79 }, { code: "LIN", num: 41, r: 74 }] },
  { name: "Haas", color: "#B6BABD", car: 74, d: [{ code: "OCO", num: 31, r: 81 }, { code: "BEA", num: 87, r: 80 }] },
  { name: "Audi", color: "#A8A8B4", car: 72, d: [{ code: "HUL", num: 27, r: 82 }, { code: "BOR", num: 5, r: 76 }] },
  { name: "Alpine", color: "#FF87BC", car: 70, d: [{ code: "GAS", num: 10, r: 82 }, { code: "COL", num: 43, r: 76 }] },
  { name: "Cadillac", color: "#C9A227", car: 62, d: [{ code: "PER", num: 11, r: 79 }, { code: "BOT", num: 77, r: 77 }] },
];

export const PTS: { race: number[]; sprint: number[] } = {
  race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  sprint: [8, 7, 6, 5, 4, 3, 2, 1],
};

// Cópia mutável: os sliders e os nomes editáveis alteram TEAMS em tempo real.
export const TEAMS: Team[] = JSON.parse(JSON.stringify(BASE_TEAMS)) as Team[];

export { SES, SES_META } from "./sessions";
