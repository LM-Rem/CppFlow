# CppFlow — C++ 数据结构与算法流动可视化

CppFlow 是一个面向数据结构与算法教学的 C++ 代码运行可视化网页应用，采用 **Manim 演播室暗黑风** 与 **浅色课件模式** 双主题设计，借助真实 `g++` 编译与 `gdb` Python API 逐行采集内存与容器轨迹，将标准 C++ 代码实时转化为流畅精美的矢量动画。

## 核心特性

- **2/3 + 1/3 教学分屏**：左侧 2/3 为无限缩放/平移的 SVG 矢量交互画布，右侧 1/3 为 Monaco C++ 编辑器与 `stdin/stdout`/编译诊断面板。
- **两段式精准动画衔接**：每次步进先由右侧代码高亮平滑移动至下一执行行，紧接着左侧画布演绎该行对应的数据流动效（交换弧线与光球飞跃、指针贝塞尔描边重连、节点生长脉冲、BFS/DFS 染色波纹等）。
- **混合自由拖拽 & 实时路径**：单个节点与整组结构均可自由拖动并固定在落点，所有边、指针箭头和动画路径均按实时坐标动态生成；支持一键「整理布局」和自适应缩放。
- **精简节点 + 悬停透视**：节点只展示主值保持清爽，光标悬停弹出毛玻璃透视卡，预览完整结构体字段、C++ 类型与内存地址。
- **三层数据结构识别**：自动启发式识别（数组/`vector`、二维 DP 矩阵、栈、队列、单/双链表、二叉树/BST、图、哈希表）+ 画布一键切换视图（如矩阵 ↔ 图）+ 代码轻量注释指令（如 `//@viz graph`、`//@viz matrix`）。
- **演示与导出**：完整时间轴（前进/后退/调速/拖拽）、全屏讲课模式（`F`）、快捷键步进（`Space` / `←` / `→`）、导出当前帧高清 PNG / 矢量 SVG，以及浏览器端 WebM 视频录制。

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

## 轻量视图注释（可选）

对于存在语义歧义的二维容器（例如 `vector<vector<int>>` 既可以是 DP 矩阵也可以是邻接表），可以在声明行尾或上一行添加注释：

```cpp
vector<vector<int>> adj = { {1, 2}, {0, 3} }; //@viz graph
vector<vector<int>> dp(n + 1, vector<int>(m + 1, 0)); //@viz matrix
```

也可以直接在画布的容器标题旁点击「转为图视图 / 矩阵视图」实时切换。
