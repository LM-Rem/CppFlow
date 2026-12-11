import type { PresetItem, TraceResponse } from '../types/trace';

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

export async function fetchHealth(): Promise<{ status: string; gpp?: string; gdb?: string }> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) {
    throw new Error(`后端未就绪 (${res.status})`);
  }
  return res.json();
}
