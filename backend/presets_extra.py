from __future__ import annotations
from typing import List
from models import PresetItem

EXTRA_PRESETS: List[PresetItem] = [
    # ==================== 排序算法 ====================
    PresetItem(
        id="bubble_sort",
        title="冒泡排序 (Bubble Sort)",
        category="排序算法",
        description="相邻元素两两比较、逆序即触发彗星弧线交换，每轮将当前最大值「冒泡」送入右侧已就位区，并支持提前终止优化。",
        tags=["冒泡排序", "相邻交换", "提前终止", "O(N²)"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 冒泡排序 (Bubble Sort) | 每轮相邻比较把最大值推到右侧末尾，若整轮无交换则提前结束
//@flow phases 扫描相邻逆序对 | 交换并冒泡右移 | 检查提前终止
//@flow var i "已完成的轮数" color=violet desc="每完成 1 轮，末尾就多 1 个永久归位的最大元素"
//@flow var j "相邻比较游标" color=cyan desc="比较 arr[j] 与 arr[j+1]，逆序则立刻交换"
//@flow var swapped "本轮是否交换" color=emerald desc="若整轮没有任何交换，说明数组已完全有序"
//@flow zone arr [0..n-1-i] "待排序区" color=blue
//@flow zone arr [n-i..n-1] "已就位区" color=emerald

int main() {
    vector<int> arr = {29, 10, 14, 37, 13, 22};
    int n = (int)arr.size();

    for (int i = 0; i < n - 1; ++i) {
        //@flow phase 扫描相邻逆序对
        bool swapped = false;
        for (int j = 0; j < n - 1 - i; ++j) {
            //@flow check "相邻两数 arr[{j}]({arr[j]}) > arr[{j+1}]({arr[j+1]})？" compare=arr[j],arr[j+1] true="逆序！交换二者让较大数向右冒泡" false="顺序正确，无需交换"
            if (arr[j] > arr[j + 1]) {
                //@flow phase 交换并冒泡右移
                //@flow step "交换 {arr[j]} 与 {arr[j+1]}，较大数继续右移"
                swap(arr[j], arr[j + 1]);
                swapped = true;
            }
        }
        //@flow phase 检查提前终止
        //@flow check "本轮是否未发生任何交换（!swapped）？" true="零交换！数组已完全有序，提前收工" false="本轮发生过交换，继续下一轮冒泡"
        if (!swapped) {
            break;
        }
    }

    for (int x : arr) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="insertion_sort",
        title="插入排序 (Insertion Sort)",
        category="排序算法",
        description="模拟整理扑克牌：取出当前待插牌 key，将左侧已排序区中比 key 大的元素逐个右移腾位，最后精准落位。",
        tags=["插入排序", "有序区扩张", "元素右移"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title 插入排序 (Insertion Sort) | 维护左侧「已排序区」，每次取出 key 向左寻找合适空位插入
//@flow phases 取出待插牌 key | 较大元素右移腾位 | 落位插入
//@flow var i "待插元素下标" color=blue desc="当前准备插入左侧有序区的新元素位置"
//@flow var key "当前待插牌" color=gold desc="暂存 arr[i] 的值，避免右移时被覆盖"
//@flow var j "向左探测游标" color=cyan desc="从 i-1 向左扫描，把大于 key 的元素依次右移"
//@flow zone arr [0..i-1] "已排序区" color=emerald
//@flow zone arr [i..n-1] "未排序区" color=violet

int main() {
    vector<int> arr = {24, 11, 35, 18, 9, 27};
    int n = (int)arr.size();

    for (int i = 1; i < n; ++i) {
        //@flow phase 取出待插牌 key
        //@flow step "抽出 arr[{i}] = {arr[i]} 作为待插牌 key，准备插入左侧有序区"
        int key = arr[i];
        int j = i - 1;

        //@flow phase 较大元素右移腾位
        //@flow check "arr[{j}] ({arr[j]}) 是否大于待插牌 {key}？" compare=arr[j],key true="比 key 大！将其右移一格腾出空位" false="找到落脚点，停止右移"
        while (j >= 0 && arr[j] > key) {
            //@flow transfer arr[j] -> arr[j+1] label="右移 {arr[j]}" color=cyan
            arr[j + 1] = arr[j];
            --j;
        }

        //@flow phase 落位插入
        //@flow step "将待插牌 key = {key} 稳稳放入空位 arr[{j+1}]"
        arr[j + 1] = key;
    }

    for (int x : arr) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="merge_sort",
        title="归并排序 (Merge Sort)",
        category="排序算法",
        description="经典分治范式：聚光灯不断二分拆解子区间，再将左右两个有序子序列按大小合并回原数组，稳定 O(N log N)。",
        tags=["归并排序", "分治递归", "双序列合并", "O(N log N)"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title 归并排序 (Merge Sort) | 先递归把区间一分为二，再将两段有序子数组按从小到大合并回原区间
//@flow phases 递归拆分区间 | 双指针比较合并 | 回写原数组
//@flow var l "区间左界" color=blue desc="当前归并子区间的左端点"
//@flow var mid "切分中点" color=gold desc="将 [l..r] 拆分为 [l..mid] 与 [mid+1..r]"
//@flow var r "区间右界" color=violet desc="当前归并子区间的右端点"
//@flow var k "回写位置" color=emerald desc="当前在原数组 arr 中落位写入的下标"
//@flow focus arr[l..r]
//@flow zone arr [l..mid] "左半有序区" color=blue
//@flow zone arr [mid+1..r] "右半有序区" color=violet

void mergeRange(vector<int>& arr, int l, int mid, int r) {
    vector<int> tmp;
    int i = l;
    int j = mid + 1;
    //@flow phase 双指针比较合并
    while (i <= mid && j <= r) {
        //@flow check "比较左半 arr[{i}]({arr[i]}) 与右半 arr[{j}]({arr[j]})" compare=arr[i],arr[j] true="左半更小，收入 tmp" false="右半更小，收入 tmp"
        if (arr[i] <= arr[j]) {
            tmp.push_back(arr[i]);
            ++i;
        } else {
            tmp.push_back(arr[j]);
            ++j;
        }
    }
    while (i <= mid) {
        tmp.push_back(arr[i]);
        ++i;
    }
    while (j <= r) {
        tmp.push_back(arr[j]);
        ++j;
    }
    //@flow phase 回写原数组
    for (int t = 0; t < (int)tmp.size(); ++t) {
        int k = l + t;
        //@flow transfer tmp[t] -> arr[k] label="回写 {tmp[t]}" color=emerald
        arr[k] = tmp[t];
    }
}

void mergeSort(vector<int>& arr, int l, int r) {
    //@flow phase 递归拆分区间
    if (l >= r) {
        return;
    }
    int mid = l + (r - l) / 2;
    mergeSort(arr, l, mid);
    mergeSort(arr, mid + 1, r);
    mergeRange(arr, l, mid, r);
}

int main() {
    vector<int> arr = {38, 27, 43, 10, 19, 31};
    mergeSort(arr, 0, (int)arr.size() - 1);
    for (int x : arr) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="heap_sort",
        title="堆排序 (Heap Sort)",
        category="排序算法",
        description="原地建大根堆，随后反复将堆顶最大值换到末尾已排序区并向下筛选维护堆性质，展示原地 O(N log N) 排序。",
        tags=["堆排序", "大根堆", "下沉筛选", "原地排序"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 堆排序 (Heap Sort) | 先构建大根堆，再不断把堆顶最大值换至末尾已排序区并下沉修复堆
//@flow phases 构建初始大根堆 | 堆顶换至末尾 | 下沉维护大根堆
//@flow var heapSize "当前堆大小" color=blue desc="堆区范围 [0..heapSize-1]，右侧均为已排序区"
//@flow var root "当前父节点" color=gold desc="正在执行向下筛选（siftDown）的堆节点下标"
//@flow var largest "三者最大下标" color=emerald desc="父节点与左右孩子中的最大值所在位置"
//@flow zone arr [0..heapSize-1] "大根堆区" color=blue
//@flow zone arr [heapSize..n-1] "已排序区" color=emerald

void siftDown(vector<int>& arr, int heapSize, int root) {
    //@flow phase 下沉维护大根堆
    while (true) {
        int largest = root;
        int left = 2 * root + 1;
        int right = 2 * root + 2;
        if (left < heapSize && arr[left] > arr[largest]) {
            largest = left;
        }
        if (right < heapSize && arr[right] > arr[largest]) {
            largest = right;
        }
        //@flow check "子节点最大值 arr[{largest}]({arr[largest]}) 是否大于父节点 arr[{root}]({arr[root]})？" compare=arr[root],arr[largest] true="违反大根堆性质，交换并继续下沉" false="已满足大根堆性质，下沉结束"
        if (largest != root) {
            //@flow step "下沉交换：{arr[root]} ↔ {arr[largest]}"
            swap(arr[root], arr[largest]);
            root = largest;
        } else {
            break;
        }
    }
}

int main() {
    vector<int> arr = {19, 36, 12, 42, 25, 8};
    int n = (int)arr.size();
    int heapSize = n;

    //@flow phase 构建初始大根堆
    for (int i = n / 2 - 1; i >= 0; --i) {
        siftDown(arr, heapSize, i);
    }

    for (int end = n - 1; end > 0; --end) {
        //@flow phase 堆顶换至末尾
        //@flow step "将堆顶最大值 {arr[0]} 与堆尾 {arr[end]} 交换，永久归位！"
        swap(arr[0], arr[end]);
        heapSize = end;
        siftDown(arr, heapSize, 0);
    }

    for (int x : arr) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="counting_sort",
        title="计数排序 (Counting Sort)",
        category="排序算法",
        description="突破比较排序 O(N log N) 下界：先统计每个数值出现频次到 cnt 桶数组，再按桶序回填出有序序列。",
        tags=["计数排序", "桶统计", "线性时间", "O(N+K)"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title 计数排序 (Counting Sort) | 用桶数组 cnt 统计每个整数出现次数，再依次展开生成有序数组
//@flow phases 统计各值频次 | 按桶序展开输出
//@flow var i "原数组扫描游标" color=blue desc="扫描原数组 arr 并累加对应计数桶"
//@flow var val "当前统计数值" color=gold desc="当前读到的整数值，直接作为 cnt 的桶下标"
//@flow var pos "结果写入下标" color=emerald desc="按序回填结果数组 out 的写入位置"

int main() {
    vector<int> arr = {4, 2, 2, 5, 1, 4, 0};
    vector<int> cnt(6, 0);
    vector<int> out;

    //@flow phase 统计各值频次
    for (int i = 0; i < (int)arr.size(); ++i) {
        int val = arr[i];
        //@flow transfer arr[i] -> cnt[val] label="桶[{val}] 计数 +1" color=gold
        cnt[val] = cnt[val] + 1;
    }

    //@flow phase 按桶序展开输出
    for (int v = 0; v < (int)cnt.size(); ++v) {
        while (cnt[v] > 0) {
            //@flow step "桶[{v}] 仍有 {cnt[v]} 个，将 {v} 写入有序结果 out"
            out.push_back(v);
            cnt[v] = cnt[v] - 1;
        }
    }

    for (int x : out) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),

    # ==================== 数组与双指针 / 字符串 ====================
    PresetItem(
        id="two_pointers_water",
        title="盛最多水的容器 (双指针贪心)",
        category="数组与双指针",
        description="左右两块挡板向中间夹逼，每步用较短板决定高度计算蓄水面积，并贪心移动更矮的一侧寻找更大容量。",
        tags=["双指针", "贪心", "蓄水面积", "O(N)"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 盛最多水的容器 | 左右指针从两端向内收缩，每次贪心移动更矮的挡板以寻求更高水位
//@flow phases 计算当前容器面积 | 贪心收缩更矮挡板
//@flow var left "左挡板" color=blue desc="容器左侧竖板下标"
//@flow var right "右挡板" color=violet desc="容器右侧竖板下标"
//@flow var area "当前蓄水面积" color=gold desc="宽度 (right - left) × 两板较矮高度"
//@flow var maxArea "历史最大蓄水" color=emerald desc="目前已找到的最大盛水面积"
//@flow focus height[left..right]
//@flow zone height [left..right] "当前蓄水跨度" color=cyan

int main() {
    vector<int> height = {3, 8, 2, 6, 9, 4, 7};
    int left = 0;
    int right = (int)height.size() - 1;
    int maxArea = 0;

    while (left < right) {
        //@flow phase 计算当前容器面积
        int h = min(height[left], height[right]);
        int w = right - left;
        int area = h * w;
        //@flow check "当前面积 {area} ({h}×{w}) 是否超过纪录 {maxArea}？" compare=height[left],height[right] true="刷新最大蓄水纪录为 {area}！" false="未超过历史纪录 {maxArea}"
        if (area > maxArea) {
            maxArea = area;
        }

        //@flow phase 贪心收缩更矮挡板
        //@flow check "左板 {height[left]} 是否矮于右板 {height[right]}？" compare=height[left],height[right] true="左板是短板，left 右移寻找更高板" false="右板是短板，right 左移寻找更高板"
        if (height[left] < height[right]) {
            ++left;
        } else {
            --right;
        }
    }

    cout << "Max Water = " << maxArea << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="dutch_flag",
        title="荷兰国旗三色排序 (三指针)",
        category="数组与双指针",
        description="经典三路快排核心：用 low / mid / high 三个指针在一趟线性扫描内将 0、1、2 精准划分成三大彩色色带。",
        tags=["三指针", "三路划分", "原地 O(N)"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 荷兰国旗三色排序 | 维护「0 区」「1 区」「2 区」三大不变量，单趟扫描完成三色归类
//@flow phases 检视 mid 颜色 | 归入 0 区 / 1 区 / 2 区
//@flow var low "0 区右边界" color=blue desc="保证 nums[0..low-1] 全部为 0"
//@flow var mid "当前扫描针" color=gold desc="正在检视颜色的待分类位置"
//@flow var high "2 区左边界" color=rose desc="保证 nums[high+1..n-1] 全部为 2"
//@flow zone nums [0..low-1] "0 区" color=blue
//@flow zone nums [low..mid-1] "1 区" color=emerald
//@flow zone nums [high+1..n-1] "2 区" color=rose

int main() {
    vector<int> nums = {2, 0, 2, 1, 1, 0, 1};
    int n = (int)nums.size();
    int low = 0;
    int mid = 0;
    int high = n - 1;

    while (mid <= high) {
        //@flow phase 检视 mid 颜色
        //@flow check "当前 nums[{mid}] ({nums[mid]}) 是否等于 0？" compare=nums[mid],nums[low] true="是 0！换入左侧 0 区，low 与 mid 同时右移" false="不是 0，继续判断是 1 还是 2"
        if (nums[mid] == 0) {
            //@flow phase 归入 0 区 / 1 区 / 2 区
            swap(nums[low], nums[mid]);
            ++low;
            ++mid;
        } else if (nums[mid] == 1) {
            //@flow step "nums[{mid}] 为 1，直接纳入中间 1 区，mid 右移"
            ++mid;
        } else {
            //@flow step "nums[{mid}] 为 2！与右侧 high={high} 交换归入 2 区，high 左移"
            swap(nums[mid], nums[high]);
            --high;
        }
    }

    for (int x : nums) {
        cout << x << " ";
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="kmp_search",
        title="KMP 字符串匹配 (Next 前缀表)",
        category="数组与双指针",
        description="先构造模式串最长相等前后缀表 lps，匹配失配时 j 借助 lps 瞬间智能回退，主串指针 i 永不回头！",
        tags=["KMP", "前缀表", "字符串匹配", "O(N+M)"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title KMP 字符串匹配 | 先求模式串最长相等前后缀表 lps，匹配失配时直接按表跳转、主串指针不回退
//@flow phases 构建前缀表 lps | 线性扫描匹配主串
//@flow var i "主串/构建游标" color=blue desc="单向向右推进的扫描指针，永不回退"
//@flow var j "模式串匹配长度" color=gold desc="当前已成功匹配的前缀长度，失配时查 lps 回退"
//@flow var found "命中起始下标" color=emerald desc="模式串在主串中首次完整匹配的位置"

int main() {
    vector<char> text = {'A', 'B', 'A', 'C', 'A', 'B', 'A', 'B'};
    vector<char> pat  = {'A', 'B', 'A', 'B'};
    int n = (int)text.size();
    int m = (int)pat.size();
    vector<int> lps(m, 0);

    //@flow phase 构建前缀表 lps
    int len = 0;
    for (int k = 1; k < m; ) {
        if (pat[k] == pat[len]) {
            ++len;
            lps[k] = len;
            ++k;
        } else if (len > 0) {
            len = lps[len - 1];
        } else {
            lps[k] = 0;
            ++k;
        }
    }

    //@flow phase 线性扫描匹配主串
    int j = 0;
    int found = -1;
    for (int i = 0; i < n; ) {
        //@flow check "主串 text[{i}]({text[i]}) 是否匹配模式串 pat[{j}]({pat[j]})？" compare=text[i],pat[j] true="字符匹配！双指针同步右移" false="失配！查前缀表 lps 智能回退 j"
        if (text[i] == pat[j]) {
            ++i;
            ++j;
            if (j == m) {
                found = i - m;
                //@flow step "完整命中！模式串在主串下标 {found} 处匹配成功"
                cout << "Matched at index " << found << endl;
                break;
            }
        } else if (j > 0) {
            //@flow step "失配回退：j 从 {j} 直接跳到 lps[{j-1}] = {lps[j-1]}"
            j = lps[j - 1];
        } else {
            ++i;
        }
    }
    return 0;
}
""",
    ),

    # ==================== 链表与指针 ====================
    PresetItem(
        id="linked_list_cycle",
        title="链表环检测 (Floyd 快慢指针)",
        category="链表与指针",
        description="龟兔赛跑算法：slow 每次走 1 步、fast 每次走 2 步，直观见证快指针如何绕环追上慢指针并在环内相遇！",
        tags=["链表判环", "快慢指针", "Floyd 算法"],
        code="""#include <iostream>
using namespace std;

//@flow title 链表环检测 (Floyd 龟兔赛跑) | 慢指针每次前进一步、快指针每次前进两步，若有环必在环内相遇
//@flow phases 构建带环链表 | 快慢指针追逐判环 | 输出检测结果
//@flow var slow "慢指针(乌龟)" color=emerald desc="每次沿 next 稳步前进 1 个节点"
//@flow var fast "快指针(兔子)" color=gold desc="每次沿 next 跳跃前进 2 个节点"
//@flow var head "链表头" color=blue desc="带环单链表的入口节点"

struct Node {
    int val;
    Node* next;
    Node(int v) : val(v), next(nullptr) {}
};

int main() {
    //@flow phase 构建带环链表
    Node* head = new Node(1);
    Node* n2 = new Node(2);
    Node* n3 = new Node(3);
    Node* n4 = new Node(4);
    head->next = n2;
    n2->next = n3;
    n3->next = n4;
    //@flow step "制造闭环：将尾节点 (4)->next 接回节点 (2)"
    n4->next = n2;

    //@flow phase 快慢指针追逐判环
    Node* slow = head;
    Node* fast = head;
    bool hasCycle = false;

    while (fast != nullptr && fast->next != nullptr) {
        //@flow step "乌龟 slow 走 1 步，兔子 fast 跳 2 步！"
        slow = slow->next;
        fast = fast->next->next;

        //@flow check "快慢指针是否在节点 ({slow->val}) 相遇？" compare=slow,fast true="追上相遇！确认链表存在环" false="尚未相遇，继续下一轮追逐"
        if (slow == fast) {
            hasCycle = true;
            break;
        }
    }

    //@flow phase 输出检测结果
    cout << "Has Cycle: " << (hasCycle ? "true" : "false") << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="merge_two_lists",
        title="合并两个有序链表",
        category="链表与指针",
        description="借助虚拟头节点 dummy，双指针 p1 与 p2 逐节点比大小，将较小节点金光重连到合并链尾部 tail->next。",
        tags=["有序链表合并", "虚拟头节点", "指针拼接"],
        code="""#include <iostream>
using namespace std;

//@flow title 合并两个有序链表 | 用虚拟头节点 dummy 领航，每次将 p1 与 p2 中更小的节点接到 tail->next
//@flow phases 构建两条有序链表 | 逐节点比较拼接 | 接上剩余尾部
//@flow var p1 "链表 A 游标" color=blue desc="指向第一条有序链表当前待比较节点"
//@flow var p2 "链表 B 游标" color=violet desc="指向第二条有序链表当前待比较节点"
//@flow var tail "合并链尾指针" color=gold desc="始终指向已合并结果链表的最后一个节点"

struct ListNode {
    int val;
    ListNode* next;
    ListNode(int v) : val(v), next(nullptr) {}
};

int main() {
    //@flow phase 构建两条有序链表
    ListNode* p1 = new ListNode(10);
    p1->next = new ListNode(30);
    p1->next->next = new ListNode(50);

    ListNode* p2 = new ListNode(20);
    p2->next = new ListNode(40);

    ListNode* dummy = new ListNode(0);
    ListNode* tail = dummy;

    //@flow phase 逐节点比较拼接
    while (p1 != nullptr && p2 != nullptr) {
        //@flow check "比较 p1({p1->val}) 与 p2({p2->val}) 谁更小？" compare=p1,p2 true="p1 更小！将 ({p1->val}) 接到 tail 后面" false="p2 更小！将 ({p2->val}) 接到 tail 后面"
        if (p1->val <= p2->val) {
            tail->next = p1;
            p1 = p1->next;
        } else {
            tail->next = p2;
            p2 = p2->next;
        }
        tail = tail->next;
    }

    //@flow phase 接上剩余尾部
    if (p1 != nullptr) {
        //@flow step "直接接上链表 A 剩余部分"
        tail->next = p1;
    } else {
        //@flow step "直接接上链表 B 剩余部分"
        tail->next = p2;
    }

    ListNode* cur = dummy->next;
    while (cur != nullptr) {
        cout << cur->val << " ";
        cur = cur->next;
    }
    cout << endl;
    return 0;
}
""",
    ),

    # ==================== 树与递归 ====================
    PresetItem(
        id="tree_level_order",
        title="二叉树层序遍历 (BFS + 队列)",
        category="树与递归",
        description="利用队列 FIFO 特性按深度逐层展开二叉树：每次队首出队访问节点，再将其非空左、右孩子依次压入队尾。",
        tags=["二叉树", "层序遍历", "BFS", "队列"],
        code="""#include <iostream>
#include <vector>
#include <queue>
using namespace std;

//@flow title 二叉树层序遍历 (Level-Order BFS) | 借助队列先入先出特性，从上到下、从左到右逐层访问节点
//@flow phases 构建示例二叉树 | 队首出队并入队子节点
//@flow var curr "当前出队节点" color=gold desc="刚从队列头部弹出、正在访问并扩展子节点的树节点"

struct TreeNode {
    int val;
    TreeNode* left;
    TreeNode* right;
    TreeNode(int v) : val(v), left(nullptr), right(nullptr) {}
};

int main() {
    //@flow phase 构建示例二叉树
    TreeNode* root = new TreeNode(1);
    root->left = new TreeNode(2);
    root->right = new TreeNode(3);
    root->left->left = new TreeNode(4);
    root->left->right = new TreeNode(5);
    root->right->right = new TreeNode(6);

    queue<TreeNode*> q;
    vector<int> order;
    q.push(root);

    //@flow phase 队首出队并入队子节点
    //@flow check "队列 q 中是否还有待访问的树节点？" true="队列非空，取出队首节点继续层序遍历" false="队列已空，层序遍历全部完成！"
    while (!q.empty()) {
        TreeNode* curr = q.front();
        q.pop();
        //@flow step "访问节点 ({curr->val}) 并记入遍历序列 order"
        order.push_back(curr->val);
        cout << curr->val << " ";

        if (curr->left != nullptr) {
            //@flow step "将左孩子入队，等待下一层访问"
            q.push(curr->left);
        }
        if (curr->right != nullptr) {
            //@flow step "将右孩子入队，等待下一层访问"
            q.push(curr->right);
        }
    }
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="bst_lca",
        title="二叉搜索树最近公共祖先 (LCA)",
        category="树与递归",
        description="利用 BST 左小右大特性高效定位节点 p 与 q 的分叉点：同小往左、同大往右，首次左右分流即最近公共祖先！",
        tags=["BST", "最近公共祖先", "树上二分"],
        code="""#include <iostream>
using namespace std;

//@flow title BST 最近公共祖先 (LCA) | 若 p、q 同时小于当前根则向左走，同时大于则向右走，首次分叉处即为 LCA
//@flow phases 构建 BST | 沿树比较寻找分叉点 | 锁定最近公共祖先
//@flow var curr "当前考察节点" color=gold desc="从根出发向下寻找 p 与 q 首次分叉位置的指针"
//@flow var p "目标节点值 p" color=blue desc="需要查找公共祖先的第一个节点值"
//@flow var q "目标节点值 q" color=violet desc="需要查找公共祖先的第二个节点值"

struct TreeNode {
    int val;
    TreeNode* left;
    TreeNode* right;
    TreeNode(int v) : val(v), left(nullptr), right(nullptr) {}
};

int main() {
    //@flow phase 构建 BST
    TreeNode* root = new TreeNode(50);
    root->left = new TreeNode(30);
    root->right = new TreeNode(70);
    root->left->left = new TreeNode(20);
    root->left->right = new TreeNode(40);
    root->left->right->left = new TreeNode(35);
    root->left->right->right = new TreeNode(45);

    int p = 20;
    int q = 45;
    TreeNode* curr = root;

    //@flow phase 沿树比较寻找分叉点
    while (curr != nullptr) {
        //@flow check "p={p} 与 q={q} 是否都小于当前节点 {curr->val}？" compare=curr,p true="都在左子树！curr 向左深入" false="不都在左侧，继续检查是否都在右侧"
        if (p < curr->val && q < curr->val) {
            curr = curr->left;
        } else if (p > curr->val && q > curr->val) {
            //@flow step "p={p} 与 q={q} 都大于 {curr->val}，curr 向右深入"
            curr = curr->right;
        } else {
            //@flow phase 锁定最近公共祖先
            //@flow step "在节点 ({curr->val}) 处发生分叉！它就是 {p} 和 {q} 的最近公共祖先"
            cout << "LCA(" << p << ", " << q << ") = " << curr->val << endl;
            break;
        }
    }
    return 0;
}
""",
    ),

    # ==================== 图论算法 ====================
    PresetItem(
        id="graph_dfs",
        title="图的深度优先搜索 (DFS 递归回溯)",
        category="图论算法",
        description="一路向深处探索未访问邻居，走不通时沿调用栈原路回溯，直观感受 DFS 递归栈帧与图染色过程。",
        tags=["图", "DFS", "递归回溯", "调用栈"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title 深度优先搜索 (DFS) | 优先沿一条路径一路深入探索，遇到死胡同或已访问节点则自动回溯
//@flow phases 标记并访问顶点 | 探测邻居并递归深入 | 回溯返回上层
//@flow var u "当前所在顶点" color=gold desc="递归调用栈顶当前正在访问的图顶点"
//@flow var v "待探测邻居" color=cyan desc="与顶点 u 相连的相邻顶点"

void dfs(int u, const vector<vector<int>>& adj, vector<int>& visited, vector<int>& order) {
    //@flow phase 标记并访问顶点
    //@flow step "首次抵达顶点 {u}，染色标记为已访问"
    visited[u] = 1;
    order.push_back(u);
    cout << u << " ";

    //@flow phase 探测邻居并递归深入
    for (int v : adj[u]) {
        //@flow check "邻居顶点 {v} 是否尚未访问？" compare=u,v true="未访问！沿着边 ({u}->{v}) 继续深搜" false="顶点 {v} 已访问过，跳过防死循环"
        if (!visited[v]) {
            dfs(v, adj, visited, order);
        }
    }
    //@flow phase 回溯返回上层
}

int main() {
    int n = 6;
    vector<vector<int>> adj = { //@viz graph
        {1, 2},
        {0, 3, 4},
        {0, 5},
        {1},
        {1, 5},
        {2, 4}
    };
    vector<int> visited(n, 0);
    vector<int> order;

    dfs(0, adj, visited, order);
    cout << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="topo_sort",
        title="拓扑排序 (Kahn 算法 / DAG)",
        category="图论算法",
        description="有向无环图依赖调度：将所有入度为 0 的顶点入队，逐个剥离出队并削减邻居入度，直至排完所有任务！",
        tags=["拓扑排序", "有向无环图", "入度队列", "Kahn"],
        code="""#include <iostream>
#include <vector>
#include <queue>
using namespace std;

//@flow title 拓扑排序 (Kahn 算法) | 不断取出入度为 0 的无前置依赖顶点，并把它的后继入度减 1
//@flow phases 统计入度并入队零入度点 | 出队剥离并削减邻居入度
//@flow var u "当前剥离顶点" color=gold desc="前置依赖已全部清零、正在输出的顶点"
//@flow var v "后继依赖顶点" color=cyan desc="依赖顶点 u 的下游节点，其入度即将减 1"

int main() {
    int n = 6;
    vector<vector<int>> adj = { //@viz graph
        {2, 3},
        {3, 4},
        {5},
        {5},
        {5},
        {}
    };
    vector<int> indeg(n, 0);
    vector<int> visited(n, 0);
    vector<int> topo;
    queue<int> q;

    //@flow phase 统计入度并入队零入度点
    for (int u = 0; u < n; ++u) {
        for (int v : adj[u]) {
            indeg[v] = indeg[v] + 1;
        }
    }
    for (int i = 0; i < n; ++i) {
        if (indeg[i] == 0) {
            q.push(i);
        }
    }

    //@flow phase 出队剥离并削减邻居入度
    while (!q.empty()) {
        int u = q.front();
        q.pop();
        visited[u] = 1;
        topo.push_back(u);
        cout << u << " ";

        for (int v : adj[u]) {
            //@flow step "削减下游顶点 {v} 的入度：{indeg[v]} -> {indeg[v]-1}"
            indeg[v] = indeg[v] - 1;
            //@flow check "顶点 {v} 的入度是否降为 0？" compare=u,v true="所有前置依赖已满足！将 {v} 压入队列" false="仍有其他前置依赖未完成，继续等待"
            if (indeg[v] == 0) {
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
        id="prim_mst",
        title="Prim 最小生成树 (MST 贪心)",
        category="图论算法",
        description="从起点 0 出发像水波一样向外生长最小生成树：每轮贪心挑出距当前生成树边权最小的未加入顶点并更新割边。",
        tags=["最小生成树", "Prim", "带权图", "贪心"],
        code="""#include <iostream>
#include <vector>
#include <utility>
using namespace std;

//@flow title Prim 最小生成树 | 每轮贪心选择距离已选树集合最近的新顶点 u 并入 MST，并用其邻边刷新最小割边
//@flow phases 选出距树最近顶点 | 并入生成树累计总权 | 刷新邻接最小割边
//@flow var u "本轮并入顶点" color=gold desc="当前距离 MST 集合边权最小的未入选顶点"
//@flow var v "待更新邻居" color=cyan desc="与 u 相连且尚未加入 MST 的外部顶点"
//@flow var totalWeight "MST 总权重" color=emerald desc="已选入最小生成树的全部边权累加和"

int main() {
    int n = 5;
    int INF = 999999;
    vector<vector<pair<int, int>>> adj = { //@viz graph
        {{1, 2}, {3, 6}},
        {{0, 2}, {2, 3}, {3, 8}, {4, 5}},
        {{1, 3}, {4, 7}},
        {{0, 6}, {1, 8}},
        {{1, 5}, {2, 7}}
    };
    vector<int> dist(n, INF);
    vector<int> visited(n, 0);
    dist[0] = 0;
    int totalWeight = 0;

    for (int round = 0; round < n; ++round) {
        //@flow phase 选出距树最近顶点
        int u = -1;
        for (int i = 0; i < n; ++i) {
            if (!visited[i] && (u == -1 || dist[i] < dist[u])) {
                u = i;
            }
        }
        if (u == -1) {
            break;
        }

        //@flow phase 并入生成树累计总权
        //@flow step "将顶点 {u}（接入边权 {dist[u]}）并入最小生成树！"
        visited[u] = 1;
        totalWeight = totalWeight + dist[u];
        cout << "Add " << u << "(w=" << dist[u] << ") ";

        //@flow phase 刷新邻接最小割边
        for (auto edge : adj[u]) {
            int v = edge.first;
            int w = edge.second;
            //@flow check "未入树邻居 {v} 经边 ({u},{v}) 权值 {w} 是否小于当前 dist[{v}]({dist[v]})？" compare=u,v true="找到更便宜的接入边！刷新 dist[{v}] = {w}" false="保持原有更优接入边"
            if (!visited[v] && w < dist[v]) {
                //@flow transfer dist[u] -> dist[v] label="新割边权 {w}" color=emerald
                dist[v] = w;
            }
        }
    }
    cout << "| MST = " << totalWeight << endl;
    return 0;
}
""",
    ),

    # ==================== 动态规划 ====================
    PresetItem(
        id="dp_lcs",
        title="最长公共子序列 (LCS 2D DP)",
        category="动态规划",
        description="二维状态表对比两个序列：字符相等时从左上角斜向 +1 跃迁，不等时从上方与左方双源能量弧取最大值。",
        tags=["二维 DP", "LCS", "双源转移弧"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 最长公共子序列 (LCS) | 字符相等则继承左上角 +1，否则从上方与左方状态中取较大值
//@flow phases 初始化 DP 表 | 逐格比对字符状态转移
//@flow var i "序列 A 位置" color=blue desc="当前考察序列 A 的第 i 个字符（1-indexed）"
//@flow var j "序列 B 位置" color=cyan desc="当前考察序列 B 的第 j 个字符（1-indexed）"

int main() {
    //@flow phase 初始化 DP 表
    vector<char> a = {'A', 'B', 'C', 'B'};
    vector<char> b = {'B', 'D', 'C', 'B'};
    int n = (int)a.size();
    int m = (int)b.size();
    vector<vector<int>> dp(n + 1, vector<int>(m + 1, 0)); //@viz matrix

    //@flow phase 逐格比对字符状态转移
    for (int i = 1; i <= n; ++i) {
        for (int j = 1; j <= m; ++j) {
            //@flow check "比较 a[{i-1}]({a[i-1]}) 与 b[{j-1}]({b[j-1]}) 是否相同？" true="字符匹配！从左上角 dp[{i-1}][{j-1}] + 1" false="不相等，取上方与左方的较大值"
            if (a[i - 1] == b[j - 1]) {
                //@flow transfer dp[i-1][j-1] -> dp[i][j] label="匹配！左上 {dp[i-1][j-1]} + 1" color=emerald
                dp[i][j] = dp[i - 1][j - 1] + 1;
            } else {
                //@flow transfer dp[i-1][j], dp[i][j-1] -> dp[i][j] label="max(上={dp[i-1][j]}, 左={dp[i][j-1]})" color=blue
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1]);
            }
        }
    }
    cout << "LCS Length = " << dp[n][m] << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="dp_edit_distance",
        title="编辑距离 (Levenshtein 2D DP)",
        category="动态规划",
        description="计算将单词 CAT 变为 CUTS 的最少操作数，直观展现「替换 / 删除 / 插入」三路前驱格如何向目标格汇流。",
        tags=["二维 DP", "编辑距离", "三路转移"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 编辑距离 (Edit Distance) | 每个状态 dp[i][j] 衡量把前 i 个字符变为前 j 个字符的最少插入/删除/替换步数
//@flow phases 初始化边界代价 | 逐格计算最小编辑步数
//@flow var i "源词前缀长" color=blue desc="源单词 word1 的前 i 个字符"
//@flow var j "目标词前缀长" color=cyan desc="目标单词 word2 的前 j 个字符"

int main() {
    //@flow phase 初始化边界代价
    vector<char> w1 = {'C', 'A', 'T'};
    vector<char> w2 = {'C', 'U', 'T', 'S'};
    int n = (int)w1.size();
    int m = (int)w2.size();
    vector<vector<int>> dp(n + 1, vector<int>(m + 1, 0)); //@viz matrix

    for (int i = 0; i <= n; ++i) {
        dp[i][0] = i;
    }
    for (int j = 0; j <= m; ++j) {
        dp[0][j] = j;
    }

    //@flow phase 逐格计算最小编辑步数
    for (int i = 1; i <= n; ++i) {
        for (int j = 1; j <= m; ++j) {
            //@flow check "字符 {w1[i-1]} 与 {w2[j-1]} 是否相同？" true="无需编辑！直接继承左上角 {dp[i-1][j-1]}" false="不同！在删除/插入/替换三路中取最小值 +1"
            if (w1[i - 1] == w2[j - 1]) {
                //@flow transfer dp[i-1][j-1] -> dp[i][j] label="相同免操作 = {dp[i-1][j-1]}" color=emerald
                dp[i][j] = dp[i - 1][j - 1];
            } else {
                int best = min(dp[i - 1][j - 1], min(dp[i - 1][j], dp[i][j - 1]));
                //@flow transfer dp[i-1][j-1], dp[i-1][j], dp[i][j-1] -> dp[i][j] label="1 + min(替={dp[i-1][j-1]},删={dp[i-1][j]},插={dp[i][j-1]})" color=gold
                dp[i][j] = best + 1;
            }
        }
    }
    cout << "Edit Distance = " << dp[n][m] << endl;
    return 0;
}
""",
    ),
    PresetItem(
        id="dp_lis",
        title="最长递增子序列 (LIS 1D DP)",
        category="动态规划",
        description="dp[i] 记录以 nums[i] 结尾的最长递增子序列长度；每当找到更小的前驱 nums[j] < nums[i] 即发射状态转移弧。",
        tags=["一维 DP", "递增子序列", "前驱转移"],
        code="""#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

//@flow title 最长递增子序列 (LIS) | dp[i] 表示以 nums[i] 结尾的最长严格递增子序列长度
//@flow phases 枚举结尾下标 i | 回望前驱 j 刷新 dp[i]
//@flow var i "当前结尾下标" color=gold desc="正在求解以 nums[i] 结尾的最长递增长度"
//@flow var j "历史前驱下标" color=cyan desc="在 [0..i-1] 中寻找比 nums[i] 更小的可接续前驱"
//@flow var best "全局最长长度" color=emerald desc="目前发现的全局最长递增子序列长度"
//@flow zone nums [0..i-1] "候选前驱区" color=blue
//@flow zone nums [i..i] "当前结尾" color=gold style=bracket

int main() {
    vector<int> nums = {10, 9, 2, 5, 3, 7, 101};
    int n = (int)nums.size();
    vector<int> dp(n, 1);
    int best = 1;

    for (int i = 1; i < n; ++i) {
        //@flow phase 枚举结尾下标 i
        for (int j = 0; j < i; ++j) {
            //@flow phase 回望前驱 j 刷新 dp[i]
            //@flow check "前驱 nums[{j}]({nums[j]}) < 当前 nums[{i}]({nums[i]})？" compare=nums[j],nums[i] true="可接续递增！尝试用 dp[{j}]+1 刷新 dp[{i}]" false="不满足严格递增，跳过"
            if (nums[j] < nums[i]) {
                if (dp[j] + 1 > dp[i]) {
                    //@flow transfer dp[j] -> dp[i] label="接续！{dp[j]} + 1" color=emerald
                    dp[i] = dp[j] + 1;
                }
            }
        }
        if (dp[i] > best) {
            best = dp[i];
        }
    }
    cout << "LIS Length = " << best << endl;
    return 0;
}
""",
    ),

    # ==================== 栈与队列 ====================
    PresetItem(
        id="valid_parentheses",
        title="有效括号匹配检验 (栈 Stack)",
        category="栈与队列",
        description="经典 LIFO 栈应用：遇左括号下落入栈，遇右括号与栈顶精准配对并弹栈消去，栈空即完全匹配！",
        tags=["栈", "括号匹配", "LIFO"],
        code="""#include <iostream>
#include <vector>
#include <stack>
using namespace std;

//@flow title 有效括号匹配 (Stack) | 左括号依次入栈等待闭合，遇到右括号必须与栈顶最近左括号精准配对
//@flow phases 扫描当前括号 | 左括号入栈 | 右括号配对弹栈
//@flow var i "字符扫描位置" color=blue desc="当前正在检验的括号字符下标"
//@flow var ch "当前括号" color=gold desc="刚读取到的括号符号"
//@flow var valid "是否合法" color=emerald desc="标记整个括号序列截至目前是否匹配合法"

int main() {
    vector<char> expr = {'(', '[', '{', '}', ']', ')'};
    stack<char> st;
    bool valid = true;

    for (int i = 0; i < (int)expr.size(); ++i) {
        //@flow phase 扫描当前括号
        char ch = expr[i];
        //@flow check "当前字符 {ch} 是否为左括号？" true="左括号！压入栈中等待右侧闭合" false="右括号！必须与栈顶左括号配对"
        if (ch == '(' || ch == '[' || ch == '{') {
            //@flow phase 左括号入栈
            //@flow step "左括号 {ch} 压入栈顶"
            st.push(ch);
        } else {
            //@flow phase 右括号配对弹栈
            if (st.empty()) {
                valid = false;
                break;
            }
            char topCh = st.top();
            bool match = (ch == ')' && topCh == '(') || (ch == ']' && topCh == '[') || (ch == '}' && topCh == '{');
            if (!match) {
                valid = false;
                break;
            }
            //@flow step "配对成功！弹出栈顶 {topCh} 与 {ch} 抵消"
            st.pop();
        }
    }

    if (!st.empty()) {
        valid = false;
    }
    cout << "Valid: " << (valid ? "true" : "false") << endl;
    return 0;
}
""",
    ),

    # ==================== 哈希与回溯 ====================
    PresetItem(
        id="backtrack_subsets",
        title="回溯算法：生成全部子集 (Backtracking)",
        category="哈希与回溯",
        description="经典「做出选择 → 递归深入 → 撤销选择」回溯模板：直观观察 path 数组如何随调用栈生长与弹出回退。",
        tags=["回溯", "DFS 决策树", "子集", "递归"],
        code="""#include <iostream>
#include <vector>
using namespace std;

//@flow title 回溯算法：生成全部子集 | 对每个元素做「选入 path → 递归下一层 → 弹出撤销」三步曲
//@flow phases 记录当前子集 | 做出选择并递归 | 撤销选择回溯
//@flow var start "起始候选下标" color=blue desc="本层递归允许选择的第一个元素下标，防重复"
//@flow var i "当前尝试元素" color=gold desc="正在决定选入 path 的候选元素下标"
//@flow focus nums[start..2]

void backtrack(int start, const vector<int>& nums, vector<int>& path) {
    //@flow phase 记录当前子集
    cout << "[";
    for (int k = 0; k < (int)path.size(); ++k) {
        if (k > 0) cout << ",";
        cout << path[k];
    }
    cout << "] ";

    for (int i = start; i < (int)nums.size(); ++i) {
        //@flow phase 做出选择并递归
        //@flow step "做出选择：将 nums[{i}] = {nums[i]} 加入当前路径 path"
        path.push_back(nums[i]);
        backtrack(i + 1, nums, path);
        //@flow phase 撤销选择回溯
        //@flow step "撤销选择：从 path 末尾弹出 {nums[i]}，回溯尝试下一分支"
        path.pop_back();
    }
}

int main() {
    vector<int> nums = {1, 2, 3};
    vector<int> path;
    backtrack(0, nums, path);
    cout << endl;
    return 0;
}
""",
    ),
]
