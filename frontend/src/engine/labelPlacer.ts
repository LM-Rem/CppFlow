import type { Point } from '../types/trace';

export interface BadgeInput {
  id: string;
  anchorX: number;
  anchorY: number;
  width: number;
  height: number;
  priority?: number; // Lower priority stays closer to the anchor (Lane 0)
}

export interface PlacedBadge {
  id: string;
  anchorX: number;
  anchorY: number;
  x: number; // Center X of placed badge
  y: number; // Center Y of placed badge
  width: number;
  height: number;
  lane: number;
}

/**
 * Accurately estimates rendered SVG text width for mixed ASCII monospace + CJK characters.
 */
export function measureTextWidth(text: string, fontSize = 11): number {
  let w = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    // CJK Unified Ideographs & full-width symbols
    if (
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      w += fontSize * 1.04;
    } else if (ch === ' ' || ch === '·' || ch === '.' || ch === ':') {
      w += fontSize * 0.45;
    } else {
      w += fontSize * 0.64;
    }
  }
  return Math.ceil(w);
}

/**
 * Shortens long Chinese role descriptions for compact canvas pills while keeping meaning crystal clear.
 * Full descriptions remain visible in the Role Legend and hover tooltips.
 */
export function compactRoleLabel(roleLabel?: string, maxChars = 4): string {
  if (!roleLabel) return '';
  const cleaned = roleLabel.trim();
  if (cleaned.length <= maxChars) return cleaned;
  // Preserve meaningful short forms
  const compactMap: Record<string, string> = {
    '≤基准区右界': '≤界',
    '当前左界': '左界',
    '当前右界': '右界',
    '搜索左界': '左界',
    '搜索右界': '右界',
    '中点下标': '中点',
    '窗口左界': '左窗',
    '窗口右界': '右窗',
    '基准标尺': '基准',
    '扫描指针': '扫描',
    '已反转头': '已反转',
    '当前待翻转': '当前',
    '防断链暂存': '暂存',
    '链表总入口': '表头',
    '当前中心点': '中心',
    '当前锁定顶点': '锁定',
    '被探测邻居': '邻居',
    '待松弛邻居': '邻居',
    '当前扫描位置': '扫描',
    '被结算下标': '结算',
    '插入位置前驱': '前驱',
    '原后继节点': '后继',
    '当前访问节点': '当前',
    '扫描下标': '扫描',
    '第 i 件物品': '物品',
    '当前背包容量': '容量',
    '最小树下标': '最小',
    '次小树下标': '次小',
  };
  if (compactMap[cleaned]) return compactMap[cleaned];
  return cleaned.slice(0, maxChars);
}

/**
 * Collision-free multi-lane badge placer (greedy interval packing with slight horizontal nudge).
 *
 * - `direction = 1`: stacks colliding badges downward (ideal for array cursors below cells).
 * - `direction = -1`: stacks colliding badges upward (ideal for zone labels & linked-list/tree pointers above nodes).
 *
 * Guarantees ZERO horizontal overlap across all badges while keeping leader stems straight and crisp!
 */
export function placeBadgesInLanes(
  inputs: BadgeInput[],
  options: {
    direction: 1 | -1;
    baseOffsetY?: number;
    laneStepY?: number;
    gapX?: number;
    maxNudgeX?: number;
  }
): PlacedBadge[] {
  const {
    direction,
    baseOffsetY = 0,
    laneStepY = 26,
    gapX = 10,
    maxNudgeX = 18,
  } = options;

  if (inputs.length === 0) return [];

  // Sort by priority first, then left-to-right anchorX for deterministic, non-jumping lane assignment
  const sorted = [...inputs].sort((a, b) => {
    const pa = a.priority ?? 0;
    const pb = b.priority ?? 0;
    if (pa !== pb) return pa - pb;
    if (Math.abs(a.anchorX - b.anchorX) > 1) return a.anchorX - b.anchorX;
    return a.id.localeCompare(b.id);
  });

  // Track occupied horizontal intervals `[left, right]` per lane + approximate Y band
  const lanes: Array<Array<{ left: number; right: number; anchorY: number }>> = [];
  const results: PlacedBadge[] = [];

  const fitsInLane = (laneIdx: number, cx: number, width: number, anchorY: number): boolean => {
    const segs = lanes[laneIdx];
    if (!segs) return true;
    const l = cx - width / 2 - gapX / 2;
    const r = cx + width / 2 + gapX / 2;
    for (const s of segs) {
      // Only check collision if badges share a similar vertical baseline (within 24px)
      if (Math.abs(s.anchorY - anchorY) > 24) continue;
      if (!(r <= s.left || l >= s.right)) return false;
    }
    return true;
  };

  for (const item of sorted) {
    let chosenLane = -1;
    let chosenX = item.anchorX;

    // Try existing lanes first (exact anchorX, then tiny left/right nudge within maxNudgeX)
    for (let li = 0; li < lanes.length; li++) {
      if (fitsInLane(li, item.anchorX, item.width, item.anchorY)) {
        chosenLane = li;
        chosenX = item.anchorX;
        break;
      }
      if (maxNudgeX > 0) {
        let nudged = false;
        for (const delta of [maxNudgeX * 0.6, -maxNudgeX * 0.6, maxNudgeX, -maxNudgeX]) {
          if (fitsInLane(li, item.anchorX + delta, item.width, item.anchorY)) {
            chosenLane = li;
            chosenX = item.anchorX + delta;
            nudged = true;
            break;
          }
        }
        if (nudged) break;
      }
    }

    if (chosenLane === -1) {
      chosenLane = lanes.length;
      lanes.push([]);
    }

    lanes[chosenLane].push({
      left: chosenX - item.width / 2 - gapX / 2,
      right: chosenX + item.width / 2 + gapX / 2,
      anchorY: item.anchorY,
    });

    const placedY = item.anchorY + direction * (baseOffsetY + chosenLane * laneStepY);
    results.push({
      id: item.id,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      x: chosenX,
      y: placedY,
      width: item.width,
      height: item.height,
      lane: chosenLane,
    });
  }

  return results;
}

/**
 * Finds the widest empty angular sector around a circular graph/tree vertex,
 * given the positions of all connected neighbor vertices.
 * Returns an angle (radians) pointing into the most open space so badges avoid edges & neighbors!
 */
export function findOpenSectorAngle(center: Point, neighborPoints: Point[], preferredAngle = -Math.PI / 4): number {
  if (neighborPoints.length === 0) return preferredAngle;

  const angles = neighborPoints
    .map((p) => Math.atan2(p.y - center.y, p.x - center.x))
    .map((a) => (a < 0 ? a + Math.PI * 2 : a))
    .sort((a, b) => a - b);

  let bestMid = preferredAngle;
  let maxGap = -1;

  for (let i = 0; i < angles.length; i++) {
    const a1 = angles[i];
    const a2 = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
    const gap = a2 - a1;
    if (gap > maxGap) {
      maxGap = gap;
      bestMid = a1 + gap / 2;
    }
  }

  return bestMid;
}
