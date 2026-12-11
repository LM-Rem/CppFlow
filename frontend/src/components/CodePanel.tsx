import React, { useEffect, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';
import { Terminal, Keyboard, AlertTriangle, CheckCircle2, Code2 } from 'lucide-react';
import type { ExecutionPhase, FlowConditionResult } from '../types/trace';

interface CodePanelProps {
  code: string;
  onChangeCode: (value: string) => void;
  stdin: string;
  onChangeStdin: (value: string) => void;
  activeLine: number | null;
  phase: ExecutionPhase;
  condition?: FlowConditionResult | null;
  stdout: string;
  error: string | null;
  errorType: string | null;
  compileWarnings: string;
  theme: 'dark' | 'light';
}

export const CodePanel: React.FC<CodePanelProps> = ({
  code,
  onChangeCode,
  stdin,
  onChangeStdin,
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
  const decorationsRef = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<'stdout' | 'stdin' | 'diag'>('stdout');
  const [drawerHeight, setDrawerHeight] = useState<number>(176);
  const [resizingDrawer, setResizingDrawer] = useState(false);
  const drawerDragRef = useRef<{ startY: number; origH: number; maxH: number } | null>(null);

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
    decorationsRef.current = editor.createDecorationsCollection([]);
  };

  // Sync active line highlight with the Two-Phase animation rhythm!
  // Phase 1 (code_glide): Manim Blue line highlight glides cleanly to target line
  // Phase 2 (canvas_animate): Manim Gold pulse while canvas animates that line's effect
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const coll = decorationsRef.current;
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
        className="h-10 px-3.5 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
          <Code2 className="w-3.5 h-3.5" style={{ color: 'var(--manim-blue)' }} />
          <span className="font-mono-code">main.cpp</span>
          <span
            className="text-[10px] px-1.5 py-0.5 rounded-md font-mono-code"
            style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
          >
            C++17 · g++
          </span>
        </div>

        {activeLine && (
          <div
            className="text-[11px] font-mono-code font-semibold px-2 py-0.5 rounded-full transition-colors"
            style={{
              background: phase === 'canvas_animate' ? 'var(--manim-gold-soft)' : 'var(--manim-blue-soft)',
              color: phase === 'canvas_animate' ? 'var(--manim-gold)' : 'var(--manim-blue)',
            }}
          >
            {phase === 'code_glide' ? `→ 跳转至 L${activeLine}` : `● 执行 L${activeLine}`}
          </div>
        )}
      </div>

      {/* Monaco Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          defaultLanguage="cpp"
          value={code}
          onChange={(v) => onChangeCode(v ?? '')}
          onMount={handleMount}
          theme={theme === 'dark' ? 'vs-dark' : 'vs'}
          options={{
            fontFamily: "'JetBrains Mono', Consolas, monospace",
            fontSize: 12.5,
            lineHeight: 21,
            lineNumbersMinChars: 3,
            wordWrap: 'on',
            minimap: { enabled: false },
            glyphMargin: true,
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            renderLineHighlight: 'none',
            padding: { top: 12, bottom: 12 },
            tabSize: 4,
            automaticLayout: true,
            overviewRulerBorder: false,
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
          className="h-9 px-2.5 flex items-center gap-1 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface-solid)' }}
        >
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
              placeholder="在此预先填写 cin 测试输入（每行对应一次输入），点击「运行并生成动画」生效…"
              className="w-full h-full resize-none bg-transparent outline-none text-xs font-mono-code leading-relaxed"
              style={{ color: 'var(--text-primary)' }}
            />
          )}

          {activeTab === 'diag' && (
            <pre
              className="m-0 text-xs font-mono-code whitespace-pre-wrap leading-relaxed"
              style={{ color: error ? 'var(--manim-rose)' : 'var(--text-secondary)' }}
            >
              {error
                ? `[${errorType ?? 'error'}]\n${error}`
                : compileWarnings || '✓ 编译通过，无警告与错误。提示：可用 //@viz graph 或 //@viz matrix 手动指定二维容器视图。'}
            </pre>
          )}
        </div>
      </div>
    </aside>
  );
};
