// Logo da equipe: avatar circular + editor de recorte (arrastar + zoom).
// A imagem fica salva no navegador junto com os dados da equipe.
import type {
  CSSProperties,
  ChangeEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useEffect, useRef, useState } from "react";
import type { TeamLogo } from "../types";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;

const clamp = (v: number, a: number, b: number): number =>
  Math.min(b, Math.max(a, v));

/** Mantém a imagem dentro do quadro (sem sair do enquadramento). */
function normalizeCrop(d: TeamLogo): TeamLogo {
  const z = clamp(Number(d.z) || 1, MIN_ZOOM, MAX_ZOOM);
  // Com zoom > 1 a imagem é maior que o quadro (limite: sem mostrar o fundo);
  // com zoom < 1 ela é menor (limite: sem sair do quadro). Em z = 1 não há
  // folga para mover. Antes o limite era 0 para z <= 1 e o arrastar morria.
  const max = Math.abs(z - 1) / (2 * z);
  return {
    ...d,
    z,
    x: clamp(Number(d.x) || 0, -max, max),
    y: clamp(Number(d.y) || 0, -max, max),
  };
}

/** Estilo compartilhado pelo avatar e pela prévia (WYSIWYG). */
function cropStyle(logo: TeamLogo): CSSProperties {
  return {
    transform: `scale(${logo.z}) translate(${logo.x * 100}%, ${logo.y * 100}%)`,
  };
}

interface AvatarProps {
  logo?: TeamLogo | null;
  color: string;
  size?: number;
  className?: string;
}

export function TeamAvatar({ logo, color, size = 20, className = "" }: AvatarProps) {
  return (
    <span
      className={`team-avatar${logo ? " has-img" : ""}${className ? " " + className : ""}`}
      style={
        {
          width: size,
          height: size,
          "--team": color,
        } as CSSProperties
      }
    >
      {logo ? (
        <img src={logo.src} alt="" draggable={false} style={cropStyle(logo)} />
      ) : null}
    </span>
  );
}

/* ---------- carregamento / redução da imagem ---------- */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível carregar a imagem."));
    img.src = src;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo."));
    reader.readAsDataURL(file);
  });
}

/** Redimensiona e converte qualquer imagem para PNG (máx. 320 px). */
async function toStoredDataUrl(
  src: string,
): Promise<{ src: string; w: number; h: number }> {
  const img = await loadImage(src);
  const max = 320;
  const scale = Math.min(
    1,
    max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
  );
  const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");
  if (!ctx)
    return { src, w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
  ctx.drawImage(img, 0, 0, w, h);
  return { src: cv.toDataURL("image/png"), w, h };
}

/* ---------- diálogo de recorte ---------- */

interface DialogProps {
  teamName: string;
  color: string;
  logo?: TeamLogo | null;
  defaultSrc?: string;
  onApply: (logo: TeamLogo | null) => void;
  onClose: () => void;
}

export function TeamLogoDialog({
  teamName,
  color,
  logo,
  defaultSrc,
  onApply,
  onClose,
}: DialogProps) {
  const [draft, setDraft] = useState<TeamLogo | null>(logo ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const previewRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const loadSource = async (src: string) => {
    setBusy(true);
    setError("");
    try {
      const { src: dataUrl, w, h } = await toStoredDataUrl(src);
      // Zoom inicial enquadra a imagem inteira (fit), em vez de começar cortada.
      const fit = Math.min(w, h) / Math.max(w, h);
      setDraft(
        normalizeCrop({
          src: dataUrl,
          x: 0,
          y: 0,
          z: clamp(fit, MIN_ZOOM, 1),
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar imagem.");
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Escolha um arquivo de imagem.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("Imagem muito grande (máx. 12 MB).");
      return;
    }
    try {
      await loadSource(await fileToDataUrl(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar imagem.");
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draft) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draft || !dragRef.current || dragRef.current.id !== e.pointerId) return;
    const rect = previewRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    setDraft((prev) =>
      prev
        ? normalizeCrop({
            ...prev,
            x: prev.x + dx / (prev.z * rect.width),
            y: prev.y + dy / (prev.z * rect.height),
          })
        : prev,
    );
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const setZoom = (z: number) => {
    setDraft((prev) =>
      prev ? normalizeCrop({ ...prev, z: z / 100 }) : prev,
    );
  };

  return (
    <div
      className="logo-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="logo-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Imagem da equipe ${teamName}`}
      >
        <header>
          <h3>
            Imagem da equipe
            <span>{teamName}</span>
          </h3>
          <button
            type="button"
            className="logo-close"
            aria-label="Fechar"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div
          ref={previewRef}
          className={`logo-preview${draft ? " has-img" : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          style={{ "--team": color } as CSSProperties}
        >
          {draft ? (
            <>
              <img
                src={draft.src}
                alt="Prévia do recorte"
                draggable={false}
                style={cropStyle(draft)}
              />
              <span className="logo-crop-ring" aria-hidden="true"></span>
            </>
          ) : (
            <div className="logo-empty">
              <b>Imagem</b>
              <span>{busy ? "Carregando…" : "Nenhuma imagem"}</span>
              <small>Escolha um arquivo abaixo</small>
            </div>
          )}
          {busy && draft ? <span className="logo-busy">Carregando…</span> : null}
        </div>

        {draft ? (
          <label className="logo-zoom">
            <span>Zoom</span>
            <input
              type="range"
              min={MIN_ZOOM * 100}
              max={MAX_ZOOM * 100}
              value={Math.round(draft.z * 100)}
              onChange={(e) => setZoom(+e.target.value)}
              aria-label="Zoom da imagem"
            />
            <span>{Math.round(draft.z * 100)}%</span>
          </label>
        ) : null}

        <div className="logo-actions">
          <label className="btn soft logo-upload">
            Escolher imagem
            <input
              type="file"
              accept="image/*"
              onChange={onFile}
              disabled={busy}
            />
          </label>
          {defaultSrc ? (
            <button
              type="button"
              className="btn soft"
              disabled={busy}
              onClick={() => loadSource(defaultSrc)}
            >
              Logo padrão
            </button>
          ) : null}
          {logo ? (
            <button
              type="button"
              className="btn soft logo-remove"
              onClick={() => onApply(null)}
            >
              Remover
            </button>
          ) : null}
          <span className="spacer"></span>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!draft || busy}
            onClick={() => draft && onApply(normalizeCrop(draft))}
          >
            Aplicar
          </button>
        </div>

        {error ? <p className="logo-error">{error}</p> : null}
        <p className="logo-tip">
          Arraste a imagem para enquadrar e use o zoom. O logo substitui a
          bolinha de cor da equipe.
        </p>
      </div>
    </div>
  );
}
