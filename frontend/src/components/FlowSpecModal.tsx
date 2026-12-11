import React, { useState } from 'react';
import { X, Sparkles, Copy, Check, Code2, Lightbulb, Wand2 } from 'lucide-react';

interface FlowSpecModalProps {
  open: boolean;
  onClose: () => void;
}

const EXAMPLES = [
  {
    tag: '//@flow title & phases',
    title: '算法主题 + 宏观阶段进度条',
    desc: '顶部声明主题与 2~4 个宏观阶段；在关键代码块上方用 //@flow phase 切换当前高亮阶段。',
    code: `//@flow title 快速排序 | 每轮选基准，把区间分成「≤基准」和「>基准」两半
//@flow phases 选定基准 | 双指针扫描分区 | 基准归位 | 递归子区间
//@flow phase 双指针扫描分区`,
  },
  {
    tag: '//@flow var',
    title: '持久变量角色看板（防闪烁）',
    desc: '为 2~5 个最核心的变量指定中文角色、配色（blue/gold/emerald/rose/violet/cyan）与通俗职责；看板固定占位且自动同步到画布游标。',
    code: `//@flow var i "≤基准区右界" color=emerald desc="保证 arr[low..i] 都 ≤ pivot"
//@flow var j "扫描指针" color=cyan desc="从左向右逐个检查元素是否 ≤ pivot"`,
  },
  {
    tag: '//@flow zone & focus',
    title: '动态语义分区色带 + 聚光灯聚焦',
    desc: '在数组上绘制随变量自动伸缩的彩色分区括号（支持 i+1、j-1 等运算），并用 focus 弱化区间外无关元素。',
    code: `//@flow focus arr[low..high]
//@flow zone arr [low..i] "≤ 基准区" color=emerald
//@flow zone arr [i+1..j-1] "> 基准区" color=rose`,
  },
  {
    tag: '//@flow check',
    title: '条件判断对比激光弧 + ✓/✗ 真假结论印章',
    desc: '紧贴在 if / while / for 上方。引擎自动代入真实数值并按真实跳转判定 True/False，compare= 指定对比的两个画布锚点。',
    code: `//@flow check "当前数 {arr[j]} 是否 ≤ 基准 {pivot}？" compare=arr[j],pivot true="归入左侧并交换" false="留在右侧，继续扫描"
if (arr[j] <= pivot) {`,
  },
  {
    tag: '//@flow transfer',
    title: '双源/单源数据流能量弧（DP / 最短路神器）',
    desc: '紧贴赋值/转移行上方，发射从前驱格飞向目标格的发光光球与公式胶囊。',
    code: `//@flow transfer dp[i-1][c], dp[i-1][c-w] -> dp[i][c] label="max(不选={dp[i-1][c]}, 选={dp[i-1][c-w]}+{v})" color=emerald
dp[i][c] = max(dp[i - 1][c], dp[i - 1][c - w] + v);`,
  },
  {
    tag: '//@flow step & //@viz',
    title: '讲课解说插值 + 二维容器视图标注',
    desc: 'step 支持 {变量}、{arr[j]}、{ptr->val} 实时插值（注意在声明行上方不要引用尚未初始化的左值）；二维容器用 //@viz graph 或 //@viz matrix 明确视图。',
    code: `vector<vector<int>> adj = { {1, 2}, {0, 3} }; //@viz graph
//@flow step "将 {arr[j]} 与 {arr[i]} 交换，扩充左侧「≤基准区」"
swap(arr[i], arr[j]);`,
  },
];

const AI_PROMPT_SPEC = `请你作为算法教学可视化专家，严格按照以下 **CppFlow StorySpec (//@flow + //@viz) 规范**，为我指定的算法编写一份可直接编译运行的 C++17 教学演示代码。

### 一、编译与结构约束（必须遵守）
1. 后端使用 g++ -g -O0 -std=c++17 + gdb 逐行追踪，默认上限 800 步。请保持演示数据精简直观（数组 5~8 项、链表 4~5 节点、树/图 5~7 节点、DP 矩阵 ≤ 5x6），使总步数控制在 40~180 步，并确保演示数据能同时触发关键条件的 True 和 False 两种分支。
2. 禁止引入 <windows.h>、<fstream>、<filesystem>、<sys/socket.h> 或调用 system()/popen()/fork()/remove()。数据直接在 main() 中初始化。
3. 每行只写一条核心语句；所有 if / else / while / for 必须使用多行 { ... } 花括号块；把关键中间计算值提取为具名局部变量（如 mid、need、sumWeight）；在关键里程碑用 cout 输出结果。

### 二、数据结构自动识别与 //@viz 规则
- vector/array/C数组 → 数组格子（使用 swap(arr[i], arr[j]) 自动触发彗星拖尾交换弧线）。
- vector<vector<int>> → 必须在声明行尾显式标注 //@viz graph（图邻接表/邻接矩阵，也支持 pair<顶点,权值>）或 //@viz matrix（二维 DP 表）。
- 图论联动：长度为 n 的数组命名为 visited 自动染色顶点，命名为 dist 自动在顶点贴 d=X 徽标；整型变量 u, v 自动挂载到对应图顶点。
- 堆区链表/树：用 new 分配结构体，单链表用 next，双链表用 prev+next，二叉树/森林用 left+right（支持多棵子树森林合并）。把主显示值字段（命名为 val 或 weight）放在结构体首位。
- 数组游标：int 变量命名为 i,j,k,l,r,left,right,mid,low,high,pivot,p,q,idx,slow,fast 会自动挂在主数组下方并防碰撞错层。

### 三、//@flow 教学注释精确语法（均为标准 C++ 单行注释）
可用配色 color：blue | gold | emerald | rose | violet | cyan
（注意：中文强调请用「」，不要在双引号字符串内再嵌套英文双引号 "）

1. 全局声明（放代码顶部）：
   //@flow title <算法名> | <一句话核心思想>
   //@flow phases <阶段1> | <阶段2> | <阶段3>
   //@flow var <变量名> "<2~6字中文角色>" color=<色> desc="<15~28字职责说明>"   （选 2~5 个最核心变量）
   //@flow focus <数组名>[<起表达式>..<止表达式>]                                （可选，聚光灯弱化区间外元素）
   //@flow zone <数组名> [<起表达式>..<止表达式>] "<区域名>" color=<色>          （可选，动态伸缩分区色带，如 [low..i]）

2. 行绑定指令（必须紧贴目标 C++ 代码行的正上方一行，可叠加不同类型的指令）：
   //@flow phase <阶段名>
   //@flow check "<人类可读提问>" [compare=<左锚点>,<右锚点>] true="<成立含义>" false="<不成立含义>"
     - 紧贴 if / while / for 上方；compare 锚点支持 arr[j]、dp[i-1][c]、root->val、u、v、pivot 等。
   //@flow transfer <源1>[, <源2>] -> <目标> label="<公式说明>" color=<色>
     - 紧贴状态转移/松弛赋值行上方，发射发光能量流光弧（如 dp[i-1][c], dp[i-1][c-w] -> dp[i][c]）。
   //@flow step "<讲课解说，支持 {表达式} 实时插值>"
     - 支持 {变量}、{i+1}、{arr[j]}、{dp[i-1][c]}、{ptr->val}、{q.front()} 等；注意在变量声明行上方不要插值尚未生成的左值变量，char 类型插值已自带单引号无需再加 ''。

请只输出一份完整、可直接复制到 CppFlow 编辑器运行的 C++17 代码。
现在请为我编写演示代码，算法题目是：【在这里填写算法名称】`;

export const FlowSpecModal: React.FC<FlowSpecModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<'syntax' | 'ai_prompt'>('syntax');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_PROMPT_SPEC);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for restricted clipboard contexts
      const ta = document.createElement('textarea');
      ta.value = AI_PROMPT_SPEC;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel rounded-2xl max-w-3xl w-full max-h-[86vh] flex flex-col shadow-2xl border overflow-hidden"
        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface-solid)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--manim-gold-soft)', color: 'var(--manim-gold)' }}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                CppFlow StorySpec（//@flow + //@viz 教学动画规范 v2.0）
              </h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                纯标准 C++ 注释，零编译侵入；可直接一键复制规范发给任意 AI 生成高质量演示代码
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => void handleCopyPrompt()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border"
              style={{
                background: copied ? 'var(--manim-emerald-soft)' : 'var(--manim-blue-soft)',
                borderColor: copied ? 'var(--manim-emerald)' : 'var(--manim-blue)',
                color: copied ? 'var(--manim-emerald)' : 'var(--manim-blue)',
              }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? '已复制 AI 规范提示词' : '一键复制给 AI 的规范'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div
          className="px-5 py-2 border-b flex items-center gap-2 shrink-0"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
        >
          <button
            onClick={() => setTab('syntax')}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            style={{
              background: tab === 'syntax' ? 'var(--manim-blue-soft)' : 'transparent',
              color: tab === 'syntax' ? 'var(--manim-blue)' : 'var(--text-secondary)',
            }}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>指令速查与示例</span>
          </button>
          <button
            onClick={() => setTab('ai_prompt')}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            style={{
              background: tab === 'ai_prompt' ? 'var(--manim-gold-soft)' : 'transparent',
              color: tab === 'ai_prompt' ? 'var(--manim-gold)' : 'var(--text-secondary)',
            }}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>给其他 AI 的完整 Prompt 规范</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'syntax' ? (
            <div className="space-y-3.5">
              <div
                className="rounded-xl p-3 border flex items-start gap-2.5 text-[11.5px] leading-relaxed"
                style={{
                  background: 'var(--manim-gold-soft)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--manim-gold)' }} />
                <div>
                  <strong>黄金编写技巧：</strong>控制数组 5~8 项、树/图 5~7 节点、总步数 40~180 步；每行只做一件事，所有{' '}
                  <code className="font-mono-code">if/while/for</code> 使用多行花括号；结构体主显示字段命名为{' '}
                  <code className="font-mono-code">val</code> 或 <code className="font-mono-code">weight</code> 放首位；二维{' '}
                  <code className="font-mono-code">vector</code> 记得加 <code className="font-mono-code">//@viz graph</code> 或{' '}
                  <code className="font-mono-code">//@viz matrix</code>。完整文档见项目根目录 <code className="font-mono-code">FLOW_SPEC.md</code>。
                </div>
              </div>

              {EXAMPLES.map((item) => (
                <div
                  key={item.tag}
                  className="rounded-xl p-3.5 border"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {item.title}
                    </span>
                    <span
                      className="text-[10.5px] font-mono-code px-2 py-0.5 rounded-md font-semibold shrink-0"
                      style={{ background: 'var(--manim-blue-soft)', color: 'var(--manim-blue)' }}
                    >
                      {item.tag}
                    </span>
                  </div>
                  <p className="text-[11.5px] leading-relaxed mb-2" style={{ color: 'var(--text-secondary)' }}>
                    {item.desc}
                  </p>
                  <pre
                    className="m-0 p-2.5 rounded-lg text-[11px] font-mono-code overflow-x-auto leading-relaxed"
                    style={{ background: 'var(--bg-surface-solid)', color: 'var(--manim-emerald)' }}
                  >
                    {item.code}
                  </pre>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  点击右上角「一键复制给 AI 的规范」，粘贴给 ChatGPT / Claude / Gemini / DeepSeek 并填上算法名称即可生成高质量演示代码：
                </p>
              </div>
              <pre
                className="m-0 p-4 rounded-xl text-[11.5px] font-mono-code whitespace-pre-wrap leading-relaxed border select-text"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {AI_PROMPT_SPEC}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
