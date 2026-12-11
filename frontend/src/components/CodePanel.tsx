import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../monacoSetup';
import Editor, { type BeforeMount, type OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';
import {
  Terminal,
  Keyboard,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  CircleDot,
  Minus,
  Plus,
  Copy,
  Check,
} from 'lucide-react';
import type { ExecutionPhase, FlowConditionResult } from '../types/trace';

interface CodePanelProps {
  code: string;
  onChangeCode: (value: string) => void;
  stdin: string;
  onChangeStdin: (value: string) => void;
  cppStandard: 'c++17' | 'c++20';
  onChangeCppStandard: (std: 'c++17' | 'c++20') => void;
  onRun: () => void;
  breakpoints: Set<number>;
  onToggleBreakpoint: (line: number) => void;
  onClearBreakpoints: () => void;
  activeLine: number | null;
  phase: ExecutionPhase;
  condition?: FlowConditionResult | null;
  stdout: string;
  error: string | null;
  errorType: string | null;
  compileWarnings: string;
  theme: 'dark' | 'light';
}

interface ParsedDiagnostic {
  line: number;
  col: number;
  severity: 'error' | 'warning';
  message: string;
  raw: string;
}

function parseCompilerDiagnostics(text: string | null): ParsedDiagnostic[] {
  if (!text) return [];
  const results: ParsedDiagnostic[] = [];
  const lines = text.split('\n');
  for (const raw of lines) {
    const m = raw.match(/main\.cpp:(\d+):(\d+):\s*(error|warning):\s*(.+)/i);
    if (m) {
      results.push({
        line: Number(m[1]),
        col: Number(m[2]),
        severity: m[3].toLowerCase() === 'warning' ? 'warning' : 'error',
        message: m[4].trim(),
        raw,
      });
    }
  }
  return results;
}

const defineStudioThemes: BeforeMount = (monaco) => {
  monaco.editor.defineTheme('cppflow-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
      { token: 'keyword', foreground: '38bdf8', fontStyle: 'bold' },
      { token: 'type', foreground: 'a78bfa' },
      { token: 'number', foreground: 'fbbf24' },
      { token: 'string', foreground: '34d399' },
      { token: 'delimiter', foreground: '94a3b8' },
      { token: 'operator', foreground: '22d3ee' },
      { token: 'identifier', foreground: 'e2e8f0' },
    ],
    colors: {
      'editor.background': '#0a101d',
      'editor.foreground': '#e2e8f0',
      'editorLineNumber.foreground': '#475569',
      'editorLineNumber.activeForeground': '#38bdf8',
      'editorGutter.background': '#0a101d',
      'editor.selectionBackground': '#1e3a5f',
      'editor.inactiveSelectionBackground': '#17253d',
      'editorCursor.foreground': '#38bdf8',
      'editorIndentGuide.background1': '#1e293b',
      'editorIndentGuide.activeBackground1': '#334155',
      'scrollbarSlider.background': '#33415566',
      'scrollbarSlider.hoverBackground': '#475569aa',
    },
  });

  monaco.editor.defineTheme('cppflow-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '8b95a5', fontStyle: 'italic' },
      { token: 'keyword', foreground: '0284c7', fontStyle: 'bold' },
      { token: 'type', foreground: '7c3aed' },
      { token: 'number', foreground: 'd97706' },
      { token: 'string', foreground: '059669' },
      { token: 'operator', foreground: '0891b2' },
    ],
    colors: {
      'editor.background': '#fcfbf8',
      'editor.foreground': '#141926',
      'editorLineNumber.foreground': '#94a3b8',
      'editorLineNumber.activeForeground': '#0284c7',
      'editorGutter.background': '#fcfbf8',
      'editor.selectionBackground': '#bae6fd88',
      'editorCursor.foreground': '#0284c7',
      'editorIndentGuide.background1': '#e2e8f0',
    },
  });
};

export const CodePanel: React.FC<CodePanelProps> = ({
  code,
  onChangeCode,
  stdin,
  onChangeStdin,
  cppStandard,
  onChangeCppStandard,
  onRun,
  breakpoints,
  onToggleBreakpoint,
  onClearBreakpoints,
  activeLine,
  phase,
  condition,
  stdout,
  error,
  errorType,
  compileWarnings,
  theme,
}) => {
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof import('monaco-editor') | null>(null);
  const activeDecoRef = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);
  const bpDecoRef = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);
  const flowDimDecoRef = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  const onToggleBpRef = useRef(onToggleBreakpoint);
  onToggleBpRef.current = onToggleBreakpoint;

  const asideRef = useRef<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<'stdout' | 'stdin' | 'diag'>('stdout');
  const [drawerHeight, setDrawerHeight] = useState<number>(172);
  const [resizingDrawer, setResizingDrawer] = useState(false);
  const [dimFlowComments, setDimFlowComments] = useState(true);
  const [fontSize, setFontSize] = useState(12.5);
  const [copiedCode, setCopiedCode] = useState(false);
  const drawerDragRef = useRef<{ startY: number; origH: number; maxH: number } | null>(null);

  const parsedDiags = useMemo(() => parseCompilerDiagnostics(error), [error]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = drawerDragRef.current;
      if (!d) return;
      const nextH = Math.max(92, Math.min(d.maxH, d.origH - (e.clientY - d.startY)));
      setDrawerHeight(nextH);
    };
    const onUp = () => {
      if (drawerDragRef.current) {
        drawerDragRef.current = null;
        setResizingDrawer(false);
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

  const handleDrawerResizeDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const totalH = asideRef.current?.getBoundingClientRect().height ?? 720;
    drawerDragRef.current = {
      startY: e.clientY,
      origH: drawerHeight,
      maxH: Math.max(220, Math.round(totalH * 0.65)),
    };
    setResizingDrawer(true);
  };

  useEffect(() => {
    if (error) setActiveTab('diag');
  }, [error]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    activeDecoRef.current = editor.createDecorationsCollection([]);
    bpDecoRef.current = editor.createDecorationsCollection([]);
    flowDimDecoRef.current = editor.createDecorationsCollection([]);

    // Ctrl+Enter / Cmd+Enter runs trace directly from Monaco!
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current();
    });

    // Click glyph margin to toggle breakpoints
    editor.onMouseDown((e) => {
      if (e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN && e.target.position) {
        onToggleBpRef.current(e.target.position.lineNumber);
      }
    });
  };

  // Sync active line highlight with Two-Phase animation rhythm
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const coll = activeDecoRef.current;
    if (!editor || !monaco || !coll) return;

    if (!activeLine || activeLine < 1) {
      coll.set([]);
      return;
    }

    const lineClass =
      phase === 'canvas_animate' ? 'cppflow-active-line-animate' : 'cppflow-active-line-glide';
    const glyphClass =
      phase === 'canvas_animate'
        ? 'cppflow-gutter-arrow cppflow-gutter-arrow-anim'
        : 'cppflow-gutter-arrow';

    const verdictClass =
      phase === 'canvas_animate' && condition
        ? condition.result
          ? 'cppflow-verdict-true-after'
          : 'cppflow-verdict-false-after'
        : undefined;

    coll.set([
      {
        range: new monaco.Range(activeLine, 1, activeLine, 1),
        options: {
          isWholeLine: true,
          className: lineClass,
          glyphMarginClassName: glyphClass,
          afterContentClassName: verdictClass,
        },
      },
    ]);

    editor.revealLineInCenterIfOutsideViewport(activeLine, monaco.editor.ScrollType.Smooth);
  }, [activeLine, condition, phase]);

  // Sync breakpoint gutter dots
  useEffect(() => {
    const monaco = monacoRef.current;
    const coll = bpDecoRef.current;
    if (!monaco || !coll) return;

    const decos: MonacoEditor.IModelDeltaDecoration[] = [];
    breakpoints.forEach((ln) => {
      if (ln === activeLine) return; // active execution arrow takes precedence on the active line
      decos.push({
        range: new monaco.Range(ln, 1, ln, 1),
        options: {
          isWholeLine: true,
          className: 'cppflow-breakpoint-line',
          glyphMarginClassName: 'cppflow-breakpoint-glyph',
          glyphMarginHoverMessage: { value: `断点 L${ln}（点击取消）` },
        },
      });
    });
    coll.set(decos);
  }, [breakpoints, activeLine]);

  // Softly dim //@flow annotation lines when Focus C++ mode is active
  useEffect(() => {
    const monaco = monacoRef.current;
    const coll = flowDimDecoRef.current;
    if (!monaco || !coll) return;

    if (!dimFlowComments) {
      coll.set([]);
      return;
    }
    const lines = code.split('\n');
    const decos: MonacoEditor.IModelDeltaDecoration[] = [];
    lines.forEach((ln, idx) => {
      if (/^\s*\/\/\s*@flow\b/.test(ln)) {
        decos.push({
          range: new monaco.Range(idx + 1, 1, idx + 1, ln.length + 1),
          options: { inlineClassName: 'cppflow-flow-comment-dim' },
        });
      }
    });
    coll.set(decos);
  }, [code, dimFlowComments]);

  // Set real Monaco squiggle markers on compiler errors
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = editor.getModel();
    if (!model) return;
    const markers = parsedDiags.map((d) => ({
      severity: d.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
      startLineNumber: d.line,
      startColumn: d.col,
      endLineNumber: d.line,
      endColumn: Math.max(d.col + 4, model.getLineMaxColumn(Math.min(d.line, model.getLineCount()))),
      message: d.message,
    }));
    monaco.editor.setModelMarkers(model, 'cppflow-gpp', markers);
  }, [parsedDiags]);

  const jumpToLine = (line: number, col = 1) => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    editor.revealLineInCenter(line, monaco.editor.ScrollType.Smooth);
    editor.setPosition({ lineNumber: line, column: col });
    editor.focus();
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <aside
      ref={asideRef}
      className="h-full flex flex-col min-w-0"
      style={{
        background: 'var(--bg-surface-solid)',
      }}
    >
      {/* Code Panel Header */}
      <div
        className="h-10 px-3 flex items-center justify-between gap-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
          <Code2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--manim-blue)' }} />
          <span className="font-mono-code truncate">main.cpp</span>
          <button
            onClick={() => onChangeCppStandard(cppStandard === 'c++17' ? 'c++20' : 'c++17')}
            title="点击切换 C++17 / C++20 编译标准"
            className="text-[10px] px-1.5 py-0.5 rounded-md font-mono-code cursor-pointer transition-colors border hover:border-sky-400/50 shrink-0"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {cppStandard.toUpperCase()}
          </button>

          {breakpoints.size > 0 && (
            <button
              onClick={onClearBreakpoints}
              title={`已设 ${breakpoints.size} 个断点，点击全部清除（点击行号左侧可增删断点）`}
              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md font-mono-code cursor-pointer shrink-0"
              style={{ background: 'var(--manim-rose-soft)', color: 'var(--manim-rose)' }}
            >
              <CircleDot className="w-2.5 h-2.5" />
              <span>{breakpoints.size}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Toggle dim //@flow annotations */}
          <button
            onClick={() => setDimFlowComments((v) => !v)}
            title={dimFlowComments ? '恢复高亮 //@flow 注释' : '柔化 //@flow 注释（聚焦纯 C++ 算法代码）'}
            className="p-1 rounded-md btn-ghost-surface transition-colors cursor-pointer"
            style={{ color: dimFlowComments ? 'var(--manim-blue)' : 'var(--text-muted)' }}
          >
            {dimFlowComments ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>

          {/* Font size A- / A+ */}
          <button
            onClick={() => setFontSize((s) => Math.max(10.5, Number((s - 1).toFixed(1))))}
            title="缩小代码字号"
            className="p-1 rounded-md btn-ghost-surface transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            onClick={() => setFontSize((s) => Math.min(18, Number((s + 1).toFixed(1))))}
            title="放大代码字号"
            className="p-1 rounded-md btn-ghost-surface transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <Plus className="w-3 h-3" />
          </button>

          {/* Copy code */}
          <button
            onClick={() => void handleCopyCode()}
            title="复制全部 C++ 代码"
            className="p-1 rounded-md btn-ghost-surface transition-colors cursor-pointer"
            style={{ color: copiedCode ? 'var(--manim-emerald)' : 'var(--text-muted)' }}
          >
            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {activeLine && (
            <div
              className="text-[10.5px] font-mono-code font-semibold px-2 py-0.5 rounded-full transition-colors ml-0.5"
              style={{
                background: phase === 'canvas_animate' ? 'var(--manim-gold-soft)' : 'var(--manim-blue-soft)',
                color: phase === 'canvas_animate' ? 'var(--manim-gold)' : 'var(--manim-blue)',
              }}
            >
              {phase === 'code_glide' ? `→ L${activeLine}` : `● L${activeLine}`}
            </div>
          )}
        </div>
      </div>

      {/* Monaco Editor with Studio Custom Theme */}
      <div className="flex-1 min-h-0" style={{ background: 'var(--bg-code)' }}>
        <Editor
          height="100%"
          defaultLanguage="cpp"
          value={code}
          onChange={(v) => onChangeCode(v ?? '')}
          beforeMount={defineStudioThemes}
          onMount={handleMount}
          theme={theme === 'dark' ? 'cppflow-dark' : 'cppflow-light'}
          options={{
            fontFamily: "'JetBrains Mono', Consolas, monospace",
            fontSize,
            lineHeight: Math.round(fontSize * 1.66),
            lineNumbersMinChars: 3,
            wordWrap: 'on',
            minimap: { enabled: false },
            glyphMargin: true,
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            renderLineHighlight: 'none',
            padding: { top: 10, bottom: 12 },
            tabSize: 4,
            automaticLayout: true,
            overviewRulerBorder: false,
            fontLigatures: true,
          }}
        />
      </div>

      {/* Horizontal Drag Sash between Code Editor and I/O Drawer */}
      <div
        onPointerDown={handleDrawerResizeDown}
        title="上下拖动调节代码区与输入输出区高度"
        className="h-2 shrink-0 cursor-row-resize flex items-center justify-center border-t transition-colors hover:bg-sky-400/20 select-none"
        style={{
          borderColor: resizingDrawer ? 'var(--manim-blue)' : 'var(--border-subtle)',
          background: resizingDrawer ? 'var(--manim-blue-soft)' : 'var(--bg-surface-solid)',
        }}
      >
        <span
          className="w-10 h-1 rounded-full transition-colors"
          style={{ background: resizingDrawer ? 'var(--manim-blue)' : 'var(--border-strong)' }}
        />
      </div>

      {/* Bottom Resizable I/O & Diagnostics Drawer */}
      <div
        className="shrink-0 flex flex-col"
        style={{
          height: drawerHeight,
          background: 'var(--bg-canvas)',
        }}
      >
        <div
          className="h-9 px-2.5 flex items-center justify-between border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface-solid)' }}
        >
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab('stdout')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
              style={{
                background: activeTab === 'stdout' ? 'var(--manim-blue-soft)' : 'transparent',
                color: activeTab === 'stdout' ? 'var(--manim-blue)' : 'var(--text-secondary)',
              }}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>输出 stdout</span>
              {stdout.trim() && (
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--manim-emerald)' }} />
              )}
            </button>

            <button
              onClick={() => setActiveTab('stdin')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
              style={{
                background: activeTab === 'stdin' ? 'var(--manim-violet-soft)' : 'transparent',
                color: activeTab === 'stdin' ? 'var(--manim-violet)' : 'var(--text-secondary)',
              }}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>输入 stdin</span>
            </button>

            <button
              onClick={() => setActiveTab('diag')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
              style={{
                background: activeTab === 'diag' ? (error ? 'var(--manim-rose-soft)' : 'var(--manim-emerald-soft)') : 'transparent',
                color: error ? 'var(--manim-rose)' : activeTab === 'diag' ? 'var(--manim-emerald)' : 'var(--text-secondary)',
              }}
            >
              {error ? <AlertTriangle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{error ? '编译/运行错误' : '诊断信息'}</span>
            </button>
          </div>

          <span className="text-[10px] font-mono-code hidden xl:inline" style={{ color: 'var(--text-muted)' }}>
            Ctrl+Enter 运行 · 点击行号左槽设断点
          </span>
        </div>

        <div className="flex-1 overflow-auto p-3">
          {activeTab === 'stdout' && (
            <pre
              className="m-0 text-xs font-mono-code whitespace-pre-wrap leading-relaxed"
              style={{ color: stdout ? 'var(--manim-emerald)' : 'var(--text-muted)' }}
            >
              {stdout || '（执行到 cout / printf 行时，输出会实时显示在这里）'}
            </pre>
          )}

          {activeTab === 'stdin' && (
            <textarea
              value={stdin}
              onChange={(e) => onChangeStdin(e.target.value)}
              placeholder="在此预先填写 cin 测试输入（每行对应一次输入），按 Ctrl+Enter 或点击「运行并生成动画」生效…"
              className="w-full h-full resize-none bg-transparent outline-none text-xs font-mono-code leading-relaxed"
              style={{ color: 'var(--text-primary)' }}
            />
          )}

          {activeTab === 'diag' && (
            <div className="space-y-2">
              {parsedDiags.length > 0 && (
                <div className="space-y-1">
                  {parsedDiags.map((d, idx) => (
                    <button
                      key={idx}
                      onClick={() => jumpToLine(d.line, d.col)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono-code border flex items-start gap-2 cursor-pointer transition-colors hover:border-rose-400/60"
                      style={{
                        background: d.severity === 'warning' ? 'var(--manim-gold-soft)' : 'var(--manim-rose-soft)',
                        borderColor: 'var(--border-subtle)',
                        color: d.severity === 'warning' ? 'var(--manim-gold)' : 'var(--manim-rose)',
                      }}
                    >
                      <span className="font-bold shrink-0">L{d.line}:{d.col}</span>
                      <span className="break-all">{d.message}</span>
                    </button>
                  ))}
                </div>
              )}
              <pre
                className="m-0 text-xs font-mono-code whitespace-pre-wrap leading-relaxed"
                style={{ color: error ? 'var(--manim-rose)' : 'var(--text-secondary)' }}
              >
                {error
                  ? `[${errorType ?? 'error'}]\n${error}`
                  : compileWarnings || '✓ 编译通过，无警告与错误。提示：点击行号左侧槽位可设置断点，播放到断点时自动暂停。'}
              </pre>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
