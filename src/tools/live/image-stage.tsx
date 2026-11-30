"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { decode } from "@/tools/engine/image-edit";

/** Decoded first file, closed when it changes. */
export function useBitmap(file: File | undefined) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    let cancelled = false;
    let made: ImageBitmap | null = null;
    if (!file) return;
    decode(file)
      .then((b) => {
        made = b;
        if (cancelled) b.close();
        else setBmp(b);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      setBmp(null);
      made?.close();
    };
  }, [file]);
  return bmp;
}

export function useFirstFile() {
  const [file, setFile] = useState<File | undefined>();
  const onFilesChange = useCallback((f: File[]) => setFile(f[0]), []);
  return [file, onFilesChange] as const;
}

/** Canvas that shows what `draw` returns; pointer handlers get positions as fractions. */
export function Stage({
  draw,
  deps,
  onPoint,
  overlay,
  checker,
  cursor = "default",
}: {
  draw: () => HTMLCanvasElement | null;
  deps: unknown[];
  onPoint?: {
    down?: (p: { x: number; y: number }) => void;
    move?: (p: { x: number; y: number }) => void;
    up?: (p: { x: number; y: number }) => void;
  };
  overlay?: ReactNode;
  checker?: boolean;
  cursor?: "default" | "crosshair" | "move";
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const down = useRef(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const src = draw();
      const el = ref.current;
      if (!src || !el) return;
      el.width = src.width;
      el.height = src.height;
      el.getContext("2d")!.drawImage(src, 0, 0);
      src.width = src.height = 0;
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` lists what `draw` reads
  }, deps);
  const at = (e: RPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };
  return (
    <div
      className={cn(
        "rounded-3xl border border-stone-200 p-4",
        checker
          ? "bg-[conic-gradient(#f5f5f4_25%,#fff_0_50%,#f5f5f4_0_75%,#fff_0)] bg-[length:20px_20px]"
          : "bg-white",
      )}
    >
      <div
        dir="ltr"
        className={cn(
          "relative mx-auto w-fit max-w-full touch-none select-none",
          cursor === "crosshair" && "cursor-crosshair",
          cursor === "move" && "cursor-move",
        )}
        onPointerDown={(e) => {
          if (!onPoint) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          down.current = true;
          onPoint.down?.(at(e));
        }}
        onPointerMove={(e) => down.current && onPoint?.move?.(at(e))}
        onPointerUp={(e) => {
          if (!down.current) return;
          down.current = false;
          onPoint?.up?.(at(e));
        }}
      >
        <canvas
          ref={ref}
          className="block max-h-[70vh] w-auto max-w-full rounded-lg"
        />
        {overlay}
      </div>
    </div>
  );
}
