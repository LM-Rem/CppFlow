import React, { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPresets, runTrace } from './api/client';
import type {
  DataStructureKind,
  ExecutionPhase,
  HoverInspectTarget,
  Point,
  PresetItem,
  TraceResponse,
} from './types/trace';
import type { LayoutOverrides } from './engine/layoutEngine';
import { exportPngSnapshot, exportSvgSnapshot, StageWebMRecorder } from './engine/exportEngine';
import { TopBar } from './components/TopBar';
import { CanvasStage } from './components/CanvasStage';
import { StepNarrationPill } from './components/StepNarrationPill';
import { RoleLegendBar } from './components/RoleLegendBar';
import { CallStackOverlay } from './components/CallStackOverlay';
import { HoverInspector } from './components/HoverInspector';
import { PlaybackBar } from './components/PlaybackBar';
import { CodePanel } from './components/CodePanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FlowSpecModal } from './components/FlowSpecModal';

const EMPTY_LAYOUT_OVERRIDES = (): LayoutOverrides => ({
  containerOffsets: {},
  nodeOffsets: {},
  stickyNodes: {},
});

export default function App() {
  const [presets, setPresets] = useState<PresetItem[]>([]);
  const [activePresetId, setActivePresetId] = useState<string>('');
  const [code, setCode] = useState<string>('');
  const [stdin, setStdin] = useState<string>('');

  const [trace, setTrace] = useState<TraceResponse | null>(null);
  const [traceSessionId, setTraceSessionId] = useState(0);
  const [isTracing, setIsTracing] = useState(false);

  // Two-phase playback state:
  //   highlightedStepIdx -> drives the CodePanel active line (updates FIRST in Phase 1!)
  //   renderedStepIdx    -> drives the CanvasStage data state (updates in Phase 2, triggering animations!)
  const [highlightedStepIdx, setHighlightedStepIdx] = useState(0);
  const [renderedStepIdx, setRenderedStepIdx] = useState(0);
  const [phase, setPhase] = useState<ExecutionPhase>('idle');
  const [animProgress, setAnimProgress] = useState(1);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [presentationMode, setPresentationMode] = useState(false);
  const [specModalOpen, setSpecModalOpen] = useState(false);

  // Resizable Canvas vs Code horizontal split (% width of right code panel)
  const [codeWidthPct, setCodeWidthPct] = useState<number>(33.33);
  const [resizingSplit, setResizingSplit] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const splitDragRef = useRef<{ startX: number; origPct: number; totalW: number } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const s = splitDragRef.current;
      if (!s) return;
      const dxPct = ((e.clientX - s.startX) / s.totalW) * 100;
      const nextPct = Math.max(20, Math.min(58, s.origPct - dxPct));
      setCodeWidthPct(nextPct);
    };
    const onUp = () => {
      if (splitDragRef.current) {
        splitDragRef.current = null;
        setResizingSplit(false);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const handleSplitPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const totalW = mainRef.current?.getBoundingClientRect().width ?? window.innerWidth;
    splitDragRef.current = { startX: e.clientX, origPct: codeWidthPct, totalW };
    setResizingSplit(true);
  };

  // Canvas interaction overrides
  const [viewOverrides, setViewOverrides] = useState<Record<string, DataStructureKind>>({});
  const [layoutOverrides, setLayoutOverrides] = useState<LayoutOverrides>(EMPTY_LAYOUT_OVERRIDES);
  const [hoverTarget, setHoverTarget] = useState<HoverInspectTarget | null>(null);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const recorderRef = useRef<StageWebMRecorder | null>(null);

  // Timers & rAF handles for crisp two-phase choreography
  const phaseTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const autoPlayTimerRef = useRef<number | null>(null);

  const clearChoreography = useCallback(() => {
    if (phaseTimerRef.current !== null) {
      clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (autoPlayTimerRef.current !== null) {
      clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
  }, []);

  // Apply theme attribute on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const executeTrace = useCallback(
    async (srcCode: string, srcStdin: string) => {
      clearChoreography();
      setIsPlaying(false);
      setIsTracing(true);
      setHoverTarget(null);
      try {
        const res = await runTrace({ code: srcCode, stdin: srcStdin, max_steps: 800 });
        setTrace(res);
        setTraceSessionId((id) => id + 1);
        setHighlightedStepIdx(0);
        setRenderedStepIdx(0);
        setPhase('idle');
        setAnimProgress(1);
        setViewOverrides({});
        setLayoutOverrides(EMPTY_LAYOUT_OVERRIDES());
      } catch (err) {
        setTrace({
          ok: false,
          error_type: 'internal',
          error: err instanceof Error ? err.message : String(err),
          compile_warnings: '',
          truncated: false,
          total_steps: 0,
          stdout: '',
          viz_hints: {},
          flow_meta: { title: '', summary: '', phases: [], var_roles: {} },
          steps: [],
        });
      } finally {
        setIsTracing(false);
      }
    },
    [clearChoreography]
  );

  // Load presets & automatically run the first preset on startup so the user sees live Manim animation immediately!
  useEffect(() => {
    fetchPresets()
      .then((list) => {
        setPresets(list);
        if (list.length > 0) {
          const first = list[0];
          setActivePresetId(first.id);
          setCode(first.code);
          setStdin(first.stdin);
          void executeTrace(first.code, first.stdin);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch presets:', err);
      });
  }, [executeTrace]);

  /**
   * Core Two-Phase Transition:
   *   Phase 1 (code_glide): Right code editor highlight moves smoothly to targetStep.line FIRST.
   *   Phase 2 (canvas_animate): Left SVG canvas transitions to targetStep & plays smooth 60fps animation.
   */
  const transitionToStep = useCallback(
    (targetIdx: number, onComplete?: () => void) => {
      const steps = trace?.steps ?? [];
      if (targetIdx < 0 || targetIdx >= steps.length) return;

      clearChoreography();
      setHoverTarget(null);

      // Phase 1: Move code highlight FIRST!
      setHighlightedStepIdx(targetIdx);
      setPhase('code_glide');

      const glideDuration = Math.max(95, Math.round(230 / speed));
      const animDuration = Math.max(220, Math.round(640 / speed));

      phaseTimerRef.current = window.setTimeout(() => {
        // Phase 2: Now trigger canvas data transition & 60fps animation progress
        setRenderedStepIdx(targetIdx);
        setPhase('canvas_animate');
        setAnimProgress(0);

        const startTime = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - startTime) / animDuration);
          setAnimProgress(t);
          if (t < 1) {
            rafRef.current = requestAnimationFrame(tick);
          } else {
            rafRef.current = null;
            onComplete?.();
          }
        };
        rafRef.current = requestAnimationFrame(tick);
      }, glideDuration);
    },
    [clearChoreography, speed, trace?.steps]
  );

  const handleStepForward = useCallback(() => {
    const steps = trace?.steps ?? [];
    if (highlightedStepIdx >= steps.length - 1) return;
    setIsPlaying(false);
    transitionToStep(highlightedStepIdx + 1);
  }, [highlightedStepIdx, trace?.steps, transitionToStep]);

  const handleStepBackward = useCallback(() => {
    if (highlightedStepIdx <= 0) return;
    setIsPlaying(false);
    transitionToStep(highlightedStepIdx - 1);
  }, [highlightedStepIdx, transitionToStep]);

  const handleSeek = useCallback(
    (idx: number) => {
      const steps = trace?.steps ?? [];
      if (!steps.length) return;
      const clamped = Math.max(0, Math.min(steps.length - 1, idx));
      clearChoreography();
      setIsPlaying(false);
      setHoverTarget(null);
      setHighlightedStepIdx(clamped);
      setRenderedStepIdx(clamped);
      setPhase('canvas_animate');
      setAnimProgress(1);
    },
    [clearChoreography, trace?.steps]
  );

  const handleTogglePlay = useCallback(() => {
    const steps = trace?.steps ?? [];
    if (!steps.length) return;
    setIsPlaying((prev) => {
      if (!prev && highlightedStepIdx >= steps.length - 1) {
        // Restart from 0 when hitting Play at end
        setHighlightedStepIdx(0);
        setRenderedStepIdx(0);
      }
      return !prev;
    });
  }, [highlightedStepIdx, trace?.steps]);

  // Continuous Auto-Play loop honoring the exact two-phase cadence
  useEffect(() => {
    if (!isPlaying) return;
    const steps = trace?.steps ?? [];
    if (!steps.length) {
      setIsPlaying(false);
      return;
    }

    let cancelled = false;
    const runNext = (curIdx: number) => {
      if (cancelled) return;
      if (curIdx >= steps.length - 1) {
        setIsPlaying(false);
        return;
      }
      transitionToStep(curIdx + 1, () => {
        if (cancelled) return;
        const pauseMs = Math.max(80, Math.round(200 / speed));
        autoPlayTimerRef.current = window.setTimeout(() => runNext(curIdx + 1), pauseMs);
      });
    };

    runNext(highlightedStepIdx);
    return () => {
      cancelled = true;
      clearChoreography();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, speed]);

  // Global keyboard shortcuts (disabled when typing inside Monaco or textarea)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.closest('.monaco-editor'))
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleStepForward();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleStepBackward();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setPresentationMode((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStepBackward, handleStepForward, handleTogglePlay]);

  const handleSelectPreset = useCallback(
    (preset: PresetItem) => {
      setActivePresetId(preset.id);
      setCode(preset.code);
      setStdin(preset.stdin);
      void executeTrace(preset.code, preset.stdin);
    },
    [executeTrace]
  );

  const handleUpdateContainerOffset = useCallback((entityId: string, delta: Point) => {
    setLayoutOverrides((prev) => ({
      ...prev,
      containerOffsets: { ...prev.containerOffsets, [entityId]: delta },
    }));
  }, []);

  const handleUpdateNodeOffset = useCallback((entityId: string, nodeId: string, delta: Point) => {
    const key = `${entityId}::${nodeId}`;
    setLayoutOverrides((prev) => ({
      ...prev,
      nodeOffsets: { ...prev.nodeOffsets, [key]: delta },
    }));
  }, []);

  const handleResetLayout = useCallback(() => {
    setLayoutOverrides(EMPTY_LAYOUT_OVERRIDES());
  }, []);

  const handleSwitchView = useCallback((entityId: string, newKind: DataStructureKind) => {
    setViewOverrides((prev) => ({ ...prev, [entityId]: newKind }));
  }, []);

  const handleToggleRecording = useCallback(async () => {
    if (isRecording && recorderRef.current) {
      await recorderRef.current.stop(`cppflow-${activePresetId || 'demo'}.webm`);
      recorderRef.current = null;
      setIsRecording(false);
      return;
    }
    if (!svgRef.current) return;
    try {
      const rec = new StageWebMRecorder(svgRef.current, theme);
      rec.start();
      recorderRef.current = rec;
      setIsRecording(true);
    } catch (err) {
      console.error('WebM recording failed:', err);
    }
  }, [activePresetId, isRecording, theme]);

  const handleExportSvg = useCallback(() => {
    if (svgRef.current) {
      exportSvgSnapshot(svgRef.current, theme, `cppflow-${activePresetId || 'frame'}-step${renderedStepIdx + 1}.svg`);
    }
  }, [activePresetId, renderedStepIdx, theme]);

  const handleExportPng = useCallback(() => {
    if (svgRef.current) {
      void exportPngSnapshot(svgRef.current, theme, `cppflow-${activePresetId || 'frame'}-step${renderedStepIdx + 1}.png`);
    }
  }, [activePresetId, renderedStepIdx, theme]);

  const steps = trace?.steps ?? [];
  const renderedStep = steps[renderedStepIdx] ?? null;
  const highlightedStep = steps[highlightedStepIdx] ?? renderedStep;

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden" style={{ background: 'var(--bg-canvas)' }}>
      {/* Top Bar (compact floating exit pill when in presentation mode) */}
      {!presentationMode ? (
        <TopBar
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onRun={() => void executeTrace(code, stdin)}
          isTracing={isTracing}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          presentationMode={presentationMode}
          onTogglePresentation={() => setPresentationMode(true)}
          isRecording={isRecording}
          onToggleRecording={() => void handleToggleRecording()}
          onExportSvg={handleExportSvg}
          onExportPng={handleExportPng}
          onOpenSpecGuide={() => setSpecModalOpen(true)}
          hasTrace={steps.length > 0}
        />
      ) : (
        <button
          onClick={() => setPresentationMode(false)}
          className="fixed top-4 right-4 z-50 glass-panel px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer shadow-lg hover:border-sky-400/60"
          style={{ color: 'var(--text-primary)' }}
        >
          退出演示模式 (F)
        </button>
      )}

      {/* Main Resizable Split Workspace: Left Canvas + Vertical Drag Sash + Right Code */}
      <main
        ref={mainRef}
        className={`flex-1 flex min-h-0 overflow-hidden ${resizingSplit ? 'select-none cursor-col-resize' : ''}`}
      >
        {/* Left Interactive Manim Canvas Stage */}
        <section className="relative h-full flex-1 min-w-[360px] overflow-hidden">
          <ErrorBoundary onReset={handleResetLayout}>
            <CanvasStage
              svgRef={svgRef}
              step={renderedStep}
              traceSessionId={traceSessionId}
              phase={phase}
              animProgress={animProgress}
              viewOverrides={viewOverrides}
              layoutOverrides={layoutOverrides}
              onUpdateContainerOffset={handleUpdateContainerOffset}
              onUpdateNodeOffset={handleUpdateNodeOffset}
              onResetLayout={handleResetLayout}
              onHover={setHoverTarget}
              onSwitchView={handleSwitchView}
            />
          </ErrorBoundary>

          {/* Top Phase Progress Stepper + High-Impact Condition Verdict Card / Narration (Full-width unobstructed) */}
          <StepNarrationPill
            step={highlightedStep}
            flowMeta={trace?.flow_meta ?? null}
            totalSteps={steps.length}
            phase={phase}
          />

          {/* Independently Draggable & Height-Resizable Floating Panels */}
          <RoleLegendBar
            roleCards={renderedStep?.role_cards ?? []}
            phase={phase}
          />
          <CallStackOverlay
            frames={renderedStep?.frames ?? []}
            diffs={renderedStep?.diffs ?? []}
            phase={phase}
          />

          {/* Bottom-Center Manim Timeline Playback Controls */}
          <PlaybackBar
            steps={steps}
            currentStep={highlightedStepIdx}
            isPlaying={isPlaying}
            speed={speed}
            onTogglePlay={handleTogglePlay}
            onStepForward={handleStepForward}
            onStepBackward={handleStepBackward}
            onSeek={handleSeek}
            onSpeedChange={setSpeed}
          />
        </section>

        {/* Vertical Drag Sash between Canvas and Code Editor */}
        <div
          onPointerDown={handleSplitPointerDown}
          title="左右拖动调节画布区与代码区宽度"
          className="w-2 shrink-0 cursor-col-resize flex items-center justify-center border-x transition-colors hover:bg-sky-400/20 select-none z-30"
          style={{
            borderColor: resizingSplit ? 'var(--manim-blue)' : 'var(--border-subtle)',
            background: resizingSplit ? 'var(--manim-blue-soft)' : 'var(--bg-surface-solid)',
          }}
        >
          <span
            className="w-1 h-10 rounded-full transition-colors"
            style={{ background: resizingSplit ? 'var(--manim-blue)' : 'var(--border-strong)' }}
          />
        </div>

        {/* Right Resizable Code Editor & I/O Panel */}
        <section
          className="h-full shrink-0 min-w-[260px]"
          style={{
            width: presentationMode ? 'min(26%, 360px)' : `${codeWidthPct}%`,
          }}
        >
          <CodePanel
            code={code}
            onChangeCode={(val) => {
              setCode(val);
              if (activePresetId && presets.find((p) => p.id === activePresetId)?.code !== val) {
                setActivePresetId('');
              }
            }}
            stdin={stdin}
            onChangeStdin={setStdin}
            activeLine={highlightedStep?.line ?? null}
            phase={phase}
            condition={renderedStep?.condition ?? null}
            stdout={renderedStep?.stdout ?? trace?.stdout ?? ''}
            error={trace?.error ?? null}
            errorType={trace?.error_type ?? null}
            compileWarnings={trace?.compile_warnings ?? ''}
            theme={theme}
          />
        </section>
      </main>

      {/* Cursor-following Glassmorphic Hover Inspector */}
      <HoverInspector target={hoverTarget} />

      {/* StorySpec //@flow Guide Modal */}
      <FlowSpecModal open={specModalOpen} onClose={() => setSpecModalOpen(false)} />
    </div>
  );
}
