// Equipes, pilotos e pontos do F1 Race Control.
import type { Team } from "../types";

export const BASE_TEAMS: Team[] = [
  {
    name: "McLaren",
    color: "#FF8000",
    car: 96,
    d: [
      { code: "NOR", name: "Lando Norris", num: 4, r: 93 },
      { code: "PIA", name: "Oscar Piastri", num: 81, r: 91 },
    ],
  },
  {
    name: "Ferrari",
    color: "#E8002D",
    car: 93,
    d: [
      { code: "LEC", name: "Charles Leclerc", num: 16, r: 92 },
      { code: "HAM", name: "Lewis Hamilton", num: 44, r: 91 },
    ],
  },
  {
    name: "Mercedes",
    color: "#27F4D2",
    car: 92,
    d: [
      { code: "RUS", name: "George Russell", num: 63, r: 90 },
      { code: "ANT", name: "Kimi Antonelli", num: 12, r: 85 },
    ],
  },
  {
    name: "Red Bull",
    color: "#3671C6",
    car: 90,
    d: [
      { code: "VER", name: "Max Verstappen", num: 1, r: 97 },
      { code: "HAD", name: "Isack Hadjar", num: 6, r: 78 },
    ],
  },
  {
    name: "Williams",
    color: "#64C4FF",
    car: 80,
    d: [
      { code: "ALB", name: "Alex Albon", num: 23, r: 85 },
      { code: "SAI", name: "Carlos Sainz", num: 55, r: 86 },
    ],
  },
  {
    name: "Aston Martin",
    color: "#229971",
    car: 78,
    d: [
      { code: "ALO", name: "Fernando Alonso", num: 14, r: 91 },
      { code: "STR", name: "Lance Stroll", num: 18, r: 75 },
    ],
  },
  {
    name: "Racing Bulls",
    color: "#6692FF",
    car: 76,
    d: [
      { code: "LAW", name: "Liam Lawson", num: 30, r: 79 },
      { code: "LIN", name: "Arvid Lindblad", num: 41, r: 74 },
    ],
  },
  {
    name: "Haas",
    color: "#B6BABD",
    car: 74,
    d: [
      { code: "OCO", name: "Esteban Ocon", num: 31, r: 81 },
      { code: "BEA", name: "Oliver Bearman", num: 87, r: 80 },
    ],
  },
  {
    name: "Audi",
    color: "#A8A8B4",
    car: 72,
    d: [
      { code: "HUL", name: "Nico Hülkenberg", num: 27, r: 82 },
      { code: "BOR", name: "Gabriel Bortoleto", num: 5, r: 76 },
    ],
  },
  {
    name: "Alpine",
    color: "#FF87BC",
    car: 70,
    d: [
      { code: "GAS", name: "Pierre Gasly", num: 10, r: 82 },
      { code: "COL", name: "Franco Colapinto", num: 43, r: 76 },
    ],
  },
  {
    name: "Cadillac",
    color: "#C9A227",
    car: 62,
    d: [
      { code: "PER", name: "Sergio Pérez", num: 11, r: 79 },
      { code: "BOT", name: "Valtteri Bottas", num: 77, r: 77 },
    ],
  },
];

export const PTS: { race: number[]; sprint: number[] } = {
  race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  sprint: [8, 7, 6, 5, 4, 3, 2, 1],
};

// Cópia mutável: os campos numéricos e os nomes editáveis alteram TEAMS em tempo real.
export const TEAMS: Team[] = JSON.parse(JSON.stringify(BASE_TEAMS)) as Team[];

export { SES, SES_META } from "./sessions";
