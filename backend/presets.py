from __future__ import annotations
from typing import List
from models import PresetItem
from presets_extra import EXTRA_PRESETS

BASE_PRESETS: List[PresetItem] = [
    PresetItem(
        id="quicksort",
        title="快速排序 (QuickSort)",
        category="排序算法",
        description="聚光灯聚焦当前分区区间，实时标出「≤基准区」「>基准区」、真假比较结论印章与交换飞行光球。",
        tags=["数组", "双指针分区", "动态区间", "比较结论"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 快速排序 (QuickSort) | 每轮选末尾元素作基准，将区间分为「≤基准区」与「>基准区」，再把基准归位
//@flow phases 选定基准 | 双指针扫描分区 | 基准归位 | 递归左右子区间
//@flow var pivot "基准标尺" color=gold desc="本轮分区参照值，用来把区间按大小一分为二"
//@flow var low "当前左界" color=blue desc="正在处理的子区间左端点"
//@flow var high "当前右界" color=violet desc="正在处理的子区间右端点（也是基准位置）"
//@flow var i "≤基准区右界" color=emerald desc="保证 arr[low..i] 里的元素全部 ≤ pivot"
//@flow var j "扫描指针" color=cyan desc="从左向右逐个检查元素是否 ≤ pivot"
//@flow focus arr[low..high]
//@flow zone arr [low..i] "≤ 基准区" color=emerald
//@flow zone arr [i+1..j-1] "> 基准区" color=rose
//@flow zone arr [high..high] "基准 pivot" color=gold style=bracket

int partition(vector<int>& arr, int low, int high) {
    //@flow phase 选定基准
    //@flow step "选定区间末尾 arr[{high}] = {arr[high]} 作为本轮基准 pivot"
    int pivot = arr[high];
    //@flow step "初始化「≤基准区」为空，右边界 i 设为 {low} - 1"
    int i = low - 1;
    //@flow phase 双指针扫描分区
    for (int j = low; j < high; ++j) {
        //@flow check "检查 arr[{j}] ({arr[j]}) 是否 ≤ 基准 {pivot}？" compare=arr[j],pivot true="归入左侧「≤基准区」，准备交换！" false="大于基准，留在「>基准区」，继续右移"
        if (arr[j] <= pivot) {
            ++i;
            //@flow step "将 {arr[j]} 换入左侧「≤基准区」位置 [{i}]"
            swap(arr[i], arr[j]);
        }
    }
    //@flow phase 基准归位
    //@flow step "扫描结束！将基准 {arr[high]} 换到分界点 [{i+1}] 永久归位"
    swap(arr[i + 1], arr[high]);
    return i + 1;
}

void quickSort(vector<int>& arr, int low, int high) {
    //@flow phase 递归左右子区间
    //@flow check "当前子区间 [{low}..{high}] 是否至少有 2 个元素？" true="区间有效，继续分区排序" false="区间长度 ≤ 1，已有序直接返回"
    if (low < high) {
        int p = partition(arr, low, high);
        quickSort(arr, low, p - 1);
        quickSort(arr, p + 1, high);
    }
}

int main() {
    vector<int> arr = {38, 17, 52, 9, 44, 23, 31};
    quickSort(arr, 0, (int)arr.size() - 1);
    for (int x : arr) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="linked_list_reverse",
        title="单链表原地反转",
        category="链表与指针",
        description="三指针角色清晰锁定，反转瞬间旧箭头红虚线断裂、新箭头金光绘制，彻底看懂防断链逻辑。",
        tags=["链表", "断链重连", "三指针"],
        code="""#include <iostream>
using namespace std;

//@flow title 单链表原地反转 | 用 prev / curr / nextNode 三指针逐个翻转 next 指向，原地逆转链表
//@flow phases 构建链表 | 逐节点翻转指向 | 输出反转结果
//@flow var prev "已反转头" color=emerald desc="指向已经完成反转的那一半链表的头节点"
//@flow var curr "当前待翻转" color=gold desc="当前正准备改变 next 指向的目标节点"
//@flow var nextNode "防断链暂存" color=rose desc="改链前提前记住后继节点，防止后续链表丢失"
//@flow var head "链表总入口" color=blue desc="指向整条链表的头节点"

struct ListNode {
    int val;
    ListNode* next;
    ListNode(int v) : val(v), next(nullptr) {}
};

ListNode* reverseList(ListNode* head) {
    //@flow phase 逐节点翻转指向
    //@flow step "初始化「已反转区」为空：prev = nullptr"
    ListNode* prev = nullptr;
    //@flow step "curr 从原表头 ({head->val}) 开始向右逐个翻转"
    ListNode* curr = head;
    //@flow check "还有待翻转的节点吗（curr != nullptr）？" true="还有节点，继续翻转当前节点" false="全部翻转完成！prev 即为新表头"
    while (curr != nullptr) {
        //@flow step "关键防断链：用 nextNode 提前锁住 curr({curr->val}) 的后继"
        ListNode* nextNode = curr->next;
        //@flow step "翻转核心！断开原后继，让节点({curr->val})->next 反向指向 prev"
        curr->next = prev;
        //@flow step "「已反转区」前进一步：prev 移至 ({curr->val})"
        prev = curr;
        //@flow step "「待反转区」前进一步：curr 移向暂存的 nextNode"
        curr = nextNode;
    }
    return prev;
}

int main() {
    //@flow phase 构建链表
    ListNode* head = new ListNode(10);
    head->next = new ListNode(20);
    head->next->next = new ListNode(30);
    head->next->next->next = new ListNode(40);

    head = reverseList(head);

    //@flow phase 输出反转结果
    ListNode* p = head;
    while (p != nullptr) {
        cout << p->val << " ";
        p = p->next;
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="bst_insert",
        title="二叉搜索树构建与中序遍历",
        category="树与递归",
        description="每步插入展示「val 与当前节点大小比较」真假决策，直观理解左小右大生长与中序有序输出。",
        tags=["二叉树", "BST", "大小比较", "递归"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title 二叉搜索树 (BST) | 任意节点满足「左子树 < 根 < 右子树」，中序遍历即得有序序列
//@flow phases 逐键插入构建 | 中序遍历输出
//@flow var k "当前待插入值" color=gold desc="从 keys 数组中取出准备插入 BST 的数值"
//@flow var val "递归携带值" color=gold desc="正在沿树向下寻找落脚点的目标数值"
//@flow var root "当前访问节点" color=emerald desc="递归当前停留的二叉树节点指针"

struct TreeNode {
    int val;
    TreeNode* left;
    TreeNode* right;
    TreeNode(int v) : val(v), left(nullptr), right(nullptr) {}
};

TreeNode* insertNode(TreeNode* root, int val) {
    //@flow check "当前落点是否为空（root == nullptr）？" true="找到空位！在此新建叶子节点" false="当前位置已有节点，需比较大小决定左右"
    if (root == nullptr) {
        //@flow step "在空位创建新树节点 ({val})"
        return new TreeNode(val);
    }
    //@flow check "比较待插入值 {val} 与当前节点 {root->val}：是否更小？" compare=val,root->val true="{val} < {root->val}，走左子树寻找" false="{val} ≥ {root->val}，走右子树寻找"
    if (val < root->val) {
        root->left = insertNode(root->left, val);
    } else {
        root->right = insertNode(root->right, val);
    }
    return root;
}

void inorder(TreeNode* root) {
    //@flow phase 中序遍历输出
    if (root == nullptr) return;
    inorder(root->left);
    //@flow step "中序访问并输出节点 ({root->val})"
    cout << root->val << " ";
    inorder(root->right);
}

int main() {
    //@flow phase 逐键插入构建
    TreeNode* root = nullptr;
    vector<int> keys = {50, 30, 70, 20, 40, 60, 80};
    for (int k : keys) {
        root = insertNode(root, k);
    }
    inorder(root);
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="huffman_tree",
        title="哈夫曼树构建与编码 (Huffman)",
        category="树与递归",
        description="贪心策略每轮从森林中挑出权值最小的两棵树合并为新节点，直观演示森林一步步生长为最优前缀编码树。",
        tags=["哈夫曼树", "贪心", "森林合并", "二叉树"],
        code="""#include <iostream>
#include <vector>
#include <string>
using namespace std;

//@flow title 哈夫曼树构建 (Huffman Tree) | 贪心策略：每轮从森林中选出权值最小的两棵树合并，直至合成唯一最优二叉树
//@flow phases 初始化叶子森林 | 选取两棵最小权值树 | 合并生成新父节点 | 生成哈夫曼编码
//@flow var min1 "最小树下标" color=emerald desc="当前森林中权值第 1 小的树根位置"
//@flow var min2 "次小树下标" color=cyan desc="当前森林中权值第 2 小的树根位置"
//@flow var leftChild "左子树(最小)" color=emerald desc="被选出的权值最小节点，作为新父节点的左孩子"
//@flow var rightChild "右子树(次小)" color=cyan desc="被选出的权值次小节点，作为新父节点的右孩子"
//@flow var parent "合并新节点" color=gold desc="新生成的内部父节点，权值等于左右孩子权值之和"

struct HuffNode {
    int weight;
    char ch;
    HuffNode* left;
    HuffNode* right;
    HuffNode(int w, char c = '#', HuffNode* l = nullptr, HuffNode* r = nullptr)
        : weight(w), ch(c), left(l), right(r) {}
};

void printCodes(HuffNode* root, string code) {
    //@flow phase 生成哈夫曼编码
    if (root == nullptr) return;
    //@flow check "当前节点 ({root->weight}) 是否为叶子节点？" true="到达叶子节点！输出对应的哈夫曼编码" false="内部节点，继续向左(0)向右(1)递归"
    if (root->left == nullptr && root->right == nullptr) {
        //@flow step "叶子 {root->ch} (权值 {root->weight}) 编码确定！"
        cout << root->ch << "(" << root->weight << "): " << code << endl;
        return;
    }
    printCodes(root->left, code + "0");
    printCodes(root->right, code + "1");
}

int main() {
    //@flow phase 初始化叶子森林
    vector<char> chars = {'A', 'B', 'C', 'D', 'E'};
    vector<int> freqs  = {5, 9, 12, 13, 16};
    vector<HuffNode*> forest;

    for (int i = 0; i < (int)freqs.size(); ++i) {
        //@flow step "为字符 {chars[i]} (频次 {freqs[i]}) 创建独立叶子节点加入森林"
        forest.push_back(new HuffNode(freqs[i], chars[i]));
    }

    //@flow check "森林中是否还剩超过 1 棵树需要合并？" true="还有多棵树，继续选出权值最小的两棵合并" false="森林已合二为一！哈夫曼树构建完成"
    while (forest.size() > 1) {
        //@flow phase 选取两棵最小权值树
        int min1 = 0;
        for (int i = 1; i < (int)forest.size(); ++i) {
            if (forest[i]->weight < forest[min1]->weight) {
                min1 = i;
            }
        }
        HuffNode* leftChild = forest[min1];
        forest.erase(forest.begin() + min1);

        int min2 = 0;
        for (int i = 1; i < (int)forest.size(); ++i) {
            if (forest[i]->weight < forest[min2]->weight) {
                min2 = i;
            }
        }
        HuffNode* rightChild = forest[min2];
        forest.erase(forest.begin() + min2);

        //@flow phase 合并生成新父节点
        int sumWeight = leftChild->weight + rightChild->weight;
        //@flow step "贪心合并！新建父节点 ({sumWeight}) = 左({leftChild->weight}) + 右({rightChild->weight})"
        HuffNode* parent = new HuffNode(sumWeight, '#', leftChild, rightChild);
        forest.push_back(parent);
    }

    HuffNode* root = forest[0];
    printCodes(root, "");
    return 0;
}
""",
    ),
    PresetItem(
        id="graph_bfs",
        title="图的广度优先搜索 (BFS)",
        category="图论算法",
        description="队列驱动按层扩散：出队顶点 u 发出脉冲探测邻居 v，自动判定是否已访问并更新最短距离 d。",
        tags=["图", "BFS", "队列", "按层扩散"],
        code="""#include <iostream>
#include <vector>
#include <queue>
using namespace std;

//@flow title 广度优先搜索 (BFS) | 借助队列按距离由近及远逐层扩散，首次到达即最短路
//@flow phases 初始化起点 | 队首出队扩展 | 探测未访问邻居
//@flow var u "当前中心点" color=gold desc="刚从队列弹出、正在向四周探测邻居的顶点"
//@flow var v "被探测邻居" color=cyan desc="与顶点 u 直接相连、正在检查的相邻顶点"

int main() {
    //@flow phase 初始化起点
    int n = 6;
    vector<vector<int>> adj = { //@viz graph
        {1, 2},
        {0, 3, 4},
        {0, 4},
        {1, 5},
        {1, 2, 5},
        {3, 4}
    };
    vector<int> visited(n, 0);
    vector<int> dist(n, -1);
    queue<int> q;

    //@flow step "标记起点 0 已访问，距离 dist[0] = 0 并入队"
    visited[0] = 1;
    dist[0] = 0;
    q.push(0);

    //@flow check "队列 q 是否还有待扩展的顶点？" true="队列非空，取出队首继续扩散" false="队列已空，BFS 全部搜索完毕！"
    while (!q.empty()) {
        //@flow phase 队首出队扩展
        int u = q.front();
        //@flow step "顶点 {u}（距离 d={dist[u]}）出队，准备向外探测邻居"
        q.pop();
        cout << u << "(d=" << dist[u] << ") ";

        //@flow phase 探测未访问邻居
        for (int v : adj[u]) {
            //@flow check "邻居顶点 {v} 是否尚未访问？" compare=u,v true="首次发现顶点 {v}！染色并记录距离 +1" false="顶点 {v} 早已访问过，跳过避免重复"
            if (!visited[v]) {
                visited[v] = 1;
                //@flow transfer dist[u] -> dist[v] label="最短距 {dist[u]} + 1" color=emerald
                dist[v] = dist[u] + 1;
                //@flow step "将新发现的顶点 {v} 压入队尾，等待下一层扩散"
                q.push(v);
            }
        }
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="dp_knapsack",
        title="0-1 背包动态规划 (2D DP)",
        category="动态规划",
        description="每一步状态转移发射双源能量流光弧，直连「不选」与「选」两个前驱格并展示 max 决策公式！",
        tags=["二维矩阵", "DP转移弧", "状态决策"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 0-1 背包动态规划 | 每个状态 dp[i][c] 在「不选第 i 件」和「选第 i 件」中取更大价值
//@flow phases 初始化 DP 表 | 逐物品逐容量填表
//@flow var i "第 i 件物品" color=blue desc="当前正在考虑是否装入背包的物品编号（1..n）"
//@flow var c "当前背包容量" color=cyan desc="当前子问题允许使用的最大承重"
//@flow var w "物品重量" color=rose desc="第 i 件物品需要占用的容量 weight[i-1]"
//@flow var v "物品价值" color=gold desc="装入第 i 件物品能获得的收益 value[i-1]"

int main() {
    //@flow phase 初始化 DP 表
    vector<int> weight = {2, 3, 4};
    vector<int> value  = {3, 4, 5};
    int cap = 5;
    int n = (int)weight.size();

    vector<vector<int>> dp(n + 1, vector<int>(cap + 1, 0)); //@viz matrix

    //@flow phase 逐物品逐容量填表
    for (int i = 1; i <= n; ++i) {
        int w = weight[i - 1];
        int v = value[i - 1];
        for (int c = 1; c <= cap; ++c) {
            //@flow check "当前容量 c={c} 是否装不下第 {i} 件物品（重量 w={w}）？" true="容量不足，只能继承正上方「不选」的结果" false="装得下！比较「不选」与「腾出空间选它」谁更值"
            if (c < w) {
                //@flow transfer dp[i-1][c] -> dp[i][c] label="装不下，继承上方 {dp[i-1][c]}" color=blue
                dp[i][c] = dp[i - 1][c];
            } else {
                //@flow transfer dp[i-1][c], dp[i-1][c-w] -> dp[i][c] label="max(不选={dp[i-1][c]}, 选={dp[i-1][c-w]}+{v})" color=emerald
                dp[i][c] = max(dp[i - 1][c], dp[i - 1][c - w] + v);
            }
        }
    }
    cout << "Max Value = " << dp[n][cap] << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="stack_queue",
        title="单调栈：下一个更大元素",
        category="栈与队列",
        description="栈中始终维护「尚未找到右侧更大值」的递减下标序列，遇到更大数时连环弹栈结算答案。",
        tags=["单调栈", "数组", "连环结算"],
        code="""#include <iostream>
#include <vector>
#include <stack>
using namespace std;

//@flow title 单调栈：下一个更大元素 | 栈保存「还没找到右边更大数」的下标，遇到更大元素立即弹栈结算
//@flow phases 扫描当前元素 | 弹栈结算答案 | 下标入栈等待
//@flow var i "当前扫描位置" color=blue desc="正在向右推进的数组下标，挑战栈顶元素"
//@flow var idx "被结算下标" color=rose desc="刚从栈顶弹出，它的下一个更大元素正是 nums[i]"

int main() {
    vector<int> nums = {2, 1, 5, 3, 6, 4};
    vector<int> ans(nums.size(), -1);
    stack<int> st;

    for (int i = 0; i < (int)nums.size(); ++i) {
        //@flow phase 扫描当前元素
        //@flow check "栈非空且当前数 nums[{i}]({nums[i]}) > 栈顶对应值？" true="当前数更大！弹出栈顶立即结算" false="不满足弹栈条件，准备将下标压栈"
        while (!st.empty() && nums[i] > nums[st.top()]) {
            //@flow phase 弹栈结算答案
            int idx = st.top();
            st.pop();
            //@flow transfer nums[i] -> ans[idx] label="结算 ans[{idx}] = {nums[i]}" color=emerald
            ans[idx] = nums[i];
        }
        //@flow phase 下标入栈等待
        //@flow step "下标 {i}（对应值 {nums[i]}）压入单调栈，等待右边更大的数"
        st.push(i);
    }

    for (int x : ans) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="hashmap_twosum",
        title="两数之和 (Hash Map)",
        category="哈希与回溯",
        description="一边扫描数组计算补数 need = target - nums[i]，一边用 O(1) 哈希表瞬间查找历史记录。",
        tags=["哈希表", "补数查找", "O(1)"],
        code="""#include <iostream>
#include <vector>
#include <unordered_map>
using namespace std;

//@flow title 两数之和 (Hash Map) | 用哈希表记住「见过的数值 → 下标」，每步 O(1) 查补数 need
//@flow phases 计算目标补数 | 哈希表 O(1) 查询 | 记入历史哈希表
//@flow var target "目标和" color=violet desc="希望凑出的两数相加之和"
//@flow var i "扫描下标" color=blue desc="当前正在考察的数组下标"
//@flow var need "所需补数" color=gold desc="target - nums[i]，只要历史表里有它就配对成功"

int main() {
    vector<int> nums = {11, 7, 15, 2, 9};
    int target = 9;
    unordered_map<int, int> seen;

    for (int i = 0; i < (int)nums.size(); ++i) {
        //@flow phase 计算目标补数
        //@flow step "当前 nums[{i}] = {nums[i]}，计算需要寻找的补数 need = {target} - {nums[i]}"
        int need = target - nums[i];
        //@flow phase 哈希表 O(1) 查询
        //@flow check "哈希表 seen 中是否已经存在补数 {need}？" true="命中！立刻找到配对下标，结束搜索" false="还没见过 {need}，把当前数存入哈希表"
        if (seen.count(need)) {
            cout << "Found: [" << seen[need] << ", " << i << "]" << endl;
            break;
        }
        //@flow phase 记入历史哈希表
        //@flow step "记录历史：seen[{nums[i]}] = {i}"
        seen[nums[i]] = i;
    }
    return 0;
}
""",
    ),
    PresetItem(
        id="binary_search",
        title="二分查找 (Binary Search)",
        category="数组与双指针",
        description="聚光灯每步精准折半收缩有效搜索区间，中点 mid 发射激光对比目标值，直观体会 O(log N) 对数收敛。",
        tags=["二分查找", "聚光灯折半", "O(log N)"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title 二分查找 (Binary Search) | 利用有序性，每轮比较中点 mid 将搜索空间直接砍掉一半
//@flow phases 确定中点 mid | 比较中点与目标 | 折半收缩区间
//@flow var low "搜索左界" color=blue desc="当前可能包含目标值的有效区间左端点"
//@flow var high "搜索右界" color=violet desc="当前可能包含目标值的有效区间右端点"
//@flow var mid "中点下标" color=gold desc="当前区间的正中间位置 low + (high - low) / 2"
//@flow var target "查找目标" color=emerald desc="希望在有序数组中定位的数值"
//@flow focus arr[low..high]
//@flow zone arr [low..high] "有效搜索区间" color=blue
//@flow zone arr [mid..mid] "当前中点" color=gold style=bracket

int main() {
    vector<int> arr = {4, 11, 18, 25, 31, 42, 56, 68};
    int target = 42;
    int low = 0;
    int high = (int)arr.size() - 1;
    int found = -1;

    //@flow check "有效搜索区间 [{low}..{high}] 是否仍然非空？" true="区间有效，继续取中点二分" false="区间为空，目标值不存在"
    while (low <= high) {
        //@flow phase 确定中点 mid
        //@flow step "计算区间 [{low}..{high}] 的正中下标 mid"
        int mid = low + (high - low) / 2;

        //@flow phase 比较中点与目标
        //@flow check "中点 arr[{mid}] ({arr[mid]}) 是否正好等于目标 {target}？" compare=arr[mid],target true="精准命中目标！立即记录下标 {mid} 并结束" false="不相等，根据大小关系舍弃一半区间"
        if (arr[mid] == target) {
            found = mid;
            break;
        }

        //@flow phase 折半收缩区间
        //@flow check "中点 {arr[mid]} 是否小于目标 {target}？" compare=arr[mid],target true="中点偏小，舍弃左半 [{low}..{mid}]，向右半寻找" false="中点偏大，舍弃右半 [{mid}..{high}]，向左半寻找"
        if (arr[mid] < target) {
            //@flow step "左界右移至 {mid+1}，彻底排除左半边"
            low = mid + 1;
        } else {
            //@flow step "右界左移至 {mid-1}，彻底排除右半边"
            high = mid - 1;
        }
    }

    cout << "Found target " << target << " at index " << found << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="sliding_window",
        title="滑动窗口：最短达标子数组",
        category="数组与双指针",
        description="弹性彩色区间带随 right 扩张、随 left 收缩，实时展示窗口和 winSum 如何在线性时间找到最短子数组。",
        tags=["滑动窗口", "双指针", "动态区间", "O(N)"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 滑动窗口：最短达标子数组 | 右指针扩张累加直到 ≥ target，再收缩左指针压榨出最短长度
//@flow phases 右端扩张入窗 | 检查达标并收缩左端 | 输出最优解
//@flow var left "窗口左界" color=blue desc="当前滑动窗口的左端点，达标后向右收缩"
//@flow var right "窗口右界" color=cyan desc="主动向右扫描、将新元素纳入窗口的指针"
//@flow var winSum "窗口当前和" color=gold desc="窗口 nums[left..right] 内全部元素的总和"
//@flow var target "达标阈值" color=violet desc="要求子数组元素之和至少达到的目标值"
//@flow var bestLen "最短长度" color=emerald desc="目前已发现的满足条件的最小窗口长度"
//@flow focus nums[left..right]
//@flow zone nums [left..right] "当前滑动窗口" color=gold

int main() {
    vector<int> nums = {2, 3, 1, 2, 4, 3};
    int target = 7;
    int left = 0;
    int winSum = 0;
    int bestLen = 999;

    for (int right = 0; right < (int)nums.size(); ++right) {
        //@flow phase 右端扩张入窗
        //@flow step "右界扩张纳入 nums[{right}] = {nums[right]}，窗口和变为 {winSum} + {nums[right]}"
        winSum += nums[right];

        //@flow phase 检查达标并收缩左端
        //@flow check "当前窗口和 {winSum} 是否 ≥ 目标 {target}？" compare=nums[right],target true="窗口达标！尝试更新最短长度并从左侧收缩" false="总和还不够 {target}，继续向右扩张"
        while (winSum >= target) {
            int curLen = right - left + 1;
            if (curLen < bestLen) {
                //@flow step "刷新纪录！窗口 [{left}..{right}] 长度仅 {curLen}，优于旧纪录 {bestLen}"
                bestLen = curLen;
            }
            //@flow step "收缩左界：移出 nums[{left}] = {nums[left]}，窗口和减去 {nums[left]}"
            winSum -= nums[left];
            ++left;
        }
    }

    //@flow phase 输出最优解
    cout << "Min Subarray Length = " << bestLen << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="dijkstra",
        title="Dijkstra 最短路径 (带权图)",
        category="图论算法",
        description="带权有向/无向图经典最短路：贪心锁定当前最近顶点 u，沿带权边松弛邻居 v 并发射绿色距离更新能量弧。",
        tags=["带权图", "Dijkstra", "贪心松弛", "最短路"],
        code="""#include <iostream>
#include <vector>
#include <utility>
using namespace std;

//@flow title Dijkstra 最短路径 | 每次贪心确定距离起点最近的未锁定顶点 u，用它松弛所有邻接边
//@flow phases 选出最近未锁定顶点 | 锁定顶点并探测带权边 | 边松弛更新最短距
//@flow var u "当前锁定顶点" color=gold desc="本轮选出的距离起点最近的未访问顶点"
//@flow var v "待松弛邻居" color=cyan desc="与 u 通过带权边相连的邻接顶点"
//@flow var cand "经 u 的新距离" color=emerald desc="从起点经由 u 再走边 (u,v) 到达 v 的候选总距离"

int main() {
    int n = 5;
    int INF = 999999;
    vector<vector<pair<int, int>>> adj = { //@viz graph
        {{1, 4}, {2, 1}},
        {{3, 1}},
        {{1, 2}, {3, 5}},
        {{4, 3}},
        {}
    };
    vector<int> dist(n, INF);
    vector<int> visited(n, 0);
    dist[0] = 0;

    for (int round = 0; round < n; ++round) {
        //@flow phase 选出最近未锁定顶点
        int u = -1;
        for (int i = 0; i < n; ++i) {
            if (!visited[i] && (u == -1 || dist[i] < dist[u])) {
                u = i;
            }
        }
        if (u == -1 || dist[u] == INF) {
            break;
        }

        //@flow phase 锁定顶点并探测带权边
        //@flow step "贪心锁定顶点 {u}！其最终最短距离确定为 d={dist[u]}"
        visited[u] = 1;
        cout << "Lock " << u << "(d=" << dist[u] << ") ";

        for (auto edge : adj[u]) {
            int v = edge.first;
            int w = edge.second;
            int cand = dist[u] + w;
            //@flow phase 边松弛更新最短距
            //@flow check "经顶点 {u} 到达 {v} 的距离 {cand} 是否优于当前 dist[{v}] ({dist[v]})？" compare=u,v true="找到更短路径！立即松弛 dist[{v}] = {cand}" false="没有更优，保持原距离不变"
            if (cand < dist[v]) {
                //@flow transfer dist[u] -> dist[v] label="松弛：{dist[u]} + {w} = {cand}" color=emerald
                dist[v] = cand;
            }
        }
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="doubly_linked_list",
        title="双向链表节点插入与连接",
        category="链表与指针",
        description="清晰展现四步指针接力（fresh->prev / fresh->next / node->next / after->prev）如何无缝插入新节点。",
        tags=["双链表", "双向指针", "四步重连"],
        code="""#include <iostream>
using namespace std;

//@flow title 双向链表节点插入 | 新节点先牵起前后两手，再让原前后节点改指向新节点
//@flow phases 构建初始双链表 | 插入新节点并重连四条指针 | 正向遍历输出
//@flow var node "插入位置前驱" color=blue desc="准备在其右侧插入新节点的基准节点"
//@flow var fresh "新建节点" color=emerald desc="刚在堆区创建、待接入双链表的新节点"
//@flow var after "原后继节点" color=violet desc="插入前原本紧跟在 node 后面的节点"

struct DNode {
    int val;
    DNode* prev;
    DNode* next;
    DNode(int v) : val(v), prev(nullptr), next(nullptr) {}
};

void insertAfter(DNode* node, int val) {
    //@flow phase 插入新节点并重连四条指针
    //@flow step "在堆区创建新节点 ({val})"
    DNode* fresh = new DNode(val);
    DNode* after = node->next;
    //@flow step "第 1 步：新节点({fresh->val})->prev 牵住前驱 ({node->val})"
    fresh->prev = node;
    //@flow step "第 2 步：新节点({fresh->val})->next 牵住原后继 after"
    fresh->next = after;
    //@flow step "第 3 步：前驱({node->val})->next 改指向新节点 ({fresh->val})"
    node->next = fresh;
    //@flow check "原后继 after 是否存在（非尾插）？" true="非尾插！还需让 after->prev 回指新节点" false="这是尾插（after == nullptr），插入完成"
    if (after != nullptr) {
        //@flow step "第 4 步：原后继({after->val})->prev 改指向新节点 ({fresh->val})"
        after->prev = fresh;
    }
}

int main() {
    //@flow phase 构建初始双链表
    DNode* head = new DNode(10);
    DNode* tail = new DNode(30);
    head->next = tail;
    tail->prev = head;

    insertAfter(head, 20);
    insertAfter(tail, 40);

    //@flow phase 正向遍历输出
    for (DNode* p = head; p != nullptr; p = p->next) {
        cout << p->val << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
]

CATEGORY_ORDER = [
    "排序算法",
    "数组与双指针",
    "链表与指针",
    "树与递归",
    "图论算法",
    "动态规划",
    "栈与队列",
    "哈希与回溯",
]

PRESETS: List[PresetItem] = sorted(
    BASE_PRESETS + EXTRA_PRESETS,
    key=lambda p: CATEGORY_ORDER.index(p.category) if p.category in CATEGORY_ORDER else 99,
)
