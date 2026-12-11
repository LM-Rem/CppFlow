import React, { useState, useRef, useEffect } from 'react';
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
  Sparkles,
  Image as ImageIcon,
  FileCode2,
  BookOpen,
} from 'lucide-react';
import type { PresetItem } from '../types/trace';

interface TopBarProps {
  presets: PresetItem[];
  activePresetId: string;
  onSelectPreset: (preset: PresetItem) => void;
  onRun: () => void;
  isTracing: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  presentationMode: boolean;
  onTogglePresentation: () => void;
  isRecording: boolean;
  onToggleRecording: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
  onOpenSpecGuide: () => void;
  hasTrace: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  presets,
  activePresetId,
  onSelectPreset,
  onRun,
  isTracing,
  theme,
  onToggleTheme,
  presentationMode,
  onTogglePresentation,
  isRecording,
  onToggleRecording,
  onExportSvg,
  onExportPng,
  onOpenSpecGuide,
  hasTrace,
}) => {
  const [presetOpen, setPresetOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const presetRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (presetRef.current && !presetRef.current.contains(e.target as Node)) setPresetOpen(false);
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const activePreset = presets.find((p) => p.id === activePresetId);

  return (
    <header
      className="h-14 px-4 flex items-center justify-between border-b shrink-0 z-30"
      style={{
        background: 'var(--bg-surface-solid)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Brand + Preset Selector */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shadow-md"
            style={{
              background: 'linear-gradient(135deg, var(--manim-blue), var(--manim-violet))',
            }}
          >
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="leading-none">
            <div className="text-sm font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              CppFlow
            </div>
            <div className="text-[10px] font-medium tracking-wide mt-0.5" style={{ color: 'var(--text-muted)' }}>
              C++ 算法流动可视化
            </div>
          </div>
        </div>

        <div className="w-px h-6 mx-1 hidden sm:block" style={{ background: 'var(--border-subtle)' }} />

        {/* Preset Selector Dropdown */}
        <div className="relative" ref={presetRef}>
          <button
            onClick={() => setPresetOpen((o) => !o)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer hover:border-sky-400/50"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold" style={{ background: 'var(--manim-blue-soft)', color: 'var(--manim-blue)' }}>
              预设案例
            </span>
            <span className="max-w-[190px] truncate">{activePreset?.title ?? '自定义 C++ 代码'}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {presetOpen && (
            <div
              className="absolute left-0 mt-2 w-[360px] max-h-[70vh] overflow-y-auto glass-panel rounded-2xl p-2 shadow-2xl border z-50"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <div className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                选择一个经典数据结构与算法模板
              </div>
              <div className="space-y-1">
                {presets.map((p) => {
                  const selected = p.id === activePresetId;
                  return (
                    <button
                      key={p.id}
                      onClick={() => {
                        onSelectPreset(p);
                        setPresetOpen(false);
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl transition-all cursor-pointer border"
                      style={{
                        background: selected ? 'var(--manim-blue-soft)' : 'transparent',
                        borderColor: selected ? 'var(--manim-blue)' : 'transparent',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {p.title}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md" style={{ background: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}>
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
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Action Toolbar */}
      <div className="flex items-center gap-2">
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
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-md transition-all cursor-pointer disabled:opacity-60 active:scale-[0.98]"
          style={{
            background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
            boxShadow: '0 0 18px rgba(56, 189, 248, 0.28)',
          }}
        >
          {isTracing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <span>{isTracing ? '编译追踪中…' : '运行并生成动画'}</span>
        </button>

        {/* WebM Recording Button */}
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
          {isRecording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Video className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{isRecording ? '停止录屏' : '录屏'}</span>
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
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <button
                onClick={() => {
                  onExportPng();
                  setExportOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs hover:bg-white/10 transition-colors cursor-pointer"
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
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs hover:bg-white/10 transition-colors cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <FileCode2 className="w-3.5 h-3.5" style={{ color: 'var(--manim-blue)' }} />
                <span>导出矢量 SVG</span>
              </button>
            </div>
          )}
        </div>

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
