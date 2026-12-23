# 端到端冒烟脚本（真实 WebSocket 对局）

## 聊天送达确认与草稿保护

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-chat-delivery.mjs。隔离 Chrome + WebSocket 覆盖房间聊天成功回执、服务端 1 秒限流拒绝、冷却后重发，以及私聊共享冷却/非好友拒绝；确认拒收时文字草稿保留且不会显示成已发送。

并发请求编号回归执行 node docs/smoke/smoke-ui-chat-concurrent.mjs，两个真实浏览器同时从本地编号 1 开始发送，确认双方消息都送达且不互相确认。

## 原生对话框模态语义补齐 v235

邀请和复盘使用原生 dialog，现显式带 aria-modal=true；现有邀请/复盘键盘与生命周期套件继续覆盖焦点、Escape 和关闭后还焦。缓存为 v235 / gomoku-shell-v167。
## 登录页签键盘语义 v234

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-account-focus.mjs。账号专项 **16/16**：检查登录页签 role=tab/aria-selected、右方向键切换、Home 定位、账号安全/找回/恢复码弹窗焦点和 Escape 行为。缓存为 v234 / gomoku-shell-v166。
## 难度套牌选择状态语义 v233

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-difficulty-focus.mjs。隔离 JAR + 真实 Chrome **11/11**：验证难度默认选中、困难选择和卡牌快攻套牌同步 aria-pressed；缓存为 v233 / gomoku-shell-v165。
## 21 点结算结果类型收紧 v232

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有 21 点浏览器套件。每席 result 仅接受 -1/0/1，异常结果会清空损坏视图；缓存为 v232 / gomoku-shell-v164。
## 21 点牌面字段类型收紧 v231

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有 21 点浏览器套件。公开牌面 rank 为 1–13、suit 为 0–3，庄家暗牌仍只要求 hidden/label；缓存为 v231 / gomoku-shell-v163。
## 排行榜字段类型收紧 v230

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有 smoke-ui-leaderboard.mjs。排行榜名称/好友码/段位和 ELO/胜场/局数/赛季分字段进入严格类型与运行时校验，错误结构仍显示失败状态。真实排行榜 Chrome 回归 34/34；缓存为 v230 / gomoku-shell-v162。

## 比大小牌值类型收紧 v229

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有比大小浏览器套件。手牌与暗选牌限定 1–10，未选 -1、王牌翻倍有效值上限 20；缓存为 v229 / gomoku-shell-v161。
## 战舰海图单元类型收紧 v228

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有战舰协议/浏览器套件。海图单元限定为 -1 到 4，覆盖海面、舰只下标、命中和落空编码；旧字段缺省兼容。缓存为 v228 / gomoku-shell-v160。
## 骰盅吹牛骰面类型收紧 v227

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有骰盅吹牛协议/浏览器套件。私有骰与开盅结果骰面使用 1–6 类型，越界值仍被视为损坏；缓存为 v227 / gomoku-shell-v159。
## 公开历史字段类型收紧 v226

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有 smoke-ui-history.mjs。公开历史 AI/计分字段以及胜者/套牌字段进入严格类型和运行时校验；缺省旧字段继续兼容，错误结构仍显示失败状态。缓存为 v226 / gomoku-shell-v158。
## 战舰隐藏视图字段收紧 v225

从应用目录运行 npm run build:frontend、mvn -q -DskipTests package，再执行现有战舰浏览器套件。sunkShips 现在是可选五位布尔数组；缺省旧字段继续显示“未知”，非布尔数组不会泄漏舰位状态。缓存为 v225 / gomoku-shell-v157。
## 人机难度弹窗键盘焦点管理 v224

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-difficulty-focus.mjs。隔离 JAR + 真实 Chrome **8/8**：检查难度 dialog 语义、默认难度焦点、Tab/Shift+Tab、Escape 取消还焦、选择困难后单次回调关闭，以及浏览器无脚本错误。缓存为 v224 / gomoku-shell-v156。
## 玩家名片背景滚动隔离 v223

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-profile-scroll.mjs。隔离 JAR + 真实 Chrome **2/2**：检查玩家名片 dialog 打开时锁定背景滚动，Escape 关闭后恢复入口焦点和背景滚动。缓存为 v223 / gomoku-shell-v155。
## 终局结算层焦点循环 v222

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-gameover-focus.mjs。隔离 JAR + 真实 Chrome **6/6**：检查终局 dialog 语义、首个出口初始焦点、Tab/Shift+Tab 结算按钮循环、Escape 关闭并回到棋盘、背景滚动释放及浏览器无脚本错误。缓存为 v222 / gomoku-shell-v154。

## 终局结算层键盘焦点管理 v221

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-gameover-focus.mjs。隔离 JAR + 真实 Chrome **5/5**：检查终局 dialog 语义、首个出口初始焦点、Tab/Shift+Tab 结算按钮循环、Escape 关闭并回到棋盘、背景滚动释放。缓存为 v221 / gomoku-shell-v153。

## 治理后台键盘焦点管理 v220

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-admin-focus.mjs。隔离 JAR + 真实 Chrome **7/7**：检查治理后台 dialog 语义、关闭按钮初始焦点、Tab/Shift+Tab 循环、Escape/遮罩关闭、背景滚动隔离和入口还焦，并确认浏览器无脚本/控制台错误。完整项目门禁为 **127 类 / 1,182 项 Java 零失败、错误、跳过**。缓存为 v220 / gomoku-shell-v152。

## 账号安全焦点循环与 Escape 关闭 v219

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-account-focus.mjs。隔离 JAR + 真实 Chrome **11/11**：检查账号安全初始焦点、反向/正向 Tab、Escape 关闭和还焦、密码找回焦点、恢复码弹窗键盘操作，以及背景滚动释放。缓存为 v219 / gomoku-shell-v151。

## 账号安全弹窗键盘焦点管理 v218

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-account-security.mjs。账号安全真实 Chrome 回归新增初始焦点、Shift+Tab 回关闭按钮、Tab 回当前密码、Escape 关闭和背景滚动释放断言。缓存为 v218 / gomoku-shell-v150。

## 举报表单键盘焦点管理 v217

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-report-focus.mjs。隔离 JAR + 真实 Chrome **10/10**：检查举报表单 dialog 语义、对象选择初始焦点、Tab/Shift+Tab 循环、Escape/遮罩关闭、背景滚动隔离和入口焦点恢复。完整项目门禁为 **127 类 / 1,182 项 Java 零失败、错误、跳过**。缓存为 v217 / gomoku-shell-v149。

## 好友私聊键盘焦点管理 v216

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-dm-focus.mjs。隔离 JAR + 真实 Chrome **8/8**：检查私聊 dialog 语义、输入框初始焦点、Tab/Shift+Tab 循环、Escape/遮罩关闭、背景滚动隔离和入口焦点恢复。完整项目门禁为 **127 类 / 1,182 项 Java 零失败、错误、跳过**。缓存为 v216 / gomoku-shell-v148。

## 成就墙焦点与异步状态保护 v215

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-achievement-focus.mjs。隔离 JAR + 真实 Chrome **9/9**：检查成就墙 dialog 语义、背景滚动隔离、关闭按钮初始焦点、Tab/Shift+Tab、Escape/还焦，以及身份令牌变化后迟到 API 响应不会覆盖当前数据。完整项目门禁为 **127 类 / 1,182 项 Java 零失败、错误、跳过**。缓存为 v215 / gomoku-shell-v147。

## 确认弹窗键盘焦点管理 v214

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-confirm-dialog.mjs。隔离 JAR + 真实 Chrome **12/12**：检查 alertdialog 名称、认输确认默认聚焦取消、Tab/Shift+Tab 双向循环、Escape 取消、确定按钮实际触发一次操作并还焦，以及单按钮提示的键盘操作。最终 JAR 的真实结算交互回归 **10/10**。缓存为 v214 / gomoku-shell-v146。

## 画布棋盘键盘操作 v213

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-board-keyboard.mjs。隔离 JAR + 真实 Chrome **10/10**：检查 11 款画布棋盘键盘网格/坐标映射、飞行棋有效路径、HTML 牌桌隐藏画布焦点、Tab/Shift+Tab、方向键坐标播报，以及五子棋空格和四子棋 Enter 通过真实 WebSocket 落子。另验房内复盘 **29/29**、生产房内复盘函数烟测 **93/93**、飞行棋烟测 **40/40**、规则/引导/Service Worker **18/18**、点格棋桌面/手机 **31/31**。完整项目门禁为 **127 类 / 1,182 项 Java 零失败、错误、跳过**。缓存为 v213 / gomoku-shell-v145。

## 玩法规则弹窗键盘焦点循环 v212

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-onboarding.mjs。隔离 JAR + 真实 Chrome 专项 **18/18**：验证 Service Worker Cache Storage 含大厅战绩脚本，以及新手引导和规则弹窗焦点操作。点格棋隔离 JAR + 桌面/390px Chrome 专项 **31/31**，确认手机触摸每手只发送一条 MOVE。项目门禁的静态资源覆盖规则通过。缓存为 v212 / gomoku-shell-v144。

## 卡牌首回合视图、键盘出牌与草稿隐私 v211

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-card-drafts.mjs。隔离 Chrome + WebSocket 真实双人建局，验证首手 3 mana / 2 maxMana 的本人牌面、对手手牌裁剪、键盘 Tab/Enter 真实出牌、目标/攻击过期草稿失效和视角越权快照清理；CardBattleEngineTest 通过，浏览器无脚本异常。缓存为 v211 / gomoku-shell-v143。

## 卡牌手牌键盘与草稿隐私 v210

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-card-drafts.mjs。隔离 Chrome + WebSocket 真实创建双人卡牌局，检查本人手牌按钮可聚焦并由 Enter 触发服务端接受的出牌；同时验证同下标过期目标/攻击草稿失效、观战或对手视角私牌越权清理，及目标标记。缓存为 v210 / gomoku-shell-v142。

## 卡牌私有视图与目标草稿恢复 v209

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-card-drafts.mjs。最终 JAR 隔离 Chrome 专项 7/7 验证合法火球目标、行动/手牌/场面变化后清理旧法术目标与攻击者、观战或对手视角出现手牌字段时清除整张牌桌和有效视图恢复；CardBattleEngineTest 通过，浏览器无脚本异常。缓存为 v209 / gomoku-shell-v141。

## RPG 战士/技能异常态恢复 v208

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-rpg.mjs。最终 JAR 隔离 Chrome + WebSocket 专项 6/6：创建真实双人 RPG 房并提交技能，随后注入损坏行动字段，确认旧战士/技能 UI 清空并在有效快照恢复后重建；页面无脚本异常。RpgBattleEngineTest 通过，缓存为 v208 / gomoku-shell-v140。

## 卡牌目标/攻击过期草稿 v207

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-card-drafts.mjs。隔离 Chrome 专项验证合法火球目标高亮、行动版本变化后同下标新牌不会沿用旧目标、场面变化后清除旧攻击者并允许重选；浏览器无脚本异常。缓存为 v207 / gomoku-shell-v139。

## 取石子堆选择与异常快照恢复 v206

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-nim.mjs。隔离 Chrome + WebSocket 专项 7/7：真实双人房选堆取子、行动版本/公开堆变化清除旧选中、损坏快照清空牌面与按钮、恢复有效状态后保持对手回合不可操作；NimBattleEngineTest 通过。缓存为 v206 / gomoku-shell-v138。

## 答题快照隐私与异常态 v205

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-quiz.mjs。隔离 Chrome 专项 6/6 检查正常四选项、未揭晓答案/对手选择泄漏时清空题面、损坏选项清理、有效快照恢复以及揭晓后的正确/本人错误标记；浏览器无脚本异常。`QuizBattleEngineTest` 和 `QuizAITest` 也通过。缓存为 v205 / gomoku-shell-v137。

## 斗地主行动版本与快照恢复 v204

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-doudizhu-isolated.mjs。完整隔离套件 7/7 通过；真实 Chrome 渲染夹具确认同样牌下标遇到新 actionVersion 会清空旧选牌，同时校验旧可选提示字段、损坏私牌快照清理、有效快照恢复和手机布局。缓存为 v204 / gomoku-shell-v136。

## 斗地主快照异常态与重发牌恢复 v203

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-doudizhu-isolated.mjs。最终 JAR 完整隔离 UI/重发牌网络套件 7/7：真实困难人机出牌、两次重发完整终局、第500手判和、过期/终局请求拒绝，以及损坏手牌快照清空旧牌桌后恢复有效状态；浏览器无脚本异常。缓存为 v203 / gomoku-shell-v135。

## 炸弹猫快照异常态与手机交互 v202

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-bomb-cat.mjs。最终 JAR 的真实桌面/390px Chrome + WebSocket 专项 9/9：覆盖偷牌目标、Escape 取消、局面版本失效、损坏快照清理旧手牌/目标及有效快照恢复；页面无脚本异常或控制台错误。缓存为 v202 / gomoku-shell-v134。

## 应用层心跳回执与半开连接回归 v201

从应用目录运行 mvn -q -DskipTests package，再执行 smoke-ui-reconnect-security.mjs 的隔离服务套件。最终 JAR 默认 JSON 回归 21/21，设置 BINARY_RESPONSES=1 回归 22/22；两者均检查应用层 PING 回执、半开连接恢复、刷新续局、离线暂停、凭证轮换、继续走棋和浏览器错误为零。静态缓存为 v201 / gomoku-shell-v133。

## 骰子竞速与宝石拍卖快照异常态 v200

从应用目录运行 mvn -q -DskipTests package，再执行 node docs/smoke/smoke-dice-gem-replays-isolated.mjs。隔离服务和 Chrome 按序执行骰子竞速 WebSocket/UI（27/27、30/30）与宝石拍卖 WebSocket/UI（28/28、27/27）；UI 用损坏快照确认旧面板与操作被清空，并验证收到有效状态后恢复。四个专项均无浏览器脚本或控制台错误，缓存为 v200 / gomoku-shell-v132。

## 隐藏信息视图校验与异常态回归 v199

从应用目录运行 npm run typecheck:frontend、npm run build:frontend、mvn -q -DskipTests package，再执行 node docs/smoke/smoke-ui-battleship-isolated.mjs。海战真实双浏览器专项覆盖秘密布舰、射击、终局、旧响应缺少逐舰字段时的未知态和 390px 布局。

骰盅吹牛脚本由隔离服务驱动，当前仓库保留 smoke-ui-liars-dice.mjs 作为真实浏览器套件，覆盖私骰隐私、叫注/开盅、观战、淘汰、移动端和损坏视图回退。两套专项均检查脚本/控制台错误，静态缓存为 v199 / gomoku-shell-v131。

## 隐藏信息玩法 TypeScript 回归 v198

从应用目录运行 `npm run typecheck:frontend`、`npm run build:frontend` 并打包当前 JAR，再执行 `smoke-ui-battleship-isolated.mjs` 和 `smoke-ui-liars-dice.mjs`。两套脚本覆盖秘密布舰/射击、叫注/开盅、旁观隐私、重连、终局和 390px 交互。静态缓存为 `?v=198` / `gomoku-shell-v130`。

## 协议编解码器 TypeScript 回归 v197

从应用目录运行 `npm run typecheck:frontend`、`npm run build:frontend`，再执行 `node docs/smoke/smoke-protocol-codec.mjs`。codec 回归 **23/23**，覆盖 JSON 回退、UTF-8/可空字段、64KB 限制、截断帧、错误 magic/版本、旧扩展字段兼容和异常帧安全拒绝。完整项目门禁为 **127 类 / 1,180 项 Java**，失败、错误与跳过均为 0。静态缓存为 `?v=197` / `gomoku-shell-v129`。

## 21 点牌桌 TypeScript 回归 v196

从应用目录运行 `npm run build:frontend`、`mvn -q -DskipTests package`，再执行 `node --max-old-space-size=128 docs/smoke/smoke-ui-blackjack.mjs`。真实回归 **34/34**，覆盖四席/八席庄家暗牌、软点数、要牌/停牌、超时同动作重试、重连、离场、观战、独立存档复盘和 1280/390/320px 布局。静态缓存为 `?v=196` / `gomoku-shell-v128`。

## 比大小 TypeScript 迁移回归 v195

从应用目录运行 `npm run build:frontend`、`mvn -q -DskipTests package`，再执行 `node --max-old-space-size=128 docs/smoke/smoke-ui-high-card.mjs`。真实多席回归 **34/34**，覆盖 4/8 人同时暗选、王牌、键盘草稿与取消、超时重试、重连、观战隐私、自然结算、存档回放与 1280/390/320px 牌桌布局；页面无脚本或控制台错误。静态缓存为 `?v=195` / `gomoku-shell-v127`。

## 账号模块严格 TypeScript 回归 v194

从根目录运行 `npm run typecheck:frontend`、`npm run build:frontend`，打包当前 JAR 后执行 `node --max-old-space-size=128 docs/smoke/smoke-ui-account-security-isolated.mjs`。账号源码已移除 `@ts-nocheck` 和显式 `any`。同一隔离 JAR 运行 `smoke-ui-reconnect-security.mjs` 后，账号安全 **36/36**、原房续局 **20/20**；完整项目门禁 **127 类 / 1,180 项 Java**零失败、错误或跳过。静态缓存为 `?v=194` / `gomoku-shell-v126`。

## 账号安全 TypeScript 回归 v193

从应用目录运行 `npm run build:frontend`、`mvn -q -DskipTests package`，再执行 `node --max-old-space-size=128 docs/smoke/smoke-ui-account-security-isolated.mjs`。真实账号安全回归 **36/36**，覆盖注册、一次性恢复码、改密、旧凭证撤销、恢复码轮换、密码找回、恢复原局、弹层层级、390px 布局和 44px 操作。完整项目门禁为 **127 类 / 1,180 项 Java**，失败、错误与跳过均为 0。静态缓存为 `?v=193` / `gomoku-shell-v125`。

## 大厅视觉兼容性回归 v192

从应用目录运行 `npm run build:frontend`、`mvn -q -DskipTests package`，再运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-game-library.mjs`。真实玩法库回归 **40/40**，覆盖 1280/390/320px 布局、44px 控件、卡片层级和筛选后真实 UNO 开局。静态缓存为 `?v=192` / `gomoku-shell-v124`。

## 等待房和邀请模块 TypeScript 回归 v191

从应用目录执行 `npm run build:frontend` 和 `mvn -q -DskipTests package`，再运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-waiting.mjs`。真实回归 **40/40**，覆盖邀请生成/复制/系统分享、断线重连、观众补位拒绝、电脑逐席确认、低人口等待提示、真实多人开局以及桌面和手机布局。完整项目门禁为 **127 类 / 1,180 项 Java**，失败、错误与跳过均为 0。静态缓存为 `?v=191` / `gomoku-shell-v123`。

## 个人战绩与最近对局 TypeScript 回归 v190

从应用目录先执行 `mvn -q -DskipTests package`，再运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-history.mjs`。真实回归 **44/44**，覆盖自然九手计分、当前身份个人战绩、公开对局、Enter/Space 打开已落盘复盘、套牌筛选、迟到请求隔离、取消、失败/重试、401/403 清理、12 秒超时及 1280/390/320px 布局。静态缓存为 `?v=190` / `gomoku-shell-v122`。

## 排行榜 TypeScript 迁移回归 v189

从应用目录先执行 `mvn -q -DskipTests package`，再运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-leaderboard.mjs`。真实浏览器回归 **34/34**，覆盖 ELO、周榜、赛季榜、玩法筛选、名片、赛季称号、真实对局后榜单更新、迟到响应、取消、12 秒超时、失败、空榜、重试、个人战绩与套牌上下文隔离，以及 1280/390/320px 布局。完整项目门禁为 **127 类 / 1,180 项 Java**，失败、错误与跳过均为 0。静态缓存为 `?v=189` / `gomoku-shell-v121`。

## 大厅窄屏布局与玩法库浏览器回归 v188

从应用目录先执行 `mvn -q -DskipTests package`，再运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-game-library.mjs`。脚本覆盖搜索、收藏、跨标签同步、存储异常、键盘焦点、1280/390/320px 无横向溢出、44px 控件、卡片遮挡和筛选后真实双人 UNO 开局，最终 **40/40** 通过。320px 使用固定宽度模拟验证 CSS 断点，页面无脚本或控制台错误。静态缓存为 `?v=188` / `gomoku-shell-v120`。

## 大厅视觉与玩法目录 v187

从仓库根目录运行 `npm ci --no-audit --no-fund --ignore-scripts`，再执行 `npm run typecheck:frontend`、`npm run build:frontend`；玩法目录纯逻辑回归为 `node gomoku-game/gomoku-game/docs/smoke/smoke-game-library.mjs`（15/15）。页面继续由 Spring Boot 静态资源提供，TypeScript 仅作为增量源码和编译入口，不要求先引入前端框架。完整项目门禁还会自动执行同一构建步骤，静态缓存初始为 `?v=187` / `gomoku-shell-v119`，浏览器回归在 v188 条目记录。

## 多人重开与离场反馈 v186

在应用目录运行 `mvn -q -DskipTests package`，再用独立数据目录启动 JAR（HTTP `19000`、WebSocket `19001`），以专用 Chrome profile 启动 CDP `9345`，执行 `node docs/smoke/smoke-ui-rematch.mjs`。可用 `APP_URL`、`API_BASE`、`WS_URL`、`CDP_PORT` 和 `OUT_DIR` 覆盖默认地址及截图目录；勿连接生产服务或复用日常 Chrome profile。

最终包真实双浏览器/390px 回归 **21/21**：准备、撤回、倒计时、双方确认再开、对手离开后禁用重开与大厅提示、旧客户端请求拒绝；浏览器无脚本或控制台错误。首跑发现尺寸断言统计了隐藏的“匹配下一局”按钮，改为仅检查可见操作后完整重跑通过。缓存为 `?v=186` / `gomoku-shell-v118`；JAR SHA-256 `9E096D76BAFC2E8B547DF6C4B87B74EE0FBA63A0B50603D6F6434392BF476520`，截图与隔离运行目录位于 `target/ui-rematch-v186-validation/`。

## 公开复盘分享与匿名落地 v185

在应用目录先执行 `mvn -q -DskipTests package`，再运行：

~~~powershell
node docs/smoke/smoke-record-replay-empty.mjs
node --max-old-space-size=128 docs/smoke/smoke-ui-replay-sharing.mjs
node --max-old-space-size=128 docs/smoke/smoke-ui-replay-controls.mjs
~~~

生产复盘回归 **74/74**。真实 Chrome 分享专项 **21/21**，覆盖键盘焦点管理、当前帧分享、独立匿名会话、复制失败回退、390px布局、失效记录、请求重试/取消及迟到响应；复盘控件专项 **37/37**。独立隔离页面无需游客或账号凭证，棋盘以真实历史的棋子位置、颜色和最后落子标记核对。缓存为 `?v=185` / `gomoku-shell-v117`；证据默认写入 `target/` 下独立目录，可用 `JAR_PATH` 和 `OUT_DIR` 指定。

## 骰子竞速与宝石拍卖公开存档复盘 v184

从应用目录运行 `node docs/smoke/smoke-record-replay-empty.mjs`。生产复盘回归 **70/70**，覆盖按轮跳转、回退隐藏后续揭晓、骰子两阶段结果、宝石拍卖结算和旧档回退。缓存为 `?v=184` / `gomoku-shell-v116`。

~~~powershell
mvn -q -DskipTests package
node docs/smoke/smoke-dice-gem-replays-isolated.mjs
~~~

未设置外部服务 URL 或 CDP 端口时，脚本自行启动本机隔离服务与 Chrome，顺序执行两种玩法的真实 WebSocket 与浏览器测试，覆盖公开归档核对、退赛、重开及390px触摸跳轮。最终包的四组专项 **107/107**，无浏览器或控制台错误；日志与截图保存在 `target/v184-dice-gem-replays-r2/`。完整项目门禁通过（127类 / 1,179项Java）；详细结果与包哈希见根目录 `PROGRESS.md`。默认 JAR 为 `target/gomoku-game-1.0-SNAPSHOT.jar`，可用 `JAR_PATH` 指定冻结包，用 `OUT_DIR` 指定新的日志与截图目录。

## 比大小公开存档独立牌桌复盘 v183

运行 `node docs/smoke/smoke-record-replay-empty.mjs`。生产复盘回归覆盖完整轮揭晓、未完成轮暗选脱敏、弃权后的历史重建、旧记录兼容和复盘交互；归档快照只包含已完成轮次，公开详情继续脱敏原始暗选牌值及王牌标记。当前回归 **64/64**。静态资源缓存为 ?v=183 / gomoku-shell-v115。

从应用目录打包后运行真实浏览器/协议专项：

~~~powershell
$env:JAR_PATH='target/gomoku-game-1.0-SNAPSHOT.jar'
$env:OUT_DIR='target/v183-high-card-archive'
node docs/smoke/smoke-ui-high-card.mjs
~~~

最终冻结 JAR 通过 **34/34**：四人和八人自然完局、公开接口暗选脱敏与逐轮快照一致、零帧/历史帧/终局牌桌、390px 手机布局、重连、观战和退出；浏览器/控制台无错误。截图与 JSON 证据位于 `target/ui-high-card-d3e70bae-5c8f-4a92-a97f-3d235375dbfa/`，390px复盘截图已查看。完整门禁与 JAR 指纹见根目录 `PROGRESS.md` v183。

## UNO 公开存档独立牌桌复盘 v182

运行 node docs/smoke/smoke-record-replay-empty.mjs，生产复盘回归 **62/62**，覆盖 UNO 开局公开快照、各席余牌、顶牌、当前颜色、方向、摸牌、换手、UNO 和终局帧；生产脚本同时保护旧记录、零行动记录及其它玩法兼容性。打包 JAR 后运行 node docs/smoke/smoke-ui-uno.mjs，真实双端对局与复盘专项 **25/25**，验证复盘打开、桌面/390px 布局、重连和操作隐私，证据目录为 target/uno-live-182。静态资源缓存为 ?v=182 / gomoku-shell-v114。

## 斗地主公开存档独立牌桌复盘 v181

运行 node docs/smoke/smoke-record-replay-empty.mjs，生产复盘回归 **61/61**；打包 JAR 运行 node docs/smoke/smoke-ui-doudizhu-isolated.mjs 的真实斗地主/协议专项 **7/7**，证据写入 target/ui-doudizhu-*。新增斗地主案例覆盖叫分阶段、地主/农民与叫分、各席公开余牌、出牌牌面、过牌保留牌面及两家连续过牌后的重新领出；零行动、旧记录和其它玩法兼容性继续受同一套门禁保护。静态资源缓存为 ?v=181 / gomoku-shell-v113。

## 海战公开存档逐帧复盘 v179

运行 node --max-old-space-size=128 docs/smoke/smoke-ui-battleship-replay.mjs。隔离打包服务配合浏览器，验证公开存档双海域与舰队终局揭晓、布舰和中间帧隐私、命中/落空坐标、Home/End/滑杆/播放/暂停、倒退撤销未来信息、390px 手机布局与控件可达性，并确认其它 HTML 玩法仍用原文字战报。截图和运行结果写入独立 target/ui-battleship-replay-* 目录。生产回归 smoke-record-replay-empty.mjs 将海战逐帧保密及席位映射检查纳入默认项目门禁。

## 结算指南与海战真实终局 v178

应用目录运行 `node docs/smoke/smoke-settlement-reasons.mjs`，执行生产结算原因函数、实际调用片段、指南表与24种玩法目录；覆盖退出归因、正常胜负回退、每种玩法指南完整性、海战语义和未知玩法中性提示。已加入默认项目门禁和CI；可用 `APP_SOURCE` 指向冻结app.js、`OUT_DIR` 保存独立报告。旧实现51通过/3失败，最终54/54。

打包后以 `JAR_PATH` 指定冻结包、`OUT_DIR` 指定全新目录，运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-final-action-forfeit.mjs` 检查退出及真实reload后的海战建议；旧包45通过/5失败，最终包50/50。运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-battleship-isolated.mjs` 可完成真实鼠标/触摸部署、逐舰命中、自然终局与桌面/390px解释验收。页面前置只解决后台Chrome调度；早期加载超时与旧包自然终局文案失败分别保存在独立目录，不混作同一结果。

最终证据 `target/v178-guide-browser-final/`、`target/v178-natural-guide-final/`，冻结包哈希和完整门禁范围见根目录 `PROGRESS.md`。

## 海战与21点退出终局 v177

应用目录打包后运行 `node --max-old-space-size=128 docs/smoke/smoke-ui-final-action-forfeit.mjs`。可用 `JAR_PATH` 指向冻结JAR、`OUT_DIR` 指定全新证据目录；未配置外部URL/CDP时，脚本自建独立服务、数据目录和Chrome，并关闭本次进程。

真实1280px/390px双页面覆盖海战布船认输、完整部署并开火后离房、21点停牌后最后一席认输。验证隐藏信息、最终揭晓、权威手数/序号、观众MOVE→OVER、history/effects与存档，以及页面reload后仅发送持原会话的RECONNECT。空值标识字段与省略字段均视为已脱敏。`assertions.json` 保存业务检查，`shots/` 保存终局与恢复截图；访客凭证只在内存。

Java定向运行 `mvn "-Dtest=FinalActionForfeitRoomTest,BattleshipEngineTest,BattleshipRoomPrivacyTest,BattleshipAITest,BlackjackRoomTest,BlackjackEngineTest" test`，53/53通过，其中新房间测试9项还覆盖计时超时和重复结算。最终同脚本旧包29通过/16失败、新包45/45；目录 `target/v177-browser-final-red/`、`target/v177-browser-final-green/`。完整门禁、冻结包哈希与早期脚本问题说明见根目录 `PROGRESS.md`。

## 卡牌结束回合复盘 v175

卡牌棋谱将一次结束回合保存为 `[side, 101, automaticAttackCount]`，房间 effects 与 moveHistory 逐条对齐；文字复盘明确显示结束回合及其自动攻击次数。自动攻击造成的英雄伤害/吸血、亡语和回合抽牌疲劳继续写入当前行动 effects。相关单元与房间回归运行：`mvn "-Dtest=CardBattleEngineTest,CardBattleRoomTest" test`；生产复盘文案与房间复盘逻辑运行：`node docs/smoke/smoke-room-replay.mjs`。记录格式不改变既有出牌、手动攻击和旧记录解码。完整门禁和冻结包验证结果见根目录 `PROGRESS.md` v175。

## 固定结算操作、短屏与真实重开 v173

应用目录打包后以独立输出目录运行：

~~~powershell
$env:JAR_PATH='target/v173-release-verified-r2.jar'
$env:OUT_DIR='target/my-settlement-actions'
node --max-old-space-size=128 docs/smoke/smoke-ui-settlement-actions.mjs
$env:OUT_DIR='target/my-settlement-layout'
node --max-old-space-size=128 docs/smoke/smoke-ui-doudizhu-forfeit.mjs
~~~

第一份脚本使用真实双人飞行棋与隔离浏览器身份，CDP只延迟真实名片/任务/成长响应；检查320/390/1280px下按下后加载、原位置松开仍能进入零手复盘，按钮几何稳定、目标44px及无横向溢出，保存脚本/JAR哈希。冻结v172同字节脚本9项业务检查中4失败，最终v173包10/10（含控制台检查），证据 target/v173-settlement-actions-red-r3/ 与 target/v173-settlement-actions-final-green/。

第二份脚本保留真实三人斗地主各类认输与终局隐私检查，详情滚动兼容旧布局；新增390/320×568短屏原生Home/End、固定全部44px按钮和三票重开后再次认输复顶。最终包13/13，证据 target/v173-doudizhu-settlement-final-green/。首候选包实际复现旧偏移561与标题出屏，随后遇后台CDP超时；最终脚本只增加页面前置调度，红测脚本与差异收据另存 target/v173-settlement-scroll-reset-red/，不冒称最终同字节完整红测。私牌截图继续用临时遮罩并finally恢复。

Java专项可执行 mvn '-DforkCount=0' '-Dtest=SimultaneousForfeitRoomTest' test，新类18/18；真实网络6场景440检查的逐席终局/观众/原会话重连证据在 target/v173-simultaneous-network-green/audit.json。完整门禁、冻结包哈希及验证边界见根PROGRESS.md。

## 房内与公开存档复盘控件 v172

应用目录运行 node docs/smoke/smoke-record-replay-empty.mjs，覆盖复盘输入边界、手动定位暂停、末帧即时停止、关闭/重开/替换记录的定时器隔离、动态 aria-label 与零手控件；当前绿色回归 **58/58**，红绿证据分别在 target/v172-archive-controls-red/ 与 target/v172-archive-controls-green/。V8 数字为指定生产函数源码跨度，不代表全项目覆盖率。

打包后运行真实浏览器专项：

~~~powershell
$env:JAR_PATH='target/v172-release-verified.jar'
$env:OUT_DIR='target/v172-replay-controls-browser-green'
node --max-old-space-size=128 docs/smoke/smoke-ui-replay-controls.mjs
~~~

脚本使用真实九手五子棋，同时检查房内复盘与公开存档复盘在 1280/390/320px 下的滑杆触控、原生 Home/End/方向键、播放/暂停/末帧行为、零手禁用状态、aria-label 和横向溢出。冻结 v172 包通过 37/37，浏览器/控制台无错误；证据目录为 target/v172-replay-controls-browser-green/，脚本 SHA-256 为 64468A66D135B657B3E508B40F83F28D41E27EE997A4688EA893E1A51791AF97，绑定 JAR SHA-256 为 9595ACF00F7F85F67ACAB72751BFD5283F4806930221002EAD40978C67DF7001。本地浏览器验证不代表公网容量或真人留存改善。

## 飞行棋叠子交互与历史回放 v171

飞行棋生产renderer、历史位置重建和Canvas点击分支共40/40；房间复盘92/92、公开存档45/45。同脚本在冻结v170静态源分别17通过/23失败、91通过/1失败、44通过/1失败，证据 target/v171-final-red/。覆盖起飞叠子、拆子、撞回多个敌子、终点共享、PASS、完整/损坏/缺失快照、反向跳转、末帧退出与实盘view隔离。三项V8源码跨度覆盖均超过99%，不代表全项目或行覆盖率。

真实浏览器专项：

~~~powershell
$env:JAR_PATH='target/v171-release-verified.jar'
$env:OUT_DIR='target/ui-flight-chess-stacks-local'
node --max-old-space-size=128 docs/smoke/smoke-ui-flight-chess-stacks.mjs
~~~

v170同字节脚本复现9项产品失败，其中一次物理点击受阻后明确记录合法MOVE回退；v171的18次真实操作没有回退，22/22通过，无控制台错误。房内和公开存档均核对逐枚Canvas位置，含390px与终局末帧；8张截图及进程退出收据在 target/v171-flight-stacks-browser-green/。测试后只修首部注释，可执行正文一致，见 comment-only-change.json。冻结包及完整门禁证据见PROGRESS.md v171；默认八份VM计数更新为23/15/29/560/45/40/76/92。

## 房间复盘与围棋提子 v170

应用目录运行 `node docs/smoke/smoke-room-replay.mjs`：直接执行生产初始化、消息处理器、复盘函数及11个棋盘绘制器，模拟DOM/Canvas/定时器，检查零手局、随机初盘、终局恢复、历史替换、多人末帧、合法提子/PASS、同步与旧回调隔离。默认项目门禁及CI包含该脚本；当前91/91。可用 `APP_SOURCE`、`CATALOG_SOURCE`、`HTML_SOURCE` 指定冻结源码，`OUT_DIR` 指定独立证据目录。重开计数专项同脚本先89通过/2失败，再91/91；V8覆盖仅为报告指定函数的源码跨度。

`smoke-ui-room-replay.mjs` 使用真实隔离Java服务、Chrome及合法WebSocket协议，六组旅程覆盖暗棋、四人点格棋、飞行棋零手/实际起飞、五子棋自然胜局及重开、围棋真实提子与双PASS。以 `JAR_PATH` 指定不可变JAR、`OUT_DIR` 指定全新目录后执行 `node --max-old-space-size=128 docs/smoke/smoke-ui-room-replay.mjs`。不配置外部URL/CDP时会自建独立服务与Chrome，并仅清理本次进程；脚本保存源码/JAR哈希、业务断言、公开帧与截图，业务报告不写访客令牌。

最终冻结包 `target/v170-release-verified.jar`（SHA-256 `3F9913662E1554995E7EAED33C907BFFC2D83D611E1F82036BADD145C9C20E3B`）通过29/29。最终同脚本在首个v170包27项业务通过、1项重开页面计数失败，修复后28项业务及1项控制台检查通过，六旅程无异常；证据 `target/v170-room-replay-counter-red/`、`target/v170-room-replay-release-browser-green/`，自建进程已退出。

围棋公开存档回归扩展为44/44，同脚本旧实现有2项失败；房间回归、构建来源、浏览器和进程退出证据见PROGRESS.md v170。八份无服务VM的默认计数为codec23、玩法库15、metadata29、HTML手数560、存档44、飞行棋13、PASS76、房间91。

## 围棋/飞行棋PASS权威计数 v169

`node docs/smoke/smoke-pass-move-count.mjs` 直接运行生产handleGameMove，检查围棋PASS、飞行棋跳过及普通棋盘动作；权威手数、序号各自校准，重复、零、非法、缺字段和旧协议均覆盖。默认项目门禁包含该脚本。

`smoke-ui-flight-chess-forfeit.mjs` 在v168完整存档链路上加入稳定围棋路径：双方正常落子各一次后轮流PASS，逐次核对真实广播与两端手数、DOM及最终4手存档；飞行棋实际合法动作也逐条检查显示手数。旧v168包已明确复现首次PASS实际3手却显示2手，证据 `target/v169-pass-browser-red/`。

相同脚本（SHA-256 `C81BE581A14733838116F316EA2A203A3D9C910BD6AD0C036033306A2B7F0948`）在冻结v169新包通过18/18，含本次飞行棋2次PASS与5次走子。JAR SHA-256 `8879402DF61D22B2E8956AE6C6F6702C46F01A7D2EEB96DBBD28982899EBE4C0`；证据 `target/v169-pass-browser-green/`，自建Java/Chrome均退出。默认项目门禁和GitHub CI均包含七份无服务依赖的VM回归；CI缓存脚本改为Bash here-string以维持合法YAML，解析及本机Bash执行证据在 `target/v169-project-check/ci-verification.json`，不代表远端CI已经运行。

提交前仅清理三个模块末尾空行后，再冻结 `target/v169-git-verified.jar`，SHA-256 `335F488B93B2E72B37A48CB453340989D1C7F70E41AFCE0703DB79F637845E7F`。同脚本复验18/18，飞行棋本次7次PASS/7次走子，证据 `target/v169-pass-browser-git-green/`；包内17静态及188应用类匹配，241份Java源码/测试与v168完整通过时一致。本机CI命令再次通过，Java/Chrome均退出。

## 零手存档与飞行棋末帧 v168

应用目录运行 `node docs/smoke/smoke-record-replay-empty.mjs` 与 `node docs/smoke/smoke-flight-chess-replay.mjs`，分别执行生产复盘函数及真实游戏目录、生产飞行棋渲染器，覆盖24玩法的完整零手/失档区别、正常播放恢复、末帧公开离场、实际人数与旧记录兼容。两项均加入 `scripts/verify-project.ps1` 默认门禁；V8覆盖率只计被测函数的源码跨度，不是全项目行覆盖。

打包后运行 `node docs/smoke/smoke-ui-flight-chess-forfeit.mjs`，自动启动隔离JAR及Chrome，验证正常开局认输、真实会话重连、零手列表/详情和桌面/390px复盘、实际合法起飞后的中间/末帧、缺字段旧记录fixture及RPG真实零手。可设 `JAR_PATH`、`OUT_DIR` 指定冻结产物和新证据目录。失档和旧记录fixture与真实房间路径分别标注，不注入骰子或盘面。

## 点格棋离房终局进入存档复盘 v167

smoke-ui-dots-boxes.mjs 增加真实两人房间最后对手离房场景：验证 390px 在线退出席、公开列表和详情的 terminalInactiveSides、复盘中间帧与末帧，以及缺少新字段的旧记录兼容。smoke-ui-dots-boxes-isolated.mjs 自动启动打包 JAR、随机 HTTP/WebSocket/CDP 端口、独立数据目录和 Chrome profile。运行 node docs/smoke/smoke-ui-dots-boxes-isolated.mjs，可用 JAR_PATH、JAVA_BIN、CHROME_BIN、OUT_DIR 覆盖产物/工具/证据位置。真实桌面与 390px 套件 31/31、隔离启动器 2/2，证据 target/ui-dots-boxes-82278189-b944-404b-8e8e-633ce3045b1c/，最终 JAR SHA-256 5FDDE853B2E7127F759B6813B8C8098C67A83C4B7FEF69FE9032347946DE8B9F。服务重载持久化与列表摘要由 DotsAndBoxesRoomTest 另验 3/3。

## UNO / 斗地主认输终局牌桌快照 v166

smoke-multiplayer-quit.mjs 使用真实 WebSocket 房间命令验证 UNO 四人局退出继续与最后存活者胜出，以及斗地主地主认输后两名农民共同获胜。新增断言检查 GAME_OVER 到达前的最后 GAME_MOVE 已携带终局牌桌视图；moveCount / moveSeq 不增长，UNO 与斗地主私牌仍按接收者隔离。运行底层脚本时需提供 REST_URL 和 WS_URL 并连接隔离服务；smoke-multiplayer-quit-isolated.mjs 会启动独立打包服务和 Chrome harness，可通过 JAR_PATH 指定冻结 JAR、OUT_DIR 指定新证据目录。

应用目录运行 smoke-multiplayer-quit.mjs 为真实网络套件，最终 **9/9**；斗地主冻结包边界另有网络 **24/24（7 场景）**、Chrome **13/13（4 场景）**、同数据真实重启 **7/7**，证据目录 target/doudizhu-forfeit-305ce9a7-111c-4659-acf1-92123aeee79a。v166 JAR SHA-256 为 311D3BA0EBF2D7B49B171B25039DB7D537223B086942CAE2BEFEA06A3E06C7A3，静态缓存保持 v165/shell97。首次独立启动器健康检查超时保留在 target/multiplayer-quit-isolated-c3c9af01-b053-48b0-94dc-a200405de385，不计入结果；后续两个真实脚本运行均 9/9。社交统计真实重启及运营/举报 UI 证据仍以冻结 v163 的独立目录为准。

## 炸弹猫退出、真实重连和持久化 v163

新增 smoke-game-move-sequence.mjs 执行真实 games.js、mod()、applyViewData() 与完整handleGameMove，逐个验证全部13种HTML模块。应用目录运行 node docs/smoke/smoke-game-move-sequence.mjs，可用OUT_DIR指定全新目录；默认项目门禁已包含。最终同脚本旧实现209通过/351失败，修复后560/560；HTML局部源区间V8覆盖514/518（99.23%），不是行/整函数/项目覆盖。2/56是独立字段的健壮性契约，不是HighCard真实场景。

两份新Java测试 BombCatForfeitTest / BombCatForfeitRoomTest 使用正常完整牌组、2–8人35初始席位、真实DRAW/REINSERT_TOP与公共房间命令，覆盖日志原因、最终MOVE→OVER、live=SYNC、私牌、战绩及服务关闭重建。修正精确事件断言后的同一40项，在隔离旧Java副本39失败，当前40通过；旧副本生产逐文件匹配冻结v162。最初子串断言误匹配规则正文的收据单独保留，主证据为 target/v163-corrected-red 和 target/v163-tdd-corrected-green。

smoke-ui-bomb-cat-forfeit.mjs / smoke-ui-bomb-cat-forfeit-isolated.mjs 新增5桌真实WS、2/3人Chrome及观众、真实reload会话重连与同数据服务重启。以JAR_PATH指定不可变包、OUT_DIR指定从未使用的目录，再执行 node docs/smoke/smoke-ui-bomb-cat-forfeit-isolated.mjs；启动器自行选择隔离HTTP/WS端口，仅关闭本次自建Java/Chrome。单独浏览器入口必须显式设置APP_URL/REST_URL/WS_URL，不能误用外部服务。凭证和私牌面仅在内存；截图用临时CSS隐藏手牌/预知区域并finally恢复，报告只留公开状态与计数。390px检查限定为横向fit与非空44px结算按钮，不代替长结算滚动几何或真人体验验证。

完整原始 scripts/verify-project.ps1 -InProcessTests -SkipDocker 通过122类/1,102项Java，失败/错误/跳过均0；128份JS/mjs、4份PowerShell语法及codec23/玩法库15/metadata29/计数560全绿。122份新生Surefire与源码/门禁输入快照在target/v163-project-gate；额外相关16类148项及临时两类JaCoCo在target/v163-tdd-related-coverage、target/v163-coverage。覆盖仅本轮4条可执行行/4条件分支100%，旧类整体不足80%的结果未隐去；MAVEN_OPTS恢复，POM不变。Docker跳过，sh不可用未验。

主浏览器红绿使用同一最终脚本：主脚本SHA-256 21EF9B7874C55023D51DD2E0A19A5609815804D2C76109CC186EBAA75DA821AB，启动器4B63747C447B903257AC947CE9656524C49A2296B3151ABB8156BBB1730AF6CD。旧包 target/v163-bomb-cat-red-final2 完整得到网络115通过/66产品失败、Chrome17通过/21产品失败、运行时2/2、重启5/5；更早输出中的测试口径/导航竞态问题不作为主产品红灯。新包 target/v163-bomb-cat-green 网络181/181（5桌）、Chrome38/38（2/3人及观众）、运行时2/2、同数据重启5/5、启动器5/5。新context真实reload后仅RECONNECT；5份存档hash不变且无重复，任务接口与战绩/周榜/赛季一致。

不可变包 target/v163-final-verified.jar SHA-256 D6A0442CCBC353ECE0CA96782DFD78FC4B112F03E30A93DA20A1B9E841DEA297，38,221,802 bytes，163/v95；17 static三方一致、188 class匹配本次编译输出，较v162仅两类改变。保留11张390px图，root实际查看8张，布局验证仅横向fit和非空44px按钮；CSS未变，不宣称重跑v162长结算滚动专项。最终索引 target/v163-final-verification.json 汇总同测试红绿、完整门禁、包、真实重启、视觉及独立审查；进程清理由独立读回确认。社交运营浏览器专项未重跑，本地结果不证明真人体验、留存或公网容量；每日规则常驻，未提交、推送或部署。

## 玩法说明初始化与真实终局重连 v162

`smoke-game-metadata.mjs` 执行真实 games.js 及 app.js 的 mod/htmlPanelIds/initGameModule，检查全部 24 种玩法在四种状态中的说明与面板切换，同时验证未知玩法回退、缺失 DOM 和连续切换。应用目录运行 `node docs/smoke/smoke-game-metadata.mjs`，可用 OUT_DIR 指定新目录；默认项目门禁已包含此回归。相同脚本旧实现为 2 通过 / 27 失败，修复后 29/29；172 次初始化，命名函数 V8 block-range 命中 15/16（93.75%），不含独立回调，也不等同全项目覆盖。红绿报告与相同脚本快照保存在 target/v162-metadata-red、target/v162-metadata-green。

`smoke-ui-doudizhu-forfeit.mjs` 继续原有全部业务与 390px 布局检查，新增 11 席终局说明/状态契约。超时恢复只复用原游客身份和会话，真实 RECONNECT/GAME_SYNC，不注入玩法、房间或局面；前后帧同时检查正确页脚和未被回合提示覆盖的 OVER 结果。以 JAR_PATH 指定打包 JAR、OUT_DIR 指定全新输出目录，执行 `node docs/smoke/smoke-ui-doudizhu-forfeit-isolated.mjs` 可运行真实网络、Chrome 和同数据重启流程。

旧包干净红灯在 target/v162-recovery-footer-red2：网络 24 项 / 7 桌通过，原 8 项业务/布局检查通过且运行错误为空；普通认输 9 席正常，仅超时恢复胜/负两席的前后页脚共四字段失败。四组手机标题、底部按钮、复顶均正常。新增 gate 失败后原 harness 末项与重启阶段未执行，不宣称旧包整套通过。更早 target/v162-recovery-footer-red 是端口冲突、零产品断言的环境失败，证据与独立清理均保留。

本轮完整原始门禁 `scripts/verify-project.ps1 -InProcessTests -SkipDocker` 退出 0：120 类 / 1,062 项 Java 零失败、错误、跳过，125 份 JS/mjs、4 份 PowerShell 语法及 codec23/玩法库15/metadata29 通过，结算原因另显式通过28项。Docker、sh 均缺失，未验证。串行打包冻结 target/v162-final-verified.jar，SHA-256 C4831C0C9CDF07BB41761332340893D7438BFAE6E27AD2BF74C7BD9220536C47；17 个静态资源与源码一致、188 个应用 class 与上一最终包一致，版本162/v94。命令、退出码、新生XML、源码快照与产物核验在 target/v162-project-gate。

最终 `target/v162-recovery-footer-green` 使用上述不可变包，一次通过网络 24/24（7 桌）、Chrome 10/10、同数据真实服务重启 7/7、启动器 5/5。11 席 metadata（普通认输 9 席、真实超时恢复胜/负 2 席）均核对真实页脚及前后帧 OVER、胜负和状态，浏览器错误为空。断线实测 60,007ms，实际行动收讫 23,034/46,046ms，及时重连跨原截止时间 1,381ms 仍正常；7 份存档 hash 不变、无重复，任务接口和派生统计一致。运行收据 `target/v162-recovery-footer-green-run.json`，完整摘要 `target/v162-recovery-footer-green/verification-summary.json`，所有自建 Java/Chrome 均确认退出。

四组手机布局等待真实奖励 chips 5/5/3/3 与各两名社交对手；顶部 scrollTop=0、title.top=20px，末尾 44px 按钮和复顶通过。保留 15 张截图，root 查看 10 张，视觉范围记录在 `target/v162-root-visual-review.json`；超时胜者手机自然视口未显示下方页脚，正确文本由真实 DOM 断言证明。最终索引 `target/v162-final-verification.json` 汇总同脚本红绿、全量、产物、布局、清理和独立审查。社交运营浏览器专项本轮未重跑；每日规则正文继续常驻，本地结果不证明真人体验、留存或公网容量，未提交、推送或部署。

## 斗地主叫分退出、断线与持久化 v161

应用目录先运行专项，再打包并指定最终 JAR，用全新输出目录运行隔离套件：

~~~powershell
mvn '-DforkCount=0' '-Dtest=Doudizhu*Test' test
node docs/smoke/smoke-settlement-reasons.mjs
mvn -DskipTests package
$env:JAR_PATH = (Resolve-Path target/gomoku-game-1.0-SNAPSHOT.jar).Path
$env:OUT_DIR = Join-Path (Get-Location) ('target/forfeit-' + [guid]::NewGuid().ToString('N'))
node docs/smoke/smoke-ui-doudizhu-forfeit-isolated.mjs
~~~

完整项目门禁仍从仓库根目录运行 `./scripts/verify-project.ps1 -SkipDocker -InProcessTests`。本轮实际将 Java 全量与原脚本非 Maven/非 Docker 阶段分开执行，不能冒称上述整条脚本已运行：Java 120 类 / 1,062 项全绿，124 份 JS/mjs、4 份 PowerShell 语法及 codec23/玩法库15通过；sh 不可用，Shell 语法未检查，Docker 跳过。收据 target/v161-fullgate-receipt.json、target/v161-native-static-receipt.json；后者绑定逐字抽取的原门禁阶段与源码 hash。初始161/v88证据保留，按既有对应规则修为161/v93后重新验证静态资源再打包。

新增引擎32项、房间18项，旧实现50项中44失败，修复后50/50，斗地主合计13类/177项全绿。18个房间场景经真实命令/EmbeddedChannel覆盖三阶段、三席及SURRENDER/LEAVE，核对63次广播、72份私有SYNC和18次存档服务关闭重建；显式LEAVE者不接收GAME_OVER，但负场仍落盘。检查身份战绩、每日胜场（胜场任务的统计来源）、周榜、赛季、Elo不变及重复终局幂等。红绿与全量XML分别保留在target/v161-{red,green,focused,fullgate}-surefire。

未定地主时退出者负、其余两人共同胜，是本轮明确的新边界；已定地主后沿用原阵营规则。前端生产函数及handleGameOver实际调用表达式VM回归28/28，累计退出名单只在唯一退出者为本人时使用个人原因；多人累计时中性解释。两轮红灯与最终报告见target/v161-ui-reasons-*。临时覆盖仅Engine/AI，行/分支分别99.15%/85.56%、100%/95.58%，四个变更方法均过80%，POM不改、环境恢复，不代表全项目覆盖率。

新网络脚本只接受显式REST_URL/WS_URL，不操作外部服务；隔离启动器使用同一不可变JAR与独立data目录，覆盖7桌退出、真实60秒断线、及时重连取消及同数据真实进程重启。Chrome脚本点击认输确认和叫3，并查看桌面/390px的胜者、退出者、未退出却判负的队友及TIMEOUT恢复。截图只遮蔽底层私牌，结算区不改；凭证仅供套件内存检查点，公开报告不存凭证或私有手牌。

最终执行证据为target/v161-forfeit-layout-final和target/v161-forfeit-layout-final-run.json：网络24/24（7桌）、Chrome9/9（4组场景）、同数据真实服务重启7/7（21名参与者）、启动器5/5，真实接口任务进度/可领取态及其他派生统计前后一致。断线宽限实测60,130ms，23,046/46,042ms两次真实行动排除30秒步时抢先；重连取消后跨原期限1,214ms仍存活。最终JAR target/v161-layout-final-verified.jar，SHA-256 F424E4CD84977B1E1F5890D3238AEAB5273DD1E6D2BB92FC213E082DA3AF6132，前后不变；19项资源/编译类匹配，与首包相比其中仅style.css变化。Java全量先于缓存/CSS修正，相关Java源码及覆盖采集class与最终包一致；不是最终打包时重跑了全量Java。

布局回归等待真实成长/任务快照、奖励筹码及两名社交对手加载，不合成长内容；原生外层scrollIntoView后检查内层顶部、底部和恢复顶部。最终4种手机结算均scrollTop=0、title.top=20px，标题/底部44px按钮/复顶通过；15张截图中12张去重场景已逐张查看，进程清理与视觉记录见target/v161-root-{process-verification,visual-review}.json。旧包同版脚本的干净红灯在target/v161-mobile-title-red-5：标题仍高出起点12.3–40.1px，末尾按钮均可达。首轮UI8不覆盖此布局断言；更早原生0xC0000409中断、测试就绪等待错误及初版几何证据分别保留，不能冒充产品失败或已定位的原生问题。脚本最终等待WS OPEN与可见大厅/真实初始快照，不要求大厅合法为空的myId已赋值。

最终索引target/v161-final-verification.json，三份专项脚本快照与当前源匹配，两Java及Chrome均独立确认退出。本轮未重跑社交运营浏览器套件或Docker，sh不可用；每日任务说明保持常驻，未提交、推送或部署。超时恢复截图的底部玩法提示仍是五子棋，已只读定位为OVER路径漏刷新（target/v161-recovery-context-followup.json），已在 v162 单独补回归修复，仍不属于 v161 本套件9项通过断言；自动化不证明真人体验或留存改善。

## 斗地主混档、重发牌与行动上限 v160

应用目录顺序运行专项、打包及隔离 Chrome + 网络套件；完整门禁从仓库根目录运行：

~~~powershell
mvn '-DforkCount=0' '-Dtest=Doudizhu*Test' test
mvn -DskipTests package
node docs/smoke/smoke-ui-doudizhu-isolated.mjs
~~~

~~~powershell
./scripts/verify-project.ps1 -SkipDocker -InProcessTests
~~~

种子基线为 24 同档 + 192 混档 + 192 强制一次重发 + 24 强制两次重发，共 432 个主配置、1,248 次执行。408 配置各重复两次，最后 24 配置仅执行一次。逐动作验证合法出牌、真实扣牌、54 张守恒、四视角隐私、昵称、版本、公开历史、重发状态与阵营/倍数。主报告 19,173 次行动、78,420 份视角快照；四报告在红灯/绿灯/最终全量/最终覆盖采集字节一致，原同档报告与 v159 不变。混档验证按席位决策的契约，GameRoom 仍共享难度；不叫前缀是强制测试命令。

行动上限统一 500 次，合法整手胜优先；正叫在授地主/揭底牌前判和，空赢家摘要安全。7 项上限测试仅整手胜边界使用剩余单张夹具，其余真实累计不叫。两项 EmbeddedChannel 房间测试不注牌或历史；另补两项真实发牌的叫分权限/无效命令状态不变契约。首轮红灯 16 项中 7 失败（无错误/跳过）；最终斗地主 11 类 / 127 项、全量 118 类 / 1,012 项 Java 全通过，codec23、玩法库15通过。最终归档 target/v160-finalgate-surefire、运行收据 target/v160-finalgate-receipt.json；Windows PowerShell 归档器故障及恢复在收据中单独记录，不冒充产品失败或额外测试运行。

覆盖报告 target/v160-coverage-final-summary.json：Engine 行/分支 99.14% / 83.33%，AI 100.00% / 95.58%；变更方法均100%。首次 Engine 分支79.35%的证据保留在 target/v160-coverage-initial，补契约后才生成最终报告；仅两类范围，POM不改、环境恢复，不代表全项目覆盖率。

启动器现先跑原 UI 专项，再执行 smoke-doudizhu-redeal.mjs，复用同一隔离服务。该新脚本只接受显式 REST_URL/WS_URL，不自行启动或停止外部服务：三认证玩家及一观战者，两次重发后按本人服务端提示完整出牌；另一桌 499 次不叫、第500次正叫 DRAW、2,000视角、重发前旧版本拒绝及终局后同步保持 FINISHED。25秒真实PING维持所有连接。公开证据仅含公开历史及脱敏元数据，不含凭证或私有手牌。

本次新 JAR：Chrome31/31（22真实流程、9渲染边界）、网络10/10、启动器7/7；本次正常网络对局 24 次行动完成。桌面/390px/过牌建议截图已查看，自建Java/Chrome退出，证据 target/v160-doudizhu-recheck、target/v160-browser-recheck-receipt.json。SHA-256 331CE4FF1BFE9357881D9CF052EC4BE575B7016B0C6A17BE7BCCA45AFF6A47F4；19项资源/编译类匹配，AI及17静态资源与v159相同，Engine更新，缓存155/v87，索引target/v160-final-verification.json。

首轮 target/v160-doudizhu-final 的 UI31通过，但网络子进程0xC0000409原生退出、无网络报告，根因尚未定位；首轮不算通过。保留原始证据与 target/v160-browser-first-failure.json、target/v160-browser-first-cleanup.json；增加不含凭证或私牌的同步progress.json后，同一JAR在recheck目录完整复跑通过。运行器改为独立stdout/stderr并等待进程退出，避免Windows PowerShell错误流中断清理。

每日任务说明按用户选择常驻。Docker/社交运营套件本轮未重跑，不将历史社交结果绑定此包；不宣称真人强度或留存改善。后续先动态复现叫分期退出胜方可能含退出者的静态问题，另行定义规则与TDD；本轮未提交、推送或部署。

## 斗地主困难档报单防守 v159

应用目录顺序运行专项、打包和浏览器，仓库根目录运行全量门禁：

```powershell
mvn '-DforkCount=0' '-Dtest=Doudizhu*Test' test
mvn -DskipTests package
node docs/smoke/smoke-ui-doudizhu-isolated.mjs
```

```powershell
./scripts/verify-project.ps1 -SkipDocker -InProcessTests
```

困难档自由领出遇敌方仅余一张时优先普通多张牌，否则领最大自有单张。14 项新增固定牌局覆盖全座位敌我、队友报单不触发、低中档/应牌不变、整手胜和火箭边界、私有入口保护、提示无副作用；局面由测试钩子设置并校验单副牌 rank 数量。新增真实房间测试通过真实叫分、出牌与两次 PASS，让定时电脑在 moveSeq=7 自由领出，并核对扣牌和分视角广播。旧实现 40 项中 **11 失败、0 错误、0 跳过**；修复后斗地主 **9 类 / 112 项**全绿。红灯 XML `target/v159-hard-lead-red-surefire`，绿灯 XML `target/v159-doudizhu-green-surefire`。

全量 **116 类 / 997 项 Java**零失败、错误、跳过，codec **23/23**、玩法库 **15/15**与脚本/缓存检查通过；Docker 配置检查本次跳过。全量归档 `target/v159-final-project-surefire-xml`、`target/v159-final-project.log` 和 `target/v159-final-gate-runtime.json`。临时覆盖只采集 AI：行 **100%**、分支 **95.24%**，新增方法行/分支均 **100%**，报告 `target/v159-coverage-summary.json`；POM 无改动、环境已恢复，不代表全项目覆盖率。

原 24 个同档种子配置均正常完局，困难档 33–61 次行动；8 个困难配置中 5 个与 v158 历史不同，简单/中等 16 个完整报告不变。主报告 1,136 次行动、4,640 次视角快照，专项/全量/覆盖复跑一致；另两次确定性复跑不算独立样本。逐局 `target/v159-final-seeded-report.json`，独立审计 `target/v159-report-audit.json` 统计真实差异，不要求中等/困难历史相同。

新包隔离 Chrome **31/31**（22 项真实流程 + 9 项渲染边界）、启动器 **4/4**，桌面和 390px 截图已人工查看；同包绑定与协议、截图在 `target/v159-browser-receipt.json` 和 `target/v159-doudizhu-final`，自建 Java/Chrome 已退出。当前无 agent-browser 命令，复验沿用项目既有隔离 CDP 脚本。随机浏览器牌局不替代新策略的固定牌局与真实定时房间验证。

JAR SHA-256 `A24A7CBD7F26573CCFF62CCB278D942D6EA7C6550DF877B38E9BD3AE692D4F15`，19 项产物资源/编译类匹配，缓存仍为 `?v=155 / gomoku-shell-v87`。索引 `target/v159-final-verification.json`；每日任务规则保持常驻，未重跑社交运营套件，未提交、推送或部署。能力边界：未知更大单张仍可能获胜，普通带牌可能消耗炸弹/火箭牌张；同档自动完局不证明真人强度、胜率或留存提升，混档、强制全不叫重发牌及所有行动上限分支待补充。

## 斗地主固定种子完局基线 v158（Java 验证）

本节是引擎/AI 的 Java 自动完局验证。应用目录运行种子测试，再从仓库根目录执行完整门禁：

```powershell
mvn '-DforkCount=0' '-Dtest=DoudizhuSeededSimulationTest' test
```

```powershell
./scripts/verify-project.ps1 -SkipDocker -InProcessTests
```

种子为 15701–15708，难度 2/4/6，三家使用同档，共 **24 个不同配置**；每配置另跑两次比较真实公开历史与结算，该类一次完整运行共 **72 次模拟执行**。构造器首副发牌，不额外 reset 或注入手牌。每次行动核对合法下标、实际扣牌、lastPlay、真实历史、seq 与牌张守恒，并检查叫分/出牌/终局的四视角隐私及决策读取边界。赢家必须最后出完，阵营与叫分/炸弹/春天倍数独立核对。

24 个配置均正常结束：简单 **33–51** 次行动，中等/困难各 **39–56** 次，均低于 500 的样本检查上限；行动包括叫分、PLAY、PASS，不是三人完整轮数。生成文件为 `target/doudizhu-seeded-simulation.json`，正式归档 `target/v158-final-seeded-report.json`，包含逐动作公开牌值、逐局行动分类、地主、胜方、倍数和隐私检查点。主报告共 1,118 次行动、4,568 次视角快照检查；确定性另两次执行不重复计入独立样本数。

修正后种子测试 **3/3**；完整项目门禁 **115 类 / 982 项 Java**零失败、错误、跳过，其中斗地主 **8 类 / 97 项**由同次全量 XML 汇总，codec **23/23**、玩法库 **15/15**及脚本/缓存检查通过。证据为 `target/v158-seeded-corrected-receipt.json`、`target/v158-final-gate-runtime.json`、`target/v158-final-project-surefire-xml`、`target/v158-final-project.log` 和 `target/v158-final-verification.json`。初版绿灯与不可靠的旧 transcript 源码在 `target/v158-initial-evidence`；历史日志名含 red 并不代表失败。

本轮未改生产策略、协议或静态资源，未重新打包、运行浏览器或部署；现有 JAR 仍为 v157（SHA-256 `3FBD743ECCCE5CEF22C021AA91ABE07D5FA351161FD53AFA5CE893394CD3F40A`），缓存为 155/v87。中等/困难当前进入相同策略分支，本样本的公开历史也相同；后续要用固定牌局验证具体分档改进。此验证不覆盖混档、强制全不叫重发牌或所有行动上限分支，也不表示真人强度、完局率或留存改善。

## 斗地主公开历史防守 v157

顺序运行下方 v156 段落的同组专项、打包与隔离浏览器命令即可复验。新增 **11 项固定历史牌局 + 1 项真实定时房间测试**：使用合法出牌与跨轮 PASS 构造历史，并检查同副牌张数；覆盖历史单张 2 排除 A 炸弹上方风险、跨轮 A/2、历史与自牌共同排除、队友旧出牌、未知更大炸弹、叫分/PASS 元数据、整手获胜、简单档、提示无变更与私牌读取限制。

旧实现在 **39 项中 8 项失败**（7 项固定牌局与 1 项房间），证据为 `target/v157-history-red.log`、`target/v157-bomb-red.xml`、`target/v157-room-red.xml`、`target/v157-bomb-red-summary.json`；修复后斗地主 **7 类 / 94 项**通过，真实房间验证电脑保留火箭、只行动一次、下一手牌权与分视角广播。

全量 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` **114 类 / 979 项 Java**零失败、错误、跳过，codec **23/23**、玩法库 **15/15**及脚本/缓存检查通过。专项与全量 XML 为 `target/v157-doudizhu-unit-xml`、`target/v157-project-surefire-xml`；AI 行/分支覆盖 **92.41% / 83.70%**，修改的风险排除方法均 **100%**，范围和环境恢复记录见 `target/v157-coverage-summary.json`，不代表全项目覆盖率。

最终 JAR 隔离 Chrome **31/31**（22 项真实流程 + 9 项渲染边界）、启动器 **4/4**，桌面与 390px 截图已人工查看；随机对局回归不替代固定策略分支验证。运行前后同包哈希、协议与截图在 `target/v157-browser-receipt.json` 和 `target/v157-doudizhu-final`。自建 Java/Chrome 已确认退出；递归清理命令被自动审批策略拦截且未执行，隔离测试数据及浏览器目录保留，记录见 `cleanup.json`。

JAR SHA-256：`3FBD743ECCCE5CEF22C021AA91ABE07D5FA351161FD53AFA5CE893394CD3F40A`。17 份静态资源及两份编译类共 **19 项**匹配，静态与 v156 相同；缓存仍是 `?v=155 / gomoku-shell-v87`。产物核验 `target/v157-artifact-verification.json`，最终索引 `target/v157-final-verification.json`。本轮没有重跑社交/运营浏览器套件；未提交、推送或部署，不宣称真人胜率或留存改善。

## 斗地主四张炸弹防守边界 v156

在应用目录顺序运行：

```powershell
mvn '-DforkCount=0' '-Dtest=DoudizhuAITest,DoudizhuRulesTest,DoudizhuEngineTest,DoudizhuRoomTest,DoudizhuTeamStrategyTest,DoudizhuTeamRoomTest,DoudizhuBombDefenceTest' test
mvn -DskipTests package
node docs/smoke/smoke-ui-doudizhu-isolated.mjs
```

新增 **22 项固定牌局**与 **2 项定时电脑房间用例**。旧策略的红灯为 **27 项中 13 项失败**（22 项新固定牌局中 11 项失败，5 项房间测试中两个新增用例失败），归档 `target/v156-bomb-red.log`、`target/v156-bomb-red.xml`、`target/v156-room-red.xml` 与 `target/v156-bomb-red-summary.json`。修复后斗地主 **7 类 / 82 项**通过；房间用例使用真实调度、真人出牌入口及分视角广播，不反射修改桌面。

固定牌局包括跨牌型炸弹/火箭反制、最强反制优先于普通同型、公开牌和自牌排除炸弹、已排除炸弹但仍可能普通同型整手胜、队友最高炸弹、三个地主座位、地主已过牌、整手胜优先、简单档、私牌访问限制和提示无变更。输入检查普通牌最多四张、大小王各一张；明确验证未知更高炸弹仍可反超、地主整手火箭无法靠压牌阻止，不能使用重复两副王的非法牌局证明“防住”。

仓库根目录的 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 全量 **114 类 / 967 项 Java**零失败、错误、跳过，codec **23/23**、玩法库 **15/15**及脚本语法通过。专项与全量 XML 分别归档 `target/v156-doudizhu-unit-xml`、`target/v156-project-surefire-xml`。JaCoCo 的斗地主 AI 行/分支为 **92.41% / 83.33%**，两个新增方法均达到 80% 以上；详见 `target/v156-coverage-summary.json`，不代表全项目覆盖率。采集后已恢复 `MAVEN_OPTS`，未改 POM 或引入运行时依赖。

最终 JAR 的隔离浏览器 **31/31**（22 项真实房间流程检查与 9 项独立渲染边界）、启动器 **4/4**。桌面和 390px 手机截图已人工复核；真实服务端提示、原生点击出牌、电脑回应及零脚本/控制台错误通过。随机浏览器牌局只验证真实房间链路，不替代固定炸弹局面的 Java 与定时房间验证。证据目录 `target/v156-doudizhu-final`，其中 `shots/doudizhu-wire.json`、`result.json`、`runtime.json`、`cleanup.json` 和截图完整；自建 Java/Chrome 均已退出。

JAR SHA-256 `8EE9E00C8270F9AD4522AD3C8979298930E5C845B6B10921D6FF33AD4D5C96EB`，浏览器执行前后哈希相同。17 份静态资源和两份编译类共 **19 项**核对一致，静态资源也与 v155 完全一致；产物核验 `target/v156-artifact-verification.json`，最终证据索引 `target/v156-final-verification.json`。本轮只改后端策略和 Java 测试，协议及前端文件未变，缓存仍为 `?v=155 / gomoku-shell-v87`。未重跑社交与运营浏览器套件，不将历史结果绑定新包。这里只利用自牌与当前桌面排除不可能炸弹，完整公开历史尚未纳入；不保证最优炸弹消耗或真实胜率改善，未提交、推送或部署。

## 斗地主电脑阵营配合与过牌提示 v155

从应用目录顺序运行：

```powershell
mvn '-DforkCount=0' '-Dtest=DoudizhuAITest,DoudizhuRulesTest,DoudizhuEngineTest,DoudizhuRoomTest,DoudizhuTeamStrategyTest,DoudizhuTeamRoomTest' test
mvn -DskipTests package
node docs/smoke/smoke-ui-doudizhu-isolated.mjs
```

中等（4）和困难（6）农民在队友控牌时让牌，一手走完优先；地主紧接行动且公开余牌数匹配桌面张数时尝试使用较大同型牌，必要时允许炸弹后备，防守时不因拆组成本回选小牌。只使用自身手牌和公开张数，简单（2）档评分不变。19 项固定策略加 3 项真实定时电脑房间测试，随已有专项合计 **6 类 / 58 项**通过；初版固定策略先复现 11 项失败，红灯日志与 XML 保留在 `target/v155-team-red.*`。

最终包浏览器 **31/31**：原有 **22 项真实房间流程检查**验证困难补位、服务端提示、原生点击出牌、服务端扣牌及电脑真实行动；新增 **9 项渲染边界检查**验证过牌说明与实际按钮名称一致、玩家仍可手动选牌、390px 布局、旧服务缺字段、错误类型、非本人回合、叫分和终局。渲染用例不发送合成 MOVE，并在 finally 恢复真实视图；它们不代表额外完成了 9 局真实牌局。隔离启动器 **4/4**，证据为 `target/v155-doudizhu-fixed-final`，含 `result.json`、`suite.log`、`shots/doudizhu-wire.json`、`runtime.json`、`cleanup.json` 和桌面/手机截图。`shots/doudizhu-pass-hint-mobile.png` 已人工复核。旧 v154 包在原流程和其余渲染边界通过时，由新增过牌说明断言复现红灯，证据 `target/v155-pass-hint-red`。

全量 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 为 **113 类 / 943 项 Java**零失败、错误、跳过，codec **23/23**、玩法库 **15/15**及脚本语法通过。临时 JaCoCo：AI 行/分支 **91.13% / 81.56%**，新增计数与提示视图所在方法行/分支均 100%；引擎整体分支 **72.99%**，不代表全引擎或全项目达到 80%。未改 POM 或添加运行时依赖。

最终 JAR SHA-256 `E8FBC1B1561F7C855A24C868B3AA8CF0588800E507C3762C20A7B3C37DEFC76A`，17 份静态资源与两份斗地主编译类，共 **19 项**核对一致；缓存 `?v=155 / gomoku-shell-v87`。最终索引 `target/v155-final-verification.json`，产物核验 `target/v155-artifact-verification.json`。本轮没有重跑 v154 社交与运营浏览器套件，不将其历史结果绑定新包。该启发式不覆盖所有跨牌型炸弹/火箭威胁，也不保证阻止地主走完；以上是本地验证，未提交、推送或部署。

## 社交举报时间与斗地主边界 v154

在应用目录运行：

```powershell
mvn '-DforkCount=0' '-Dtest=DoudizhuAITest,DoudizhuRulesTest,DoudizhuEngineTest,DoudizhuRoomTest' test
mvn -DskipTests package
node docs/smoke/smoke-ui-doudizhu-isolated.mjs
node docs/smoke/smoke-ui-ops.mjs
node docs/smoke/smoke-social-analytics.mjs
```

运营/本人举报浏览器套件 **55/55**，包含真实 API 数字毫秒类型、该值对应本地时间的精确 DOM 断言，以及独立的 16 个渲染边界（数字/零毫秒、ISO、缺失、null、错误类型、NaN/Infinity 和超范围数字）。旧包先由新断言复现“时间未知”红灯，再修复客户端；390px 截图已确认真实举报时间、处理状态和说明。证据：`target/v154-fixed-final-ui-ops-20261206-closure`；红灯证据另存 `target/v154-report-time-red-20261206`。

固定牌局回归 **36/36**：中等/困难档在点数接近时保留对子、三张组和炸弹，简单档评分不变；规则拒绝 `33445578` 等夹带单牌的非法连对；非法领出/压牌不消耗手牌、不推进回合或版本、不改变视图与结算。真实 Chrome 专项 **22/22**、隔离启动器 **4/4**，验证困难补位请求、真实 `hintIndices` 只选牌、原生点击出牌、服务端扣牌与电脑真实应手，覆盖桌面/390px 布局、44px 按钮和零脚本/控制台错误。随机发牌的浏览器回归只验证房间链路，确定保组策略由 Java 测试证明。

证据：`target/v154-fixed-final-doudizhu-20261206`；含 `suite.log`、`runtime.json`、`result.json`、`shots/doudizhu-wire.json`、`cleanup.json` 及桌面/手机截图。启动器使用随机端口、独立存储/Chrome profile，并清理自建服务与浏览器；无需先启动公共服务。最终包社交真实 REST/WebSocket、按日落盘与服务重启恢复 **22/22**，证据 `target/v154-fixed-final-social-20261206-closure`，汇总 `target/v154-fixed-final-closure-verification.json`。建议按上面顺序执行浏览器/协议套件；一次并发启动异常未生成测试结果，顺序重跑通过。全量进程内项目门禁 **111 类 / 921 项 Java**零失败、错误、跳过，codec **23/23**、玩法库 **15/15**通过。普通 Surefire fork 的旧 watchdog 曾在执行 0 项时退出，使用 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 完成全量测试。最终 JAR SHA-256 `850042EDD9484B95485B53F9EC1A8D5255CD26358F9939B82040725D7562331B`，17 份静态资源及两份改动类与源码/编译输出一致，静态缓存升级为 `?v=154 / gomoku-shell-v86`。

## 斗地主 AI 牌型提示 v153

在应用目录运行定向规则与房间回归：mvn '-Dtest=DoudizhuAITest,DoudizhuRulesTest,DoudizhuEngineTest,DoudizhuRoomTest' test

10 个 AI 用例通过实际牌局状态读取行动者 hintIndices，验证提示可压过飞机（含单/对翅膀）、四带牌型、长顺子与长连对，并检查 2/王踢脚及遇到四张牌时不把余张误当成唯一踢脚。斗地主 AI、规则、引擎、房间专项合计 **31/31**；全量 mvn test 为 **916 项**，零失败、错误、跳过。打包 JAR SHA-256 CC7F4013227B07989727C6DB17B6D6D55F663FAD57DB09B4B82A61AA1B7F54EF，静态缓存未变，仍为 ?v=152 / gomoku-shell-v84。本地测试不代表真人对局强度、完局率或重复游玩效果。

## 交互恢复与社交运营闭环 v152

从应用目录运行 `mvn -DskipTests package` 后，使用隔离脚本回归：

```powershell
node docs/smoke/smoke-social-analytics.mjs
node docs/smoke/smoke-ui-ops.mjs
node docs/smoke/smoke-ui-battleship-isolated.mjs
node docs/smoke/smoke-ui-quests-isolated.mjs
```

当前 JAR 的社交统计 REST/WebSocket 回归 **22/22**，验证真实邀请/开局/聊天边界、按日落盘及重启恢复；运营看板与举报流程真实浏览器回归 **37/37**。战舰桌面/手机双浏览器回归 **214 项检查通过**，包括服务端拒绝后的重新确认；每日任务真实浏览器回归 **20/20**，检查桌面与 390px 手机完整条件常驻可见、领取状态刷新及无横向溢出。用户选择每日任务说明继续常驻显示。

证据目录：`target/social-analytics-5927f4a1-1bbc-43e2-8f1a-13e962bc1d20`、`target/ui-ops-29690a14-6a66-431a-b517-2d56209a0e1e`、`target/ui-battleship-8f345505-2bba-4098-86b6-5cd6b5296067`、`target/ui-quests-57a8b1a1-9f30-45b0-b10b-8663c6752307`。JAR SHA-256 `9F5618389BA66371B70594A950DD78B380693B0174DA7BD673BC0901B101CC01`；静态缓存 `?v=152 / gomoku-shell-v84`。以上结果来自隔离本地 JAR 和浏览器，不代表公网运行、生产容量、玩家理解度或留存验收。

## 「我的举报」键盘对话框 v151

在应用目录运行 mvn -DskipTests package，再执行 node docs/smoke/smoke-ui-ops.mjs。隔离 JAR 的真实 REST/WebSocket/Chrome 回归 **37/37**：除 v149 双身份举报、管理员处置后刷新、XSS 和手机布局外，检查标题获焦点、Tab/Shift+Tab 在弹窗内双向循环、Escape 关闭、焦点返回及背景滚动隔离。证据：target/ui-ops-3f303e3c-3ba0-4f9d-8bf4-66db29dfe353。同一 JAR 的推荐玩法回归 **26/26**；截图保存在 target/recommendation-smoke。JAR SHA-256 691647A5D1C65269CC9EC6F80B742DC7848D4BC0FCEFE835A893FCABEBE5A2DF，静态资源 ?v=148 / gomoku-shell-v80。

## 推荐玩法键盘选择 v150

在应用目录运行 `mvn -DskipTests package`，再执行 `node docs/smoke/smoke-ui-recommendations.mjs`。隔离 JAR 的真实 REST/WebSocket/Chrome 回归 **26/26**：检查匿名与身份推荐、真人等待排序、真实 Tab 顺序和可见键盘焦点、Enter/Space 选择但不入房、真实「立即匹配」入房、桌面与 390px 布局、手机 44px 触控及零浏览器错误。隔离数据、日志和截图位于 `target/recommendation-v150-final`。v150 完整项目门禁为 110 类 / 906 项 Java，零失败、错误、跳过；codec 23/23、玩法库 15/15。JAR SHA-256 `A983FC0202D0405F3FDFD0217DF72AEA950B1B792D34CC51B4DC5FB1531FC51B`，静态缓存 `?v=146 / gomoku-shell-v78`。

## 玩家查看举报处理状态 v149

在应用目录运行 `mvn -DskipTests package`，再执行 `node docs/smoke/smoke-ui-ops.mjs`。隔离打包 JAR 与真实 Chrome 回归 **29/29**：双身份真实对局中提交举报，验证大厅「我的举报」展示入口、本人最近记录及处理状态、不同身份隔离、管理员忽略后刷新显示处理说明、XSS 字段安全渲染和 390px 手机布局。证据与截图：`target/ui-ops-d2a3e4c4-c91f-4fc1-826b-c0c9937dfe34`。当前 v149 JAR SHA-256 `A78D014453343B540F0C2F7662ECCCBAFF340433987EE98FB813D6823854E758`，静态缓存 `?v=145 / gomoku-shell-v77`。

## 西洋跳棋观战端同步和棋进度 v148

在应用目录运行 `mvn -DskipTests package`，再执行 `node docs/smoke/smoke-ui-checkers-isolated.mjs`。隔离 JAR、随机 HTTP/WebSocket/CDP 端口与独立 Chrome 的真实双页面回归 **20/20**，隔离启动器 **2/2**：观战端开局显示服务端 `0/80`，玩家真实走子后观战端同步为 `1/80`；同时检查规则说明、进度边界、困难 AI 合法回应、桌面/390px 布局及玩家和观战页面零运行时错误。两个 smoke 脚本 `node --check` 通过。静态资源 `?v=144 / gomoku-shell-v76`，JAR SHA-256 `D6F99EDCD3875B169CC090D1C6CC119F4DC1CA09FE13F5B0C42AA790BE8CA152`。证据与截图：`target/ui-checkers-fb6a17b2-3d79-4e9c-b77b-cbb6687918a9`。本地回归不表示真实玩家理解度或留存改善。

## 西洋跳棋对局和棋进度可见 v147

从应用目录运行 `mvn -DskipTests package`，再执行 `node docs/smoke/smoke-ui-checkers-isolated.mjs`。隔离 JAR + 随机 HTTP/WebSocket/CDP 端口 + 独立 Chrome 回归通过：浏览器内 **18/18**，隔离启动器 **2/2**。测试真实跳棋开局 `0/80`、实际走子后服务端视图同步为 `1/80`，并以 `37/80` 视图夹具检查中途刷新；还覆盖结束/错误状态隐藏、规则说明、困难 AI 合法回应、桌面/390px 布局和零浏览器错误。完整门禁为 **110 类 / 906 项 Java**，零失败、错误、跳过；静态资源 `?v=143 / gomoku-shell-v75`，JAR SHA-256 `05C536530C002AEAC99C2069CFD09F14C074732D73B06D794C3BE6920874726B`。截图与日志：`target/ui-checkers-bd7a19c5-de36-42b8-96b7-8d2006aea8db`。本地对局不代表真实玩家理解度或留存改善。

## 西洋跳棋和棋规则面板 v146

smoke-ui-checkers-isolated.mjs 使用随机端口、独立数据目录与 Chrome profile 启动打包 JAR，再执行真实困难档浏览器回归。14/14 断言通过；新增检查确认规则面板明确显示「连续 80 个半回合没有吃子或升王时，判为和棋」。完整门禁为 110 类 / 906 项 Java，零失败、错误、跳过；缓存资源升级至 ?v=142 / gomoku-shell-v74。JAR SHA-256 5D3B140C0A52CFE8B825F354C916E0A40FE556470F634F8824D796395B7F09FB。证据和桌面/手机截图：target/ui-checkers-ffbc3211-3d81-4be0-b7ee-626337077d23。

## 西洋跳棋 alpha-beta 候选排序 v145

在应用目录依次运行 mvn '-Dtest=CheckersAITest,CheckersBoardTest' test、mvn -DskipTests package 和 node docs/smoke/smoke-ui-checkers-isolated.mjs。

AI 专项 6/6、棋盘 10/10；完整项目门禁 110 类 / 906 项 Java，失败、错误、跳过均为 0。隔离启动器使用打包 JAR、随机 HTTP/WebSocket/CDP 端口、独立数据目录与 Chrome profile 运行困难档真实对局；smoke-ui-checkers.mjs 13/13，隔离启动器 2/2。截图和日志位于 target/ui-checkers-6b24571b-416b-4a82-8ccf-a6bbf2e4591b。JAR SHA-256 E28032EFBA080F3147FE1BECC24C7188AD1CD813E6A7B91589091E85116DE4E2，静态缓存仍为 ?v=141 / gomoku-shell-v73。测试不代表真人难度感受或搜索耗时改善。

## 西洋跳棋强制吃子延伸搜索 v144

跳棋搜索到难度深度边界时，如果下一方仍有强制吃子，会继续计算捕获交换后再评估局面。回归 `mvn -Dtest=CheckersAITest,CheckersBoardTest test`：AI **4/4**、棋盘 **10/10**；其中新增用例复现深度边界遗漏必胜吃子的评分错误，确认修复后得到终局必败分且不修改原棋盘。完整项目门禁 **110 类 / 904 项**通过，JAR SHA-256 `A781772D8C6382F83AA1BAD9591C0C21B7336CFE2001F698BED9BA4DF2C51330`。隔离 JAR 真实困难档浏览器 `smoke-ui-checkers.mjs` **13/13** 通过；截图位于 `target/checkers-v144-validation`，缓存资源维持 `?v=141 / gomoku-shell-v73`。

## 西洋跳棋分级搜索 AI v143

从应用目录运行引擎专项与真实页面回归：

```powershell
mvn -Dtest=CheckersAITest,CheckersBoardTest test
node docs/smoke/smoke-ui-checkers.mjs
```

`smoke-ui-checkers.mjs` 连接 HTTP 19000、WebSocket 19001 和 CDP Chrome（默认 9347；可用 `CDP_PORT`、`APP_URL`、`REST_URL`、`WS_URL`、`OUT_DIR` 覆盖）。真实困难档人机对局 **13/13**：规则说明、鼠标选子与落子、服务端 AI 合法回应、强制吃子提示、桌面/390px 布局及零运行时错误均通过。首轮发现玩法分类异步渲染竞态，加入就绪等待后整套通过。截图位于 `target/checkers-v143-validation`。完整门禁 **110 类 / 903 项**全部通过，JAR SHA-256 `7BD2D6C2A1A75FEE81541BCFACD79740674992BFFE5390E68868BEC33C427C17`；静态缓存保持 `?v=141 / gomoku-shell-v73`。

## 战舰电脑难度策略 v142（Java 仿真）

从应用目录运行专项回归：

```powershell
mvn -Dtest=BattleshipAITest,BattleshipEngineTest,BattleshipRoomPrivacyTest test
```

AI 专项 11 项、引擎 5 项、隐私 2 项全部通过。固定 40 组舰队布局，逐次将 AI 选择的坐标交给模拟舰队作裁判；AI 决策本身只收到本席命中/落空记录与未击沉舰长。简单、中等、困难档均完成合法对局，中等档平均射击数低于简单档，困难档低于中等档。完整门禁为 109 类 / 900 项 Java，失败、错误、跳过均为 0；JAR SHA-256 `01F2E74F9A32196F6027722225F1EF06C6BA481F8EC556ABBAB90132317665F9`。静态缓存未变，仍为 `?v=141 / gomoku-shell-v73`。

## 战舰逐舰状态反馈 v141

先在应用目录运行 mvn -DskipTests package，再执行 node docs/smoke/smoke-ui-battleship-isolated.mjs。隔离入口会自启打包服务和独立 Chrome，使用随机端口与独立数据目录。

本轮真实桌面/手机双浏览器对局 179/179，外层隔离检查 2/2：实际鼠标与触摸完成布舰、33 次射击和终局揭舰；检查逐舰部署/击沉状态、玩家与观察者的舰位隐私、两端同步、旧/损坏数据的未知状态、终局棋盘，以及桌面和 390px 手机布局。脚本首次执行时发现状态徽章查询表达式自身的语法错误，修复后完成整局回归；最终页面运行时与控制台错误为 0。完整日志和截图位于 gomoku-game/gomoku-game/target/ui-battleship-f635b6f7-cfd2-43da-9574-66d81448de26。

## 社交事件与运营看板 v140

先在应用目录运行 `mvn -DskipTests package`，然后执行以下隔离专项。两个脚本默认各自创建随机本机端口和独立运行数据；可用 `JAR_PATH`、`JAVA_BIN` 和 `OUT_DIR` 指定产物、Java 和证据目录。

```powershell
node docs/smoke/smoke-social-analytics.mjs
node docs/smoke/smoke-ui-ops.mjs
```

`smoke-social-analytics.mjs` 通过真实 REST/WebSocket 验证管理鉴权、约战邀请与双人开局各计一次、失败与重复请求不计数、有效聊天与限流/空白/离房边界，并等待异步落盘后重启 JAR 校验恢复。`smoke-ui-ops.mjs` 自动启动隔离服务与 Chrome，验证真实聊天后看板刷新、社交卡片零值、旧响应与无效值区分、口径文案，以及 1280px/390px 布局和截图。

社交指标只记录事件数，从 v140 开始采集；旧历史不回填，跨窗口的邀请与开局不可直接当作转化率。专项结果不代替真实试玩留存或生产容量验证。

v140 最终验收：真实 REST/WebSocket 边界 22/22，按日落盘与 JAR 重启恢复均通过；真实 Chrome 看板 19/19，覆盖真实聊天刷新、零值/未知值区分、口径文案和 1280px/390px 布局。报告位于 target/social-analytics-v140-final/report.json 和 target/social-ui-final.log。

## 房间聊天上下文与安全渲染 v138

smoke-ui-waiting.mjs 真实 Chrome / WebSocket 回归 **39/39**，覆盖同房真人实时收到聊天、断线重连后恢复最近聊天上下文、恶意昵称/消息按文本渲染防止 DOM 注入，并继续验证邀请等待、观众权限、电脑补位、自然完局和 1280/390/320px 布局。静态版本为 ?v=138 / gomoku-shell-v70；结果代表本地隔离服务，不等于公网弱网、跨实例状态或真实留存验收。

## 移动网络恢复即续接 v136

smoke-ui-reconnect-security.mjs 的 v136 回归默认 JSON **20/20**、BINARY_RESPONSES=1 **21/21**。除 v135 的人工重试与安全路径外，真实 Chrome 还验证：offline 事件暂停自动退避并保留对局，online 事件无需等待下一次退避即可回到同一房间、玩家、棋色与盘面。静态版本为 ?v=136 / gomoku-shell-v68。结果只代表本机隔离服务与浏览器事件模拟，不代表真实移动网络、公网代理、生产容量或留存验收。

## 弱网人工重试重连 v135

smoke-ui-reconnect-security.mjs 的 v135 回归默认 JSON **17/17**、BINARY_RESPONSES=1 **19/19**。自动指数退避耗尽后，脚本验证页面仍保留当前对局与会话、显示可见且至少 44px 的“继续重试”入口，并通过 CDP 真实鼠标点击恢复同一房间、玩家、棋色和盘面；同时继续覆盖刷新续局、设备撤销、改密轮换与迟到旧连接错误。静态版本为 ?v=135 / gomoku-shell-v67，发布前应比较源码与最终 JAR 内 index.html、app.js、js/account.js、sw.js、style.css 的 SHA-256。结果只代表本地隔离服务与浏览器回归，不代表公网弱网、生产容量或真实留存验收。

## 账号安全与恢复码轮换 UI v134

smoke-ui-account-security.mjs 使用真实 Chrome 与隔离服务验证账号注册、改密、密码找回和恢复码轮换。v134 回归 **36/36**，涵盖账号逻辑迁移到 js/account.js 后的注册及账号安全主流程、轮换表单自动聚焦、Escape 清除并还焦、错误密码保留表单、成功换发后旧码失效和不调用原生 prompt；同时核验 390px 轮换表单、可见触控尺寸与页面错误。可覆盖 APP_URL、API_BASE、WS_URL、CDP_PORT、OUT_DIR。测试应连到隔离数据目录的本地服务；结果不代表生产验收或留存效果。

账号安全的完整隔离启动器为 smoke-ui-account-security-isolated.mjs，会使用当前 JAR、随机 HTTP/WebSocket/CDP 端口、独立数据目录和独立 Chrome profile。执行命令：

    Push-Location gomoku-game/gomoku-game
    try {
        node docs/smoke/smoke-ui-account-security-isolated.mjs
        if ($LASTEXITCODE -ne 0) { throw 'Account security browser regression failed' }
    } finally { Pop-Location }

index.html 以 ?v=136 加载 js/account.js，Service Worker 以 gomoku-shell-v68 预缓存 /js/account.js?v=136；发布前还应比较源码与最终 JAR 内的 index.html、app.js、js/account.js、sw.js SHA-256。结果只代表本地隔离服务和浏览器回归，不代表公网缓存刷新、生产账号恢复、容量或留存验收。

## 新手引导键盘焦点循环 v132

从仓库根目录执行；脚本会自动创建隔离打包服务、Chrome 和测试身份：

```powershell
Push-Location gomoku-game/gomoku-game
try {
    node docs/smoke/smoke-ui-onboarding.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Onboarding browser regression failed' }
} finally { Pop-Location }
```

专项 **9/9**：首次引导默认选中五子棋，并提供五子棋/四子棋/黑白棋三款入门玩法；覆盖选中状态、Tab/Shift+Tab 焦点循环、Escape/遮罩关闭并还焦、390px 布局与至少 44px 触控目标，以及沿用所选玩法进入人机。结果只代表本地隔离服务与浏览器回归，不代表真实首局转化、辅助技术覆盖率或留存已验收。

## 炸弹猫牌桌内偷牌目标选择 v129

从仓库根目录执行；脚本会自动创建隔离打包服务、Chrome 和测试身份：

```powershell
Push-Location gomoku-game/gomoku-game
try {
    node docs/smoke/smoke-ui-bomb-cat.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Bomb-cat UI regression failed' }
} finally { Pop-Location }
```

专项 **7/7**：四人房进入偷牌分支；牌桌内目标选择、目标牌高亮、Escape 取消、局面版本作废、真实服务端接受、390px 无横向溢出及至少 44px 触控。结果只代表本地隔离服务与浏览器回归，不代表所有设备、真实对局公平性或留存已验收。

本地浏览器与隔离服务结果不代表公网容量、跨实例状态或真实玩家留存已经验证。

## 多人 21 点边界与 UI v128

### 21 点公开存档牌桌复盘 v180

从仓库根目录执行 `scripts/verify-project.ps1 -SkipDocker -InProcessTests`，在 `gomoku-game/gomoku-game` 执行 `mvn -q -DskipTests package` 和 `node docs/smoke/smoke-ui-blackjack.mjs`。复盘专项验证公开 API 与磁盘的独立牌面快照相等，终局帧揭晓庄家牌、回退隐藏庄家暗牌、零行动天然黑杰克仍可显示完整终局，以及四席/八席记录、重连和窄屏布局。2026-12-12 最终结果为125类/1,157项Java全绿，隔离打包服务浏览器专项34/34，无浏览器或控制台错误；证据见 `target/ui-blackjack-<run-id>/` 和根目录 `PROGRESS.md` v180。

从仓库根目录依次执行全量门禁、最终打包、真实浏览器与关联回归；最后比对最终 JAR、磁盘对局与报告。PowerShell：

    $ErrorActionPreference = 'Stop'
    $env:MAVEN_OPTS = '-Xms32m -Xmx512m -XX:ReservedCodeCacheSize=96m -XX:MaxDirectMemorySize=128m -XX:ActiveProcessorCount=2'
    ./scripts/verify-project.ps1 -SkipDocker -InProcessTests
    if ($LASTEXITCODE -ne 0) { throw 'Full verification failed' }
    Push-Location gomoku-game/gomoku-game
    try {
        mvn -q -DskipTests package
        if ($LASTEXITCODE -ne 0) { throw 'Package failed' }
        node docs/smoke/smoke-ui-blackjack.mjs
        if ($LASTEXITCODE -ne 0) { throw 'Blackjack browser regression failed' }
        node docs/smoke/smoke-ui-waiting-related.mjs
        if ($LASTEXITCODE -ne 0) { throw 'Related browser regression failed' }
        $taskEvidence = (Get-ChildItem target -Directory -Filter 'ui-blackjack-*' | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
        ./target/verify-blackjack-artifacts.ps1 -EvidenceDirectory $taskEvidence
        if ($LASTEXITCODE -ne 0) { throw 'Artifact verification failed' }
    } finally { Pop-Location }

专项共 29 项，真实 Chrome 页面、观战身份和多个 guest WebSocket 连接隔离运行。首席离场后八人桌其余牌手继续自然完局，真人席随后在原 session 上重连；服务器不可见牌仍保密，终局 view、每位参与者记录与磁盘文件逐项核对。临时截留同一浏览器的出站动作只用于模拟确认丢失；相同 payload 和版本再发给真实服务器两次，验证只消耗一次。包括原生操作、超时同动作重试、断线同步及 1280/390/320px。

最终验证：104 类/856 项 Java，0 失败/错误/跳过；Chrome 29/29；关联邀请 20 项、赛后结算 37 项和外层 3 项通过；codec 23、玩法库 15；缓存版本 128 / shell60。真实四人和八人对局均非排位，并经 API 与磁盘核对。最终 JAR SHA256 FBDA8186570EB1AC1217C8521E55FE8BEFCC59536EAC200B88C6675A509AC0F4，相关截图、原始记录和逐项资源指纹见 target/blackjack-manifest.json 与 target/ui-blackjack-13d84fda-ab11-4001-bc2e-cda7853960f5。此前探索失败目录和日志保留，不混入最终通过报告。

本地浏览器与隔离服务验证不等于真实留存或生产容量验收。

这些脚本通过真实 Netty WebSocket 对局或浏览器交互，验证协议、规则、结算与页面体验。协议脚本不依赖浏览器，`smoke-ui-*` 需要 Chrome 调试端口。
相比手工点页面，它们能在 CI/命令行里跑，且断言可自证。

## 多人 WebSocket 容量基线

smoke-multiplayer-capacity.mjs 会自动启动打包 JAR、健康检查、建立指定数量的真实 WebSocket 连接并执行公开双人匹配；服务绑定 127.0.0.1，记录连接延迟、入座到开局耗时、保持连接数和 /api/match/overview，结果写入独立 target/multiplayer-capacity-* 目录。

PowerShell 命令：
PS> node docs/smoke/smoke-multiplayer-capacity.mjs --clients=16
PS> node docs/smoke/smoke-multiplayer-capacity.mjs --clients=32 --ip-limit=64

默认 netty.max-connections-per-ip=16 是安全护栏；共享 NAT 或受控容量测试可显式提高该配置。该脚本是单实例本机基线，不代表公网容量、跨实例房间状态或生产 SLO。

`smoke-websocket-ip-limit.mjs` 使用隔离 JAR 直接验证 HTTP Upgrade 边界：两个静默连接占满同一转发客户端 IP 时，第三个握手返回 429；另一个转发 IP 仍可连接；关闭连接后原 IP 可重新握手。脚本只在本机启动服务并带 `--netty.trust-forwarded-for=true`，不连接部署环境。

```powershell
PS> node docs/smoke/smoke-websocket-ip-limit.mjs
```

## 前置

服务已启动（端口按需覆盖）：

```bash
cd gomoku-game/gomoku-game
java -jar target/gomoku-game-1.0-SNAPSHOT.jar --server.port=19000 --netty.port=19001
```

## 脚本

| 脚本 | 验证内容 | 断言要点 |
|------|---------|---------|
| smoke-ui-report-focus.mjs | 举报表单键盘焦点（真实 Chrome） | dialog 语义、对象选择初始焦点、Tab/Shift+Tab 循环、Escape/遮罩关闭、背景滚动隔离、入口还焦 |
| smoke-ui-dm-focus.mjs | 好友私聊键盘焦点（真实 Chrome） | dialog 语义、输入框初始焦点、Tab/Shift+Tab 循环、Escape/遮罩关闭、背景滚动隔离、入口还焦 |
| smoke-ui-achievement-focus.mjs | 成就墙键盘焦点与异步身份保护（真实 Chrome） | dialog 语义、焦点循环、Escape/遮罩关闭、背景滚动隔离、打开位置还焦、迟到身份响应丢弃 |
| smoke-ui-confirm-dialog.mjs | 认输与消息确认框可访问性（真实 Chrome） | alertdialog 名称、破坏性确认默认聚焦取消、Tab/Shift+Tab 循环、Escape 取消/关闭、确定动作触发与打开位置还焦 |
| smoke-ui-battleship-isolated.mjs | 战舰逐舰状态完整实玩（自动隔离服务与 Chrome） | 双浏览器真实布舰及 33 次射击；逐舰待部署/已部署/在航/已沉、视角隐私、未知旧字段、终局揭舰、390px 手机布局；可用 JAR_PATH / JAVA_BIN / CHROME_BIN / OUT_DIR |
| smoke-ui-board-keyboard.mjs | 画布棋盘键盘导航（真实 Chrome） | 覆盖 11 款棋盘模块坐标映射、飞行棋有效路径、焦点标记、屏幕阅读器坐标播报、HTML 牌桌焦点隔离、真实 Tab/Shift+Tab 与五子棋/四子棋键盘落子 |
| smoke-ui-onboarding.mjs | 新手引导入门玩法选择、可访问性与焦点循环（真实 Chrome） | 三款入门玩法选择、aria-pressed 状态、初始焦点、Tab/Shift+Tab 焦点循环、Escape/遮罩关闭与触发按钮焦点恢复、沿用所选玩法进入人机、首次已读状态、390px 无横向溢出与 ≥44px 触控；默认自启隔离服务/Chrome，支持 JAR_PATH / JAVA_BIN / CHROME_BIN / OUT_DIR 或 APP_URL / REST_URL / WS_URL |
| `smoke-ui-history.mjs` | 个人累计战绩、公开最近对局与异常恢复（真实 Chrome） | 默认自启隔离打包服务/Chrome；真实九手完局、身份累计一胜、Enter/Space 打开落盘复盘；再以受控响应测试 HTTP/JSON/结构错误、取消与 12 秒超时、重试、保留成功数据、首次失败、玩法/套牌/身份乱序、注销清理及返回大厅强制取新快照。1280/390/320px 控件和布局、320px 错误截图。详见下方 v125 说明 |
| `smoke-game-library.mjs` | 玩法搜索/收藏纯逻辑（无需服务端） | 24 种注册顺序、分类全覆盖（含战舰）、中文/别名/英文和全角搜索、三重过滤、损坏与非法收藏校验、去重与不修改调用者数据；15 项断言纳入项目默认门禁 |
| `smoke-ui-leaderboard.mjs` | 排行榜筛选与请求生命周期（真实 Chrome） | 默认自启隔离打包服务/Chrome；独立游客九手自然完局，验证真实 ELO、周榜、赛季分、名片和持久化复盘；受控响应另测乱序、取消/12 秒超时、失败/空榜/重试、旧个人战绩与套牌记录隔离、文本安全。1280/390/320px 布局和 44px 控件；`RUN_RELATED=1` 顺序调用既有赛季、玩法库及规则/人机回归。复现与计数见下方 v124 说明 |
| `smoke-ui-game-library.mjs` | 玩法库真实 Chrome 与联机入口 | 默认动态端口自启隔离打包服务及独立 Chrome；真实鼠标/键盘搜索与收藏、刷新保留、跨标签 storage 同步、配额失败提示、焦点恢复、空态恢复；1280/390/320px 收藏和完整24卡片无溢出/图标遮挡且新控件 ≥44px；筛选 UNO 后创建双人私房，第二位独立游客加入并由服务端开局，离房恢复大厅。支持 `JAR_PATH` / `JAVA_BIN` / `CHROME_BIN` / `OUT_DIR`，外部服务须同时设置 `APP_URL` / `REST_URL` / `WS_URL`；`RUN_RULES=1` 附带原有规则/人机回归 |
| `smoke-liars-dice.mjs` | 骰盅吹牛四人 + 观众与八席人机 | 真实暗骰视角、非法/过期动作、携凭证断线重连、独立核算开盅、自然淘汰完局、持久化、再开与退出后继续；真人 + 七台中档电脑各持 5 骰并自然完局，记录逐 15 秒进度，连接关闭或 30 秒无有效行动即失败。支持 `WS_URL` / `REST_URL` |
| `smoke-battleship.mjs` | 战舰双人部署、观战、完整海战 | 逐席核验隐藏部署坐标（包括 GAME_MOVE 公共字段）、玩家视图与观众视图；依次击沉双方舰队，检查命中/落空广播、终局揭舰与棋谱长度。支持 WS_URL / REST_URL |
| `smoke-ui-battleship.mjs` | 战舰真实桌面与 390px 手机实玩 | 规则入口、双人私房、触摸/鼠标同步秘密布舰、舰位隐私、横纵方向、完整射击及终局双海域揭舰；实际点击「查看棋盘」后再断言桌面/手机舰队可见、布局无横向溢出，部署控件 ≥44px 且页面无异常。需先起 Chrome（`CDP_PORT` 默认 9359）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-liars-dice.mjs` | 骰盅吹牛桌面与 390px 手机实玩 | 真实鼠标/触摸选择数量和点数再确认、同数量升点、开盅与上轮骰子核对、刷新重连、自然终局及持久化复盘；隐藏信息与旁观无动作、触控和布局断言。需 Chrome，支持 `CDP_PORT` / `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-uno.mjs` | UNO 四席自然对局 + 观众 + 八席困难人机 | 私有手牌、旁观无动作、摸牌决定中真实断线重连、结束摸牌推进版本且重复请求不再执行、逐手公开状态一致、喊牌/抓牌、六列出牌和摸牌结束记录持久化、四席存档与多人 ELO；遇到可出的 7 时额外验证离场目标拒绝且状态不变。另测真人 + 七台困难电脑八席自然终局、完整棋谱与效果等长，不能靠超时结束充数。具体遇到的牌型计数由 `observed` 输出，不依赖固定洗牌。支持 `WS_URL` / `REST_URL` |
| `smoke-ui-uno.mjs` | UNO 桌面/手机操作与完整双端实玩 | 真实鼠标/触摸完成整局、刷新恢复摸牌窗口、存档和新旧战报；实际打开持久化复盘并回到起点。额外用明确隔离的渲染样例覆盖四色/符号、手机四席两行两列、选人排除离场者、取消/Escape 不发送、单触摸一条指令、选色、版本变化收起旧选择、摸牌/喊牌窗口锁定、旁观无动作。样例仅验证 UI 与指令构造，不冒充服务器规则验证；真实回合与手牌由服务器驱动。390px 牌桌与复盘弹窗无横向裁切、44px 触控、无脚本异常。需 Chrome（`CDP_PORT` 默认 9357）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR`（默认 `target/uno-validation/shots`） |
| `smoke-account.mjs` | 账号 REST 真实链路 | 游客身份签发；带游客 token 注册后**身份不变**（战绩无损升级）；当前账号反查；旧凭证仍识别；重名 409、错密码 401；登录回同一身份并签发新 token；改密后旧密码失效新密码可用；游客访问账号接口 401。支持 `API_BASE` |
| `smoke-account-security.mjs` | 账号安全 / 恢复码真实链路 | PBKDF2 哈希落盘；注册只下发一次恢复码；恢复码单次使用；找回后撤销全部旧会话；改密轮换恢复码；错误恢复码与不存在用户使用同一提示；同一用户名 10 分钟 5 次失败限流；已登录轮换恢复码需验证密码且旧码立即失效。支持 `API_BASE` |
| `smoke-reconnect-security.mjs` | 重连与旧连接凭证撤销（真实 HTTP + WS） | 默认自启动态端口隔离服务并清理；验证无凭证/伪造/其他身份不能冒领席位、合法重连保留棋盘、退出其他设备覆盖已重连连接、改密/恢复码找回/注销关闭旧连接且旧 token 无法重连、新 token 可续原局并正常落子。支持 `JAR_PATH` / `JAVA_BIN` / `OUT_DIR`；复用服务时须同时设置 `REST_URL` / `WS_URL`；`BINARY_RESPONSES=1` 先协商二进制响应，再执行相同凭证撤销/重连回归 |
| `smoke-connection-presence.mjs` | 房内连接快照与原有计时规则（真实 HTTP + WS） | 座位快照同时出现在 `PLAYER_STATUS`、计时及观众/重连同步；重复掉线不续期；棋钟继续、可早于重连期限判负；自然淘汰/等待房无伪造期限；观众不占席位且不泄露游戏私密状态。默认隔离服务端口 19220/19221，支持 `REST_URL` / `WS_URL` |
| `smoke-ui-reconnect-security.mjs` | 刷新续局与设备撤销（真实 Chrome） | 真实掉线与刷新恢复同座同盘、自动重连耗尽后保留对局并可人工继续重试、二进制模式下重连仍以 JSON 携 token、撤销后退登录并停止重试、延迟改密响应后以新凭证续原局、新凭证先到时迟到的真实旧连接错误不能清掉新会话、注销清理定时器与本机房间会话；首次入厅的真实延迟引导不能遮住已打开的账号安全弹窗，也不能误写已读标记。默认连接隔离测试服务 19200/19201，自启独立 Chrome profile；支持 `REST_URL` / `APP_URL` / `WS_URL` / `CDP_PORT` / `CHROME_BIN` / `OUT_DIR`；`BINARY_RESPONSES=1` 通过真实浏览器验证混合响应与 JSON 版本化走棋 |
| `smoke-ui-connection-presence.mjs` | 桌面/手机持续显示断线席位与重连状态（真实 Chrome） | 1280px 桌面 + 390px 手机；真实断线期间提示倒计时缩短、棋钟继续；观众同步快照、原座重连、终局/离房清理、等待房仅显示离线且无伪倒计时，检查横向溢出和运行时错误。默认连接隔离服务 19220/19221并自启独立 Chrome profile；支持 `REST_URL` / `APP_URL` / `WS_URL` / `CDP_PORT` / `CHROME_BIN` / `OUT_DIR` |
| `smoke-ops.mjs` | 运营数据看板 + 产品漏斗 | 无令牌/错令牌被拒；看板结构完整（实时在线、7 天窗口、趋势补零、完局后留存、逐日大厅访客 D1/D7 cohort、今日 cohort 未成熟标记、口径说明、漏斗六阶段与入口表）；**人机局不增加活跃对局与今日活跃**；真人按真实协议打完一局四子棋后窗口对局数增长、QUICK 开局/完局与真人完局用户增长；未打完的人机局不计入 AI 完局；玩法热度含占比、时段 8 段。需服务端 `ADMIN_TOKEN` |
| `smoke-ui-ops.mjs` | 运营看板、社交统计与本人举报状态（真实 Chrome） | 验证完局回访卡、14 日访客 cohort、真实聊天后的社交统计刷新，以及双身份真实对局的举报提交/本人查询/其他身份隔离/管理员处理后刷新；覆盖真实零值与未知值、无效数据和 XSS 文本、1280px 与 390px 布局无溢出。举报状态扩展回归 29/29；未指定 `CDP_PORT` 时自启独立 Chrome。支持 `REST_URL` / `APP_URL` / `WS_URL` / `ADMIN_TOKEN` / `CDP_PORT` / `CHROME_BIN` / `OUT_DIR` |
| `smoke-ui-invite.mjs` | 邀请链接落地与自动进房（真实 Chrome） | 打开 `?room=CODE&game=TYPE` 链接，验证登录页展示好友邀请、玩法、房号与自动加入说明；点击取消后按普通大厅进入且 URL 清理；点击进入后自动加入指定等待房；无效房号回到大厅并提示，不残留加入状态；桌面与 390px 无横向溢出、取消按钮触控高度 ≥44px、无脚本异常并输出截图。默认自启隔离服务和 Chrome；支持 `APP_URL` / `REST_URL` / `WS_URL` / `CDP_PORT` / `JAR_PATH` / `CHROME_BIN` / `OUT_DIR` |
| `smoke-moderation.mjs` | 运营治理真实链路 | 无令牌访问管理接口被拒；同房间举报收到确认、重复举报去重、举报自己被拒；管理端举报带被举报人/原因/房间证据与时长选项；禁言后聊天被拦截但仍可对局；封禁后重连被拒绝；撤销恢复自由；已处置举报不再待处理；玩家可查自己的举报且视图不泄露对方身份 ID。需服务端 `ADMIN_TOKEN` 与脚本一致（默认 `smoke-admin-token`） |
| `smoke-friends.mjs` | 好友系统 REST + WS 真实链路 | 好友码签发稳定（8 位去混淆编码）；按好友码（大小写不敏感）与用户名发申请；双方 incoming/outgoing 可见；同意/拒绝/撤回全流程；删除双向移除；不存在 404、加自己 400、重复申请 409、未登录 401；**WS 在线状态**：好友建房（私有房）对好友可见且 `joinable`、不在公共列表、一键加入并开局、对端转 PLAYING 不可加入、断线转离线；**实时推送**：`HALL_BIND` 大厅绑定即在线（无房间）、好友上线/下线即时 `FRIEND_EVENT`（陌生人上线不推）、REST 申请与通过即时 `request`/`accepted` 推送；**好友私聊**：好友在线双向可达、1 秒限流只送首条、超长截断 200 字、非好友被拒且不送达；**离线留言**：目标离线时提示已保存、对方上线即收到、只投递一次、重复上线不重复投递。支持 `API_BASE` / `WS_URL` |
| `smoke-party.mjs` | 好友组队（真实 WS + REST） | 未登录 401；只能邀请好友；**好友离线时拒绝组队**；邀请自动建队且邀请人为队长、队伍短码 `PTY-XXXX`；被邀请人实时收到邀请并接受、队伍变 2 人；队员不能邀请；**队长一次 `/api/party/start` 后全队同时收到 `GAME_START` 并进入同一间私房**（客户端不再各自 JOIN）；座位带同一队伍标识；组队房间不进公共列表；人数超玩法上限时拒绝且**无人被塞进房间**；3 人队伍可直接开 2–8 人玩法且容量等于队伍人数；退出/移交/解散。支持 `API_BASE` / `WS_URL` |
| `smoke-ui-party.mjs` | 组队 UI（真实浏览器，两个隔离上下文） | 好友邀请在面板出现 → 点「加入」→ 双方面板 2/8 且队员在线 → 队长点「带全队开局」→ 全队同房开局 → 双方游戏区域实际可见且大厅隐藏 → 双方座位显示同一队伍短码；收集并断言双方页面无运行时异常或 console.error。需先起 Chrome（`CDP_PORT` 默认 9335）；支持 `APP_URL` / `API_BASE` / `WS_URL` / `OUT_DIR` |
| `smoke-checkin.mjs` | 签到留存 REST | 初始未签/预期连续 1；首次签到 +15；重复签到不发奖且经验不翻倍；签到经验计入 `/api/me/progress` 的 xp；**签到不虚增对局数**；未登录签到/查状态 401。支持 `API_BASE` |
| `smoke-daily-quests.mjs` | 每日任务真实链路（WS + REST） | 未登录查询/领取 401；新身份 5 项任务全不可领，领未完成 400、未知任务 404；用「建房 + 加电脑 + 认输」打 3 局 → 三局任务可领、全负时胜场任务不可领；领取 +30 XP、重复领取 409、`/api/me/progress` 经验 +30 且对局数不变；再打一局四子棋 → 多面玩家 +35、累计任务经验 65；3 人任务仍 400；刷新后已领状态与累计经验保持。支持 `REST_URL` / `WS_URL` |
| `smoke-ui-quests.mjs` | 每日任务 UI（真实浏览器） | 预置 3 局后进入大厅：5 张任务卡、三局任务显示「领取」、未完成显示进度；DOM 点击领取 → 文案变「已领取」、顶部经验刷新；REST 校验服务端 claimed 与 bonusXp=30；刷新后仍保持。需先起 Chrome（`CDP_PORT` 默认 9336）；**刷新判据用 `performance.timeOrigin` 变化**（`Page.reload` 立即返回，旧文档仍在）。支持 `APP_URL` / `API_BASE` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-rewards.mjs` | 结算页成长反馈与结算出口（真实浏览器） | 全新游客在页面内开一局人机并认输：终局浮层出现「本局 +45 经验」「解锁成就 初出茅庐」「每日任务 1/3 局」徽标，三局未满时不显示「可领取」；另断言布局几何（横向排列、宽>高、高<40、文字不溢出自身、徽标互不重叠）；结算浮层提供「返回大厅」；关闭浮层后底部同时保留「再来一局 / 返回大厅」且高度 ≥44px、无横向溢出；服务端经验 45、对局 1、成就已解锁、今日任务 1 局与页面一致。需先起 Chrome（`CDP_PORT` 默认 9337）。支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-achievements.mjs` | 成就墙 UI（真实浏览器） | 全新游客 35 项成就全锁：侧栏预览 6 项、DOM 点击「查看成就墙」打开弹窗、35 张卡片、副标题 0/35、已解锁筛选空态、未解锁 35 张、多列布局；打一局人机并认输后刷新：初出茅庐已解锁、五子棋·首胜仍 0/1、筛选数量与 `/api/me/progress` 一致、全模式制霸未解锁。需先起 Chrome（`CDP_PORT` 默认 9348）。支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-match.mjs` | 匹配体验 UI（真实浏览器 + 真实 WS 对手） | 干净总览；对手建公开等待房后玩法卡出现「1 人等待」徽标、无等待玩法不显示；点快速匹配后双方进同一房间直接开局、助手条隐藏、总览转为 1 桌进行中；换 UNO 无人可配时等待助手条出现、时长递增、提示暂无别人、含补电脑/邀请/返回三动作；点「补齐电脑开局」后四座坐满、三个电脑入座、UNO 总览转为进行中。需先起 Chrome（`CDP_PORT` 默认 9340）。支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-recommendations.mjs` | 「下一局玩什么」推荐（真实 REST + 等待房 + 浏览器） | 匿名返回 3 条可解释推荐且 `no-store`；真人公开等待房出现后对应玩法登顶并显示等待原因；携带游客身份时 `identityBound=true`；推荐卡文案无模板占位符并提供「立即匹配」，点击后真实进入推荐玩法等待房；桌面和 390px 无横向溢出，推荐卡与匹配按钮触控高度 ≥44px。默认自带隔离数据、动态服务端口和独立临时 Chrome profile；支持 `APP_URL` / `REST_URL` / `WS_URL` / `CDP_PORT` / `JAR_PATH` / `CHROME_BIN` / `OUT_DIR` |
| `smoke-ui-announce.mjs` | 运营公告端到端（真实浏览器 + 管理接口） | 管理接口无/错令牌被拒、公开接口可读；发布「重要」「维护」公告后大厅按新旧显示两条、级别标签与左色条正确、布局不溢出；关闭一条后立即少一条、服务端其余玩家不受影响、刷新后按本机关闭记录仍隐藏；管理后台发布第三条后大厅即时出现；后台下线后大厅与服务端同时消失、记录保留；删除后彻底消失。需服务端 `ADMIN_TOKEN`（默认与脚本一致 `smoke-admin-token`）与 Chrome（`CDP_PORT` 默认 9341）。支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-events.mjs` | 限时活动加成端到端（真实浏览器 + 管理接口） | 管理接口无/错令牌被拒、公开接口只列生效活动；后台发布「五子棋 +50%」后大厅金色胶囊出现、含玩法与剩余时间且布局正常；人机局认输结算显示「本局 +68 经验」与活动徽标、服务端经验与记录中的活动字段一致；后台暂停后公开列表与胶囊消失、行标「已暂停」，再打一局只 +20 经验且新记录不带活动字段（历史经验不缩水）；删除后彻底消失。需服务端 `ADMIN_TOKEN`（默认与脚本一致 `smoke-admin-token`）与 Chrome（`CDP_PORT` 默认 9342）；脚本会先清理自己上次留下的「冒烟·」活动，不会动真实数据 |
| `smoke-ui-rules.mjs` | 24 种玩法共享规则教程（真实浏览器） | 大厅 24 张玩法卡均有「规则」入口；`GameModules` 中 24 种玩法的目标/步骤/提示元数据齐全且无占位内容；桌面 1280px 与手机 390px 弹层不横向溢出、底部人机按钮达到 44px；Esc、遮罩、关闭按钮均可关闭并恢复焦点；真实 Enter 可重新打开；从规则进入人机难度后能真实开局；对局内按当前玩法打开规则、隐藏会跳出对局的人机按钮，关闭后对局继续；页面无脚本异常。需 Chrome（`CDP_PORT` 默认 9344）；脚本首次导航前清理应用源上的 Cache Storage 与 Service Worker，避免复用 profile 时验证到旧静态资源；`OUT_DIR` 可覆盖截图目录（默认 `F:/tmp/shot`）。支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ultimate-ttt.mjs` | 终极井字棋真实双 WebSocket 整局 | 双人座位、81 格自由开局、指定区域、非法区域拒绝、真实观战与重连；62 手自然胜局中经历小盘封闭与目标封闭后的自由选择；双方/观众视图一致、正常终局说明、逐手效果/棋谱、零和 ELO、持久化与再开清空。支持 `WS_URL` / `REST_URL` |
| `smoke-dice-press.mjs` | 骰子竞速四人六轮 + 观众 | 两个暗选窗口、冒险成功者资格、过期/重复操作收到权威同步且手数不变、加掷阶段真实断线重连、决定与护盾消耗时机保密；按真实骰点核算分数，四席与观众终局一致，八列棋谱/逐手效果/持久化、多人不计双人 ELO、全员再开恢复护盾。支持 `WS_URL` / `REST_URL`；断言数随实际进入的加掷轮数变化，确定性骰点边界由 Java 专项测试覆盖 |
| `smoke-ui-dice-press.mjs` | 骰子竞速桌面与手机完整实玩 | 两个隔离上下文（1280×1000 / 390×844），真实鼠标/触摸选择、提交后锁定、首骰保密、手机刷新重入、收分/加掷/护盾、六轮自然终局和战报回放；手机面板无横向溢出、按钮 ≥44px、旧四列记录兼容、无脚本异常。需 Chrome（`CDP_PORT` 默认 9354）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR`（默认 `target/dice-press-validation/shots`） |
| `smoke-gem-collection.mjs` | 宝石收藏四人五轮 + 观众 + 八席人机（27/27） | 完整公开三色图录；暗投/余额/逐手效果保密、重复与过期拒绝、真实重连；独立核算基础分/配对/三色套装/弃拍回收，四席和观众终局一致；十列记录/持久化、多人大局 ELO 不变、全员再开清空、退出释放等待；额外验证真人 + 七台困难 AI 完整五轮40次行动与预算合法。支持 `WS_URL` / `REST_URL` |
| `smoke-ui-gem-collection.mjs` | 宝石收藏桌面与手机完整实玩（23/23） | 两个隔离上下文（1280×1000 / 390×844），真实鼠标/触摸竞价、单触摸单 MOVE、提交锁定/暗投保密、手机刷新重入、弃拍回收与五轮收藏核分、自然终局与新旧战报；无横向溢出、按钮 ≥44px、最新日志对比度 ≥4.5、无脚本异常。需 Chrome（`CDP_PORT` 默认 9355）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR`（默认 `target/gem-collection-validation/shots`） |
| `smoke-ui-ultimate-ttt.mjs` | 终极井字棋真实桌面/触屏交互 | 两个隔离上下文（1280×960 / 390×844）；规则与人数计时、真实鼠标和触摸、非法区域拦截、单触摸只发一条 MOVE、刷新后重入恢复、实际封盘、回放重建和起点、困难电脑；手机棋盘及回放控件无横向溢出，回放按钮 ≥44px，无脚本异常。需 Chrome（`CDP_PORT` 默认 9353）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR`（默认 `target/ultimate-validation/shots`） |
| `smoke-dots-boxes.mjs` | 点格棋四人完整对局 + 观众 + 四席混合人机 | 40 条边独立核盘核分、共享边双围格与连续行动；非法点坐标/旧序号拒绝；连续回合真实重连、四席与观众一致、多人不计双人 ELO、最高分排名、五列棋谱/效果持久化、全员再开、当前玩家退出后继续；真人 + 三台困难 AI 自然终局。支持 `WS_URL` / `REST_URL` |
| `smoke-ui-dots-boxes.mjs` / `smoke-ui-dots-boxes-isolated.mjs` | 点格棋桌面/390px 完整实玩与离场归档复盘（31/31） | 保留自然完局、四人退出续局、困难 AI 与交互检查；新增终局离场席进入公开摘要/详情、复盘中间帧与末帧状态、旧记录兼容。隔离启动器自动运行打包 JAR 与 Chrome；支持 JAR_PATH / JAVA_BIN / CHROME_BIN / OUT_DIR。最终证据 target/ui-dots-boxes-82278189-b944-404b-8e8e-633ce3045b1c/。|
| `smoke-checkers.mjs` | 西洋跳棋真实双 WebSocket 对局 | 红方先手、两阶段走子、合法目标与强制吃子状态、吃子后回合推进、认输结算、回放动作、零和 ELO；带起点的 JSON MOVE 协议。支持 `WS_URL` |
| `smoke-ui-checkers.mjs` | 西洋跳棋真实浏览器交互 | 大厅棋盘分类与规则入口、80 半回合和棋进度的初始/真实走子/模拟视图同步、真实鼠标选子/走子、困难档 AI 合法应手、强制吃子/连吃提示、桌面与 390px 布局、无运行时异常。需 Chrome（`CDP_PORT` 默认 9347）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-checkers-isolated.mjs` | 西洋跳棋真实浏览器隔离验收 | 自动使用打包 JAR、随机 HTTP/WebSocket/CDP 端口、独立数据目录与 Chrome profile，再执行 smoke-ui-checkers.mjs；支持 JAR_PATH / JAVA_BIN / CHROME_BIN / OUT_DIR |
| `smoke-jungle.mjs` | 斗兽棋真实双 WebSocket 对局 | 红方先手、两阶段走子、合法走法随回合更新、鼠入河、非法移动被拒且序号校准、认输结算、回放逐手效果对齐、零和 ELO。支持 `WS_URL` |
| `smoke-ui-jungle.mjs` | 斗兽棋真实浏览器交互 | 棋盘分类与规则入口、八兽相克/河流/陷阱/兽穴文案、真实鼠标选子/走子、选中落点高亮、AI 行动、桌面与 390px 布局、无运行时异常。需 Chrome（`CDP_PORT` 默认 9349）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-dark-chess.mjs` | 暗棋真实双 WebSocket 对局 | 红方先手、32 枚全暗随机开局、未翻子对双方视图均隐藏、翻子/非法回合/服务端手数校准、随机开局下的合法走子、认输结算、棋谱与逐手效果对齐、随机初始盘面、双方分数与零和 ELO。支持 `WS_URL` |
| `smoke-ui-dark-chess.mjs` | 暗棋真实浏览器交互 | 大厅棋盘分类与规则入口、暗棋规则文案、4×8 全暗棋盘、真实鼠标翻子、AI 接手、公开棋字与背面样式、桌面与 390px 无横向溢出、无运行时异常。需 Chrome（`CDP_PORT` 默认 9350）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-flight-chess.mjs` | 飞行棋真实 4 人 WebSocket 对局 | 4 人到同一房间、座位 1–4、首骰和完整位置视图、合法移动与无棋可走跳过、四人手数一致；一人认输后其余人继续，只剩一人时终局；`scores` 含四个座位且 4 人局不进入 ELO；棋谱与逐手效果等长并包含跳过与正常移动。支持 `WS_URL` |
| `smoke-bomb-cat.mjs` | 炸弹猫真实 4 人 WebSocket 对局 | 私有房号让四人进入同一房间；每人只能看到自己的手牌，观战者只收到公开计数；非当前回合请求被拒；行动牌推进服务端手数；拆弹器生效后必须秘密放回且不泄露牌名；无目标偷牌被拒；每回合最多三张行动牌，次数用尽后视图不再标记可出并只允许抽牌；一人认输后房间继续，剩余三人继续到只剩一人，第一位离场者不会被误判为胜者。支持 `WS_URL` / `REST_URL` |
| `smoke-ui-bomb-cat.mjs` | 炸弹猫真实桌面/手机目标选择（Chrome + WebSocket） | 四人房进入偷牌分支；牌桌内目标选择、目标牌高亮、取消/Escape、局面版本作废、真实服务端接受、390px 无横向溢出及 ≥44px 触控。脚本自启隔离服务/Chrome，支持 `JAR_PATH` / `JAVA_BIN` / `CHROME_BIN` / `OUT_DIR` 或外部 `APP_URL` / `REST_URL` / `WS_URL` |
| `smoke-multiplayer-quit.mjs` | UNO / 斗地主多人退出与终局牌桌同步 | UNO 四人局一人退出后继续、退出者手牌清空、最后存活者获胜；斗地主地主退出时两名农民共同获胜；两种直接终局均检查最终牌桌快照先于结算，且手数/协议序号不虚增、手牌按视角隔离。支持 `WS_URL` / `REST_URL` |
| `smoke-multiplayer-quit-isolated.mjs` | UNO / 斗地主隔离 WebSocket + Chrome 退出回归 | 自动启动独立打包服务与 Chrome harness，运行多人退出套件并检查浏览器错误；支持 `JAR_PATH` / `JAVA_BIN` / `CHROME_BIN` / `OUT_DIR` |
| `smoke-ui-doudizhu.mjs` | 斗地主真实浏览器交互 | 大厅卡牌分类与规则入口；人机三人局、17 张起手、底牌保密；真实点击叫 3 分、地主底牌公开、公开记牌器与大小王牌面；手牌多选与提示；桌面和 390px 手机布局无横向溢出、按钮 ≥44px、无运行时异常。需 Chrome（`CDP_PORT` 默认 9351）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-flight-chess.mjs` | 飞行棋真实浏览器交互（派对分类） | 规则入口包含 6 点起飞/撞回/终点/2–4 人；真实鼠标点选起飞或跑道棋子并走目标；用重开条件取得「首骰不可走」的开局后，验证「跳过本回合」按钮真实推进（不依赖随机首骰恰好为 6）；以服务端 view 的棋子位置变化确认走子落地，不把本地 `moveSeq` 自增当成确认；桌面 1280 与手机 390 无横向溢出、盘面骰子/阶段条完整落在画布内、无运行时异常。需 Chrome（`CDP_PORT` 默认 9348）；支持 `APP_URL` / `REST_URL` / `WS_URL` / `OUT_DIR` |
| `smoke-ui-flight-chess-forfeit.mjs` | 飞行棋认输终局、真实重连与窄屏结算 | 双页面真实 WebSocket 认输并核对最终 `GAME_OVER` 视图、两端淘汰状态和零伪手数；持会话真实重连验证终局快照；桌面/390px 覆盖层和标题几何无裁切。最终 6/6；默认输出 `target/ui-flight-chess-forfeit-<uuid>`，支持共享浏览器 harness 参数。 |
| `smoke-ui-rematch.mjs` | 多人再来一局 UI（真实浏览器，桌面 + 390px 手机） | 双人真实开局并结算；一人准备后双方都看到 1/2 进度与 60 秒倒计时；准备者按钮变「撤回准备」、未准备者变「接受再来一局」；关闭结算浮层后底部操作条仍持续展示名单和倒计时；手机按钮 ≥44px、页面与操作条均无横向溢出；两人准备后自动开始第二局、棋盘清空、状态清零；撤回后双方恢复结算态并出现系统消息；双方无脚本异常或 console.error。需 Chrome（`CDP_PORT` 默认 9345）；支持 `APP_URL` / `API_BASE` / `WS_URL` / `OUT_DIR` |
| `smoke-season.mjs` | 赛季段位 REST | 匿名可查赛季；赛季 id/label/剩余天数合理；匿名 me 为 0 分青铜；带身份 me 含段位与进度；榜单每行含 points 与 tier。支持 `API_BASE` |
| `smoke-ui-checkin.mjs` | 签到 UI（真实浏览器） | 需先起 Chrome（`CDP_PORT` 默认 9334）与 `WS_URL`（默认 `ws://127.0.0.1:19001`）。断言：签到卡片渲染、点击签到、按钮变「已签到」、卡片 signed、经验刷新、刷新后仍已签 |
| `smoke-ui-account.mjs` | 账号三态 UI（真实浏览器） | 需先起 Chrome（见下，`CDP_PORT` 默认 9333）。断言：游客/登录/注册三态切换、注册后显示已登录且**切回游客态**（防重复注册 409 卡死）、刷新恢复登录态与昵称、退出清空凭证、重新登录成功 |
| `smoke-ui-account-security.mjs` | 账号安全 / 恢复码 UI（真实浏览器） | 注册后展示一次性恢复码且关闭后不残留 DOM；忘记密码入口可完整走完重置；旧恢复码失效、旧会话被撤销；账号安全弹层可验证密码后重新生成恢复码；弹层层级高于新手引导；390px 无横向溢出、触控目标 ≥44px；全程无控制台异常。支持 `API_BASE` / `APP_URL` / `WS_URL` / `CDP_PORT` / `OUT_DIR` |
| `smoke-action-version.mjs` | 操作版本与过期请求恢复 | 旧题不能提交到新题；过期请求返回本人视角同步；重连恢复版本；卡牌重复点击不能消耗下一张牌，旧结束回合不能跳过下一回合；支持 `WS_URL` |
| `smoke-action-clocks.mjs` | 同时行动独立计时 | 所有待提交座位扣时、已提交者停表、提交不延长他人时限、整轮结束才重置步时；答题后手先答、第二题可继续回答、上题结果与新题答案隔离；支持 `WS_URL` |
| `smoke-room-lifecycle.mjs` | 观战与玩家重连 | 观众会话恢复且不重复占位、权威手数/序号/计时、终局结果恢复；支持 `WS_URL` |
| `smoke-multiplayer.mjs` | 8 人比大小整局 | 真实 8 席位、观众信息裁剪、第 8 席重连、五轮并列结算、8 人存档、游客鉴权；支持 `HTTP_URL` / `WS_URL`，可验证 WSS 代理 |
| `smoke-websocket-paths.mjs` | WebSocket 双路径握手 | 默认同时验证 Netty 根路径 `/` 与反向代理路径 `/ws`；设置 `WS_URL=wss://host/ws`、`WS_PATHS=/ws` 可只验证线上 WSS |
| `smoke-protocol-codec.mjs` | 浏览器二进制协议编解码单元冒烟（无需服务端） | 精确校验帧头、UTF-8/可空字段、JOIN/MOVE 编码，以及 ROOM_LIST、GAME_START、GAME_MOVE、PLAYER_STATUS、RESTART_REQUEST 解码和旧扩展兼容；当前不替代真实二进制 WebSocket 集成验收 |
| `smoke-binary-transport.mjs` | 真实 Netty 混合传输与自然结算 | 动态端口隔离打包服务；二进制/JSON 双方自然五连结算；协商后 JSON 携凭证 JOIN/RECONNECT、版本化 MOVE 与过期操作回同步、错误身份拒绝、原座原盘恢复后自然完局；FRIEND_EVENT 原文 JSON 回退，其他响应保持二进制；错误版本/反向类型/残缺载荷/尾随字节以 1002 关闭且不派发业务消息。支持 `JAR_PATH` / `JAVA_BIN` / `OUT_DIR`，浏览器默认仍为 JSON |
| `smoke-connect4.mjs` | 四子棋人机整局 | 每手落点按重力实时计算；校验无「位置冲突」「重力违规」；终局有 `winLine`（4 点）、`scoreSummary`、完整 `moveHistory`；AI 局 `eloChange` 必须为 0 |
| `smoke-seq.mjs` | 落子序号错位自愈 | 故意发 `moveSeq=99` → 服务端拒绝并回传真实手数 → 校准后重试成功、可继续走到终局 |
| `smoke-card-custom-deck.mjs` | 自定义套牌 | 合法 30 张配比开局后**起手只会出现所选卡牌**；总数不足 / 单卡超限 / 含衍生物三种非法输入都**安全回落为预设套牌**而不是开不了局 |
| `smoke-card-deck.mjs` | 套牌预组 | 三套套牌（均衡/快攻/控制）都能生效并在 view 里正确暴露；起手后「牌库剩余 + 手牌数 = 30」，证明所选套牌真的被拿去建库（曲线差异属静态配比，由 `DeckPresetTest` 用 100 个种子确定性断言，不在此做小样本统计） |
| `smoke-card-shield.mjs` | 圣盾 / 亡语召唤 | 场上每个随从都带 `divineShield` 字段；甲用「圣盾拉满」的自定义套牌（12/30 圣盾随从），**最多打 4 局、见到圣盾就停**（快攻可能 5 回合结束，单局不一定能打出 4 费随从）；破盾与亡语衍生物作为尽力观察项 |
| `smoke-spectator.mjs` | 观战（卡牌） | 观战者收到 `GAME_SYNC`；看到双方血量/法力/场面/**手牌数量**，但**看不到任何手牌内容**；玩家出牌后数量同步更新；观战者发落子被拒 |
| `smoke-solo.mjs` | **单机模式**：22 个玩法逐个「建房 + 加电脑」 | 每个玩法都能在无人匹配的情况下直接开局（`PLAYING` + 分配棋色）；非棋盘玩法开局即下发 `view`；人机对局不写 ELO。**这条覆盖过一个致命缺陷：单人时「添加电脑」按钮从不渲染，导致所有玩法都玩不了** |
| `smoke-card-target.mjs` | 选目标法术校验 | 手牌都带 `needsTarget`；**缺目标被拒且不扣法力/手牌**；火球指定己方目标被拒；带合法目标出牌成功并造成 4 点伤害 |
| `smoke-card-keywords.mjs` | 卡牌关键词视图校验 | 手牌都带 `desc`；场上每个随从都带 `taunt/charge/battlecry/deathrattle/canAttack` 五个布尔字段；多轮对局能抽到战吼/亡语卡（狂战士/骨龙） |
| `smoke-nim-quiz.mjs` | 取石子 + 答题双端对局 | 取石子：初始 5/7/9、取子后该堆减少、超量被拒、走到终局带棋谱；答题：双方同题、**揭晓前不下发 `correctIndex`**、**揭晓前看不到对手 `choice`**、两人答完才揭晓、分数结算、答满 8 题结束（题库 42 题/6 主题，见 `QuizQuestionBankTest`） |
| `smoke-card.mjs` | 卡牌对战双端对局（含隐藏信息） | 双方分配先后手；**己方能看见手牌、对手 `hand` 字段为 undefined（只给 `handCount`）**；起手必有可打牌；出牌推进；`action:-2` 手动攻击使敌方英雄掉血；`END_TURN` 交出行动权并以 101 编码进入棋谱；整局在硬上限内收敛；终局 `moveEffects` 与棋谱逐条对齐且结束回合保留自动攻击数；终局数据不含 `"hand"` |
| `smoke-xiangqi-pvp.mjs` | 象棋 PvP 双端对局 | 两个连接走 `fromRow/fromCol` 协议；`scores[].eloChange` 非全零且双方互为相反数 |
| `smoke-record.mjs` | 对局记录持久化 + 战绩查询 | 打完一局后：记录进 `/api/games` 索引、`ranked=true`、详情含与手数等长的棋谱与 `moveEffects`、ELO 双方和为 0、公开列表与详情均不携带 `identityId`/`playerId`、`/api/stats/player/{name}` 战绩正确、非法 ID 返回非 200（目录穿越防护） |
| `smoke-record-restart.mjs` | **真实游客身份的完局→重启→资产一致** | 自带隔离目录和动态端口启动打包 jar；两个游客打完整局四子棋后，成长（经验/等级/成就）、竞技战绩/ELO、复盘棋谱一致；优雅重启后再次逐字比对，最近对局顺序不变，SQLite 索引存在。`JAVA_BIN`/`JAR_PATH`/`OUT_DIR` 可覆盖 |
| `smoke-history.mjs` | **长期历史资产跨 5000 条窗口** | 自带隔离目录与动态端口；5005 条旧日志迁移后，经验/成就/累计战绩/每日任务/运营窗口仍完整，账号升级与重启登录不丢；日志已提交而索引未提交时重启补齐、移走 SQLite 后从日志重建，重复导入不膨胀，旧日志不被改写 |
| `smoke-record-deck.mjs` | 卡牌对局记录的套牌信息与筛选 | 记录里必须写**引擎实际生效**的套牌：自定义套牌带中文标签与配比摘要（含新卡）、预组不写摘要；AI 的套牌同样入档；`/api/games` 列表与 `/api/games/{id}` 详情都要带；`/api/games?deck=` 只返回至少一方实际使用该套牌的对局，且**先过滤后截断**（`limit=1` 仍能命中较旧匹配记录） |
| `smoke-room-invite.mjs` | 房号邀请 | 「创建房间」必须新建独立房间（两次建房房号不同）；好友用**小写/无前缀**房号能加入并开局；不存在的房号必须失败且**不回落**到自动匹配；已开局房间不能再加入 |
| `smoke-rematch.mjs` | 多人再来一局准备状态（真实双 WebSocket） | 一人准备后双方都收到结构化准备名单、等待名单与 60 秒截止时间；`ROOM_INFO` 同步同一状态；撤回后双方取消等待；两人准备后自动开始第二局并清空状态；座位重新分配；全程无协议错误。支持 `WS_URL` |
| `smoke-ui-record.mjs` | 战绩面板、套牌筛选与复盘弹窗（真实浏览器） | 需先起 Chrome 调试实例（见下）。断言：进入大厅、战绩面板有值；套牌筛选器仅在卡牌页签显示，切换页签后隐藏并复位；选择套牌后请求携带 `deck` 参数，列表行数与接口结果一致；复盘弹窗能打开、滑块能改步数、无控制台错误 |

```bash
node docs/smoke/smoke-websocket-paths.mjs
node docs/smoke/smoke-protocol-codec.mjs
node docs/smoke/smoke-binary-transport.mjs
node docs/smoke/smoke-connect4.mjs
node docs/smoke/smoke-checkers.mjs
node docs/smoke/smoke-bomb-cat.mjs
node docs/smoke/smoke-flight-chess.mjs
node docs/smoke/smoke-seq.mjs
node docs/smoke/smoke-card-custom-deck.mjs
node docs/smoke/smoke-card-deck.mjs
node docs/smoke/smoke-card-shield.mjs
node docs/smoke/smoke-spectator.mjs
node docs/smoke/smoke-solo.mjs
node docs/smoke/smoke-card-target.mjs
node docs/smoke/smoke-card-keywords.mjs
node docs/smoke/smoke-nim-quiz.mjs
node docs/smoke/smoke-card.mjs
node docs/smoke/smoke-xiangqi-pvp.mjs
node docs/smoke/smoke-record.mjs
node docs/smoke/smoke-record-restart.mjs
node docs/smoke/smoke-history.mjs
node docs/smoke/smoke-record-deck.mjs
node docs/smoke/smoke-room-invite.mjs
node docs/smoke/smoke-rematch.mjs
node docs/smoke/smoke-party.mjs
node docs/smoke/smoke-rpg.mjs
node docs/smoke/smoke-daily-quests.mjs
node docs/smoke/smoke-ui-quests.mjs
node docs/smoke/smoke-ui-rewards.mjs
node docs/smoke/smoke-ui-achievements.mjs
node docs/smoke/smoke-ui-match.mjs
node docs/smoke/smoke-ui-announce.mjs
node docs/smoke/smoke-ui-events.mjs
node docs/smoke/smoke-ui-rules.mjs
node docs/smoke/smoke-ui-checkers.mjs
node docs/smoke/smoke-ui-flight-chess.mjs
node docs/smoke/smoke-ui-flight-chess-forfeit.mjs
node docs/smoke/smoke-ui-rematch.mjs
node docs/smoke/smoke-ui-settlement.mjs
```

## 好友约战验收（2026-11-28）

服务端请使用隔离工作目录启动，避免将冒烟游客、好友关系和对局写入真实运营数据。HTTP 默认 19000，WebSocket 默认 19001。

```powershell
node docs/smoke/smoke-duel.mjs
# Chrome 以独立 profile 和 --remote-debugging-port=9343 启动后：
node docs/smoke/smoke-ui-duel.mjs
```

- `smoke-duel.mjs`：43 项真实 REST + WebSocket 断言，覆盖认证、好友和玩法校验、邀请不建房、实时推送、收/发件箱、归属、双人私房开局、重放拒绝、拒绝/撤回、跨房间保护、失败后重试、UNO 双人容量，以及同一结算房内发起并接受下一局约战。结束时主动离场并关闭所有测试连接。
- `smoke-ui-duel.mjs`：22 项断言，独立桌面（1280px）与手机（390px）浏览器上下文，验证好友行入口、弱网超时恢复、倒计时、拒绝/撤回、忙碌报错与重试、双方实际切屏、手机滚动位置复位、重连会话和首手落子同步，并检查页面异常/控制台错误。测试会量取溢出与按钮 44px 高度；截图默认放在忽略目录 `target/duel-validation/shots`。
- 可覆盖 `API_BASE`、`WS_URL`；UI 脚本还可覆盖 `APP_URL`、`CDP_PORT`、`OUT_DIR`。两个脚本成功或失败都会清理自己建立的连接/浏览器上下文，不关闭整个 Chrome，也不清理服务端历史数据。

## 玩家名片验收（2026-11-27）

服务端请使用隔离工作目录启动，HTTP 默认 19000、WebSocket 默认 19001；UI 脚本可自启隔离服务与 Chrome。

```powershell
node docs/smoke/smoke-player-profile.mjs
node docs/smoke/smoke-ui-player-profile.mjs
```

- `smoke-player-profile.mjs`：27 项真实 REST + WebSocket 断言，先打完一局五子棋，再验证好友码名片、陌生人隐私边界（不返回身份 ID/在线状态）、真实统计与一对一交手、最近同玩（陌生人隐藏在线、好友显示在线、limit、未登录 401）、自己/好友名片、申请关系变化、大小写码、404，以及 ELO 榜公开码不含内部身份字段。默认自启隔离服务，支持 `REST_URL/WS_URL/JAR_PATH/OUT_DIR`。
- `smoke-ui-player-profile.mjs`：19 项真实浏览器断言，覆盖好友行打开名片、名片统计/成就/最近对局、最近同玩列表与点击打开名片、私聊与约战入口、我的名片、失效码提示、桌面与 390px 无横向溢出、手机按钮 ≥44px、无脚本异常；截图默认写到 `target/player-profile-ui-validation/shots`。
- 名片仅通过 8 位公开好友码查询，不提供按昵称搜索；身份 ID、在线位置只返回本人、好友与待处理申请，陌生人只能看到公开战绩。
## UI 脚本的前置（Chrome 调试实例）

斗兽棋可在独立端口上单独验收：

```powershell
node docs/smoke/smoke-jungle.mjs
node docs/smoke/smoke-ui-jungle.mjs   # 需 Chrome CDP 9349
```

- `smoke-jungle.mjs`：21 项真实双 WebSocket 断言，覆盖红方先手、两阶段走子、鼠进河、非法移动拒绝与序号校准、终局回放和零和 ELO。
- `smoke-ui-jungle.mjs`：15 项真实浏览器断言，覆盖大厅分类、规则内容、真实鼠标选子/落子、AI 接手、390px 无横向溢出与无运行时异常。

暗棋同样可以单独验收（默认沿用 19000/19001，UI 脚本需 Chrome CDP 9350）：

```powershell
node docs/smoke/smoke-dark-chess.mjs
node docs/smoke/smoke-ui-dark-chess.mjs   # 需 Chrome CDP 9350
```

- `smoke-dark-chess.mjs`：23 项真实双 WebSocket 断言，覆盖 32 枚全暗随机开局、未翻子身份对双方与观众隐藏、翻子/越权行动/手数校准、合法走子、认输终局、棋谱与逐手效果对齐、随机初始盘面与零和 ELO。
- `smoke-ui-dark-chess.mjs`：18 项真实浏览器断言，覆盖大厅棋盘分类、规则文案、4×8 全暗棋盘、真实鼠标翻子、AI 接手、公开棋字与背面样式、390px 无横向溢出与无运行时异常。

## 结算页、赛后社交与约战验收（2026-11-28）

服务端请使用隔离工作目录启动，避免将冒烟游客与对局写入真实运营数据。HTTP 默认 19000，WebSocket 默认 19001，Chrome 调试端口默认 9346。

```powershell
node docs/smoke/smoke-ui-settlement.mjs
```

- **37 项真实浏览器断言**：私人房显示个性化解释但不出现公开匹配入口；公开房显示「匹配下一局」；认输局展示真实结束原因，不再误报「对手先连成五子」；桌面与 390px 手机均无横向溢出，手机按钮 ≥44px。玩法解释随 `GAME_OVER_GUIDES` 覆盖当前全部玩法，不再写死数量。
- **赛后快捷社交与约战**：双方结算页展示真人对手、交手战绩与关系；陌生人可加好友，对手可直接同意；成为好友后可在同一 FINISHED 双人房内发起约战，对方在自己的结算卡接受后两人进入不同的新双人私房。覆盖邀请等待/接受、390px 手机触控尺寸、无横向溢出及页面无脚本错误。
- 真正点击「匹配下一局」后，验证离开旧房并进入全新公开等待房，且仍停留在结算页的对手不会被强行拉进新局。
- 单人等待约 20 秒，验证低人口提示文案、取消后仍留在房间继续等待且不会误开人机局；结束时主动离场，清理本次测试房间。
- 可覆盖 `CDP_PORT`、`APP_URL`、`API_BASE`、`WS_URL`、`OUT_DIR`。截图默认写到忽略目录 `gomoku-game/gomoku-game/target/settlement-validation/shots`。

`smoke-ui-record.mjs` 通过 CDP 驱动真实页面，需要先单独起一个 headless Chrome：

```bash
"C:/Program Files/Google/Chrome/Application/chrome.exe" \
  --headless=new --disable-gpu --remote-debugging-port=9222 \
  --user-data-dir="F:/tmp/chrome-prof-rec" --no-first-run about:blank

# 然后
node docs/smoke/smoke-ui-record.mjs
# 截图默认落在 F:/tmp/shot/，可用 OUT_DIR 覆盖
```

`smoke-ui-party.mjs` 用 9335 端口（`CDP_PORT` 可覆盖），在同一个 Chrome 里开两个隔离 browser context 分别扮演队长与队员；每个 context 有独立 localStorage，才能同时持有两个游客身份。`smoke-ui-quests.mjs` 用 9336、`smoke-ui-rewards.mjs` 用 9337、`smoke-ui-achievements.mjs` 用 9338、`smoke-ui-match.mjs` 用 9340、`smoke-ui-announce.mjs` 用 9341、`smoke-ui-events.mjs` 用 9342、`smoke-ui-rules.mjs` 用 9344，避免与其它 UI 脚本抢同一个调试实例。`smoke-ui-rules.mjs` 会在首次导航前调用 `Network.clearBrowserCache` 并清理应用来源的 Service Worker/Cache Storage，确保量到的是本次构建而不是旧缓存；截图默认写到 `F:/tmp/shot`，可用 `OUT_DIR` 指定隔离目录。公告/活动冒烟需要服务端以 `ADMIN_TOKEN=smoke-admin-token` 启动（或在脚本侧用同名环境变量覆盖），脚本开始时会清理自己上次留下的「冒烟·」公告或活动，不会动真实数据。

两个容易踩的点：

- **页面默认按 `data-port="9001"` 拼 WS 地址**。若服务用 `--netty.port=19001` 起，
  必须在脚本里显式设置 `#ws-url`，否则页面停在登录页、后面全部断言失败。
- **页面大量使用 `alert`**，原生 alert 会阻塞 JS 并把后续 CDP 调用拖到超时。
  脚本用 `Page.addScriptToEvaluateOnNewDocument` 把它替换成日志收集。

端口不同时用环境变量覆盖：`WS_URL=ws://127.0.0.1:9001 node docs/smoke/smoke-connect4.mjs`。
验证 HTTPS 入口时可用：`WS_URL=wss://game.example.com/ws WS_PATHS=/ws node docs/smoke/smoke-websocket-paths.mjs`。

## 玩法库搜索与本机收藏 v123

在仓库根目录先打包，完成后再运行浏览器验收；不要一边重打包一边启动服务：

```powershell
mvn -q -f gomoku-game/gomoku-game/pom.xml -DskipTests package
if ($LASTEXITCODE -ne 0) { throw 'Package failed' }
$env:RUN_RULES='1'
node gomoku-game/gomoku-game/docs/smoke/smoke-ui-game-library.mjs
Remove-Item Env:RUN_RULES
```

2026-11-28 本地最终打包服务验证：玩法库 **41/41**（最后一项为原有规则/人机套件的总检查），被调用的规则套件 **33/33**。完整项目门禁 **100 类/810 项 Java、codec 23/23、玩法库逻辑 15/15**。截图与日志默认写入忽略目录 `target/game-library-validation`，可用 `OUT_DIR` 为每次运行指定独立目录。

测试等待 WebSocket 真正就绪才登录；建房等待权威人数、玩家列表与带 sessionId 的确认，不以第一条 WAITING 的临时默认容量作断言。刷新等待 `performance.timeOrigin` 变化，跨标签同步使用同一浏览器上下文里的真实第二页面。Chrome profile、服务数据和端口均独立，结束仅关闭自己创建的服务/浏览器；未部署公网，也未验证生产容量或用户留存。

收藏键为 `gomoku_game_favorites_v1`，只保存已注册玩法类型，不保存身份或对局资产；不支持跨设备同步。搜索、收藏不会发送 JOIN，也不会重置人数选择，只有选择卡片或原有分类选择行为改变已选玩法。

## 排行榜与异步响应隔离 v124

在仓库根目录执行。先完成打包，再启动验收；测试会签发身份并产生真实对局资产，保持默认隔离服务，勿连接生产：

```powershell
mvn -q -f gomoku-game/gomoku-game/pom.xml -DskipTests package
if ($LASTEXITCODE -ne 0) { throw 'Package failed' }
$env:RUN_RELATED='1'
try {
    node gomoku-game/gomoku-game/docs/smoke/smoke-ui-leaderboard.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Leaderboard browser regression failed' }
} finally { Remove-Item Env:RUN_RELATED -ErrorAction SilentlyContinue }
```

2026-11-28 最终打包服务结果：排行榜 **36/36**（含两个既有套件的总检查）、赛季 **8/8**、玩法库 **41/41**（含规则/人机总检查）、规则/人机自身 **33/33**；这些包含关系不能简单累加为独立测试数。未设置 `RUN_RELATED=1` 时只执行排行榜自身流程。项目门禁另外通过 **100 类 / 810 项 Java、codec 23/23、玩法库纯逻辑 15/15**，版本 `?v=124` / `gomoku-shell-v56`。

真实服务阶段由两位独立游客自然下完九手五子棋，验证双方 ELO/公开名片码、周榜及胜者赛季 3 分，并从当前玩法最近对局打开实际落盘的九手复盘。随后才安装受控 fetch，制造真实网络不易稳定重现的响应乱序、忽略取消、500/503、错误结构、合法空榜、12 秒超时和迟到称号；同样验证旧个人战绩/套牌记录不能写入新玩法。这些样例只验证前端请求/渲染，不当作服务端计分验收。结尾恢复原生 fetch 并再次读取真实服务端空榜。

共享工具 `lib/browser-harness.mjs` 默认使用动态空闲 HTTP/Netty/Chrome 端口、隔离数据目录和独立 Chrome profile；先等 HTTP 健康，再等真实 WebSocket 握手。支持 `JAR_PATH`、`JAVA_BIN`、`CHROME_BIN`、`OUT_DIR`；如确需复用专用测试服务，须同时设置 `APP_URL`、`REST_URL`、`WS_URL`，`CDP_PORT` 可复用专用 Chrome。未传 `CDP_PORT` 才会自行创建/关闭浏览器；结束只关闭自己创建的服务和目标页。当前启动配置限制 Java 堆、直接内存和处理器数量，以减少测试对共享主机的影响。

每次默认输出到 `target/ui-leaderboard-<uuid>`，包含 `runtime.json`、`result.json`、服务日志及 `shots/leaderboard-{1280,390,320}.png`；失败保留截图与状态诊断。`RUN_RELATED=1` 的子套件共享本轮专用服务/Chrome，日志位于输出目录根部，截图在 `related`。最终证据目录为 `target/ui-leaderboard-d40c3ecc-064c-476b-bd98-9b75740eb408`，最终门禁日志 `target/verify-v124-final.log`。本地通过不代表公网、生产容量或真实用户留存已经验证。

## 个人战绩与全站最近对局 v125

从仓库根目录执行；保留默认隔离服务，脚本会签发测试身份并产生真实对局资产：

```powershell
mvn -q -f gomoku-game/gomoku-game/pom.xml -DskipTests package
if ($LASTEXITCODE -ne 0) { throw 'Package failed' }
node gomoku-game/gomoku-game/docs/smoke/smoke-ui-history.mjs
if ($LASTEXITCODE -ne 0) { throw 'History browser regression failed' }
# 另起独立隔离服务跑关联回归，避免两组真实计分夹具互相污染。
$env:RUN_RELATED='1'
try {
    node gomoku-game/gomoku-game/docs/smoke/smoke-ui-leaderboard.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Related browser regressions failed' }
} finally { Remove-Item Env:RUN_RELATED -ErrorAction SilentlyContinue }
```

2026-11-29 最终打包服务验收：战绩专项 **44/44**，排行榜 **36/36**（含两个子套件总检查）、赛季 **8/8**、玩法库 **41/41**（含规则/人机总检查）、规则/人机自身 **33/33**；包含关系不作独立断言简单累加。静态版本 `?v=125` / `gomoku-shell-v57`。最终战绩证据目录为 `target/ui-history-3c29e857-3113-441a-8787-ae817d4fc0ea`，关联回归目录 `target/ui-leaderboard-b3846580-4b89-4901-8745-09bcaf0ae466`，资源指纹为 `target/history-manifest.json`。

`static/js/lobby-history.js` 将个人战绩与公开最近对局的请求、套牌过滤和列表渲染独立出来，复盘详情仍由 app.js 负责。个人战绩只调用带当前身份凭证的 `/api/me/stats`；无凭证显示说明，不按昵称认领同名人的旧资产。全站最近对局仍是公开 `/api/games`，界面明确标注范围，按玩法/套牌先过滤再取最近 15 局。计分、人机和真人休闲使用不同标签；原生按钮支持鼠标、Enter 和 Space 打开原有独立复盘。

两处独立维护加载、合法空数据、错误、重试和 12 秒超时；普通同上下文并发请求去重，强制刷新和返回大厅会取代旧请求。同上下文刷新失败可保留上次成功值并明确标识，换玩法/身份先清掉旧值，401/403 不保留无权继续显示的个人资产。请求取消之外还有上下文校验；即使 fetch 忽略取消或稍后才成功，仍不能覆盖新页面。超时通过取消信号与请求竞速退出加载，不依赖 fetch 一定响应取消。

测试先用两个独立游客自然下完九手五子棋，读取真实个人累计战绩，再通过原生键盘打开实际落盘复盘。之后才接管 fetch 制造网络失败、503、错误 JSON/结构、不一致战绩合计、错误玩法记录、身份/套牌乱序和超时；这些受控样例只验证前端生命周期与渲染。结尾恢复原生请求、重新入厅，确认真实一胜和原始记录仍在。

输出默认位于 `target/ui-history-<uuid>`，含运行端口/自建 PID、`result.json`、服务日志、三种宽度的 stats/record 截图及 320px 首次错误截图。支持共享工具相同的 `JAR_PATH` / `JAVA_BIN` / `CHROME_BIN` / `OUT_DIR`；如复用专用测试环境，须同时提供 `APP_URL` / `REST_URL` / `WS_URL`，并确保夹具预期与隔离数据相符。截图先激活脚本创建的目标页，再等待字体和两次动画帧，避免后台页动画帧暂停或滚动后的空白合成帧；不延长超时来掩盖页面卡住。

完整项目门禁仍默认使用 Surefire 分叉测试 JVM。在繁忙 Windows 主机出现 Surefire 父进程检查/PING 超时、测试 JVM 尚未执行用例便退出时，可从根目录改用 `./scripts/verify-project.ps1 -SkipDocker -InProcessTests`；它只将同一套 Maven 测试放进 Maven JVM，不跳过 Java 测试、codec、玩法库逻辑、JS/PowerShell 语法或缓存一致性检查。失败日志和 dump 应保留，不把该类启动中断记成通过。v125 最终以该可选模式完整通过 **100 类 / 810 项 Java（零失败、错误、跳过）、codec 23/23、玩法库逻辑 15/15**，报告均由本次运行重写，日志 `target/verify-v125-inprocess.log`；首次分叉启动失败保留在 `target/verify-v125-final.log`。

## 等待房邀请与逐席补位 v126

从仓库根目录运行；先完成打包，再启动使用该 JAR 的测试服务，服务运行期间不要重新打包：

```powershell
mvn -q -f gomoku-game/gomoku-game/pom.xml -DskipTests package
if ($LASTEXITCODE -ne 0) { throw 'Package failed' }
node gomoku-game/gomoku-game/docs/smoke/smoke-ui-waiting.mjs
if ($LASTEXITCODE -ne 0) { throw 'Waiting-room browser regression failed' }
node gomoku-game/gomoku-game/docs/smoke/smoke-ui-waiting-related.mjs
if ($LASTEXITCODE -ne 0) { throw 'Related invitation/settlement regression failed' }
./scripts/verify-project.ps1 -SkipDocker -InProcessTests
```

2026-11-29 最终结果：等待房专项 **36/36**，既有邀请落地页 **20/20**，结算/赛后社交 **37/37**；关联外层 **3/3** 含两个子套件检查，不与子套件简单相加。全量 **100 类/815 项 Java，零失败、错误、跳过，全部报告由本次重写**；codec **23/23**、玩法库逻辑 **15/15**，JS/运维 PowerShell 语法、v126/shell58 缓存与预缓存一致性通过。关联入口在门禁后新增，另经语法检查和实际执行。

专项使用独立身份和真实打包服务：沿实际邀请链接入座、加入/离开人数更新、真实 WebSocket 观众补位被拒、等待房断线重连、骰子竞速八席混合开局，以及双浏览器五子棋自然九手完局/双方确认再开。公开匹配实际等满 20 秒，确认低人口提示不擅自填电脑，真人加入后旧提示关闭。补位通过权威 ROOM_INFO/GAME_START 推进；测试另截留出站 ADD_AI，制造六秒无确认和跨房迟到请求，真实服务端仍会拒绝旧房号。

仅剪贴板/系统分享接口和出站延迟采用受控夹具：覆盖成功、被拒、旧式复制返回 false、六秒无响应、系统分享取消/失败、旧房复制晚到；不把这些夹具当作真人分享送达或真实开局验证。原生 Esc、反向 Tab、关闭后焦点、手动点选链接和 1280/390/320px 触控/溢出都有浏览器断言与截图。

输出：`target/ui-waiting-<uuid>`、`target/ui-waiting-related-<uuid>`。关联脚本为两个既有套件提供 APP_URL/REST_URL/API_BASE/WS_URL/CDP_PORT，并各自保存 suite.log/截图；父脚本只清理自己创建的服务和 Chrome。支持共享工具的 JAR_PATH/JAVA_BIN/CHROME_BIN/OUT_DIR 及专用外部测试环境参数。

最终证据目录分别为 `target/ui-waiting-a2167727-5a91-4f79-ab00-7a9628e5ec56` 与 `target/ui-waiting-related-1dc80804-a4cf-4cd9-a5df-a1ac5400f258`；日志 `target/waiting-v126-ui-final.log`、`target/waiting-related-v126-bundled.log`、`target/verify-v126-inprocess.log`；资源指纹 `target/waiting-manifest.json`，本次 Java 报告汇总 `target/verify-v126-summary.json`。磁盘实际对局的 moveHistory 已核对为九手，双人、ranked=true。

本机 Node 24.15.0 的首次关联启动以 0xC0000409 中断，尚未进入用例，失败目录 `target/ui-waiting-related-377e3b68-2411-4447-a2de-f40dcd666e7e` 保留。确认旧进程退出后，以应用随附 Node 24.22.3 执行同一脚本完整通过；此类启动中断不可计为通过，也不能只因观察超时便重启仍在运行的测试。该现象的运行时根因未定位，不据此断言产品或某个 Node 版本必然有缺陷。

## 比大小暗选、王牌与公开牌表 v127

从仓库根目录先打包，再启动使用同一 JAR 的回归；服务读取 JAR 时不要重新打包：

```powershell
mvn -q -f gomoku-game/gomoku-game/pom.xml -DskipTests package
if ($LASTEXITCODE -ne 0) { throw 'Package failed' }
node gomoku-game/gomoku-game/docs/smoke/smoke-ui-high-card.mjs
if ($LASTEXITCODE -ne 0) { throw 'High-card browser regression failed' }
node gomoku-game/gomoku-game/docs/smoke/smoke-ui-waiting-related.mjs
if ($LASTEXITCODE -ne 0) { throw 'Related regression failed' }
./scripts/verify-project.ps1 -SkipDocker -InProcessTests
```

比大小专项使用共享隔离工具，真实 HTTP 访客身份、两张浏览器页面、多路 WebSocket 与打包服务完成四人 20 步、八人 40 步的五轮自然对局。验证本人/对手/观众的手牌与王牌可见性、同轮操作与旧轮版本、并列及末轮双倍积分、退出后继续和最终只剩一席的结算；用历史 API 和实际落盘记录核对步数、王牌标志与非排位口径。两次真实断线分别检查未提交草稿清理、已提交暗选保留。

仅截留两条出站暗选来验证六秒未确认、连点拦截与相同请求重试，随后把两条原请求发送给真实服务器，核对只消耗一张牌。其余轮次和存档均使用真实流转。原生 Space/Esc、预览、取消、焦点、1280/390/320px 横向溢出及至少 44px 操作尺寸都有断言；记录桌面、窄屏选牌、终局牌表和观众截图，浏览器脚本/控制台错误必须为零。

2026-11-29 专项最终 **29/29** 通过，证据目录 target/ui-high-card-8ffee28a-3ad5-4547-8d11-6de63b771f26；日志 target/high-card-ui-v127-final.log，natural-game.json / eight-game.json 保存通过真实 API 获取的记录。资源与后端指纹见 target/high-card-manifest.json。Java 专项 HighCardEngineTest / HighCardAITest / HighCardRoomTest 共 **19/19**，其中新增 15 项；AI 覆盖三种难度、2/4/8 席、固定种子合法完局及不读取隐藏历史。

初次脚本运行因 CSS 数字属性选择器未加引号失败；第二次误把 GAME_OVER 当作携带 view 的消息，实际终局视图来自前一条 GAME_MOVE，均修正脚本后重跑，未放松产品断言。失败目录 target/ui-high-card-0d3055aa-5a09-4f4f-a992-92204a24d10c 与 target/ui-high-card-583a3872-77f2-413a-af88-4fc12e186586 保留。上述为隔离本地结果，不代表公网弱网、容量或用户留存验收。

同版本关联邀请落地页 **20/20**、结算/赛后社交 **37/37**、关联外层 **3/3** 通过（含子套件检查，不相加）；证据 target/ui-waiting-related-377b2efc-44ab-4e6a-a31d-a2e612fc1532，日志 target/high-card-related-v127-final.log。首次关联发现结算脚本误把加载中的社交占位卡当作就绪，随后点到禁用按钮；改为等待真实交手记录与可用好友动作，并在七处双页面条件分别 await 后通过，没有增加超时。失败目录 target/ui-waiting-related-48d65376-c7b2-4e6f-9400-ef623b0b147c 保留。

全量门禁最终 **102 类 / 830 项 Java，0 失败、错误、跳过，报告全部由本次重写**；codec **23/23**、玩法库逻辑 **15/15**，递归 JS、运维 PowerShell、v127/shell59 缓存和预缓存覆盖均通过。日志 target/verify-v127-inprocess.log，汇总 target/verify-v127-summary.json。12份静态资源及三个 HighCard 编译 class 与最终 JAR 指纹一致；四人20步/八人40步的实际磁盘记录另经核对。本轮自建服务、Chrome 与记录端口均已清理。

## 为什么强调「按重力实时计算落点」

早期版本的脚本用固定坐标落子，第 2/3 子被服务端正确拒绝，看起来像引擎 bug，实际是脚本没有
按 `dropRow` 实时算落点。**四子棋任何落子都必须落在该列最低空位**，脚本里务必先算 `dropRow`。

## 已知脚本约束（非产品缺陷）

- `smoke-xiangqi-pvp.mjs` 用固定着法计划（`PLAN_RED` / `PLAN_BLACK`）。若改动了象棋初始局面，
  计划里的起点可能不再有子，会出现 `无效落子` —— 需同步更新计划表。
- 每个脚本自带超时兜底，超时会打印 `FAIL` 并以非 0 退出。
- UI 脚本不能用固定 sleep 等页面脚本加载（Chrome 冷启动会慢于 1.5s），应轮询 `typeof joinGame === 'function'` 这类就绪信号。
- `Page.reload` 会立即返回，旧文档仍满足就绪信号。凡刷新后继续断言的脚本，必须记录刷新前的
  `performance.timeOrigin` 并等待其变化，否则会在新旧文档之间竞态（smoke-ui-checkin / smoke-ui-quests 已按此修复）。
- `JOIN` 后服务端会连发两条 `WAITING`（房间一条、带 sessionId 一条，重连需要）。脚本里的 `ADD_AI`、
  开局类动作必须幂等，否则第二条 `WAITING` 会重复触发并在开局后被拒。
- 静态资源带 `?v=` 且 Service Worker 对 CSS/JS 走 stale-while-revalidate。改完样式必须同时提升
  `index.html` 与 `sw.js` 的版本号并更新 `CACHE_NAME`，否则复用同一浏览器配置的 UI 冒烟会先拿到旧样式；
  布局类断言必须量几何（宽高、`scrollWidth` 溢出、矩形重叠），只比对文字会在排版坏掉时假绿。
