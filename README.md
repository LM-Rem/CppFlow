# CppFlow Studio — C++ 数据结构与算法流动可视化引擎

> 借助真实 `g++` 编译与 `gdb` Python API 逐行采集栈帧、堆区指针与 STL 容器快照，将任意标准 C++17 / C++20 代码实时转化为 **Manim 教学视频级矢量动画**。  
> 支持 **演播室暗黑风** 与 **暖纸课件浅色风** 双主题，内置 **32 套经典算法预设**，并可一键打包为 **100% 离线免安装 Windows 绿色软件**。

---

## 目录

- [核心特性](#核心特性)
- [内置 32 套精选算法预设](#内置-32-套精选算法预设)
- [快速启动（开发模式）](#快速启动开发模式)
- [一键打包 Windows 离线绿色便携版](#一键打包-windows-离线绿色便携版)
- [快捷键速查](#快捷键速查)
- [轻量教学注释规范（`//@viz` 与 `//@flow`）](#轻量教学注释规范viz-与-flow)
- [技术架构与项目目录](#技术架构与项目目录)
- [安全限制与常见问题](#安全限制与常见问题)

---

## 核心特性

### 1. 演播室级视觉与两段式动画编排
- **2/3 + 1/3 自由可调分屏**：左侧为无限缩放/平移的双尺度 Manim 坐标网格 SVG 舞台，右侧为定制演播室主题的 Monaco C++ 编辑器与可调高度的 `stdout / stdin / 诊断` 抽屉。
- **两段式精准同步**：每次步进先由右侧代码行高亮平滑移动至下一执行行（`code_glide`），紧接着左侧舞台以 60fps 演绎该行对应的数据流动效（`canvas_animate`），代码与画面严格对齐。
- **全数据结构定制动效**：
  - **数组 / `vector`**：彗星拖尾双弧线交换光球、元素变更上浮增量徽标、**卡片视图 ↔ 柱状视图**一键切换、动态语义分区色带（`zone`）与聚光灯聚焦（`focus`）、堆指针数组自动解析为 `→节点值`。
  - **二维矩阵 / DP 表**：实时行列准星高亮带、热力底色渐变、双源/三源发光数据流能量弧（`transfer`）与顶部防遮挡公式胶囊。
  - **单/双链表**：改链瞬间旧指针红虚线断裂 + 新指针金光火花绘制，多栈指针自动多通道防碰撞避让。
  - **二叉树 / 森林**：支持多棵独立子树森林同屏合并（如哈夫曼树）、叶节点字符副徽标（`A`–`E`）、递归祖先路径高亮与节点生长冲击波。
  - **图结构（无向图 / 有向图 / 带权图）**：自动去重无向边、探测边 `(u, v)` 金光流动火花、开扇区最短距离 `d=X` / `d=∞` 防重叠徽标、`visited` 自动染色联动。
  - **栈 / 队列 / 哈希表**：动力学下落入栈与上浮出栈、右滑入队与左滑出队、哈希表键值对映射描边与命中脉冲。

### 2. 混合自由拖拽、悬停透视与角色联动
- **任意元素可自由拖拽**：单个节点、单元格或整组容器均可自由拖动固定，所有贝塞尔边、指针箭头与交换弧线均按实时坐标动态重算；支持一键「整理布局」和自适应居中缩放。
- **精简节点 + 毛玻璃透视卡**：节点默认只展示主值保持画面清爽，悬停任意节点/元素即弹出自适应边界的透视卡，预览完整结构体字段、C++ 类型与内存地址。
- **持久防闪烁变量角色看板**：自动贴合变量数量高度，悬停看板中的变量可实时点亮画布对应游标或指针。

### 3. 专业代码调试体验与讲课演播工具
- **完整本地 C++ 文件编辑与最近 10 个文件记录**：支持原生系统对话框**新建 / 打开 / 保存 / 另存为 / 重新加载**本地 `.cpp` 文件与拖拽导入，自动持久化记录**最近 10 个文件**一键快开（含路径、时间戳、文件失效检测与管理），未保存修改配有状态提示与防丢失确认弹窗。
- **深度定制 Monaco 编辑器**：专属 `cppflow-dark` / `cppflow-light` 双主题、**点击行号左槽设置断点**（自动播放命中时自动暂停）、查找替换（`Ctrl+F`）、一键柔化 `//@flow` 注释聚焦纯 C++ 代码、`C++17 / C++20` 切换、字号调节与**可点击跳转的编译错误定位**。
- **电影级时间轴与导航**：彩色事件微缩图（一眼定位交换、状态转移、真假分支与阶段切换）、悬停时间轴实时预览任意步骤、顶部阶段进度条支持点击跳转、关键帧跳步与循环播放。
- **演示与一键导出**：支持全屏讲课模式（`F`）、浮窗显隐（`H`）、高清 2x PNG / 自包含矢量 SVG 导出，以及带实时计时器（`REC mm:ss`）的浏览器端 WebM 录屏。

---

## 内置 32 套精选算法预设

在顶部「预设案例 (32)」画廊中支持按 **8 大分类筛选** 或 **关键词实时检索**：

| 分类 | 数量 | 包含算法 |
| :--- | :---: | :--- |
| **排序算法** | 6 | 快速排序 (QuickSort)、冒泡排序 (Bubble Sort)、插入排序 (Insertion Sort)、归并排序 (Merge Sort)、堆排序 (Heap Sort)、计数排序 (Counting Sort) |
| **数组与双指针** | 5 | 二分查找 (Binary Search)、滑动窗口：最短达标子数组、盛最多水的容器 (双指针贪心)、荷兰国旗三色排序 (三指针)、KMP 字符串匹配 (Next 前缀表) |
| **链表与指针** | 4 | 单链表原地反转、双向链表节点插入与连接、链表环检测 (Floyd 快慢指针)、合并两个有序链表 |
| **树与递归** | 4 | 二叉搜索树构建与中序遍历、哈夫曼树构建与编码 (Huffman)、二叉树层序遍历 (BFS + 队列)、二叉搜索树最近公共祖先 (LCA) |
| **图论算法** | 5 | 图的广度优先搜索 (BFS)、Dijkstra 最短路径 (带权图)、图的深度优先搜索 (DFS 递归回溯)、拓扑排序 (Kahn 算法 / DAG)、Prim 最小生成树 (MST 贪心) |
| **动态规划** | 4 | 0-1 背包动态规划 (2D DP)、最长公共子序列 (LCS 2D DP)、编辑距离 (Levenshtein 2D DP)、最长递增子序列 (LIS 1D DP) |
| **栈与队列** | 2 | 单调栈：下一个更大元素、有效括号匹配检验 (栈 Stack) |
| **哈希与回溯** | 2 | 两数之和 (Hash Map)、回溯算法：生成全部子集 (Backtracking) |

---

## 快速启动（开发模式）

### 环境要求
- **C++ 工具链**：`g++` 与 **带 Python 支持的 `gdb`**（推荐 64 位 MinGW-w64 / WinLibs，且已加入系统 `PATH`）
- **后端**：`Python 3.10+`
- **前端**：`Node.js 18+`

### 方式一：一键启动（Windows PowerShell）

首次运行前安装依赖：

```powershell
pip install -r backend\requirements.txt
cd frontend
npm install
cd ..
```

随后一键启动前后端：

```powershell
.\start.ps1
```

打开浏览器访问 `http://localhost:5173`。

### 方式二：手动分别启动

1. 启动后端（FastAPI + GDB Python 追踪器）：
   ```powershell
   cd backend
   python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
   ```
2. 启动前端（Vite + React + TypeScript）：
   ```powershell
   cd frontend
   npm run dev
   ```

---

## 一键打包 Windows 离线绿色便携版

CppFlow 内置完整的离线绿色化打包方案：前端 Monaco 编辑器完全本地打包（**0 外部 CDN 请求**），后端通过 PyInstaller 封装为独立 `CppFlow.exe`，并自动随包携带瘦身版 MinGW64（含 `g++` + 带 Python 的 `gdb`）。

### 打包步骤

首次打包安装 PyInstaller：

```powershell
python -m pip install pyinstaller
```

在项目根目录执行：

```powershell
# 生成绿色免安装文件夹：dist_portable\CppFlow-Portable\
.\build_portable.ps1

# 生成轻量热更新包（~15 MB，不含 MinGW 工具链，适合同步上传 Gitee 与 GitHub Release）：
.\build_portable.ps1 -UpdateZip

# 同时生成首次完整便携压缩包 + 轻量热更新包及 SHA256 校验文件：
.\build_portable.ps1 -Zip -UpdateZip

# 如需手动指定 MinGW64 路径：
.\build_portable.ps1 -MingwDir "D:\Code\mingw64" -Zip -UpdateZip
```

### 绿色版运行与在线更新方式
1. 将 `dist_portable\CppFlow-Portable\` 拷贝到任意 64 位 Windows 10/11 电脑（**无需安装 Python、Node.js、MinGW，无需联网，无需配置环境变量**）。
2. 双击 `CppFlow.exe`：程序自动探测空闲端口（`8000~8100`）并自动打开默认浏览器进入界面。
3. **在线一键热更新（Gitee 优先 + GitHub 回退）**：点击顶部右上角「检查更新」图标，可自动检测最新 Release，仅下载约 **15 MB** 的轻量更新包并校验 `SHA256`，原地替换更新后自动重启（完整保留本地 `toolchain/` 与 `.cppflow/` 最近文件记录）。
4. 关闭黑色状态窗口即可彻底退出并自动清理本地 `.cache` 临时目录；删除文件夹即完成卸载。
5. 可选命令行参数：
   ```powershell
   CppFlow.exe --port 8080       # 指定端口
   CppFlow.exe --no-browser      # 仅启动服务，不自动打开浏览器
   ```

---

## 快捷键速查

| 快捷键 | 功能说明 |
| :--- | :--- |
| `Space` | 自动播放 / 暂停动画 |
| `←` / `→` | 后退 / 前进一步（触发两段式代码与画布动画） |
| `Shift + ←` / `Shift + →` | 跳转至上一 / 下一关键事件（交换、转移、分支、阶段切换等） |
| `Home` / `End` | 回到第 1 步（算法导览卡） / 跳至末尾 |
| `Ctrl + O` | 打开本地 `.cpp` 源文件 |
| `Ctrl + S` / `Ctrl + Shift + S` | 保存当前文件 / 另存为 `.cpp` 文件 |
| `Ctrl + Alt + N` | 新建空白 C++ 文件 |
| `Ctrl + Enter` | 编译运行当前 C++ 代码并生成新动画（编辑器聚焦时同样有效） |
| `F` | 切换全屏讲课模式 |
| `H` | 显示 / 隐藏左侧角色看板与调用栈浮窗 |
| 点击行号左侧槽位 | 添加 / 取消断点（自动播放到达断点自动暂停） |

---

## 轻量教学注释规范（`//@viz` 与 `//@flow`）

所有指令均为标准 C++ 单行注释，**100% 不影响 `g++` 编译运行**。

### 1. 视图指令 `//@viz`
对于存在语义歧义的二维容器（如 `vector<vector<int>>` 既可以是 DP 矩阵也可以是图邻接表），可在声明处添加标注，也可直接在画布标题旁一键切换：

```cpp
vector<vector<int>> adj = { {1, 2}, {0, 3} }; //@viz graph
vector<vector<int>> dp(n + 1, vector<int>(m + 1, 0)); //@viz matrix
```

### 2. 故事级教学动画指令 `//@flow`
支持 `title`、`phases` / `phase`、`var`、`zone`、`focus`、`check`、`transfer`、`step` 等完整教学语义指令：

```cpp
//@flow title 二分查找 | 每步比较中点 mid 将搜索区间减半
//@flow phases 确定中点 | 比较目标 | 收缩区间
//@flow var mid "中点下标" color=gold desc="区间正中位置"
//@flow focus arr[low..high]
//@flow zone arr [low..high] "有效搜索区间" color=blue
//@flow check "中点 {arr[mid]} 是否等于 {target}？" compare=arr[mid],target true="命中！" false="继续二分"
//@flow transfer dp[i-1][c], dp[i-1][c-w] -> dp[i][c] label="max(不选, 选)" color=emerald
```

完整规范及可直接复制给任意 AI 生成高质量演示代码的 Prompt 模板，请参阅 [FLOW_SPEC.md](./FLOW_SPEC.md) 或点击应用顶部「**@flow 规范**」按钮。

---

## 技术架构与项目目录

```text
CppFlow/
├── backend/                     # FastAPI 后端与真实 GDB Python 追踪引擎
│   ├── main.py                  # REST API (/api/health, /api/presets, /api/trace) + 静态托管
│   ├── portable_launcher.py     # 绿色版启动入口（自动端口、UTF-8 控制台、自动弹浏览器）
│   ├── runtime_paths.py         # 开发/冻结模式路径解析与便携 MinGW64 优先探测
│   ├── compiler.py              # 安全静态检查、g++ -g -O0 编译与无窗子进程调度
│   ├── gdb_tracer.py            # 注入 GDB 运行的逐行栈帧/堆结构体/STL 容器采集器
│   ├── trace_analyzer.py        # 视觉实体构建、语义 Diff 推导与中文解说生成
│   ├── flow_spec.py             # //@flow 指令解析、动态表达式求值与条件真假判定
│   ├── presets.py               # 核心算法预设与 8 大分类注册表
│   ├── presets_extra.py         # 扩展算法预设库（合计 32 套）
│   └── models.py                # Pydantic 数据协议定义
├── frontend/                    # React 19 + TypeScript + Tailwind CSS v4 + Vite 6
│   ├── src/
│   │   ├── App.tsx              # 两段式动画编排、断点/快捷键控制与全局状态
│   │   ├── monacoSetup.ts       # Monaco Editor 100% 离线本地化打包配置
│   │   ├── components/          # TopBar, CanvasStage, CodePanel, PlaybackBar 等核心 UI
│   │   │   └── renderers/       # Array, Matrix, LinkedList, Tree, Graph, StackQueue, HashMap, CinemaOverlay
│   │   ├── engine/              # layoutEngine, bezierMath, labelPlacer, exportEngine
│   │   └── types/trace.ts       # 前后端共享轨迹 TypeScript 类型定义
├── build_portable.ps1           # Windows 离线绿色便携版一键打包脚本
├── start.ps1                    # 本地开发环境一键启动脚本
└── FLOW_SPEC.md                 # StorySpec (//@flow + //@viz) 完整编写规范
```

---

## 安全限制与常见问题

- **安全沙箱限制**：为防止误执行危险代码，后端会拦截 `<windows.h>`、`<fstream>`、`<filesystem>`、`<sys/socket.h>` 以及 `system()`、`popen()`、`fork()`、`exec*()`、`remove()`、`unlink()` 等调用；单次运行默认上限 `800` 步（单步教学最佳规模建议 40~180 步）。
- **STL 容器内容显示为空怎么办？**  
  请确认所用 `gdb` 编译时已开启 Python 支持并自带 libstdc++ pretty-printers（可使用 `gdb --configuration` 查看 `--with-python`）。使用本项目 `build_portable.ps1` 打出的绿色版已内置完整可用的 MinGW64 工具链，无此问题。
- **部分杀毒软件提示拦截临时 `.exe`？**  
  由于 CppFlow 会在后台调用 `g++` 真实编译用户 C++ 代码并由 `gdb` 调试运行，极少数安全软件可能对临时生成的 `prog.exe` 触发启发式提醒；将 `CppFlow-Portable` 目录加入白名单即可流畅运行。
