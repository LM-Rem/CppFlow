import type {
  FileActionResponse,
  PresetItem,
  RecentFilesResponse,
  TraceResponse,
  UpdateCheckResponse,
  UpdateSource,
  UpdateStatusResponse,
} from '../types/trace';

const API_BASE = '/api';

export async function fetchPresets(): Promise<PresetItem[]> {
  const res = await fetch(`${API_BASE}/presets`);
  if (!res.ok) {
    throw new Error(`无法加载算法预设 (${res.status})`);
  }
  return res.json();
}

export async function runTrace(params: {
  code: string;
  stdin?: string;
  max_steps?: number;
  cpp_standard?: 'c++17' | 'c++20';
}): Promise<TraceResponse> {
  const res = await fetch(`${API_BASE}/trace`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: params.code,
      stdin: params.stdin ?? '',
      max_steps: params.max_steps ?? 800,
      cpp_standard: params.cpp_standard ?? 'c++17',
    }),
  });
  if (!res.ok) {
    throw new Error(`后端追踪请求失败 (${res.status})`);
  }
  return res.json();
}

export async function fetchHealth(): Promise<{
  status: string;
  version?: string;
  is_portable?: boolean;
  gpp?: string;
  gdb?: string;
  dialog_supported?: boolean;
}> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) {
    throw new Error(`后端未就绪 (${res.status})`);
  }
  return res.json();
}

export async function fetchRecentFiles(): Promise<RecentFilesResponse> {
  const res = await fetch(`${API_BASE}/files/recent`);
  if (!res.ok) {
    throw new Error(`获取最近文件列表失败 (${res.status})`);
  }
  return res.json();
}

export async function removeRecentFile(path?: string): Promise<RecentFilesResponse> {
  const url = path
    ? `${API_BASE}/files/recent?path=${encodeURIComponent(path)}`
    : `${API_BASE}/files/recent`;
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(`更新最近文件列表失败 (${res.status})`);
  }
  return res.json();
}

export async function openLocalFile(path: string): Promise<FileActionResponse> {
  const res = await fetch(`${API_BASE}/files/open`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
  });
  if (!res.ok) {
    throw new Error(`打开文件失败 (${res.status})`);
  }
  return res.json();
}

export async function saveLocalFile(path: string, content: string): Promise<FileActionResponse> {
  const res = await fetch(`${API_BASE}/files/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, content }),
  });
  if (!res.ok) {
    throw new Error(`保存文件失败 (${res.status})`);
  }
  return res.json();
}

export async function openFileViaDialog(initialDir?: string | null): Promise<FileActionResponse> {
  const res = await fetch(`${API_BASE}/files/dialog/open`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initial_dir: initialDir ?? null }),
  });
  if (!res.ok) {
    throw new Error(`打开文件对话框失败 (${res.status})`);
  }
  return res.json();
}

export async function saveFileViaDialog(params: {
  content: string;
  suggestedName?: string;
  initialDir?: string | null;
}): Promise<FileActionResponse> {
  const res = await fetch(`${API_BASE}/files/dialog/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: params.content,
      suggested_name: params.suggestedName ?? 'main.cpp',
      initial_dir: params.initialDir ?? null,
    }),
  });
  if (!res.ok) {
    throw new Error(`打开保存对话框失败 (${res.status})`);
  }
  return res.json();
}

export async function checkForUpdates(source: UpdateSource = 'auto'): Promise<UpdateCheckResponse> {
  const res = await fetch(`${API_BASE}/update/check?source=${encodeURIComponent(source)}`);
  if (!res.ok) {
    throw new Error(`检查更新失败 (${res.status})`);
  }
  return res.json();
}

export async function fetchUpdateStatus(): Promise<UpdateStatusResponse> {
  const res = await fetch(`${API_BASE}/update/status`);
  if (!res.ok) {
    throw new Error(`获取更新进度失败 (${res.status})`);
  }
  return res.json();
}

export async function startUpdateDownload(params: {
  download_url?: string | null;
  target_version?: string | null;
  source?: 'gitee' | 'github' | null;
  sha256?: string | null;
}): Promise<UpdateStatusResponse> {
  const res = await fetch(`${API_BASE}/update/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      download_url: params.download_url ?? null,
      target_version: params.target_version ?? null,
      source: params.source ?? null,
      sha256: params.sha256 ?? null,
    }),
  });
  if (!res.ok) {
    throw new Error(`启动更新下载失败 (${res.status})`);
  }
  return res.json();
}

export async function applyStagedUpdate(): Promise<UpdateStatusResponse> {
  const res = await fetch(`${API_BASE}/update/apply`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(`应用更新失败 (${res.status})`);
  }
  return res.json();
}
