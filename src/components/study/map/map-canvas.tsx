"use client";

import { ArrowUp, Maximize, Minus, Plus } from "lucide-react";
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";
import { arcPath, BRANCH_LABELS, CHRIST_RADIUS, FIRST_RING, MAP_BRANCHES, openingBounds, type MapBranch } from "@/domain/study/christ-map";
import { isDirectedEdge, neighborsOf, type DiscoveryGraph, type GraphEdge, type GraphEdgeStyle } from "@/domain/study/graph";
import { nodeInDirection, type Bounds, type Direction, type Point } from "@/domain/study/graph-layout";
import type { NodeRef } from "@/domain/study/vocabulary";
import { cn } from "@/lib/cn";
import { currentMotionLevel } from "@/lib/preferences";
import { branchAccessibleName, CHRIST_ACCESSIBLE_NAME, edgeShortLabel, nodeAccessibleName } from "./describe";
import { branchPlace, isPlace, placeBranch, targetPositions, type MapLayout, type MapPlace, type MapTarget } from "./map-layout";
import { EDGE_LOOKS, NODE_RADIUS, NodeGlyph } from "./node-style";
import {
  centerOn,
  easeOutCubic,
  fitBounds,
  interpolate,
  isInView,
  MAX_ZOOM,
  MIN_ZOOM,
  panBy,
  wheelZoomFactor,
  zoomAround,
  type Viewport,
} from "./viewport";

export interface MapCanvasHandle {
  /** Moves keyboard focus to a node, the center, or a branch, bringing it into view. */
  focusNode: (target: MapTarget) => void;
  /** Smoothly centers the view on a node, or shows a whole branch, or returns to the Savior. */
  centerOn: (target: MapTarget) => void;
}

interface MapCanvasProps {
  graph: DiscoveryGraph;
  layout: MapLayout;
  /** Nodes not hidden by filters. */
  visible: ReadonlySet<NodeRef>;
  selected: NodeRef | null;
  /** The center or a branch, when one of those is open instead of a node. */
  selectedPlace?: MapPlace | null;
  newRefs: ReadonlySet<NodeRef>;
  /** A node to center on when the map first appears (from ?node=). */
  initialFocus: NodeRef | null;
  onSelect: (ref: NodeRef) => void;
  /** Opens the center or a branch. */
  onSelectPlace?: (place: MapPlace) => void;
  onDeselect: () => void;
  /** Id of the element describing how to use the map. */
  describedBy?: string;
  handle?: Ref<MapCanvasHandle>;
}

/** The canvas box, so the page can bring it into view. */
export const MAP_CANVAS_ID = "discovery-map-canvas";

const ARROW_KEYS: Record<string, Direction> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
const DRAG_THRESHOLD = 5;
const ZOOM_STEP = 1.3;

interface Size {
  w: number;
  h: number;
}

/** Narrow screens show the details panel as a bottom sheet, so a focused node sits higher. */
function focusAnchor(size: Size): Point {
  const wide = typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
  return { x: size.w / 2, y: wide ? size.h / 2 : size.h * 0.32 };
}

function centeredView(view: Viewport, world: Point, size: Size, k = view.k): Viewport {
  const anchor = focusAnchor(size);
  const centered = centerOn(view, world, size.w, size.h, k);
  return { ...centered, x: centered.x + (anchor.x - size.w / 2), y: centered.y + (anchor.y - size.h / 2) };
}

/** Narrow screens show details as a bottom sheet, so a branch is fitted into the top part of the canvas. */
function fitAbove(bounds: Bounds, size: Size, padding = 32): Viewport {
  const wide = typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
  if (wide) return fitBounds(bounds, size.w, size.h, padding);
  const top = Math.round(size.h * 0.6);
  return fitBounds(bounds, size.w, top, padding);
}

export function MapCanvas({
  graph,
  layout,
  visible,
  selected,
  selectedPlace = null,
  newRefs,
  initialFocus,
  onSelect,
  onSelectPlace = () => {},
  onDeselect,
  describedBy,
  handle,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const markerPrefix = `map${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [size, setSize] = useState<Size | null>(null);

  // --- Size -------------------------------------------------------------------
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      // Hidden (list view): keep the last real size.
      if (w === 0 || h === 0) return;
      setSize((current) => (current && current.w === w && current.h === h ? current : { w, h }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // --- Viewport ---------------------------------------------------------------
  // Until the learner pans or zooms, the view follows the fitted view (and so the canvas size).
  const fitted = useMemo<Viewport | null>(() => {
    if (!size) return null;
    // Open on the Savior and the nearest rings: a large Map is never shrunk until nothing can be read.
    const opening = fitBounds(openingBounds(layout.christ), size.w, size.h, 28);
    const focus = initialFocus ? layout.positions.get(initialFocus) : undefined;
    return focus ? centeredView(opening, focus, size, Math.max(opening.k, 0.9)) : opening;
  }, [layout, size, initialFocus]);
  const [viewState, setViewState] = useState<{ layout: MapLayout; view: Viewport } | null>(null);
  const view: Viewport = (viewState && viewState.layout === layout ? viewState.view : fitted) ?? { x: 0, y: 0, k: 1 };

  const viewRef = useRef(view);
  const sizeRef = useRef(size);
  useEffect(() => {
    viewRef.current = view;
    sizeRef.current = size;
  });

  const animation = useRef<number | null>(null);
  const stopAnimation = () => {
    if (animation.current !== null) cancelAnimationFrame(animation.current);
    animation.current = null;
  };
  useEffect(() => stopAnimation, []);

  const setView = useCallback(
    (next: Viewport | ((current: Viewport) => Viewport)) =>
      setViewState((current) => {
        const base = (current && current.layout === layout ? current.view : fitted) ?? { x: 0, y: 0, k: 1 };
        return { layout, view: typeof next === "function" ? next(base) : next };
      }),
    [layout, fitted],
  );

  const animateTo = useCallback(
    (target: Viewport) => {
      stopAnimation();
      const level = currentMotionLevel();
      if (level === "off") {
        setView(target);
        return;
      }
      const from = viewRef.current;
      const duration = level === "full" ? 480 : 280;
      const started = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - started) / duration);
        setView(interpolate(from, target, easeOutCubic(t)));
        animation.current = t < 1 ? requestAnimationFrame(step) : null;
      };
      animation.current = requestAnimationFrame(step);
    },
    [setView],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      const current = sizeRef.current;
      if (!current) return;
      animateTo(zoomAround(viewRef.current, factor, { x: current.w / 2, y: current.h / 2 }));
    },
    [animateTo],
  );

  const fit = useCallback(() => {
    const current = sizeRef.current;
    if (current) animateTo(fitBounds(layout.bounds, current.w, current.h, 40));
  }, [animateTo, layout]);

  const positions = useMemo(() => targetPositions(layout), [layout]);

  const goHome = useCallback(() => {
    const current = sizeRef.current;
    if (current) animateTo(fitBounds(openingBounds(layout.christ), current.w, current.h, 28));
  }, [animateTo, layout]);

  const showBranch = useCallback(
    (branch: MapBranch) => {
      const current = sizeRef.current;
      const { bounds, refs } = layout.christ.branches[branch];
      // An empty branch is just its hub: nothing to zoom into. Otherwise show the branch with the Savior still in view.
      if (!current || refs.length === 0) return;
      const { center } = layout.christ;
      const withCenter = {
        minX: Math.min(bounds.minX, center.x - CHRIST_RADIUS),
        minY: Math.min(bounds.minY, center.y - CHRIST_RADIUS),
        maxX: Math.max(bounds.maxX, center.x + CHRIST_RADIUS),
        maxY: Math.max(bounds.maxY, center.y + CHRIST_RADIUS),
      };
      const whole = fitAbove(withCenter, current);
      if (whole.k >= LABEL_ZOOM) return animateTo(whole);
      // Too big to read whole: start at its first ring, where the earliest discoveries are, with labels showing.
      const angle = (layout.christ.branches[branch].angle * Math.PI) / 180;
      const firstRing = { x: center.x + Math.cos(angle) * FIRST_RING, y: center.y + Math.sin(angle) * FIRST_RING };
      animateTo(centeredView(viewRef.current, firstRing, current, LABEL_ZOOM));
    },
    [animateTo, layout],
  );

  const ensureVisible = useCallback(
    (ref: MapTarget) => {
      const point = positions.get(ref);
      const current = sizeRef.current;
      if (!point || !current) return;
      if (!isInView(viewRef.current, point, current.w, current.h, 56)) animateTo(centeredView(viewRef.current, point, current));
    },
    [animateTo, positions],
  );

  // --- Wheel zoom (needs a non-passive listener to keep the page from scrolling) ---
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      stopAnimation();
      const rect = svg.getBoundingClientRect();
      const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      setView((current) => zoomAround(current, wheelZoomFactor(event.deltaY, event.deltaMode, event.ctrlKey), anchor));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [setView]);

  // --- Pointer pan and pinch ---------------------------------------------------
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ origin: Point; moved: boolean; pinch?: { distance: number; mid: Point; view: Viewport } } | null>(null);
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState(false);

  const localPoint = (event: ReactPointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };

  const startPinch = () => {
    const [a, b] = [...pointers.current.values()];
    if (!a || !b || !gesture.current) return;
    gesture.current.pinch = {
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      view: viewRef.current,
    };
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const point = localPoint(event);
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 1) {
      suppressClick.current = false;
      gesture.current = { origin: point, moved: false };
    } else if (pointers.current.size === 2) {
      stopAnimation();
      if (gesture.current) gesture.current.moved = true;
      suppressClick.current = true;
      for (const id of pointers.current.keys()) {
        if (!svgRef.current?.hasPointerCapture(id)) svgRef.current?.setPointerCapture(id);
      }
      startPinch();
    }
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const previous = pointers.current.get(event.pointerId);
    const current = gesture.current;
    if (!previous || !current) return;
    const point = localPoint(event);
    pointers.current.set(event.pointerId, point);

    if (pointers.current.size >= 2 && current.pinch) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const { pinch } = current;
      const zoomed = zoomAround(pinch.view, distance / pinch.distance, pinch.mid);
      setView(panBy(zoomed, mid.x - pinch.mid.x, mid.y - pinch.mid.y));
      return;
    }

    if (!current.moved) {
      if (Math.hypot(point.x - current.origin.x, point.y - current.origin.y) < DRAG_THRESHOLD) return;
      // Start panning only once the pointer really moves, so a tap still selects the node under it.
      current.moved = true;
      suppressClick.current = true;
      setDragging(true);
      stopAnimation();
      svgRef.current?.setPointerCapture(event.pointerId);
      setView((v) => panBy(v, point.x - current.origin.x, point.y - current.origin.y));
      return;
    }
    setView((v) => panBy(v, point.x - previous.x, point.y - previous.y));
  };

  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId);
    if (svgRef.current?.hasPointerCapture(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId);
    if (gesture.current) gesture.current.pinch = undefined;
    if (pointers.current.size === 0) {
      gesture.current = null;
      setDragging(false);
    }
  };

  // --- Roving focus --------------------------------------------------------------
  const elements = useRef(new Map<MapTarget, SVGGElement>());
  const registerNode = useCallback((target: MapTarget, element: SVGGElement | null) => {
    if (element) elements.current.set(target, element);
    else elements.current.delete(target);
  }, []);

  const centerNode = layout.christ.centerNode;
  /** The center stands for the concept "Jesus Christ" when a card names it. */
  const asTarget = useCallback((ref: NodeRef): MapTarget => (ref === centerNode ? "christ" : ref), [centerNode]);

  const [active, setActive] = useState<MapTarget | null>(null);
  const selectedTarget: MapTarget | null = selectedPlace ?? (selected ? asTarget(selected) : null);
  // Where Tab lands first: the Savior, unless something else was chosen.
  const tabStop: MapTarget = [active, selectedTarget].find((target): target is MapTarget => target !== null && (isPlace(target) || visible.has(target))) ?? "christ";

  const focusNode = useCallback(
    (target: MapTarget) => {
      const key = isPlace(target) ? target : asTarget(target);
      setActive(key);
      elements.current.get(key)?.focus({ preventScroll: true });
      ensureVisible(key);
    },
    [ensureVisible, asTarget],
  );

  useImperativeHandle(
    handle,
    () => ({
      focusNode,
      centerOn: (target: MapTarget) => {
        const key = isPlace(target) ? target : asTarget(target);
        if (key === "christ") return goHome();
        const branch = isPlace(key) ? placeBranch(key) : null;
        if (branch) return showBranch(branch);
        const point = positions.get(key);
        const current = sizeRef.current;
        if (point && current) animateTo(centeredView(viewRef.current, point, current, Math.max(viewRef.current.k, 0.8)));
      },
    }),
    [focusNode, animateTo, positions, asTarget, goHome, showBranch],
  );

  // Keyboard order: the Savior, then each branch followed by what hangs on it.
  const targetList = useMemo<MapTarget[]>(() => {
    const list: MapTarget[] = ["christ"];
    for (const branch of MAP_BRANCHES) {
      list.push(branchPlace(branch));
      for (const ref of layout.christ.branches[branch].refs) if (visible.has(ref)) list.push(ref);
    }
    return list;
  }, [layout, visible]);

  const activate = useCallback(
    (target: MapTarget) => {
      if (target === "christ" && centerNode) onSelect(centerNode);
      else if (isPlace(target)) onSelectPlace(target);
      else onSelect(target);
    },
    [centerNode, onSelect, onSelectPlace],
  );

  const onNodeKeyDown = useCallback(
    (target: MapTarget, event: ReactKeyboardEvent<SVGGElement>) => {
      const direction = ARROW_KEYS[event.key];
      if (direction) {
        event.preventDefault();
        const neighbors = isPlace(target) ? new Set<MapTarget>() : new Set<MapTarget>([...neighborsOf(graph, target)].map(asTarget));
        const next = nodeInDirection<MapTarget>(target, direction, positions, targetList, neighbors);
        if (next) focusNode(next);
        return;
      }
      switch (event.key) {
        case "Enter":
        case " ":
          event.preventDefault();
          activate(target);
          break;
        case "Escape":
          if (selected || selectedPlace) {
            event.preventDefault();
            onDeselect();
          }
          break;
        case "Home":
        case "End": {
          event.preventDefault();
          const next = event.key === "Home" ? "christ" : targetList.at(-1);
          if (next) focusNode(next);
          if (event.key === "Home") goHome();
          break;
        }
        case "+":
        case "=":
          event.preventDefault();
          zoomBy(ZOOM_STEP);
          break;
        case "-":
        case "_":
          event.preventDefault();
          zoomBy(1 / ZOOM_STEP);
          break;
        case "0":
          event.preventDefault();
          fit();
          break;
      }
    },
    [graph, positions, targetList, focusNode, activate, onDeselect, selected, selectedPlace, zoomBy, fit, goHome, asTarget],
  );

  const onNodeClick = useCallback(
    (target: MapTarget) => {
      if (suppressClick.current) return;
      setActive(target);
      activate(target);
      const branch = isPlace(target) ? placeBranch(target) : null;
      if (branch) showBranch(branch);
    },
    [activate, showBranch],
  );

  const onNodeFocus = useCallback((target: MapTarget) => setActive(target), []);

  // --- Rendering -------------------------------------------------------------------
  const highlighted = useMemo(() => (selected ? neighborsOf(graph, selected) : null), [graph, selected]);
  const openBranch = selectedPlace ? placeBranch(selectedPlace) : null;
  // Where the Savior is on screen, so the way back can point to Him when He's out of view.
  const centerOnScreen = { x: layout.christ.center.x * view.k + view.x, y: layout.christ.center.y * view.k + view.y };
  const centerVisible = size ? isInView(view, layout.christ.center, size.w, size.h, 24) : true;
  const towardCenter = size ? (Math.atan2(centerOnScreen.y - (size.h - 32), centerOnScreen.x - 80) * 180) / Math.PI + 90 : 0;
  // Neighbors on a ring sit about one label apart, so labels show only once there's room for them; a tapped branch
  // zooms in that far.
  const showAllLabels = view.k >= LABEL_ZOOM - 1e-6;
  // Keep labels readable when zoomed out by drawing them larger in map units, so they stay about 11px on
  // screen (quantized to limit re-renders). The old 2.5× cap left them near 8px on a phone's fitted view.
  const labelScale = view.k >= 1 ? 1 : Math.min(4, Math.round((1 / view.k) * 4) / 4);
  const minHit = Math.min(60, Math.round(22 / view.k / 2) * 2);

  return (
    <div
      ref={containerRef}
      id={MAP_CANVAS_ID}
      className="relative scroll-mt-4 h-[min(60dvh,40rem)] min-h-[20rem] overflow-hidden rounded-2xl border border-line bg-surface-sunken/70 lg:h-[calc(100dvh-15rem)] lg:min-h-[30rem]"
    >
      <svg
        ref={svgRef}
        role="group"
        aria-roledescription="discovery map"
        aria-label="Discovery Map"
        aria-describedby={describedBy}
        className={cn("block size-full touch-none select-none", dragging ? "cursor-grabbing" : "cursor-grab")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClick={(event) => {
          if (suppressClick.current) return;
          if ((event.target as Element).closest("[data-node]")) return;
          if (selected) onDeselect();
        }}
      >
        <defs>
          {(["demonstrated", "suggested", "user"] as const).map((style) => (
            <marker
              key={style}
              id={`${markerPrefix}-${style}`}
              viewBox="0 0 10 10"
              refX={8.5}
              refY={5}
              markerWidth={8}
              markerHeight={8}
              markerUnits="userSpaceOnUse"
              orient="auto"
            >
              <path d="M0 1.2L9 5L0 8.8Z" className={MARKER_FILLS[style]} />
            </marker>
          ))}
        </defs>
        <g transform={`translate(${round(view.x)} ${round(view.y)}) scale(${round(view.k, 1000)})`}>
          <GraphLayer
            graph={graph}
            layout={layout}
            visible={visible}
            selected={selected}
            selectedPlace={selectedPlace}
            openBranch={openBranch}
            highlighted={highlighted}
            tabStop={tabStop}
            newRefs={newRefs}
            showAllLabels={showAllLabels}
            labelScale={labelScale}
            minHit={minHit}
            markerPrefix={markerPrefix}
            registerNode={registerNode}
            onNodeClick={onNodeClick}
            onNodeKeyDown={onNodeKeyDown}
            onNodeFocus={onNodeFocus}
          />
        </g>
      </svg>

      <button
        type="button"
        aria-label="Jesus Christ, back to the center"
        onClick={() => {
          goHome();
          focusNode("christ");
        }}
        className="absolute bottom-3 left-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 text-sm font-semibold text-fg shadow-soft hover:border-accent/60 focus-visible:outline-offset-2"
      >
        {centerVisible ? (
          <span aria-hidden className="size-2.5 rounded-full bg-accent" />
        ) : (
          <ArrowUp aria-hidden className="size-4 text-accent motion-on:transition-transform" style={{ transform: `rotate(${Math.round(towardCenter)}deg)` }} />
        )}
        Jesus Christ
      </button>

      <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-xl border border-line-strong bg-surface/90 shadow-lg backdrop-blur-sm">
        <ZoomButton label="Zoom in" onClick={() => zoomBy(ZOOM_STEP)} disabled={view.k >= MAX_ZOOM - 1e-6}>
          <Plus aria-hidden />
        </ZoomButton>
        <ZoomButton label="Zoom out" onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={view.k <= MIN_ZOOM + 1e-6}>
          <Minus aria-hidden />
        </ZoomButton>
        <ZoomButton label="Show your whole Map" onClick={fit}>
          <Maximize aria-hidden />
        </ZoomButton>
      </div>
    </div>
  );
}

const MARKER_FILLS: Record<Exclude<GraphEdgeStyle, "explored">, string> = {
  demonstrated: "fill-green",
  suggested: "fill-muted",
  user: "fill-accent",
};

const round = (value: number, precision = 10) => Math.round(value * precision) / precision;

function ZoomButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 items-center justify-center text-muted transition-colors not-last:border-b not-last:border-line hover:bg-surface-raised hover:text-fg focus-visible:-outline-offset-2 disabled:opacity-40 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}

// --- The drawn graph (memoized: panning and zooming don't re-render it) ---------------

interface GraphLayerProps {
  graph: DiscoveryGraph;
  layout: MapLayout;
  visible: ReadonlySet<NodeRef>;
  selected: NodeRef | null;
  selectedPlace: MapPlace | null;
  openBranch: MapBranch | null;
  highlighted: ReadonlySet<NodeRef> | null;
  tabStop: MapTarget;
  newRefs: ReadonlySet<NodeRef>;
  showAllLabels: boolean;
  labelScale: number;
  minHit: number;
  markerPrefix: string;
  registerNode: (target: MapTarget, element: SVGGElement | null) => void;
  onNodeClick: (target: MapTarget) => void;
  onNodeKeyDown: (target: MapTarget, event: ReactKeyboardEvent<SVGGElement>) => void;
  onNodeFocus: (target: MapTarget) => void;
}

interface DrawnEdge {
  edge: GraphEdge;
  d: string;
  mid: Point;
  incident: boolean;
}

const pairKey = (a: NodeRef, b: NodeRef) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);
const fixed = (value: number) => Math.round(value * 10) / 10;

/** Radius of a drawn item, or of the Savior at the center. */
function itemRadius(graph: DiscoveryGraph, layout: MapLayout, ref: NodeRef): number {
  if (ref === layout.christ.centerNode) return CHRIST_RADIUS;
  const node = graph.nodeByRef.get(ref);
  return node ? NODE_RADIUS[node.kind] : 10;
}

/**
 * The connections a learner found between items. With nothing open, they're drawn faintly so the branches lead;
 * the open item's connections come forward. Structural "explored" links show only for the open item.
 */
function drawEdges(graph: DiscoveryGraph, layout: MapLayout, visible: ReadonlySet<NodeRef>, selected: NodeRef | null): DrawnEdge[] {
  const shown = graph.edges.filter(
    (edge) =>
      visible.has(edge.from) &&
      visible.has(edge.to) &&
      (edge.kind !== "explored" || edge.from === selected || edge.to === selected),
  );
  const pairs = new Map<string, GraphEdge[]>();
  for (const edge of shown) {
    const key = pairKey(edge.from, edge.to);
    const list = pairs.get(key);
    if (list) list.push(edge);
    else pairs.set(key, [edge]);
  }

  const drawn: DrawnEdge[] = [];
  for (const [key, edges] of pairs) {
    const [first, second] = key.split("\n") as [NodeRef, NodeRef];
    const p = layout.positions.get(first);
    const q = layout.positions.get(second);
    if (!p || !q) continue;
    const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const normal = { x: -(q.y - p.y) / length, y: (q.x - p.x) / length };
    edges.forEach((edge, index) => {
      const a = layout.positions.get(edge.from) as Point;
      const b = layout.positions.get(edge.to) as Point;
      const ra = itemRadius(graph, layout, edge.from) + 3;
      const rb = itemRadius(graph, layout, edge.to) + (isDirectedEdge(edge) ? 5 : 3);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const start = { x: a.x + ux * ra, y: a.y + uy * ra };
      const end = { x: b.x - ux * rb, y: b.y - uy * rb };
      const incident = selected !== null && (edge.from === selected || edge.to === selected);
      // A gentle curve, so links between branches don't run straight through the Savior at the center.
      const bow = 0.18 * d + (index - (edges.length - 1) / 2) * 26;
      const control = { x: (a.x + b.x) / 2 + normal.x * bow, y: (a.y + b.y) / 2 + normal.y * bow };
      drawn.push({
        edge,
        d: `M${fixed(start.x)} ${fixed(start.y)}Q${fixed(control.x)} ${fixed(control.y)} ${fixed(end.x)} ${fixed(end.y)}`,
        mid: { x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x, y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y },
        incident,
      });
    });
  }
  const order: Record<GraphEdgeStyle, number> = { explored: 0, suggested: 1, demonstrated: 2, user: 3 };
  return drawn.sort((x, y) => Number(x.incident) - Number(y.incident) || order[x.edge.style] - order[y.edge.style]);
}

/** Up to this many connections show faintly while nothing is open; beyond it they'd hide the branches. */
const QUIET_EDGE_LIMIT = 16;
/** The zoom at which every label shows. */
const LABEL_ZOOM = 0.9;

const LABEL_HALO = { paintOrder: "stroke", stroke: "var(--surface-sunken)", strokeWidth: 3.5, strokeLinejoin: "round" } as const;

/** The branches themselves: from the Savior to each branch, along it, and around each ring in use. */
function Branches({ layout, openBranch }: { layout: MapLayout; openBranch: MapBranch | null }) {
  const { center, branches } = layout.christ;
  return (
    <g aria-hidden fill="none" strokeLinecap="round">
      {MAP_BRANCHES.map((branch) => {
        const { hub, tip, rings, refs } = branches[branch];
        const empty = refs.length === 0;
        const dim = openBranch !== null && openBranch !== branch;
        return (
          <g key={branch} className={cn("motion-on:transition-opacity motion-on:duration-300", dim && "opacity-40")}>
            <path
              d={`M${center.x} ${center.y}L${hub.x} ${hub.y}`}
              className="stroke-line-strong"
              strokeWidth={empty ? 1.5 : 3}
              strokeDasharray={empty ? "3 5" : undefined}
            />
            {!empty && <path d={`M${hub.x} ${hub.y}L${tip.x} ${tip.y}`} className="stroke-line-strong" strokeWidth={1.5} />}
            {rings.map((ring) => (
              <path key={ring.radius} d={arcPath(ring.radius, ring.from, ring.to)} className="stroke-line-strong" strokeWidth={1.25} />
            ))}
          </g>
        );
      })}
    </g>
  );
}

const GraphLayer = memo(function GraphLayer({
  graph,
  layout,
  visible,
  selected,
  selectedPlace,
  openBranch,
  highlighted,
  tabStop,
  newRefs,
  showAllLabels,
  labelScale,
  minHit,
  markerPrefix,
  registerNode,
  onNodeClick,
  onNodeKeyDown,
  onNodeFocus,
}: GraphLayerProps) {
  const edges = useMemo(() => drawEdges(graph, layout, visible, selected), [graph, layout, visible, selected]);
  const centerNode = layout.christ.centerNode;

  // Draw the selected node and its neighbors last, so they sit on top. The center node is drawn as the Savior.
  const nodes = useMemo(() => {
    const shown = graph.nodes.filter((node) => visible.has(node.ref) && node.ref !== centerNode);
    const rank = (ref: NodeRef) => (ref === selected ? 2 : highlighted?.has(ref) ? 1 : 0);
    return shown.map((node, index) => ({ node, index })).sort((a, b) => rank(a.node.ref) - rank(b.node.ref) || a.index - b.index).map(({ node }) => node);
  }, [graph, visible, selected, highlighted, centerNode]);

  const dimming = selected !== null && selected !== centerNode;
  const christSelected = selectedPlace === "christ" || (selected !== null && selected === centerNode);
  const { center } = layout.christ;

  return (
    <>
      <Branches layout={layout} openBranch={openBranch} />

      <g aria-hidden fill="none" strokeLinecap="round">
        {edges.map(({ edge, d, incident }) => {
          const look = EDGE_LOOKS[edge.style];
          const directed = isDirectedEdge(edge);
          return (
            <path
              key={edge.id}
              d={d}
              className={cn(
                look.className,
                "motion-on:transition-opacity motion-on:duration-300",
                // At rest, a few connections show faintly; on a large Map they wait until an item is opened.
                selected === null ? (edges.length <= QUIET_EDGE_LIMIT ? "opacity-25" : "opacity-0") : !incident && "opacity-0",
              )}
              strokeWidth={incident ? look.width + 0.75 : look.width}
              strokeDasharray={look.dash}
              markerEnd={directed && incident && edge.style !== "explored" ? `url(#${markerPrefix}-${look.marker})` : undefined}
            />
          );
        })}
      </g>

      <g aria-hidden>
        {edges
          .filter((entry) => entry.incident)
          .map(({ edge, mid }) => (
            <text
              key={edge.id}
              x={fixed(mid.x)}
              y={fixed(mid.y)}
              dy="0.35em"
              textAnchor="middle"
              className="pointer-events-none fill-muted font-medium"
              style={{ ...LABEL_HALO, fontSize: 10 * labelScale }}
            >
              {edgeShortLabel(edge)}
            </text>
          ))}
      </g>

      <g>
        {nodes.map((node) => {
          const point = layout.positions.get(node.ref);
          if (!point) return null;
          const r = NODE_RADIUS[node.kind];
          const isSelected = node.ref === selected;
          const isNear = highlighted?.has(node.ref) ?? false;
          const isNew = newRefs.has(node.ref);
          const branch = layout.christ.branchOf.get(node.ref);
          const offBranch = openBranch !== null && branch !== openBranch;
          const showLabel = showAllLabels || isSelected || isNear || node.ref === tabStop;
          const lines = layout.labels.get(node.ref) ?? [node.label];
          const lineHeight = 13 * labelScale;
          return (
            <g
              key={node.ref}
              ref={(element) => registerNode(node.ref, element)}
              data-node={node.ref}
              transform={`translate(${point.x} ${point.y})`}
              role="button"
              tabIndex={node.ref === tabStop ? 0 : -1}
              aria-label={nodeAccessibleName(node, { isNew, selected: isSelected, branch: branch ? BRANCH_LABELS[branch] : undefined })}
              aria-current={isSelected ? "true" : undefined}
              className={cn(
                "group cursor-pointer outline-none motion-on:transition-opacity motion-on:duration-300",
                ((dimming && !isSelected && !isNear) || offBranch) && "opacity-35",
              )}
              onClick={() => onNodeClick(node.ref)}
              onKeyDown={(event) => onNodeKeyDown(node.ref, event)}
              onFocus={() => onNodeFocus(node.ref)}
            >
              <title>{node.label}</title>
              <circle r={Math.max(r + 8, minHit)} className="fill-transparent" />
              {isNew && (
                <circle
                  r={r + 7}
                  className="motion-pulse-new fill-none stroke-accent/60"
                  strokeWidth={1.5}
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                />
              )}
              <circle r={r + 7} className="fill-none stroke-accent opacity-0 group-focus-visible:opacity-100" strokeWidth={2.5} />
              {isSelected && <circle r={r + 4.5} className="motion-success fill-accent-soft stroke-fg" strokeWidth={1.5} />}
              <NodeGlyph kind={node.kind} r={r} strokeWidth={isSelected ? 2.25 : 1.75} />
              {isNew && <circle cx={r * 0.85} cy={-r * 0.85} r={3.5} className="fill-accent stroke-surface" strokeWidth={1.5} />}
              {showLabel && (
                <text
                  y={r + 6 + 10 * labelScale}
                  textAnchor="middle"
                  className={cn("pointer-events-none font-medium", isSelected ? "fill-fg" : "fill-fg/90", node.kind === "investigation" && "font-semibold")}
                  style={{ ...LABEL_HALO, fontSize: 11 * labelScale }}
                >
                  {lines.map((line, index) => (
                    // A space between lines keeps the label's text in words ("Christ the", not "Christthe").
                    <Fragment key={index}>
                      {index > 0 && " "}
                      <tspan x={0} dy={index === 0 ? 0 : lineHeight}>
                        {line}
                      </tspan>
                    </Fragment>
                  ))}
                </text>
              )}
            </g>
          );
        })}
      </g>

      <g>
        {MAP_BRANCHES.map((branch) => {
          const { hub, refs } = layout.christ.branches[branch];
          const place = branchPlace(branch);
          const label = BRANCH_LABELS[branch];
          const empty = refs.length === 0;
          const isOpen = openBranch === branch;
          // Branch names grow a little when zoomed out, but never enough to crowd the Savior.
          const scale = Math.min(labelScale, 1.3);
          const width = (label.length * 6.6 + 26) * scale;
          const height = 28 * scale;
          return (
            <g
              key={branch}
              ref={(element) => registerNode(place, element)}
              data-node={place}
              transform={`translate(${hub.x} ${hub.y})`}
              role="button"
              tabIndex={place === tabStop ? 0 : -1}
              aria-label={branchAccessibleName(label, refs.length, isOpen)}
              aria-current={isOpen ? "true" : undefined}
              className="group cursor-pointer outline-none"
              onClick={() => onNodeClick(place)}
              onKeyDown={(event) => onNodeKeyDown(place, event)}
              onFocus={() => onNodeFocus(place)}
            >
              <rect x={-width / 2 - 6} y={-height / 2 - 6} width={width + 12} height={height + 12} className="fill-transparent" />
              <rect
                x={-width / 2 - 4}
                y={-height / 2 - 4}
                width={width + 8}
                height={height + 8}
                rx={height / 2 + 4}
                className="fill-none stroke-accent opacity-0 group-focus-visible:opacity-100"
                strokeWidth={2.5}
              />
              <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={height / 2} className="fill-surface" />
              <rect
                x={-width / 2}
                y={-height / 2}
                width={width}
                height={height}
                rx={height / 2}
                className={cn(isOpen ? "fill-accent-soft stroke-accent" : "fill-surface stroke-line-strong", "group-hover:stroke-accent")}
                strokeWidth={isOpen ? 2 : 1.5}
                strokeDasharray={empty && !isOpen ? "3 3" : undefined}
              />
              <text
                dy="0.35em"
                textAnchor="middle"
                className={cn("pointer-events-none font-semibold", empty ? "fill-muted" : "fill-fg")}
                style={{ fontSize: 12 * scale }}
              >
                {label}
              </text>
            </g>
          );
        })}
      </g>

      <g
        ref={(element) => registerNode("christ", element)}
        data-node="christ"
        transform={`translate(${center.x} ${center.y})`}
        role="button"
        tabIndex={tabStop === "christ" ? 0 : -1}
        aria-label={`${CHRIST_ACCESSIBLE_NAME}${christSelected ? " Selected." : ""}`}
        aria-current={christSelected ? "true" : undefined}
        className="group cursor-pointer outline-none"
        onClick={() => onNodeClick("christ")}
        onKeyDown={(event) => onNodeKeyDown("christ", event)}
        onFocus={() => onNodeFocus("christ")}
      >
        <title>Jesus Christ</title>
        <circle r={Math.max(CHRIST_RADIUS + 10, minHit)} className="fill-transparent" />
        <circle r={CHRIST_RADIUS + 7} className="fill-none stroke-accent opacity-0 group-focus-visible:opacity-100" strokeWidth={2.5} />
        {christSelected && <circle r={CHRIST_RADIUS + 5} className="fill-none stroke-fg" strokeWidth={1.5} />}
        {/* A quiet backing under the name, so the branch below doesn't run through it. */}
        <rect
          x={-50 * Math.min(labelScale, 2.2)}
          y={CHRIST_RADIUS + 4}
          width={100 * Math.min(labelScale, 2.2)}
          height={20 * Math.min(labelScale, 2.2)}
          rx={6}
          className="fill-surface-sunken"
        />
        <circle r={CHRIST_RADIUS} className="fill-accent" />
        <circle r={CHRIST_RADIUS * 0.34} className="fill-accent-fg" />
        <text
          y={CHRIST_RADIUS + 8 + 12 * Math.min(labelScale, 2.2)}
          textAnchor="middle"
          className="pointer-events-none fill-fg font-serif font-semibold"
          style={{ ...LABEL_HALO, fontSize: 14 * Math.min(labelScale, 2.2) }}
        >
          Jesus Christ
        </text>
      </g>
    </>
  );
});
