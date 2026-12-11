import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkForUpdates,
  fetchPresets,
  fetchRecentFiles,
  openFileViaDialog,
  openLocalFile,
  removeRecentFile,
  runTrace,
  saveFileViaDialog,
  saveLocalFile,
} from './api/client';
import type {
  ArrayDisplayMode,
  DataStructureKind,
  EditorDocumentState,
  ExecutionPhase,
  HoverInspectTarget,
  Point,
  PresetItem,
  RecentFileItem,
  TraceResponse,
  UpdateCheckResponse,
} from './types/trace';
import type { LayoutOverrides } from './engine/layoutEngine';
import { exportPngSnapshot, exportSvgSnapshot, StageWebMRecorder } from './engine/exportEngine';
import { TopBar } from './components/TopBar';
import { CanvasStage } from './components/CanvasStage';
import { StepNarrationPill } from './components/StepNarrationPill';
import { RoleLegendBar } from './components/RoleLegendBar';
import { CallStackOverlay } from './components/CallStackOverlay';
import { HoverInspector } from './components/HoverInspector';
import { classifyStepMarker, PlaybackBar } from './components/PlaybackBar';
import { CodePanel } from './components/CodePanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FlowSpecModal } from './components/FlowSpecModal';
import { UnsavedChangesModal } from './components/UnsavedChangesModal';
import { UpdateModal } from './components/UpdateModal';

const NEW_CPP_TEMPLATE = `#include <iostream>
#include <vector>
using namespace std;

int main() {
    vector<int> arr = {5, 2, 8, 1, 4};
    for (int i = 0; i < (int)arr.size(); ++i) {
        cout << arr[i] << " ";
    }
    cout << endl;
    return 0;
}
`;

const INITIAL_DOC_STATE: EditorDocumentState = {
  path: null,
  name: 'main.cpp',
  directory: null,
  source: 'untitled',
  encoding: 'utf-8',
  savedContent: '',
};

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
  const [cppStandard, setCppStandard] = useState<'c++17' | 'c++20'>('c++17');

  // Local C++ file editor state + Recent 10 files
  const [docState, setDocState] = useState<EditorDocumentState>(INITIAL_DOC_STATE);
  const [recentFiles, setRecentFiles] = useState<RecentFileItem[]>([]);
  const [isFileBusy, setIsFileBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    actionLabel: string;
    proceed: () => void | Promise<void>;
  } | null>(null);
  const fallbackFileInputRef = useRef<HTMLInputElement | null>(null);

  const isDirty = code !== docState.savedContent;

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
  const [loopPlay, setLoopPlay] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [presentationMode, setPresentationMode] = useState(false);
  const [panelsVisible, setPanelsVisible] = useState(true);
  const [arrayDisplayMode, setArrayDisplayMode] = useState<ArrayDisplayMode>('cards');
  const [specModalOpen, setSpecModalOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateCheckRes, setUpdateCheckRes] = useState<UpdateCheckResponse | null>(null);
  const [breakpoints, setBreakpoints] = useState<Set<number>>(() => new Set());
  const [highlightedVar, setHighlightedVar] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  // Resizable Canvas vs Code horizontal split (% width of right code panel)
  const [codeWidthPct, setCodeWidthPct] = useState<number>(33.33);
  const [resizingSplit, setResizingSplit] = useState(false);
  const [canvasRightBound, setCanvasRightBound] = useState<number>(Math.round(window.innerWidth * 0.65));
  const mainRef = useRef<HTMLElement | null>(null);
  const canvasSectionRef = useRef<HTMLElement | null>(null);
  const splitDragRef = useRef<{ startX: number; origPct: number; totalW: number } | null>(null);

  useEffect(() => {
    const el = canvasSectionRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setCanvasRightBound(Math.round(r.right));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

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

  // Recording state + live timer
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const recorderRef = useRef<StageWebMRecorder | null>(null);

  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const id = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

  // Timers & rAF handles for crisp two-phase choreography
  const phaseTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const autoPlayTimerRef = useRef<number | null>(null);
  const traceReqSeqRef = useRef(0);
  const didInitRef = useRef(false);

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

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const executeTrace = useCallback(
    async (srcCode: string, srcStdin: string, std: 'c++17' | 'c++20' = cppStandard) => {
      const seq = ++traceReqSeqRef.current;
      clearChoreography();
      setIsPlaying(false);
      setIsTracing(true);
      setHoverTarget(null);
      try {
        const res = await runTrace({ code: srcCode, stdin: srcStdin, max_steps: 800, cpp_standard: std });
        if (seq !== traceReqSeqRef.current) return; // stale response
        setTrace(res);
        setTraceSessionId((id) => id + 1);
        // Land gracefully on the first step that shows a live visual entity so users never open onto a blank grid!
        const firstVisualIdx = res.steps.findIndex((s) => s.entities.length > 0);
        const startIdx = firstVisualIdx > 0 && firstVisualIdx <= 4 ? firstVisualIdx : 0;
        setHighlightedStepIdx(startIdx);
        setRenderedStepIdx(startIdx);
        setPhase(startIdx > 0 ? 'canvas_animate' : 'idle');
        setAnimProgress(1);
        setViewOverrides({});
        setLayoutOverrides(EMPTY_LAYOUT_OVERRIDES());
      } catch (err) {
        if (seq !== traceReqSeqRef.current) return;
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
        if (seq === traceReqSeqRef.current) {
          setIsTracing(false);
        }
      }
    },
    [clearChoreography, cppStandard]
  );

  // Load presets & recent 10 files ONCE (StrictMode-safe guard prevents duplicate initial g++/gdb invocations)
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    fetchRecentFiles()
      .then((res) => setRecentFiles(res.files))
      .catch((err) => console.error('Failed to load recent files:', err));

    fetchPresets()
      .then((list) => {
        setPresets(list);
        if (list.length > 0) {
          const first = list[0];
          setActivePresetId(first.id);
          setCode(first.code);
          setStdin(first.stdin);
          setDocState({
            path: null,
            name: `${first.id}.cpp`,
            directory: null,
            source: 'preset',
            encoding: 'utf-8',
            savedContent: first.code,
          });
          void executeTrace(first.code, first.stdin, 'c++17');
        }
      })
      .catch((err) => {
        console.error('Failed to fetch presets:', err);
      });
  }, [executeTrace]);

  // Silent background update check 2.5s after mount (non-intrusive when offline)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      checkForUpdates('auto')
        .then((res) => {
          setUpdateCheckRes(res);
          if (res.ok && res.has_update && res.latest_version) {
            showToast(`发现新版本 v${res.latest_version}，点击右上角更新图标查看`);
          }
        })
        .catch(() => {
          // Stay silent in offline environments
        });
    }, 2500);
    return () => clearTimeout(timer);
  }, [showToast]);

  // Sync browser tab title & warn before closing tab with unsaved edits
  useEffect(() => {
    document.title = `${isDirty ? '● ' : ''}${docState.name} — CppFlow Studio`;
  }, [docState.name, isDirty]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const resetTraceForEditorChange = useCallback(() => {
    clearChoreography();
    setIsPlaying(false);
    setHoverTarget(null);
    setTrace(null);
    setHighlightedStepIdx(0);
    setRenderedStepIdx(0);
    setPhase('idle');
    setAnimProgress(1);
    setBreakpoints(new Set());
    setViewOverrides({});
    setLayoutOverrides(EMPTY_LAYOUT_OVERRIDES());
  }, [clearChoreography]);

  const refreshRecentFiles = useCallback(async () => {
    try {
      const res = await fetchRecentFiles();
      setRecentFiles(res.files);
    } catch {
      // ignore transient error
    }
  }, []);

  const triggerBrowserDownload = useCallback((filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/x-c++src;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.cpp') || filename.includes('.') ? filename : `${filename}.cpp`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const handleSaveFileAs = useCallback(async (): Promise<boolean> => {
    if (isFileBusy) return false;
    setIsFileBusy(true);
    try {
      const res = await saveFileViaDialog({
        content: code,
        suggestedName: docState.name || 'main.cpp',
        initialDir: docState.directory,
      });
      if (res.recent_files) setRecentFiles(res.recent_files);
      if (res.cancelled) return false;
      if (!res.dialog_supported) {
        const fallbackName = docState.name || 'main.cpp';
        triggerBrowserDownload(fallbackName, code);
        setDocState((prev) => ({ ...prev, savedContent: code }));
        showToast(`已下载 ${fallbackName}`);
        return true;
      }
      if (!res.ok || !res.path) {
        showToast(res.error || '保存文件失败');
        return false;
      }
      setDocState({
        path: res.path,
        name: res.name || 'main.cpp',
        directory: res.directory ?? null,
        source: 'file',
        encoding: res.encoding || 'utf-8',
        savedContent: code,
      });
      setActivePresetId('');
      showToast(`已保存至 ${res.name}`);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存文件失败');
      return false;
    } finally {
      setIsFileBusy(false);
    }
  }, [code, docState.directory, docState.name, isFileBusy, showToast, triggerBrowserDownload]);

  const handleSaveFile = useCallback(async (): Promise<boolean> => {
    if (isFileBusy) return false;
    if (!docState.path) {
      return handleSaveFileAs();
    }
    setIsFileBusy(true);
    try {
      const res = await saveLocalFile(docState.path, code);
      if (res.recent_files) setRecentFiles(res.recent_files);
      if (!res.ok) {
        showToast(res.error || '保存文件失败');
        return false;
      }
      setDocState((prev) => ({
        ...prev,
        path: res.path ?? prev.path,
        name: res.name ?? prev.name,
        directory: res.directory ?? prev.directory,
        source: 'file',
        encoding: res.encoding || 'utf-8',
        savedContent: code,
      }));
      showToast(`已保存 ${res.name ?? docState.name}`);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存文件失败');
      return false;
    } finally {
      setIsFileBusy(false);
    }
  }, [code, docState.name, docState.path, handleSaveFileAs, isFileBusy, showToast]);

  const guardUnsavedChanges = useCallback(
    (actionLabel: string, proceed: () => void | Promise<void>) => {
      if (!isDirty) {
        void proceed();
        return;
      }
      setPendingConfirm({ actionLabel, proceed });
    },
    [isDirty]
  );

  const applyOpenedFile = useCallback(
    (params: {
      path: string | null;
      name: string;
      directory: string | null;
      content: string;
      encoding: string;
      source: 'file' | 'untitled';
      recent?: RecentFileItem[];
      toastText?: string;
    }) => {
      resetTraceForEditorChange();
      setActivePresetId('');
      setCode(params.content);
      setStdin('');
      setDocState({
        path: params.path,
        name: params.name,
        directory: params.directory,
        source: params.source,
        encoding: params.encoding || 'utf-8',
        savedContent: params.content,
      });
      if (params.recent) setRecentFiles(params.recent);
      showToast(params.toastText ?? `已打开 ${params.name}（按 Ctrl+Enter 运行）`);
    },
    [resetTraceForEditorChange, showToast]
  );

  const performNewFile = useCallback(() => {
    resetTraceForEditorChange();
    setActivePresetId('');
    setCode(NEW_CPP_TEMPLATE);
    setStdin('');
    setDocState({
      path: null,
      name: 'untitled.cpp',
      directory: docState.directory,
      source: 'untitled',
      encoding: 'utf-8',
      savedContent: NEW_CPP_TEMPLATE,
    });
    showToast('已新建 C++ 文件');
  }, [docState.directory, resetTraceForEditorChange, showToast]);

  const handleNewFile = useCallback(() => {
    guardUnsavedChanges('新建 C++ 文件', performNewFile);
  }, [guardUnsavedChanges, performNewFile]);

  const performOpenFileDialog = useCallback(async () => {
    if (isFileBusy) return;
    setIsFileBusy(true);
    try {
      const res = await openFileViaDialog(docState.directory);
      if (res.recent_files) setRecentFiles(res.recent_files);
      if (res.cancelled) return;
      if (!res.dialog_supported) {
        fallbackFileInputRef.current?.click();
        return;
      }
      if (!res.ok || res.content === null || res.content === undefined || !res.path) {
        showToast(res.error || '打开文件失败');
        return;
      }
      applyOpenedFile({
        path: res.path,
        name: res.name || 'main.cpp',
        directory: res.directory ?? null,
        content: res.content,
        encoding: res.encoding || 'utf-8',
        source: 'file',
        recent: res.recent_files,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '打开文件失败');
    } finally {
      setIsFileBusy(false);
    }
  }, [applyOpenedFile, docState.directory, isFileBusy, showToast]);

  const handleOpenFile = useCallback(() => {
    guardUnsavedChanges('打开本地 C++ 文件', performOpenFileDialog);
  }, [guardUnsavedChanges, performOpenFileDialog]);

  const performOpenRecent = useCallback(
    async (item: RecentFileItem) => {
      if (isFileBusy) return;
      setIsFileBusy(true);
      try {
        const res = await openLocalFile(item.path);
        if (res.recent_files) setRecentFiles(res.recent_files);
        if (!res.ok || res.content === null || res.content === undefined || !res.path) {
          showToast(res.error || `无法打开 ${item.name}`);
          return;
        }
        applyOpenedFile({
          path: res.path,
          name: res.name || item.name,
          directory: res.directory ?? item.directory,
          content: res.content,
          encoding: res.encoding || 'utf-8',
          source: 'file',
          recent: res.recent_files,
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : `无法打开 ${item.name}`);
      } finally {
        setIsFileBusy(false);
      }
    },
    [applyOpenedFile, isFileBusy, showToast]
  );

  const handleOpenRecentFile = useCallback(
    (item: RecentFileItem) => {
      if (docState.path && docState.path.toLowerCase() === item.path.toLowerCase() && !isDirty) {
        showToast(`当前已打开 ${item.name}`);
        return;
      }
      guardUnsavedChanges(`打开 ${item.name}`, () => performOpenRecent(item));
    },
    [docState.path, guardUnsavedChanges, isDirty, performOpenRecent, showToast]
  );

  const handleRemoveRecentFile = useCallback(
    async (path: string) => {
      try {
        const res = await removeRecentFile(path);
        setRecentFiles(res.files);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '移除记录失败');
      }
    },
    [showToast]
  );

  const handleClearRecentFiles = useCallback(async () => {
    try {
      const res = await removeRecentFile();
      setRecentFiles(res.files);
      showToast('已清空最近文件记录');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '清空记录失败');
    }
  }, [showToast]);

  const performReloadFile = useCallback(async () => {
    if (!docState.path || isFileBusy) return;
    setIsFileBusy(true);
    try {
      const res = await openLocalFile(docState.path);
      if (res.recent_files) setRecentFiles(res.recent_files);
      if (!res.ok || res.content === null || res.content === undefined) {
        showToast(res.error || '重新加载文件失败');
        return;
      }
      applyOpenedFile({
        path: res.path ?? docState.path,
        name: res.name ?? docState.name,
        directory: res.directory ?? docState.directory,
        content: res.content,
        encoding: res.encoding || 'utf-8',
        source: 'file',
        recent: res.recent_files,
        toastText: `已从磁盘重新加载 ${res.name ?? docState.name}`,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '重新加载文件失败');
    } finally {
      setIsFileBusy(false);
    }
  }, [applyOpenedFile, docState.directory, docState.name, docState.path, isFileBusy, showToast]);

  const handleReloadFile = useCallback(() => {
    if (!docState.path) return;
    guardUnsavedChanges(`重新加载 ${docState.name}`, performReloadFile);
  }, [docState.name, docState.path, guardUnsavedChanges, performReloadFile]);

  const handleDropLocalFile = useCallback(
    (name: string, content: string) => {
      guardUnsavedChanges(`导入 ${name}`, () => {
        applyOpenedFile({
          path: null,
          name,
          directory: docState.directory,
          content,
          encoding: 'utf-8',
          source: 'untitled',
          toastText: `已导入 ${name}（按 Ctrl+S 可保存到本地）`,
        });
      });
    },
    [applyOpenedFile, docState.directory, guardUnsavedChanges]
  );

  const handleFallbackInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = (await file.text()).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        applyOpenedFile({
          path: null,
          name: file.name,
          directory: null,
          content: text,
          encoding: 'utf-8',
          source: 'untitled',
        });
      } catch {
        showToast('读取所选文件失败');
      }
    },
    [applyOpenedFile, showToast]
  );

  const transitionToStep = useCallback(
    (targetIdx: number, onComplete?: () => void) => {
      const steps = trace?.steps ?? [];
      if (targetIdx < 0 || targetIdx >= steps.length) return;

      clearChoreography();
      setHoverTarget(null);

      // Phase 1: Move code highlight FIRST!
      setHighlightedStepIdx(targetIdx);
      setPhase('code_glide');

      const glideDuration = Math.max(95, Math.round(220 / speed));
      const animDuration = Math.max(220, Math.round(620 / speed));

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

  const handleJumpKeyEvent = useCallback(
    (dir: -1 | 1) => {
      const steps = trace?.steps ?? [];
      if (!steps.length) return;
      setIsPlaying(false);
      for (let i = highlightedStepIdx + dir; i >= 0 && i < steps.length; i += dir) {
        const m = classifyStepMarker(steps[i], i > 0 ? steps[i - 1] : undefined);
        if (m && m.priority >= 2) {
          transitionToStep(i);
          return;
        }
      }
      // Fallback to start or end
      handleSeek(dir > 0 ? steps.length - 1 : 0);
    },
    [handleSeek, highlightedStepIdx, trace?.steps, transitionToStep]
  );

  const phaseFirstSteps = useMemo(() => {
    const map: Record<string, number> = {};
    const steps = trace?.steps ?? [];
    for (let i = 0; i < steps.length; i++) {
      const p = steps[i].phase;
      if (p && map[p] === undefined) {
        map[p] = i;
      }
    }
    return map;
  }, [trace?.steps]);

  const handleJumpToPhase = useCallback(
    (phaseName: string) => {
      const idx = phaseFirstSteps[phaseName];
      if (idx !== undefined) {
        setIsPlaying(false);
        transitionToStep(idx);
      }
    },
    [phaseFirstSteps, transitionToStep]
  );

  const handleTogglePlay = useCallback(() => {
    const steps = trace?.steps ?? [];
    if (!steps.length) return;
    setIsPlaying((prev) => {
      if (!prev && highlightedStepIdx >= steps.length - 1) {
        setHighlightedStepIdx(0);
        setRenderedStepIdx(0);
      }
      return !prev;
    });
  }, [highlightedStepIdx, trace?.steps]);

  // Continuous Auto-Play loop honoring two-phase cadence, breakpoints, and optional looping
  const breakpointsRef = useRef(breakpoints);
  breakpointsRef.current = breakpoints;
  const loopPlayRef = useRef(loopPlay);
  loopPlayRef.current = loopPlay;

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
        if (loopPlayRef.current) {
          autoPlayTimerRef.current = window.setTimeout(() => {
            if (cancelled) return;
            transitionToStep(0, () => {
              if (!cancelled) runNext(0);
            });
          }, 550);
        } else {
          setIsPlaying(false);
        }
        return;
      }
      const nextIdx = curIdx + 1;
      transitionToStep(nextIdx, () => {
        if (cancelled) return;
        const nextLine = steps[nextIdx]?.line;
        if (nextLine && breakpointsRef.current.has(nextLine)) {
          setIsPlaying(false);
          showToast(`已暂停于断点 L${nextLine}`);
          return;
        }
        const pauseMs = Math.max(80, Math.round(200 / speed));
        autoPlayTimerRef.current = window.setTimeout(() => runNext(nextIdx), pauseMs);
      });
    };

    runNext(highlightedStepIdx);
    return () => {
      cancelled = true;
      clearChoreography();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, speed]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inMonaco = Boolean(target?.closest('.monaco-editor'));

      if (e.ctrlKey || e.metaKey) {
        const lower = e.key.toLowerCase();
        if (lower === 's') {
          e.preventDefault();
          if (!inMonaco) {
            if (e.shiftKey) void handleSaveFileAs();
            else void handleSaveFile();
          }
          return;
        }
        if (lower === 'o' && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          if (!inMonaco) handleOpenFile();
          return;
        }
        if (lower === 'n' && e.altKey && !e.shiftKey) {
          e.preventDefault();
          if (!inMonaco) handleNewFile();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (!inMonaco) {
            void executeTrace(code, stdin, cppStandard);
          }
          return;
        }
      }

      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          inMonaco)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) handleJumpKeyEvent(1);
        else handleStepForward();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) handleJumpKeyEvent(-1);
        else handleStepBackward();
      } else if (e.code === 'Home') {
        e.preventDefault();
        handleSeek(0);
      } else if (e.code === 'End') {
        e.preventDefault();
        handleSeek((trace?.steps.length ?? 1) - 1);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setPresentationMode((p) => !p);
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setPanelsVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    code,
    cppStandard,
    executeTrace,
    handleJumpKeyEvent,
    handleNewFile,
    handleOpenFile,
    handleSaveFile,
    handleSaveFileAs,
    handleSeek,
    handleStepBackward,
    handleStepForward,
    handleTogglePlay,
    stdin,
    trace?.steps.length,
  ]);

  const handleSelectPreset = useCallback(
    (preset: PresetItem) => {
      guardUnsavedChanges(`切换预设「${preset.title}」`, () => {
        setActivePresetId(preset.id);
        setCode(preset.code);
        setStdin(preset.stdin);
        setDocState({
          path: null,
          name: `${preset.id}.cpp`,
          directory: docState.directory,
          source: 'preset',
          encoding: 'utf-8',
          savedContent: preset.code,
        });
        setBreakpoints(new Set());
        setArrayDisplayMode('cards');
        void executeTrace(preset.code, preset.stdin, cppStandard);
      });
    },
    [cppStandard, docState.directory, executeTrace, guardUnsavedChanges]
  );

  const handleToggleBreakpoint = useCallback((line: number) => {
    setBreakpoints((prev) => {
      const next = new Set(prev);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    });
  }, []);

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
    showToast('已重新整理画布布局');
  }, [showToast]);

  const handleSwitchView = useCallback(
    (entityId: string, newKind: DataStructureKind) => {
      setViewOverrides((prev) => ({ ...prev, [entityId]: newKind }));
      showToast(`已切换为${newKind === 'graph' ? '图视图' : newKind === 'matrix' ? '矩阵视图' : newKind}`);
    },
    [showToast]
  );

  const handleToggleRecording = useCallback(async () => {
    if (isRecording && recorderRef.current) {
      await recorderRef.current.stop(`cppflow-${activePresetId || 'demo'}.webm`);
      recorderRef.current = null;
      setIsRecording(false);
      showToast('WebM 视频录制已保存');
      return;
    }
    if (!svgRef.current) return;
    try {
      const rec = new StageWebMRecorder(svgRef.current, theme);
      rec.start();
      recorderRef.current = rec;
      setIsRecording(true);
      showToast('开始录制画布动画…');
    } catch (err) {
      console.error('WebM recording failed:', err);
      showToast('录屏初始化失败');
    }
  }, [activePresetId, isRecording, showToast, theme]);

  const handleExportSvg = useCallback(() => {
    if (svgRef.current) {
      exportSvgSnapshot(svgRef.current, theme, `cppflow-${activePresetId || 'frame'}-step${renderedStepIdx + 1}.svg`);
      showToast(`已导出矢量 SVG (Step ${renderedStepIdx + 1})`);
    }
  }, [activePresetId, renderedStepIdx, showToast, theme]);

  const handleExportPng = useCallback(() => {
    if (svgRef.current) {
      void exportPngSnapshot(svgRef.current, theme, `cppflow-${activePresetId || 'frame'}-step${renderedStepIdx + 1}.png`);
      showToast(`已导出高清 PNG (Step ${renderedStepIdx + 1})`);
    }
  }, [activePresetId, renderedStepIdx, showToast, theme]);

  const steps = trace?.steps ?? [];
  const renderedStep = steps[renderedStepIdx] ?? null;
  const highlightedStep = steps[highlightedStepIdx] ?? renderedStep;

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden" style={{ background: 'var(--bg-canvas)' }}>
      {/* Top Bar */}
      {!presentationMode ? (
        <TopBar
          presets={presets}
          activePresetId={activePresetId}
          activeDocumentLabel={
            docState.source === 'file'
              ? `${docState.name}${isDirty ? ' *' : ''}`
              : docState.source === 'untitled'
                ? `${docState.name}${isDirty ? ' *' : ''}`
                : '自定义 C++ 代码'
          }
          onSelectPreset={handleSelectPreset}
          onRun={() => void executeTrace(code, stdin, cppStandard)}
          isTracing={isTracing}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          presentationMode={presentationMode}
          onTogglePresentation={() => setPresentationMode(true)}
          isRecording={isRecording}
          recordingSeconds={recordingSeconds}
          onToggleRecording={() => void handleToggleRecording()}
          onExportSvg={handleExportSvg}
          onExportPng={handleExportPng}
          onOpenSpecGuide={() => setSpecModalOpen(true)}
          onOpenUpdateModal={() => setUpdateModalOpen(true)}
          hasUpdateAvailable={Boolean(updateCheckRes?.ok && updateCheckRes?.has_update)}
          latestVersion={updateCheckRes?.latest_version ?? null}
          hasTrace={steps.length > 0}
        />
      ) : (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2">
          <button
            onClick={() => setPanelsVisible((v) => !v)}
            className="glass-panel px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer shadow-lg hover:border-sky-400/60"
            style={{ color: 'var(--text-secondary)' }}
          >
            {panelsVisible ? '隐藏浮窗 (H)' : '显示浮窗 (H)'}
          </button>
          <button
            onClick={() => setPresentationMode(false)}
            className="glass-panel px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer shadow-lg hover:border-sky-400/60"
            style={{ color: 'var(--text-primary)' }}
          >
            退出演示模式 (F)
          </button>
        </div>
      )}

      {/* Main Resizable Split Workspace */}
      <main
        ref={mainRef}
        className={`flex-1 flex min-h-0 overflow-hidden ${resizingSplit ? 'select-none cursor-col-resize' : ''}`}
      >
        {/* Left Interactive Manim Canvas Stage */}
        <section ref={canvasSectionRef} className="relative h-full flex-1 min-w-[360px] overflow-hidden">
          <ErrorBoundary onReset={handleResetLayout}>
            <CanvasStage
              svgRef={svgRef}
              step={renderedStep}
              flowMeta={trace?.flow_meta ?? null}
              traceSessionId={traceSessionId}
              phase={phase}
              animProgress={animProgress}
              viewOverrides={viewOverrides}
              layoutOverrides={layoutOverrides}
              arrayDisplayMode={arrayDisplayMode}
              onToggleArrayMode={() => setArrayDisplayMode((m) => (m === 'cards' ? 'bars' : 'cards'))}
              highlightedVar={highlightedVar}
              panelsVisible={panelsVisible}
              onTogglePanelsVisible={() => setPanelsVisible((v) => !v)}
              onQuickStartPlay={handleTogglePlay}
              onUpdateContainerOffset={handleUpdateContainerOffset}
              onUpdateNodeOffset={handleUpdateNodeOffset}
              onResetLayout={handleResetLayout}
              onHover={setHoverTarget}
              onSwitchView={handleSwitchView}
            />
          </ErrorBoundary>

          {/* Top Interactive Phase Stepper + Condition Verdict / Narration */}
          <StepNarrationPill
            step={highlightedStep}
            flowMeta={trace?.flow_meta ?? null}
            totalSteps={steps.length}
            phase={phase}
            phaseFirstSteps={phaseFirstSteps}
            onJumpToPhase={handleJumpToPhase}
          />

          {/* Independently Draggable & Height-Resizable Floating Panels */}
          {panelsVisible && (
            <>
              <RoleLegendBar
                roleCards={renderedStep?.role_cards ?? []}
                phase={phase}
                highlightedVar={highlightedVar}
                onHighlightVar={setHighlightedVar}
              />
              <CallStackOverlay
                frames={renderedStep?.frames ?? []}
                diffs={renderedStep?.diffs ?? []}
                phase={phase}
              />
            </>
          )}

          {/* Subtle Floating Studio Toast */}
          {toastMsg && (
            <div
              key={toastMsg}
              className="fixed bottom-24 left-1/3 z-50 glass-panel rounded-full px-4 py-1.5 text-xs font-semibold border pointer-events-none animate-toast-in"
              style={{
                borderColor: 'var(--manim-blue)',
                color: 'var(--text-primary)',
                background: 'var(--bg-elevated)',
              }}
            >
              {toastMsg}
            </div>
          )}

          {/* Bottom-Center Manim Timeline Playback Controls */}
          <PlaybackBar
            steps={steps}
            currentStep={highlightedStepIdx}
            isPlaying={isPlaying}
            loopPlay={loopPlay}
            speed={speed}
            truncated={trace?.truncated}
            onTogglePlay={handleTogglePlay}
            onToggleLoop={() => setLoopPlay((l) => !l)}
            onStepForward={handleStepForward}
            onStepBackward={handleStepBackward}
            onJumpKeyEvent={handleJumpKeyEvent}
            onSeek={handleSeek}
            onSpeedChange={setSpeed}
          />
        </section>

        {/* Vertical Drag Sash */}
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
            document={docState}
            isDirty={isDirty}
            isFileBusy={isFileBusy}
            recentFiles={recentFiles}
            onNewFile={handleNewFile}
            onOpenFile={handleOpenFile}
            onOpenRecentFile={handleOpenRecentFile}
            onRemoveRecentFile={(path) => void handleRemoveRecentFile(path)}
            onClearRecentFiles={() => void handleClearRecentFiles()}
            onRefreshRecentFiles={() => void refreshRecentFiles()}
            onSaveFile={() => void handleSaveFile()}
            onSaveFileAs={() => void handleSaveFileAs()}
            onReloadFile={handleReloadFile}
            onDropLocalFile={handleDropLocalFile}
            code={code}
            onChangeCode={(val) => {
              setCode(val);
              if (activePresetId && presets.find((p) => p.id === activePresetId)?.code !== val) {
                setActivePresetId('');
              }
            }}
            stdin={stdin}
            onChangeStdin={setStdin}
            cppStandard={cppStandard}
            onChangeCppStandard={(std) => {
              setCppStandard(std);
              showToast(`已切换编译标准至 ${std.toUpperCase()}`);
            }}
            onRun={() => void executeTrace(code, stdin, cppStandard)}
            breakpoints={breakpoints}
            onToggleBreakpoint={handleToggleBreakpoint}
            onClearBreakpoints={() => {
              setBreakpoints(new Set());
              showToast('已清除所有断点');
            }}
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
      <HoverInspector target={hoverTarget} canvasRightBound={canvasRightBound} />

      {/* StorySpec //@flow Guide Modal */}
      <FlowSpecModal open={specModalOpen} onClose={() => setSpecModalOpen(false)} />

      {/* Dual-source (Gitee / GitHub) Software Update Modal */}
      <UpdateModal
        open={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        initialCheck={updateCheckRes}
        onUpdateCheckResult={setUpdateCheckRes}
        hasUnsavedCode={isDirty}
        onSaveBeforeRestart={handleSaveFile}
      />

      {/* Unsaved Changes Guard Modal */}
      <UnsavedChangesModal
        open={pendingConfirm !== null}
        fileName={docState.name}
        actionLabel={pendingConfirm?.actionLabel ?? ''}
        onSaveAndContinue={() => {
          const pending = pendingConfirm;
          setPendingConfirm(null);
          if (!pending) return;
          void (async () => {
            const saved = await handleSaveFile();
            if (saved) {
              await pending.proceed();
            }
          })();
        }}
        onDiscardAndContinue={() => {
          const pending = pendingConfirm;
          setPendingConfirm(null);
          if (pending) {
            void pending.proceed();
          }
        }}
        onCancel={() => setPendingConfirm(null)}
      />

      {/* Browser File Picker Fallback Input (used only when native OS dialog is unavailable) */}
      <input
        ref={fallbackFileInputRef}
        type="file"
        accept=".cpp,.cc,.cxx,.c,.h,.hpp,.txt"
        className="hidden"
        onChange={(e) => void handleFallbackInputChange(e)}
      />
    </div>
  );
}
