import React, { useEffect } from 'react';
import { AlertTriangle, Save, Trash2, X } from 'lucide-react';

interface UnsavedChangesModalProps {
  open: boolean;
  fileName: string;
  actionLabel: string;
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
  onCancel: () => void;
}

export const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  open,
  fileName,
  actionLabel,
  onSaveAndContinue,
  onDiscardAndContinue,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(2, 6, 23, 0.62)', backdropFilter: 'blur(6px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="w-full max-w-md glass-panel rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--manim-gold-soft)', color: 'var(--manim-gold)' }}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                有未保存的代码修改
              </h3>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                准备执行：{actionLabel}
              </p>
            </div>
          </div>

          <button
            onClick={onCancel}
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          当前文件{' '}
          <span
            className="font-mono-code font-semibold px-1.5 py-0.5 rounded-md"
            style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
          >
            {fileName}
          </span>{' '}
          包含尚未保存的更改。如果不保存，这些修改将会丢失。
        </div>

        <div
          className="px-5 py-3.5 border-t flex items-center justify-end gap-2"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
        >
          <button
            onClick={onCancel}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer btn-ghost-surface"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            取消
          </button>

          <button
            onClick={onDiscardAndContinue}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer"
            style={{
              background: 'var(--manim-rose-soft)',
              borderColor: 'var(--manim-rose)',
              color: 'var(--manim-rose)',
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>不保存</span>
          </button>

          <button
            onClick={onSaveAndContinue}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-md transition-all cursor-pointer active:scale-[0.98]"
            style={{
              background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
              boxShadow: '0 4px 14px -2px rgba(56, 189, 248, 0.38)',
            }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>保存并继续</span>
          </button>
        </div>
      </div>
    </div>
  );
};
