# CppFlow — C++ 数据结构与算法流动可视化

CppFlow 是一个面向数据结构与算法教学的 C++ 代码运行可视化网页应用，采用 **Manim 演播室暗黑风** 与 **浅色课件模式** 双主题设计，借助真实 `g++` 编译与 `gdb` Python API 逐行采集内存与容器轨迹，将标准 C++ 代码实时转化为流畅精美的矢量动画。

## 核心特性

- **2/3 + 1/3 教学分屏**：左侧 2/3 为无限缩放/平移的 SVG 矢量交互画布（双尺度 Manim 坐标网格），右侧 1/3 为深度定制暗/亮演播室主题的 Monaco C++ 编辑器（支持行断点、`//@flow` 注释柔化、C++17/C++20 切换与可点击编译诊断）与可调高度的 `stdin/stdout` 面板。
- **两段式精准动画衔接**：每次步进先由右侧代码高亮平滑移动至下一执行行，紧接着左侧画布演绎该行对应的数据流动效（交换弧线与彗星光球飞跃、数组卡片/柱状视图切换、DP 矩阵行列准星与双源能量流、指针断裂重连、哈夫曼叶节点字符徽标、动力学出入栈/队与无向/带权图探测火花）。
- **混合自由拖拽 & 实时路径**：单个节点与整组结构均可自由拖动并固定在落点，所有边、指针箭头和动画路径均按实时坐标动态生成；支持一键「整理布局」、隐藏浮窗（`H`）和自适应居中缩放。
- **精简节点 + 悬停透视 & 角色联动**：节点只展示主值保持清爽，光标悬停弹出自适应边界的毛玻璃透视卡；悬停左侧「变量角色看板」可实时点亮画布对应游标。
- **三层数据结构识别 & 32 大精选预设**：内置 32 套覆盖完整数据结构与算法课程体系的精选预设（6 大排序、双指针/滑动窗口/KMP/荷兰国旗、单双链表/判环/合并、BST/哈夫曼/层序/LCA、BFS/DFS/Dijkstra/拓扑排序/Prim MST、背包/LCS/编辑距离/LIS 动态规划、单调栈/括号匹配、哈希表与回溯），支持分类检索、自动启发式识别 + 画布一键切换视图 + `//@viz` / `//@flow` 注释指令。
- **演播室时间轴与导出**：带彩色事件微缩图与悬停预览的时间轴、可点击跳转的顶部阶段进度条、关键帧快进（`Shift+←/→`）、循环播放、断点自动暂停、全屏讲课模式（`F`）、快捷键速查、高清 PNG / 矢量 SVG 导出及带实时计时的 WebM 视频录制。

## 快速启动

环境要求：`g++`、`gdb`（带 Python 支持）、`Python 3.10+`、`Node.js 18+`。

### 一键启动（Windows PowerShell）

```powershell
.\start.ps1
```

### 手动分别启动

1. 启动后端（FastAPI + GDB Python 追踪器）：

```powershell
cd backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

2. 启动前端（Vite + React + TypeScript）：

```powershell
cd frontend
npm install
npm run dev
```

打开浏览器访问 `http://localhost:5173`。

### 打包为免安装绿色便携版（任意 Windows 电脑离线即用）

执行一键打包脚本，自动封装离线 Monaco 前端、`CppFlow.exe` 与瘦身版 MinGW64 工具链：

```powershell
.\build_portable.ps1        # 输出到 dist_portable\CppFlow-Portable\
.\build_portable.ps1 -Zip   # 额外生成 dist_portable\CppFlow-Portable-win64.zip
```

将 `dist_portable\CppFlow-Portable\` 拷贝到任意未安装 Python / Node.js / MinGW 的 Windows 电脑，双击 `CppFlow.exe` 即可离线运行。

## 轻量视图注释（可选）

对于存在语义歧义的二维容器（例如 `vector<vector<int>>` 既可以是 DP 矩阵也可以是邻接表），可以在声明行尾或上一行添加注释：

```cpp
vector<vector<int>> adj = { {1, 2}, {0, 3} }; //@viz graph
vector<vector<int>> dp(n + 1, vector<int>(m + 1, 0)); //@viz matrix
```

也可以直接在画布的容器标题旁点击「转为图视图 / 矩阵视图」实时切换。
