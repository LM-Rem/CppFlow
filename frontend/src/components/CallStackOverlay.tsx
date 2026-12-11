import React from 'react';
import { Layers } from 'lucide-react';
import type { DiffEvent, ExecutionPhase, StackFrameSnapshot } from '../types/trace';
import { FloatingPanel } from './FloatingPanel';

interface CallStackOverlayProps {
  frames: StackFrameSnapshot[];
  diffs: DiffEvent[];
  phase: ExecutionPhase;
}

/**
 * Call Stack & Local Variables floating panel — draggable via title bar & height-resizable via bottom handle.
 */
export const CallStackOverlay: React.FC<CallStackOverlayProps> = ({ frames, diffs, phase }) => {
  if (!frames.length) return null;

  const updatedScalars = new Set(
    phase === 'canvas_animate'
      ? diffs
          .filter((d) => (d.kind === 'SET_VALUE' || d.kind === 'CREATE_VAR') && d.target_id)
          .map((d) => d.target_id as string)
      : []
  );

  // Display newest (active) frame on top like a true call stack
  const orderedFrames = [...frames].reverse();

  return (
    <FloatingPanel
      title="调用栈与局部变量"
      icon={<Layers className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--manim-violet)' }} />}
      badgeCount={frames.length}
      badgeBg="var(--manim-violet-soft)"
      badgeColor="var(--manim-violet)"
      defaultLeft={12}
      defaultBottom={88}
      width={228}
      defaultBodyHeight={156}
      minBodyHeight={76}
      maxBodyHeight={460}
    >
      <div className="px-2.5 py-2 space-y-1.5">
        {orderedFrames.map((frame, idx) => {
          const isActive = idx === 0;
          const scalarVars = frame.locals.filter((v) => v.kind === 'scalar' || v.kind === 'pointer');
          const containerCount = frame.locals.length - scalarVars.length;

          return (
            <div
              key={frame.id}
              className="rounded-xl p-2 border transition-all"
              style={{
                background: isActive ? 'var(--manim-blue-soft)' : 'transparent',
                borderColor: isActive ? 'var(--manim-blue)' : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-code mb-1.5">
                <span
                  className="font-bold truncate"
                  style={{ color: isActive ? 'var(--manim-blue)' : 'var(--text-secondary)' }}
                >
                  {frame.func}()
                </span>
                <span style={{ color: 'var(--text-muted)' }}>L{frame.line}</span>
              </div>

              {scalarVars.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {scalarVars.map((v) => {
                    const hot = isActive && updatedScalars.has(v.name);
                    return (
                      <span
                        key={`${frame.id}_${v.name}`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-mono-code border transition-all"
                        style={{
                          background: hot ? 'var(--manim-gold-soft)' : 'var(--bg-surface-solid)',
                          borderColor: hot ? 'var(--manim-gold)' : 'var(--border-subtle)',
                          color: hot ? 'var(--manim-gold)' : 'var(--text-primary)',
                        }}
                        title={`${v.type} ${v.name} = ${v.display_value}${v.addr ? ` (${v.addr})` : ''}`}
                      >
                        <span style={{ color: 'var(--text-secondary)' }}>{v.name}=</span>
                        <span className="font-semibold max-w-[82px] truncate">
                          {v.kind === 'pointer' && v.target_addr ? v.target_addr.slice(-5) : v.display_value}
                        </span>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {containerCount > 0 ? `${containerCount} 个容器已在主舞台展示` : '无局部变量'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </FloatingPanel>
  );
};
