"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { dragOffset, reducedMotion, sheetShouldClose } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Matches `.fade-out` / `.sheet-down` in motion.css. */
const EXIT_MS = 200;
const SWIPE_OUT_MS = 180;
/** Below this the drag was a tap on the header, even if quick. */
const MIN_SWIPE_PX = 16;
const NARROW = "(max-width: 639px)";
const CONTROLS = 'button, a, input, select, textarea, [role="slider"]';
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const SheetCloseContext = createContext<(() => void) | null>(null);

/** Animated close trigger for Close/Cancel buttons inside a SheetShell. */
export function useSheetClose(fallback?: () => void): () => void {
  const ctx = useContext(SheetCloseContext);
  return ctx ?? fallback ?? (() => {});
}

/** Button that closes its enclosing SheetShell with the same exit animation as Esc and backdrop. */
export function SheetCloseButton({
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const close = useSheetClose();
  return (
    <button
      type="button"
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) close();
      }}
    />
  );
}

// Ref-count body scroll lock so stacked sheets unlock only when the last one closes.
let openSheetCount = 0;
let prevBodyOverflow = "";

function lockBodyScroll(): () => void {
  if (typeof document === "undefined") return () => {};
  if (openSheetCount === 0) {
    prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  openSheetCount += 1;
  return () => {
    openSheetCount = Math.max(0, openSheetCount - 1);
    if (openSheetCount === 0) document.body.style.overflow = prevBodyOverflow;
  };
}

/**
 * Backdrop and bottom sheet (ported from fina SheetShell). Slides in, slides out
 * on backdrop tap, Escape, close buttons, or downward drag on phones.
 */
export function SheetShell({
  onClose,
  onClosing,
  label,
  labelledBy,
  header,
  z = 20,
  locked = false,
  className,
  children,
}: {
  /** Omit for a sheet that must be answered explicitly. */
  onClose?: () => void;
  /** Fires immediately when closing starts (before the exit animation finishes). */
  onClosing?: () => void;
  label?: string;
  labelledBy?: string;
  /** Title row. Stays pinned above the scrolling body; drag zone on phones. */
  header?: ReactNode;
  z?: 20 | 30;
  /** Disable closing and focus trap while a child sheet or save blocks interaction. */
  locked?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [exit, setExit] = useState<"anim" | "swipe" | null>(null);
  const closing = exit !== null;
  const panel = useRef<HTMLDivElement>(null);
  const mover = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    y: number;
    lastY: number;
    lastT: number;
    v: number;
    dy: number;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Capture the opener before commit so autoFocus inside the sheet never overwrites it.
  const [opener] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );

  // Move focus into the sheet on open and restore it to the opener on close.
  useEffect(() => {
    const node = panel.current;
    if (node && !node.contains(document.activeElement)) {
      const target =
        node.querySelector<HTMLElement>("[data-autofocus]") ??
        node.querySelector<HTMLElement>(FOCUSABLE) ??
        node;
      target.focus();
    }
    return () => {
      if (opener && opener.isConnected) opener.focus();
    };
  }, [opener]);

  const close = useCallback(() => {
    if (!onClose || closing || locked) return;
    onClosing?.();
    if (reducedMotion()) {
      onClose();
      return;
    }
    setExit("anim");
    timer.current = setTimeout(onClose, EXIT_MS);
  }, [onClose, onClosing, closing, locked]);

  useEffect(() => lockBodyScroll(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onClose && !locked) {
        e.stopImmediatePropagation();
        close();
        return;
      }
      if (e.key !== "Tab" || closing || locked) return;
      const node = panel.current;
      if (!node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (items.length === 0) {
        e.preventDefault();
        node.focus();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !node.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !node.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, locked, closing, close]);

  const canSwipe = () =>
    !!onClose &&
    !closing &&
    !locked &&
    typeof matchMedia !== "undefined" &&
    matchMedia(NARROW).matches;

  function setDrag(offset: number, height: number, transition: string) {
    const m = mover.current;
    const b = backdrop.current;
    if (!m || !b) return;
    m.style.transition = transition;
    b.style.transition = transition.replace("transform", "opacity");
    m.style.transform = offset === 0 ? "" : `translateY(${offset}px)`;
    b.style.opacity =
      offset <= 0 ? "" : String(Math.max(0, 1 - offset / height));
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!canSwipe() || e.button !== 0) return;
    if ((e.target as HTMLElement).closest(CONTROLS)) return;
    drag.current = {
      y: e.clientY,
      lastY: e.clientY,
      lastT: e.timeStamp,
      v: 0,
      dy: 0,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.v = (e.clientY - d.lastY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    d.dy = e.clientY - d.y;
    setDrag(dragOffset(d.dy), panel.current?.offsetHeight ?? 1, "none");
  }

  function onPointerEnd(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const height = panel.current?.offsetHeight ?? 1;
    const swiped =
      e.type === "pointerup" &&
      d.dy > MIN_SWIPE_PX &&
      sheetShouldClose(d.dy, height, d.v);
    if (!swiped || !onClose) {
      setDrag(0, height, "transform 200ms var(--ease-soft)");
      return;
    }
    onClosing?.();
    if (reducedMotion()) {
      onClose();
      return;
    }
    setExit("swipe");
    const m = mover.current;
    const b = backdrop.current;
    if (m && b) {
      m.style.transition = `transform ${SWIPE_OUT_MS}ms ease-in`;
      b.style.transition = `opacity ${SWIPE_OUT_MS}ms ease-in`;
      m.style.transform = "translateY(100%)";
      b.style.opacity = "0";
    }
    timer.current = setTimeout(onClose, SWIPE_OUT_MS);
  }

  const swipeable = !!onClose;
  const animOut = exit === "anim";

  return (
    <SheetCloseContext.Provider value={close}>
      <div
        className={cn(
          "fixed inset-0 flex flex-col justify-end",
          z === 30 ? "z-[120]" : "z-[100]",
          closing && "pointer-events-none",
        )}
      >
        <div
          ref={backdrop}
          aria-hidden="true"
          className="absolute inset-0"
          onClick={swipeable ? close : undefined}
        >
          <div
            className={cn(
              "absolute inset-0 bg-black/40",
              animOut ? "fade-out" : "fade-in",
            )}
          />
        </div>
        <div ref={mover} className="pointer-events-none relative">
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={labelledBy ? undefined : label}
            aria-labelledby={labelledBy}
            tabIndex={-1}
            inert={closing}
            className={cn(
              "pointer-events-auto outline-none",
              animOut ? "sheet-down" : "sheet-up",
              className,
            )}
            style={{ overscrollBehavior: "contain" }}
          >
            {swipeable || header ? (
              <div
                className={cn(
                  "shrink-0 px-5",
                  swipeable && "touch-none select-none sm:touch-auto sm:select-auto",
                )}
                onPointerDown={swipeable ? onPointerDown : undefined}
                onPointerMove={swipeable ? onPointerMove : undefined}
                onPointerUp={swipeable ? onPointerEnd : undefined}
                onPointerCancel={swipeable ? onPointerEnd : undefined}
              >
                {swipeable ? (
                  <div
                    className="-mt-1 flex justify-center pb-2 sm:hidden"
                    aria-hidden="true"
                  >
                    <span className="h-1 w-10 rounded-full bg-border" />
                  </div>
                ) : null}
                {header}
              </div>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-x-none px-5 pb-[max(24px,env(safe-area-inset-bottom))]">
              {children}
            </div>
          </div>
        </div>
      </div>
    </SheetCloseContext.Provider>
  );
}
