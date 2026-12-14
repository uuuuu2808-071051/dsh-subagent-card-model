# dsh-subagent-card-model

往 DSH 会话面板追加子智能体相关信息。纯只读 UI，不切换模型、不联网、不改官方任何代码。

## 它做什么

### v1（0.1.x）：官方悬浮卡片追加「模型」行

- **子智能体卡片**（父窗口「子智能体」分栏，行悬浮）：按该行的子会话 id 读 `modelSelection.lastUsed`，显示模型与思考强度。
- **共享任务卡片**（「共享任务」分栏，行悬浮）：按任务 id 在 `agentTeam` 投影里查到 `ownerId`（负责人会话），再读那个会话最近一次模型。
- 用官方 `conversation.session.panel.activity.item.details` 插槽追加（body 位），官方原有内容全部保留。

**0.3.0 起「模型优先、提供商后置」，0.3.1/0.3.2 细化切分与截断规则**（与 composer 主模型位的显示口径一致：模型名·思考强度在前，提供商只作补充）：

```
列表行（分区行）：minimax-code/MiniMax-M3.1-Flash·high   ← 完整模型 id·强度（与下拉列表一致）
悬浮卡值行：模型：MiniMax-M3.1-Flash·high               ← 模型 id 最后一个「/」段·强度
      提供商行：magpie-anthropic/minimax-code            ← 剩余前缀（provider+子渠道），tertiary 色，与值起点对齐
```

- **悬浮卡切分只看「最后一个 /」**，不管存储层 provider/model 边界画在哪（有的提供商把子渠道编进模型 id，如 magpie 系）
- **列表行保留完整模型 id**（0.3.2 修复：0.3.1 曾误把切分函数复用到列表行，子渠道前缀丢失），与 composer 下拉列表口径一致
- 提供商行放不下时**逐段丢弃头部**直到放下（`magpie-anthropic/minimax-code` → `minimax-code`）；连最后一段都放不下时保留段头 + 前导省略号（`…m`），不隐藏整行
- 提供商缺失时只显示值行；会话没有模型记录时不显示该行
- 值行超宽省略号；0.2.x 按「/」断行算法已退役（旧规则对含 `/` 的提供商 id 会把提供商顶到第一行）

### v2（0.2.0）：子代理窗口的两个分区 + 右键钉住卡片

DSH 的「子智能体」「共享任务」分区只在父窗口显示；点进子代理完整窗口后面板就空了。v2 在**子代理完整窗口的侧栏面板**补两个自绘分区（父窗口不加，官方已有）：

**「子智能体」分区（order 210）**
- 首行显示状态图标、名称与时间。运行时显示本轮用时，完成后显示相对时间。模型和思考强度从图标栏左缘起排，使用整行宽度，超长省略号。
- **单击行一键切换**到该子代理完整窗口（官方面包屑要点两次，这里一次）
- 当前行保留完整底纹、名称加粗和 `aria-current`。悬停其他行时，只用 45% 强度的底纹。
- 无「返回父会话」行
- 数据：父会话 `subagentCatalog` 投影，官方同款 pre-order 遍历（跳过 external 的递归与打开、migration-required 停止下钻、防环）；每行地址用它自己的直接父构造
- 每行指标读各子会话自己的 `projectionValues`（modelSelection / tokenUsage / subagentTiming）；缺投影的子会话做一次性补漏刷新，不轮询

**「共享任务」分区（order 260）**
- 每行：状态点 + 主题 + 负责人 + 状态；点击行内展开描述
- 数据：父会话 `agentTeam` 投影；`enabled !== true` 不显示；团队投影 `failure` 时显示失败行而不静默空白

**悬浮卡片（两个分区通用，官方模板复刻）**
- **结构 = 官方 PanelDetails**：标题 14px / 状态 tertiary / 说明行 12px·16px·line-clamp6（名称：/来自：）/ facts tertiary（token·时长）；间距 8px
- 详情卡优先在左侧打开，空间不足时依次尝试左侧贴底、下方、上方和视口角落，不翻到右侧。
- 悬停 150ms 显示、离开 120ms 隐藏。两个自绘分区共用一个卡片位置，固定时不会被其他行的悬停抢走。
- **行上右键 = 唤出并钉住**（不随鼠标离开消失）；再右键同一行 / 点击别处 / Esc 取消；键盘 Shift+F10 / Menu 键等效
- 时长仅停止后显示（与官方一致）
- 子代理详情卡显示状态图标、模式和相对时间。模型区为两行式（值行 + tertiary 提供商行），Token 与时长分别配图标。保留右键固定操作，不显示操作提示行。

### 历史修复（0.2.0，0.3.0 起按「/」的宽度测量已退役）

- **「模型：」行的值与官方「名称：」行完全对齐**：去掉 flex 的 6px gap，值紧跟全角冒号自带的空隙起笔，与官方行一字不差
- 0.2.x 的换行测量修复（`Number.isFinite` 判 gap）随按「/」断行一起退役；0.3.0 的对齐由 grid 列（`max-content` 标签列 + `minmax(0,1fr)` 值列）保证，提供商行 `grid-column:2` 与值起点对齐

## 位置（悬浮卡片）

```
标题
状态 · 时间
负责人：lead          ← lines（官方）
任务描述……           ← lines（官方）
模型：模型名·强度     ← 本插件 v1（body，追加，模型优先）
      提供商           ← 提供商行（tertiary，与值起点对齐）
token · 时长          ← facts（官方）
```

## 分区 id 说明（给想改代码的人）

自定义分区 id **不能**叫 `subagents` / `shared-tasks`：官方 `projectSections` 里自定义插槽分区先入 `seen` 集合，同 id 的官方活动分区会被跳过——等于把官方分区顶掉。本插件用 `dsh-scm-siblings` / `dsh-scm-team`。

## 自测

```
node verify.mjs   # 覆盖组件事件、快速移入移出、固定与跨行切换、下级目录延迟加载及迁移状态变化
                  # + v2：分区注册与 id、pre-order 遍历/防环/external/migration 规则、地址构造（用自身直接父）、
                  #   token 合计与时长算法、compact 格式化、三态钉住状态机、team 分区渲染（含 failure 行）、scoped ctx.inject、
                  #   模型独立子行、当前行标记（底纹+aria-current、无「当前」文字）、无返回行、官方 position-area 定位
                  # + v0.3.0：modelValueOf（模型·强度，不含提供商）、列表行无提供商、卡片两行式（值行+tertiary 提供商行，
                  #   grid column 2 与值起点对齐）、按「/」换行退役断言
                  # + v0.3.1：值行取模型 id 最后一个「/」段（子渠道前缀归提供商行）、提供商行逐段丢弃头部截断阶梯
```

## 安装

从 [Releases](https://github.com/uuuuu2808-071051/dsh-subagent-card-model/releases) 下载最新的 `.tgz`（不要解压），然后：

```
dsh plugin --profile <你的 profile> add <下载路径>\dsh-subagent-card-model-0.3.1.tgz
```

安装后按插件管理器的提示操作。

卸载：从 profile 的 bundles 移除 `dsh-subagent-card-model` 再重启。插件不写任何数据、不留残留。
