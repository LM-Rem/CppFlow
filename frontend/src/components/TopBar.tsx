import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Play,
  Sun,
  Moon,
  Download,
  Video,
  Square,
  Maximize,
  Minimize,
  ChevronDown,
  Loader2,
  Image as ImageIcon,
  FileCode2,
  BookOpen,
  Search,
  Keyboard,
  ArrowUpCircle,
} from 'lucide-react';
import type { PresetItem } from '../types/trace';

interface TopBarProps {
  presets: PresetItem[];
  activePresetId: string;
  activeDocumentLabel?: string;
  onSelectPreset: (preset: PresetItem) => void;
  onRun: () => void;
  isTracing: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  presentationMode: boolean;
  onTogglePresentation: () => void;
  isRecording: boolean;
  recordingSeconds: number;
  onToggleRecording: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
  onOpenSpecGuide: () => void;
  onOpenUpdateModal: () => void;
  hasUpdateAvailable?: boolean;
  latestVersion?: string | null;
  hasTrace: boolean;
}

const SHORTCUTS = [
  { keys: 'Ctrl + O', label: '打开本地 .cpp 文件' },
  { keys: 'Ctrl + S', label: '保存当前 C++ 文件' },
  { keys: 'Ctrl + Shift + S', label: '另存为 .cpp 文件' },
  { keys: 'Ctrl + Alt + N', label: '新建 C++ 文件' },
  { keys: 'Ctrl + Enter', label: '编译运行并生成动画' },
  { keys: 'Space', label: '播放 / 暂停动画' },
  { keys: '← / →', label: '后退 / 前进一步' },
  { keys: 'Shift + ←/→', label: '跳转上一 / 下一关键事件' },
  { keys: 'Home / End', label: '跳至起点 / 末尾' },
  { keys: 'F', label: '全屏讲课模式' },
  { keys: 'H', label: '显示 / 隐藏左侧浮窗' },
];

function formatRecTime(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const TopBar: React.FC<TopBarProps> = ({
  presets,
  activePresetId,
  activeDocumentLabel,
  onSelectPreset,
  onRun,
  isTracing,
  theme,
  onToggleTheme,
  presentationMode,
  onTogglePresentation,
  isRecording,
  recordingSeconds,
  onToggleRecording,
  onExportSvg,
  onExportPng,
  onOpenSpecGuide,
  onOpenUpdateModal,
  hasUpdateAvailable = false,
  latestVersion,
  hasTrace,
}) => {
  const [presetOpen, setPresetOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [selectedCat, setSelectedCat] = useState<string>('全部');
  const [searchQuery, setSearchQuery] = useState('');

  const presetRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const shortcutsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (presetRef.current && !presetRef.current.contains(e.target as Node)) setPresetOpen(false);
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false);
      if (shortcutsRef.current && !shortcutsRef.current.contains(e.target as Node)) setShortcutsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(['全部']);
    presets.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [presets]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return presets.filter((p) => {
      if (selectedCat !== '全部' && p.category !== selectedCat) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [presets, searchQuery, selectedCat]);

  const activePreset = presets.find((p) => p.id === activePresetId);

  return (
    <header
      className="h-14 px-4 flex items-center justify-between border-b shrink-0 z-30"
      style={{
        background: 'var(--bg-surface-solid)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Brand + Categorized Preset Gallery Picker */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Bespoke CppFlow SVG Brand Mark */}
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shadow-md border"
            style={{
              background: 'linear-gradient(135deg, rgba(56,189,248,0.18), rgba(167,139,250,0.22))',
              borderColor: 'var(--border-strong)',
            }}
          >
            <svg viewBox="0 0 28 28" className="w-5 h-5" aria-hidden="true">
              <defs>
                <linearGradient id="cppflow-brand-g" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--manim-blue)" />
                  <stop offset="100%" stopColor="var(--manim-violet)" />
                </linearGradient>
              </defs>
              <path
                d="M5 19 Q14 4 23 11.5"
                fill="none"
                stroke="url(#cppflow-brand-g)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="5.5" cy="19" r="3" fill="var(--manim-blue)" />
              <circle cx="14.5" cy="10" r="2.7" fill="var(--manim-gold)" />
              <circle cx="22.5" cy="11.5" r="3" fill="var(--manim-emerald)" />
            </svg>
          </div>
          <div className="leading-none">
            <div className="text-sm font-extrabold tracking-tight flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <span>CppFlow</span>
              <span
                className="text-[9.5px] font-mono-code font-bold px-1.5 py-0.5 rounded-md hidden sm:inline"
                style={{ background: 'var(--manim-blue-soft)', color: 'var(--manim-blue)' }}
              >
                Studio
              </span>
            </div>
            <div className="text-[10px] font-medium tracking-wide mt-0.5" style={{ color: 'var(--text-muted)' }}>
              C++ 算法流动可视化
            </div>
          </div>
        </div>

        <div className="w-px h-6 mx-0.5 hidden sm:block" style={{ background: 'var(--border-subtle)' }} />

        {/* Categorized Preset Selector Dropdown */}
        <div className="relative" ref={presetRef}>
          <button
            onClick={() => setPresetOpen((o) => !o)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer hover:border-sky-400/50"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: presetOpen ? 'var(--manim-blue)' : 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold"
              style={{ background: 'var(--manim-blue-soft)', color: 'var(--manim-blue)' }}
            >
              预设案例 ({presets.length})
            </span>
            <span className="max-w-[200px] truncate">
              {activePreset?.title ?? activeDocumentLabel ?? '自定义 C++ 代码'}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform ${presetOpen ? 'rotate-180' : ''}`} />
          </button>

          {presetOpen && (
            <div
              className="absolute left-0 mt-2 w-[430px] max-w-[90vw] max-h-[76vh] flex flex-col glass-panel rounded-2xl shadow-2xl border z-50 overflow-hidden"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }}
            >
              {/* Search & Category Filter Header */}
              <div className="p-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <div
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索算法（如：快排、Dijkstra、滑动窗口、哈夫曼…）"
                    className="w-full bg-transparent outline-none text-xs"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {categories.map((cat) => {
                    const active = selectedCat === cat;
                    return (
                      <button
                        key={cat}
                        onClick={() => setSelectedCat(cat)}
                        className="px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition-colors cursor-pointer"
                        style={{
                          background: active ? 'var(--manim-blue-soft)' : 'transparent',
                          color: active ? 'var(--manim-blue)' : 'var(--text-secondary)',
                          border: active ? '1px solid var(--manim-blue)' : '1px solid transparent',
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Preset Cards */}
              <div className="overflow-y-auto p-2 space-y-1">
                {filteredPresets.map((p) => {
                  const selected = p.id === activePresetId;
                  return (
                    <button
                      key={p.id}
                      onClick={() => {
                        onSelectPreset(p);
                        setPresetOpen(false);
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl transition-all cursor-pointer border btn-ghost-surface"
                      style={{
                        background: selected ? 'var(--manim-blue-soft)' : undefined,
                        borderColor: selected ? 'var(--manim-blue)' : 'transparent',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {p.title}
                        </span>
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded-md shrink-0"
                          style={{ background: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
                        >
                          {p.category}
                        </span>
                      </div>
                      <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {p.description}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {p.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] px-1.5 py-0.5 rounded-md font-mono-code"
                            style={{ background: 'var(--manim-violet-soft)', color: 'var(--manim-violet)' }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
                {filteredPresets.length === 0 && (
                  <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    没有匹配的预设算法，尝试更换关键词
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Action Toolbar */}
      <div className="flex items-center gap-1.5">
        {/* @flow StorySpec Guide */}
        <button
          onClick={onOpenSpecGuide}
          title="查看 //@flow 教学动画注释规范"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer hover:border-amber-400/50"
          style={{
            background: 'var(--manim-gold-soft)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--manim-gold)',
          }}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">@flow 规范</span>
        </button>

        {/* Run & Trace CTA */}
        <button
          onClick={onRun}
          disabled={isTracing}
          title="编译并生成动画轨迹 (Ctrl+Enter)"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-md transition-all cursor-pointer disabled:opacity-60 active:scale-[0.98]"
          style={{
            background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
            boxShadow: '0 4px 18px -2px rgba(56, 189, 248, 0.36)',
          }}
        >
          {isTracing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <span>{isTracing ? '编译追踪中…' : '运行并生成动画'}</span>
        </button>

        {/* WebM Recording Button with Live Timer */}
        <button
          onClick={onToggleRecording}
          disabled={!hasTrace}
          title={isRecording ? '停止录制并下载 WebM 视频' : '录制画布动画为 WebM 视频'}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-40"
          style={{
            background: isRecording ? 'var(--manim-rose-soft)' : 'var(--bg-canvas)',
            borderColor: isRecording ? 'var(--manim-rose)' : 'var(--border-subtle)',
            color: isRecording ? 'var(--manim-rose)' : 'var(--text-secondary)',
          }}
        >
          {isRecording ? (
            <>
              <span className="w-2 h-2 rounded-full animate-rec-blink" style={{ background: 'var(--manim-rose)' }} />
              <Square className="w-3 h-3 fill-current" />
              <span className="font-mono-code">REC {formatRecTime(recordingSeconds)}</span>
            </>
          ) : (
            <>
              <Video className="w-3.5 h-3.5" />
              <span className="hidden md:inline">录屏</span>
            </>
          )}
        </button>

        {/* Export Snapshot Dropdown */}
        <div className="relative" ref={exportRef}>
          <button
            onClick={() => setExportOpen((o) => !o)}
            disabled={!hasTrace}
            title="导出当前帧 SVG / PNG"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">导出帧</span>
          </button>

          {exportOpen && (
            <div
              className="absolute right-0 mt-2 w-44 glass-panel rounded-xl p-1.5 shadow-2xl border z-50"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }}
            >
              <button
                onClick={() => {
                  onExportPng();
                  setExportOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs btn-ghost-surface transition-colors cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <ImageIcon className="w-3.5 h-3.5" style={{ color: 'var(--manim-emerald)' }} />
                <span>导出高清 PNG</span>
              </button>
              <button
                onClick={() => {
                  onExportSvg();
                  setExportOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs btn-ghost-surface transition-colors cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <FileCode2 className="w-3.5 h-3.5" style={{ color: 'var(--manim-blue)' }} />
                <span>导出矢量 SVG</span>
              </button>
            </div>
          )}
        </div>

        {/* Keyboard Shortcuts Popover */}
        <div className="relative" ref={shortcutsRef}>
          <button
            onClick={() => setShortcutsOpen((o) => !o)}
            title="快捷键速查"
            className="p-2 rounded-xl border transition-colors cursor-pointer"
            style={{
              background: shortcutsOpen ? 'var(--manim-blue-soft)' : 'var(--bg-canvas)',
              borderColor: shortcutsOpen ? 'var(--manim-blue)' : 'var(--border-subtle)',
              color: shortcutsOpen ? 'var(--manim-blue)' : 'var(--text-secondary)',
            }}
          >
            <Keyboard className="w-4 h-4" />
          </button>

          {shortcutsOpen && (
            <div
              className="absolute right-0 mt-2 w-64 glass-panel rounded-2xl p-3 shadow-2xl border z-50"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)' }}
            >
              <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
                快捷键速查
              </div>
              <div className="space-y-1.5">
                {SHORTCUTS.map((s) => (
                  <div key={s.keys} className="flex items-center justify-between text-[11px] gap-2">
                    <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
                    <kbd
                      className="font-mono-code text-[10px] px-1.5 py-0.5 rounded-md border shrink-0"
                      style={{
                        background: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--manim-blue)',
                      }}
                    >
                      {s.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Update Checker Button (with badge when new version detected) */}
        <button
          onClick={onOpenUpdateModal}
          title={
            hasUpdateAvailable && latestVersion
              ? `发现新版本 v${latestVersion}，点击查看更新`
              : '检查软件更新 (Gitee / GitHub)'
          }
          className="relative p-2 rounded-xl border transition-colors cursor-pointer"
          style={{
            background: hasUpdateAvailable ? 'var(--manim-emerald-soft)' : 'var(--bg-canvas)',
            borderColor: hasUpdateAvailable ? 'var(--manim-emerald)' : 'var(--border-subtle)',
            color: hasUpdateAvailable ? 'var(--manim-emerald)' : 'var(--text-secondary)',
          }}
        >
          <ArrowUpCircle className="w-4 h-4" />
          {hasUpdateAvailable && (
            <span
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full animate-rec-blink"
              style={{
                background: 'var(--manim-emerald)',
                boxShadow: '0 0 8px var(--manim-emerald)',
              }}
            />
          )}
        </button>

        {/* Presentation Mode Toggle */}
        <button
          onClick={onTogglePresentation}
          title="全屏讲课模式 (F)"
          className="p-2 rounded-xl border transition-colors cursor-pointer"
          style={{
            background: presentationMode ? 'var(--manim-gold-soft)' : 'var(--bg-canvas)',
            borderColor: presentationMode ? 'var(--manim-gold)' : 'var(--border-subtle)',
            color: presentationMode ? 'var(--manim-gold)' : 'var(--text-secondary)',
          }}
        >
          {presentationMode ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
        </button>

        {/* Dual Theme Toggle */}
        <button
          onClick={onToggleTheme}
          title={theme === 'dark' ? '切换浅色课件模式' : '切换 Manim 暗黑演播室风'}
          className="p-2 rounded-xl border transition-colors cursor-pointer"
          style={{
            background: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: theme === 'dark' ? 'var(--manim-gold)' : 'var(--manim-blue)',
          }}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
