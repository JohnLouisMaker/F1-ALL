import type { ReactNode, SVGProps } from "react";

export type IconName =
  | "arrow-left" | "arrow-right" | "check" | "close" | "flag"
  | "image" | "moon" | "mouse" | "pencil" | "pause" | "play"
  | "refresh" | "settings" | "sun" | "zoom-in" | "zoom-out";

const paths: Record<IconName, ReactNode> = {
  "arrow-left": <path d="m14 5-7 7 7 7M7 12h14" />,
  "arrow-right": <path d="m10 5 7 7-7 7M17 12H3" />,
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  flag: <path d="M5 21V4m0 1c5-3 8 3 14 0v9c-6 3-9-3-14 0" />,
  image: <path d="M4 5h16v14H4zM7 15l3-3 2 2 2-3 3 4M8 9h.01" />,
  moon: <path d="M20 15.5A8 8 0 0 1 8.5 4 8 8 0 1 0 20 15.5Z" />,
  mouse: <path d="M12 3a6 6 0 0 0-6 6v6a6 6 0 0 0 12 0V9a6 6 0 0 0-6-6Zm0 0v5" />,
  pencil: <path d="m4 20 4.5-1 9.8-9.8a2.1 2.1 0 0 0-3-3L5.5 16 4 20Zm9.8-12.8 3 3" />,
  pause: <path d="M8 5v14M16 5v14" />,
  play: <path d="m8 5 11 7-11 7V5Z" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.8-3L3 11m0 0V6m0 5h5M4 13a8 8 0 0 0 14.8 3L21 13m0 0v5m0-5h-5" />,
  settings: <path d="m12 3 1 2.2 2.3.6 2-1.2 1.4 1.4-1.2 2 .6 2.3L20.3 11v2l-2.2 1-.6 2.3 1.2 2-1.4 1.4-2-1.2-2.3.6L12 21l-1-2.2-2.3-.6-2 1.2-1.4-1.4 1.2-2-.6-2.3L3.7 13v-2l2.2-1 .6-2.3-1.2-2 1.4-1.4 2 1.2 2.3-.6L12 3Zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />,
  sun: <path d="M12 4V2m0 20v-2M4 12H2m20 0h-2M5.6 5.6 4.2 4.2m15.6 15.6-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />,
  "zoom-in": <path d="M11 19a8 8 0 1 1 5.7-2.3L22 22m-11-7v-6m-3 3h6" />,
  "zoom-out": <path d="M11 19a8 8 0 1 1 5.7-2.3L22 22m-14-10h6" />,
};

export function Icon({ name, size = 16, ...props }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>;
}
