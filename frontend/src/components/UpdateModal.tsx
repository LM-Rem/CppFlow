import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Loader2,
  RotateCcw,
  Package,
} from 'lucide-react';
import {
  applyStagedUpdate,
  checkForUpdates,
  fetchUpdateStatus,
  startUpdateDownload,
} from '../api/client';
import type {
  UpdateCheckResponse,
  UpdateSource,
  UpdateStatusResponse,
} from '../types/trace';

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
  initialCheck: UpdateCheckResponse | null;
  onUpdateCheckResult: (res: UpdateCheckResponse) => void;
  hasUnsavedCode: boolean;
  onSaveBeforeRestart?: () => Promise<boolean>;
}

const SOURCE_OPTIONS: Array<{ id: UpdateSource; label: string }> = [
  { id: 'auto', label: '智能 (Gitee 优先)' },
  { id: 'gitee', label: 'Gitee 镜像' },
  { id: 'github', label: 'GitHub 官方' },
];

function formatMB(bytes: number): string {
  if (!bytes || bytes <= 0) return '未知大小';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  onClose,
  initialCheck,
  onUpdateCheckResult,
  hasUnsavedCode,
  onSaveBeforeRestart,
}) => {
  const [source, setSource] = useState<UpdateSource>('auto');
  const [checking, setChecking] = useState(false);
  const [checkRes, setCheckRes] = useState<UpdateCheckResponse | null>(initialCheck);
  const [job, setJob] = useState<UpdateStatusResponse | null>(null);

  useEffect(() => {
    if (initialCheck) {
      setCheckRes(initialCheck);
    }
  }, [initialCheck]);

  const runCheck = async (src: UpdateSource = source) => {
    setChecking(true);
    try {
      const res = await checkForUpdates(src);
      setCheckRes(res);
      onUpdateCheckResult(res);
    } catch (err) {
      setCheckRes({
        ok: false,
        current_version: checkRes?.current_version ?? '2.0.0',
        has_update: false,
        no_release: false,
        is_portable: checkRes?.is_portable ?? false,
        release_name: '',
        release_notes: '',
        published_at: '',
        asset_kind: 'none',
        asset_size: 0,
        github_url: 'https://github.com/LM-Rem/CppFlow/releases',
        gitee_url: 'https://gitee.com/iremainx/cpp-flow/releases',
        message: '检查更新请求失败',
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setChecking(false);
    }
  };

  // Trigger check automatically when opened if no result yet, and sync current job status
  useEffect(() => {
    if (!open) return;
    fetchUpdateStatus()
      .then((st) => setJob(st))
      .catch(() => {});
    if (!checkRes) {
      void runCheck(source);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Poll download / verification / extraction progress while active
  useEffect(() => {
    if (!open) return;
    const active =
      job?.status === 'downloading' ||
      job?.status === 'verifying' ||
      job?.status === 'extracting';
    if (!active) return;

    const timer = window.setInterval(() => {
      fetchUpdateStatus()
        .then((st) => setJob(st))
        .catch(() => {});
    }, 350);
    return () => clearInterval(timer);
  }, [open, job?.status]);

  // Escape to close (unless actively applying restart)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && job?.status !== 'applying') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, job?.status, onClose]);

  if (!open) return null;

  const isBusyDownload =
    job?.status === 'downloading' ||
    job?.status === 'verifying' ||
    job?.status === 'extracting';

  const handleStartDownload = async () => {
    if (!checkRes?.download_url) return;
    try {
      const st = await startUpdateDownload({
        download_url: checkRes.download_url,
        target_version: checkRes.latest_version ?? checkRes.tag_name ?? null,
        source: checkRes.source_used ?? null,
        sha256: checkRes.sha256 ?? null,
      });
      setJob(st);
    } catch (err) {
      setJob({
        status: 'error',
        progress: 0,
        downloaded_bytes: 0,
        total_bytes: 0,
        current_version: checkRes.current_version,
        is_portable: checkRes.is_portable,
        can_apply: false,
        sha256_verified: false,
        message: '启动下载失败',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleApplyAndRestart = async () => {
    if (hasUnsavedCode && onSaveBeforeRestart) {
      const saved = await onSaveBeforeRestart();
      if (!saved) return;
    }
    try {
      const st = await applyStagedUpdate();
      setJob(st);
    } catch (err) {
      setJob((prev) => ({
        status: 'error',
        progress: prev?.progress ?? 0,
        downloaded_bytes: prev?.downloaded_bytes ?? 0,
        total_bytes: prev?.total_bytes ?? 0,
        current_version: checkRes?.current_version ?? '2.0.0',
        is_portable: checkRes?.is_portable ?? false,
        can_apply: false,
        sha256_verified: prev?.sha256_verified ?? false,
        message: '启动更新程序失败',
        error: err instanceof Error ? err.message : String(err),
      }));
    }
  };

  const currentVersion = checkRes?.current_version ?? job?.current_version ?? '2.0.0';
  const isPortable = checkRes?.is_portable ?? job?.is_portable ?? false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(2, 6, 23, 0.65)', backdropFilter: 'blur(6px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && job?.status !== 'applying') {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-xl glass-panel rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--manim-blue-soft)', color: 'var(--manim-blue)' }}
            >
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  CppFlow Studio 软件更新
                </h2>
                <span
                  className="text-[10px] font-mono-code font-bold px-1.5 py-0.5 rounded-md"
                  style={{ background: 'var(--bg-canvas)', color: 'var(--manim-blue)' }}
                >
                  v{currentVersion}
                </span>
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold"
                  style={{
                    background: isPortable ? 'var(--manim-emerald-soft)' : 'var(--manim-violet-soft)',
                    color: isPortable ? 'var(--manim-emerald)' : 'var(--manim-violet)',
                  }}
                >
                  {isPortable ? '绿色便携版' : '源码开发模式'}
                </span>
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                双源更新（Gitee 国内高速镜像 + GitHub 官方仓库），保留本地工具链与最近文件记录
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={job?.status === 'applying'}
            className="p-1.5 rounded-lg btn-ghost-surface transition-colors cursor-pointer disabled:opacity-40"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Switcher + Manual Check Bar */}
        <div
          className="px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
        >
          <div className="flex items-center gap-1">
            {SOURCE_OPTIONS.map((opt) => {
              const active = source === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    setSource(opt.id);
                    void runCheck(opt.id);
                  }}
                  disabled={checking || isBusyDownload}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  style={{
                    background: active ? 'var(--manim-blue-soft)' : 'transparent',
                    color: active ? 'var(--manim-blue)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--manim-blue)' : '1px solid transparent',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => void runCheck(source)}
            disabled={checking || isBusyDownload}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer btn-ghost-surface disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? '检查中…' : '重新检查'}</span>
          </button>
        </div>

        {/* Main Content */}
        <div className="p-5 overflow-y-auto space-y-4">
          {checking && !checkRes && (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--manim-blue)' }} />
              <span>正在从 Gitee / GitHub 查询最新 Release…</span>
            </div>
          )}

          {checkRes && (
            <>
              {/* Status Banner */}
              <div
                className="p-3.5 rounded-xl border flex items-start gap-3"
                style={{
                  background: !checkRes.ok
                    ? 'var(--manim-rose-soft)'
                    : checkRes.has_update
                      ? 'var(--manim-blue-soft)'
                      : checkRes.no_release
                        ? 'var(--manim-gold-soft)'
                        : 'var(--manim-emerald-soft)',
                  borderColor: !checkRes.ok
                    ? 'var(--manim-rose)'
                    : checkRes.has_update
                      ? 'var(--manim-blue)'
                      : checkRes.no_release
                        ? 'var(--manim-gold)'
                        : 'var(--manim-emerald)',
                }}
              >
                {!checkRes.ok ? (
                  <AlertTriangle className="w-4.5 h-4.5 shrink-0 mt-0.5" style={{ color: 'var(--manim-rose)' }} />
                ) : checkRes.has_update ? (
                  <Package className="w-4.5 h-4.5 shrink-0 mt-0.5" style={{ color: 'var(--manim-blue)' }} />
                ) : checkRes.no_release ? (
                  <Sparkles className="w-4.5 h-4.5 shrink-0 mt-0.5" style={{ color: 'var(--manim-gold)' }} />
                ) : (
                  <CheckCircle2 className="w-4.5 h-4.5 shrink-0 mt-0.5" style={{ color: 'var(--manim-emerald)' }} />
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {checkRes.message}
                  </div>
                  {checkRes.error && (
                    <div className="text-[11px] mt-1 break-all" style={{ color: 'var(--manim-rose)' }}>
                      {checkRes.error}
                    </div>
                  )}
                  {checkRes.ok && !checkRes.no_release && (
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {checkRes.source_used && (
                        <span className="font-mono-code">
                          源：{checkRes.source_used === 'gitee' ? 'Gitee' : 'GitHub'}
                        </span>
                      )}
                      {checkRes.published_at && (
                        <>
                          <span>·</span>
                          <span>发布于 {formatDate(checkRes.published_at)}</span>
                        </>
                      )}
                      {checkRes.asset_name && (
                        <>
                          <span>·</span>
                          <span className="font-mono-code">
                            {checkRes.asset_kind === 'update' ? '轻量热更新包' : '完整便携包'} ({formatMB(checkRes.asset_size)})
                          </span>
                        </>
                      )}
                      {checkRes.sha256 && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1" style={{ color: 'var(--manim-emerald)' }}>
                            <ShieldCheck className="w-3 h-3" />
                            <span>支持 SHA256 校验</span>
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Release Notes */}
              {checkRes.ok && !checkRes.no_release && checkRes.release_notes && (
                <div>
                  <div className="text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    {checkRes.release_name || checkRes.tag_name} 更新说明
                  </div>
                  <pre
                    className="m-0 p-3 rounded-xl border text-xs whitespace-pre-wrap leading-relaxed max-h-44 overflow-y-auto font-mono-code"
                    style={{
                      background: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {checkRes.release_notes}
                  </pre>
                </div>
              )}

              {/* Download / Verify / Apply Progress Panel */}
              {job && job.status !== 'idle' && (
                <div
                  className="p-3.5 rounded-xl border space-y-2"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor:
                      job.status === 'error'
                        ? 'var(--manim-rose)'
                        : job.status === 'ready_to_apply'
                          ? 'var(--manim-emerald)'
                          : 'var(--border-strong)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span style={{ color: job.status === 'error' ? 'var(--manim-rose)' : 'var(--text-primary)' }}>
                      {job.message}
                    </span>
                    <span className="font-mono-code shrink-0" style={{ color: 'var(--manim-blue)' }}>
                      {Math.round(job.progress)}%
                    </span>
                  </div>

                  <div
                    className="h-2 rounded-full overflow-hidden"
                    style={{ background: 'var(--bg-surface-solid)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(4, Math.min(100, job.progress))}%`,
                        background:
                          job.status === 'error'
                            ? 'var(--manim-rose)'
                            : job.status === 'ready_to_apply'
                              ? 'var(--manim-emerald)'
                              : 'linear-gradient(90deg, #0284c7, #38bdf8)',
                      }}
                    />
                  </div>

                  {job.sha256_verified && (
                    <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--manim-emerald)' }}>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>SHA256 完整性校验通过</span>
                    </div>
                  )}

                  {job.status === 'applying' && (
                    <div className="text-[11px] leading-relaxed" style={{ color: 'var(--manim-gold)' }}>
                      更新窗口已启动，本程序即将自动退出并原地替换新版文件，完成后会自动重新打开浏览器。
                    </div>
                  )}
                </div>
              )}

              {/* Unsaved Code Warning before Restart */}
              {job?.status === 'ready_to_apply' && hasUnsavedCode && (
                <div
                  className="px-3 py-2 rounded-xl border text-[11px] flex items-center gap-2"
                  style={{
                    background: 'var(--manim-gold-soft)',
                    borderColor: 'var(--manim-gold)',
                    color: 'var(--manim-gold)',
                  }}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>编辑器中存在未保存的 C++ 代码，点击重启前将先提示保存。</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
        >
          <div className="flex items-center gap-2">
            <a
              href={checkRes?.gitee_url || 'https://gitee.com/iremainx/cpp-flow/releases'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border btn-ghost-surface transition-colors"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <span>Gitee Releases</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={checkRes?.github_url || 'https://github.com/LM-Rem/CppFlow/releases'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border btn-ghost-surface transition-colors"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <span>GitHub Releases</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="flex items-center gap-2">
            {job?.status === 'ready_to_apply' && job.can_apply ? (
              <button
                onClick={() => void handleApplyAndRestart()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold text-white shadow-md transition-all cursor-pointer active:scale-[0.98]"
                style={{
                  background: 'linear-gradient(135deg, #059669, #34d399)',
                  boxShadow: '0 4px 16px -2px rgba(52, 211, 153, 0.42)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{hasUnsavedCode ? '保存并应用重启' : '立即应用并重启'}</span>
              </button>
            ) : checkRes?.has_update && checkRes.download_url ? (
              isPortable ? (
                <button
                  onClick={() => void handleStartDownload()}
                  disabled={isBusyDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold text-white shadow-md transition-all cursor-pointer disabled:opacity-60 active:scale-[0.98]"
                  style={{
                    background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
                    boxShadow: '0 4px 16px -2px rgba(56, 189, 248, 0.4)',
                  }}
                >
                  {isBusyDownload ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isBusyDownload ? '下载处理中…' : `一键下载 v${checkRes.latest_version}`}</span>
                </button>
              ) : (
                <a
                  href={checkRes.release_url || checkRes.gitee_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-md"
                  style={{ background: 'linear-gradient(135deg, #0284c7, #38bdf8)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>前往发布页查看 v{checkRes.latest_version}</span>
                </a>
              )
            ) : (
              <button
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border btn-ghost-surface transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                关闭
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
