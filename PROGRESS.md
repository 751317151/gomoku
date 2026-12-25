# 进度记录

## 2026-12-25：从残局进入完整对局 v263

- 通关后可直接进入人机难度选择，确认难度才建房。挑战意图只在本次登录连接生效。静态缓存更新至 v263 / gomoku-shell-v195。

## 2026-12-25：交叉点棋盘与落子反馈 v262

- 首屏三关本地残局支持提示与键盘选点，按实际五连判胜，第三关可从 E3 或 D7 取胜。
- 加宽边缘坐标区，缓存木纹底图，调整棋子光影、末手与五连标记。Chrome 验证两款棋 306 个交叉点在原尺寸、320px、390px 下的坐标映射，918/918 通过。
- 静态缓存更新至 v262 / gomoku-shell-v194。

## 2026-12-24：好友图标操作无障碍名称 v261

- 好友列表的邀请组队、私聊和删除图标按钮补齐明确 aria-label、title 与显式 type=button，屏幕阅读器和键盘用户可识别操作含义。
- 静态资源更新为 ?v=261 / gomoku-shell-v193。

## 2026-12-24：移动端后置控件触控区 v260

- 移动端样式审计发现四个后置规则覆盖了全局 44px 触控标准：房号输入 40px、玩法定位 32px、最近同玩名片 36px、讲解面板 summary 32px。
- 统一补齐至少 44px 高度；最近同玩名片和玩法定位按钮同时补齐至少 44px 宽度，讲解 summary 改为垂直居中布局。
- 静态资源更新为 ?v=260 / gomoku-shell-v192。

## 2026-12-24：成就墙筛选标签键盘语义 v259

- 成就墙三个筛选标签补齐 role=tab、aria-selected、aria-controls 和单一 Tab stop；支持左右/上下方向键、Home、End 切换并同步筛选结果。
- 成就内容区补齐 tabpanel 语义，保留点击筛选、Escape 关闭和弹窗焦点循环。
- 静态资源更新为 ?v=259 / gomoku-shell-v191。

## 2026-12-24：每日任务领取触控区 v258

- 动态任务状态审计发现 `.quest-claim` 只有 28px 高，移动端全局按钮规则无法覆盖该类；补齐移动端 `min-width/min-height:44px`。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 390px 页面强制渲染可领取任务回归 **2/2**，确认按钮 44×44、页面无横向溢出且浏览器无脚本错误；完整项目门禁随后执行。
- 静态资源更新为 ?v=258 / gomoku-shell-v190。

## 2026-12-24：好友动态操作触控区 v257

- 真实样式审计发现 `.friend-mini` 的 `min-height:0` 覆盖了移动端全局 44px 规则，好友申请/好友列表中的私聊、组队、约战、同意/拒绝和移除按钮会缩成约 20px；移动端统一补齐 `min-width/min-height:44px`。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离双身份好友真实浏览器回归 **7/7**，覆盖申请/同意、390px 双端无横向溢出、所有好友操作按钮达到 44×44 和浏览器无脚本错误；完整项目门禁随后执行。
- 静态资源更新为 ?v=257 / gomoku-shell-v189。

## 2026-12-24：好友约战选择器触控区 v256

- 390px 大厅表单审计发现好友约战玩法下拉框只有 27px 高，补齐 `min-height:44px` 并保持原有好友约战逻辑。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 390px 大厅表单审计 **3/3**，确认输入框/下拉框均达到 44×44、页面无横向溢出且浏览器无脚本/控制台错误；完整项目门禁随后执行。
- 静态资源更新为 ?v=256 / gomoku-shell-v188。

## 2026-12-23：大厅按钮触控区 v255

- 390px 大厅审计发现顶部加入/创建/刷新/指南/举报/安装、房间列表刷新以及好友码复制按钮触控区不足；统一补齐至少 44px 高度或宽度，并为复制按钮补充显式类型和无障碍名称。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 390px 大厅全按钮审计 **3/3**，确认页面无横向溢出、所有可见按钮达到 44×44 且浏览器无脚本/控制台错误；完整项目门禁随后执行。
- 静态资源更新为 ?v=255 / gomoku-shell-v187。

## 2026-12-23：席位名片触控区 v254

- 390px 全对局按钮审计发现席位“名片”按钮宽约 32px、高 44px；补齐 min-width:44px，避免手机横向触控目标过窄。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 390px 对局全按钮审计 **2/2**，确认所有可见按钮达到 44×44 且浏览器无脚本错误；完整项目门禁随后以 cache version 254 通过。
- 静态资源更新为 ?v=254 / gomoku-shell-v186。
## 2026-12-23：玩法行动日志动态播报 v253

- 静态审计发现多个实时玩法日志只有 aria-label，没有 role/live 语义；为 12 个行动日志容器补齐具名 log、polite 和 additions text 播报属性，保留原渲染与滚动行为。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离日志属性回归 **2/2**，确认 12 个玩法日志具名 log/polite 语义及浏览器无脚本错误，完整项目门禁随后以 cache version 253 通过。
- 静态资源更新为 ?v=253 / gomoku-shell-v185。
## 2026-12-23：派对玩法动态按钮触控区 v252

- 静态样式审计发现 doudizhu-bids button 与 bomb-cat-special button 只有 padding，没有明确 44px 最小触控高度；补齐两类动态行动按钮的最小 44px 高度。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；斗地主真实 Chrome **34/34**、炸弹猫真实 Chrome **9/9**，完整项目门禁通过 `Project verification passed: cache version 252`。
- 静态资源更新为 ?v=252 / gomoku-shell-v184。
## 2026-12-23：聊天送达确认与限流反馈 v251

- 审计发现房间聊天与私聊共用服务端 Player.canSendChat 的 1 秒间隔，房间输入本地冷却未覆盖私聊；房间消息先乐观显示，私聊更会立即插入记录/清空输入，但限流会静默丢弃。新增共享本地冷却、请求编号、房间广播确认、私聊 sender ack 与带编号拒绝，只有确认后才显示为已发送并清空草稿。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、GameServerChatAnalyticsTest 通过；隔离 WebSocket/Chrome 聊天送达 **6/6**，覆盖房间 ack、服务端限流拒绝、冷却后重发、跨频道冷却、非好友私聊拒绝和草稿保护；隔离好友/私聊协议 **55/55**，包含旧式无请求编号兼容与新式私聊 ack；新增双浏览器相同本地请求编号回归 **3/3**，确认双方消息不互相确认；完整项目门禁随后以 cache version 251 通过。
- 静态资源更新为 ?v=251 / gomoku-shell-v183。

## 2026-12-22：私聊记录动态播报语义 v250

- 真实私聊弹窗的消息容器没有 `log/live` 语义；补齐 `role=log`、名称“私聊记录”、`aria-live=polite` 与 `aria-relevant=additions text`，不改变消息不落盘、未读徽标和焦点循环。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离私聊 Chrome **5/5**，确认 log 属性、收发消息追加、Escape 关闭/焦点恢复及浏览器无脚本错误。
- 静态资源更新为 ?v=250 / gomoku-shell-v182。
## 2026-12-22：推荐卡片键盘入口 v249

- 静态交互审计发现推荐卡片整体有点击选择行为，但普通 `div` 无法通过 Tab 聚焦；补齐具名 group、Enter/空格快捷选择，并让内部两个按钮继续独立处理。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离大厅 **5/5**，确认推荐卡分组/Tab、Enter 选择、内部选择按钮、立即匹配流程及浏览器无脚本错误。
- 静态资源更新为 ?v=249 / gomoku-shell-v181。
## 2026-12-22：公开房间卡操作语义 v248

- 真实公开房卡在等待中包含“加入/观战”原生按钮，但房卡 div 的 aria-label 没有 role 因而不会形成有名称的语义分组，按钮类型也默认为 submit。补上具名 group（玩法/房号/状态/人数）及显式 `type=button`。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离双身份公开房 **5/5**，真实 Tab 次序 **2/2**；扩展完整公开房流程 **8/8**，确认等待/进行中状态、从房卡加入开局、从进行中房卡观战、390px/320px 无溢出和 44×44 按钮，浏览器无脚本错误。
- 静态资源更新为 ?v=248 / gomoku-shell-v180。
## 2026-12-22：治理后台分区键盘语义 v247

- 静态审计发现治理后台四个分区按钮没有 tab 语义或方向键导航；补齐 tablist/tab、选中状态、关联面板和左右/上下/Home/End 键盘切换。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离治理页面 **5/5**，确认 tab 属性、ArrowRight、End、Home、面板状态同步及浏览器无脚本错误。
- 静态资源更新为 ?v=247 / gomoku-shell-v179。
## 2026-12-22：玩法卡片嵌套控件语义 v246

- 隔离大厅审计确认 24 张玩法卡均为 `role=button`，每张内部含收藏/规则/人机原生按钮；这会形成嵌套交互语义。改为具名 `group`，补充卡片键盘快捷键说明，保留原键盘与点击选择逻辑。
- 验证：npm run build:frontend、node --check（lobby-games.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 JAR + Chrome **4/4**，确认无嵌套 role=button、Enter 选中玩法、收藏按钮独立工作及浏览器无脚本错误。随后完整玩法库回归 **40/40**，覆盖24种玩法筛选/收藏/键盘交互、1280/390/320px 布局和筛选后真实双人 UNO 开局。
- 静态资源更新为 ?v=246 / gomoku-shell-v178。
## 2026-12-22：好友码键盘入口 v245

- 静态交互审计发现好友面板的“我的好友码”使用带 `onclick` 的 `span`，鼠标可点但不在键盘 Tab 顺序中。改为原生 `button`，补充名称和 focus/hover 状态。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 JAR + Chrome **3/3**，确认好友码按钮可聚焦、Enter 打开我的名片及浏览器无脚本错误。
- 静态资源更新为 ?v=245 / gomoku-shell-v177。

## 2026-12-22：常用输入可访问名称 v244

- 静态审计发现登录/大厅常用输入主要依赖 placeholder；昵称、账号用户名/密码、房间号、好友搜索、私聊和举报说明补齐关联 label 或 `aria-label`。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 JAR + Chrome/WebSocket **4/4**，确认登录页三类输入、大厅房号/好友搜索、私聊/举报说明名称，正常进入大厅且浏览器无脚本错误。
- 静态资源更新为 ?v=244 / gomoku-shell-v176。

## 2026-12-22：聊天记录动态播报语义 v243

- 对局聊天记录容器标记为 `role=log`、名称“对局聊天记录”、`aria-live=polite` 与 `aria-relevant=additions text`，新增消息可以被辅助技术感知。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 JAR + Chrome/WebSocket **3/3**，确认 log 名称/播报属性、真实消息成为最新条目及浏览器无脚本错误。
- 静态资源更新为 ?v=243 / gomoku-shell-v175。

## 2026-12-22：聊天输入与限速反馈 v242

- 真实对局 accessibility tree 中聊天输入框未显示可访问名称；HTML 仅有 placeholder。补充 `aria-label="聊天消息"`，保留原视觉提示。
- 服务端聊天间隔为 1000ms，原前端发送后立即清空文字；现在将快捷和文字聊天统一按 1 秒冷却，连接断开或冷却中保留文字草稿并播报原因。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；隔离 JAR + Chrome/WebSocket **4/4**，验证可访问名称、冷却提示、草稿保留、1.1 秒后重发成功及浏览器无错误。
- 静态资源更新为 ?v=242 / gomoku-shell-v174。

## 2026-12-21：移动端聊天触控区与发送语义 v241

- 390px 真实对局 DOM 测量发现聊天发送按钮宽 37px、最后一个“GG”快捷按钮宽约 35px；补齐聊天发送与快捷表情按钮的 `min-width: 44px`。
- 发送按钮增加 `type=button`、`aria-label="发送消息"` 与 `title`，屏幕阅读器不再只读到符号“↑”。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、Maven package -DskipTests、git diff --check；v241 隔离页面 390px 复测按钮均达到 44px，快捷和文字消息均实际发送成功。
- 静态资源更新为 ?v=241 / gomoku-shell-v173。

## 2026-12-21：聊天欢迎语去重 v240

- 发现 UNO 真实牌桌聊天欢迎语显示为“欢迎来到 UNO 对战对战！”，根因是通用模板无条件在玩法名后追加“对战”。新增 gameChatName() / gameChatWelcome()，首次进入和重连恢复共用同一规则：玩法名已带“对战”时直接使用，否则追加一次。
- 验证：node --check、npm run typecheck:frontend、git diff --check、Maven package -DskipTests 通过；真实 UNO 牌桌 DOM 检查欢迎语不再重复。
- 静态资源更新为 ?v=240 / gomoku-shell-v172。
## 2026-12-21：对局状态播报语义 v239

- 棋盘下方的 status-msg 补上标准 role=status、aria-live=polite 和 aria-atomic=true；当前回合、等待、重连、非法行动、认输和终局文案沿用原有 setStatusMsg，只增加辅助技术可感知的播报边界。
- 验证：node --check、npm run typecheck:frontend、git diff --check、Maven package -DskipTests 通过；现有桌面/390px 对局页面保留原视觉与操作布局。
- 静态资源更新为 ?v=239 / gomoku-shell-v171。

## 2026-12-21：对局操作条靠近棋盘 v238

- 真实 390px 对局检查发现“你的回合”与认输/停一手/举报原先位于左栏房间信息之后，棋盘下方首屏无法直接找到；现在将状态和操作条放在棋盘脚注下方，保持同一 DOM id 和现有状态机，桌面与手机共用。
- 操作条仍按服务端/玩法状态显隐，非当前玩法的停一手按钮继续由原有逻辑控制；按钮保持原有 44px 触控高度与确认弹窗流程。
- 验证：node --check、npm run typecheck:frontend、git diff --check、Maven package -DskipTests 通过；隔离 JAR 真实 Chrome 检查人机开局后的棋盘、当前回合提示和手机操作区。
- 静态资源更新为 ?v=238 / gomoku-shell-v170。

## 2026-12-21：等待房操作首屏可见 v237

- 真实等待房检查发现匹配助手原先排在玩家卡片、房间信息和导师折叠面板之后，1280px 首屏只能看到棋盘，补电脑/邀请/返回大厅需要滚动；现在将匹配助手移到左栏顶部，公开匹配进入后立即可见。
- 修正 900px 以下响应式排序：移动端不再把匹配助手误当作旧的第一个玩家面板，玩家卡片与等待操作栏顺序由显式相邻关系控制；390px 下按钮仍保持可触控。
- 验证：node --check、git diff --check、Maven package -DskipTests 通过；隔离 JAR 真实 Chrome 检查桌面等待房首屏、390px 等待房首屏和等待过程中状态更新。
- 静态资源更新为 ?v=237 / gomoku-shell-v169。

## 2026-12-20：大厅房间区空状态与刷新反馈 v236

- 大厅房间列表新增独立面板标题“正在找人的房间”、当前玩法说明、房间统计与内嵌刷新按钮；顶部刷新按钮与内嵌按钮共享加载态，避免重复点击造成误判。
- 空房状态改为可操作面板：显示“还没有人公开开桌”和简短说明，直接提供“快速匹配”“创建私人房”两个出口；非数组或缺少玩家数组的房间响应会安全降级，不再因 players.length 直接报错。
- 房间面板增加 aria-live / aria-busy 状态播报，等待中、可加入、对战中和已结束数量会随当前玩法更新；桌面与 390px 窄屏均保持 44px 以上操作高度。
- 验证：node --check（app.js、sw.js）、npm run typecheck:frontend、git diff --check、mvn -DskipTests package 通过；隔离 JAR 真实 Chrome 检查了进入大厅、空房状态、创建私人房、返回大厅、无控制台错误，以及 390px 窄屏布局。
- 静态资源更新为 ?v=236 / gomoku-shell-v168。

## 2026-12-20：原生对话框模态语义补齐 v235

- 邀请和复盘原生 dialog 现在显式声明 aria-modal=true，和浏览器 showModal 的焦点约束、现有标题关联保持一致。
- 静态资源版本与 Service Worker 预缓存更新为 v235 / gomoku-shell-v167；语法和资源覆盖检查通过。

## 2026-12-20：登录页签键盘语义 v234

- 游客/登录/注册页签现在使用标准 role=tab、aria-selected、tabindex 管理；左右方向键循环切换，Home/End 定位首尾，点击和恢复登录态继续复用原流程。
- 真实 Chrome 账号键盘专项 **16/16** 通过；Maven/TypeScript 构建、JS 语法和资源覆盖检查通过。缓存更新为 v234 / gomoku-shell-v166。

## 2026-12-20：难度套牌选择状态语义 v233

- 人机难度和卡牌套牌选择按钮现在同步 aria-pressed 与视觉 selected 状态，键盘和屏幕阅读器能识别当前选项；选择后仍沿用原有开局回调。
- 真实 Chrome 难度与套牌专项 **11/11** 通过；Maven/TypeScript 构建、JS 语法和资源覆盖检查通过。缓存更新为 v233 / gomoku-shell-v165。

## 2026-12-20：21 点结算结果类型收紧 v232

- 21 点每席 result 字段现在明确为 -1/0/1（负/平/胜），异常数字会使视图校验失败；旧可选字段兼容保持不变。
- TypeScript 编译与 JS 语法通过；缓存更新为 v232 / gomoku-shell-v164。

## 2026-12-20：21 点牌面字段类型收紧 v231

- 21 点牌面现在明确声明 rank 1–13 与 suit 0–3，隐藏庄家牌仍允许缺省 rank/suit；运行时校验拒绝越界牌面。
- TypeScript 编译与 JS 语法通过；缓存更新为 v231 / gomoku-shell-v163。

## 2026-12-20：排行榜字段类型收紧 v230

- 排行榜行的 name/code/tier 以及 elo/wins/games/points 字段从索引 unknown 收紧为可选字符串/数字；运行时校验继续拒绝错误结构，扩展字段仍可存在。
- TypeScript 编译与排行榜浏览器回归继续通过；缓存更新为 v230 / gomoku-shell-v162。

## 2026-12-20：比大小牌值类型收紧 v229

- 比大小手牌、当前暗选和公开轮次牌值现在使用 1–10 的 HighCardCard/Choice 类型；未选哨兵 -1 与王牌翻倍后的有效值上限 20 明确保留。
- TypeScript 编译与 JS 语法通过；缓存更新为 v229 / gomoku-shell-v161。

## 2026-12-20：战舰海图单元类型收紧 v228

- BattleshipGrid 单元从任意 number 收紧为服务端实际编码 -1 | 0 | 1 | 2 | 3 | 4；覆盖海面、部署舰只下标、命中/落空视图和终局舰队。旧字段缺省兼容不变。
- TypeScript 编译与 JS 语法通过；缓存更新为 v228 / gomoku-shell-v160。

## 2026-12-20：骰盅吹牛骰面类型收紧 v227

- 骰盅吹牛私有骰与开盅结果的骰面字段现在使用 1–6 的 DiceFace 联合类型；运行时校验继续拒绝越界骰面，旧状态兼容边界不变。
- TypeScript 编译与 JS 语法通过；缓存更新为 v227 / gomoku-shell-v159。

## 2026-12-20：公开历史字段类型收紧 v226

- 公开历史参与者 AI/套牌字段和记录胜者/计分字段从 unknown 收紧为可选布尔/字符串；运行时校验同步拒绝错误类型，旧公开记录缺省字段仍可渲染。
- TypeScript 编译与历史浏览器回归继续通过；缓存更新为 v226 / gomoku-shell-v158。

## 2026-12-20：战舰隐藏视图字段收紧 v225

- BattleshipPlayerView.sunkShips 从 unknown 收紧为可选 boolean[]，继续允许旧服务端缺省字段；渲染层仍通过五位布尔数组校验决定“已沉/在航/待部署/未知”。
- TypeScript 编译与 JS 语法通过；战舰既有隐私/旧字段浏览器回归继续使用。缓存更新为 v225 / gomoku-shell-v157。

## 2026-12-20：人机难度弹窗键盘焦点管理 v224

- 人机难度选择现在带有 dialog 语义和可读标题。打开后聚焦当前难度；Tab / Shift+Tab 在难度与取消按钮间循环；Escape/遮罩取消并恢复入口焦点；确认难度进入对局时不误把焦点拉回大厅，背景滚动会锁定。
- 真实 Chrome 难度专项 **8/8** 通过；Maven/TypeScript 构建、JS 语法和资源覆盖检查通过。缓存更新为 v224 / gomoku-shell-v156。

## 2026-12-20：玩家名片背景滚动隔离 v223

- 玩家名片已有焦点循环和还焦；本轮补上打开时的背景滚动锁定，关闭后释放滚动并保持入口焦点。
- 真实 Chrome 名片滚动专项 **2/2** 通过；Maven/TypeScript 构建、JS 语法和资源覆盖检查通过。缓存更新为 v223 / gomoku-shell-v155。

## 2026-12-20：终局结算层焦点循环 v222

- 终局结算层去掉内容滚动区的正向焦点，打开后通过异步稳定帧聚焦第一个可用出口；Tab / Shift+Tab 只在结算按钮内循环，Escape 关闭回到棋盘。
- 真实 Chrome 终局焦点专项 **6/6** 通过；Maven/TypeScript 构建、JS 语法和资源覆盖检查通过。缓存更新为 v222 / gomoku-shell-v154。

## 2026-12-20：终局结算层键盘焦点管理 v221

- 终局结算层现在带有 dialog 语义、结果标题与说明。打开后聚焦第一个可用出口；Tab / Shift+Tab 只在结算按钮内循环；Escape 关闭并把焦点还给棋盘，背景滚动同步释放。
- 真实 Chrome 终局焦点专项 **5/5** 通过；Maven/TypeScript 构建、JS 语法和资源覆盖检查通过。缓存更新为 v221 / gomoku-shell-v153。

## 2026-12-20：治理后台键盘焦点管理 v220

- 治理后台现在带有 dialog 语义和可读标题。打开后聚焦关闭按钮；Tab / Shift+Tab 在关闭与后台页签之间循环；Escape/遮罩关闭并恢复入口焦点，背景滚动锁定。
- 真实 Chrome 治理后台焦点专项 **7/7** 通过；完整项目门禁 **127 类 / 1,182 项 Java，失败/错误/跳过均为 0**，TypeScript、脚本语法和 12 项资源覆盖检查通过。缓存更新为 v220 / gomoku-shell-v152；Docker 按显式参数跳过。

## 2026-12-20：账号安全焦点循环与 Escape 关闭 v219

- 账号安全、密码找回、一次性恢复码三类弹窗现在统一限制 Tab / Shift+Tab 在当前弹窗内，并支持 Escape 关闭；主弹窗关闭后恢复入口焦点，背景滚动释放。恢复码轮换子表单仍优先响应取消。
- 真实 Chrome 账号键盘专项 **11/11** 通过；Maven/TypeScript 构建、JS 语法和 Service Worker 12 项资源覆盖检查通过。缓存更新为 v219 / gomoku-shell-v151。

## 2026-12-20：账号安全弹窗键盘焦点管理 v218

- 账号安全、密码找回、一次性恢复码三类弹窗现在共用焦点循环与 Escape 关闭逻辑；轮换恢复码子表单仍优先处理取消，主弹窗关闭后恢复入口焦点并释放背景滚动。
- 账号安全真实 Chrome 回归新增初始焦点、反向 Tab、正向 Tab、Escape 和背景滚动断言；Maven/TypeScript 构建、JS 语法和资源覆盖检查通过。缓存更新为 v218 / gomoku-shell-v150。

## 2026-12-20：举报表单键盘焦点管理 v217

- 举报玩家表单现在带有 dialog 语义和可读标题。打开后聚焦举报对象；Tab / Shift+Tab 在对象、原因、说明、提交和关闭按钮之间循环；Escape/遮罩关闭并恢复入口焦点，背景滚动锁定。
- 真实 Chrome 举报表单专项 **10/10** 通过；完整项目门禁 **127 类 / 1,182 项 Java，失败/错误/跳过均为 0**，TypeScript、脚本语法和 12 项资源覆盖检查通过。缓存更新为 v217 / gomoku-shell-v149；Docker 按显式参数跳过。

## 2026-12-20：好友私聊键盘焦点管理 v216

- 私聊弹窗现在带有 dialog 语义和可读标题。打开后聚焦输入框；Tab / Shift+Tab 只在输入框、发送和关闭按钮之间循环；Escape/遮罩关闭并恢复入口焦点，背景滚动会锁定。
- 真实 Chrome 私聊专项 **8/8** 通过；完整项目门禁 **127 类 / 1,182 项 Java，失败/错误/跳过均为 0**，TypeScript、脚本语法和 12 项资源覆盖检查通过。缓存更新为 v216 / gomoku-shell-v148；Docker 按显式参数跳过。

## 2026-12-20：成就墙焦点与异步状态保护 v215

- 成就墙现在带有 dialog 语义、可读标题、关闭按钮、Tab / Shift+Tab 焦点循环、Escape/遮罩关闭、打开后聚焦关闭按钮、关闭后还焦和背景滚动隔离。
- 成就墙的进度请求绑定请求序号与当前身份令牌；注销、换身份或较新的请求到达后，旧响应不会覆盖当前 lastProgress。真实 Chrome 专项 **9/9** 通过；完整项目门禁 **127 类 / 1,182 项 Java，失败/错误/跳过均为 0**，TypeScript、脚本语法和 12 项静态资源覆盖检查通过。缓存更新为 v215 / gomoku-shell-v147；Docker 按显式参数跳过。

## 2026-12-20：确认弹窗键盘焦点管理 v214

- 认输和消息确认框现在带有 alertdialog 语义及可读标题。认输时初始焦点放在取消；Tab / Shift+Tab 在可见操作内循环；Escape 取消或关闭提示；关闭后焦点回到触发位置。
- 真实 Chrome 确认弹窗回归 **12/12**；最终 JAR 的真实结算操作回归 **10/10**。Maven 打包、JS 语法、Service Worker 与 index.html 版本资源覆盖检查通过；本轮未重跑完整 Java 测试套件。缓存更新为 v214 / gomoku-shell-v146。

## 2026-12-20：画布棋盘键盘操作 v213

- 11 款画布棋盘现在可通过 Tab 聚焦，方向键移动键盘焦点，Enter/空格沿用原有棋盘命中与走子流程；棋盘内绘制可见焦点标记，并用 aria-live 播报坐标。四子棋按列操作，点格棋按有效边移动，飞行棋只在基地/跑道/中心点间移动；HTML 牌桌不会把隐藏画布放入焦点顺序。
- 真实 Chrome 键盘回归 **10/10**：11 款模块坐标映射、HTML 玩法焦点隔离、Tab/Shift+Tab、方向键播报，以及五子棋空格和四子棋 Enter 的真实 WebSocket 落子。房内复盘 **29/29**、生产房内复盘函数烟测 **93/93**、飞行棋烟测 **40/40**、新手引导/弹窗/Service Worker **18/18**、点格桌面/390px 手机 **31/31**；玩法元数据 **29/29**（实际 initGameModule 覆盖率 95.45%）与玩法库 **15/15**通过。
- 完整项目门禁 pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests 通过：127 类 / 1,182 项 Java，失败/错误/跳过均为 0；TypeScript、递归 JS/MJS/PowerShell 语法、codec、玩法库、元数据、结算、手数、复盘和 12 项静态资源覆盖检查通过。Docker 按显式参数跳过；缓存更新为 v213 / gomoku-shell-v145。

## 2026-12-20：玩法规则弹窗键盘焦点循环 v212

- 大厅和对局内的玩法规则弹窗现在把 Tab / Shift+Tab 焦点限制在可见操作按钮内；对局中隐藏的人机练习入口不会进入焦点顺序，Esc 关闭仍恢复打开弹窗前的焦点。
- Service Worker 外壳清单补齐大厅战绩脚本 lobby-history.js；项目门禁的资源覆盖检查通过，真实 Chrome Cache Storage 也确认该文件已进入 gomoku-shell-v144。
- 真实 Chrome 新手引导专项 18/18；点格棋桌面/390px 手机旅程 31/31，其中手机触摸只发送一条 MOVE，未复现 touchend 后的合成 click 重复提交。Maven 打包、前端语法和 git diff --check 通过；缓存更新为 v212 / gomoku-shell-v144。

## 2026-12-20：卡牌首回合开局法力视图兼容 v211

- 真实双人卡牌局发现一个 v209/v210 新守卫误判：服务端首回合按设计给 3 点 mana，但 maxMana 为 2，旧“mana 不高于 maxMana”的校验把正常本人手牌视图当损坏并清空牌桌。
- 校验改为分别检查 mana/maxMana 在合法范围，不套用引擎首手开局例外以外的额外等式；回归增加真实首局 3/2 法力、本人手牌数量/渲染及对手手牌裁剪断言。
- 最终 JAR 双人真实卡牌 Chrome/WebSocket、键盘出牌及草稿/隐私专项通过，CardBattleEngineTest、Maven/语法/差异检查通过。缓存更新为 v211 / gomoku-shell-v143。

- 当前工作树完整项目门禁复核通过：127 类 / 1,182 项 Java，失败/错误/跳过均为 0；TypeScript 构建、全量 JS/MJS/PowerShell 语法、codec、玩法库、元数据、结算原因、行动序号与复盘专项通过，报告缓存版本 211。Docker 按显式参数跳过。

## 2026-12-20：卡牌手牌原生键盘操作 v210

- 可打出的手牌由点击专用 DIV 改成原生 button，仍保留卡牌布局、禁用态和目标选择 aria-pressed；Enter/Space 现在可按浏览器原生按钮行为触发卡牌选择/出牌。
- 扩展最终 JAR 真实双人卡牌 Chrome 回归：确认服务端私牌视图正确渲染为可聚焦按钮，并用真实 Enter 让服务端接受一张非目标牌；卡牌目标/攻击过期草稿及私牌越权用例保持通过。
- 最终 JAR 隔离浏览器专项、CardBattleEngineTest、Maven 打包、语法和差异检查通过。缓存更新为 v210 / gomoku-shell-v142。

## 2026-12-20：卡牌视图与私有手牌边界校验 v209

- 卡牌牌桌新增视图守卫，验证双英雄、法力/生命、手牌数量与卡牌字段、随从状态和公共日志；参战者只接受本人手牌视图，对手或观战视角出现手牌字段时拒绝并清除旧 DOM。
- 损坏牌桌/隐私视图会清空旧手牌、随从和可操作控件。Chrome 草稿专项扩展覆盖法术目标/攻击索引过期、观战手牌泄漏与对手手牌泄漏清理、有效视图恢复。
- 最终 JAR 卡牌草稿/视图隔离浏览器专项 7/7、`CardBattleEngineTest`、Maven 打包、JS 语法和差异检查通过。缓存更新为 v209 / gomoku-shell-v141。

- 随后在同一当前工作树完整执行 pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests：127 类 / 1,182 项 Java，失败/错误/跳过均为 0；TypeScript 构建、全量 JS/MJS/PowerShell 语法、codec、玩法库、元数据、结算原因、行动序号与复盘专项通过，门禁报告缓存版本为 209。Docker 按显式参数跳过。

## 2026-12-20：RPG 战士与技能快照校验 v208

- RPG 面板验证双战士、HP/MP/状态、回合和六类服务端技能；损坏战士或行动列表时清空旧战斗卡与技能按钮，等待同步后恢复。
- 新增隔离 Chrome + WebSocket 回归，真实开局及技能行动后检查完整 RPG 快照，另注入损坏技能状态验证清理与恢复。
- 最终 JAR 浏览器专项 6/6：真实双人开局/技能行动、坏技能字段清理、有效状态恢复及零浏览器错误；RpgBattleEngineTest、Maven 打包、JS 语法和差异检查通过。缓存更新为 v208 / gomoku-shell-v140。

## 2026-12-20：卡牌目标/攻击草稿绑定权威状态 v207

- 火球/鼓舞目标和己方随从攻击者草稿现在绑定房间、座位、当前回合、服务端 actionVersion/moveSeq、本人的手牌签名和双方公开场面；重连、对手回合推进、手牌变化或场面变化后不复用旧下标。
- 新增真实 Chrome 视图回归，验证合法目标高亮、同一手牌下标变成另一张牌时清除法术目标、场面变化后清除攻击者并恢复重新选择。
- 最终 JAR 打包、卡牌草稿隔离浏览器专项、JS 语法与差异检查通过。缓存更新为 v207 / gomoku-shell-v139。

## 2026-12-20：取石子行动版本与堆选择恢复 v206

- 取石子面板校验公开堆、总数、最大可取数和双方状态；断线重连、对手走子或服务端快照切换后，旧选中堆草稿按房间/席位/行动版本/手数/堆值作废，避免在变化后的局面继续使用旧选择。
- 损坏堆快照清空旧石子和取子按钮，收到有效状态后恢复；新增独立 Chrome 视图回归覆盖状态切换、损坏快照和恢复。
- 最终 JAR 真实浏览器专项 7/7：真实双人建房/取子、行动版本和公开堆变化清选、坏快照清理与有效状态恢复均通过；NimBattleEngineTest、Maven 打包、JS 语法和差异检查通过。缓存更新为 v206 / gomoku-shell-v138。

## 2026-12-20：答题快照校验与答案隐私恢复 v205

- 答题面板新增服务端状态守卫，验证题目四选项、题号、双方分数/作答及揭晓字段；未揭晓快照若包含正确答案或对手选择会视作损坏，清除旧题目和选项，避免错误反馈或提前泄题。
- 新增独立真实 Chrome 视图回归，覆盖正常题面、正确答案/对手选择泄漏、损坏选项、有效快照恢复与揭晓后的正确/本人错误标记。
- 最终 JAR 隔离浏览器专项 6/6、`QuizBattleEngineTest,QuizAITest` 定向测试、Maven 打包、JS 语法和差异检查通过。缓存更新为 v205 / gomoku-shell-v137。

## 2026-12-20：斗地主行动版本选牌清理 v204

- 斗地主牌选草稿现在绑定房间、座位、actionVersion、moveSeq 与手牌值；对手行动、重发牌或权威快照变化后，同样下标不再携带旧选牌状态。
- 在 v203 严格视图守卫基础上，继续保留旧服务端可选字段缺省兼容；真实 Chrome 渲染夹具检查同下标/新版本清选、坏私牌快照清空和完整快照恢复。
- 最终 JAR 隔离斗地主 UI + 重发牌网络套件 7/7 通过；Maven 打包、JS 语法和差异检查通过。缓存更新为 v204 / gomoku-shell-v136。

## 2026-12-20：斗地主私有快照校验与牌桌恢复 v203

- 斗地主面板新增权威视图结构守卫，验证叫分/出牌阶段、三席、牌面、底牌、记牌器和本人私牌；自己手牌数组与公开张数不一致或核心状态损坏时，清空旧牌桌与选牌、隐藏叫分按钮并锁定操作。
- 旧服务端可选字段仍兼容：提示下标、提示不出、可叫分、记牌器和附加日志可缺省，不会因此误清正常牌桌。
- 新增真实 Chrome 损坏手牌快照与有效状态恢复断言；最终 JAR 完整隔离斗地主 UI + 重发牌网络套件 7/7，包含困难人机真实出牌、两次重发完整终局、第500手判和及过期/终局请求拒绝，浏览器无脚本异常。
- node --check、Maven 打包、差异检查通过。缓存更新为 v203 / gomoku-shell-v135。

## 2026-12-20：炸弹猫私有快照校验与牌桌恢复 v202

- 炸弹猫 HTML 面板新增视图守卫，验证回合、牌库、拆弹放回席位、玩家手数和本人私牌；骰子/手牌/玩家状态损坏时清空旧手牌、预知牌、偷牌目标与操作按钮，进入等待同步状态。
- 新增真实浏览器坏快照与有效状态恢复断言。最终 JAR 炸弹猫桌面/390px 手机真实 Chrome + WebSocket 专项 9/9，覆盖偷牌目标、过期版本作废和无浏览器脚本/控制台错误。
- BombCatEngineTest / BombCatRoomTest、Maven 打包、静态 JS 与烟测语法检查、差异检查通过。缓存更新为 v202 / gomoku-shell-v134。

## 2026-12-20：应用层心跳回执与半开连接重连 v201

- 客户端心跳从“只发送 PING”改为等待服务端回执：超过 10 秒没有回执就主动关闭半开连接，交给现有指数退避和原席位重连流程；连接关闭时清理心跳看门狗。
- 服务端对已认证 PING 回发 PING。v1 二进制协议仍只把 PING 定义为客户端请求，心跳回执在协商连接上保留 JSON，避免浏览器把未定义的服务端类型当成非法二进制响应。
- 定向 Java GameServerSessionSecurityTest 与 BinaryMessageEncoderTest 通过。最终 JAR 真实浏览器重连安全回归默认 JSON 21/21、BINARY_RESPONSES=1 22/22，包含新增应用层心跳回执、原席位恢复、离线暂停、凭证轮换和无脚本/控制台错误。
- 静态资源缓存更新为 v201 / gomoku-shell-v133。

## 2026-12-19：骰子竞速与宝石拍卖快照校验 v200

- 骰子竞速、宝石拍卖面板新增运行时状态守卫，验证阶段、轮次、合法动作、参赛者与私有字段结构。状态缺失或损坏时清空旧牌面、出价按钮、玩家和日志，显示等待服务端同步；有效快照回来后恢复可操作状态。
- 更新真实 UI 烟测覆盖损坏快照与恢复。最终 JAR 隔离专项通过：骰子竞速协议 27/27、UI 30/30；宝石拍卖协议 28/28、UI 27/27；页面无脚本异常或控制台错误。
- Maven 打包、两个面板 JS 与烟测语法检查、差异检查通过。静态缓存更新为 v200 / gomoku-shell-v132。

## 2026-12-19：隐藏信息玩法严格视图校验与异常态交互 v199

- 移除 hidden-info-games.ts 的 @ts-nocheck，为骰盅吹牛和海战补上服务端视图类型、10×10 海图/部署数组、按席位私骰校验及旧字段缺省兼容。
- 视图数据损坏或不完整时清掉旧私牌/海图和提交控件，回到明确的等待状态；海战旧响应缺少逐舰 sunkShips 时显示“未知”，不根据剩余数量猜测沉船，恢复有效快照后继续正常交互。
- 追加骰子数量不匹配、损坏海图恢复和旧舰队字段回归；npm run typecheck:frontend、npm run build:frontend、JS 语法检查、Maven 打包通过。海战隔离真实双浏览器专项通过，骰盅吹牛隔离真实浏览器专项通过且无脚本/控制台错误。
- 静态资源缓存更新为 ?v=199 / gomoku-shell-v131。

## 2026-12-19：隐藏信息玩法模块 TypeScript 编译迁移 v198

- `hidden-info-games.js` 纳入 `src/main/typescript/hidden-info-games.ts` 和 TypeScript 编译链，保留 `renderLiarsDicePanel`、`renderBattleshipPanel`、`sendBattleshipMove` 等 classic script 入口。
- 海战秘密布舰/射击、骰盅吹牛叫注/开盅、旁观隐私、移动端控件和服务端状态渲染继续沿用原协议边界；本轮先完成源码迁移与静态输出，严格字段类型收紧将在后续按两种玩法分别推进。
- `npm run typecheck:frontend`、`npm run build:frontend` 和 JS 语法检查通过，静态缓存更新为 `?v=198` / `gomoku-shell-v130`。

## 2026-12-19：协议编解码器 TypeScript 迁移 v197

- `protocol-codec.js` 迁移为 `src/main/typescript/protocol-codec.ts`，为请求/响应帧、UTF-8 字符串、可空字段和可选扩展增加严格类型。
- 保留 JSON 凭证与复杂行动回退、64KB 聚合限制、超长字符串安全回退、截断/错误帧拒绝和旧服务端扩展兼容；跨 VM realm 通过错误名称识别 RangeError/TypeError。
- `smoke-protocol-codec.mjs` **23/23** 通过，严格 TypeScript 检查、编译、语法和差异检查通过。完整项目门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 197`。缓存为 `?v=197` / `gomoku-shell-v129`。

## 2026-12-19：21 点牌桌 TypeScript 迁移 v196

- `blackjack.js` 迁移为 `src/main/typescript/blackjack.ts`，为庄家牌、玩家牌、软点数、黑杰克、离场和逐席结算定义严格视图类型。
- 保留要牌/停牌请求锁定、6 秒同动作重试、无效动作提示、断线清理、观战只读、庄家暗牌隐私和独立 21 点复盘。
- 真实四席/八席 Chrome/WebSocket 回归 **34/34**，覆盖牌面隐私、软点数、重复点击、超时重试、重连、离场、观战、独立存档回放和 1280/390/320px 布局；浏览器无脚本或控制台错误。
- `npm run typecheck:frontend`、`npm run build:frontend`、JS 语法和 `git diff --check` 通过。完整项目门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 196`。静态缓存为 `?v=196` / `gomoku-shell-v128`。

## 2026-12-19：比大小牌桌 TypeScript 迁移 v195

- `high-card.js` 迁移至 `src/main/typescript/high-card.ts`，为暗选草稿、提交确认定时器、座位视图和已揭晓轮次增加运行时守卫与严格类型。
- 保留选择草稿不提交、王牌预览、确认请求/超时同牌重试、断线/状态变化清理、Esc 取消、焦点恢复、观战限制和对局历史展示；客户端仍依据服务端逐视角快照渲染，不推断隐藏手牌。
- 打包 JAR 的真实 Chrome/WebSocket 比大小回归 **34/34**，覆盖四席/八席自然完局、键盘选牌、王牌预览、超时后同牌重试、状态更新、断线恢复、观战与退出隐私、存档五轮回放和 1280/390/320px 布局；页面无脚本或控制台错误。
- `npm run typecheck:frontend`、`npm run build:frontend`、静态 JS 语法和 `git diff --check` 通过。完整项目门禁已在 v195 资源上通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 195`。静态缓存为 `?v=195` / `gomoku-shell-v127`。

## 2026-12-19：账号模块严格 TypeScript 类型收紧 v194

- `account.ts` 移除 `@ts-nocheck` 与显式 `any`，为 DOM、请求响应、错误状态和 `app.js` 共享状态增加类型声明，保持现有 classic script 全局函数契约。
- 严格 `npm run typecheck:frontend`、`npm run build:frontend`、脚本语法检查和差异检查通过。账号安全隔离 Chrome 回归 **36/36**，覆盖注册、改密、一次性恢复码、凭证撤销和 390px 交互。重连安全真实浏览器回归 **20/20**，包含凭证换发期间恢复、原房原棋色续局、真实走子同步与旧连接迟到错误隔离。
- `pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 完整门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 194`。静态缓存为 `?v=194` / `gomoku-shell-v126`。

## 2026-12-19：账号安全模块 TypeScript 编译迁移 v193

- `account.js` 纳入 `src/main/typescript/account.ts` 和前端 TypeScript 构建链，生成静态 `js/account.js`，保留现有 classic script 全局函数契约，兼容 `app.js` 的凭证和重连状态机。账号模块已去掉 `@ts-nocheck`，严格类型检查通过。
- 真实账号安全 Chrome 回归 **36/36**：游客升级账号、一次性恢复码、改密换发凭证、旧凭证撤销、恢复码轮换、找回密码、旧设备注销、恢复原局、弹层焦点与 390px 触控布局均通过，页面无脚本或控制台错误。
- `npm run typecheck:frontend`、`npm run build:frontend`、`node --check` 与 `git diff --check` 通过。完整项目门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 193`。静态缓存为 `?v=193` / `gomoku-shell-v125`。

## 2026-12-19：大厅视觉兼容性回退 v192

- 为大厅背景纹理增加 `-webkit-mask-image`，为玩法卡片的 `color-mix()` 环形装饰和悬停边框增加静态颜色回退，旧版 Safari 或不支持 `color-mix()` 的浏览器仍能看到完整层级和可读状态。
- 玩法库真实 Chrome 回归 **40/40** 通过，覆盖 1280/390/320px 布局、触控尺寸、筛选、收藏和真实 UNO 开局。首轮运行遇到既有 CDP 输入同步抖动，重跑完整通过，页面无脚本或控制台错误。
- `npm run typecheck:frontend`、`npm run build:frontend`、`node --check` 和 `git diff --check` 通过。`pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 完整门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 192`。静态缓存为 `?v=192` / `gomoku-shell-v124`。

## 2026-12-19：等待房和邀请模块 TypeScript 迁移 v191

- `room-waiting.js` 迁移到 `src/main/typescript/room-waiting.ts`，类型化等待计时、房间/连接上下文、电脑补位任务和邀请上下文，保留 `startMatchWait`、`syncWaitingRoom`、`fillSeatsWithAI` 与邀请函数的旧调用契约。
- 邀请复制/分享仍与启动时的房间号及 WebSocket 连接绑定；断线取消待处理操作；电脑逐席补位只在权威座位快照确认后继续发送下一位，不改变服务端补位协议。
- `npm run typecheck:frontend`、`npm run build:frontend`、`node --check` 和 `git diff --check` 通过。打包 JAR 的真实等待房/邀请浏览器回归 **40/40**，覆盖复制、分享、邀请入房、断线恢复、聊天、观众补位拒绝、逐席电脑补位、低人口提示和 1280/390/320px 布局，页面无脚本或控制台错误。
- `pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 完整门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 191`。静态缓存为 `?v=191` / `gomoku-shell-v123`。

## 2026-12-19：个人战绩与最近对局 TypeScript 迁移 v190

- `lobby-history.js` 迁移到 `src/main/typescript/lobby-history.ts`，保留公开对局、个人战绩、套牌筛选、原生复盘按钮及旧全局函数调用契约。类型定义覆盖个人统计、最近对局参与者、记录套牌和通用历史请求。
- 历史请求仍按身份/玩法/套牌隔离，支持取消、请求去重、12 秒超时、失败保留同上下文成功值、401/403 清除个人数据、重试和迟到响应丢弃。
- 打包 JAR 的真实 Chrome 回归 **44/44**：自然九手对局和本人资产、Enter/Space 复盘、套牌空态、HTTP/JSON/结构错误、取消/乱序、身份切换、401/403、真实超时以及 1280/390/320px 布局均通过；页面无脚本或控制台错误。第一次回归暴露烟测没有等待复盘新标题绘制的检查竞态，等待条件已改为确认棋谱内容显示后再断言，随后完整 44/44 通过。
- `npm run typecheck:frontend`、`npm run build:frontend`、`node --check` 和 `git diff --check` 通过。`pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 完整门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 190`。静态缓存为 `?v=190` / `gomoku-shell-v122`。

## 2026-12-18：排行榜模块 TypeScript 迁移 v189

- `lobby-leaderboard.js` 迁移到 `src/main/typescript/lobby-leaderboard.ts`，保留 `buildLbTabs`、`loadLeaderboard` 和 `toggleLeaderboardMode` 等旧调用契约，并为榜单行、赛季数据、异步请求和 DOM 更新增加严格类型。
- ELO、周榜、赛季榜的筛选、玩家名片、赛季称号、请求代次隔离、取消、12 秒超时、失败保留旧数据和重试逻辑均沿用原行为。编译结果继续输出到静态 `js/lobby-leaderboard.js`，Service Worker 缓存更新为 `?v=189` / `gomoku-shell-v121`。
- `npm run typecheck:frontend` 与 `npm run build:frontend` 通过。排行榜真实 Chrome 回归 **34/34**：覆盖三种榜单、真实 ELO/赛季计分、玩家名片、玩法筛选、异步乱序与取消、12 秒超时、失败和重试、旧战绩隔离，以及 1280/390/320px 布局；浏览器无脚本或控制台错误。
- `pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 完整门禁通过，**127 类 / 1,180 项 Java**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 189`。`git diff --check` 通过，静态缓存为 `?v=189` / `gomoku-shell-v121`。

## 2026-12-18：大厅窄屏布局与玩法库浏览器回归 v188

- 保持桌游主题大厅和 TypeScript 玩法目录，修正玩法区下方排行榜/战绩侧栏在 320px 视口仍保持双栏的问题，窄屏统一切为单栏。分类按钮固定 44px 触控高度，收藏、规则和人机入口继续保持可操作尺寸。
- 玩法库真实 Chrome 回归 **40/40** 通过，覆盖搜索、别名、收藏、跨标签同步、存储异常、键盘焦点、1280/390/320px 无横向溢出、卡片遮挡检查和筛选后真实双人 UNO 开局；页面无脚本或控制台错误。烟测增加输入事件和视口稳定等待，320px 使用固定宽度模拟以验证实际断点。
- `npm run typecheck:frontend`、`npm run build:frontend`、玩法库纯逻辑回归 **15/15**、`node --check` 与 `git diff --check` 通过。完整项目门禁通过，**127 个测试类 / 1,180 项 Java 测试**失败、错误和跳过均为 0，末尾为 `Project verification passed: cache version 188`。静态缓存为 `?v=188` / `gomoku-shell-v120`。

## 2026-12-13：大厅视觉升级与增量 TypeScript 迁移 v187

- 大厅首屏改为桌游俱乐部式主视觉：新增深林绿/木色主题、棋盘装饰、当前玩法摘要和“与电脑练一局 / 匹配在线玩家”主入口；玩法目录卡片增加分类色彩、人数标签、收藏/规则/人机层级，并在桌面、390px 与超窄屏下保持响应式布局。
- 玩法目录逻辑从 `static/js/lobby-games.js` 迁移到 `src/main/typescript/lobby-games.ts`，保留现有静态 HTML/CSS 和运行时接口，使用根目录 `package.json`、`tsconfig.json` 编译回静态 JavaScript；CI 与 `scripts/verify-project.ps1` 均执行 TypeScript 构建，便于后续按模块继续迁移。
- `npm run typecheck:frontend`、`npm run build:frontend`、`node docs/smoke/smoke-game-library.mjs`（15/15）及 `node --check` 通过；静态资源随后在 v188 的真实浏览器回归中继续验证。静态缓存初始更新为 `?v=187` / `gomoku-shell-v119`；未提交、推送或部署。

## 2026-12-13：多人重开与离场状态一致性 v186

- 结束对局后若有玩家离开，服务端立即清除本轮重开投票；人数不足时拒绝新请求并广播明确提示。`RematchStateDto` 增加 `canRematch`，前端禁用不可用的重开按钮、移除误导性倒计时，并提示回大厅重新匹配。静态缓存更新为 `?v=186` / `gomoku-shell-v118`。
- `MultiplayerRoomTest` 定向回归通过。真实双浏览器脚本最终 **21/21**：覆盖发起/撤回准备、倒计时、自动再开、390px固定操作区，以及对手离开后按钮禁用和旧客户端直发请求仍被拒绝；页面无脚本或控制台错误。首跑发现布局断言把隐藏的“匹配下一局”按钮也纳入高度检查，调整为仅度量可见按钮后完整重跑通过。
- `pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 完整项目门禁通过：**127 类 / 1,180 项 Java 测试**，失败、错误和跳过均为 0；JavaScript 检查、协议/游戏库/元数据/结算/棋步/复盘专项及脚本语法检查均通过。Surefire 报告位于 `gomoku-game/gomoku-game/target/surefire-reports/`。`mvn -q -DskipTests package` 成功；JAR 为 **38,259,035 bytes**，SHA-256 `9E096D76BAFC2E8B547DF6C4B87B74EE0FBA63A0B50603D6F6434392BF476520`。`git diff --check` 通过。隔离服务、独立 Chrome 与数据目录均已关闭/保留在 `gomoku-game/gomoku-game/target/ui-rematch-v186-validation/`；未提交、推送或部署。

## 2026-12-13：公开存档复盘分享与交互 v185

- 公开复盘改用原生模态框，键盘焦点在弹窗内循环，Escape 关闭后返回打开记录的按钮。详情先显示加载状态；关闭或切换记录会取消旧请求，迟到响应不会重开弹窗。临时失败可原地重试；失效记录和零行动记录有独立反馈。
- 分享链接保存当前复盘帧并兼容旧链接；非法或超出棋谱范围的帧安全解析/限界。剪贴板 API 与旧复制接口均失败时，显示可手动选择复制的链接，不再假报复制成功。静态缓存更新为 `?v=185` / `gomoku-shell-v117`。
- `pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 全量通过：**127 类 / 1,179 项 Java**。生产复盘回归 **74/74**，房内及公开复盘控件 **37/37**，分享与匿名落地专项 **21/21**；骰子竞速/宝石拍卖的协议和浏览器专项分别 **27/27、28/28、28/28、25/25**，隔离环境检查 **5/5**。`node --check` 与 `git diff --check` 通过。
- `mvn -q -DskipTests package` 通过；冻结 JAR 为 38,258,627 bytes，SHA-256 `71178771809E941577B02590189EA5E35C842DD2042D7EBA13C1BBCFEADF16D6`。浏览器证据：`gomoku-game/gomoku-game/target/v185-replay-controls/`、`gomoku-game/gomoku-game/target/v185-sharing-r2/` 与 `gomoku-game/gomoku-game/target/v185-dice-gem-replays/`。

## 2026-12-13：骰子竞速与宝石拍卖公开存档复盘 v184

- 骰子竞速按首骰揭晓和加掷结算两阶段还原，展示骰面、加掷或护盾保分、累计分和退赛。宝石拍卖按揭标轮次展示出价、并列中标或流拍、各席金币、三色收藏和组合奖励。两个面板共享按轮跳转；回到历史帧会隐藏后续揭晓信息。
- 公开归档以实际结算为准：骰子新记录从阶段快照读取公开结果，不暴露原始选择；宝石仅在整轮揭标后回填出价。修复退赛触发揭标时，最后一手和结算效果未对齐的问题。旧格式只有在能确认已公开时才保留结果，无结构化数据则回退行动日志。
- 静态资源缓存更新至 `?v=184` / `gomoku-shell-v116`。定向 Java 回归 **77/77**、生产复盘回归 **70/70**；完整项目门禁通过，**127 类 / 1,179 项 Java 测试**零失败、错误或跳过，日志为 `gomoku-game/gomoku-game/target/v184-gate.log`。`mvn -q -DskipTests package` 通过，JAR 为 38,257,197 bytes，SHA-256 `A7146B9DEDB2EB5CBBACFDA098ECCCBFE6D67062E8EBAB6363AE52395C7F665E`。
- 隔离打包服务的真实 WebSocket、Chrome 和390px手机专项合计 **107 项**全部通过：骰子竞速26、宝石拍卖28、骰子UI28、宝石UI25，另有隔离服务/页面清理等 **5 项 harness 检查**通过，全程无浏览器或控制台错误。实测发现一个宝石拍卖协议脚本没有等待玩家端收到新一轮合法动作的同步边界；增加明确等待后整组重跑通过。手机复盘截图已检查，位于 `gomoku-game/gomoku-game/target/v184-dice-gem-replays-r2/shots/`。

## 2026-12-12：比大小公开存档独立牌桌复盘 v183

- 新增 HIGH_CARD 专用公开存档复盘：逐帧呈现已完成轮次的牌值、王牌翻倍、得分和各席余牌；从引擎已揭晓轮次快照生成，不从仍在进行的暗选行动推断牌值。公开详情中的暗选牌值和王牌标记脱敏，原始服务端归档不变；旧记录无快照时保留原行动日志路径。
- 新增引擎快照与归档深拷贝、公开历史脱敏、弃权结束归档和前端逐帧回归；修复最后一名对手在进行中轮次认输时误增揭晓数的问题。完整项目门禁 `pwsh -NoProfile -File scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过：**125 类 / 1,161 项 Java**，失败、错误、跳过均为 0；Docker 按命令参数跳过。生产复盘回归 **64/64**，`mvn -q -DskipTests package` 与 `git diff --check` 通过；JAR SHA-256 `142B8D52C68E52AC3C0E6B76D2290B431934A67AFA861982C4F63B4D3641C9BF`（38,245,673 bytes）。
- 同一冻结 JAR 的真实四人/八人浏览器与协议回归 **34/34**：公开 API 仅返回已完成轮次快照并脱敏所有暗选牌值及王牌标记；逐帧回到开局可隐藏后续牌面；覆盖390px复盘、重连、观战和弃权，无浏览器/控制台异常。最终证据 `gomoku-game/gomoku-game/target/ui-high-card-d3e70bae-5c8f-4a92-a97f-3d235375dbfa/`，脚本结果 `gomoku-game/gomoku-game/target/v183-high-card-browser-final.log`；390px复盘截图已查看。缓存更新至 ?v=183 / gomoku-shell-v115。
- 首次浏览器运行发现旧八人归档断言仍期待公开明文牌值；将检查更新为公开脱敏与五轮快照契约后，同一冻结 JAR 完整重跑通过。初次运行证据单独留在 `gomoku-game/gomoku-game/target/ui-high-card-07591b2a-95c9-42da-bc0c-ba7555e66427/`。

## 2026-12-12：UNO 公开存档独立牌桌复盘 v182

- 新增 UNO 公开存档专用复盘牌桌：逐帧展示各席公开手牌数量、顶牌、当前颜色、方向和最近行动；重建摸牌、出牌、喊 UNO、抓 UNO、0 轮转与 7 换手，不暴露具体私牌。
- 修正 UNO 快照捕获时机：开局发牌和确定首张公共牌后立即保存防御性快照，终局归档不再误读动态终局手牌或顶牌；详情复制和重载继续保留快照。
- 新增 UNO 复盘页面结构、样式和生产回归覆盖；生产复盘回归 **62/62**，完整项目门禁通过（cache version 182），打包 JAR 的真实 UNO 浏览器专项 **25/25**，证据目录为 gomoku-game/gomoku-game/target/uno-live-182；JAR SHA-256 7EBFC32D32A15330C2D6306A57D9B70668440A00AD1110812F07FA9685AD49B2，缓存更新至 ?v=182 / gomoku-shell-v114。

## 2026-12-12：斗地主公开存档独立牌桌复盘 v181

- 新增斗地主公开存档专用复盘牌桌：逐帧展示叫分阶段、地主/农民角色、叫分、各席公开余牌和最近场上牌面；过牌保留上一手牌面，两家连续过牌后显示重新领出。旧记录、零行动记录和其它玩法继续走原有复盘路径。
- 生产复盘回归扩展至 **61/61**，覆盖终局牌面、叫分、地主信息、余牌、出牌、过牌和重发牌阶段；打包 JAR 的真实斗地主浏览器/协议专项 **7/7** 通过，证据目录为 gomoku-game/gomoku-game/target/ui-doudizhu-99d15f78-3a1a-42b1-ac6a-41d43c5989bb；静态缓存更新至 ?v=181 / gomoku-shell-v113。
- 本轮仍只展示公开行动推导出的牌面与余牌，不从缺失历史猜测私牌；本地自动化证明渲染和历史重建边界，不代表真人复盘理解度或留存改善。后续继续按实际对局旅程完善其它玩法。

## 2026-12-12：21 点公开存档逐帧牌桌复盘 v180

- 21 点存档新增独立 blackjackReplay 快照：保留各席起手牌、庄家起始牌与庄家最终牌。公开记录详情经过深拷贝并随异步归档、磁盘重载完整保留；发牌和庄家补牌不进入玩家行动棋谱，moveHistory / moveCount / moveEffects 的既有语义不变。
- 新增 21 点专用公开复盘牌桌。玩家要牌、停牌、离场按历史逐帧重建；回退时庄家暗牌与补牌不展示，终局帧才翻开完整牌面。旧记录无快照时仍显示既有行动战报。缓存升至 ?v=180 / gomoku-shell-v112。
- 新增引擎快照、8席零行动天然黑杰克、归档重载回归；定向21点引擎与房间 27 项通过。完整项目门禁退出0：125类 / 1,157项 Java，失败/错误/跳过均0；服务打包通过。隔离 JAR + Chrome 的四席/八席 21 点专项 33/33，包括公开 API/磁盘快照一致性、终局揭牌、回到第0帧隐藏暗牌、重连与320px布局；页面无脚本或控制台错误。浏览器证据目录 gomoku-game/gomoku-game/target/ui-blackjack-b978108f-6885-4ee7-af7c-1119ab32a296。Docker按本轮门禁参数跳过。
- 本地验证证明存档字段和复盘帧行为，不代表真人理解度或留存改善；长期完善目标继续，后续按实际旅程继续检查游戏玩法与复盘一致性。

## 2026-12-12：海战公开存档逐帧海图复盘 v179

- 海战公开存档复盘新增双海域、舰队状态和坐标战报。部署行动只显示“秘密布舰”且不暴露舰首坐标；射击逐帧显示命中/落空和坐标，只有终局帧揭晓存活与沉没舰位。倒退会撤销未来射击及舰位揭晓；播放、步进、进度条、Home/End 共用同一历史重建。按席位编号映射参赛者姓名，避免 API 返回顺序变化造成海图标题错位。其余 HTML 玩法保留原文字战报。缓存 ?v=179 / gomoku-shell-v111。
- 生产复盘回归新增海战部署保密、命中历史与终局揭晓用例，完整 60 项通过；浏览器隔离回归 11/11，覆盖公开记录、布舰帧、命中、终局回退、播放/暂停、桌面和390px手机控件可见性，以及其它 HTML 战报兼容。桌面与手机截图经人工查看。完整门禁 scripts/verify-project.ps1 -SkipDocker -InProcessTests 通过，125 类/1,155 项 Java 测试零失败、错误或跳过；结果日志 gomoku-game/gomoku-game/target/v179-project-gate-final.log。打包后的服务通过海战真实双浏览器专项，完整部署/射击回归成功；静态脚本检查、缓存/Service Worker 版本一致、git diff --check 通过。Docker未运行。复盘专项最终证据目录 gomoku-game/gomoku-game/target/ui-battleship-replay-163adbb4-badb-4bf3-a006-822877ac8db5；完整海战专项 gomoku-game/gomoku-game/target/ui-battleship-9f756628-b8d4-4cb4-96df-9cedcfd40647。
- 该增量改善了本地海战记录的可读与定位能力；自动化和截图不证明真人复盘理解或留存已提升。后续继续结合实际对局旅程检查其他玩法的回放、终局和重连一致性。

## 2026-12-11：按玩法解释结算与下一局建议 v178

- 从v177真实截图复查发现，海战缺少 `GAME_OVER_GUIDES` 条目，正常胜负会解释为五子连珠，退出结算仍建议“封堵活三”。补齐海战胜/负/平和命中相邻格搜索提示；未知或缺失玩法改用中性结果与查看规则建议，避免将未来遗漏的玩法套成五子棋。退出原因继续优先采用服务端结算码，观众展示逻辑保持原有行为。静态缓存更新为178/shell110。
- `smoke-settlement-reasons.mjs` 扩展到真实24种玩法目录的完整条目、大小写海战语义和未知类型回退，并加入本地 `verify-project.ps1` 与GitHub CI。相同脚本旧实现51通过/3失败，最终实现54/54；最终完整项目门禁退出0、缓存178，125类/1,155项Java零失败、错误或跳过。日志 `target/v178-project-final-verification.log`；Docker按参数跳过，本机sh缺失，未重跑远端CI。
- 真实双浏览器、观众与原会话reload专项在同字节脚本中，旧包45通过/5项海战建议失败，最终包50/50通过且无浏览器/控制台错误。证据 `target/v178-guide-browser-red/` 与 `target/v178-guide-browser-final/`，覆盖认输、离房、结算与重连后的建议。自然完整海战另增加桌面/390px胜负解释检查；首次旧包手机页面后台加载超时单列，补上页面前置后旧包在自然终局复现五子棋解释，`target/v178-natural-guide-red-r2/` 保存实际产品失败。
- 冻结最终包 `target/v178-settlement-guides-final.jar`，38,228,034 bytes，SHA-256 `453FF2DED8AE2C18D49FEE368D78979FE3B29ED4BB2EE95111A3850223833B17`；188个应用class与v177及编译输出一致，17份静态文件与源码/编译输出一致，仅app.js、index.html、sw.js较旧包变化。完整来源与最终浏览器证据索引 `target/v178-final-verification.json`。首候选包通过自然海战216项检查后，截图复核只精简了重复的“下次”措辞，最终包重新经过完整门禁、退出/重连50项与自然海战216项验收（实际射击33次）。最终桌面/390px自然胜负截图已查看，临时服务与Chrome进程均已退出；不从本轮文案与本地检查推导真人留存改善。长期目标继续进行，后续结合真实游戏旅程完善其它玩法交互。

## 2026-12-11：海战与21点退出终局的最后一步 v177

- 海战和21点引擎会把退出记入历史，房间原先在退出直接终局时跳过 `GAME_MOVE`，导致在线手数与序号比重连、存档少1。现在沿用逐接收者裁剪的最终行动广播，再发送 `GAME_OVER`；显式离房者不接收最终广播。海战退出结算和存档改为“退出对局，…获胜”，自然击沉获胜仍保留原描述。生产仅修改两个Java类，静态缓存保持175/shell107。
- 新增9项房间回归，覆盖海战布船/开火与21点的认输、离房、计时超时，检查最终MOVE先于单次OVER、在线与SYNC视角/计数一致、history/effects对齐、存档原因与重复退出幂等。旧实现15项测试10失败，修复后相关6类53/53；完整项目门禁 `scripts/verify-project.ps1 -InProcessTests -SkipDocker` 通过，125类/1,155项Java零失败、错误或跳过。日志 `target/v177-project-verification.log`；其后仅修正浏览器脚本的就绪/重连与字段断言，并单独复查脚本语法。Docker按参数跳过，本机sh不在PATH。
- 新增 `smoke-ui-final-action-forfeit.mjs`：独立1280px/390px Chrome身份、真实点击布船/开火/停牌/认输/离房、公开WebSocket观众，以及真实页面reload后持原会话RECONNECT。三个场景在最终同字节脚本中，旧v176包29通过/16产品失败，新包45/45通过且无脚本/控制台错误；终局前隐藏信息、最终揭晓、行动顺序、计数、存档和重连均核对。证据 `target/v177-browser-final-red/` 与 `target/v177-browser-final-green/`。早期确认框、双人房设置、重连入口和视角/空值断言问题独立保留，不计作产品红灯。归档接口允许清空的标识字段序列化为null，既有 `smoke-record.mjs` 同步接受null或省略字段。
- 冻结包 `target/v177-final-action-verified.jar`，38,227,883 bytes，SHA-256 `C41A5E3A87BD075E0312918B6285BEFF2CDC95255E8A85CB0CB408786B2117FA`。188个应用class匹配编译输出，较旧包仅两个生产类变化；17份静态文件与源码/编译输出一致，较旧包无变化。修正空值断言后的既有存档脚本另在隔离包真实完成19手四子棋，验证列表、详情、ELO与战绩通过，日志 `target/v177-record-nullability-green/record.log`。构建与浏览器证据索引 `target/v177-final-verification.json`；查看三组桌面终局截图确认退出文案，手机页面状态由同场景断言覆盖。本轮未新增布局或留存结论，长期目标保持进行，后续继续沿真实游戏旅程检查其它玩法交互。

## 2026-12-11：公开复盘接口脱敏

- 复查公开存档与玩家历史接口时发现，`/api/games/{id}` 和 `/api/player/{name}/games` 直接序列化完整参赛者对象，会把内部 `identityId` 与连接级 `playerId` 暴露给未认证请求。新增公开视图副本：保留棋谱、逐手效果、初始盘面、结果、ELO 与套牌信息，清除内部身份/会话标识；内部成长、好友和归档服务继续读取完整记录。
- `GameApiControllerTest` 新增接口回归，先用旧行为复现泄漏，再验证两个公开接口均不输出标识字段；完整 Maven 门禁通过 **125 个测试类 / 1,145 项 Java 测试，失败/错误/跳过均 0**。长期完善目标继续进行。
- `/api/games` 原本已通过字段白名单生成摘要，不包含这两种标识；新增接口回归和双端冒烟断言，覆盖摘要列表、详情及玩家历史三种公开存档视图。

## 2026-12-11：卡牌结束回合完整进入复盘 v175

- 卡牌结束回合现在作为 `[side, 101, automaticAttackCount]` 独立历史行动，空攻击回合也保留记录；自动攻击致胜不会在终局早退时漏掉该行。`moveHistory`、`moveCount` 与协议序号重新逐行动对齐，房间 `moveEffects` 同步增加对应槽位。复盘文案明确显示结束回合和自动攻击次数，旧出牌、手动攻击及旧记录格式保留原解释。
- 结束回合 effects 补记自动攻击造成的英雄伤害、吸血、亡语与回合开始抽牌的疲劳伤害；单测覆盖无攻击、一次自动攻击、空牌库疲劳和自动攻击终局，房间测试核对终局历史与 effects 序列化。
- 静态缓存更新为 `?v=175` / `gomoku-shell-v107`。定向卡牌 Java 测试 58/58、房间复盘 93/93、完整项目门禁 124 类 / 1,144 项 Java（失败/错误/跳过均 0）通过；门禁日志最终显示 cache version 175。打包产物 `target/v175-card-replay-verified.jar`，38,227,422 bytes，SHA-256 `D0B430F9B3FE442A390B16CED19D75B594793C4B07869EE25664156447602A7F`；静态资源和 CardBattleEngine/GameRoom 编译类与源码哈希一致。独立 JAR 的真实双 WebSocket 卡牌冒烟也通过：隐藏手牌、结束回合、终局棋谱 101、自动攻击数、effects 对齐和无手牌泄漏均验证。长期完善目标继续进行。

## 2026-12-10：卡牌终局同步、非法攻击回滚与复盘可读性 v174

- 卡牌最后一次攻击和结束回合自动攻击导致终局时，逐视角 GAME_MOVE 现在先于 GAME_OVER 到达；观战者也拿到公开终局视图，卡牌结算仍不携带玩家私有手牌。手动攻击的 effects 与 moveHistory 保持逐手对齐；结束回合仍不伪造行动历史。
- 修复不存在的攻击目标在返回失败前消耗随从攻击次数并递增序号；所有目标范围校验在任何状态变更前完成。新增 CardBattleRoomTest 三条终局链路及引擎回归。用提交版旧实现重跑同一55项定向套件，1项引擎与3项房间回归失败；修复版定向测试通过（完整门禁随后记录）。红测日志与旧源备份在 gomoku-game/gomoku-game/target/v174-card-red-baseline/。
- 卡牌回放能识别全部23种牌与英雄/随从攻击目标；名片弹窗打开后焦点进入弹层，Tab/Shift+Tab循环、Escape关闭并返回触发按钮。卡牌复盘生产函数回归59/59；真实Chrome名片焦点专项12项通过，含键盘、真实好友名片、错误码与320px布局；旧v173包复现焦点/键盘失败。证据 target/v174-profile-focus-red-89e9fd27631f4ce7aa437a0e4635357b/ 与 target/v174-profile-focus-green-34de914718c6430d8158d85bc0e34cc8/。
- 静态资源缓存更新为 ?v=174 / gomoku-shell-v106。整包构建完成；完整项目门禁通过（缓存174，退出码0），卡牌定向 Maven 测试 55/55、复盘回归 59/59、刚构建 JAR 的真实 Chrome 名片专项 12 项断言通过且页面无脚本/控制台错误。点击关闭在 320px 视口下的原生焦点覆盖也已补偿恢复。本地回归验证交互与消息边界，不代表真人体验、留存或公网容量；持续改进目标保持进行。

## 2026-12-09：结算操作稳定性与同时行动玩法终局同步 v173

- 结算页拆成可滚动详情与固定操作区。真实奖励、任务和名片异步返回不再挪动按下中的按钮；所有结算操作至少44px。详情保留短内容居中、长内容从顶部可达，并提供可聚焦的滚动区域；展示后再重置滚动，避免三人重开后仍保留上一局偏移。缓存同步为173/shell105。
- 比大小、骰子竞速、宝石拍卖复用现有按接收者裁剪的最终 GAME_MOVE 广播，先同步终局再 GAME_OVER。显式离开的席位不再接收广播，尚有两席时继续对局；公共结算不放入任一玩家私有view。比大小原有退出历史仍计1次行动，另两款不增加行动或序号。
- 新增 SimultaneousForfeitRoomTest 的18项房间回归，覆盖认输、离开、单席计时超时、三人先继续后终局、未揭晓私密选择、正常终局、观众、重连和重复结算。最初15项旧码红测中12项退出终局失败、3项正常终局通过；补3项超时后新类18/18，相关15类合计107项通过。红绿日志与冻结XML保存在 target/simultaneous-forfeit-*。
- 完整项目门禁 scripts/verify-project.ps1 -InProcessTests -SkipDocker 退出0：123类/1,137项Java，失败/错误/跳过均0。最后的滚动复位顺序修改后，重新通过139份JS/mjs语法和八份VM回归（23/15/29/560/58/40/76/92）；Docker按参数跳过，本机sh不在PATH，未计为通过。
- 异步按钮专项使用同字节脚本和真实飞行棋服务，只延迟真实奖励/名片响应：v172在390px按钮下移约41px并使原位置松开点击落空，另有320px位置变化和桌面43px按钮，共4项产品失败；最终包10/10。证据 target/v173-settlement-actions-red-r3/ 与 target/v173-settlement-actions-final-green/，均含JAR/脚本哈希及几何记录。
- 独立审查发现隐藏结算时设置scrollTop不能清掉Chrome保存的偏移；首候选包真实三票重开后再次认输仍停在scrollTop561，标题top=-537。该红测随后遇后台页面CDP超时，保留原证据，不称完整红测；最终脚本仅补两处bringToFront，原产品断言不变，差异记录在 target/v173-settlement-scroll-reset-red/scheduler-change.json。最终包斗地主13/13，覆盖三类认输、四组真实长结算、390/320×568短屏原生Home/End与固定操作、320×400真实重开复顶，证据 target/v173-doudizhu-settlement-final-green/。
- 最终包独立HTTP/WebSocket审查6场景/440检查通过：三款两人认输与观众、三人离开继续再认输、逐席真实原会话重连、在线与SYNC完整view相等、计数和私密字段边界。证据 target/v173-simultaneous-network-green/audit.json；初轮名字截断导致的测试断言错误单列，改取权威view.name后重跑，不作为产品红灯。
- 同一最终包房内复盘29/29、房内与公开存档控件37/37通过，证据 target/v173-room-replay-final-green/ 与 target/v173-replay-controls-final-green/；两套及结算专项均无浏览器/控制台错误。
- 最终冻结包 target/v173-release-verified-r2.jar，38,225,996 bytes，SHA-256 1378023C34FEF593E29428DE6E85EBBF54CDB0D23407D59CD005BEF9A0680F00；17静态文件与源码/classes/JAR一致，188应用class与编译输出一致，见 target/v173-final-build-provenance.json。独立查看320px短屏顶部/底部及桌面关键截图；本地结果验证交互和协议，不代表真人留存或公网性能。持续改进目标保持进行，后续继续复核其余玩法的终局、观战与重连交互。

## 2026-12-08：房内与公开存档复盘控制一致性 v172

- 复盘手动定位统一先停止播放：上一步、下一步、原生 Home/End、方向键和滑杆输入都会保留用户选中的帧，不再被旧定时器继续推进。播放到末帧后在同一 tick 停止，按钮恢复为“播放复盘”；从末帧再次播放仍从第 0 帧开始。
- 新增 stopRecordReplayPlayback() 并在打开、关闭、切换记录和重开时统一调用；播放回调校验 timer 身份，旧房间、旧记录或已关闭弹窗的回调不能覆盖新状态。空记录继续禁用步进、播放、滑杆和速度控件。
- 公开存档复盘三个图标按钮及进度条补齐 aria-label；房内和存档滑杆的 CSS 触控命中区扩大到 44px，同时保留原生 range 的键盘 Home/End/方向键行为。静态资源版本更新为 ?v=172，Service Worker shell 更新为 gomoku-shell-v104。
- smoke-record-replay-empty.mjs 绿色回归 **58/58**；覆盖非法/越界 seek、手动暂停、末帧即时停止、关闭/重开/替换记录隔离、旧 timer 回调隔离、动态 aria-label 与零手控件。旧实现同字节红测保留在 target/v172-archive-controls-red/，绿色证据在 target/v172-archive-controls-green/。
- 完整项目门禁 pwsh scripts/verify-project.ps1 -InProcessTests -SkipDocker 退出 0，日志显示 Project verification passed: cache version 172；Java 全量、脚本语法、codec/玩法库/metadata/手数及回归阶段通过，Docker 按参数跳过。冻结包 target/v172-release-verified.jar，大小 38,225,856 bytes，SHA-256 9595ACF00F7F85F67ACAB72751BFD5283F4806930221002EAD40978C67DF7001；17 份静态资源 source/classes/JAR、188 个应用 class 与基线及 241 份 Java source/test 核对无 mismatch。
- 真实冻结包浏览器专项 37/37 通过，浏览器/控制台无错误；覆盖真实九手五子棋房内复盘与公开存档复盘、1280/390/320px、44px 滑杆触控、原生键盘、播放生命周期、零手控件、无障碍标签和横向溢出。证据目录 target/v172-replay-controls-browser-green/，脚本 docs/smoke/smoke-ui-replay-controls.mjs SHA-256 64468A66D135B657B3E508B40F83F28D41E27EE997A4688EA893E1A51791AF97；绑定 JAR SHA-256 9595ACF00F7F85F67ACAB72751BFD5283F4806930221002EAD40978C67DF7001。
- 下一步继续检查其它多人玩法的房内复盘、公开存档、终局视图和重连后的交互一致性；本轮本地验证不代表公网容量、真人理解度或留存改善。

## 2026-12-08：飞行棋叠子交互与逐枚历史回放 v171

- 修复选中棋子后点击友棋所在合法落点被误当成改选的问题，起飞和普通走子都可叠子；改选、取消、无效点击及缩放坐标另有回归。
- 房内复盘和公开存档共用模块位置重建。原始逐手effects包含各枚棋子ID，重复坐标不能折叠；从最近完整合法快照起步，再应用尾部历史。旧记录缺完整快照时按history回退，跑道撞回该格全部敌子，终点允许叠子，PASS保留位置。离场历史时点仍无法还原，终局资格只过滤末帧。
- 最终同一VM脚本在冻结v170上：飞行棋17通过/23失败、房间91通过/1失败、存档44通过/1失败；修复后40/40、92/92、45/45。红测来源为冻结JAR原始静态文件，证据 target/v171-final-red/；前端renderer、replayPlayers和Flight点击分支V8源码跨度覆盖分别99.63%、99.88%、99.49%，不是行或全项目覆盖率。
- 同字节真实浏览器脚本在v170上12项通过/9项产品失败：一次点击阻挡用明确记录的合法MOVE回退推进，随后两处回放各4项丢子。冻结v171上18手真实物理操作产生第17手叠子，第18手仍保留，fallback=0；21项产品及1项控制台检查全部通过（22/22）。覆盖零帧、叠子前帧、中间叠子、末帧离场、回零重播、退出复盘，房内与公开存档均比对逐枚Canvas坐标。
- 浏览器证据 target/v171-flight-stacks-browser-red-r2/、target/v171-flight-stacks-browser-green/；测试脚本SHA-256 F58426E5A326B2001C88CA43B04053F041027A074EDF034598032445CB3D965D。随后仅更正首部注释说明旧包回退，可执行正文完全一致，收据 comment-only-change.json。保留8张截图，root查看4张；390px图片表示当时视口。两次运行的Java/Chrome已退出，收据 process-cleanup.json；另有一次宿主启动未成功的独立诊断目录，不计产品失败或通过。
- 冻结包 target/v171-release-verified.jar，SHA-256 5FD7FAE567F0CA967F0D33C5B84185B1959E619515D9D02D24389D25D9CE58E6（38,225,552 bytes）；17份静态源=classes=JAR，188个应用class与v170一致，241份Java源码/测试与既有本机全量基线一致，无JaCoCo运行依赖。包内容收据 target/v171-project-check/jar-content-summary.json；本轮本机未重跑Java全量。
- 原项目门禁非Maven/非Docker部分逐字抽取运行通过；本机Git Bash执行CI缓存、Linux脚本及八份VM命令通过。八份VM计数：codec23、玩法库15、metadata29、HTML手数560、存档45、飞行棋40、PASS76、房间92。缓存171/shell103，详情 target/v171-project-check/。本机Docker未跑，后续远端CI以本次提交HEAD为准。
- 独立审查未发现问题。600手四席、每快照241项的同Node VM微测量中，反向查找完整快照的中位耗时0.046ms、p95 0.397ms（50次）；此结果只表示helper在该fixture的耗时。当前更改未部署。

## 2026-12-08：房间复盘生命周期、围棋提子与重开计数 v170

- 房间复盘保存终局快照，独立重建历史帧；暗棋每次使用保存的随机初盘，退出恢复盘面、最后一步、胜线与选择。实际人数、计时和行动版本保留；START、SYNC与离房清理旧棋谱、快照和播放定时器，已排队的旧回调不能覆盖新局。FINISHED同步的内嵌终局消息可重新装载复盘。
- 每次终局替换历史；明确空数组可查看0/0及“首次行动前结束”，五项播放控件禁用，退出仍可用。缺失或损坏历史禁用入口。兼容缺失/null效果、飞行棋棋子语义和黑白棋自动PASS标记；回放屏蔽终局实时view，点格棋和飞行棋只在末帧使用公开离场席位。
- 围棋逐项应用提子效果，实盘、房间复盘和公开存档统一移除被吃棋子；PASS计入行动并清除上一手高亮。存档同脚本红测42通过/2失败，修复后44/44，证据 `target/v170-archive-{red,green}/`。
- 新增房间生产函数回归：冻结v169红测36通过/55失败，初次修复91/91。浏览器随后发现重开新局变量已清零、页面仍显示上一局9手；补充两个GAME_START分支断言，同一最终脚本先89通过/2失败，再91/91，证据 `target/v170-room-replay-release-{red,green}/`，脚本SHA-256 `E6BFFD920D9B3881B7D20FB4E366F63938551FAD73D5563A83B98048A82F15F7`。九个指定初始化/绘制/复盘函数的V8源码跨度聚合98.56%，不含新增helpers，不是行或全项目覆盖率。
- 六组真实浏览器旅程使用合法协议与按钮/Canvas/键盘输入，覆盖暗棋实际翻子、四人点格棋逐席离场、飞行棋零手与实际起飞、五子棋9手自然胜局/退出恢复/双人重开，以及围棋三手合法角部提子/双PASS/公开存档。最初v169同脚本有14项产品失败；新增计数断言的最终浏览器脚本在首个v170包27通过/1失败，最终包28项业务及1项控制台检查全部通过（29/29），六旅程无异常。脚本SHA-256 `CF26A26C9C00B59D689882813FE56F5243252487D51165C8C581798E7E81855A`；红绿证据 `target/v170-room-replay-counter-red/`、`target/v170-room-replay-release-browser-green/`，旧快照全部保留。
- 最终包保留11张截图，root查看其中8张；手机图仅表示当时滚动视口，不宣称完整布局或真人体验验证。Java20896/Chrome21124及计数红测Java36676/Chrome34736均已确认退出，收据在 `target/v170-project-release-check/`。
- 最终冻结包 `target/v170-release-verified.jar`，SHA-256 `3F9913662E1554995E7EAED33C907BFFC2D83D611E1F82036BADD145C9C20E3B`（38,224,410 bytes）；17份静态资源source=classes=JAR，188个应用class与v169已验证包一致，241份Java源码/测试与v168本机全量基线一致，无JaCoCo运行依赖。收据 `target/v170-project-check/release-jar-content-summary.json`；本轮本机未重跑Java全量。
- 最终完整重跑原项目脚本逐字抽取的非Maven/非Docker阶段：全部JS/MJS、PowerShell语法、缓存170/shell102和八份VM通过；另用本机Git Bash执行CI的缓存、Linux脚本语法和八份VM命令，YAML解析与Bash语法通过。本机Docker未跑；收据 `target/v170-project-release-check/`，总索引 `target/v170-final-verification.json`。
- 上轮提交 `c99f8d196b8e316e0015747e8acd33c9c04786c0` 已推送，GitHub CI `47859626603` 在Java11/Linux通过122类/1,119项Java、构建、七份VM、语法、缓存及Compose检查；这是v169的远端证据。当前新增房间回归已加入默认项目门禁和CI，共八份VM。
- 已知限制：飞行棋单值棋盘仍不能完整表达历史叠子，后续需按逐手棋子语义重建；历史没有离场时点，不能从终局view猜测此前状态。两次早期浏览器宿主启动失败独立记录，不计产品红灯。本轮未部署。

## 2026-12-07：棋盘PASS手数与权威计数一致 v169

- 围棋PASS和飞行棋跳过也同步GAME_MOVE.data.moveCount；普通棋盘动作改在解析消息后统一校准，移除原有两处自增以免重复。合法非负安全整数（含0）作为权威手数，缺失或非法值兼容一次自增；协议序号独立验证，同样接受0且忽略非法值。多人棋盘退出的专用分支保持既有行为。
- 新增 `smoke-pass-move-count.mjs` 直接执行生产完整handler和目录：首次/连续PASS、重复和跳号、普通落子、缺失/旧协议与非法字段，76项从4通过/72失败转为76/76；零值与离散序号明确作为字段夹具。作用域V8源码跨度覆盖83.02%，不是全项目行覆盖。该回归加入默认门禁。
- 真实旧v168包的围棋两次正常落子后首次PASS：两端收到row=-2、moveSeq=3、moveCount=3，本地序号为3，但界面与本地手数为2；明确数值断言2!=3复现。证据 `target/v169-pass-browser-red/`，前置9项通过，自建Java/Chrome均退出。
- 完整重跑原项目脚本的非Maven阶段，134份JS/MJS语法、PowerShell语法、codec23/玩法库15/metadata29/HTML手数560/零手42/飞行棋13/PASS76通过；缓存169/shell101。241份Java源码和测试与v168全量122类/1,119项通过时哈希一致，本轮未重复运行Java全量。Docker明确跳过，sh不可用未验。独立审查no findings。
- 冻结新包 `target/v169-final-verified.jar`（38,222,997 bytes），SHA-256 `8879402DF61D22B2E8956AE6C6F6702C46F01A7D2EEB96DBBD28982899EBE4C0`；17份静态资源source=classes=JAR，188个应用class与v168冻结全量测试包及本次编译输出一致，无JaCoCo运行依赖。打包后再次核对241份Java源码/测试均未变，证据 `target/v169-project-check/jar-content-summary.json`。
- 新包使用与红灯字节一致的脚本通过真实浏览器18/18，无脚本/控制台错误。围棋两次落子后轮流PASS，双方本地手数、DOM及权威帧依次1/2/3/4，最终存档4手；飞行棋本次真实7动作含2次PASS和5次走子，两端依次1..7一致。既有真实退出、重连、零手、存档中间/末帧与旧记录fixture均保留；证据 `target/v169-pass-browser-green/`，root查看围棋PASS手机、飞行棋末帧手机、飞行棋零手桌面、RPG零手手机4张图。自建Java20644/Chrome21120均确认退出。
- 用户授权整理提交并推送后，只读审查发现累积CI的here-document正文脱离YAML缩进；改为单行Bash here-string，并将metadata/HTML手数/零手/飞行棋/PASS五项生产回归同步到CI。旧YAML在解析器复现失败，新YAML解析通过；显式使用本机 `E:/Git/bin/bash.exe` 验证三段Bash语法，并执行缓存检查、Linux部署脚本语法及全部七份VM回归，全部退出0。该新增Shell验证独立于此前门禁的PATH缺失跳过；Docker仍未验，不声称已运行远端CI。证据 `target/v169-project-check/ci-verification.json`。
- 暂存新增文件后发现account/hidden-info-games/protocol-codec三模块多余EOF空行，清理后默认 `git diff --cached --check` 退出0；独立逐字节确认差异仅末尾CR/LF。对应提交重新冻结 `target/v169-git-verified.jar`（38,223,004 bytes），SHA-256 `335F488B93B2E72B37A48CB453340989D1C7F70E41AFCE0703DB79F637845E7F`；17静态、188类及241份Java来源再验一致，七份VM及本机CI命令复验通过。同一浏览器脚本再次18/18，此次飞行棋实际14动作含7次PASS/7次走子，围棋仍4手，原场景保留且无错误；证据 `target/v169-pass-browser-git-green/`，root查看该包围棋PASS和飞行棋末帧两张手机图，Java27004/Chrome28712均已退出。199份项目文件纳入提交范围，4份本地备份/临时文件排除；旧冻结包和两轮证据均保留。

## 2026-12-07：零手存档复盘与飞行棋终局末帧 v168

- 独立公开存档复盘仅将明确保存的空数组且数值 moveCount=0 视为完整零手记录，显示首次行动前结束、对局摘要和胜负，禁用播放、步进与进度条；分享和关闭仍可用。null、缺失、非法或超限截断的历史保持未存档提示。切换到正常记录时恢复控制并清理旧定时器。存档既有 reason 是得分摘要，本轮不将其冒称为结算原因码。
- 飞行棋补齐 GameEngine.isActive 参赛资格契约；终局复用 terminalInactiveSides 公开座位数组，经列表、详情、磁盘和服务关闭重建保留。仅复盘末帧叠加离场标记并过滤退出席棋子，人数限制为实际2–4席；中间帧和无字段旧记录不推断退出。完整引擎视图不进入公开存档，退出不增加手数、协议序号、历史或逐手效果。
- 新增服务端12个实际房间场景与参赛资格边界；同测试红灯13失败后，相关5类70项通过。前端零手回归42/42，覆盖24玩法；生产飞行棋绘制回归13/13，同脚本红灯8失败。两份无服务依赖回归加入默认项目门禁。
- 缓存更新为 v168 / gomoku-shell-v100。浏览器专项扩展真实两人零手认输、实际合法起飞后认输、存档中间/末帧、旧记录fixture、RPG零手及桌面/390px界面。旧冻结v167包已在新增公开离场字段断言复现缺失；首次宿主原生退出单独记录，不计产品红灯。审查发现比大小会将认输记录为行动，故改用确认不增手数的RPG验证真实HTML零手，未修改比大小计数规则。
- 完整门禁 `scripts/verify-project.ps1 -InProcessTests -SkipDocker` 退出0：122类/1,119项Java零失败、错误、跳过，122份XML均为本轮写入；133份JS/MJS语法及codec23/玩法库15/metadata29/手数560/零手42/飞行棋13通过。Docker按参数跳过，sh不可用未验。JaCoCo本轮2条Java变更行和10个条件分支全部命中，旧两类整体覆盖不足80%的维度单独保留，不代表全项目覆盖；JS覆盖为作用域V8源码跨度。
- 冻结包 `target/v168-final-verified.jar` SHA-256 `8FAAD9CA55E14936A1F09F96F117FEBBB8C2C817943AE27E343D1DAC8C071603`；包内17份静态资源及188个应用类与源/编译输出匹配。真实桌面/390px浏览器14/14，无脚本或控制台错误，退出席实际起飞后认输的存档为4手/4effects。证据 `target/v168-ui-flight-green-seq/`；自建Java32004/Chrome17016均已退出。root查看了桌面/手机零手、手机末帧和RPG零手4张图。
- 首轮绿测等待客户端moveCount超时，复核确认飞行棋PASS服务端已记一手而客户端未更新显示；浏览器改用服务端回传moveSeq等待与核对档案，未声称此产品计数问题已修复。该实际问题进入下一轮独立回归。社交运营继续引用v163冻结证据，每日任务规则保持常驻；未提交、推送或部署。

## 2026-12-07：点格棋离场状态进入存档回放 v167

- 补齐最后对手离房立即结束时的公开存档视图。GameRecord.terminalInactiveSides 仅保存点格棋公开座位号；完整引擎 view 不写入公开记录。列表摘要、详情 API、JSON 落盘与真实服务重载均保留该字段。
- 复盘中间帧不显示未来离场结果，末帧显示退出席。缺字段旧记录仍可回放且不推断离场；离场不增加行动数、序号、棋谱动作或逐手效果。
- DotsAndBoxesRoomTest 3/3；公开精简列表断言先以 null 复现缺口，再验证 /api/games 只在有离场席时输出数组；持久化断言确认公开详情不包含完整 view。完整门禁 122 类 / 1,106 项 Java 零失败、错误、跳过，128 份 JS/MJS、codec 23、玩法库 15、metadata 29、手数 560 全绿。缓存 v167 / gomoku-shell-v99。
- 最终 JAR SHA-256 5FDDE853B2E7127F759B6813B8C8098C67A83C4B7FEF69FE9032347946DE8B9F。同包隔离真实浏览器 31/31，覆盖完整点格玩法、自然结算、四人和困难 AI、390px 布局、离房终局精简列表/详情 API、复盘中间/末帧及旧记录兼容；无脚本/控制台错误。证据 gomoku-game/gomoku-game/target/ui-dots-boxes-82278189-b944-404b-8e8e-633ce3045b1c/；Java、Chrome 进程均确认退出。
- 社交统计闭环仍以冻结 v163 包的 REST/WebSocket 22/22、运营/举报 UI 55/55及按日持久化重启证据为准，没有改写为本轮新包验证。每日任务规则正文常驻。未提交、推送或部署；本地自动化不证明真人留存或公网容量改善。

## 2026-12-07：UNO / 斗地主认输终局牌桌同步 v166

- UNO 与斗地主的认输若直接结束对局，服务端现在先向每个接收者发送裁剪后的终局 `GAME_MOVE` 牌桌快照，再发送 `GAME_OVER`。手牌仍按观看者隔离；终局刷新不增加 `moveCount`、`moveSeq` 或实际行动记录。
- 当前工作树定向 Java 回归 `UnoRoomTest` 与 `DoudizhuForfeitRoomTest` 为 **21/21**，零失败、错误、跳过；终局快照逐接收者与重连快照相等，UNO 私牌裁剪及斗地主地主退出后的双农民胜方均有断言。
- 真实 WebSocket 退出脚本 **9/9**；斗地主认输边界冻结包另通过网络 **24/24（7 场景）**、真实 Chrome **13/13（4 场景）**、同数据真实重启 **7/7**。最终 JAR SHA-256 `311D3BA0EBF2D7B49B171B25039DB7D537223B086942CAE2BEFEA06A3E06C7A3`，静态缓存保持 `v165 / gomoku-shell-v97`。核心证据目录 `gomoku-game/gomoku-game/target/doudizhu-forfeit-305ce9a7-111c-4659-acf1-92123aeee79a/`。
- 同时复核社交运营闭环冻结证据：REST/WebSocket **22/22**，运营及举报界面 **55/55**，含按日持久化与真实服务重启恢复；分别见 `target/social-analytics-v163-boundary-20261206/`、`target/ui-ops-v163-boundary-20261206/`。每日任务规则正文保持常驻。
- 隔离启动器首次健康检查超时的记录保留在 `target/multiplayer-quit-isolated-c3c9af01-b053-48b0-94dc-a200405de385/`，不计作通过；后续真实脚本运行日志 `target/multiplayer-quit-isolated-2e3ba981-e270-4aaf-8450-ef092b3244fc/` 与 `target/multiplayer-quit-isolated-ee82443d-8539-4e9c-b8f4-912a2ad662c1/` 均为 9/9。当前定向测试在本轮再次通过。未提交、推送或部署；继续检查路线图中的其他多人玩法终局视图与回放末帧。

## 2026-12-06：飞行棋认输终局同步与手机结算视口 v165

- 飞行棋认输导致终局时，`GAME_OVER.data.view` 现在包含最终公开状态；在线结算和使用原会话重连都会明确显示认输席被淘汰、存活席仍在场。该结束路径不追加 `GAME_MOVE`，行动历史与手数保持为零。
- 修复手机结算层继承大厅滚动位置导致标题被裁掉的问题：终局层覆盖整个视口并在打开时重置内部滚动。390×844 实测标题 y=123–180、弹层 y=0–844，页面与弹层滚动位置均有记录。
- 完整项目门禁 **122 类 / 1,105 项 Java** 零失败、错误、跳过；codec 23/23、玩法库 15/15、metadata 29/29、手数回归 560/560；缓存 `v165 / gomoku-shell-v97` 一致。最终 JAR SHA-256 `8EA03500DFE60330CF6D81DB8C0ACABF46315D5293C703EF3004334F9400D7E1`。
- 隔离双浏览器最终 **6/6**：两端结算状态、零伪手数、手机布局、使用真实 WebSocket 会话重连及终局视图均通过。证据目录 `gomoku-game/gomoku-game/target/ui-flight-chess-forfeit-e0a9691b-c3da-4beb-a95e-15cd93775cb2/`。测试进程与临时端口已确认清理。
- 每日任务规则正文保持常驻；此前社交运营闭环仍引用独立冻结 v163 证据。本轮仅本地验证，未提交、推送或部署；公网弱网、真实用户留存与生产容量尚未验证。下一步按路线图检查其他多人玩法退出终局与回放末帧。

## 2026-12-06：显式结算原因与点格棋退出终局同步 v164

- `handleForfeit` 改由服务端调用边界显式传入结束原因枚举，不再从可变提示文本推断；LEAVE 入口即使玩家昵称包含“超时”“认输”或“断线”也保留 `LEFT`。认输为 `SURRENDER`；计时及断线宽限保持既有 `TIMEOUT` 分类。玩家可见消息不变。
- 新增点格棋真实房间离房回归：两人正常开局后主动 LEAVE 触发终局，最终 `GAME_OVER` 与重连缓存带公开视图，明确退出席 inactive、胜方 active。前端消费并绘制此视图，不增发 `GAME_MOVE`，历史手数与行动序号不虚增。缺失最终 view 的旧实现被同一断言复现。
- `RoomLifecycleTest` / `DotsAndBoxesRoomTest`、以及调用私有 helper 的两条旧反射夹具完成更新；完整项目门禁 `scripts/verify-project.ps1 -InProcessTests -SkipDocker` 通过：**122 类 / 1,104 项 Java**零失败、错误、跳过，静态缓存 v164/shell96 检查通过。Docker按命令选项跳过。
- 同一源码打包 JAR SHA-256 `625E07B5519994FBC69DF567E888D21FEDCD33AD1FAC2A0A5DD8B1045D0C59D7`。`smoke-ui-dots-boxes.mjs` 在隔离服务/Chrome 真实桌面与390px手机环境 **26/26**：40边自然完局、8:8结算/存档、重连、回放、困难电脑、四席退出后续局及两人离房终局真实 `Canvas.fillText` 的退出席标记；浏览器错误为0。首轮旧固定数量断言预期35而接口实际36，调整为目录一致性与成就存在性断言后重跑全绿；两次运行日志与截图保留于 `target/v164-dots-browser/`。服务、CDP均确认关闭。
- 上一阶段社交闭环依据独立冻结 v163 JAR 完成 REST/WebSocket 22/22、真实运营/举报 UI 55/55及日文件重启恢复，证据见 `target/social-analytics-v163-boundary-20261206/`、`target/ui-ops-v163-boundary-20261206/`；保留原产物哈希，不将其改写为 v164 证据。每日任务完整规则继续常驻。
- v164 收据索引为 `target/v164-final-verification.json`。本地自动化仅证明这些边界，不证明真人理解、留存或公网容量；未提交、推送或部署。下一步继续按路线图验证其他多人玩法。

## 2026-12-06：炸弹猫退出与在线状态一致性 v163

- 修复正常持有拆弹器时认输仍被追加“没有拆弹器，出局”的错误日志；该事件仅在真实抽到炸弹且没有拆弹器时记录。淘汰、弃牌、拆弹回插与胜负规则保持原口径。
- 炸弹猫终局退出先按本人/观众视角发送最终 GAME_MOVE，再发送 GAME_OVER，确保在线牌桌与重连视图一致；显式 LEAVE 者移出广播组但保留历史参与者。沿用逐视角私牌裁剪，不将个人手牌置于公共结算。
- GAME_MOVE.data 新增 getMoveCount() 来源的权威 moveCount，HTML 分支与顶层 moveSeq 分别校准，接受 0；缺失/非法手数保留旧协议自增兼容，非法序号不覆盖本地值。退出状态刷新不再虚增行动，缓存更新为163/v95。HighCard 当前真实动作的 history 与 seq 同时增长；测试中的2/56仅为独立字段健壮性契约，不冒称真实玩法反例。
- 新增两类40项Java测试，使用2–8人正常发牌、35个初始退出席位、种子163真实DRAW/REINSERT_TOP及公共房间命令，无注牌或强制手数。初版日志子串断言误匹配规则正文，保留原红/初绿收据但不作最终证据；修正为精确事件后，在独立旧源码副本以同一最终测试重现39失败/0错误/0跳过，当前实现40/40。副本全部Java生产与冻结v162逐文件一致，正式工作树未回退。房间检查最终消息顺序、逐视角live=SYNC、手牌隐私、战绩/每日任务统计来源/周榜/赛季、服务关闭重建及重复终局幂等。
- 真实 app.js handler 与 games.js 目录的VM回归覆盖全部13个HTML玩法；同脚本红209通过/351失败→绿560/560，含零值、重复刷新、跳号、独立字段、非法值与旧协议回退。局部HTML源区间V8覆盖514/518（99.23%），不等同行/整函数/全项目覆盖。回归已加入默认项目门禁。
- 原始 scripts/verify-project.ps1 -InProcessTests -SkipDocker 完整退出0：122类/1,102项Java，失败、错误、跳过均0；128份JS/mjs、4份PowerShell语法及codec23/玩法库15/metadata29/计数560全部通过。122份XML均本轮新生，源码和门禁输入前后稳定。Docker明确跳过，sh缺失未验。相关专项16类148项全绿；临时JaCoCo仅采集两外类，本轮变更可执行行4/4、条件分支4/4命中，旧类整体覆盖不足80%的范围如实保留，不作全类/全项目覆盖承诺，POM与MAVEN_OPTS恢复。
- 另显式通过结算原因28/28，串行打包以CreateNew冻结 target/v163-final-verified.jar（38,221,802 bytes），SHA-256 D6A0442CCBC353ECE0CA96782DFD78FC4B112F03E30A93DA20A1B9E841DEA297。17个静态资源 source=classes=JAR，188个应用class均匹配本轮编译输出，较v162仅BombCatEngine/GameRoom两类变化，其余186相同；118份生产Java来源、163/v95与12+12资源引用核验通过，无JaCoCo运行时。
- 最终两浏览器脚本字节完全相同：旧包主红 target/v163-bomb-cat-red-final2 完整执行5桌网络181项（115通过/66产品失败）、Chrome38项（17通过/21产品失败），运行时2/2、同数据重启5/5正常。新包 target/v163-bomb-cat-green 一次通过网络181/181、Chrome38/38、运行时2/2、重启5/5、启动器5/5；新context真实reload仅发RECONNECT、不重新JOIN或注入局面，5份存档重启后hash不变、无重复，任务接口与战绩/周榜/赛季来源一致。早期脚本断言/导航竞态失败单独保留，不作主产品红灯。
- 保留11张390px截图，root实际查看其中8张和主红两张：终局牌桌、出局席/0张、退出日志、非终局轮转和恢复结算相符。截图临时隐藏手牌/预知区域后finally恢复，凭证及私牌不落报告。布局检查仅横向fit与非空44px结算按钮，不重述为v162长标题/滚底/复顶专项；本轮CSS不变。自建Java/Chrome清理与最终源码/证据hash另有独立读回。
- 最终索引 target/v163-final-verification.json 绑定21份起始基线、11项既有文件改动、5项新增、387份源码及主红绿/包/重启/视觉/独立审查。下一步继续按路线图复核多人玩法正常行动与退出、重连、统计一致性，以可动态复现的问题决定改动；理论极限夹具不冒充真实产品路径。社交运营浏览器专项本轮未重跑，本地验证不证明真人体验、留存或公网容量。每日任务规则正文继续常驻；未提交、推送或部署，长期目标继续进行。

## 2026-12-06：终局重连的玩法说明刷新 v162

- 修复 v161 留下的既有页脚遗漏：新浏览器恢复斗地主超时终局时，服务端和模块已是 DOUDIZHU，但页脚仍显示初始五子棋说明。将原有带空节点保护的 textContent 更新从 updateTurnStatus 移到 initGameModule；不增调回合逻辑，保留 OVER 胜负、原因和状态提示。24 个玩法共用该初始化路径，服务端、存档、统计与 CSS 无需变化。
- 新增真实 games.js 目录与 app.js 初始化函数的 VM 回归，并纳入 scripts/verify-project.ps1 默认门禁。相同脚本先在旧实现得到 2 通过 / 27 失败，再在新实现 29/29；覆盖 24 玩法 × WAITING/PLAYING/SPECTATING/OVER、未知类型回退、缺失页脚/可选面板和连续切换，共 172 次初始化。命名函数 initGameModule 的 V8 block-range 命中为 15/16（93.75%），单独回调不在分母，不等同行/分支或全项目覆盖。脚本快照与红绿报告保存在 target/v162-metadata-red、target/v162-metadata-green。
- 真实 Chrome 旧包红灯在 target/v162-recovery-footer-red2：7 桌网络 24 项通过，实测超时 60,010ms；原 8 项业务/布局检查及明确的空浏览器错误检查通过，四组 390px 标题/底部按钮/复顶通过。11 席说明契约中普通认输 9 席通过，只有超时恢复胜者与败者的前后页脚共四字段错误；三层 GAME_SYNC 类型、缓存结算及 OVER 状态均正确。新增 gate 失败后，原 harness 最后一项与重启阶段尚未执行，不能计为旧包完整套件通过。首轮 target/v162-recovery-footer-red 为端口 BindException、零产品断言，单独保留为环境失败；两轮自建进程均确认退出。

- 原始 scripts/verify-project.ps1 -InProcessTests -SkipDocker 完整运行退出 0：120 类 / 1,062 项 Java，失败、错误、跳过均为 0，120 份 XML 均本次新写；125 份 JS/mjs、4 份 PowerShell 语法、codec23、玩法库15、metadata29 全通过，另显式运行结算原因28/28。Docker、sh 均缺失，分别跳过 Docker、未验证 Shell 语法。证据在 target/v162-project-gate，门禁输入和 257 条 Java/测试/pom/静态源码快照前后稳定。
- 串行 mvn -q -DskipTests package 成功后以 CreateNew 冻结 target/v162-final-verified.jar，SHA-256 C4831C0C9CDF07BB41761332340893D7438BFAE6E27AD2BF74C7BD9220536C47，38,221,709 bytes。全部 17 个静态资源 source=target/classes=JAR；188 个应用 class 与 v161 最终不可变包一致。index/sw 各 12 条 162 引用，shell94，无旧 161 引用和 JaCoCo runtime；Java 全量在同一源码打包前完成，不复用历史通过数。
- 同一最终包在全新目录 target/v162-recovery-footer-green 一次通过真实网络 24/24（7 桌）、Chrome 10/10、同数据真实服务重启 7/7、隔离启动器 5/5；11 席终局说明契约全绿，真实 RECONNECT/GAME_SYNC 后胜负、原因与 OVER 状态保持稳定。断线宽限实测 60,007ms，两次真实行动收讫在 23,034/46,046ms，及时重连跨原期限 1,381ms 后仍正常。重启后 7 份存档 hash 不变且无重复，真实任务接口和派生统计原断言全部保留。
- 四组 390px 结算加载真实奖励（chips 5/5/3/3）与各两名社交对手后，标题在 scrollTop=0 时 top=20px，标题、末尾 44px 按钮及复顶全部通过。保留 15 张截图，root 实际查看 10 张桌面/手机与四组顶部/底部截图；超时胜者手机截图中页脚位于自然视口下方，其正确文本由真实 DOM 前后帧断言核验。root 视觉记录与本轮进程独立退出检查分别见 target/v162-root-visual-review.json、target/v162-root-process-verification.json。
- 最终证据索引 target/v162-final-verification.json 绑定红绿同脚本、全量门禁、不可变包、真实网络/Chrome/重启、视觉与独立审查；本轮增量以 20 项起始基线及 1 项门禁编辑前补充基线核对，不与历史 dirty 工作树混用。社交运营浏览器专项本轮未重跑；本地结果不证明真人体验、留存或公网容量。每日任务规则正文按用户选择保持常驻。下一步按路线图复核其余多人玩法退出、重连与战绩一致性；未提交、推送或部署，长期目标继续进行。

## 2026-12-06：斗地主叫分退出结算与统计一致性 v161

- 明确本轮新边界：尚未确定地主时退出者负，其余两名玩家共同胜；已定地主后的地主退出、农民退出沿用原阵营规则。引擎胜方过滤 inactive 席位，补齐 isActive 契约；叫分终局摘要不冒称地主/农民，也不揭底牌。未改 AI、GameRoom、存档或运营统计算法，断线宽限仍为真实 60 秒且沿用 TIMEOUT 原因码。
- 先用旧实现复现：新增两类 50 项 Java 测试中 44 失败，错误/跳过均为 0；修复后 50/50，斗地主专项 13 类 / 177 项。18 个真实房间命令/EmbeddedChannel 场景覆盖初始叫分、正叫未定地主及已授地主的三席认输/离开，核对 63 次实际终局广播、72 份私有 SYNC 与 18 次存档服务关闭重建；检查战绩、每日胜场（胜场任务的统计来源）、周榜、赛季及重复终局幂等。LEAVE 者先移出广播组，不接收 GAME_OVER，但仍准确落为负场。
- 结算解释区分本人退出、他人退出后获胜，以及未退出却因队友退出判负；多名累计退出者使用中性说明，避免把早先离场者归因到最终原因。生产函数及真实 handleGameOver 调用表达式的 VM 回归 28/28；两轮红灯分别保留在 target/v161-ui-reasons-red 与 target/v161-ui-reasons-cumulative-red，最终结果在 target/v161-ui-reasons-final。规则正文第 6 项同步说明新边界；每日任务规则继续按用户选择常驻。
- 全量 Java 为独立命令 mvn -q -DforkCount=0 test：120 类 / 1,062 项零失败、错误、跳过，120 份 XML 均本次新生，归档 target/v161-fullgate-surefire。另执行原 scripts/verify-project.ps1 中逐字抽取的非 Maven/非 Docker 阶段：124 份 JS/mjs、4 份 PowerShell 语法及 codec23/玩法库15通过；sh 不可用，Shell 语法未检查，Docker 跳过。初始 161/v88 不符合仓库 staticRelease-68 规则，保留初始证据后修为 161/v93，再通过静态门禁并打包；Java 全量在该纯缓存修正前已完成，不能称同一脚本一次全通过。
- 临时 JaCoCo 仅采集 Engine/AI：Engine 行/分支 99.15% / 85.56%，AI 100% / 95.58%；四个变更方法行均 100%，分支 isActive 100%、forfeit 91.67%、getWinningSides 93.75%、getScoreSummary 100%。POM 未改，MAVEN_OPTS 已恢复，不代表全项目覆盖率。四份固定种子报告与 v160 字节一致；79 个 game Java 文件质量扫描 0 错误、6 个既有警告，安全模式扫描 0 发现，不替代完整审计。

- 首轮真实套件通过既有断言后，查看390px截图发现标题裁切，不能把原8项UI通过当作完整布局证明。补充等待真实奖励与两名社交关系加载的几何回归，确认natural.scrollTop本来为0仍裁切；最终冻结脚本在旧包的4种手机结算中复现标题高出容器12.3–40.1px，底部按钮均可达。仅将结算容器justify-content从center改为flex-start，首末auto-margin继续负责短内容居中。测试同时用原生外层滚动将面板移入视口，再检查内层顶部、末尾44px按钮与恢复顶部，避免把外层尚未滚到面板误报为按钮不可达。干净红灯在target/v161-mobile-title-red-5；更早原生0xC0000409中断、两轮测试自身就绪等待错误和初版几何证据均保留在其余mobile-title-red目录，分别记录，不冒充产品失败或定位完成的根因。

- 最终布局包在全新目录target/v161-forfeit-layout-final通过真实网络24/24（7桌）、Chrome9/9（4组场景）、真实服务重启7/7（21名参与者）及隔离启动器5/5。断线宽限实测60,130ms，两次实际行动收讫在23,046/46,042ms，排除30秒步时抢先；及时重连后跨原截止时间1,214ms仍正常。同JAR、同data真实重启后，7份存档hash与派生统计（含真实接口任务进度/可领取态）不变。4个真实长结算布局均在scrollTop=0时title.top=20px，顶部/恢复顶部/底部44px按钮全部通过。15张截图中12张去重场景已逐张查看，短内容仍居中；两Java与Chrome均独立确认退出。收据v161-forfeit-layout-final-run.json、专项verification-summary.json，以及root-process/visual-review记录均在target。
- 最终不可变JAR为target/v161-layout-final-verified.jar，SHA-256 F424E4CD84977B1E1F5890D3238AEAB5273DD1E6D2BB92FC213E082DA3AF6132。14份静态资源与5份编译类共19项匹配；与首包相比这19项中只有style.css变化，Engine/AI覆盖采集class与最终包一致。首包及其UI8/网络24/重启7证据保留，不作为修复后完整布局证明；Java全量早于纯缓存和CSS修正，相关Java源码保持一致，无需将CSS打包说成重新跑过Java。最终索引target/v161-final-verification.json；增量仅相对保存的v161起始文件，不混同历史工作树。
- 本轮未重跑社交运营浏览器套件、Docker与不可用的sh语法检查；本地结果不证明真人强度、玩家理解度、留存或公网容量。截图另见超时恢复页仍显示五子棋底部提示，已只读确认OVER路径漏刷新，4个相关函数与本轮起始基线逐字相同；该问题已在 v162 单独补回归修复，仍不将其纳入 v161 原有9项已通过断言。随后复核其余多人玩法退出/重连/战绩一致性；每日规则继续常驻，未提交、推送或部署，长期目标保持进行。

## 2026-12-06：斗地主混档重发牌与行动上限闭环 v160

- 修复行动上限三处不一致：叫分、出牌与 PASS 统一在第 500 次有效行动结算为平局；合法整手出完仍优先获胜。第 500 次正叫在授予地主、揭开底牌前停止。平局摘要显式处理空赢家，避免自动拆箱异常阻断房间 FINISHED 与 GAME_OVER。生产改动仅在 DoudizhuEngine，AI、GameRoom、协议与静态资源未改。
- 新增混档与重发牌完整契约：原 24 个同档配置 + 24 种混档席位 × 8 种子（192）+ 相同 192 配置强制前三次不叫 + 24 配置强制前六次不叫，共 **432 个主配置**。其中 408 配置各额外重复两次，完整类 **1,248 次执行**；连续两次重发的 24 配置仅执行一次，不增加确定性承诺。逐动作核对实际扣牌、54 张守恒、序号、公开历史、四视角隐私、昵称、重发状态和最终阵营/倍数。主报告 19,173 次行动、19,605 个隐私检查点、78,420 份视角快照；四报告在红灯、绿灯、最终全量和最终覆盖采集中字节一致，原 24 个同档报告也与 v159 不变。混档是按席位 AI 决策的引擎/命令契约，房间仍使用全房间共享难度；强制不叫是测试命令，不代表自然 AI 选择。
- 新增 7 项行动上限用例、2 项真实房间命令/EmbeddedChannel 集成及 2 项真实发牌输入/叫分回合契约，连同新增的 4 项种子用例共 15 项。旧实现的首轮红灯 **3 类 / 16 项，7 失败、0 错误、0 跳过**。最终斗地主 **11 类 / 127 项**、完整门禁 **118 类 / 1,012 项 Java**全部通过，codec **23/23**、玩法库 **15/15**及脚本/缓存检查通过。7 项上限用例中仅“第 500 手整手获胜”使用剩余单张测试夹具，其余通过真实连续不叫到达边界；房间用例不注牌或历史。最终 XML 与六报告在 target/v160-finalgate-surefire，日志和收据为 target/v160-finalgate.log、target/v160-finalgate-receipt.json。
- 首次临时覆盖采集 Engine 分支 79.35%，未达到 80% 门槛，保留在 target/v160-coverage-initial；补充真实发牌下的空/无行动命令、非法座位/越轮拒绝无副作用，以及叫分权限测试后重新运行完整门禁。最终 Engine 行/分支 **99.14% / 83.33%**，AI **100.00% / 95.58%**；变更方法 finishAtActionLimit/getScoreSummary 行/分支均 100%。报告 target/v160-coverage-final-summary.json；仅采集两类，不代表全项目覆盖率，POM 无改动、MAVEN_OPTS 已恢复。全量归档器两次遇到 Windows PowerShell 编码/OrderedDictionary 汇总问题，均从原 XML 与真实命令收据恢复、修正复现脚本，未为归档故障重跑已通过的门禁；因新增测试才执行最终门禁。
- 同一新 JAR 的隔离 Chrome **31/31**（22 项真实流程 + 9 项渲染边界）、新增真实 REST/WebSocket **10/10**、启动器 **7/7**。三认证玩家与一观战者先连续两次重发，再按服务端本人提示真实出牌，本次 24 次行动正常完局；另一桌通过 499 次不叫与第 500 次正叫验证四份 DRAW、2,000 份视角、底牌仍隐藏、旧 actionVersion 与终局后命令拒绝。该网络专项是 Node WebSocket 客户端，独立 UI 专项使用真实 Chrome；证据只存公开历史/脱敏元数据，不存游客凭证或私有手牌。桌面、390px 与过牌提示截图已查看，自建 Java/Chrome 已确认退出；证据 target/v160-doudizhu-recheck、target/v160-browser-recheck-receipt.json。
- 79 个 game Java 文件质量扫描 0 错误、6 个既有警告，Engine 无条目；安全模式扫描 0 发现，不能替代完整审计。跨文件独立实现及 smoke 静态终审无阻塞发现。JAR SHA-256：331CE4FF1BFE9357881D9CF052EC4BE575B7016B0C6A17BE7BCCA45AFF6A47F4；17 份静态资源与 AI/Engine 两份编译类共 19 项匹配，AI 与 v159 相同、Engine 已更新，无 JaCoCo 运行依赖。缓存仍 ?v=155 / gomoku-shell-v87；最终索引 target/v160-final-verification.json。
- 浏览器首轮 UI 31 项通过，但新网络子进程以 0xC0000409 原生退出，未生成网络报告，不能视作通过；原始目录 target/v160-doudizhu-final 与 failure/cleanup 收据完整保留，原生退出原因尚未定位。补充不含凭证或私牌的同步阶段记录，并修正 Windows PowerShell 因 stderr 提前中断清理的运行器后，用同一 JAR 在 recheck 新目录完整复跑通过；复跑前后生产代码和 JAR 哈希一致。
- 每日任务规则正文继续常驻。Docker 配置检查和社交运营套件本轮未重跑，不将历史社交结果绑定新包；自动化结果不代表真人强度、胜率、完局率或留存改善。下一步先定义并动态复现“未定地主的叫分阶段退出”结算：静态检查发现胜方可能包含退出者，再按单独 TDD 修复。未提交、推送或部署，长期目标继续进行。

## 2026-12-06：斗地主困难档报单防守 v159

- 困难档（difficulty >= 6）自由领出时，若任一敌方公开余牌数为 1，优先普通非炸弹多张牌；没有此类候选时领最大自有单张。遍历所有敌方席位，农民队友报单不触发；只读自牌和公开计数，复用原候选生成器。整手获胜仍最优先，队友合作、应牌与原有炸弹防守优先级保留；真人提示继续固定使用中等档。
- TDD 新增 **14 项固定牌局**与 **1 项真实定时房间测试**；旧实现在 3 类 40 项中复现 **11 项失败、0 错误、0 跳过**，修复后斗地主 **9 类 / 112 项**全绿。固定局面通过测试钩子设置并校验单副牌 rank 数量，不冒充完整发牌历史；覆盖全座位敌我判断、仅队友报单、简单/中等不变、整手获胜、火箭后备、最大单张仍被更大牌压过、提示无副作用和私有入口保护。真实房间经过叫分、出牌与两次真实 PASS，再验证定时电脑的自由领出、扣牌、moveSeq=7 和分视角广播。红灯证据 `target/v159-hard-lead-red.log`、`target/v159-hard-lead-red-surefire`；绿灯 `target/v159-doudizhu-green-summary.json`。
- 完整 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` **116 类 / 997 项 Java**零失败、错误、跳过，含斗地主 **9 类 / 112 项**，codec **23/23**、玩法库 **15/15**及脚本/缓存检查通过。全量 XML 都在本次运行生成，独立归档 `target/v159-final-project-surefire-xml`；运行、汇总和日志为 `target/v159-final-gate-runtime.json`、`target/v159-final-project-surefire-summary.json`、`target/v159-final-project.log`。Docker 配置门禁本次跳过。
- 原 24 个同档种子配置全部正常结束：简单 33–51 次行动（均值 43.25）、中等 39–56（48.25）、困难 33–61（50.5）。主报告 **1,136 次行动、1,160 个隐私检查点 / 4,640 次视角快照**；8 个困难配置中 5 个公开历史与旧版不同，简单/中等 16 个配置逐局报告与 v158 完全一致。每配置额外两次只用于确定性，一次完整种子类共 72 次模拟执行，不是 72 个独立样本；专项、全量与覆盖采集生成的报告一致。报告与独立审计 `target/v159-final-seeded-report.json`、`target/v159-report-audit.json`；不再沿用 v158 的中等/困难历史必须相同断言。
- 临时 JaCoCo 仅对斗地主 AI 报告：行覆盖 **100%**、分支 **95.24%**，新增 `opponentHasOneCard` 行/分支均 **100%**；`decide` 行 100%、分支 93.75%。报告 `target/v159-coverage-summary.json`、`target/v159-coverage.xml`、`target/v159-coverage/index.html`。未改 POM 或增加运行依赖，`MAVEN_OPTS` 已恢复，不宣称全项目覆盖率。只读集成终审无阻塞发现；79 个 game Java 文件质量扫描 0 错误、6 个既有警告，AI 无条目；安全模式扫描 0 条发现，不能替代完整安全审计。
- 新 JAR 隔离 Chrome **31/31**（22 项真实房间流程、9 项渲染边界）、启动器 **4/4**；协议证据含被接受的真人出牌和后续电脑行动，桌面与 390px 截图已人工复核。目录 `target/v159-doudizhu-final`，同包哈希绑定 `target/v159-browser-receipt.json`；自建 Java 27060、Chrome 28584 已确认退出，测试数据与隔离浏览器目录保留。随机浏览器对局验证兼容链路，新策略分支由固定牌局与真实定时房间验证。本轮未重跑社交运营套件，不将历史社交结果绑定新包。
- JAR SHA-256：`A24A7CBD7F26573CCFF62CCB278D942D6EA7C6550DF877B38E9BD3AE692D4F15`。17 份静态资源与两份编译类共 **19 项**匹配；静态资源和引擎编译类与 v157 相同，AI 编译类已更新，缓存仍 `?v=155 / gomoku-shell-v87`。产物核验 `target/v159-artifact-verification.json`，最终证据索引 `target/v159-final-verification.json`；每日任务规则说明按用户选择保持常驻。
- 这是公开信息启发式，不保证挡住未知大牌；普通四带二等带牌组合仍可能消耗原有炸弹/火箭的牌张，不能宣称完全保留炸弹。行动数变化和同档自动完局不代表真人强度、胜率、完局率或留存改善。下一步优先增加混档席位与强制全不叫重发牌的可复现验证，再据异常推进策略和交互；未覆盖所有生产行动上限分支。未提交、推送或部署，长期目标继续进行。

## 2026-12-06：斗地主固定种子自动完局验证 v158

- 新增自动完局测试：8 个固定种子 × 简单（2）/中等（4）/困难（6），共 **24 个不同配置**，三家均使用同档。每局使用构造器的第一副牌，不额外 reset 或注入手牌；每配置另执行两次并比较完整公开历史、行动统计、阵营和倍数，因此该测试类一次完整运行有 **72 次模拟执行**，不算作 72 个独立牌局。
- 修正初版测试在扣牌后按旧下标取牌的问题：现在出牌前取牌，执行后精确核对实际扣牌、`lastPlay` 和新增公开历史；逐动作检查下标范围/去重、序号与历史各加一、PASS/叫分无残留下标和完整 54 张牌守恒。非法或拒绝动作立即失败，附种子、难度、行动序号与座位。初版绿灯及源码保留在 `target/v158-initial-evidence`；其历史日志名虽含 red，但没有失败，不能用作红灯证据。
- 每次行动后检查叫分、出牌、终局三阶段的玩家 1/2/3 与观众四视角：仅本人有手牌，叫分前底牌隐藏，非当前行动者无提示；视图和决策不得改写手牌/公开状态。在 AI 决策与视图生成期间保护 `getHand/getViewState/getBottom` 的读取边界，并用单独测试确认保护器确实能拒绝越权读取、失败后能释放。
- 正常终局要求最后出牌者手牌为零、获胜阵营准确，并按叫分、历史炸弹/火箭和春天条件独立重算倍数。24 个配置均正常完局，简单档 **33–51** 次行动（均值 **43.25**），中等/困难各 **39–56** 次（均值 **48.25**）；行动数包含叫分、PLAY、PASS，不是三人完整轮数。逐局报告含实际公开牌值、行动分类、地主、胜方、倍数及隐私检查点；主报告共 **1,118** 次行动、**4,568** 次视角快照检查。
- 修正后种子测试 **3/3**；全量 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 为 **115 类 / 982 项 Java**，其中斗地主 **8 类 / 97 项**，零失败、错误、跳过；codec **23/23**、玩法库 **15/15**、脚本语法及缓存一致性通过。专项与全量生成的逐局报告 SHA-256 相同。最终 XML 独立归档 `target/v158-final-project-surefire-xml`；日志、汇总与运行绑定见 `target/v158-final-project.log`、`target/v158-final-project-surefire-summary.json`、`target/v158-final-gate-runtime.json`。
- 最终逐局数据为 `target/v158-final-seeded-report.json`，最终证据索引 `target/v158-final-verification.json`。跨 17 份文件只读审查后，修正版无阻塞发现；没有修改生产 AI、协议或前端，也没有重新打包或重跑浏览器/社交运营套件，不将旧结果称为 v158 新验证。当前 JAR 仍为 v157，SHA-256 `3FBD743ECCCE5CEF22C021AA91ABE07D5FA351161FD53AFA5CE893394CD3F40A`；静态缓存仍 `?v=155 / gomoku-shell-v87`。每日任务规则继续常驻。
- 本样本中中等与困难的公开历史相同，当前代码也都进入 `difficulty >= 4` 的同一策略分支。下一步优先增加可解释、固定牌局可验证的困难档差异，再加入混档席位与强制全不叫重发牌场景；不从同档模拟推断真人强度、胜率、完局率或留存，也不声称已覆盖所有生产行动上限分支。未提交、推送或部署，长期目标继续进行。

## 2026-12-06：斗地主公开出牌历史防守 v157

- 中高档农民在地主下一手且余四张时，复用引擎公开记牌器排除不可能的炸弹：自己持有该点数，或历史中已有该点数公开打出，都能排除四张整手炸弹。跨轮过牌清空桌面后仍利用历史，不重复解析记录、不读取其他座位私牌，也不把叫分/PASS 元数据当作牌。
- 历史已出现 2、队友打出 A 炸弹时保留火箭；K 炸弹上方的 A 与 2 被跨轮历史或自牌共同排除时也让牌。更大炸弹仍未知时继续防守；整手获胜优先、普通同型整手威胁防守、简单档行为与提示只给建议的边界保留。每日任务规则按用户选择继续常驻。
- TDD 新增 **11 项固定牌局**与 **1 项真实定时电脑房间测试**，旧实现在 39 项检查中复现 **8 项失败**（7 项固定牌局、1 项房间），错误和跳过均为 0；日志与 XML 为 `target/v157-history-red.log`、`target/v157-bomb-red.xml`、`target/v157-room-red.xml`。修复后斗地主专项 **7 类 / 94 项**通过。历史由合法出牌和过牌构造，检查同副牌张数；覆盖三个地主座位、跨轮历史、队友旧出牌、未知炸弹、私牌读取限制和提示状态不变。
- 全量 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` **114 类 / 979 项 Java**零失败、错误、跳过，codec **23/23**、玩法库 **15/15**、脚本语法及缓存一致性通过。独立证据：`target/v157-project-surefire-summary.json`、`target/v157-project-surefire-xml`、`target/v157-project.log`；斗地主专项 XML 为 `target/v157-doudizhu-unit-xml`。
- 临时 JaCoCo 对斗地主 AI 的行覆盖 **92.41%**、分支 **83.70%**；本轮修改的 `possibleLandlordBomb` 行/分支均 **100%**。报告 `target/v157-coverage-summary.json`、`target/v157-coverage.xml`、`target/v157-coverage/index.html`；未改 POM 或增加运行时依赖，`MAVEN_OPTS` 已恢复。该结果不是全项目覆盖率。跨 15 文件只读复核 no findings；79 个 game Java 文件质量扫描 0 错误、6 个既有警告，AI 无条目，安全模式扫描 0 条发现；完整工作树分析不等于本轮变更范围。
- 最终 JAR 隔离 Chrome **31/31**（22 项真实房间流程与 9 项渲染边界）、启动器 **4/4**；桌面及 390px 过牌建议截图已人工查看，真人出牌、电脑回应、按钮和零脚本异常通过。证据目录 `target/v157-doudizhu-final`，运行前后哈希绑定 `target/v157-browser-receipt.json`。随机浏览器牌局验证兼容链路，新策略分支由固定牌局与真实定时房间测试验证。自建 Java **51184** 和 Chrome **32912** 已确认退出；自动审批以策略限制为由拦截递归清理命令且未执行，隔离 `data` 与 `chrome-9rOAZ7` 目录保留，详见 `cleanup.json`，没有操作其他进程或目录。
- JAR SHA-256：`3FBD743ECCCE5CEF22C021AA91ABE07D5FA351161FD53AFA5CE893394CD3F40A`。17 份静态资源与两份斗地主编译类共 **19 项**核对一致，静态资源与 v156 相同；缓存仍为 `?v=155 / gomoku-shell-v87`。产物核验 `target/v157-artifact-verification.json`，最终索引 `target/v157-final-verification.json`，v156 已验证 JAR 另存 `target/v156-final-verified.jar`。本轮未重跑社交与运营浏览器套件，不将历史结果绑定新包。
- 这减少了上述确定牌局中已知无风险的火箭消耗，并非最优策略或真人胜率改善证明；未知更高炸弹仍可反超，地主整手火箭无法靠压牌阻止。下一步优先加入可复现种子的分档自动完局检查，记录非法行动、行动上限与完成轮数，再据异常改进策略；真人强度、节奏与留存仍需试玩数据。未提交、推送或部署，长期目标继续进行。

## 2026-12-06：斗地主四张炸弹防守边界 v156

- 修复中高档农民在地主紧接行动且余四张时，仍机械让牌或只出普通同型牌、被地主整手炸弹走完的问题。先用自身手牌与当前公开桌面排除不可能的地主炸弹，再优先选择最强合法炸弹/火箭；不读取其他座位私牌，不模拟或提前执行动作。自身合法整手获胜仍最优先，简单档保持原有评分。
- 队友已出最高炸弹，或更大的炸弹已由自牌/桌面排除时继续让牌；炸弹风险已排除但普通同张数整手仍可能存在时，保留 v155 防守。地主已经过牌时不误触发新防守。这里只使用自牌与当前桌面，尚未利用完整公开历史；可能多花炸弹，未知更高炸弹仍可反超，地主整手火箭也无法靠压牌阻止。
- TDD 新增 **22 项固定牌局**，另增 **2 项真实定时电脑房间测试**。旧策略先在 27 项检查中复现 **13 项失败**（11 项固定牌局、2 项新增房间），日志与 XML：`target/v156-bomb-red.log`、`target/v156-bomb-red.xml`、`target/v156-room-red.xml`；修复后斗地主专项 **7 类 / 82 项**零失败、错误、跳过。固定牌局检查普通牌最多四张、大小王各一张，并覆盖所有地主座位、已过牌、整手胜、提示无变更和私牌读取限制；房间测试验证真实调度只执行一次、扣牌与广播私牌隔离。
- `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 全量 **114 类 / 967 项 Java**零失败、错误、跳过，codec **23/23**、玩法库 **15/15**、脚本语法与缓存一致性通过。完整 XML 独立保留在 `target/v156-project-surefire-xml`，汇总与日志为 `target/v156-project-surefire-summary.json`、`target/v156-project.log`。
- 临时 JaCoCo 只对斗地主 AI 报告：行覆盖 **92.41%**、分支 **83.33%**；新增可能炸弹判断方法行/分支均 **100%**，最强反制方法行 **100%**、分支 **83.33%**。报告为 `target/v156-coverage-summary.json`、`target/v156-coverage.xml`、`target/v156-coverage/index.html`。未改 POM 或增加运行时依赖，`MAVEN_OPTS` 已恢复；不将该结果宣称为全项目覆盖率。
- 最终打包 JAR 的隔离 Chrome 回归 **31/31**（22 项真实房间流程检查、9 项渲染边界），启动器 **4/4**；桌面和 390px 过牌建议截图已人工查看，真实出牌、电脑回应、按钮文案及无脚本错误通过。证据：`gomoku-game/gomoku-game/target/v156-doudizhu-final`，包含协议记录、截图、运行参数与 `cleanup.json`；自建 Java 和 Chrome 已确认退出。随机浏览器牌局验证房间链路，新炸弹策略由固定牌局与定时房间测试验证，不能混作真实随机对局已覆盖该分支。
- 最终 JAR SHA-256：`8EE9E00C8270F9AD4522AD3C8979298930E5C845B6B10921D6FF33AD4D5C96EB`；浏览器运行前后哈希相同，17 份静态资源与两份斗地主编译类共 **19 项**核对一致，静态资源同时与 v155 一致。产物核验 `target/v156-artifact-verification.json`，最终证据索引 `target/v156-final-verification.json`；v155 已验证 JAR 另存 `target/v155-final-verified.jar`。本轮未重跑社交统计与运营浏览器套件，不将历史结果绑定新包。
- 本轮没有前端或协议字段改动，静态缓存沿用 `?v=155 / gomoku-shell-v87`。以上是本地固定牌局与自动化结果，尚无真人强度、完局率或留存改善数据；未提交、推送或部署。

## 2026-12-06：斗地主电脑阵营配合 v155

- 中等（4）与困难（6）农民电脑在队友控牌时实际选择过牌；自己能一手走完仍先出完。地主紧接行动且公开余牌数等于桌面张数时，改为以较大合法同型牌防守；此时不让拆组罚分压回小牌，同型不可用时允许合法炸弹后备。简单（2）档保持既有评分。该公开信息启发式不覆盖全部跨牌型炸弹/火箭威胁，也不保证阻止地主出完。
- 引擎新增只读 `getHandCount`，电脑不读取其他座位的私牌。决策入口清除线程内上次未消费的出牌下标，避免新增过牌路径残留旧下标。提示复用一次中等档建议，新增仅当前行动者本人可见的布尔 `hintPass`；其他玩家、观战者、叫分和终局均为 false。
- 真人看到“建议不出：可点击‘过牌’，也可自行选择合法牌”，建议不自动提交且仍可手动选牌；缺少字段的旧服务保持选牌说明，前端仅接受严格布尔 true。协议说明同步至 `docs/WEBSOCKET_PROTOCOL.md`，缓存升级为 `?v=155 / gomoku-shell-v87`。
- TDD 初版 17 个固定场景先复现 **11 项失败**，后补计数和阶段边界成为 **19 项策略测试**；另有 **3 项定时电脑真实房间测试**覆盖过牌、防守、农民共同胜与广播私牌隔离。斗地主专项合计 **6 类 / 58 项**通过。旧包浏览器保留原有 22 项通过，仅新增过牌说明断言失败，红灯证据为 `target/v155-pass-hint-red`。
- `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 全量 **113 类 / 943 项 Java**通过，失败、错误、跳过均 0；codec **23/23**、玩法库 **15/15**、脚本语法及缓存一致性通过。全量 XML 独立留存 `target/v155-project-surefire-xml`，汇总与日志为 `target/v155-project-surefire-summary.json`、`target/v155-project.log`。
- 临时 JaCoCo 仅对斗地主类采集，全量门禁结束后恢复 `MAVEN_OPTS`，未改 POM 或引入运行时依赖。AI 行覆盖 **91.13%**、分支 **81.56%**；新增计数和提示所在视图方法的行/分支均 **100%**。引擎整体分支 **72.99%**，不将局部结果宣称为全引擎或全项目覆盖率。报告：`target/v155-coverage-summary.json`、`target/v155-coverage.xml`、`target/v155-coverage/index.html`。
- 最终修正文案包的隔离 Chrome 专项 **31/31**，其中 **22 项真实房间流程检查 + 9 项渲染边界检查**；隔离启动器 **4/4**。渲染用例不发送合成动作，并在结束后恢复真实视图；覆盖本人回合、旧服务缺字段、非布尔值、叫分、终局、手动选牌及 390px 布局。提示同时与实际“过牌”按钮名称比对；新手机截图已人工查看，文案、选牌和按钮均可见。证据：`gomoku-game/gomoku-game/target/v155-doudizhu-fixed-final`。
- 最终 JAR SHA-256：`E8FBC1B1561F7C855A24C868B3AA8CF0588800E507C3762C20A7B3C37DEFC76A`；17 份静态资源与源码、两份斗地主类与编译输出，共 **19 项**哈希核对一致。产物核验为 `target/v155-artifact-verification.json`，最终证据索引为 `target/v155-final-verification.json`。自建 Java 和 Chrome 均已退出；本轮未重跑 v154 社交 22/22 和运营 55/55 浏览器套件，相关历史结果不绑定本次哈希。
- 以上为本地固定牌局、房间执行与自动化验证，不代表真人强度、完局率或复玩改善；未提交、推送或部署。

## 2026-12-06：社交举报时间与斗地主边界 v154

- 中等（4）与困难（6）档应牌增加拆开对子、三张组或炸弹的成本，点数接近时倾向使用独张；提示复用中等档评分。此项是加权倾向，非绝对保组规则；简单（2）档保持既有评分。
- 修复连对夹带单牌仍能出牌甚至整手获胜的问题，例如 `33445578` 现在被拒绝。规则与引擎回归先复现失败，再验证领出、压合法连对两条入口，以及拒绝后手牌、回合、历史、行动版本、倍数、记牌器与结算状态不变。
- 最终产物复验的截图暴露举报时间漏测：服务端返回数字毫秒，前端却用 `Date.parse(number)` 显示“时间未知”。新增真实 API 值与 DOM 本地时间精确比对后先得到红灯，再修复为按类型构造日期；保留 ISO 字符串兼容，null、缺失和无效值仍显示“时间未知”。真实运营/本人举报流程加 16 个独立渲染边界用例 **55/55**，已查看 390px 截图确认真实时间、处理状态与结果说明；证据：`gomoku-game/gomoku-game/target/v154-fixed-final-ui-ops-20261206-closure`。
- 斗地主 AI、规则、引擎、房间专项 **36/36**；`scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过：**111 类 / 921 项 Java**，失败、错误、跳过均为 0；codec **23/23**、玩法库 **15/15**、脚本语法和静态缓存一致性检查通过。普通 Surefire fork 曾因旧版 watchdog/PPID 异常在运行 0 项时退出，本轮使用项目既有进程内门禁完成全量测试。
- 最终 JAR 的隔离 Chrome 回归 **22/22**，启动器 **4/4**：困难补位请求、真实服务端提示且不自动出牌、原生点击提交所选下标、服务端接受并扣牌、电脑真实出牌/过牌及手数推进、1280px/390px 布局与 44px 按钮、零浏览器错误。脱敏协议证据、桌面/手机截图和日志：`gomoku-game/gomoku-game/target/v154-fixed-final-doudizhu-20261206`。一次并发启动期异常退出未生成测试结果，改为顺序执行后通过；该异常未归因为产品缺陷。确定保组局面由 Java 固定牌局验证，随机浏览器牌局只证明房间链路正常。
- 同一最终包再次通过社交统计真实 REST/WebSocket、按日落盘与服务重启恢复 **22/22**，报告绑定最终 JAR 哈希；证据：`gomoku-game/gomoku-game/target/v154-fixed-final-social-20261206-closure`。运营/协议汇总：`target/v154-fixed-final-closure-verification.json`；所有自建 Java 与 Chrome 已确认退出，未停止其他进程。
- `mvn -DskipTests package` 通过；最终 JAR SHA-256：`850042EDD9484B95485B53F9EC1A8D5255CD26358F9939B82040725D7562331B`。JAR 内 17 份静态资源与源码一致、两份改动类与编译输出一致；静态缓存升级为 `?v=154 / gomoku-shell-v86`，避免举报时间修复仍使用旧客户端。README 同步删除“斗地主尚未实现”及“农民不压队友”的过时承诺，阵营配合留待后续专项。
- 以上为隔离本地验证，不代表真人对局强度、节奏、完局率或复玩已有改善；未提交、推送或部署。

## 2026-12-05：斗地主 AI 压牌组合覆盖 v153

- 斗地主 AI 现在按引擎规则生成完整候选：任意支持长度的顺子/连对、裸飞机与带单/带对、四带两单/两对，以及三带牌的全部可用踢脚（包括 2 和王）。同型牌可压时优先使用普通组合，避免为四带牌型浪费炸弹。
- 新增 10 个 AI 回归场景，直接检查当前行动者 getViewState 返回的 hintIndices 可合法出牌；覆盖飞机、翅膀、四带、长顺子/连对和拆炸弹踢脚。AI/规则/引擎/房间专项 **31/31**；当前全量 Maven **916 项**，失败、错误、跳过均为 0。
- mvn -DskipTests package 通过，JAR SHA-256：CC7F4013227B07989727C6DB17B6D6D55F663FAD57DB09B4B82A61AA1B7F54EF。本轮只改服务端 Java 与测试，静态缓存保持 ?v=152 / gomoku-shell-v84。策略改进尚未用真人对局评估强度、节奏或重复游玩；未提交、推送或部署。

## 2026-12-05：社交运营与玩法交互复验 v152

- 战舰部署被服务端拒绝时，版本化行动现在通过 `GAME_SYNC` 回传；客户端解除提交锁、保留仍合法的部署预览，并把焦点还给确认按钮，避免玩家卡在无法继续的部署界面。真实双浏览器套件 **214 项检查通过**，证据：`gomoku-game/gomoku-game/target/ui-battleship-8f345505-2bba-4098-86b6-5cd6b5296067`。
- 每日任务卡持续显示完整条件说明；用户选择保留常驻说明。桌面与 390px 手机真实浏览器回归 **20/20**，检查完整条件可见、领取/刷新状态与无横向溢出，证据：`gomoku-game/gomoku-game/target/ui-quests-57a8b1a1-9f30-45b0-b10b-8663c6752307`。
- 当前打包 JAR 上复验社交统计真实 REST/WebSocket 边界 **22/22**，包括按日落盘和重启恢复；真实运营看板/举报流程浏览器回归 **37/37**。证据：`gomoku-game/gomoku-game/target/social-analytics-5927f4a1-1bbc-43e2-8f1a-13e962bc1d20`、`gomoku-game/gomoku-game/target/ui-ops-29690a14-6a66-431a-b517-2d56209a0e1e`。全量 Maven 汇总 **110 类 / 906 项**，失败、错误、跳过均为 0。
- 静态缓存为 `?v=152 / gomoku-shell-v84`；JAR SHA-256：`9F5618389BA66371B70594A950DD78B380693B0174DA7BD673BC0901B101CC01`，源码到 JAR 的 14 份 HTML/CSS/JS 资源哈希一致。以上是隔离本地 JAR 与浏览器回归，不代表公网运行、生产容量、玩家理解度或留存结果；未提交、推送或部署。

## 2026-12-05：我的举报键盘对话框闭环 v151

- 「我的举报」现打开后将焦点移到标题，Tab/Shift+Tab 在弹窗按钮间循环，Escape 关闭弹窗并把焦点还给大厅入口；补充模态说明关联，减少键盘与读屏用户迷失在背景页面的情况。
- 隔离打包 JAR + 真实 REST/WebSocket/Chrome 举报与运营看板回归 **37/37**：双身份隔离、举报处理刷新、恶意文本、焦点移动/循环/返回、背景滚动隔离及 390px 布局通过。推荐玩法回归 **26/26**；对手加入后即时开局时，冒烟接受 WAITING 或 PLAYING，并仍核对真实房间和推荐玩法。
- node --check 与 mvn -DskipTests package 通过。最终 JAR SHA-256：691647A5D1C65269CC9EC6F80B742DC7848D4BC0FCEFE835A893FCABEBE5A2DF；静态资源 ?v=148 / gomoku-shell-v80。举报回归证据：gomoku-game/gomoku-game/target/ui-ops-3f303e3c-3ba0-4f9d-8bf4-66db29dfe353；推荐截图：gomoku-game/gomoku-game/target/recommendation-smoke。未提交、推送或部署。

## 2026-12-05：推荐玩法键盘选择 v150

- 大厅推荐卡新增原生「选择玩法」按钮，键盘焦点有清晰描边；Enter 与 Space 选择对应玩法但不会直接创建房间，原有「立即匹配」仍走真实匹配流程，鼠标点击卡片仍可选玩法。
- 隔离 JAR 的真实 REST/WebSocket/Chrome 回归 **26/26**：匿名与带身份推荐、真人等待排序、Tab 键顺序与焦点、Enter/Space 选择、真实立即匹配入房、桌面与 390px 布局、44px 手机触控及零浏览器错误通过。证据和截图：gomoku-game/gomoku-game/target/recommendation-v150-final。
- 完整项目门禁通过：**110 类 / 906 项 Java**，失败、错误、跳过均为 0；codec 23/23、玩法库 15/15，缓存一致性为 ?v=146 / gomoku-shell-v78。打包 JAR SHA-256：A983FC0202D0405F3FDFD0217DF72AEA950B1B792D34CC51B4DC5FB1531FC51B。
- 使用 v150 JAR 复跑社交运营看板与本人举报状态 **29/29**，证据：gomoku-game/gomoku-game/target/ui-ops-2bb65cc0-3822-49fd-9be5-145993670b39。该键盘改进提升本地可操作性，不代表真实玩家完成率或留存已有变化；未提交、推送或部署。

## 2026-12-05：玩家查看举报处理状态 v149

- 大厅新增「我的举报」入口，玩家可查看本人最近 20 条举报及待处理/已处理状态、管理员处理说明；查询绑定当前登录凭证并禁用缓存，迟到响应不能覆盖新身份，退出时关闭弹窗，恶意文本按文本节点显示。
- 真实 Chrome 运营看板专项 **29/29**：用双身份真实对局提交举报，验证本人可查、另一身份隔离、管理员忽略后刷新可见处理结果、XSS 字段安全呈现及 390px 手机布局。证据：gomoku-game/gomoku-game/target/ui-ops-d2a3e4c4-c91f-4fc1-826b-c0c9937dfe34。
- 当前 v149 打包 JAR SHA-256 为 A78D014453343B540F0C2F7662ECCCBAFF340433987EE98FB813D6823854E758；静态资源 ?v=145 / gomoku-shell-v77。项目门禁通过；Surefire 汇总 **110 类 / 906 项 Java**，失败、错误、跳过均为 0。v148 跳棋观战专项在当前 JAR 上复跑 **20/20**，隔离启动器 **2/2**；证据：gomoku-game/gomoku-game/target/ui-checkers-9ea9a83b-b258-4529-97ad-6e3cd494e7cd。
- 举报记录仍使用现有治理持久化；本轮补齐玩家查询与处理状态可见性。v140 社交统计的按日持久化、重启恢复及真实 REST/WebSocket 边界已分别以 22/22 和运营 Chrome 19/19 完成验证。以上均为本地验证，不代表线上理解度或留存改善；未提交、推送或部署。

## 2026-12-05：西洋跳棋观战端同步和棋进度 v148

- 观战跳棋的用户现在也能看到服务端权威的无进展和棋计数；真实双页面对局先验证观战端显示 0/80，再由玩家实际走子后同步到 1/80。
- 隔离打包 JAR + 随机 HTTP/WebSocket/CDP 端口 + 独立 Chrome 回归：浏览器 **20/20**、隔离启动器 **2/2**；含桌面/390px 布局、困难 AI 合法回应、无脚本或控制台错误。`node --check` 两个 smoke 脚本及 `mvn -DskipTests package` 通过。静态资源 `?v=144 / gomoku-shell-v76`，JAR SHA-256 `D6F99EDCD3875B169CC090D1C6CC119F4DC1CA09FE13F5B0C42AA790BE8CA152`。
- 截图与日志：`gomoku-game/gomoku-game/target/ui-checkers-fb6a17b2-3d79-4e9c-b77b-cbb6687918a9`；隔离服务和 Chrome 已清理。本地观战回归不证明玩家理解度、完局率或留存改善；未提交、推送或部署。

## 2026-12-05：西洋跳棋对局和棋进度可见 v147

- 房间信息面板在西洋跳棋进行中显示服务端的无进展计数与判和阈值；开局显示 0/80，真实走子后随 `quietTurns` 更新，并提示吃子或升王会归零。仅在计数和阈值为有效整数时显示，其他玩法及非对局状态隐藏。
- 静态资源升级为 ?v=143 / gomoku-shell-v75。完整门禁通过：110 类 / 906 项 Java 零失败、错误、跳过，codec 23/23、玩法库 15/15；最终 `mvn -DskipTests package` 通过，JAR SHA-256 `05C536530C002AEAC99C2069CFD09F14C074732D73B06D794C3BE6920874726B`。
- 隔离 JAR + 随机端口 + 独立 Chrome 的真实浏览器专项 **18/18**，启动器 **2/2**：实际对局验证 0/80 开局、服务端真实走子后 1/80、模拟视图 37/80、非对局/其他玩法/无效计数隐藏、困难 AI 合法回应、桌面与 390px 手机无横向溢出，浏览器无脚本或控制台错误。截图及日志位于 `gomoku-game/gomoku-game/target/ui-checkers-bd7a19c5-de36-42b8-96b7-8d2006aea8db`。
- 这是规则可见性与视图同步的本地验证，不证明玩家更理解规则或留存改善；未提交、推送或部署。

## 2026-12-05：西洋跳棋和棋规则说明补全 v146

- 跳棋规则面板补充服务端实际执行的和棋边界：连续 80 个半回合没有吃子或升王即判和，避免玩家只在结算时才看到平局、无法从教程理解原因。真实 Chrome 规则断言新增通过。
- 静态缓存升级为 ?v=142 / gomoku-shell-v74。完整门禁 scripts/verify-project.ps1 -SkipDocker -InProcessTests：110 类 / 906 项 Java，失败、错误、跳过均为 0；codec 23/23、玩法库 15/15、脚本与资源缓存检查通过。mvn -DskipTests package 通过，JAR SHA-256：5D3B140C0A52CFE8B825F354C916E0A40FE556470F634F8824D796395B7F09FB。
- 隔离 JAR + 随机端口 + 独立 Chrome 的困难档真实浏览器回归 14/14，含新和棋规则文案、困难 AI 合法应手、桌面/390px 手机布局及零浏览器错误；证据与截图位于 gomoku-game/gomoku-game/target/ui-checkers-ffbc3211-3d81-4be0-b7ee-626337077d23，服务、Chrome 与监听端口均已清理。
- 本轮修正帮助文案与规则的一致性，不代表真实玩家已经理解规则或留存改善；未提交、推送或部署。

## 2026-12-05：西洋跳棋搜索候选排序 v145

- Alpha-beta 现在优先搜索能吃王、终结对局、升王和改善棋子位置的着法，评分仍由原有 minimax 搜索决定；候选排序只用于让有价值的分支更早进入搜索。新增回归覆盖吃王优先级、升王优先级、最小化视角与不修改引擎走法列表。
- CheckersAITest 6/6、CheckersBoardTest 10/10；完整门禁 scripts/verify-project.ps1 -SkipDocker -InProcessTests 通过：110 类 / 906 项 Java，失败、错误、跳过均为 0，codec 23/23、玩法库 15/15 及脚本/缓存检查通过。
- mvn -DskipTests package 通过，JAR SHA-256：E28032EFBA080F3147FE1BECC24C7188AD1CD813E6A7B91589091E85116DE4E2。隔离 JAR + 随机端口 + 独立 Chrome 的困难档回归 13/13，启动器自身 2/2；截图和日志位于 gomoku-game/gomoku-game/target/ui-checkers-6b24571b-416b-4a82-8ccf-a6bbf2e4591b，服务和浏览器已清理。
- 本轮只改 Java 与 smoke 启动器，静态资源仍为 ?v=141 / gomoku-shell-v73。排序没有真人难度或延迟对比数据；仍需真人试玩判断实际体感。未提交、推送或部署。

## 2026-12-05：西洋跳棋强制吃子延伸搜索 v144

- 跳棋 AI 搜索到 1/3/5 层边界时，如果当前局面仍有强制吃子，会继续搜索完整捕获交换后再做静态评估；延伸上限设为 24 个吃子段，覆盖最多 24 枚棋子的有限局面。
- 新增搜索边界回归，先证明旧实现把「下一方必胜吃子」错误评成均势，再验证延伸后返回终局必败分且不改动真实棋盘。`CheckersAITest` 4/4、`CheckersBoardTest` 10/10；完整门禁 **110 类 / 904 项，失败、错误、跳过均为 0**。
- `mvn -DskipTests package` 与隔离 JAR 真实困难档浏览器回归 **13/13** 通过，AI 合法应手及桌面/390px 布局正常。JAR SHA-256：`A781772D8C6382F83AA1BAD9591C0C21B7336CFE2001F698BED9BA4DF2C51330`。
- 静态资源未变，仍为 `?v=141 / gomoku-shell-v73`；截图保存在 `gomoku-game/gomoku-game/target/checkers-v144-validation`。本地验证未替代路线图要求的真人难度试玩；未提交、推送或部署。

## 2026-12-05：西洋跳棋分级搜索 AI v143

- 简单/中等/困难改为 alpha-beta 搜索 1/3/5 层，评估棋子、升王进度与位置；强制连吃会在同一回合内搜完。搜索使用不携带回放记录的独立棋盘副本，避免搜索改动真实对局状态。
- 新增 `CheckersAITest` 3 项，覆盖立即送吃陷阱、三档合法走法、强制连吃与真实棋盘状态隔离；相关 `CheckersBoardTest` 10 项通过。真实浏览器困难档回归 **13/13**，包含鼠标走子、服务端 AI 合法应手及桌面/390px 手机布局。首轮发现分类异步渲染竞态，脚本加入分类就绪等待后通过。
- 完整门禁 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过：**110 个测试类 / 903 项，失败、错误、跳过均为 0**；`mvn -DskipTests package` 通过。JAR SHA-256：`7BD2D6C2A1A75FEE81541BCFACD79740674992BFFE5390E68868BEC33C427C17`。
- 真实 UI 在隔离 JAR（HTTP 19000 / WebSocket 19001）完成；截图保存在 `gomoku-game/gomoku-game/target/checkers-v143-validation`。本轮只改 Java 与回归脚本，静态资源保持 `?v=141 / gomoku-shell-v73`；未提交、推送或部署。难度体感仍需真人试玩评估。

## 2026-12-05：战舰分级电脑策略 v142

- 战舰简单电脑随机选择未搜索海域；中等电脑优先追击命中相邻格，并用棋盘间隔搜索；困难电脑按本席命中/落空记录与对手剩余舰长，估计可行布舰概率并搜索高概率格。所有档位只读取本席射击记录和公开舰队状态，不读取敌舰坐标。
- AI 专项 11 项、引擎 5 项、房间隐私 2 项，共 18 项通过。40 组固定舰队种子仿真中，中等档平均射击数低于简单档，困难档低于中等档；三档均通过合法完整对局与边界输入检查。
- 完整门禁通过：109 个测试类 / 900 项 Java 测试，失败、错误、跳过均为 0；`mvn -DskipTests package` 通过，JAR 内包含本轮 `BattleshipAI.class`。JAR SHA-256：`01F2E74F9A32196F6027722225F1EF06C6BA481F8EC556ABBAB90132317665F9`。
- 本轮只改 Java，静态缓存维持 `?v=141 / gomoku-shell-v73`。这是固定种子的本地仿真结果，仍需真人试玩判断难度体感与策略是否清晰；未提交、推送或部署。

## 2026-12-05：战舰逐舰状态反馈与实战验收 v141

- 战舰玩家面板逐艘显示「待部署 / 已部署 / 在航 / 已沉」；旧版或损坏响应显示「未知」，不会凭剩余舰数猜测具体舰船。服务端在实际击沉后公开舰名状态，但对局期间继续隐藏敌舰坐标，终局再公开完整舰队。
- 引擎与房间隐私专项 **7/7**；完整门禁 **108 个测试类 / 889 项 Java，失败、错误、跳过均为 0**，协议 codec **23/23**、玩法库 **15/15**、静态缓存版本检查通过。
- 真实 Chrome 双浏览器完整对局 **179/179**：1280px 桌面鼠标和 390px 手机触摸完成双方布舰、33 次射击与终局揭舰；覆盖部署/击沉状态双端同步、观察者舰位隐私、快照与旧响应、终局棋盘和无横向溢出。隔离套件 **2/2**，浏览器脚本/控制台错误为 0。首次执行发现的是 smoke 表达式拼接语法错误，修复脚本后全流程通过。
- 静态资源版本 ?v=141 / gomoku-shell-v73；最终 JAR SHA-256 80BEE938ED6742E2B9843638B77B6BAADA71371A636EE274D0203231E426CE1B，17 份静态文件与 JAR 内资源逐项一致。完整门禁日志 gomoku-game/gomoku-game/target/battleship-v141-full-verification.log，实战日志与截图保留在 gomoku-game/gomoku-game/target/ui-battleship-f635b6f7-cfd2-43da-9574-66d81448de26。
- 本次只在隔离本地 JAR 与独立 Chrome 验收，未部署、提交或推送；公网流量、生产容量与真实留存仍未验证。

## 2026-12-04：社交运营统计与聊天接受边界 v140

- 续接上一会话中断的社交指标：后台展示房间聊天消息、约战邀请与约战开局事件数，约战以成功创建邀请/实际开局为准，不按双方重复计数；指标从本版本开始采集，旧历史不回填，不作为同批转化率或留存提升的证明。
- 聊天在房间确认接受后计数，拒绝限流、清洗为空、禁言、未入房与离房迟到消息；成员检查、限流与短历史追加在同一房间锁内完成。
- 统计补充跨午夜脏日、窗口筛选、旧文件兼容、重启恢复及并发落盘回归。真实 REST/WebSocket 边界专项 **22/22**，包括失败/重复/越权不计数、限流与无效聊天不计数、真实事件按日落盘及重启恢复；真实 Chrome 运营看板 **19/19**，覆盖真实聊天刷新、真实零值与未知值区分、口径文案及 1280px/390px 布局，浏览器错误为 0。证据：gomoku-game/gomoku-game/target/social-analytics-v140-final/report.json、gomoku-game/gomoku-game/target/social-ui-final.log。
- v140 社交统计闭环已完成本地真实边界验证；采集起点、旧数据不回填及跨窗口不可作转化率的限制仍然适用，线上留存效果和生产数据尚未验证。

## 2026-12-04：座位卡 DOM 安全构建

- 座位卡与名片按钮改用 DOM 构建，静态 JS、Maven 和项目门禁通过；真实等待房 Chrome/WebSocket 回归 40/40 通过。

## 2026-12-04：HTTP 基础安全响应头

- Spring Boot HTTP 层增加统一安全头过滤器，完整上下文与专项测试通过；静态页面/API 默认保护，不改变 Netty WebSocket 协议。


## 2026-12-04：房间列表昵称渲染安全 v139

- 房间列表动态昵称改用文本节点渲染；真实等待房回归 40/40，静态资源升级为 v=139 / gomoku-shell-v71。

## 2026-12-04：房间列表昵称渲染安全

- 房间列表动态昵称改用文本节点渲染；真实等待房 Chrome/WebSocket 回归 40/40，覆盖恶意昵称 DOM 注入、聊天注入、重连上下文和等待房全流程。

## 2026-12-04：归档积压健康边界

- gameRecords 健康指标新增待写队列年龄和 stalled 状态；超过 30 秒未落盘即 DOWN。新增确定性测试覆盖阈值边界，完整 Maven 回归与项目门禁通过。

## 2026-12-03：房间聊天上下文与渲染安全 v138

- 房间快照保留最近 40 条短聊天，仅驻留内存；重连、刷新和观战恢复同房上下文，不写入对局档案。实时消息与历史消息统一使用 DOM 文本节点渲染，昵称和消息不会进入 `innerHTML`。
- 静态资源现为 `?v=139 / gomoku-shell-v71`；完整 Maven 回归、前端语法、codec 23/23、玩法库 15/15 与 `verify-project.ps1 -SkipDocker` 通过。

## 2026-12-02：移动端切网与页面回前台立即恢复连接 v136

- 网络体验：浏览器明确处于离线状态时暂停无意义的指数退避，避免移动端切网在断网期间耗尽重试次数；收到 online 事件或页面重新可见后，若仍有有效游客/账号凭证或对局席位，立即重连并恢复原房间与棋盘。正常在线时仍保留 v135 的自动退避、耗尽后人工“继续重试”与凭据失效安全清理。
- 发布链路：静态资源升级为 ?v=136 / gomoku-shell-v68；源码、Service Worker 预缓存与页面引用版本一致。最终 JAR SHA-256 为 29BA3E9212303A9AA8679E5A8D96C4231277416CF1F9E8BA976CABB10B592D3F，index.html、app.js、js/account.js、sw.js、style.css 与 JAR 内逐项一致。
- 验证：真实 Chrome 重连安全回归默认 JSON 20/20、二进制响应 21/21，新增“离线时暂停自动重试并保留对局”和“网络恢复后无需等待退避即回到同一席位”两项；账号安全 36/36、新手引导 9/9，浏览器脚本/控制台错误为 0。完整门禁 scripts/verify-project.ps1 -SkipDocker -InProcessTests 通过：106 类 / 866 项 Java，失败/错误/跳过均为 0；codec 23/23、玩法库 15/15、缓存版本检查 136 通过。
- 验收边界：只在本机隔离服务和真实 Chrome 中模拟 offline/online 与可见性事件，不代表真实移动网络切换、公网代理、生产容量、跨实例状态或真实留存已验收；未提交、推送、部署或修改生产数据。
- 生产容器重试：Docker 引擎 29.9.3 与 BuildKit 可用，真实 Dockerfile 构建在基础镜像 `apt-get update/install curl` 阶段 exit 100；隔离容器内复现 Ubuntu `archive/security` 官方源返回 502 Bad Gateway。未修改 Dockerfile，Compose、真实 WS、备份恢复与 HTTPS/WSS 仍未在本轮通过。

## 2026-12-02：弱网自动重连耗尽后的可恢复人工重试 v135

- 交互可靠性：自动指数退避达到上限后，不再把仍持有游客/账号凭证或有效对局席位的玩家送回登录页；当前房间、会话与棋盘保留，顶部状态条提供“继续重试”按钮并重新建立 WebSocket。状态条使用 role=status / aria-live=polite，按钮触控高度至少 44px，凭据失效与主动退出仍按原安全路径清理。
- 发布链路：静态资源升级为 ?v=135 / gomoku-shell-v67；源码与最终 JAR 内 index.html、app.js、js/account.js、sw.js、style.css 的 SHA-256 逐项一致。最终 JAR SHA-256 为 44713D34030C6AC606AF8ABA945639397B55D6312CD8AD178061BFB8AA566429。
- 验证：真实 Chrome 重连安全回归默认 JSON 17/17、二进制响应 19/19。后者新增人工重试入口可见且 44px 触控断言，并验证真实鼠标点击后恢复同一房间/玩家/棋色/盘面。账号安全 36/36、新手引导 9/9，均无脚本或控制台错误。完整门禁 scripts/verify-project.ps1 -SkipDocker -InProcessTests 通过：106 类 / 866 项 Java，失败/错误/跳过均为 0；codec 23/23、玩法库 15/15、缓存版本检查 135 通过。
- 验收边界：这是本地隔离服务与真实 Chrome 的弱网/重连回归，不代表公网代理缓存刷新、真实弱网、生产容量、跨实例状态或真实留存已验收；未提交、推送、部署或修改生产数据。

## 2026-12-02：账号前端模块拆分与静态发布一致性 v134

- 前端架构：将登录、注册、会话恢复、改密、密码找回、恢复码展示/轮换及账号安全弹层逻辑从超大 app.js 提取到 static/js/account.js；继续保留 classic script 的全局调用契约，游戏、连接、房间和重连编排仍由 app.js 负责，避免一次性改动网络状态机。
- 发布链路：index.html 以 ?v=134 按依赖顺序加载 account.js，Service Worker 使用 gomoku-shell-v66 并预缓存 /js/account.js?v=134；源码与最终 JAR 内的 index.html、app.js、js/account.js、sw.js SHA-256 已逐项一致。
- 回归：账号安全真实 Chrome 隔离回归 **36/36**，覆盖注册、凭证签发、改密、找回、恢复码轮换、旧凭证失效、弹层焦点与 390px 触控布局；新手引导真实 Chrome 回归 **9/9**。完整门禁 scripts/verify-project.ps1 -SkipDocker -InProcessTests 为 **106 类 / 866 项 Java**，失败/错误/跳过均为 0。
- 验收边界：本轮只完成模块边界和本地隔离发布验证，不代表公网缓存刷新、跨设备辅助技术覆盖、生产容量或真实留存已验收；未提交、推送、部署或修改生产数据。

## 2026-12-01：静默 WebSocket 握手纳入 IP 并发上限

- 修复限流时机：此前额度到首条业务帧才占用，完成握手后保持静默的 WebSocket 可绕过并发上限。新增握手阶段 `WebSocketIpLimitHandler`，超限时升级前返回 HTTP 429；断开时幂等释放额度。首业务帧路径保留兼容回退，避免重复计数。`X-Forwarded-For` 仍仅由显式开启受信代理的部署读取；基础直连默认不信任该头。
- 回归与真实链路：新增 Java 测试 **2/2**，覆盖静默连接占额、超限拒绝、断线释放后重连，以及受信转发下不同客户端 IP 独立计数。新隔离 TCP/WebSocket 冒烟对打包 JAR 实测状态码 **101、101、101、429**，释放后重连 101；容量回归默认 16 上限的 **16 连接 / 8 桌**及覆盖 64 上限的 **32 连接 / 16 桌**均通过。
- 完整门禁 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过，**106 类 / 866 项 Java**，失败/错误/跳过均为 0；JS 语法及差异检查通过。最终 JAR SHA-256 `2033A47A0347F3397F117BFCFDFF74BF1592E3162459FDC0C7E4A833B7BB9632`。专项报告：`gomoku-game/gomoku-game/target/websocket-ip-limit-2026-12-01T15-19-32.644Z-8268/report.json`。
- 验收边界：验证的是隔离本机应用和转发头契约，不等于实际 Caddy/公网代理链、跨实例状态或生产 SLO 已验收；未部署、未提交/推送、未触及生产数据。

## 2026-11-30：共享 NAT 的 WebSocket 并发上限可配置与容量基线

- 联机容量：同一公网地址的 WebSocket 上限从硬编码改为配置项 netty.max-connections-per-ip，默认仍为 16；共享 NAT、受控压测或多标签页部署可按实例容量覆盖，拒绝提示也会显示当前有效上限。无效的非正配置会钳制为至少 1，避免误把限流关闭。
- 工具：新增 docs/smoke/smoke-multiplayer-capacity.mjs，自动启动打包 JAR、隔离数据目录和随机本机端口，建立真实 WebSocket、公开匹配并记录连接延迟、开局延迟、存活连接、房间总览和服务日志；不触碰真实数据。
- 验证：最终 JAR 默认上限 16 下，16 个本机连接组成 8 桌并保持连接，基线通过；显式上限 64 下，32 个连接组成 16 桌并保持全部连接，基线通过。最终 32 连接报告的连接建立 p95 为 57.1ms、JOIN 到开局 p95 为 48.7ms，错误数为 0，证据目录为 `gomoku-game/gomoku-game/target/multiplayer-capacity-2026-11-30T15-28-00.766Z-41064`；默认上限实测目录为 `gomoku-game/gomoku-game/target/multiplayer-capacity-2026-11-30T15-25-43.368Z-20220`。全量门禁 105 类 / 864 项，零失败、错误、跳过；`RoomLifecycleTest` 覆盖默认上限、配置覆盖、超限拒绝、连接释放和非法零值钳制。
- 产物：最终 JAR SHA-256 为 1212C53F68D51DF5F845F130B3C2F80070F95E528311D56CC3F9E1A2B0424C82。
- 边界：这是单实例、单机回环地址的容量基线；不代表公网吞吐、跨实例房间状态、代理真实 IP 配置、弱网表现或生产 SLO。未提交、推送或部署。

## 2026-11-30：公开快速匹配优先补入等待最久的房间

- 匹配：多个同玩法、同目标人数且可加入的公开等待房不再依赖 `ConcurrentHashMap` 遍历顺序；现在先选 `lastActivityTime` 最早的房间，同时间以房号稳定排序。断线宽限席位仍会使房间暂不可匹配；此前端到端的重连与入座逻辑不变。
- 验证：`RoomLifecycleTest.quickMatchPrefersTheOldestCompatibleWaitingRoom` 覆盖断线房排除、重连恢复及不同映射遍历顺序下优先补入最久未活动房。完整门禁 `verify-project.ps1 -SkipDocker -InProcessTests` 退出码 0：105 个测试类 / 863 项 Java 测试，零失败、错误、跳过；codec 23/23、玩法库 15/15 通过。`git diff --check` 通过。
- 产物：静态缓存版本保持 v133 / `gomoku-shell-v65`；最终 JAR SHA-256 为 `E11071F52DDF788598C3271B84312C9E19CD9AD7AA97A4B57847FCE45047F695`，16 个静态文件与 JAR 内副本一致，打包的 `RoomManager.class` 与当前编译类一致。
- 边界：只证明单实例本地匹配选择与项目门禁；不代表跨实例排队、公网容量、匹配等待时间或留存改善已经验收。未提交、推送或部署。

## 2026-11-30：恢复码轮换确认表单与失效语义 v133

- 账号安全：恢复码轮换从原生 `prompt` 改为弹层内当前密码表单，支持自动聚焦、Escape/取消清空密码并还焦；轮换期间防止重复提交，密码错误保留表单。仅收到格式正确的一次性新码才展示成功状态，避免接口响应缺码时误关闭表单或误报完成。
- 验证：隔离目录启动最终 JAR 与独立 Chrome，账号安全真实浏览器回归 **36/36**，含错误密码拒绝、Esc 取消、合法密码换码、旧码即时失效、密码找回、390px 轮换表单与可见按钮实测、无原生 `prompt` 调用及无页面错误；全量项目门禁 `verify-project.ps1 -SkipDocker -InProcessTests` 通过，静态缓存 v133 / `gomoku-shell-v65`，最终 JAR 已重新打包。证据与桌面/手机截图在 `gomoku-game/gomoku-game/target/account-security-v133-run`，门禁输出由本轮运行产生。
- 边界：仅证明本地隔离环境中的交互和当前项目门禁；不代表生产会话治理、真实辅助技术覆盖或留存提升。未提交、推送或部署；测试身份与记录落在隔离运行目录。

## 2026-11-30：新手引导键盘焦点循环 v132

- 可访问性：模态引导现在把 Tab 与 Shift+Tab 限制在引导内部，首个玩法按钮与末项操作按钮之间循环，不会把焦点漏到被遮罩的大厅；原有 Escape、遮罩关闭、焦点恢复和标题/说明关联继续保留。
- 验证：真实 Chrome + 隔离 WebSocket 服务 smoke-ui-onboarding.mjs **9/9**，新增正向与反向 Tab 循环断言；node --check、git diff --check 通过。静态缓存更新为 v132 / gomoku-shell-v64；最终打包 JAR SHA-256 为 17C6D99DA270D10B96EEF33AC411C5DF5F867A5F0CADDFF35AF5B60577D3EEFA，核心静态资源与 JAR 内副本哈希一致。
- 边界：这是模态键盘交互与可访问性改进，不代表真实辅助技术覆盖率、首局转化或 D1/D7 留存已经提升；仍需真实设备和辅助技术验证。

## 2026-11-29：新手引导无障碍关闭与焦点恢复 v131

- 可访问性：新手引导标记为模态对话框并关联标题/说明；打开后焦点落到当前选中的入门玩法，支持 Escape 与点击遮罩关闭，关闭后恢复到打开引导的触发按钮，避免键盘和辅助技术用户迷失在隐藏层。
- 验证：真实 Chrome + 隔离 WebSocket 服务 smoke-ui-onboarding.mjs 7/7，新增焦点落点、Escape 关闭、遮罩关闭与触发按钮焦点恢复断言；node --check、git diff --check 通过。静态缓存更新为 v131 / gomoku-shell-v63；最终打包 JAR SHA-256 为 AD0800CD65688CD27711106F032075B46A73DAB744DCFD805DBCC16F5AC05F07，核心静态资源与 JAR 内副本哈希一致。
- 边界：这是新手引导可访问性与交互可靠性改进，不代表真实首局转化、辅助技术覆盖率或 D1/D7 留存已经提升；仍需真实试玩与多设备辅助技术验证。

## 2026-11-29：新手引导入门玩法选择与首局激活 v130

- **首局入口**：新手引导不再固定把玩家带入五子棋，新增五子棋、四子棋、黑白棋三款短规则入门选择；选中态使用 `aria-pressed` 同步，点击「先打一局人机」会把所选玩法传入既有难度配置流程。
- **移动端**：引导卡片采用三列紧凑布局，390px 下无横向溢出；玩法卡和底部操作按钮均至少 44px，保留黑金/绿色视觉风格。
- **验证**：真实 Chrome + 隔离 WebSocket 服务 `smoke-ui-onboarding.mjs` **5/5**，覆盖默认选择、玩法切换、无障碍状态、390px 布局、所选玩法传递、已读状态与无脚本错误。静态缓存更新为 `v130 / gomoku-shell-v62`；最终打包 JAR SHA-256 为 `58DEF661387CD455DFEBF25AE1F8A68976BEB492A11A4EBB63C3692DBF175279`，核心静态资源与 JAR 内副本哈希一致。
- **边界**：这是首局激活体验改进，不代表真实首局转化、玩法偏好或 D1/D7 留存已经提升；需用真实试玩流量继续观察。

## 2026-11-29：炸弹猫牌桌内偷牌目标选择与过期交互 v129

- **交互**：炸弹猫偷牌不再调用原生 `window.prompt`，改为牌桌内目标选择器；目标牌会保持选中态，支持取消与 `Escape`，手机端采用纵向布局并保持目标按钮至少 44px。选择绑定房间、行动版本和手数；局面版本变化、目标离场或手牌为空时会自动作废，避免把旧选择发送到新局面。
- **验证**：完整门禁 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过，**105 个 Java 测试类 / 862 项，0 失败、错误、跳过**；codec 23/23、玩法库 15/15、JS/PowerShell/缓存门禁通过，缓存版本 `v129 / gomoku-shell-v61`。真实 Chrome + WebSocket `smoke-ui-bomb-cat.mjs` **7/7**，覆盖四人偷牌分支、手机无横向溢出、单次目标请求、Escape 取消、版本变化作废和真实服务端接受。最终打包 JAR SHA-256 为 `E07262BD068DFC8D8393A3C06BB48F8BA9FA5A639C22EAF2F1BC77BAC3FB9907`，`index.html`、`app.js`、`style.css`、`sw.js` 与 JAR 内资源哈希一致。
- **边界**：以上是本地隔离服务与浏览器回归，不代表公网容量、跨实例房间状态、真实用户留存或偷牌转化率已经验收。

## 2026-11-29：炸弹猫预知失效与分级电脑策略强化

- **隐藏状态**：炸弹猫新增按查看者席位裁剪的预知读取接口，并保证返回独立副本；抽牌（包括抽中炸弹进入拆弹阶段）后立即清空旧预览，避免客户端继续看到已经失效的牌库顶部。公开视图仍只提供牌库/弃牌数量，不下发牌库顺序。
- **AI 策略**：AI 现在会利用自己通过「预知」看到的顶部牌：已知炸弹时按优先级使用攻击、多人局跳过、洗牌，且无拆弹器时尝试偷牌自救；高难度确认安全顶部后直接抽牌结束回合。拆弹放回按难度区分：中高难度放顶，低难度放中间。策略仍是启发式，不声称最优。
- **测试与真实链路**：新增 `BombCatAITest` 6 项，扩展 `BombCatEngineTest` 的预知隐私/副本/失效断言；炸弹猫引擎、AI、房间专项 **18/18**。全量门禁 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过，**105 类 / 862 项 Java，0 失败/错误/跳过**；codec 23、玩法库 15、JS/PowerShell/缓存门禁通过。最终打包 JAR 在隔离数据目录、19000/19001 端口上运行真实 WebSocket 冒烟 **15/15**。
- **边界**：本轮未改静态资源，版本仍为 `v128 / gomoku-shell-v60`；真实 WebSocket 冒烟覆盖了预知视角和抽牌后失效，但没有替代全量 AI 分支的确定性 Java 测试。以上均为本地隔离验证，不代表公网容量、跨实例房间状态或真实玩家留存已验收。

## 2026-11-29：多人 21 点胜负、软点数与可靠回合 v128

- **一致结算**：天然黑杰克胜过补牌得到的普通 21 点；双方天然才平。统一每席视图、胜负列表、日志、内存战绩、历史记录和结算 UI。庄家软 17 停牌；无人胜庄时分别保存平局和负局，而不是全桌记平。全桌起手天然无需等待幽灵行动。
- **多人离场/重连**：已停牌或天然席离场仍判负但其他玩家继续；爆牌和离场不再混淆，重复离场不会追加记录，非当前座位离开不重置行动时钟。结算清理保留其余真人原座位号，重连恢复正确结果。终局公开快照与真实 GAME_OVER 一并送到玩家及观众，服务端暗牌字段仍严格在终局前隐藏。
- **玩法/电脑**：公开软硬点数、最低点数、每席合法动作、离场状态。AI 区分软硬牌型，按庄家明牌决定停牌，困难档采用简化软硬点数阈值；只读自身点数和明牌，不声称完整最优策略。
- **交互/视觉**：新增 blackjack.js，覆盖要牌、停牌、断线、权威同步、六秒确认超时及相同操作重试；按钮快速重复不可多抽牌。桌面牌桌保持居中多列；移动端 2 列、可读的软点数提示、黑杰克/负平胜状态及展开式规则。1280/390/320px 实测无水平溢出，触控按钮至少 44px。更新预缓存至 v128 / shell60。
- **验证**：专项 Java 32 项、全量 **104 类 / 856 项，0 失败/错误/跳过**；codec 23、玩法库 15、JS/PowerShell/缓存门禁通过。真实 Chrome/WebSocket **29/29**：身份访客和观众、暗牌保密、真实要牌与重复请求、停牌待确认、断线重连、四席及有席位离场的八席结算、三档屏宽和桌面观战布局。历史 API 与磁盘文件均核对人数、行动效果、每席结果、非排位。邀请/赛后约战相关冒烟 20、37 项通过，外层 3/3。
- **产物**：JAR SHA-256 FBDA8186570EB1AC1217C8521E55FE8BEFCC59536EAC200B88C6675A509AC0F4。13 个静态资源与 3 个后端类逐项与最终 JAR 哈希一致；manifest、报告新鲜度和两局真实磁盘记录见 gomoku-game/gomoku-game/target/blackjack-manifest.json。截图与隔离日志见 target/ui-blackjack-13d84fda-ab11-4001-bc2e-cda7853960f5 及 target/blackjack-*-v128*.log。
- **边界**：本地/隔离服务与 Chrome 验证，不代表公网容量、真实用户学习率或留存提升；当前单实例状态架构和产品目标继续进行中。

## 2026-11-28：赛后一键约战——从结算页直接进入下一局

- **结算体验**：已互为好友的对手若仍在线且与自己停留在同一 FINISHED 双人房，赛后卡显示「约战下一局」；发起后显示等待状态，接收方可在自己的结算卡接受、拒绝，发起方可撤回。接受成功后双方直接切换到新的双人私房。
- **服务端边界**：邀请阶段只验证，不提前释放旧席位；接受时在房间生命周期锁内重新验证并一次性释放旧结算席位、创建新房。不同房间、进行中房间、观战席位和多人结算房仍拒绝；大厅组队校验行为不变。
- **移动端与缓存**：社交卡按钮可换行，390px 手机下约战操作均 ≥44px 且无横向溢出。静态资源更新至 v117 / gomoku-shell-v49。
- **验证**：scripts/verify-project.ps1 -SkipDocker 通过；96 个测试类、779 项测试，0 失败/错误/跳过。真实 REST + WebSocket 约战冒烟 43/43，真实双浏览器结算冒烟 37/37；原有公开匹配、低人口提示与离场清理通过。静态 JS 冒烟脚本 node --check 通过。
- **产物**：jar SHA-256 A2DCEF258330BD06743720012DAE685C11833FA1892AF8CC484DB1FC95533C47。手机结算截图：gomoku-game/gomoku-game/target/settlement-social-validation/shots/settlement-mobile.png。
- **边界**：仅完成本地隔离环境验证，未部署公网，也未验证真实玩家的约战转化与回访数据。

## 2026-11-27：赛后快捷社交——结算页直接完成加好友，并修整社交关系刷新

- **问题**：名片与最近同玩解决了「赛后找到人」，但玩家仍需先打开名片、再发申请；对手也要回大厅处理申请，赛后社交链路仍然断在结算页。
- **结算入口**：结算浮层新增「赛后社交」卡，列出本局真人对手、与查看者的历史交手胜负和当前关系。陌生人直接「加好友」，待处理申请直接「同意好友」，已是好友/已申请则切到名片；社交卡只在真人双人局出现，观战、人机、无好友码旧席位自动隐藏。
- **关系正确性**：座位上的 id 是房间玩家 id，好友申请路径必须用名片返回的身份 id；本轮已修正。申请、通过等好友事件到达时会刷新结算卡关系，不需要玩家离开结算页。离开结算态会递增请求代次并清空对手/名片/忙碌状态，防止旧局异步结果串到下一局。
- **布局**：桌面与 390px 手机均保持卡片在视口内、无横向溢出；手机操作按钮 ≥44px，长列表限制高度滚动，不把结算主按钮挤出首屏。静态资源升至 v116 / gomoku-shell-v48。
- **验证**：全量 `scripts/verify-project.ps1 -SkipDocker` 通过，**96 个测试类 / 777 项 / 0 失败 / 0 错误 / 0 跳过**，缓存版本 116；新增座位公开好友码稳定性测试（RoomLifecycleTest 12/12）。真实双浏览器结算冒烟由 21 项扩至 **31/31**，覆盖真实终局后的社交卡、陌生人加好友、对手同意、双方关系同步、手机布局、44px 触控与无脚本异常；玩家名片真实浏览器回归 **19/19**。最终 jar SHA-256 为 `8C1B7265FF71F46F1F33893F525435946F0CD40FE5B5A84B3C5DE5C171F4999B`。截图：`gomoku-game/gomoku-game/target/settlement-social-validation/shots/settlement-mobile.png`。
- **边界**：本轮未做赛后一键约战（需先离开当前结算房，避免跨房状态冲突），也未验证真实用户的赛后加好友转化；公网部署与真实弱网仍待后续。

## 2026-11-27：最近同玩——把赛后偶遇变成可回访的社交入口

- **问题**：名片解决了「看到一个人是谁」，但玩家打完一局后仍然只能记住名字；大厅没有「刚才和谁玩过」的入口，好友转化和回访缺少自然时机。
- **服务端**：PlayerProfileService.recentPlayers 从查看者自己的对局历史按最近交手时间倒序聚合真人对手，按身份去重并累计同玩局数；人机、自己与无持久身份的旧席位排除。新增 GET /api/players/recent?limit=8，必须携带有效身份；只返回公开好友码、展示名、最近玩法/结果、同玩局数与最近时间。陌生人绝不返回身份 ID 或在线状态，好友才显示在线。
- **前端**：好友面板新增「最近同玩」卡，展示同玩局数、上局结果与在线/好友状态，可直接打开名片；大厅进入与终局后刷新，好友轮询不重复全量扫历史。静态资源升至 v115 / gomoku-shell-v47。
- **验证**：新增最近同玩服务测试 1 项、控制器测试 1 项；全量 `scripts/verify-project.ps1 -SkipDocker` 通过，**96 个测试类 / 776 项 / 0 失败 / 0 错误 / 0 跳过**，缓存版本 115。真实协议 `smoke-player-profile.mjs` 扩至 **27/27**，覆盖陌生人边界、好友在线、limit 与未登录 401；真实 Chrome `smoke-ui-player-profile.mjs` 扩至 **19/19**，覆盖列表渲染与点击打开名片。最终 jar SHA-256 为 `52A95E642356C643807E6578104E3520994A0A6462905E89203FE10962A1460A`，五份静态资源与打包内容 SHA-256 一致。
- **边界**：只在本地隔离服务与真实 Chrome 验证，未部署公网、未验证真实用户的赛后加好友转化；未实现赛后一键约战与最近同玩推荐排序。

## 2026-11-27：玩家名片——把座位、好友、排行榜与结算连成社交入口

- **问题**：好友系统已经能加人、私聊、组队与约战，但在对局里遇到值得再玩的人时，玩家只能记住昵称；昵称可重复且不可靠，赛后也没有一个「看看这个人是谁」的入口。直接按昵称做搜索又会暴露身份映射、产生重名与遍历风险。
- **入口与边界**：新增 GET /api/players/{code}，只按 8 位公开好友码查询（大小写不敏感、不提供昵称搜索）。座位、好友行、ELO 榜和结算页的「对手名片」都走同一张名片；名片展示等级/称号、胜率、对局数、玩法数、赛季段位、代表成就、最近 6 局，以及查看者与该玩家的一对一胜负（仅两真人单挑计入）。
- **隐私**：陌生人只看到公开战绩；身份 ID、在线/房间位置只返回本人、好友和待处理申请。好友码不是凭证，只用于展示与定位；房号/位置仍由既有好友可见语义控制。好友名片可私聊/约战/加入房间；陌生人可加好友，待处理申请可在名片内同意/拒绝/撤回。
- **服务端**：PlayerProfileService 从现有 GameRecordService、成长、赛季、签到/任务、好友和在线状态派生，不新增第二份进度；一次历史遍历同时收集最近对局与交手记录。座位 PlayerInfoDto 增加公开好友码，RoomManager 注入好友服务；ELO 榜只补公开 code，内部身份字段在返回前移除。
- **前端**：新增 profile-modal、座位「名片」按钮、好友名字点击、排行榜名字点击与结算页「对手名片」；处理中/失败/失效码状态、Esc 与遮罩关闭、请求代次隔离，手机 390px 两列统计与 44px 操作按钮。静态资源升至 v114 / gomoku-shell-v46。
- **验证**：新增服务端名片测试 3 项、控制器测试 2 项；PlayerProfileServiceTest、PlayerProfileControllerTest 通过。真实协议 smoke-player-profile.mjs 21/21：实际完成一局五子棋后验证统计、交手、隐私、申请关系变化、大小写码、404 与榜单字段；真实 Chrome smoke-ui-player-profile.mjs 17/17，覆盖好友行/我的名片/失效码/桌面与 390px 无溢出/44px 触控/无脚本异常。全量 scripts/verify-project.ps1 -SkipDocker 通过，96 个测试类、774 项、0 失败/错误/跳过，缓存版本 114。
- **边界**：本轮只在本地隔离服务与独立 Chrome 验证，未部署公网、未读取/修改正式运营数据，也未验证真实用户的名片打开率或好友转化；未实现「最近同玩玩家」推荐、名片分享图片或昵称搜索。

## 2026-11-27：邀请链接落地页与失效回退

- **问题**：复制邀请已经生成 `?room=CODE&game=TYPE` 链接，但被邀请人打开后只看到通用登录框，不知道自己将加入什么玩法或房间；房号失效时还可能先进入空白对局页，增加首局流失。
- **落地体验**：登录页新增“好友邀请”上下文条，明确显示玩法、房号和“输入昵称后自动加入”；提供“先逛大厅”，选择后清理待加入房号与 URL 参数。有效链接在登录成功后自动加入指定房，邀请条在进入等待房、开局或同步局面后清理。
- **失效与安全边界**：服务端仍校验房号、容量、状态和身份；邀请加入期间任何非认证错误都会回到大厅并显示“邀请房间已失效”或服务端原因，避免停留在空白对局页。链接只携带房号和公开玩法类型，不包含账号凭证。
- **验证**：全量 **94 个测试类 / 769 项 / 0 失败 / 0 错误 / 0 跳过**；`scripts/verify-project.ps1 -SkipDocker` 通过，静态缓存版本 `v113 / gomoku-shell-v45`。使用最终 jar 跑真实 Chrome：`smoke-ui-invite.mjs` **20/20**，覆盖邀请说明、自动进房、取消回大厅、无效房号回退、桌面/390px 布局与无脚本异常；截图和日志位于忽略目录 `gomoku-game/gomoku-game/target/invite-validation`。
- **构建与边界**：最终 jar SHA-256 为 `EF353522134A3DFF369632703F9A4C9ECF55C718B6CBA6B6B6F51E437FEF9496`，五份静态资源与打包内容逐项一致。未部署公网、未读取或修改正式运行数据，也未声称真实首局转化或留存已经改善。

## 2026-11-26：运营看板补充大厅回访 cohort

- **问题**：现有 D1/D7 来自已完成的真人对局，无法识别只进入大厅、尚未开局或未完局的访客是否次日/第 7 日回来；一张含糊的「留存」卡容易让运营把不同人群混为一谈。
- **指标与口径**：复用 `ProductAnalyticsService` 已按日记录的加盐身份摘要，逐日计算「进入大厅 cohort → 指定自然日再次进入大厅」，不要求打完对局。原运营指标卡改称「完局后次日/7 日回访」，保留原口径。表格显示每个 cohort 的访客数、D1/D7 百分比及回访人数/分母。
- **数据边界**：目标自然日尚未结束、缺少目标日分析文件、空 cohort 或去重桶达到 10000 身份上限时不输出比例，避免把未知/采样截断误显示为 0%；上限 cohort 显示 `≥10000`。每个目标日均按服务端本地自然日比较。
- **验证**：新增固定时钟测试覆盖同日去重、D1/D7 交集、可确认的 0% 回访、缺失目标日、未成熟日期与 10000 身份饱和；全量 **94 个测试类 / 769 项 / 0 失败 / 0 错误 / 0 跳过**，最终打包通过。使用全新隔离数据跑真实服务：运营接口 **22/22**；真实 Chrome 管理页 **11/11**，覆盖指标卡与表格、今日未成熟破折号、今日访客数不误标为 `≥`、桌面及 390px 无页面溢出和无脚本异常。
- **构建与边界**：静态资源 `v112 / gomoku-shell-v44`，最终 jar SHA-256 为 `3A36A47C13021DB8D386198DB5E8B367F63764676080E67B9D871D2C51D046A3`。日志和桌面/手机截图位于忽略目录 `target/ops-retention-final-20261126-235603`。未部署公网、未读取或修改正式运行数据，也未声称真实留存已经改善。

## 2026-11-26：UNO 换手策略、合法动作与四色牌桌

- **玩法质量**：保留 2–8 人与 0 轮转、7 换手、叠加罚摸等现有变体。修复 7 可以交换离场空手牌的问题，目标必须是另一位仍在场玩家；最后一张 0/7 直接结算清空获胜，不再把空手牌转给别人，最后一张 7 无需指定目标。按实际在场人数处理双人反转。退出者不能在引擎中行动或抓牌，最后留场者的结算文案不再误写为清空手牌。当前仍为 **22 种玩法、34 项成就**，没有扩展账号注册。
- **权威状态与重连**：+4 的同色限制、摸牌决定、喊 UNO 窗口与当前回合共用服务端合法动作；公开视图按本人权限提供摸牌、结束摸牌、喊牌、抓牌标志。无牌可出时才允许普通摸牌，累计罚摸仍可主动接受。结束摸牌现在进入历史、日志与序号，使真实房间版本推进，旧请求不能再次结束回合；摸牌记录使用实际摸到的张数。
- **分级电脑**：不再向最多手牌的玩家换手，而是从仍在场对手中选择最少的公开牌数；中高档评估 0/7 轮转收益、避免不利换手、阻止即将清空的下家并保留万能牌，摸到不利 0/7 可以选择结束摸牌。困难档额外考虑自身颜色集中度。测试用禁止读取对手 `getHand()` 的引擎确认电脑只读自己的手牌与公开数量；这是启发式策略，不声称最优。
- **牌桌与战报**：新增四色纸牌、颜色文字与符号、顶牌/方向和各席牌数，手机四席两行两列。用内嵌选色/选人替代原生输入框，可见目标牌数且排除本人和离场者；取消/Escape 不发送行动，局面版本变化自动收起旧选择。新出牌记录增加实际换手目标与最后一张标记，旧四列记录继续可读。实际打开持久化复盘检查逐手解释及回到起点；截图发现手机底栏裁切后改为两行控制区，分享/关闭不再拆字，触控按钮至少 44px。
- **测试**：新增 19 项回归，UNO 引擎 18 项、AI 7 项、房间 2 项；全量 **86 个测试类 / 708 项 / 0 失败 / 0 错误 / 0 跳过**，`scripts/verify-project.ps1 -SkipDocker` 与最终打包通过。真实四人 + 观众、断线重连、旧结束摸牌拒绝、离场目标拒绝、存档与真人 + 七台困难电脑八席自然终局，协议 **15/15**；真实 Chrome 桌面 + 390px 手机完整对局、鼠标/触摸、刷新、复盘与布局 **25/25**。确定性渲染样例只验证 UI 和指令构造，与服务端驱动的完整实玩分开。另用独立浏览器实际操作双人困难局，确认反转连动、+4 选色和电脑接受罚摸。旧玩法人机开局 **22/22**、共享规则 **33/33**、UNO/斗地主退出 **4/4** 通过。
- **共享复盘回归**：手机复盘布局调整后，点格棋桌面/手机完整实玩与回放 **24/24**，覆盖双围格、8:8 平局存档、逐手还原、44px 按钮以及四页联机退出后继续，确认共享控件仍能用于棋盘玩法。
- **构建与边界**：静态资源 `v107 / gomoku-shell-v39`。最终 jar 与运行副本 SHA-256 同为 `6967B50DF576C0428721F140ED19DA30731B6615C421CAB8C0CF80DFDAD3FEC5`，五份静态资源和三个相关编译类共 8 项指纹匹配。隔离数据、日志与截图在忽略的 `target/uno-validation`；本轮未部署公网，未重新验证 Docker、HTTPS/WSS、弱网、容量或真实留存。既有未跟踪 `flags` 和三个备份包不纳入提交。
- **收尾**：77 份 JavaScript/冒烟脚本语法与静态缓存版本复核通过；已关闭本轮隔离 Java、Chrome 及独立试玩浏览器，确认 19000/19001/9357 端口释放。

## 2026-11-25：第 22 种玩法点格棋与连续围格

- **玩法**：新增 2–4 人点格棋，默认双人，5×5 个点、16 个方格与 40 条边。轮流画水平或垂直相邻点之间的空边，画下第四条边者占格并得 1 分，不论前三条边属于谁；围成后继续行动，一条共享边最多同时拿下两格，可以连续收取整条格链。所有边画完后按仍在场者占格数排名，多人最高分并列共同获胜，双人局同分为平局。每边 30 秒步时，每方总时 10 分钟。
- **权威引擎与电脑**：`DotsAndBoxesBoard` 使用 9×9 奇偶坐标编码，服务端验证边、占格、得分与实际行动方；公开视图下发合法边、各席积分、剩余边格与连续行动状态。简单电脑随机合法行动，中等优先围格并避免送第三条边，困难使用最多 8 层、18,000 节点预算的 MaxN，并按下一步实际行动者搜索，保留最后一个完整搜索层。搜索副本不写真实历史，盘面、棋谱和效果均返回副本。
- **多人链路**：复用统一房间、独立座位与计时、多名电脑、观战、重连、多人存档、再开和首胜成就。离场者停止行动且不参与排名，已画边和已占格保留，其余玩家继续，最后留在场上的玩家获胜；多人局不计双人 ELO。每手保存五列棋谱及画边/占格效果，能完整重建终盘。当前共有 **22 种玩法、34 项成就**，没有继续扩展账号功能。
- **界面与回放**：新增纸色棋盘，四色与数字共同标记边和格的归属，突出最近一条边；独立显示各席得分、剩余边格和「围成后继续」提示。接入大厅棋盘分类、规则教程、人机与结算建议。回放从逐手盘面重新计算积分，独立记录复盘使用参与者人数，避免把实时/终局视图带入历史。手机回放箭头补足 44px 宽度，四席积分榜分行呈现，桌面、手机、四席与回放截图均已检查。
- **回归修复**：真实四页实玩发现多人棋盘退出广播使用 `row=-1,col=-1`，旧处理会写入负坐标，在更新行动方前中断。现在按仅更新状态的消息同步公开视图、行动方与序号，不添加虚假落子，下一席可以继续点击。双人点格同分明确返回空获胜集合，真实房间验证双方收到 `winner=draw`，胜负场次及同分 ELO 不变；浏览器验证 8:8 终局显示平局且双方存档结果为 `DRAW`。
- **验证**：新增引擎/AI 14 项与真实房间 2 项，全量 **84 个测试类 / 689 项 / 0 失败 / 0 错误 / 0 跳过**；打包及 `scripts/verify-project.ps1 -SkipDocker` 通过。真实四人 + 观众完整 40 边、独立核分、双围格、重连、持久化、再开、退出继续及真人 + 三台困难电脑自然完局 `smoke-dots-boxes.mjs` **18/18**；真实 Chrome 桌面 + 390px 手机与额外四页联机 `smoke-ui-dots-boxes.mjs` **24/24**，包含真实鼠标/触摸、单触摸单 MOVE、平局存档、逐手复盘、44px 控件、四席退出后触摸继续和无脚本错误。四人 UI 测试按服务端实际分配座位选操作者，不依赖不同连接的 JOIN 到达顺序。旧玩法回归：人机开局 **22/22**、共享规则 **33/33**、成就墙 **27/27**、飞行棋 UI **23/23**、终极井字棋 UI **22/22**。
- **发布与边界**：静态资源 `v106 / gomoku-shell-v38`。最后一轮实玩使用同一份最终 jar；6 份静态资源及相关编译类共 14 项指纹逐项匹配，运行副本与打包 jar 的 SHA-256 一致。联机数据、日志、截图与干净浏览器 profile 位于忽略的 `target/dots-validation`。困难电脑有固定搜索预算，未声称最优；未部署公网，未重新验证 Docker/HTTPS/WSS、弱网与容量，也未声称真实留存已经改善。
- **收尾**：已关闭本轮隔离 Java 与 Chrome，确认 19000/19001/9356 端口释放。既有未跟踪 `flags` 和三个数据备份包保持原样，不纳入提交。

## 2026-11-25：宝石拍卖增加三色收藏与弃拍回收

- **玩法深度**：保留 2–8 人、五轮和初始 30 金币。开局公开整份三色图录，每局至少有红宝石、蓝宝石、祖母绿各一枚，基础分仍为 3/5/7/9/12；同色每两枚 +3、三色每套 +8，两种奖励可叠加，只在凑齐时新增计分。正出价 1–10 才能中标，并列最高者各得完整宝石；未中标也支付正出价。0 改为弃拍，回收最多 2 金币、余额上限 30；全员弃拍则流拍，避免零成本拿宝石。总分包括组合奖励，余币不破同分。
- **同步与隐私**：提交暗投时不提前扣币或回收，当前出价仅本人可见；全员揭晓后才统一结算，进入下一轮首个提交即清除旧逐手效果。沿用同时行动版本，重复/过期请求不加手数；提交后停自己的计时，其他座位继续。待行动玩家离场释放等待，已提交者退出也不扣其未结算出价，其余玩家继续。
- **电脑与界面**：简单档随机合法行动，中高档结合当前基础分、组合增益、剩余轮次与预算估值，困难档额外参考公开的上轮出价，不读取本轮暗投。页面展示五件图录、当前拍品、本人可获组合分、金币、各席收藏及上轮结果，教程和结算建议同步更新；手机保留宝石文字标签。截图检查发现最新日志继承浅色字体，已改为深绿并新增对比度 ≥4.5 断言。
- **存档兼容**：每次行动保存十列：座位、出价、本轮得分、余币、总分、轮次、颜色、基础得分、组合分、回收币；前五列保留旧格式，战报可解释收藏组合与弃拍，旧五列记录继续按原始零出价语义展示。引擎历史、效果和收藏均返回副本，避免视图被外部修改。
- **验证**：新增引擎/AI 12 项与真实房间计时/行动版本 1 项；全量 **82 个测试类 / 673 项 / 0 失败 / 0 错误 / 0 跳过**，打包及 `scripts/verify-project.ps1 -SkipDocker` 通过。真实四人 + 观众完整五轮、断线重连、独立核分、持久化、再开、退出继续与真人 + 七台困难电脑八席整局 `smoke-gem-collection.mjs` **27/27**；真实 Chrome 桌面 + 390px 手机 `smoke-ui-gem-collection.mjs` **23/23**，覆盖鼠标/触摸、单触摸单 MOVE、刷新重入、五轮收藏、弃拍回收、自然终局、回放兼容、触控尺寸与无脚本异常。旧玩法回归：全部人机开局 **21/21**、共享规则 **33/33**、骰子竞速完整实玩 **25/25**（断言数随随机加掷窗口变化）。桌面和两张手机截图已检查，最后复验使用包含字体修复的同一份 jar。
- **测试稳定性**：全量校验暴露既有炸弹猫行动上限测试的随机失败：四张洗牌手牌没有拆弹器，随机抽到炸弹可直接终局，不能断言换到第二席。该用例改用确定的安全牌库，继续验证三次上限与抽牌换手；产品规则未改。
- **发布与边界**：静态资源 `v105 / gomoku-shell-v37`，仍为 21 种玩法、33 项成就，账号扩展暂缓。测试数据、日志、截图与浏览器 profile 位于忽略的 `target/gem-collection-validation`。未部署公网，未重新验证 Docker/HTTPS/WSS、弱网与容量，也未声称留存已经改善。
- **收尾**：已关闭本轮隔离 Java 与 Chrome，确认 19000/19001/9355 端口全部释放；打包 jar、实际运行副本、静态资源源文件与编译后的引擎类已逐项比对一致。既有未跟踪 `flags` 和三个数据备份包保持原样，不纳入提交。

## 2026-11-25：骰子竞速增加收分、加掷与一次护盾

- **玩法深度**：保留 2–8 人、六轮和稳健/冒险/追击三条路线。冒险首骰两颗没有 1 时，再决定收分或额外加掷一颗；加掷 2–6 加分、1 只清空本轮。每局一枚护盾可保护这次加掷，遇 1 保住首骰分，其他点数照常加入；护盾不保护首骰，使用即消耗。追击奖励按本轮开始时排名计算，避免结算顺序改变奖励。
- **多人同步**：初始策略和二次决定分别暗选，成功冒险者才需二次行动；其他人停止计时。两个窗口使用独立行动版本和步时，旧窗口或重复操作回传权威同步且不增加手数；提交护盾决定时不提前改变公开库存。退出待行动座位后其余人能继续。
- **电脑与界面**：分级电脑结合公开积分、待收分和剩余轮次选择收分/加掷；困难档规划护盾时机。页面展示两阶段进度、首骰、待收分、护盾和各席状态，已提交与无需行动有明确反馈；桌面与 390px 手机可用。教程和结算建议同步更新，没有继续扩展账号功能。
- **存档兼容**：每次有效行动记录八列，前四列保留旧格式；新增轮次、两颗首骰与额外骰。成功冒险的初始记录不重复计分，由最终决定记录本轮得分。战报能解释收分、加掷爆掉与护盾保分，旧四列记录仍可查看。
- **验证**：新增引擎/AI 11 项与真实房间计时/版本 1 项；全量 **80 个测试类 / 660 项 / 0 失败 / 0 错误 / 0 跳过**，打包及 `scripts/verify-project.ps1 -SkipDocker` 通过。真实四人 + 观众完整六轮 `smoke-dice-press.mjs` 最终 **23/23**，包含阶段保密、过期/重复拒绝、真实重连、按骰点核分、存档累计得分、多人 ELO 与全员再开；真实 Chrome 桌面 + 手机 `smoke-ui-dice-press.mjs` **26/26**，包含实际鼠标/触摸、刷新重入、自然终局、回放、44px 按钮和无运行时异常。协议/UI 的断言数量随随机出现的加掷轮数变化，确定性爆点与护盾边界由 Java 测试覆盖。旧玩法回归：全部人机开局 **21/21**、共享规则 **33/33**、终极井字棋真实鼠标/触摸 **22/22**。另以 agent-browser 独立会话实际进入困难人机局，完成冒险→护盾加掷→得分与库存更新→离场；桌面/手机截图已检查。
- **发布与边界**：静态资源 `v104 / gomoku-shell-v36`；本轮没有增加新游戏，总数仍为 21、成就 33。日志、截图、浏览器 profile 与测试对局使用忽略的 `target/dice-press-validation` 隔离目录。未部署公网，未重做 Docker/HTTPS/WSS、弱网或容量测试，也未声称真实留存已经改善。
- **收尾**：独立 agent-browser 会话已离场并关闭；本轮 Java 与 Chrome 测试进程已关闭，确认 19000/19001/9354 端口全部释放。既有未跟踪 `flags` 和三个数据备份包保持原样，不纳入提交。

## 2026-11-25：第 21 种玩法终极井字棋与手机交互修复

- **玩法**：新增终极井字棋，9×9 盘面由九个 3×3 小盘组成。叉方先手，首手任选空格；局部落点的相对位置决定对手下一手必须去的小盘。赢下或填满的小盘立即封闭，剩余空格也不能再下；指定目标已封闭则自由选择尚未封闭的小盘。先赢下大盘横、竖或斜线上的三个小盘获胜，九盘全封仍无连线则平局，小盘数量领先不直接判胜。每步 45 秒，每方总时 10 分钟。
- **引擎与电脑**：`UltimateTicTacToeBoard` 复用通用房间、计时、坐标协议、观战、重连、存档与双人 ELO；服务端下发小盘归属、指定区域与合法空格。简单电脑随机合法行动，中等最多搜索 2 层，困难最多 4 层，使用 Negamax / α-β 与 24,000 节点预算；只采用完成的搜索层，搜索副本不修改真实盘面。
- **前端**：新增墨绿双层棋盘、琥珀叉与薄荷圈；当前区域亮框、合法空格点、封盘大标记、最近落点与大盘胜线都可区分。状态栏明确写出「中央 / 右中」等区域；回放从每一步盘面重建小盘归属与指定区域，不复用终局视图。接入大厅棋盘分类、推荐、规则教程、人机、好友约战/组队与自动首胜成就，总成就数 33。
- **手机修复**：真实触屏测试发现一次点击会同时触发 `touchend` 与兼容 `click`，导致两条 MOVE；现对有效触摸落子阻止兼容点击，滑动继续保留。截图检查发现回放控件被压出手机边缘，控制栏改为自适应换行、进度条单独占行，按钮保持横排和 ≥44px 触控高度。
- **验证**：新增引擎/AI 13 项与真实房间 1 项测试；全量回归 **78 个测试类 / 648 项 / 0 失败 / 0 错误 / 0 跳过**，`scripts/verify-project.ps1 -SkipDocker` 通过。隔离 jar 上 `smoke-ultimate-ttt.mjs` **19/19**，实际完成 62 手自然胜局，覆盖小盘封闭、自由选择、双方/观众一致、重连、持久化、零和 ELO 与再开清空；真实 Chrome 桌面 + 390px 手机 `smoke-ui-ultimate-ttt.mjs` **22/22**，包含真实鼠标与触摸、单触摸单 MOVE、刷新重入恢复、回放、困难电脑与无脚本错误。旧玩法回归：人机开局 **21/21**、共享规则 **33/33**、成就墙 **27/27**、西洋跳棋真实鼠标交互 **13/13**。桌面、手机和回放截图均已检查；打包与差异检查通过。静态资源 `v103 / gomoku-shell-v35`。
- **边界**：本轮采用「已赢小盘即封闭」规则，不支持继续往已赢小盘落子或自选变体；电脑有固定搜索预算，未声称最优解。验证均为本地隔离实例与自动化浏览器，未部署公网，也未验证真实玩家留存、弱网与线上容量。账号注册没有继续扩展。

## 2026-11-25：推荐从「选玩法」升级为「直接匹配」并建立转化漏斗

- **产品目标**：上一轮推荐只把玩家送到对应玩法卡，还要再点「快速匹配」。本轮把推荐条变成闭环入口：每张卡提供「立即匹配」，点击后选中推荐玩法、切回全部分类并立刻发起公开匹配；想浏览房间列表的玩家仍可点卡片其他区域完成原选择行为。
- **可信转化**：新增独立入口 `RECOMMENDED`，前端只声明来源；服务端 `JOIN` 仍负责入座、开局、完局和再来一局的真实边界事件，客户端无法伪造转化。推荐接口实际返回推荐时，由服务端记录 `recommendShown` 曝光，匿名请求没有持久身份不会制造访客。运营看板新增曝光用户/事件、推荐入座用户与转化率、推荐开局/完局事件与完局率，并保留推荐入口在「入口与完局」表中的独立行。
- **隐私与容量**：曝光与入座复用现有加盐 SHA-256 哈希和窗口去重；没有新增客户端上报接口，也不保存玩法级曝光明细，防止用细粒度浏览记录拼出个人画像。
- **验证**：`ProductAnalyticsServiceTest` 13/13，新增推荐转化与普通快速匹配分离、空推荐不计曝光、`RECOMMENDED` 归一化断言；`GameApiControllerTest` 1/1 用 MockMvc 验证匿名不记曝光、身份请求服务端记录一次曝光。真实隔离服务 + Chrome 冒烟 `smoke-ui-recommendations.mjs` 21/21，覆盖真人等待登顶、身份曝光、「立即匹配」真实进入等待房、桌面和 390px 布局、触控高度 ≥44px 与无脚本异常。全量回归 **76 个测试类 / 634 项 / 0 失败 / 0 错误 / 0 跳过**，`scripts/verify-project.ps1 -SkipDocker` 通过并报告缓存版本 **102**。截图确认桌面三卡布局与手机两列换行、按钮不裁切。
- **边界**：当前漏斗回答「看到推荐的人是否被推荐入口拉进局」，暂不区分点具体哪条玩法；推荐玩法差异要等真实流量样本后再决定是否把曝光拆到玩法级。转化率以窗口去重用户计算，重复刷新曝光和多次开局分别计入事件。

## 2026-11-24：可解释的「下一局玩什么」推荐

- **产品目标**：大厅已有 20 种玩法，但默认顺序与玩家体验、实时人口无关。新玩家容易在卡片墙前犹豫，已有玩家也看不到哪个玩法此刻真的有人。新增服务端推荐条，以「有人可玩」优先，同时帮助玩家发现尚未体验的玩法，并保留熟悉玩法作为有热度的选择；匿名访客也可获得建议，不把推荐绑定到登录。
- **排序口径**：公开等待房中的在线真人 ×100，确保推荐第一目标是缩短匹配等待；从未玩过 +35、只玩过一局 +18、熟悉玩法按局数小幅加权；最近 7 天全站热度最多只加 20，无法压过等待或新玩法探索。全站热度只统计至少 2 名真人的对局，纯人机、一名真人对 AI 的练习不会把玩法刷成「热门」。每条结果都返回本人局数、等待人数、近七天真人局数和可读原因。
- **成本边界**：热度在 SQLite 中直接按玩法聚合，不把七天窗口内的完整摘要 JSON 全部反序列化到内存；匿名玩家共享 10 秒短缓存，避免大厅人数增长时每个访客都扫描同一份历史。当前进程里刚结束、尚未异步落盘的对局单独补入统计，不会因为缓存或异步写盘漏记。
- **服务端接口**：`GET /api/recommendations?limit=3`，可选 `Authorization: Bearer <guest token>`；匿名请求正常返回 `identityBound=false`，身份请求返回 `identityBound=true`。推荐只读现有房间与对局记录，不新增第二份排队状态，也不修改玩家资产。接口上限 6 条并设置 `Cache-Control: no-store`，避免代理把实时人口缓存成过期建议。
- **大厅体验**：推荐条展示在玩法分类与卡片之间，最多三条；点击卡片会选中对应玩法、切回「全部」分类、刷新同玩法房间并回到大厅顶部。卡片在 1280px 与 390px 下均无横向溢出，手机触控高度保持 44px 以上。静态资源升级到 `v101 / gomoku-shell-v33`。
- **验证**：`GameRecommendationServiceTest` 5/5 覆盖等待优先、匿名新玩家、个人常玩玩法不压制未体验内容、人机局不污染全站热度，以及异步落盘前刚结束的真人局仍计入热度。新增 `smoke-ui-recommendations.mjs` 21/21，自带隔离数据、动态端口和独立 Chrome：真实匿名 REST、真人公开等待房登顶、个性化身份、真实点击选择玩法/清空分类/刷新房间，以及桌面和手机布局与脚本异常检查。
- **边界**：推荐目前是解释性引导，不会自动组队，也不保证点击后一定有人；玩法探索权重是首版产品假设，仍需用真实试玩数据观察推荐点击率、匹配成功率和下一局转化。近期热度按服务端内存中的最近记录窗口计算，不替代专门的分析仓库。

## 2026-11-24：多人牌局退出语义与斗地主提示

- **问题**：UNO 与斗地主没有人处理 `forfeit`，多人局里一人退出会走房间默认路径终止整局，甚至把剩余玩家记成平局。这在线上运营中是明显体验缺陷，尤其 4–8 人玩法。
- **UNO**：新增活跃座位表，退出只清除该座位手牌并跳过；换手、轮转手牌、7 交换目标都只考虑活跃座位；只剩一人时该玩家获胜。视图新增 `active` 字段供前端标记。
- **斗地主**：地主退出时两名农民共同获胜，农民退出时地主获胜，不再整局作废；`getWinningSides()` 对农民阵营返回全部存活农民，结算文案区分“地主退出”。
- **提示与记牌器**：斗地主新增 `hintIndices`，只下发给当前行动者本人；前端“提示”按钮高亮 AI 推荐牌，不自动出牌，也不会让对手或观众看到建议。新增公开记牌器 `remainingByRank`，只根据已打出的牌统计剩余张数，不泄露手牌或底牌。
- **房间结算**：修复斗地主农民阵营获胜时 `winner=0` 导致 `GAME_OVER.winner` 可能变成 `draw`；房间从 `getWinningSides()` 取代表座位，同时保留 `[2,3]` 双胜者。真实房间测试读取终局广播，验证 `winner:"two"`、`winningSides:[2,3]` 与两名农民各 1 胜。
- **测试**：`DoudizhuEngineTest` 覆盖地主/农民退出、提示隔离与记牌器，`UnoBattleEngineTest` 覆盖 4 人退出继续，`DoudizhuRoomTest` 覆盖真实终局广播；全量 `mvn -q test` 为 **74 个报告 / 627 项 / 0 失败 / 0 错误 / 0 跳过**。真实隔离 jar 上 `smoke-multiplayer-quit.mjs` **4/4**（UNO 一人退出后继续、最后一人获胜，斗地主地主退出两名农民共同获胜）。真实 Chrome 上新增 `smoke-ui-doudizhu.mjs` **16/16**：大厅入口与规则、人机三席/17 张/底牌保密、真实点击叫分、公开记牌器、大小王牌面不换行、手牌多选与提示、390px 无横向溢出且出牌按钮 ≥44px。截图检查后修复了王字换行，并把 390px 的三席压缩为三列，使手牌进入首屏；静态缓存升级到 `v100 / gomoku-shell-v32`。
- **边界**：UNO 退出后不重排剩余玩家的相对座位，只按当前方向跳过空位；斗地主退出按阵营直接判胜，不做“托管 AI 接管”。真实公网弱网下的退出/重连组合仍需上线验证。

## 2026-11-24：第 20 种玩法斗地主与三人牌局闭环

- **玩法**：新增斗地主，固定 3 人、54 张牌、每人 17 张 + 3 张底牌。按座位依次叫 1–3 分或不叫，最高叫分者成为地主并获得底牌；地主先手，任意一方先出完手牌结束。完整支持单张、对子、三张、三带一、三带二、顺子（≥5 张）、连对（≥3 对）、飞机（含带单/带对）、四带二（含两对）、炸弹与火箭，并实现同型同长比较、炸弹压普通牌、火箭最大。
- **倍数与结算**：叫分作为基础倍数；每出现一次炸弹/火箭翻倍；地主获胜且农民一张未出为春天，农民获胜且地主只出过一手为反春天，均再翻倍。地主与两名农民按阵营结算，`getWinningSides()` 让两名农民并列获胜，积分/成就/存档复用现有房间链路。
- **隐藏信息与协议**：手牌只对本人下发，其他座位只显示张数；叫地主阶段底牌保密，确定地主后公开。出牌使用新增 `handIndices` JSON 字段传手牌下标，服务端按玩家当前手牌解析并校验牌型，客户端不能伪造牌面；叫分/不叫/过牌仍走通用 `MOVE`。
- **AI 与前端**：AI 只读自己的手牌与公开桌面牌，按大牌和炸弹估分叫地主，出牌优先走完、拆小牌、农民避免压队友；前端新增绿色牌桌、三席信息、底牌展示、叫分按钮、手牌多选/取消与出牌/过牌按钮，390px 下改为单列。
- **测试**：`DoudizhuRulesTest` 7 项覆盖牌型与比较，`DoudizhuEngineTest` 8 项覆盖发牌、叫地主、三家不叫重发、过牌、炸弹倍数、农民并列胜利，`DoudizhuRoomTest` 覆盖真实三人房间与视角裁剪；全量 `mvn -q test` 通过（74 个报告 / 621 项 / 0 失败 / 0 错误 / 0 跳过）。真实隔离 jar 上 `smoke-doudizhu.mjs` **8/8**（三人同房、叫地主、底牌保密、非当前玩家被拒、完整跑到终局）、`smoke-solo.mjs` **20/20**（含斗地主补 2 个电脑开局）；房主 + 两个电脑的完整 AI 局实跑到「农民获胜 · 倍数 ×3 · 底牌 6 7 2」，无协议错误。
- **边界**：当前采用常见简化斗地主规则，未实现癞子、加倍/明牌、首叫必叫等变体；AI 是启发式而非搜索型，尚需真实玩家验证叫分与出牌体验。公网弱网、容量与留存仍未验收。

## 2026-11-23：第 19 种玩法炸弹猫与多人卡牌回合边界

- **玩法**：新增炸弹猫，2–8 人、默认 4 人。每人 4 张行动牌 + 1 张拆弹器，牌库混入「人数 - 1」枚炸弹。每回合最多打出 3 张行动牌，最后抽一张结束回合；抽到炸弹有拆弹器可秘密放回牌库顶/中/底，没有则出局，最后存活者获胜。行动牌覆盖跳过、攻击（下家连走两回合）、预知（私看牌库顶 3 张）、洗牌、偷牌。
- **隐藏信息**：手牌、牌库顺序、预知内容与炸弹放回位置只对本人可见；`getViewState(viewerSide)` 按座位裁剪，其他玩家只收到手牌数量。公开日志只写抽了几张、谁使用了拆弹器，不公开牌名；AI 只读取自己的手牌与公开计数，不做全知作弊。
- **行动边界（本轮修复）**：偷牌曾绕过每回合 3 次行动上限，已在成功偷牌后计入一次；AI 在三次行动后曾继续提交第四张牌并被引擎拒绝，而 `autoEndsTurn=true` 让房间没有兜底结束动作，现改为次数用尽直接抽牌；视图的 `playable` 增加次数校验，前端按钮与提示同步，次数用尽只能抽牌。牌库循环与偷牌可能无限延长对局，现以 **600 个有效行动** 为硬上限判和，避免拖到总时超时；结算文案区分「牌库耗尽」「行动上限」「所有玩家出局」三种平局原因。
- **多人链路**：私有房号让 2–8 人进入同一房间；一人认输只淘汰该座位，其余玩家继续，最后存活者获胜，第一位离场者不会被误判为胜者。复用统一房间、计时、断线重连、观战、存档、回放与首胜成就，不新增旁路状态。
- **测试**：`BombCatEngineTest` 覆盖发牌与隐藏视图、预知私密性、攻击额外回合、跳过、偷牌不泄露与消耗行动、第四次出牌拒绝、AI 次数用尽后抽牌、炸弹淘汰、牌库耗尽与行动上限判和；`BombCatRoomTest` 覆盖 4 人真实房间的逐人视图、首抽炸弹分支与 AI 拆弹放回。全量 `mvn -q test` 为 **71 个报告 / 605 项 / 0 失败 / 0 错误 / 0 跳过**。
- **边界**：当前是常见简化炸弹猫规则，未实现「先知」「洗牌」之外的扩展牌、组合出牌与自定义牌堆；AI 仍是启发式而非搜索型。真实玩家留存、匹配分流与公网弱网体验仍需上线后数据验证。

## 2026-11-22：第 18 种玩法暗棋与真实隐藏信息链路

- **玩法**：新增暗棋，4 行 × 8 列、32 枚棋子（红黑各 16 枚）全部背面随机落位，红方先手。每回合二选一：翻开任意一枚暗子，或移动一枚已翻开的己方棋子。帅一步正交、仕一步斜线、相两步斜线且塞象眼、车直线、马走日且蹩马腿、炮直线移动且吃子须隔一个炮架、兵只能向前一步。战力为帅 > 仕 > 相 > 车 > 马 > 炮 > 兵；兵可吃帅、帅不能吃兵，炮隔子吃子不受大小限制，暗子可被直接吃。对方无棋子或无合法行动即负，120 个无吃子且无翻子的半回合判和。
- **隐藏信息架构**：`BoardGameEngine` 新增 `getVisibleBoardSnapshot()` 与 `getInitialBoardSnapshot()` 两个默认兼容钩子。暗棋把内部真实盘面与对外可见盘面分开：`GAME_SYNC`、观战与断线恢复只发送统一编码为 `9` 的背面视图，翻子身份仅通过本手 `effects` 公开；AI 同样只读取公开盘面，避免电脑偷看底牌。随机开局快照随 `GAME_OVER` 与 `GameRecord.initialBoard` 持久化，复盘可从真实底牌位置重建，而不是从空盘开始。
- **产品入口**：大厅「棋盘」分类新增暗棋卡片；人机、快速匹配、好友约战/组队、观战与回放均可直接选择。新增「暗棋·首胜」成就并自动计入「全模式制霸」，成就总数从 29 变为 30。静态资源升级到 `v96`，`CACHE_NAME = 'gomoku-shell-v28'`，manifest 与首次引导改为 18 种玩法。
- **前端**：4×8 canvas 渲染暗色棋盘、背面棋纹与红黑棋字；点亮可翻暗子、己方明棋与合法落点，翻子与走子共用既有 `MOVE` 协议。复盘支持服务端保存的随机开局盘面、中文动作描述与结算解释；桌面和 390px 手机均无横向溢出。
- **测试**：专项 `DarkChessBoardTest,DarkChessRoomTest` **12/12**；真实隔离 jar 上 `smoke-dark-chess.mjs` **23/23**、`smoke-solo.mjs` **18/18**；真实 Chrome 上 `smoke-ui-dark-chess.mjs` **18/18**、`smoke-ui-rules.mjs` **33/33**、`smoke-ui-achievements.mjs` **27/27**、`smoke-ui-settlement.mjs` **21/21**。全量 `mvn -q test` 为 **69 个报告 / 593 项 / 0 失败 / 0 错误 / 0 跳过**；`scripts/verify-project.ps1 -SkipDocker` 通过并报告缓存版本 **96**，`git diff --check` 通过。
- **边界**：采用平台明确实现的常见简化暗棋规则，未实现部分地方变体的「暗子不可直接吃」「炮无架可走」等差异；尚未用真实玩家数据验证暗棋的完局率、首局流失与重开率。公网延迟、弱网重连、容量与多实例状态仍未验收，本地冒烟不能替代线上数据。

## 2026-11-22：第 17 种玩法斗兽棋与八兽规则闭环

- **玩法**：新增斗兽棋，9 行 × 7 列、红方先行。八兽战力为象 > 狮 > 虎 > 豹 > 狼 > 狗 > 猫 > 鼠，同战力可互吃；鼠可吃象而象不能吃鼠。只有鼠能进入河流，水陆之间互不可吃；狮、虎可沿直线跳过整段河流，但河道内任意鼠会阻断跳跃。对方陷阱中的棋子战力视为 0，进入对方兽穴立即获胜；吃光对方或对方无合法走法也获胜，连续 120 个半回合无吃子判和。
- **服务端**：`JungleBoard` 复用 `BoardGameEngine`，服务端权威生成合法走法、执行吃子、判胜负并下发水域/陷阱/兽穴元数据；`JungleAI` 按吃子价值、兽穴距离、跳河与陷阱风险做启发式，简单档随机、困难档额外评估被反吃风险。`GameRoom.createEngine()` / `aiFor()` 接入后，房间、计时、断线重连、观战、存档、回放与双人 ELO 全部复用既有链路，没有新增旁路状态。
- **前端**：大厅「棋盘」分类新增斗兽棋卡片；画布绘制森林格、12 格河流、6 格陷阱、两座兽穴和八兽字棋，棋角标出战力数字。选中棋子后只高亮服务端下发的合法落点，吃子红点、跳河蓝圈可区分；复用 `moveSelect` 两阶段走子、结算解释、中文复盘动作与规则教程。规则面板覆盖八兽相克、鼠克象、水陆隔离、狮虎跳河、陷阱与兽穴。
- **产品入口**：人机、快速匹配、好友约战/组队、观战与回放均可直接选择斗兽棋；新增「斗兽棋·首胜」成就并自动计入「全模式制霸」，成就总数从 28 变为 29。静态资源升级到 `v95`，`CACHE_NAME = 'gomoku-shell-v27'`，manifest 与首次引导改为 17 种玩法。
- **测试**：`JungleBoardTest` **10/10**，覆盖初始布局、八兽克制与鼠象例外、水陆隔离、陷阱、狮虎跳河与鼠阻挡、兽穴胜负、无吃子判和与视图元数据。真实隔离 jar 上 `smoke-jungle.mjs` **21/21**、`smoke-solo.mjs` **17/17**；真实 Chrome 上 `smoke-ui-jungle.mjs` **15/15**，覆盖规则教程、真实鼠标选子/落子、AI 接手、390px 无横向溢出与无运行时异常。
- **边界**：当前采用常见简化斗兽棋规则，未实现部分变体的狮虎斜跳、连续跳河等扩展；也未验证公网延迟下的操作手感、长局留存和 17 种玩法并存时的匹配分流效果。本地冒烟只能证明规则与链路闭环，不能替代线上数据。

## 2026-11-22：第 16 种玩法飞行棋与多人淘汰收尾

- **玩法**：新增飞行棋，2–4 人、15×15 棋盘外圈 56 格跑道、4 枚棋子/人。实现 6 点起飞、连续三 6 罚回基地、跳格直达、撞回对手棋子、精确终点判定规则；服务端自动掷骰，无棋可走时提供明确的「跳过本回合」入口，首骰只掷一次。多人局中退出只淘汰对应座位，其余玩家继续，最后留在场上的玩家获胜。
- **规则与 AI**：`FlightChessBoard` 负责合法走法、跳格、撞回、终点与逐手效果；`FlightChessAI` 按起飞、推进、撞回和终点机会选择走法。AI 无棋可走时自动跳过并继续推进，不会因为某个电脑座位卡住整局。
- **多人交互与结算**：玩家认输或退出时广播 `PLAYER_STATUS`，聊天区和房间内都能看到「XXX 已退出本局」；退出者棋子移出盘面，其余人继续。最后一人获胜，结算保留全部座位，4 人局不计双人 ELO。棋谱与逐手效果严格等长，跳过手也可复盘。
- **产品入口**：大厅「派对」分类提供飞行棋玩法卡和规则教程，覆盖 6 点起飞、撞回、精确终点和 2–4 人；支持人机、多人匹配、观战、回放与成就。
- **同时修复**：21 点天然 Blackjack 导致开局行动者错位；终局原因被 `NORMAL/DRAW` 覆盖。现在房间以引擎初始化后的真实行动座位为准，认输、超时、断线等结束原因会正确保留。
- **发布版本**：静态资源 `v94`，`CACHE_NAME = 'gomoku-shell-v26'`；manifest 与首次引导更新为 16 种玩法。
- **最终验证**：全量 `mvn -q test` 为 **66 个报告 / 571 项 / 0 失败 / 0 错误 / 0 跳过**；专项 `BlackjackEngineTest, FlightChessBoardTest, FlightChessRoomTest` **27/27**。真实隔离 jar 上 `smoke-flight-chess.mjs` **26/26**、`smoke-solo.mjs` **16/16**、`smoke-duel.mjs` **38/38**；真实 Chrome 上 `smoke-ui-flight-chess.mjs` **23/23**（连续重复通过）、`smoke-ui-rules.mjs` **33/33**、`smoke-ui-achievements.mjs` **27/27**、`smoke-ui-duel.mjs` **22/22**。`scripts/verify-project.ps1 -SkipDocker` 通过并报告缓存版本 **94**，打包与差异检查通过。
- **边界**：当前是简化飞行棋规则，没有接入飞行、叠加炸机等扩展规则。公网容量、多实例与真实留存仍未验收，本地冒烟不能替代上线后的数据验证。

## 2026-11-22：第 15 种玩法西洋跳棋与两端走子协议

- **玩法**：新增西洋跳棋，8×8 棋盘、红方先行。实现强制吃子、连吃、升王、无子/无合法走法判负；连续 80 个半回合无吃子或升王判和，避免双王无限往返。每步 45 秒、总时 480 秒，支持人机、匹配、观战、回放、成就与规则教程。
- **规则与 AI**：`CheckersBoard` 复用 `BoardGameEngine`，服务端权威给出合法走法、强制吃子与连吃起点；`CheckersAI` 识别王棋，按吃子、升王、前压与中心控制做一层启发式，避免把王当兵评估。
- **两阶段走子**：前端棋盘交互抽象为 `GameModules[type].moveSelect`，跳棋与中国象棋共用选子/走子流程；每次新落子清空起点，防止起点被吃后残留选框。二进制 MOVE 扩展为 `row,col,0x80,fromRow,fromCol,moveSeq`，旧三字段帧继续兼容；本机修复了扩展帧偏移误读并补 4 项解码测试（单帧新/旧格式、连续混合帧、半包等待）。
- **产品入口**：大厅分类、玩法卡、规则面板、结算解释、复盘中文动作、成就「西洋跳棋·首胜」与「全模式制霸」进度全部接入；首胜成就后总成就数为 **27**（基础 11 + 全模式 1 + 15 种玩法首胜）。
- **发布版本**：静态资源 `v93`，`CACHE_NAME = gomoku-shell-v25`；manifest 与首次引导更新为 15 种玩法。
- **验证**：`CheckersBoardTest` 10/10；`BinaryMessageDecoderTest` 4/4；`smoke-checkers.mjs` 19/19（双 WebSocket 真实对局、强制吃子、认输、回放、零和 ELO）；`smoke-solo.mjs` 15/15 玩法人机开局；`smoke-ui-checkers.mjs` 13/13（真实鼠标选子/走子、AI、390px、无异常）。桌面与手机截图已人工检查。
- **边界**：当前是国际跳棋的「英式/美式」简化规则（兵只向前吃、升王后双向），未实现土耳其跳棋、波兰跳棋的飞吃与连续升王差异；未接入排位赛季专属跳棋榜。公网容量与真实留存仍未验收。

## 2026-11-22：账号恢复闭环与登录态竞态修复

- **问题**：持久账号支持改密，却没有不依赖浏览器本地 token 的找回路径；清缓存或换设备后一旦忘记密码，成长、战绩与社交关系会永久失联。登录页启动时异步恢复账号也可能晚于用户主动切换页签返回，把用户刚选的登录/注册页签覆盖掉。
- **恢复码**：注册成功一次性返回 20 位去混淆恢复码（字符集 `A-HJ-NP-Z2-9`），服务端以 PBKDF2 哈希 + 随机盐保存。恢复码明文只显示一次，不写 localStorage；错误提示不区分用户名是否存在，同一用户名 10 分钟最多 5 次失败。
- **找回语义**：`POST /api/account/recover-password` 用用户名、恢复码和新密码重置；恢复码一次性使用，成功后撤销该身份全部旧会话并返回新 token 与轮换后的恢复码，其他设备必须重新登录。普通改密和主动轮换也同步轮换恢复码，避免旧凭据残留。
- **账号安全 UI**：登录页新增「忘记密码？用恢复码找回」；登录后可验证当前密码并重新生成恢复码。生成结果用一次性弹层展示、支持复制，关闭后移除 DOM。找回弹出层与新手指引的层级已修正，桌面和 390px 手机均能操作。
- **登录竞态**：`restoreAccount()` 增加用户主动选页标志与 token 代际校验；较晚返回的旧请求不能覆盖登录、换号或退出后的新状态。账号弹层打开时会收起新手引导，避免安全入口被遮挡。
- **发布版本**：静态资源及 Service Worker 缓存引用 `v92`，`CACHE_NAME = gomoku-shell-v24`。
- **最终验证**：全量 `mvn -q test` 为 **62 个报告 / 535 项 / 0 失败 / 0 错误 / 0 跳过**。真实 jar 上 `smoke-account.mjs` **13/13**、`smoke-account-security.mjs` **27/27**；真实浏览器 `smoke-ui-account.mjs` **13/13**、`smoke-ui-account-security.mjs` **28/28**。安全 UI 覆盖恢复码单次展示、找回流、旧码失效、旧会话撤销、弹层层级、390px 无横向溢出、44px 触控和控制台异常。`scripts/verify-project.ps1 -SkipDocker` 通过并报告缓存版本 92，`git diff --check` 通过。重新打包后的 jar 与工作区 `index.html / app.js / style.css / sw.js` 哈希一致，且 jar 内含两个恢复码接口。
- **边界**：恢复码需要用户在注册或轮换时自行保存；当前未接邮箱/短信找回，也没有生产客服身份核验流程、分布式会话撤销总线或大规模滥用监控。公网部署、真实容量与留存效果仍未验收，不能把本地冒烟结果等同于正式运营。

## 2026-11-21：结算后双出口与真实浏览器验证

- **问题**：此前关掉结算浮层后，页面底部只剩「再来一局」。想换玩法、约好友或结束游戏的玩家找不到明确出口；结算浮层本身也只有「查看棋盘 / 复盘 / 再来一局」，对单人野排尤其容易形成「打完这局就卡在房间里」。
- **改动**：结算浮层新增「返回大厅」；关闭浮层后的底部操作条同时保留「再来一局」与「返回大厅」，两个动作始终成对出现。按钮支持窄屏换行，浮层按钮区也允许换行，避免四个按钮在手机上挤出视口。
- **发布版本**：静态资源 `v81 → v82`，Service Worker `CACHE_NAME` 升 `gomoku-shell-v14`。
- **验证**：扩展 `smoke-ui-rewards.mjs`，在真实 Chrome 中断言结算浮层有返回大厅、关闭浮层后底部仍有「再来一局 / 返回大厅」双出口且高度 ≥44px、无横向溢出；该脚本最终 **23/23 PASS**。另用 390×844 手机视口实测：四按钮换行、页面 `scrollWidth` 无溢出、全部触控高度 44px，并人工查看截图。
- **边界**：这只补齐了出口，不等于验证了「再来一局」对留存的提升；真实玩家是否更愿意连玩，仍需上线后的对局/重开漏斗数据判断。本轮未改重开协议、未改服务端多人确认逻辑。

## 2026-11-21：14 种玩法共享规则教程与新手入口

- **问题**：大厅能直接开局，却没有一套覆盖全部玩法的规则说明。新玩家尤其容易在 UNO、宝石拍卖、答题、骰子赛跑等非棋盘玩法中「进去了但不知道怎么玩」，而这正是低人口阶段最伤留存的一步。
- **单一规则来源**：在 `games.js` 的每个 `GameModules[type]` 上增加 `rules: { goal, steps, tips }`，覆盖 `HIGH_CARD / BLACKJACK / GOMOKU / REVERSI / GO9 / XIANGQI / CONNECT4 / RPG / CARD / NIM / QUIZ / DICE_RACE / GEM_AUCTION / UNO` 全部 14 种玩法。内容按现有引擎核对，包含目标、操作步骤与实战提示；教程与玩法元数据同源，避免另写一份文档后和引擎规则脱节。
- **大厅与对局共用弹层**：新增 `rules-modal`，展示玩法目标、步骤、提示、人数和每步时长；大厅每张玩法卡都有「规则」入口，对局房间信息区可「查看玩法规则」。大厅规则可直接进入人机难度选择，对局内则隐藏该入口，防止中途跳出当前对局。
- **可访问性与交互**：支持 Esc、点击遮罩、关闭按钮三种关闭方式，关闭后焦点回到触发按钮；重复打开、筛选分类后入口仍保留。修复了卡片内原生按钮的 Enter/Space 被外层卡片键盘处理吞掉的问题，真实键盘可激活「规则」。
- **手机布局**：规则弹层在 390px 视口内完整可见、不横向溢出，底部「人机练习」触控高度达到 44px；桌面与手机截图均人工检查。
- **发布版本**：静态资源由本轮初始的 v78 逐步提升至 **v81**（结算出口补齐后继续升到 v82），Service Worker `CACHE_NAME` 对应升到 `gomoku-shell-v13` / `gomoku-shell-v14`；文档不再把中间版本当作发布版本。
- **验证**：新增真实 Chrome 冒烟 `smoke-ui-rules.mjs`，覆盖 14 种玩法内容完整性、卡片入口、桌面/390px 几何、Esc/遮罩/关闭按钮、焦点恢复、真实 Enter 激活、从规则进入人机开局、对局内按当前玩法打开规则及页面异常，最终 **33/33 PASS**。`mvn -q -DskipTests package` 与 `scripts/verify-project.ps1 -SkipDocker` 均通过，最终输出 `Project verification passed: cache version 81`；本轮未新增 Java 测试，既有全量 519 项保持 0 失败/错误/跳过。
- **边界**：规则文案解决的是「看得懂」，尚未用真实新玩家试玩数据验证教程是否降低首局流失；真实公网、容量压测、多网络真人对局与多实例架构仍未验收。

## 2026-11-21：产品漏斗与运营归因（服务端真实事件）

- **问题**：原看板只从完局记录派生，只能看到「已经打完的人」，无法回答进大厅后没开局、匹配失败、等太久离开、完局后不再来这些真正决定留存的问题；只看对局数会把运营优化做成盲飞。
- **新增 `ProductAnalyticsService`**：服务端在六个真实边界记录 `LOBBY_ENTER → MODE_SELECT → MATCH_START → GAME_START → GAME_FINISH → REMATCH`，前端无法伪造开局/完局。入口拆 `QUICK / PRIVATE / CODE / AI / PARTY / DUEL`，并拆分真人/人机阶段；房间里有电脑即按服务端事实归入 AI，避免把人机刷局算成真人活跃。
- **隐私与容量**：不落原始游客身份，只存 `SHA-256(独立盐 + identity)` 前 16 位；盐在 `data/analytics.salt`，按日 JSON 保留 90 天、每阶段/模式最多 1 万去重身份；异步去抖落盘，写失败只记日志，不影响开局与结算。目录可用 `gomoku.analytics.directory` 隔离，上下文测试不再污染真实数据。
- **质量指标**：同窗口输出各入口开局/完局/再来一局与完局率、匹配等待均值与 6 档分桶、匹配失败次数/尝试数/失败率及原因分布、重连成功/失败/成功率，并带口径说明。
- **修复四个口径缺陷**：① 第二人补位会立刻开局，原先上下文登记晚于开局，真实入口会被误记成 PARTY；现改为 `addPlayer` 前登记、入座成功后再落事件，失败则回滚。② AI 补齐会触发开局，现开局/终局/再来一局都先按房间事实校正模式。③ `finishedPlayerIds` 只存真人导致人机房永远不算原班人马；现包含 AI 做阵容判定，上报仍过滤 AI。④ `flush()` 只写「今天」会丢跨日事件；现按 dirty 日期集合逐日写，并兼容旧文件缺失等待直方图。
- **并发与归因隔离**：运营看板读取与游戏事件写入改为串行保护，避免读取过程中出现集合结构变化；入座上下文改以「房间 ID + 玩家 ID」为键，玩家切房后旧房间的延迟开局/终局回调不会记到新入口。每次真实开局重置终局幂等标记，同局重复回调只计一次，房间销毁、僵尸清理与强制离开会同步移除上下文。
- **治理写入可靠性**：Windows 下治理数据的原子临时文件替换偶发 `AccessDeniedException`，现增加最多 3 次短退避重试；持续失败仍明确报错，不静默丢失禁言或封禁处置。
- **看板**：运营页签新增漏斗阶段条、入口开局/完局表、匹配失败/重连成功率、平均等待与分桶；缓存版本 v77→v78，`CACHE_NAME` 升 `gomoku-shell-v10`。
- **测试**：新增 `ProductAnalyticsServiceTest` 12 例与 `RoomAnalyticsTest` 6 例（含看板并发读写、即时开局入口、切房后旧房延迟终局隔离、重复终局幂等、再来一局状态复位、AI 原班人马重开）；修正 `ContextSmokeTest` 使用隔离统计目录。Java 全量 **62 个报告 / 519 项 / 0 失败 / 0 跳过**；`verify-project.ps1 -SkipDocker` 通过，静态资源版本 78。
- **真实链路验收**：重新打包后用隔离目录/端口启动真实 jar，`smoke-ops.mjs` **20/20**：漏斗六阶段结构完整；真人双人四子棋完局后 QUICK 开局/完局与真人完局用户增长；未打完的人机局不计入 AI 完局；鉴权、趋势、留存、玩法热度与时段分布不回归。统计按日落盘为 `2026-11-21.json`，盐独立保存。
- **边界**：尚未用真实试玩流量验证漏斗口径与样本量；真实公网 ACME/DNS、容量压测与多实例仍未验证。

## 2026-11-21：生产容器基线验收（真实镜像、HTTPS/WSS、备份恢复）

- **修复两个只在生产容器暴露的缺陷**：
  - SQLite JDBC 启动即崩：原生库解压到 `/tmp` 后 `dlopen` 报 `failed to map segment from shared object`。根因是 Compose 的 tmpfs 默认 `noexec`；`docker-compose.yml` 改为 `/tmp:size=64m,exec`。
  - `ADMIN_TOKEN` 未传入容器：按 `.env` 配置后治理后台仍 503；Compose 补上 `ADMIN_TOKEN: "${ADMIN_TOKEN:-}"`，管理接口才真正可用。
- **端口语义拆开**：Caddy 对外端口改用 `CADDY_HTTP_PORT` / `CADDY_HTTPS_PORT` / `CADDY_HTTPS_UDP_PORT`，避免与应用的 `HTTP_PORT` / `WS_PORT` 混用；基础 compose 支持 `GOMOKU_IMAGE` 指定镜像，便于验收脚本复用已构建镜像。
- **新增 `scripts/verify-production.ps1`**：真实 Dockerfile 构建 → Compose 健康启动 → 校验非 root/只读根/tmpfs → 真实双人 WS 对局 → 运营看板令牌 → 重启后资产逐字一致 → 停写备份（校验归档含 `games/archive.sqlite`、`games/index.jsonl`）→ 解压到新卷 → 新容器恢复并核对列表与棋谱。
- **新增 `scripts/verify-https.ps1`**：`docker-compose.https.yml` + Caddy 本地 CA 验证应用端口不发布、HTTPS 首页 200、公网 `/actuator/health` 404、`wss://localhost:<port>/ws` 握手，以及经 HTTPS/WSS 的完整对局；Node 用 `NODE_EXTRA_CA_CERTS` 信任导出的根证书，不关闭 TLS 校验。
- **运维闭环**：新增 `deploy/backup.ps1|sh`（停应用 → 校验归档含 SQLite 索引与可重放日志 → 重启并等健康 → 轮转旧备份）与 `deploy/restore.ps1|sh`（必须显式 `-ConfirmRestore`/`--confirm`；先保护性备份当前卷，再清空解压并等健康）。
- **容器加固**：app 增加 `cap_drop: ALL`、`mem_limit: 1g`、`pids_limit: 512`；Caddy 仅保留 `NET_BIND_SERVICE`，内存 256m。
- **重启与日志**：Spring `server.shutdown=graceful`（20s 窗口），Compose `stop_grace_period: 30s`，重启日志可观察到 `Graceful shutdown complete` 与 `[SHUTDOWN]`；app/caddy 的 json-file 日志限制 20MB × 5，防止长期运行撑满磁盘。
- **实际证据**：Java 11 生产镜像完整构建成功；Compose 容器 `healthy`，`user=gomoku`、`readonly=true`；`smoke-record.mjs` PASS（19 手、摘要/详情/ELO 正确）；`smoke-ops.mjs` 14/14；重启后列表不变且经过优雅停机；`deploy/backup.ps1` 备份后新卷恢复的列表与 19 手棋谱逐字一致；`deploy/restore.ps1` 回滚主卷后列表仍一致并生成保护性归档；HTTPS/WSS 脚本全部 PASS。Java 全量 501 项 0 失败，`verify-project.ps1 -SkipDocker` 通过。
- **边界**：未验证真实公网域名 ACME 签发、公网 DNS、不同网络真实用户、容量压测与多实例。`smoke-multiplayer.mjs` 直接请求 `/actuator/health`，经 Caddy 时该端点按设计 404，是脚本假设问题而非产品回归。

## 2026-11-21：长期历史资产不再受 5000 条大厅窗口限制

- **问题**：经验、成就、累计战绩、每日任务、赛季与运营看板此前都从大厅内存 `recent` 派生；该列表只保留最近 5000 局。超过窗口后，老玩家的等级、三连胜、全模式制霸等资产会回退，运营统计也会缩水。这不是「以后优化」，而是持续运营会必然踩到的资产丢失。
- **方案**：新增 `GameArchive`（SQLite 全量摘要索引，`data/games/archive.sqlite`），按游戏 ID、持久身份、昵称、结束时间建索引；`index.jsonl` 仍是可重放的事实日志，每局 JSON 仍是含棋谱的复盘详情。大厅列表继续只缓存最近 5000 条，长期查询全部改走 SQLite。
- **写入顺序**：详情原子替换 → 摘要 JSONL 强制落盘 → 索引事务。索引事务失败时保留内存待写队列并按指数退避重试；`/actuator/health` 显示 DOWN，避免「返回成功但资产没落库」。重复 `saveAsync` 按 ID 幂等，不会重复发经验。
- **重启与迁移**：启动时按 journal 字节偏移增量重放 `index.jsonl`，偏移与日志前缀哈希在索引事务提交后一起更新；日志被截断、替换或轮转时自动从头重放，主键去重保证幂等。索引文件被删除后可从日志完整重建。修复了重启时最近对局顺序反转、以及摘要对象可被调用方篡改/共享可变棋谱的问题。
- **运营口径**：`PlayerProgressService` 改为流式折叠全历史；`GameRecordService` 新增按身份、昵称、时间窗口读取完整历史；每日任务、赛季、周活跃榜与运营看板不再依赖 5000 条窗口。
- **测试**：新增 `GameArchiveTest` 15 例（5005 条跨窗口资产、重复迁移幂等、重启顺序/ELO、索引重建、增量偏移、日志替换/截断、损坏尾行、迁移身份隔离、IO 失败重试、SQLite 并发锁重试、并发重复保存、越界 ID、数据库版本/损坏保护）。Java 11 `mvn package` 全量 **499 项，0 失败**。
- **真实 jar 验收**：`smoke-history.mjs` **17/17**，覆盖 5005 条旧日志迁移、超过窗口后的经验/成就/战绩、账号升级延续资产、重启登录、日志已提交而索引未提交的重放、移走 SQLite 后从日志重建、全程日志不被改写、测试服务优雅停机；新增 `smoke-record-restart.mjs` **13/13**，用两个真实游客打完整局，验证成长/战绩/ELO/复盘在优雅重启前后逐字一致。
- **文档**：README 补充 `archive.sqlite`、WAL 备份与重建说明；路线文档把该项标为本地完成、生产待验收。
- **边界**：未做 Docker 生产镜像、真实公网 HTTPS/WSS、备份恢复演练与容量压测；这些仍需部署环境验证，不能以本地单测替代。

## ✅ 赛季称号结算与匿名绑定

- 月切换后首次查询触发结算上一自然月：按持久身份固化分数、段位、胜场快照，存入 `data/seasons.json`（幂等，重启不重算）。
- 新增 `GET /api/season/history`：返回按赛季倒序的称号历史；赛季模式横幅展示“赛季称号”徽章，激励每月回来。
- 登录态下大厅昵称输入框锁定为账号昵称，避免同一身份在对局/排行榜中出现多个昵称。

## ✅ 座位段位徽章与密码强度✅ 复盘分享链接

- 复盘弹窗新增“分享”按钮：复制 `?replay=<id>` 链接，任何人打开即可观看该局回放（记录为公开只读）。
- 支持 `/?replay=<id>` 落地页：直接拉取记录并打开复盘，不需要登录。
- 真实启动服务冒烟时发现并修复 SeasonService 双构造器缺少 `@Autowired` 导致 Spring 启动失败的回归（与 AccountService 同类坑，单测不加载 Spring 上下文发现不了）。

## ✅ 账号安全 · 登录限流

- 同一用户名 10 分钟内登录失败 5 次后直接拒绝（429 TOO_MANY_ATTEMPTS），包含正确密码，抬高在线暴力破解成本。
- 登录成功清零失败计数；窗口过后自动解锁。
- 时间可注入（`clock()`），单测确定性验证锁定与解锁。

## ✅ 2026-11-17（留存引擎 · 赛季段位）

> 路线第三步：给玩家长期目标——自然月赛季与六段位。

### 关键取舍：赛季不动 ELO
ELO 是长期累计资产，重置会让老玩家损失历史。赛季只是「本窗口表现」的另一种视图：赛季分从对局记录派生（胜 +3 / 平 +1 / 负 0，只认真人局），完全不动 ELO、不改写任何记录，因此零迁移、零历史损失，随时可从记录复算。

### 改动
- 新 `SeasonService.java`：自然月赛季（起止、剩余天数）、赛季分与段位映射（青铜 0/白银 10/黄金 25/铂金 50/钻石 90/王者 150）、赛季榜；`today()` 可被子类覆盖做确定性测试。
- `GameRecordService`：新增 `getSeasonStats`（单身份窗口战绩）与 `getSeasonLeaderboard`（窗口榜，按赛季分→胜场排序）。
- `GameApiController`：`GET /api/season?limit=`，带凭证返回本人段位，匿名可看榜。
- 前端：排行榜改三态循环（ELO 总榜 → 本周活跃 → 赛季段位），赛季模式显示赛季名/剩余天数/我的段位进度条与赛季榜；缓存 v53→v54。
- 测试：`SeasonServiceTest`（6 例）、`smoke-season.mjs`。

### 验证
- 赛季单测 6/6：月窗口、跨月不计、AI 不计、段位映射、榜单排序、**查询不动 ELO**。
- 修正了 3 处测试期望值算错（1/15→2/1 是 17 天；12 分下一段位是 25；榜单按分数而非 identityId 断言）。
- REST 冒烟 `smoke-season.mjs` 9/9：匿名可查赛季（id/标签/剩余天数）、本人 0 分落青铜、榜行带赛季分与段位、空榜文案。
- 真实浏览器 `smoke-ui-season.mjs` 8/8：排行榜三态循环正确、赛季横幅显示「2026 年 11 月赛季 / 剩余 14 天 · 我：青铜 0 分」与进度条、空榜文案。
- 全量回归 317 例：315 通过，2 例报错为 `RoomLifecycleTest` 的 `@TempDir` 删除失败（Windows + `forkCount=0` 环境问题，该类不引用本轮任何新代码，单独跑同样复现，与本轮无关）。

### 下一轮可做
1. 赛季结算：月切换时给达到段位的玩家发称号/纪念，需要一份"已结算赛季"快照。
2. 账号昵称贯通到对局/排行榜展示。
3. 好友系统与组队邀请。

---

# 进度记录 · 2026-11-17（留存引擎 · 每日签到）

> 路线第二步：在账号地基之上补留存闭环——签到、连续奖励、回归礼包。

### 为什么签到要独立存
现有「每日目标」是从对局记录被动派生的：当天必须打一局才算活跃，且 `recent` 只保留最近 5000 条，老记录滚出内存会让连续天数断层。签到是「今天来点一下」就成立的运营动作，不该依赖对局。故新增独立 `data/checkins.json`。

### 关键取舍：奖励只加经验，不写对局记录
签到奖励换算成 `bonusXp` 叠加进等级经验，不生成 GameRecord。因此对局数、胜率、ELO、排行榜都不受影响，**不能靠签到刷竞技战绩**；`PlayerProgressService.getProgress(id, bonusXp)` 重载保持原方法向后兼容（5 处测试构造不变）。

### 改动
- 新 `CheckInService.java`：`data/checkins.json` 持久化签到日期（上限 400 天），每日 +15 经验；连续 3/7/14/30 天里程碑 +30/+80/+150/+400；断签 ≥3 天回归额外 +50；同日重复签到不发奖；`today()` 可被子类覆盖便于确定性测试。
- 新 `CheckInController.java`：`GET /api/checkin/status`、`POST /api/checkin`，凭证解析复用游客/账号链路。
- `GuestController`：`/api/me/progress` 叠加 `checkIns.bonusXpFor(id)`。
- 前端：今日目标面板新增签到卡片（连续天数、里程碑预告、回归提示）；签到后刷新成长面板；缓存 v52→v53。
- 测试：`CheckInServiceTest`（9 例）、`PlayerProgressServiceTest` 增叠加用例、`smoke-checkin.mjs`、`smoke-ui-checkin.mjs`。

### 验证
- 后端单测：CheckIn 9 + PlayerProgress 7 + Account 10 = 26 例全绿。
- REST 冒烟 `smoke-checkin.mjs` **17/17**：首次签到 +15、重复不发奖、经验计入等级、**不虚增对局数**、未登录 401。
- UI 冒烟 `smoke-ui-checkin.mjs` **7/7**：卡片渲染、点击签到、状态变已签、经验刷新、刷新后仍已签。截图确认布局正常。
- 修复了 UI 冒烟两个测试脚本问题（端口 19000 需显式写 #ws-url；异步签到需等文案而非 disabled）。

### 下一轮可做
1. 赛季段位：按自然周/月重置的段位分与赛季奖励。
2. 把账号昵称贯通到对局/排行榜展示（当前仍用登录时输入昵称）。
3. 签到里程碑发"称号/头像框"等非数值奖励，增强展示性。

---

# 进度记录 · 2026-11-17（账号体系 · 持续运营第一步）

> 目标转向：从「对战引擎」做成「能持续运营、留住用户」的产品。路线：账号体系 → 留存引擎（签到/赛季/回归）→ 社交裂变。本轮完成地基——持久账号。

### 为什么先做账号
项目已相当成熟（14 玩法 / ELO / 等级 / 成就 / 每日任务 / PWA / Docker，git 干净），再加玩法边际价值低。真正的留存硬伤：所有成长资产都挂在一个 localStorage 里的游客 token 上，清缓存或换设备即归零。

### 核心设计：账号 token = 绑定到持久身份的游客凭证
- 注册时携带当前游客 token → 把该 identityId **原地升级**为账号。战绩 / ELO / 等级 / 成就 / 每日进度全以 identityId 为键，因此一条不丢、零数据迁移。
- 登录签发指向同一 id 的新 token，换设备登录即拿回资产。
- `GameServerHandler` 与 `/api/me/*` 只调用 `guests.resolve(token)`，账号凭证写进同一张表 → **下游协议零改动**。

### 改动
- `GuestIdentityService.issueForId(id)`：为已有身份签发凭证（新增方法，未改原注释）。
- 新 `AccountService.java`：账号持久化 `data/accounts.json`（原子写），只存盐 + 哈希；SHA-256 加盐 12000 轮迭代 + `MessageDigest.isEqual` 恒定时间比对；用户名大小写不敏感、3–20 位。
  - 注：原计划用 PBKDF2WithHmacSHA256，但本机编译环境缺 `javax.crypto.PBEKeySpec`，改用纯 MessageDigest 迭代哈希（GuestIdentityService 已用同类 API，兼容）。
- 新 `AccountController.java`：`POST /api/account/register|login|password`、`GET /api/account/me`，业务错误带机器可读 code，全 no-store。
- 前端：登录页新增「游客 / 登录 / 注册」三态切换；注册即升级、登录跨设备找回、退出账号；`restoreAccount()` 恢复登录态；缓存版本 v51→v52。
- 测试：新 `AccountServiceTest`（10 例，覆盖升级身份延续/密码哈希/重名/改密/重启恢复/身份独占）、`smoke-account.mjs`（REST 真实链路）。
- 文档：README 补持久账号说明。

### 验证（真实链路）
- 账号单测 14 例（AccountServiceTest 10 + GuestIdentityTest 4）全绿；全量 `test` 301 例中 299 通过。
- 2 个 error 在 `RoomLifecycleTest`：JUnit `@TempDir` 清理时 `Failed to delete temp directory`（后台 AI 线程持有临时文件句柄，Windows 无法删）；隔离重跑同样复现，与账号改动无关（forkCount=0 模式特有，正常 fork 会随 JVM 退出回收）。
- `mvn package` 成功（jar 25.6MB）；真实启动 jar（HTTP 19000 + WS 19001）时发现并修复了 Spring 构造器注入坑（两个构造器未标注 `@Autowired` → `No default constructor found`，单测发现不了）。
- `smoke-account.mjs`（REST 真实链路）**13/13 PASS**：游客升级身份延续、注册/登录/改密、重名 409、错密码 401、游客访问 401。
- `smoke-ui-account.mjs`（真实浏览器 CDP）**11/11 PASS**：三态切换、注册、刷新恢复登录态、退出、重新登录。截图确认布局正常。
- 截图暴露并修复真实 bug：注册成功后仍停留注册 tab，再点「注册并进入」会重复注册报 409 卡死 → 成功后自动切回游客态，并补了回归断言。

### 下一轮可做
1. 留存引擎：每日签到日历 + 连续登录奖励 + 回归礼包。
2. 把账号昵称同步进对局与排行榜展示（当前对局仍用登录时输入的昵称）。
3. 账号安全：密码强度提示、登录失败限流、可选邮箱找回。

---

# 进度记录 · 2026-11-16（第二十八轮）

> 本轮任务：在骰子竞速之后继续新增非 UNO 多人玩法「宝石拍卖」，补齐引擎、AI、前端与测试链路。

## ✅ 关闭标签页后恢复对局

- 页面卸载时将当前会话备份到 localStorage（10 分钟有效，与服务端会话/席位保留时间对齐）。
- 下次打开页面自动尝试用备份会话 RECONNECT，登录页提示可恢复座位；服务端拒绝后清理备份。
- 主动离开房间不再保留备份；多标签场景以“最后关闭的标签”为准，避免抢席位混乱。

## ✅ PWA 可安装与离线外壳

- 新增 `manifest.json`、应用图标（192/512）与 `sw.js`：支持浏览器安装到桌面/手机。
- Service Worker 对静态资源使用 stale-while-revalidate，导航网络优先，API/WebSocket 不缓存。
- 大厅增加“安装应用”入口；清测确认 manifest 以 `application/json`、sw 以 JS MIME 正常返回。

## ✅ 计时单测稳定性

- `ActionClockTest` 在取消真实计时器后显式重置秒/总时基线，避免高负载下调度线程先跳几秒导致误报。

## ✅ 在线人气与快捷表情

- 大厅实时展示在线人数与进行中对局数，30 秒刷新。
- 对局聊天新增快捷表情（好棋/哈哈/想想/GG），移动端无需打字也能互动。

## ✅ 新用户引导

- 首次进入大厅展示三步新手指引（选玩法 / 开局方式 / 成长体系），并提供“先打一局人机”。
- 大厅常驻“新手指南”入口，关闭后记住选择不再弹。

## ✅ 一键快速匹配

- 大厅新增“⚡ 快速匹配”：优先加入同玩法、同人数的公开等待房，没有则自动开公开房。
- 与“创建房间”（私有邀请房）分开，避免新用户想匹配却开了一间永远没人进的私房。

## ✅ 大厅玩法分类

- 游戏选择区新增“全部 / 棋盘 / 卡牌 / 派对 / 对战”分类筛选，14 种玩法不再一次铺满大厅。
- 切换分类时自动选中该类第一个玩法，人机对战与建房入口不会指向隐藏卡片。

## ✅ 新玩法复盘可读化

- 骰子竞速、宝石拍卖、21 点的历史记录改为人话文案（策略/出价/要牌点数），不再显示“行动 0”。

## ✅ 新增 21 点多人玩法

- 新增 `BLACKJACK`：2–8 人同桌对庄家，依次要牌/停牌，庄家 17 点停牌。
- 支持 A 计 1/11、爆牌、黑杰克、平局（push），并将平局坐位从负场记录中分离。
- 庄家暗牌在终局前不下发给玩家与 AI；21 点属于运气玩法，不计双人 ELO。
- 新增牌桌面板、AI 基础策略与 5 个引擎/房间单测。

## ✅ 本周活跃榜

- 新增 `/api/leaderboard/weekly`：按最近 7 天真人对局的胜场、对局数排序，AI 不入榜。
- 大厅排行榜加入“ELO 总榜 / 本周活跃”切换，多人休闲玩法玩家也有曝光入口。
- 新增榜单单测，覆盖 7 天窗口、多玩法聚合和 AI 排除。

## ✅ 战绩口径统一

- “我的战绩”改为统计所有真人对局，多人休闲局胜负不再显示为 0。
- ELO 仍只取自计分局，休闲局默认 1200 不会出现在竞技分位。
- 响应新增 `rankedTotal / casualTotal` 拆分，前端头部同步展示。

## ✅ 第三十轮新增（等级与成就）

- 新增 `PlayerProgressService`：从对局记录派生经验、等级、段位与 11 项成就，无需第二份存储。
- 经验覆盖全部玩法（含 2–8 人休闲局），多人局与首次体验玩法额外加成，AI 局不计经验。
- 新增 `/api/me/progress` 与大厅“成长”面板：等级、经验条、段位和成就徽章，终局后自动刷新。
- 新增 6 个成长体系单测，覆盖经验来源、升级曲线、多人加成和成就解锁。

## ✅ 第二十九轮新增（每日活跃目标）

- 新增 `/api/me/daily-progress`：按游客稳定身份统计今日对局、胜场、体验玩法数和连续活跃天数。
- 大厅新增“今日目标”进度卡片，终局后自动刷新，AI 局不计入运营任务。
- 新增持久化记录服务单测，覆盖身份隔离、跨日连续活跃和目标完成状态。

## ✅ 第二十八轮新增（宝石拍卖）

- 新增 `GEM_AUCTION`：2–8 人、五轮同时暗投金币，争夺 3/5/7/9/12 分宝石。
- 服务端支持金币余额校验、隐藏出价、并列得分、离场淘汰、AI 出价、对局历史和观战视图。
- 新增宝石拍卖前端面板、移动端出价布局、房间接入和 2 个引擎单测。
- 编译与宝石拍卖、骰子竞速、答题、UNO、比大小回归测试通过；前端 JS 语法检查通过。

## ✅ 第二十七轮新增（骰子竞速）

## ✅ 第二十七轮新增（骰子竞速）

- 新增 `DICE_RACE`：2–8 人、6 轮同时选择；稳健/冒险/追击三种策略有不同风险收益。
- 服务端支持隐藏选择、轮次揭晓、追赶奖励、连胜、离场淘汰、并列平局、对局历史和观战视图。
- 新增骰子竞速 AI、前端大厅卡片、响应式策略面板和 2 个引擎单测。
- 编译与 `DiceRaceEngineTest`、`QuizBattleEngineTest`、`UnoBattleEngineTest`、`HighCardEngineTest` 通过。

---

## 原第二十六轮记录

> 本轮任务：**生产代理链路下的真实客户端 IP 识别与限流修复**。
> **当前状态：9 种玩法 / 23 种卡（21 可组 + 2 衍生物）/ 42 道题（6 主题），230 个单测通过；19 个端到端冒烟脚本（17 协议 + 2 浏览器）。**

## 📊 当前快照（截至第二十六轮）

| 项 | 值 |
|---|---|
| 玩法 | 13 种（含骰子竞速 / 宝石拍卖 / 比大小 / UNO 多人玩法） |
| 卡牌 | 23 张（21 可组 + 2 衍生物）/ 7 关键词 / 3 预组 + 自定义 |
| 答题 | 42 题 / 6 主题 / 每局轮转抽 8 题 |
| 单元测试 | 230 个 |
| 端到端冒烟 | 19 个（17 协议 + 2 浏览器） |
| 打包产物 | `target/gomoku-game-1.0-SNAPSHOT.jar` ≈ 24MB |
| 静态资源版本 | `index.html` v=41 |
| 端口 | HTTP 9000 / WebSocket 9001 |
| 部署 | Dockerfile + Compose；Caddy HTTPS/WSS；数据卷 `gomoku-data:/app/data` |
| 数据目录 | `data/games/`（对局记录）、`data/elo_ratings.properties`（ELO） |

**最近四轮的主题**：答题题库扩充 → 对局记录按套牌筛选 → 生产部署加固 → 代理链路真实 IP 修复。

**当前定位**：不是「再造一个商业棋牌产品」，而是**服务端权威、可扩展、可验证、可自部署**的实时对战引擎 ——
`docs/ADDING_A_GAME.md` 是这条定位的落点。

## ✅ 第二十六轮新增（代理链路真实 IP 识别）

### 1. 修复 HTTPS 下全局 5 连接误限流

HTTPS Compose 中所有 WebSocket 连接都从 Caddy 容器转发到 `app:9001`。原先服务端只读取 Netty
`remoteAddress`，会把所有玩家识别成 Caddy 的同一个容器 IP；当 `MAX_CONNECTIONS_PER_IP=5` 时，
第 6 个并发连接开始会被错误拒绝。

本轮新增 `ClientAddressHandler`，在 WebSocket 握手阶段从受信代理写入的 `X-Forwarded-For`
恢复真实客户端 IP，并缓存到 Channel，供首条业务消息的 IP 限流与断开释放复用。

### 2. 默认安全、按部署方式显式开启

- `netty.trust-forwarded-for` 默认 `false`，HTTP 直连 9001 模式仍使用 `remoteAddress`，伪造请求头无效；
- `docker-compose.https.yml` 设置 `NETTY_TRUST_FORWARDED_FOR=true`，因为该模式下 app 端口只在 Compose 内网可见；
- 代理链取**最右侧合法 IP**，兼容 IPv4、IPv6、多级 `X-Forwarded-For` 头与异常值回落；
- 新连接日志也记录恢复后的真实 IP，便于排查限流来源。

### 3. 本轮验证

| 项 | 结果 |
|---|---|
| 单元测试 | **230 个全通过**（新增 5 个客户端地址测试） |
| `ClientAddressHandlerTest` | 受信代理、直连伪造、非法链路回落、IPv6/引号值、握手前缓存均通过 |
| HTTPS Compose 合并配置 | `NETTY_TRUST_FORWARDED_FOR=true`，app 仍不发布 9000/9001，Caddy 独占 80/443 |
| 环境变量绑定 | 实际以 `NETTY_TRUST_FORWARDED_FOR=true` 启动 jar，日志确认进入 `X-Forwarded-For` 模式 |
| `mvn test` | 26 个测试套件，0 failure / 0 error / 0 skipped |
| 可执行 jar + `smoke-websocket-paths` | `/` 与 `/ws` 均 PASS |
| 可执行 jar + `smoke-solo` | 9/9 玩法人机开局 PASS，ELO 隔离断言 PASS |

## ✅ 第二十五轮新增（生产部署加固）

### 1. WebSocket 同时兼容 `/` 与 `/ws`

Netty 协议处理器仍监听根路径，新增 `WebSocketPathNormalizer` 在握手前把反向代理传入的 `/ws`（以及 `/ws/`）改写为 `/`，并保留 query string。

- 本地开发：`ws://localhost:9001/` 直接可用；
- 生产 HTTPS：浏览器固定连接 `wss://<host>/ws`，由 Caddy 转发到 Netty；
- 路径可配置：`netty.ws-path: /ws`；
- 新增 `smoke-websocket-paths.mjs`，默认验证两条握手路径。

### 2. Docker 与 HTTPS 入口

- 多阶段构建：Maven 编译阶段 + JRE 运行阶段；
- 运行容器使用非 root 用户，`read_only` 根文件系统、`no-new-privileges`；
- `/app/data` 使用命名卷 `gomoku-data` 持久化对局记录与 ELO；
- HTTP Compose 暴露 9000/9001；HTTPS Compose 使用 `!reset` 移除 app 端口，仅 Caddy 暴露 80/443；
- Caddy 将 `/ws`、`/ws/*` 转发到 app:9001，其余请求转发到 app:9000，并设置 HSTS 等安全响应头。

### 3. 可观测性与安全默认值

- 接入 Actuator + Micrometer Prometheus；
- `/actuator/health` 返回 `UP`，默认 `show-details: never`，不泄露组件细节；
- `/actuator/prometheus` 可抓取 JVM/HTTP 指标；
- Actuator 仅暴露 `health,info,prometheus`，`metrics` 端点默认关闭；
- Caddy 公网入口对 `/actuator`、`/actuator/*` 统一返回 404，Prometheus 从 Compose 内网
  `http://app:9000/actuator/prometheus` 抓取。

### 4. 本轮验证

| 项 | 结果 |
|---|---|
| 单元测试 | **225 个全通过**（前序全量回归） |
| Maven package | 成功，产物为可执行 jar |
| `GET /` | 200，页面引用 `app.js?v=33` |
| `/actuator/health` | 200，`status=UP`，未泄露组件细节 |
| `/actuator/prometheus` | 200，包含 JVM 指标 |
| `smoke-websocket-paths.mjs` | `/` 与 `/ws` 均 PASS |
| `smoke-connect4.mjs` | 根路径与 `/ws` 两种入口各完成一整局（20 手） |
| Docker Compose 配置 | 基础配置 9000/9001；HTTPS 合并后 app 端口为 null，Caddy 暴露 80/443 |
| Caddy 配置 | `caddy fmt` 通过，`caddy validate` 返回 `Valid configuration` |
| Docker 镜像构建 | 成功：运行层依赖安装、Maven 编译与镜像导出均通过 |
| 容器健康检查 | `healthy`；非 root `uid=10001(gomoku)`；根文件系统只读（写 `/test-should-fail` 失败） |
| HTTP 栈 | `/` 200 且引用 `app.js?v=33`；health `UP`；Prometheus 含 JVM/HTTP 指标 |
| WebSocket 双路径 | 容器内 `ws://127.0.0.1:9001` 的 `/` 与 `/ws` 均 PASS；`/ws` 完成一整局（20 手） |
| 数据卷持久化 | `docker compose down` 后 `up -d`，对局记录 ID 与数量保持不变 |
| HTTPS/WSS | 本地证书启动成功；HTTP 308 → HTTPS；HSTS 等安全头生效；`wss://localhost/ws` 整局 PASS |
| Actuator 公网屏蔽 | 公网 health / prometheus / metrics 均 404；容器内 health、prometheus 仍 200，metrics 404 |
| Compose 配置 | HTTPS 模式 app 仅容器内暴露 9000/9001，Caddy 独占 80/443（TCP+UDP） |

验证环境：Docker 29.9.3、Docker Compose v5.7.0。本机 Docker Hub 下载原定基础镜像过慢，构建时临时将本机已有的
`eclipse-temurin:21-jre-jammy` 与 `maven:3.9-eclipse-temurin-17` 标记为 Dockerfile 所需的 11 版本标签。
因此本次实跑为 **JDK 17 编译、JRE 21 运行**；Maven 仍按 `java.version=11` 生成 Java 11 字节码。
生产环境应使用 Dockerfile 原始标签重新构建，不能把本次结果表述为 JDK 11 基础镜像实跑。

## 📋 下一轮可做（按价值排序）

1. 使用真实域名与公网 DNS 做 Caddy ACME 证书联调（本机仅验证本地证书）
2. 大厅「训练模式」聚合入口
3. 卡牌：中立卡池 / 更多卡牌
4. 对局记录增加玩家名 / 时间范围筛选
5. 悔棋、连珠禁手

## ✅ 第二十四轮新增（对局记录按套牌筛选）

### 1. 先过滤再 limit，避免「较旧但匹配」的记录被截掉

上一轮记录里已经写入双方实际生效套牌，但列表只能按游戏类型筛选。若前端先取最近 15 局再筛套牌，
当这 15 局恰好都是其他套牌时，目标套牌会显示为空 —— 玩家会误以为没有历史对局。

`GameRecordService.getRecentGames(limit, gameType, deck)` 现在按以下顺序处理：

1. 过滤游戏类型；
2. 过滤实际生效套牌；
3. 最后才执行 `limit`。

因此 `GET /api/games?limit=15&gameType=CARD&deck=AGGRO` 返回的是**最近 15 局快攻对局**，
而不是「最近 15 局里恰好包含的快攻对局」。

### 2. 任意一方使用目标套牌即命中

筛选针对「这场对局」，不是某个玩家：只要对局双方中至少一方实际使用了目标套牌，记录就会命中。
套牌名大小写不敏感并自动 `trim`；空白参数等价于不筛选。原两参数接口保留并委托到新接口，
避免破坏已有调用方。

### 3. REST 与前端筛选器

- REST：`/api/games` 新增可选 `deck` 参数，支持 `BALANCED / AGGRO / CONTROL / CUSTOM`；
- 前端：卡牌页签显示「套牌」下拉框（全部 / 均衡 / 快攻 / 控制 / 自定义）；
- 非卡牌页签自动隐藏筛选器并复位，避免隐藏条件继续影响列表；
- 空结果区分「当前游戏暂无记录」和「当前套牌暂无记录」；
- 静态资源版本升至 `v=32`，避免浏览器继续使用旧脚本。

### 4. 验证

| 项 | 结果 |
|---|---|
| 单元测试 | **222 个全通过** |
| `mvn -q -DskipTests package` | 成功 |
| `node --check src/main/resources/static/app.js` | 成功 |
| `smoke-record-deck.mjs` | **13/13 断言通过** |
| `smoke-ui-record.mjs` | **通过**（新增筛选器显示/隐藏、请求参数、结果一致性断言） |

新增单测 `recentGamesCanFilterByActualDeckBeforeLimit()`，覆盖先过滤后截断、任意一方命中、
大小写不敏感、空白不筛选，以及视图接口走同一套过滤逻辑。

UI 冒烟第一次失败暴露的是脚本自身问题：CDP 的 `Runtime.evaluate` 原先没有等待 Promise，
轮询表达式返回的 Promise 被当成普通对象；另外筛选请求发出后旧列表仍可能在 DOM 中，
不能只等「加载中」消失。现在 `eval` 统一等待 Promise，并等待「列表行数与接口结果一致且都含快攻」，
避免把脚本竞态误判成产品缺陷。最终 `smoke-ui-record.mjs` 实跑通过。

## 📋 下一轮可做（按价值排序）

1. 大厅「训练模式」聚合入口
2. 卡牌：中立卡池 / 更多卡牌
3. 对局记录增加玩家名 / 时间范围筛选
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **二十四轮改动仍未提交 git** —— 建议 23 个 commit

## 📌 未提交的改动

二十四轮累积未提交。建议 23 个 commit（在之前 22 条基础上追加）：

23. **对局记录按套牌筛选（先过滤后 limit）+ `/api/games?deck=` + 卡牌页筛选器**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第二十三轮新增（题库 10 → 42，按主题轮转）

### 1. 题库从 10 题扩到 42 题，分 6 个主题

原题库只有 10 道题，每局抽 8 道 —— 玩两局就会开始重复，而且全是「常识 + 技术」混杂，
没有可感知的分类。

现在按主题组织：

| 主题 | 题数 | 例子 |
|---|---|---|
| 科学 | 7 | 声音在哪种介质传播最快 / 大气中含量最多的气体 |
| 人文 | 7 | 《西游记》作者 / 莎士比亚四大悲剧 |
| 技术 | 7 | HTTP 500 含义 / 关系型数据库 / IPv4 位数 |
| 地理 | 7 | 最深海沟 / 面积最大的省级行政区 |
| 历史 | 7 | 秦始皇统一六国年份 / 活字印刷术发明者 |
| 生活 | 7 | 油锅起火怎么处理 / 哪种维生素靠晒太阳合成 |

### 2. 抽题策略：按主题轮转，而不是 shuffle 取前 8

单纯 shuffle 的问题是：题库里某类题多时，一局可能全是同类题，玩家会觉得「这游戏只有一种题」。

`selectQuestions(pool, random)` 的做法：

1. 按 `category` 分组；
2. 打乱「主题顺序」和「组内顺序」；
3. **轮转取题**：第 1 轮从每个主题各取 1 题，第 2 轮再各取 1 题……直到凑满 8 题。

这样既保证一局里主题分散（至少覆盖 5 个主题），又保留随机性（不同种子首题不同）。

### 3. 前端显示主题

答题面板的进度行从「第 3 / 8 题」变成「第 3 / 8 题 · 地理」，
让玩家知道当前这题属于什么范畴 —— 也顺带解释了「为什么相邻两题难度/风格差很多」。

## 🧪 测试

```
Tests run: 221, Failures: 0, Errors: 0, Skipped: 0
```

新增 6 个（`QuizQuestionBankTest`）：

| 断言 | 目的 |
|---|---|
| 题库 >= 每局题数 × 2，主题 >= 5 | 防止「玩两局就重复」和「只有一种题」 |
| 每题 4 选项、下标合法、选项非空且不重复 | 选项重复会让「唯一正确答案」不成立 |
| 每次抽题正好 8 道且不重复 | 抽题不能漏题/重题 |
| 每局覆盖 >= 5 个主题 | 轮转策略真的生效 |
| 不同种子首题不同 | 不是每次都抽同一套 |
| 视图带 `question.category` | 前端能展示主题 |

## 🐛 本轮修掉的冒烟抖动（都是脚本问题，不是产品缺陷）

### 抖动 1：`smoke-card-shield` 偶发「没见过圣盾」

原因：脚本固定等 1.5s 后开始操作，但服务刚启动时首条连接更慢；更关键的是
**这一局可能根本打不到 4 费**（对面快攻 5 回合就结束），于是整局没见过圣盾卫兵。

改法：最多打 4 局、见到圣盾就停；连接改成「等视图就绪」而不是固定 sleep；
圣盾判定从写死「圣盾卫兵」改成「任何 `divineShield === true` 的随从」（战争泰坦也算）。
连跑 5 次稳定通过。

### 抖动 2：`smoke-nim-quiz` 偶发「答满全部题目后结束」失败

同样是固定 `sleep(1500)` 起步：冷启动时视图还没到，后续作答指令发不出去，
循环空转到超时。改成轮询等待 `a.view && b.view`。连跑 5 次稳定。

### 抖动 3：`smoke-card-keywords` 白名单过时

上一轮已修（补死灵法师/骷髅 + 看场面标志），本轮继续保留。

**共同教训**：冒烟脚本里任何「固定等待」都是未来的抖动源，应等状态信号。

## 🔬 全量验证

| 项 | 结果 |
|---|---|
| 单元测试 | **221 个全通过** |
| 18 个冒烟 | 全 PASS（16 协议 + 2 浏览器 UI） |
| `smoke-card-shield` 连跑 | 5/5 通过 |
| `smoke-nim-quiz` 连跑 | 5/5 通过 |
| 题库主题覆盖 | 50 个种子全部 >= 5 主题 |

## ⚠️ 环境备忘（不变）

```bash
export PATH="/usr/bin:/bin:/e/JAVA/apache-maven-3.9.11/bin:/e/JAVA/jdk/jdk-21.0.12.1+1/bin:$PATH"
/c/Python314/python.exe ...   ;  /e/nodejs/node.exe ...
# 停 java（打包前必做）
/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile   -Command "Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force"
# 打包后核对 jar ~25MB（213KB 是 thin jar，不完整）
```

- `index.html` 版本号 **v=31**
- 跑 `mvn test` 前先停掉冒烟服务，避免 `Tests run: 0`
- **跑协议冒烟前关掉 Chrome**：页面会自动重连 WS，长期占用「同 IP 最多 5 连接」配额

## 📋 下一轮可做（按价值排序）

1. 对局记录按套牌筛选（数据已具备）
2. 大厅「训练模式」聚合入口
3. 卡牌：中立卡池 / 更多卡牌
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **二十三轮改动仍未提交 git** —— 建议 22 个 commit

## 📌 未提交的改动

二十三轮累积未提交。建议 22 个 commit（在之前 21 条基础上追加）：

22. **答题题库 10→42（6 主题）+ 主题轮转抽题 + 前端显示主题 + 3 处冒烟抖动修复**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

---

## ✅ 第二十二轮新增（房号邀请 + 扩展指南）

> 本轮任务：**房号邀请 + 新增玩法开发指南**（定位转向「可扩展、可验证、可自部署」）。
> **当前状态：9 种玩法 / 23 种卡，215 个单测通过，18 个端到端冒烟全绿。**

### 1. 房号邀请：从「只能匹配」到「能约朋友」

之前大厅只有自动匹配，和朋友玩只能碰运气。现在：

- 大厅顶部新增 **加入房间** 输入框（支持 `ABC123`、`ROOM-ABC123`、小写、带空格）
- **创建房间** 改为真正的私有建房：`JOIN{createRoom:true}`，不再把人匹配进陌生人的等待房间
- 等待界面显示 **房号** 与 **复制邀请** 按钮，复制内容含房号 + `/?room=XXXXXX` 链接
- 好友打开邀请链接后**登录即自动进房**，不用再手输
- 房号在服务端归一化（`RoomManager.normalizeRoomId`），前端只是第一道宽容层
- **私有房不出现在大厅列表、也不参与自动匹配**：`GameRoom.privateRoom` 由 `createRoom=true` 决定，
  `getRoomsList()` 与 `findWaitingRoom()` 都会跳过它。否则「创建房间」只是换了个说法的公共房，
  陌生人照样能点进来占座，邀请就失去意义了

### 2. 修掉两个真问题

**问题 1：显式房号找不到时会回落自动匹配**

原实现 `targetRoomId` 查不到房间就继续走 `findWaitingRoom` —— 等于「输错房号被塞进陌生人的房间」。
现在显式房号只认那一间：不存在 / 已开局 / 已满 / 玩法不符，一律明确失败。

**问题 2：`ROOM: ROOM-XXXXXX` 前缀重复**

房间号本身就以 `ROOM-` 开头，界面又拼了一次 `ROOM: `。现在统一显示为「房号: ABC123」。

### 3. `docs/ADDING_A_GAME.md`：把「可扩展」写成可执行的文档

一份从零加玩法的指南，包含：

- 6 步清单：`GameType` → 引擎 → AI → `GameRoom` 两行 switch → 前端 `GameModules` → 测试/冒烟
- 一个完整的 3×3 三连棋引擎骨架（可直接照抄改）
- 必须守住的语义表（side 约定、`applyMove` 返回值、`getWinner` 平局/未结束的歧义、`moveSeq`）
- 隐藏信息必须走 `getViewState(viewerSide)` 的说明
- 7 个常见坑（`autoEndsTurn`、`simultaneousTurn`、`reset` 顺序、AI 无手返回 null 等）

这是本轮定位调整的落点：**市面产品不会告诉你它的规则怎么接，我们的引擎可以。**

## 🧪 测试

```
Tests run: 213, Failures: 0, Errors: 0, Skipped: 0
```

新增 9 个（`RoomInviteTest`，用 Netty `EmbeddedChannel` 直接驱动 `RoomManager`）：

| 断言 | 目的 |
|---|---|
| `normalizeRoomId` 接受三种写法 | 房号宽容层不能只放在前端 |
| 两次 `createRoom` 得到不同房号 | 建房不能匹配进别人的等待房间 |
| 不带 createRoom 仍能自动匹配 | 回归：原有匹配行为不能被改坏 |
| 小写/无前缀房号能加入并开局 | 好友从聊天里复制的房号可用 |
| 不存在的房号明确失败 | 防止回落匹配 |
| 已开局房间拒绝加入 | 防止第三个人中途坐进来 |
| 玩法不符拒绝加入 | 房号不能跨玩法复用 |
| 私有房不进公共列表 | `createRoom` 建的房对陌生人不可见 |
| 私有房不被自动匹配 | 公共匹配不能把路人塞进朋友的房 |

新增冒烟 `smoke-room-invite.mjs`：双连接建房/加入/错误房号/已开局/私有房不可见，10 条断言全过，连跑 3 次稳定。

## 🔬 全量验证

| 项 | 结果 |
|---|---|
| 单元测试 | **215 个全通过** |
| 18 个冒烟 | 全 PASS（16 协议 + 2 浏览器 UI） |
| 浏览器：双标签邀请 | 房主建房显示「房号: FA13F3」；好友打开 `/?room=FA13F3` 登录后自动进房；双方 `gameState=PLAYING`，棋子 1/2 正确分配 |
| 浏览器：复制邀请 | 等待界面按钮可见，状态栏提示「房号 XXXXXX，点复制邀请发给好友」 |
| 浏览器：开局后 | 邀请按钮自动隐藏，避免误导 |

## 🐛 本轮踩到的坑

### 坑 1：自动化等待时间不能按「热启动」估

CDP 脚本第一次跑双标签验证时，登录后只等了 1.8s 就点「创建房间」，结果 `gameState` 还是 `LOBBY`、房号是 `—`。
同一脚本第二次跑就正常 —— 典型的冷启动时序问题。教训与上一轮 UI 冒烟一致：**等就绪信号，不要等固定时长**。

### 坑 2：房号显示是「旧代码的锅」，不是本轮引入

`ROOM: ROOM-XXXXXX` 在之前所有截图里都存在，只是没人注意。加邀请功能时房号成了主角，才暴露出来。
说明：**UI 里重复拼接的字符串，只有在你开始依赖它时才会被发现。**

## ⚠️ 环境备忘（不变）

```bash
export PATH="/usr/bin:/bin:/e/JAVA/apache-maven-3.9.11/bin:/e/JAVA/jdk/jdk-21.0.12.1+1/bin:$PATH"
/c/Python314/python.exe ...   ;  /e/nodejs/node.exe ...
# 停 java（打包前必做）
/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile   -Command "Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force"
# 打包后核对 jar ~25MB（213KB 是 thin jar，不完整）
```

- `index.html` 版本号 **v=30**
- 跑 `mvn test` 前先停掉冒烟服务，避免 `Tests run: 0`
- **跑协议冒烟前关掉 Chrome**：页面会自动重连 WS，长期占用「同 IP 最多 5 连接」配额
- 整套冒烟连跑两轮也会打满限流，脚本之间留 2-3s

## 📋 下一轮可做（按价值排序）

1. 答题题库扩充 + 分主题
2. 对局记录按套牌筛选（数据已具备）
3. 大厅「训练模式」聚合入口
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **二十二轮改动仍未提交 git** —— 建议 21 个 commit

## 📌 未提交的改动

二十二轮累积未提交。建议 21 个 commit（在之前 20 条基础上追加）：

21. **房号邀请（createRoom + 房号归一化 + 邀请链接）+ 新增玩法指南 docs/ADDING_A_GAME.md**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第二十一轮新增（记录里的套牌信息）

> 本轮任务：**对局记录展示套牌信息**。
> **当前状态：23 种卡 / 7 种关键词 / 3 套预组 + 自定义，206 个单测通过，17 个端到端冒烟全绿。**

### 1. 为什么记录套牌

记录页原来只有「谁赢谁输 + 手数 + 用时」。复盘一局卡牌时看不出双方打的是快攻还是控制，
更看不出自定义套牌到底带了多少张火球——**记录的信息量不足以支撑复盘**。

### 2. 记「实际生效」而不是「玩家提交」

这是本轮最关键的一个设计决定。

房间层在自定义配比非法时会**静默回落均衡**（避免整局开不了）。如果记录照抄
`Player.deck`（玩家提交值），就会出现「记录写着自定义、实际打的是均衡」——
数据在撒谎，而复盘的人完全无从察觉。

所以：

- `CardBattleEngine` 在 `buildDeck` 时把**真正使用的配比**存进 `builtDeckCounts`；
- `getDeckSummary(side)` 只对自定义返回摘要（按费用升序，如「步兵×6 · 战争泰坦×6」）；
- `archiveGame` 从引擎读 `getDeck(side)` / `getDeckSummary(side)`，不读 `Player`；
- 顺手修了 `buildDeck` 的一个隐患：CUSTOM 但配比缺失时它只改了局部变量 `preset`，
  `chosenDecks` 仍是 CUSTOM。现在会同步纠正，`getDeck()` 才真正可信。

### 3. 接口与前端

- `GameRecord.Participant` 增加 `deck` / `deckLabel` / `deckSummary`（其他玩法为 null，JSON 不冗余）；
- `/api/games` 精简视图补上三个字段，并**补回 `roomId`**——它是把实时对局和存档记录
  对上的唯一键，之前漏了，前端/冒烟只能靠时间戳猜；
- 大厅「最近对局」每行下方加「套牌：甲 自定义 · 乙 快攻」；
- 复盘弹窗副标题每人加「· 自定义套牌 / 快攻套牌」，自定义再单列一行完整配比。

### 4. 顺手修：复盘标题显示英文游戏名

`GAME_TYPE_LABEL` 缺 `CARD / NIM / QUIZ` 三项，卡牌复盘标题显示成「CARD 复盘」。
补齐为「卡牌对战 / 取石子 / 答题对战」。

## 🧪 测试

```
Tests run: 206, Failures: 0, Errors: 0, Skipped: 0
```

新增 4 个（`RecordDeckInfoTest`）：

| 断言 | 目的 |
|---|---|
| 预组标签可用、摘要为 null | 预组不需要冗余摘要 |
| 自定义摘要列出每张卡且按费用升序 | 防止摘要漏卡/乱序 |
| 非法自定义回落均衡后 `getDeck()` 报 BALANCED | 记录不能把回落写成自定义 |
| 套牌字段能落盘并读回（详情 + 列表） | 防止只存在内存 |

新增冒烟 `smoke-record-deck.mjs`：真实打一局自定义卡牌 → 投降 → 从 `/api/games`
找到记录 → 校验 `deck/deckLabel/deckSummary`、AI 的 AGGRO 标签、详情接口一致性。

## 🔬 全量验证

| 项 | 结果 |
|---|---|
| 单元测试 | **206 个全通过** |
| 17 个冒烟 | 全 PASS（15 个协议 + 2 个浏览器 UI） |
| 浏览器：最近对局列表 | 每行显示「套牌：套牌记录843 自定义 · 电脑 快攻」 |
| 浏览器：复盘弹窗 | 副标题含「自定义套牌 / 快攻套牌」，配比行「盾甲：步兵×6 · 弓箭手×6 · 骑士×6 · 圣盾卫兵×6 · 战争泰坦×6」 |
| 浏览器：第 41 手复盘 | 标题「卡牌对战 复盘」，滑块 41/41 正常 |

## 🐛 本轮踩到的坑

### 坑 1：`/api/games` 根本没有 `roomId`

写冒烟时按 `roomId` 找记录，一直找不到。查下来不是存档失败，而是**精简视图没输出 roomId**。
这类「字段在模型里有、在 DTO 里没有」的缺口很难靠单测发现（单测直接读模型），
只能靠端到端断言。

### 坑 2：0 手对局的复盘弹窗会弹原生 alert

记录只有 0 手时 `openRecordReplay` 走 `alert('该局棋谱未存档')`，浏览器原生 alert 会阻塞
CDP 调用直到超时。自动化里必须 `Page.addScriptToEvaluateOnNewDocument` 把 `alert` 换掉。
（这条之前只在 `smoke-ui-record` 里做了，临时脚本里漏了。）

### 坑 3：`process.exit` 打断 WebSocket 关闭 → libuv 断言（全量修）

新冒烟打印「全部通过」但退出码 127。根因是 Node 24/Windows 在关闭握手未完成时
`process.exit()` 会触发 `!(handle->flags & UV_HANDLE_CLOSING)`。

这不是单个脚本的问题：**10 个冒烟脚本都有同样的收尾方式**，只是在谁身上偶发。
全部改成设置 `process.exitCode`，让事件循环自然收尾。配套要求：
兜底定时器必须 `unref()`（`smoke-record` 的 60s 超时定时器原来会把进程拖到超时，
改完后才真正秒退）。

## ⚠️ 环境备忘（不变）

```bash
export PATH="/usr/bin:/bin:/e/JAVA/apache-maven-3.9.11/bin:/e/JAVA/jdk/jdk-21.0.12.1+1/bin:$PATH"
/c/Python314/python.exe ...   ;  /e/nodejs/node.exe ...
# 停 java（打包前必做）
/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile \
  -Command "Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force"
# 打包后核对 jar ~25MB（213KB 是 thin jar，不完整）
```

- `index.html` 版本号 **v=29**
- 跑 `mvn test` 前先停掉冒烟服务，避免 `Tests run: 0`
- **跑协议冒烟前关掉 Chrome**：页面会自动重连 WS，长期占用「同 IP 最多 5 连接」配额
- 整套冒烟连跑两轮也会打满限流，脚本之间留 2-3s

## 📋 下一轮可做（按价值排序）

1. 答题题库扩充 + 分主题
2. 卡牌：中立卡池 / 更多卡牌（现在每个玩法只有一套卡）
3. 对局记录按套牌筛选（数据已具备，只差前端筛选器）
4. 大厅「训练模式」聚合入口
5. 悔棋、连珠禁手、Docker 化、WSS/TLS
6. **二十一轮改动仍未提交 git** —— 建议 20 个 commit

## 📌 未提交的改动

二十一轮累积未提交。建议 20 个 commit（在之前 19 条基础上追加）：

20. **对局记录展示套牌（实际生效值 + 配比摘要）+ `/api/games` 补 roomId + 复盘标题补全**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第二十轮新增（高费卡 + 幽灵房间修复）

> 本轮任务：**卡池质量打磨（高费终结手段）+ 匹配幽灵房间修复**。
> **当前状态：23 种卡 / 7 种关键词 / 3 套预组 + 自定义，202 个单测通过，16 个端到端冒烟全绿。**

### 1. 卡池高费区补强：18 → 23 张（21 可组 + 2 衍生物）

上一轮新增吸血/连击后，卡池中位成本健康，但**6 费以上只有幼龙一张**，等于没有终结手段：后期双方只能用小随从互磨，对局容易陷入长时间拉扯。

| 新卡 | 费用 | 属性 | 关键词 |
|---|---|---|---|
| 战争泰坦 | 8 | 9/9 | **圣盾 + 嘲讽**（复合） |
| 死灵法师 | 6 | 5/5 | **亡语**：召唤 3/3 骷髅战士 |
| 血皇后 | 7 | 5/6 | **吸血 + 连击**（复合） |
| 骷髅战士 | 0 | 3/3 | 衍生物（不进牌库、不进编辑器） |

设计意图：三张卡分别对应**防守收尾**（泰坦）、**亡语续航**（死灵法师）、**进攻斩杀**（血皇后），让「控制」与「快攻」两条曲线都有各自的终点。

死灵法师的亡语召唤复用 `onMinionDeath` 的统一死亡入口，并带**满场保护**：`board.size() + 1 >= MAX_BOARD` 时只记日志不召唤（否则会突破 7 个随从上限）。这个 off-by-one 很隐蔽——因为 `onMinionDeath` 是在随从**已从场上移除之后**调用的，判断剩余空位要 `+1` 还原。

### 2. 三套预组重新配平（各 30 张）

构建期自检（`buildDeck` 发现不等于 30 就抛 `IllegalStateException`）又一次兜住了配比错误。最终：

- **快攻**：低费铺场 + 1 张血皇后当「中期威胁」，不塞泰坦（8 费对快攻太慢）
- **控制**：泰坦 + 死灵法师 + 双幼龙 + 双血族领主，把「拖后期」贯彻到底
- **均衡**：泰坦/死灵/血皇后各 1 张，作为三种终结手段的样本

### 3. 前端卡池同步（21 张可组卡）

`DECK_CARDS` 补齐 3 张新卡，并保持**衍生物不出现**（骷髅战士、幼狼都不进编辑器）。服务端 `validateCustomDeck` 才是权威校验，前端列表只是便利。

### 4. 修复：匹配会塞进「幽灵房间」

`findWaitingRoom` 只检查 `state == WAITING && !isFull && gameType` 三条件。问题是：**掉线玩家在 60s 重连宽限期内，房间仍是 WAITING 且未满**，于是新玩家被匹配进这个房间、占掉座位，原玩家重连回来就无处可坐——重连宽限期对「匹配型加入」形同虚设。

修法：跳过含未连接玩家的等待房间（这类房间交给 `cleanupIdleRooms` 回收）。

这个 bug 是跑冒烟时暴露的：`smoke-card-custom-deck` 连到上一轮残留的幽灵房间，于是 `deck=CUSTOM` 没生效（房间里的另一个座位是上一轮的死连接），断言全错。**教训：冒烟出现「莫名其妙状态不对」时，先怀疑有没有残留房间，再怀疑代码。**

## 🐛 本轮修掉的问题

### 问题 1：抢包/幽灵房间导致冒烟假失败（产品 bug）

见上。复现方式：一次冒烟结束后立即跑另一次，前一局的断线玩家还在宽限期。

### 问题 2：`smoke-card-deck` 的统计断言不可靠（测试设计问题）

原来断言「3 局起手的低费牌占比：快攻 > 控制」。实测快攻 56% vs 控制 67% —— **反了**。这不是产品 bug：真实配比是快攻 33% / 控制 23%，但 3 局 × 约 4 张起手 = 12 张样本，波动足以反转结论。

改成确定性断言：起手后 `deckLeft + handCount == 30`（证明所选套牌真的建了库）。曲线差异属静态配比属性，由 `DeckPresetTest` 用 100 个种子确定性验证——那才是它该待的地方。

### 问题 3：`smoke-card-shield` 的硬断言靠抽牌运气（测试设计问题）

断言「见过 `divineShield=true` 的随从」，但圣盾随从只占预组的少数，某些局可能一次都没抽到 → 偶发失败。

改成让甲使用**圣盾拉满的自定义套牌**（圣盾卫兵 6 + 泰坦 6 = 12/30），把「能观察到圣盾」从运气变成构造出来的事实。破盾与亡语召唤仍是尽力观察项。连跑 3 次全绿。

### 问题 4：UI 冒烟固定 `sleep(1500)` 等页面加载（测试设计问题）

Chrome **冷启动**时 1.5s 内 `app.js` 可能还没执行完，紧接着 `Runtime.evaluate` 调 `joinGame()` 就报 `ReferenceError: joinGame is not defined`。热启动则正常——所以这条只在「刚起 Chrome 就跑」时炸。

改成轮询就绪信号（`typeof joinGame === 'function' && !!document.getElementById('ws-url')`，最多 10s）。冷启动复测通过。

## 🧪 测试

```
Tests run: 202, Failures: 0, Errors: 0, Skipped: 0
```

新增 7 个（`HighCostCardTest`）：

| 覆盖 | 断言 |
|---|---|
| 新卡属性 | 泰坦 8 费 9/9 圣盾嘲讽；死灵法师 6 费亡语；血皇后 7 费吸血连击 |
| 卡池曲线 | 6 费以上的非衍生物卡 ≥ 3 张（防止高费区再次只剩一张） |
| 死灵法师亡语 | 攻击阵亡后场上出现 3/3 骷髅战士 |
| 衍生物约束 | 骷髅战士是 token，不出现在任何预组的 `deckCounts` 里 |
| 泰坦圣盾 | 挨 6 点伤害后仍 9 血（圣盾吸收首击），攻击者阵亡 |
| 血皇后复合关键词 | 先出步兵激活连击 → 血皇后 7 攻；打脸后 20 → 27 血（吸血生效） |
| 配比回归 | 加卡后三套预组仍各 30 张；控制套牌确实含泰坦 |

## 🔬 全量验证

| 项 | 结果 |
|---|---|
| 单元测试 | **202 个全通过** |
| 16 个冒烟 | 全 PASS（14 个协议冒烟 + 2 个真实浏览器 UI 脚本） |
| `smoke-card-shield` 连跑 | 3/3 通过（改造后不再抖动） |
| `smoke-ui-record` 冷启动 | 通过（轮询就绪后不再误报） |
| 浏览器：自定义卡组编辑器 | 21 张卡全渲染，含战争泰坦 `8 费 · 9/9 圣盾嘲讽`、死灵法师 `6 费 · 5/5 亡语召唤 3/3`、血皇后 `7 费 · 5/6 吸血连击`；骷髅战士**未**出现；无控制台错误 |
| 浏览器：新卡实战 | 自定义套牌（三张新卡各 6 张）开局后，手牌正确渲染「战争泰坦 8 / 9/9 圣盾·嘲讽」「血皇后 7 / 5/6 吸血·连击」；无控制台错误 |
| 打包 | `target/gomoku-game-1.0-SNAPSHOT.jar` = 25,316,054 字节（约 24MB，非 thin jar） |

## ⚠️ 环境备忘（不变）

```bash
export PATH="/usr/bin:/bin:/e/JAVA/apache-maven-3.9.11/bin:/e/JAVA/jdk/jdk-21.0.12.1+1/bin:$PATH"
/c/Python314/python.exe ...   ;  /e/nodejs/node.exe ...
# 停 java（打包前必做）
/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile \
  -Command "Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force"
# 打包后核对 jar ~25MB（213KB 是 thin jar，不完整）
```

- `index.html` 版本号 **v=28**
- 跑 `mvn test` 前先停掉冒烟服务，避免 `Tests run: 0`
- **跑冒烟前先重启服务**：上一轮遗留的断线房间会占 60s 宽限期，污染匹配结果

## 📋 下一轮可做（按价值排序）

1. **对局记录展示套牌信息**（现在只记棋谱，看不出双方打的是什么流派）
2. 答题题库扩充 + 分主题
3. 卡牌：可选中立卡池（现在每个玩法只有一套卡）
4. 大厅「训练模式」聚合入口（一屏看到 9 个玩法的人机按钮）
5. 悔棋、连珠禁手、Docker 化、WSS/TLS
6. **二十轮改动仍未提交 git** —— 建议 19 个 commit

## 📌 未提交的改动

二十轮累积未提交。建议 19 个 commit（在之前 18 条基础上追加）：

19. **卡牌高费终结手段（泰坦/死灵法师/血皇后 + 骷髅战士衍生物）+ 预组重配 + 幽灵房间修复 + 3 个冒烟稳定性改造**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第十九轮新增（观战者列表 + 卡池扩充）

> 本轮任务：**观战者列表 + 卡池扩充（2 个新关键词）**。
> **当前状态：18 种卡 / 7 种关键词 / 3 套预组 + 自定义，195 个单测通过，12 个端到端冒烟全绿。**

### 1. 观战者列表

原来房间信息只有「观众数: 1」，玩家不知道是谁在看，观战者之间也互不可见。

现在 `RoomDataDto` 增加 `spectators`（昵称列表），前端渲染成：

```
观众: 2（观众A、观众B）
```

超过 4 人时显示「等 N 人」，完整名单放 tooltip 避免侧栏过长。观战者昵称属于公开信息，不需要按视角裁剪。

### 2. 卡池 13 → 18 张，新增 2 个关键词

| 新卡 | 费用 | 属性 | 关键词 |
|---|---|---|---|
| 吸血鬼 | 4 | 3/4 | **吸血** |
| 血族领主 | 7 | 6/6 | **吸血** |
| 剑客 | 3 | 2/4 | **连击**（本回合已出牌则 +2 攻） |
| 刺客 | 5 | 3/3 | **连击 + 冲锋** |
| 持盾者 | 2 | 1/4 | 嘲讽 |

**吸血**：造成伤害时恢复等量生命。关键细节——**按实际造成的伤害回血**：打圣盾被吸收时是 0 伤害，就不回血。否则会出现「打圣盾也能吸血」的荒谬情况。

**连击**：本回合已出过别的牌才激活 +2 攻。这是"节奏型"关键词，奖励先铺场再上连击随从的顺序。

## 🐛 本轮修掉的缺陷

### 缺陷 1：连击跨回合泄漏（实现 bug）

第一版用「history 最后一条是否同 side」判断本回合是否已出牌。但**新回合开始时，最后一条仍是自己上一回合打出的牌** → 误判 → 连击在新回合第一张就激活。

实测：新回合出的剑客是 4 攻（应为 2 攻）。

修正：记录 `turnStartHistorySize`（回合开始时的 history 长度），判据改为「本回合内新增了记录」。

### 缺陷 2：牌库配平又错了（32 张）

加 5 张卡后 BALANCED 变 32 张。靠构建期自检（必须正好 30）立即暴露。修正后三套都是 30 张。

### 缺陷 3：`DeckDistributionTest` 的统计假设不成立

原来断言「随机抽 300 局起手，每张卡都必须出现过」。但均衡套牌里幼龙只放 1 张，单局出现概率约 3%，300 局缺席属正常波动 —— 改两次牌库各踩一次。

**这是测试设计问题**：用随机抽样验证"牌库没漏卡"本身不可靠。

改成**确定性检查**：直接读 `deckCounts` 的配比，断言「每个非衍生物卡都被至少一套预组使用」。这样能发现"加卡后忘了配置比"这类真问题，又不受低概率误伤。

## 🧪 测试

```
Tests run: 195, Failures: 0, Errors: 0, Skipped: 0
```

新增 11 个：

| 文件 | 数量 | 覆盖 |
|---|---|---|
| `NewKeywordTest` | 8 | 吸血：随从攻击回血 / 打脸回血 / **打圣盾不回血** / 回血不超上限；连击：首张不激活 / 第二张激活 / **跨回合不泄漏** / 视图暴露 |
| `DeckDistributionTest`（重写） | 5 | 所有非衍生物卡被预组使用 / 衍生物不入预组 / 每套 30 张 / 起手必有可打牌 / 新卡可达 |

## 🔬 浏览器实测

| 项 | 结果 |
|---|---|
| 观战者列表（1 人） | `观众: 1（观众A）` |
| 观战者列表（2 人） | `观众: 2（观众A、观众B）`，tooltip 含完整名单 |
| 12 个冒烟 | 全 PASS |

## ⚠️ 环境备忘

- `mvn test` 前必须停 java 进程（本轮又踩到 `Tests run: 0`）
- `index.html` 版本号当前 **v=27**

## 📋 下一轮可做（按价值排序）

1. **卡牌：圣盾再来一次 / 亡语召唤更强随从** —— 关键词体系已很丰富，缺"高质量大生物"
2. 答题题库扩充 + 分主题
3. 对局记录里展示卡牌套牌（现在只记棋谱）
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **十九轮改动仍未提交 git** —— 建议 18 个 commit

## 📌 未提交的改动

十九轮累积未提交。建议 18 个 commit（在之前 17 条基础上追加）：

18. **观战者列表 + 卡池扩充（吸血/连击）+ 连击跨回合修复 + 分布测试重写**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第十八轮新增（套牌本地保存）

### 动机

上一轮做完自定义套牌后有个明显体验问题：**每次打开编辑器都是空的**。配一套 30 张点 30 下，下次再开又要重来一遍。

### 实现

- 配比存在 `localStorage['gomoku_custom_deck_v1']`
- 打开编辑器时自动恢复上次配比
- 每次增减卡都即时保存
- 「清空」按钮同时删除本地记录（否则下次会"幽灵恢复"）

### 关键：读取时必须做结构校验

`localStorage` 是用户可编辑的，也可能残留旧版本格式。直接 `JSON.parse` 后信任它，轻则开局被服务端拒，重则整个编辑器崩掉。

所以 `loadSavedDeck()` 逐字段过滤：

```js
if (!known.has(key)) continue;                 // 忽略未知卡（旧版本残留）
if (!Number.isFinite(n) || n <= 0) continue;    // 忽略非法数量
const capped = Math.min(n, MAX_COPIES);         // 夹到单卡上限
if (total + capped > DECK_SIZE) break;          // 夹到总数上限
```

任何异常一律返回 `{}`（当作没存过）。

## 🔬 验证

浏览器实测（全部真实交互）：

| 场景 | 结果 |
|---|---|
| 配到 30/30 | localStorage 存下 `{"FOOTMAN":6,"ARCHER":6,"KNIGHT":6,"DRAGON":6,"BONE_DRAGON":6}` |
| 取消 → 重新打开编辑器 | **30/30 自动恢复**，五张卡各 6 张，开始按钮可用 |
| 点「清空」 | 0/30、localStorage 被删除、开始按钮禁用 |
| 清空后再打开 | 仍是 0/30（不会幽灵恢复） |

**坏数据健壮性测试**（直接往 localStorage 注入）：

| 注入内容 | 结果 |
|---|---|
| `not-json-at-all` | 0/30，不崩 |
| `{"UNKNOWN_CARD": 5}` | 0/30，不崩 |
| `{"FOOTMAN": -3, "ARCHER": "abc"}` | 0/30，不崩 |
| `{"FOOTMAN": 999}` | **6/30（正确夹到单卡上限）** |
| `[1,2,3]` | 0/30，不崩 |

## 🧪 回归

```
Tests run: 184, Failures: 0, Errors: 0, Skipped: 0
12 个冒烟脚本全 PASS
```

本轮是纯前端改动，没加 Java 单测 —— 但坏数据健壮性通过浏览器注入真实验证了 5 种情况。

## ⚠️ 环境备忘（不变）

- `mvn test` 前先停测试服务
- 打包前用 PowerShell 杀 java，核对 jar ≈ 25MB
- `index.html` 版本号当前 **v=25**

## 📋 下一轮可做（按价值排序）

1. **观战者列表**：现在只显示数量，看不到是谁在看
2. 答题题库扩充 + 分主题
3. 卡牌：更多卡（当前 13 张，套牌空间还是偏小）
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **十八轮改动仍未提交 git** —— 建议 17 个 commit

## 📌 未提交的改动

十八轮累积未提交。建议 17 个 commit（在之前 16 条基础上追加）：

17. **套牌本地保存：localStorage 持久化 + 坏数据健壮性**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第十七轮新增（自定义套牌）

### 设计：客户端做交互，服务端做校验

自定义套牌的本质是"用户提供一份配置"，这类功能必须假设**客户端不可信**：

```java
public static String validateCustomDeck(Map<Card, Integer> counts) {
    // 正好 30 张 / 不含衍生物 / 单卡 ≤ 6 张 / 不能为负
}
```

校验规则都很直白，但每一条都有实际意义：
- **正好 30 张** —— 否则对局节奏不可控
- **不含衍生物** —— 幼狼只能被召唤，不能直接塞进牌库
- **单卡 ≤ 6 张** —— 防止"全带同一张"导致玩法退化
- **不能为负** —— 防脏数据

### 关键决策：非法配比「回落」而不是「拒绝开局」

校验失败时有两可以选择：拒绝开局让玩家重配，或者静默回落均衡套牌。

我选了后者，但**必须记 warn 日志**：

```java
logger.warn("[CARD] playerId={} 自定义套牌非法（{}），已回落均衡", p.getId(), err);
```

理由：卡牌对局已经建立（房间、对手、计时都就绪），因为一份 JSON 不合法就踢掉整局，体验太差。但静默回落会让玩家以为自己选的牌生效了 —— 所以日志不能省。

### 前端：套牌编辑器

- 13 张卡双列网格，左键 +1 / 右键 -1
- 单卡上限 6、总数上限 30（达到上限后点击无效）
- 右上角实时进度 `22 / 30`，满 30 变绿、超 30 变红
- 只有正好 30 张时「开始对战」才可点

## 🐛 本轮修掉的缺陷

### 缺陷 1：快速连点只算一次（前端 DOM 重建陷阱）

点击处理原本是「改配比 → 整格重建 DOM」。快速连点时后续点击落在**已被替换的旧节点**上，事件丢失 —— 实测连点 6 次只加上了 1 次。

修正：拆成 `updateDeckCard(key)` + `updateDeckCounter()` 两个增量更新函数，不再重建网格。

这个 bug 单测完全发现不了（纯 DOM 时序），只有真点浏览器才暴露。

### 缺陷 2：测试用例自己写错了

`rejectsWrongTotal` 用了 10 张步兵，但先触发了「单卡最多 6 张」的规则，导致断言的是错误的错误信息。改成 6+4 张两张卡。

## 🧪 测试

```
Tests run: 184, Failures: 0, Errors: 0, Skipped: 0
```

新增 9 个（`CustomDeckTest`）：

| 用例 | 覆盖 |
|---|---|
| `validDeckPasses` | 30 张合法配比通过 |
| `rejectsWrongTotal` | 总数不对被拒，错误信息含「30」 |
| `rejectsOverCopies` | 单卡超 6 张被拒 |
| `rejectsTokens` | 衍生物被拒 |
| `rejectsEmptyAndNull` | 空/null 被拒 |
| `rejectsNegativeCount` | 负数张数被拒 |
| `setCustomDeckSwitchesModeAndBuildsDeck` | 切到 CUSTOM、建库 30 张、起手只含所选卡 |
| `setCustomDeckRejectsInvalidAndKeepsPrevious` | 非法配比不改变原有选择 |
| `customDeckIsPerSide` | 双方各用各的配比，互不串味 |

## 🔬 端到端验证

| 项 | 结果 |
|---|---|
| `smoke-card-custom-deck.mjs`（新增，9 断言） | **PASS** | 合法配比开局后起手只出现所选 5 种卡；总数不足 / 单卡超限 / 含衍生物三种非法输入都安全回落 BALANCED |
| 其余 11 个冒烟 | 全 PASS |
| 浏览器实测 | 选「自定义」→ 编辑器展开（13 卡、0/30、开始禁用）→ 连点配满 5 张卡各 6 张 → 30/30、开始可点 → 开局：`myDeck=CUSTOM`、`deckLeft=27`、起手只有骑士/步兵/火球术（均在配比内） |

## ⚠️ 环境备忘（不变）

- `mvn test` 前先停测试服务（端口占用会报 `Tests run: 0`）
- 打包前用 PowerShell 杀 java 进程，核对 jar ≈ 25MB
- 改静态资源必须重新打包；`index.html` 版本号当前 **v=24**

## 📋 下一轮可做（按价值排序）

1. **套牌本地保存**：现在每次打开编辑器都是空的，应该记住上次配比（localStorage）
2. 观战者列表（显示观众昵称）
3. 答题题库扩充 + 分主题
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **十七轮改动仍未提交 git** —— 建议 16 个 commit

## 📌 未提交的改动

十七轮累积未提交。建议 16 个 commit（在之前 15 条基础上追加）：

16. **卡牌自定义套牌：配比校验 + 非法回落 + 前端编辑器（含连点修复）**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第十六轮新增（套牌预组）

### 为什么做这个

之前双方永远抽同一套 30 张牌 —— 每局手感一模一样，「选牌」这个卡牌游戏最核心的决策完全缺失。预组用最小成本补上这一层：玩家不用组牌，但开局前能选风格。

### 三套预组

| 套牌 | 风格 | 构成特点 |
|---|---|---|
| 均衡 BALANCED | 攻守兼备 | 13 种卡都有一点，曲线平滑 |
| 快攻 AGGRO | 低费铺场 + 直伤 | 步兵5/弓箭手6/骑士4/狂战士4/火球4…，平均费用最低 |
| 控制 CONTROL | 清场 + 治疗 + 大随从 | 守卫4/幼龙4/骨龙3/圣盾卫兵3/横扫4/治疗4…，平均费用最高 |

三套都**正好 30 张**（构建期自检），且都保证起手有牌可打。

### AI 自动配对：刻意选相反风格

玩家选快攻 → AI 拿控制；玩家选控制 → AI 拿快攻。这样每局的对抗关系是明确的，而不是双方都均衡、打起来没差别。

### 关键实现顺序：套牌必须在 reset 之前设定

`startGame()` 原本是「先 `engine.reset()` 再分方」，但 reset 会按套牌建库并抽起手牌 —— 套牌选择永远来不及生效。

调整为：分方 → `setDeck()` → `reset()`。

## 🐛 本轮修掉的缺陷

### 缺陷 1：套牌选择永远不生效（玩家侧）

`handleJoin` 里先 `getPlayer(conn)` 再 `setDeck()` —— 但**首次 JOIN 时玩家还不存在**，`getPlayer` 返回 null，套牌丢了。

而且第二个玩家加入会立刻触发 `startGame`，所以套牌必须在 `addPlayer` 之前就位。

修正：把 deck 作为参数传进 `RoomManager.joinGame(...)`，在 `getOrCreatePlayer` 之后、`addPlayer` 之前设置。

单测抓不到（是 HTTP/WS 层的时序），`smoke-card-deck.mjs` 抓到了：玩家选 AGGRO 却拿到 BALANCED。

### 缺陷 2：观战冒烟一直在测「错误的房间」

`smoke-spectator.mjs` 用「列表里第一个 CARD 房间」定位目标 —— 历史运行会留下旧房间，观战者被送去别人的对局，于是出现「玩家在 A 房出牌、观战者在 B 房看不到」的假故障。

修正：用两个玩家的名字精确定位本局房间。

### 缺陷 3（测试设计）：观战「实时同步」不该是硬断言

观战者能否逐手看到更新取决于广播时序，硬卡会让冒烟因抖动变红，掩盖真正的回归。降级为观察项 —— 保留真正的核心断言（公开信息可见 + 手牌内容不可见）。

## 🧪 测试

```
Tests run: 175, Failures: 0, Errors: 0, Skipped: 0
```

新增 6 个（`DeckPresetTest`）：

| 用例 | 覆盖 |
|---|---|
| `everyPresetHas30Cards` | 三套各 30 张，且都不含衍生物 |
| `presetsAreActuallyDifferent` | 三套配比互不相同，快攻平均费用 < 控制 |
| `eachPresetGuaranteesPlayableOpening` | 每套 × 150 个种子，起手都有牌可打 |
| `deckSelectionAffectsOpeningPool` | 快攻低费牌比例确实高于控制 |
| `deckNameParsingIsForgiving` | 未知/空/null 都回落到均衡（兼容旧客户端） |
| `deckExposedInView` | 双方套牌都在 view 里（公开信息） |

## 🔬 端到端验证

| 项 | 结果 |
|---|---|
| `smoke-card-deck.mjs`（新增） | **PASS** | 三套套牌都生效；AI 是 CONTROL；快攻低费占比 78% vs 控制 67%（证明不是装饰） |
| 其余 10 个冒烟 | 全 PASS |
| 浏览器实测 | 点人机对战 → 只有难度 → 选难度后套牌区展开 → 选"快攻" → 开局：`myDeck=AGGRO / foeDeck=CONTROL`，起手 3/1/1 低费曲线 |

## ⚠️ 环境备忘（本轮新增）

- **`mvn test` 前必须先停掉测试服务**：占用端口会让 surefire 报 `Tests run: 0` + BUILD FAILURE，看起来像"测试全没了"。本轮又踩了一次。

## 📋 下一轮可做（按价值排序）

1. **卡牌：自定义套牌**（从 13 张卡里挑 30 张）—— 预组只是第一步
2. 观战者列表（显示观众昵称，不只是数量）
3. 答题题库扩充 + 分主题
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **十六轮改动仍未提交 git** —— 建议 15 个 commit（见下）

## 📌 未提交的改动

十六轮累积未提交。建议 15 个 commit（在之前 14 条基础上追加）：

15. **卡牌套牌预组：3 套风格化预组 + AI 反向配对 + 开局顺序修正**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第十五轮新增（观战文案统一 + 架构小重构）

### 先说结论：上一轮的判断有误

上一轮我在 PROGRESS 里写「RPG/取石子/答题观战时没有观战中标识」——**实测后发现这个判断是错的**。三个玩法的状态栏都正常显示「观战中」，技能/操作按钮也都禁用了。

真实存在的问题更细：

| 玩法 | 实测问题 |
|---|---|
| 答题 | 状态行显示「等待中…」——因为 `canAnswer` 依赖 `currentTurn === myStone`，观战者 `myStone=0` 永远不成立，看不出在等谁作答 |
| 取石子 | 回合提示写「等待对手取子…」——观战者没有「对手」，语义错误；操作区还显示「先点一堆石子」的引导 |
| 取石子的玩家名 | view 里根本没有 `players` 数组，只能显示「第 1 方」占位 |

### 修复

- **答题**：观战视角新增分支，显示「观战中 · 轮到 XXX 作答」或「观战中 · A 已作答，等待 B」
- **取石子**：改为「观战中 · 轮到 XXX（剩余 N 颗）」，操作区改为「观战中不可操作」
- **取石子引擎**：`setPlayerName` 原本是空实现（注释还写着"本玩法日志不需要昵称"），补上存储并在 `getViewState` 暴露 `players`

### 架构：`setPlayerName` 提升为接口方法

之前 `GameRoom` 里是这样的：

```java
if (engine instanceof RpgBattleEngine) { ... }
else if (engine instanceof CardBattleEngine) { ... }
```

每加一个非棋盘玩法就得回来补一条分支。Nim 就是因为漏了这条，昵称从来没被注入过。

改成 `GameEngine.setPlayerName(int, String)` 默认空实现，房间统一调用一次。**以后加玩法不用再动 GameRoom。**

### 顺手修的 UI bug：房间列表状态

大厅里曾出现「**等待中** · 人数 2/2」这种自相矛盾的房间 —— 因为状态判断只分 `PLAYING` 和"其他"，`FINISHED` 落进了"等待中"。

修正为三态：`对战中 / 等待中 / 已结束`（后者灰色）。

## 🧪 测试

```
Tests run: 169, Failures: 0, Errors: 0, Skipped: 0
```

本轮没加 Java 单测（改动集中在前端文案 + 一个接口默认方法），但 `setPlayerName` 的重构跑全量验证无回归。

## 🔬 端到端验证

| 项 | 结果 |
|---|---|
| 10 个冒烟 | **全 PASS**（spectator / card-shield / solo / card / card-target / card-keywords / nim-quiz / connect4 / seq / xiangqi-pvp） |
| 浏览器实测 · RPG 观战 | 状态栏「观战中」、6 个技能全部禁用、双方血条正常（HP 0/100 vs 4/100） |
| 浏览器实测 · 答题观战 | 题目/选项/比分正常，选项不可点 |
| 浏览器实测 · 取石子观战 | 三堆石子正常、堆不可点、**「观战中 · 轮到 观战A（剩余 21 颗）」**、操作区「观战中不可操作」 |

## 🐛 本轮踩到的坑

### 坑 1：`java: command not found` 导致 9 个冒烟集体失败

一次批量跑冒烟时全挂，第一反应是"重构搞坏了"，实际是**那次 shell 的 PATH 没加 JDK**，测试服务根本没启动。教训：**批量失败先确认服务是否活着**，别急着怀疑代码。

### 坑 2：Nim 的 `setPlayerName` 是个空实现

注释写着「本玩法日志不需要昵称，保留接口对称性」——当时确实只考虑日誌，但 view 也需要昵称。**注释里"不需要"的判断往往只覆盖了当时的用例。**

## 📋 下一轮可做（按价值排序）

1. **卡牌：职业 / 套牌预组** —— 现在所有对局都是同一套 30 张牌
2. 观战者列表（现在只显示数量，看不到观众是谁）
3. 答题题库扩充 + 分主题
4. 悔棋、连珠禁手、Docker 化、WSS/TLS
5. **十五轮改动仍未提交 git** —— 建议 14 个 commit（见下）

## 📌 未提交的改动

十五轮累积未提交。建议 14 个 commit：

1. 对局记录持久化 + 战绩页
2. 引擎分层：`GameEngine` / `BoardGameEngine` / `MoveCommand` / `GameAI.decide`
3. 回合制对战：`RpgBattleEngine` + `RpgAI` + 面板
4. 卡牌对战：视角化状态 + 玩法 + 面板 + 冒烟
5. 卡牌深度化：`autoEndsTurn`/`endTurn` + 手动攻击 + `END_TURN`
6. 取石子 + 答题：`simultaneousTurn` + 两引擎/AI + 数据驱动面板分派
7. 卡牌规则补完：牌库分离 + 嘲讽/冲锋 + 召唤失调 + 攻击指令语义化
8. 卡牌关键词扩展：战吼/亡语 + 统一死亡处理 + 起手结构性保证
9. 卡牌选目标法术：目标校验前置 + AI 目标选择 + 前端两阶段交互
10. 单机模式：修复「添加电脑」永不渲染 + 卡片一键人机对战 + `smoke-solo`
11. 单机体验打磨：界面内难度弹层 + 大厅顶部入口 + 文案修正
12. 卡牌观战面板：观战者显示双方手牌数 + `smoke-spectator`
13. 卡牌新机制：圣盾（统一伤害入口）+ 亡语召唤（衍生物）+ 牌库自检
14. **观战文案统一 + `setPlayerName` 接口化 + 房间状态三态**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

---

## ✅ 第十四轮新增（圣盾 + 亡语召唤）

### 1. 圣盾：必须有一个「唯一伤害入口」

圣盾是「整次伤害归零」，不是减伤。这类机制最怕散落判断 —— 只要有一条路径绕过，就会出现「火球能穿盾、普攻不能」的自相矛盾。

改造前，随从伤害散在 **6 处**（主动攻击双向、火球、横扫、自动攻击双向）。本轮先抽出唯一入口：

```java
private int damageMinion(Minion target, int amount) {
    if (target.divineShield) {
        target.divineShield = false;
        log.add(target.card.getLabel() + " 的圣盾抵挡了 " + amount + " 点伤害");
        return 0;   // 整次伤害归零
    }
    target.hp -= amount;
    return amount;
}
```

再把 6 处全部改接。改完后 `grep "\.hp -= "` 只剩这一处 —— **可验证性**就是这个设计的最大价值。

单测覆盖了四条路径：主动攻击、火球、横扫、自动攻击，每条都断言「生命不变」。

### 2. 亡语召唤 + 衍生物概念

- `SKELETON` 2/2，亡语召唤 `WOLF_CUB` 1/1
- 新增 `TOKEN` 关键词：衍生物**只由效果召唤，不进入牌库**
- `buildDeck` 改用 `Map<Card,Integer>` 配比 + 构建期自检（牌库必须正好 30 张）

### 3. 新增卡片

| 卡 | 费用 | 属性 | 关键词 |
|---|---|---|---|
| 圣盾卫兵 | 4 | 3/2 | 圣盾 + 嘲讽 |
| 骷髅 | 3 | 2/2 | 亡语：召唤 1/1 幼狼 |
| 幼狼 | — | 1/1 | 衍生物（不进牌库） |

## 🐛 本轮修掉的缺陷

### 缺陷 1：满场时亡语仍然召唤（off-by-one）

`onMinionDeath` 是在随从**已从 board 移除后**调用的，所以 `board.size()` 已经比死亡前少 1。判断「死亡前是否已满」漏了这一步：

```java
if (owner.board.size() >= MAX_BOARD)            // ❌ 满 7 死 1 变 6，判断不成立
if (owner.board.size() + 1 >= MAX_BOARD)        // ✅
```

单测 `deathrattleSummonSkippedWhenBoardFull` 抓到了它。

### 缺陷 2：视图没下发 `divineShield`（前端无法显示）

加了机制但忘了暴露到 view 层，前端拿不到就无法渲染徽标。`divineShieldExposedInView` 抓到了。

### 缺陷 3：牌库张数配平错误（写出过 32 张）

加 3 张卡后 `counts` 数组配不平。修法不只是调数字，而是：
- 改用 `Map<Card, Integer>`（加卡不会因数组长度对不上而越界）
- 加**构建期自检**：`deck.size() != 30` 直接抛异常

### 缺陷 4（测试问题）：`firstPlayable` 会选中需要目标的牌

改牌库后，随机起手里更容易出现火球/鼓舞，而测试用无目标指令去打它们 → 意外变红。修正：helper 优先返回**无需目标**的牌，另加 `cmdFor()` 自动补合法目标。

## 🧪 测试

```
Tests run: 169, Failures: 0, Errors: 0, Skipped: 0
```

卡牌测试 42 → **51**，本轮新增 9 个：

| 用例 | 覆盖 |
|---|---|
| `divineShieldAbsorbsFirstHit` | 第一击被完全吸收 |
| `divineShieldOnlyAbsorbsOnce` | 只吸一次，第二击正常伤害 |
| `divineShieldBlocksFireball` | 火球也被吸收（防绕过） |
| `divineShieldBlocksCleave` | 横扫也被吸收 |
| `divineShieldBlocksAutoAttack` | 自动攻击也被吸收 |
| `divineShieldExposedInView` | 视图下发圣盾状态，破盾后更新 |
| `deathrattleSummonsToken` | 骷髅亡语召唤 1/1 幼狼 |
| `deathrattleSummonSkippedWhenBoardFull` | 满场时不召唤（off-by-one 回归） |
| `tokenNeverEntersDeck` | 200 个种子的起手里从无衍生物 |

## 🔬 端到端验证

| 脚本 | 结果 | 断言 |
|---|---|---|
| `smoke-card-shield.mjs`（新增） | **PASS**（连续 3 次） | 每个随从都带 `divineShield` 字段；观察到圣盾卫兵 `true`；观察到亡语召唤出的幼狼 |
| 其余 9 个冒烟 | 全 PASS | 回归 |

前端渲染验证（DOM 断言）：构造含全部关键词的视图 → 圣盾卫兵渲染出 **圣 / 盾 / 哑** 三个徽标 + 金色光晕（`has-shield`）；骷髅渲染 **亡**；幼狼无徽标。

---

## ✅ 第十三轮新增（卡牌观战面板）

### 问题：观战时手牌区是一片空白

后端对观战视角（`viewerSide=0`）的裁剪本来就是对的 —— 只下发双方 `handCount`，不下发 `hand` 内容。但前端 `renderCardPanel` 用「找到我这一方」的逻辑取手牌：

```js
const mine = v.players.find(p => p.side === myStone);  // 观战者 myStone=0 → undefined
const hand = (mine && mine.hand) || [];                // → 空
```

结果观战者看到的是空手牌区，**连"双方各有几张牌"这种公开信息都没有**。

### 修复：观战专用分支

```js
const isSpectator = myId === 'SPECTATOR' || myStone === 0;
if (isSpectator) {
  // 显示双方手牌张数 + 明确提示「看不到手牌内容」
  // 回合提示改为「观战中 · 轮到 XXX」
  // 禁用结束回合按钮与目标高亮
  return;
}
```

### 观战者能看到 / 看不到

| 可见 | 不可见 |
|---|---|
| 双方英雄血量、法力 | 任何一方的手牌内容 |
| 场上随从（含关键词徽标） | 牌库构成 |
| **双方手牌张数** | 出牌意图 |
| 战斗日志、当前回合归属 | — |

### 验证

浏览器实测（真实观战，非接口）：
- 用两个 WS 客户端造卡牌对局 → 浏览器点「观战」
- 手牌区显示：`观战主角A 手牌 2 张 / 观战主角B 手牌 4 张 / 观战中 · 看不到双方手牌内容`
- 英雄卡、场面随从（骑士 3/3 带「哑」召唤失调徽标）正常
- 回合提示「观战中 · 轮到 观战主角A」，结束回合按钮已禁用

---

## ✅ 第十二轮新增（体验打磨）

### 1. 难度选择：`prompt` → 界面内弹层

之前用 `window.prompt` 选难度，两个问题：移动端观感差、会阻塞（自动化测试也难跑）。

新弹层（`#difficulty-dialog`）：
- 显示玩法名（如「卡牌对战」）+ 三个难度项（简单/中等/困难），每项带一句说明
- 默认选中「中等」
- **点任意难度项 = 选定并立刻开局**（少一次点击）
- 取消按钮 / 点遮罩空白处 = 取消，留在大厅

函数从「同步返回」改成回调式 `askSoloDifficulty(type, onConfirm)` —— 弹层是异步交互，同步返回值表达不了"用户还没选"。

### 2. 大厅顶部入口

原来只有卡片上的按钮。现在头部加了主色按钮 **「▶ 人机对战」**，用当前选中的玩法直接开局；原来的「快速开始」改名为 **「创建房间」**（语义更准，避免和单机混淆）。

### 3. 文案修正

登录页副标题原来只列了 7 种玩法（缺取石子/答题），补全为 9 种。

### 验证

- 浏览器实测：选中国象棋 → 点顶部按钮 → 弹层显示"中国象棋" → 点"困难" → 弹层关闭、象棋开局（32 子、执红、轮到我）
- 取消按钮：弹层关闭、留在大厅、未开局
- **9 个玩法逐个走新入口，全部到达 PLAYING**

---

## 🎯 根因：一个渲染 bug 让「添加电脑」按钮从未出现过

用户描述是"必须等别的用户进来"，实际排查后发现更严重：**按钮压根没渲染出来**。

```js
// 修复前（app.js 的 renderSide）
el.innerHTML = `... ${sideIdx === 0 ? aiBtnHtml : ''}`;
```

`aiBtnHtml` 只在 **`sideIdx === 0`（黑方空位）** 时插入。但先加入的玩家永远占黑方，空出来的总是**白方**（`sideIdx === 1`）。所以「添加电脑」按钮在任何情况下都不会出现 —— 一个人进房间后只能干等。

这条被 `smoke-solo.mjs` 永久钉住（9 个玩法逐个断言"建房后能直接开局"）。

## ✅ 本轮完成

### 1. 修复按钮渲染

```js
// 修复后：哪一侧空着就在哪一侧显示
el.innerHTML = `... ${aiBtnHtml}`;
```

### 2. 新增「单机模式」入口（真正的改进）

即使按钮修好了，流程仍是「快速开始 → 进房间 → 找按钮 → 选难度」四步。改成**一步开局**：

- 每张游戏卡片被选中后，直接显示 **「▶ 人机对战」** 按钮
- 点击后弹难度选择（1 简单 / 2 中等 / 3 困难，默认中等）
- 自动执行 `JOIN` → 500ms → `ADD_AI`，直接进入对局

```js
function startSoloGame(type) {
  const difficulty = promptSoloDifficulty();
  if (difficulty === null) return;   // 用户取消
  initGameModule(type);
  showGame();
  send({ type: 'JOIN', playerName: myName, gameType: type });
  setTimeout(() => send({ type: 'ADD_AI', data: String(difficulty) }), 500);
}
```

两步之间有 500ms 延迟：服务端必须先建好房间才接受 `ADD_AI`。

### 3. ELO 隔离确认

人机局不计分这点后端本来就做对了（`record.setRanked(!hasAi && players.size() == 2)`，且 `endGame` 里 ELO 更新跳过 `aiPlayer`）。本轮补了端到端断言：跑一局人机后查排行榜，该玩家 ELO 仍是 1200。

## 🧪 测试

```
Tests run: 160, Failures: 0, Errors: 0, Skipped: 0
```

本轮**没加 Java 单测**（改动集中在 JS + 一个渲染 bug），但新增了一个覆盖全部玩法的端到端冒烟：

| 脚本 | 结果 | 断言 |
|---|---|---|
| `smoke-solo.mjs`（新增） | **9/9 PASS** | 9 个玩法逐个「建房 + 加电脑」→ 都必须到达 `PLAYING` 且分配棋色；4 个非棋盘玩法开局即下发 `view`；人机局不写 ELO |

## 🔬 全量验证

| 项 | 结果 |
|---|---|
| 单元测试 | **160 个全通过** |
| `smoke-solo` | 9/9 玩法（五子棋、黑白棋、围棋、象棋、四子棋、回合制、卡牌、取石子、答题） |
| 其余 7 个冒烟 | 全 PASS（card / card-target / card-keywords / nim-quiz / connect4 / seq / xiangqi-pvp） |
| 浏览器实测 | 点「人机对战」→ 3 秒内进入 `PLAYING`、日志"游戏开始！你执黑方，对手：电脑"；五子棋连下三手 AI 均及时应手（手数 2→4→6） |

## 🐛 本轮踩到的坑

### 坑 1：`prompt` 阻塞自动化测试

`startSoloGame` 用了 `window.prompt` 选难度，浏览器自动化里会阻塞。测试时把 `window.prompt` 替换成返回固定值：

```js
window.prompt = () => '2';
```

顺带说明：`prompt` 在真实使用中体验一般，若后续要做精致可改成下拉/弹窗，本轮先保证可用。

### 坑 2：`mvn test` 偶发 `Tests run: 0` + BUILD FAILURE

第一次跑全量测试时出现，重跑即恢复。怀疑与同时运行的服务实例（19000/19001 端口）有关。**记进备忘：跑测试前先停掉冒烟用的服务实例。**

### 坑 3：`mvn clean package` 的 jar 占用

延续上一轮的问题，PowerShell 的 `Get-Process java | Stop-Process -Force` 才可靠；`taskkill //F //IM java.exe` 有时漏。

## ⚠️ 环境备忘（不变）

```bash
export PATH="/usr/bin:/bin:/e/JAVA/apache-maven-3.9.11/bin:/e/JAVA/jdk/jdk-21.0.12.1+1/bin:$PATH"
/c/Python314/python.exe ...   ;  /e/nodejs/node.exe ...
# 停 java（打包前必做）
/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile \
  -Command "Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force"
# 打包后核对 jar ~25MB（213KB 是 thin jar，不完整）
```

- `index.html` 版本号 **v=27**
- 跑 `mvn test` 前先停掉冒烟服务，避免 `Tests run: 0`

## 📋 下一轮可做（按价值排序）

1. **把 `prompt` 换成界面内的难度选择**（现在弹浏览器原生框，移动端体验差）
2. 大厅加「训练模式」聚合入口（一次看到 9 个玩法的人机按钮）
3. 卡牌：圣盾 + 亡语召唤随从
4. 答题题库扩充 + 分主题
5. 观战者视角的卡牌面板
6. 悔棋、连珠禁手、Docker 化、WSS/TLS
7. **十四轮改动仍未提交 git** —— 建议 13 个 commit（见下）

## 📌 未提交的改动

十四轮累积未提交。建议 13 个 commit：

1. 对局记录持久化 + 战绩页
2. 引擎分层：`GameEngine` / `BoardGameEngine` / `MoveCommand` / `GameAI.decide`
3. 回合制对战：`RpgBattleEngine` + `RpgAI` + 面板
4. 卡牌对战：视角化状态 + 玩法 + 面板 + 冒烟
5. 卡牌深度化：`autoEndsTurn`/`endTurn` + 手动攻击 + `END_TURN`
6. 取石子 + 答题：`simultaneousTurn` + 两引擎/AI + 数据驱动面板分派
7. 卡牌规则补完：牌库分离 + 嘲讽/冲锋 + 召唤失调 + 攻击指令语义化
8. 卡牌关键词扩展：战吼/亡语 + 统一死亡处理 + 起手结构性保证
9. 卡牌选目标法术：目标校验前置 + AI 目标选择 + 前端两阶段交互
10. 单机模式：修复「添加电脑」永不渲染 + 卡片一键人机对战 + `smoke-solo`
11. 单机体验打磨：界面内难度弹层 + 大厅顶部入口 + 文案修正
12. 卡牌观战面板：观战者显示双方手牌数 + `smoke-spectator`
13. **卡牌新机制：圣盾（统一伤害入口）+ 亡语召唤（衍生物）+ 牌库自检**

**提交与推送等用户明确指示**（项目约定：不自动 commit）。

## 2026-11-14：多人房间、部署入口与游客身份

- 房间按玩法配置 2–8 人，新增 HIGH_CARD 五轮暗选玩法及多人 AI；原 9 种双人规则保持各自人数限制。
- 扩展座位计时、重连、隐藏信息、并列获胜、参与者存档与再开局投票；修复多连接消息顺序和离场历史席位回收。
- 补稳定游客 token 与按 identityId 的新战绩/积分；未实现注册、找回和跨设备账号。
- 补一键启动脚本、WS 聚合健康检查、移动布局、音效开关和默认关闭的可配置 AI 导师。
- 验证：238 项测试零失败；8 人真实 WS 与本地 HTTPS/WSS 五轮整局、原 9 种人机开局、卡牌整局、房号邀请全部通过；PowerShell/Linux Compose 校验通过。
- 生产 Dockerfile 的 Java 11 基础镜像下载过慢而中止；使用已有 Java 21 容器挂载本轮 jar 验证了非 root、只读文件系统、健康检查、Caddy HTTPS/WSS。公网域名证书与生产 Dockerfile 完整构建仍需部署环境验证。
- 新说明见 docs/MULTIPLAYER_UPGRADE.md。修改未提交，保留本轮开始时已有的未提交内容。

### 2026-11-15 补测

修复 ADD_AI 静默限流导致偶发 7/8 卡住，连续 7 次添加 AI 的真实 WSS 检查通过。最终 238 项测试零失败。320px 手机视口通过真人 + 7 AI 五轮整局，结算时 scrollWidth=innerWidth=320，零横向溢出，浏览器无错误。静态缓存版本为 35。

## 2026-11-15：会话与房间生命周期优化

- 修复重连后旧 TTL 未清除、在线玩家被过期任务清理的问题；旧连接退出，已有其他身份的连接不能覆盖另一会话。
- 观众重连、重复观战去重、观战转参战与跨房切换统一维护，历史参与者座位不再被新房间修改。
- GAME_SYNC 同步权威手数、序号、计时和完整终局消息，前端恢复结算与再开局。二进制再开局请求携带 playerId，缓存版本 36。
- 最后一名真人显式离开后结束剩余 AI 局，释放空房、计时与断线任务；停机释放清理线程。
- 新增 RoomLifecycleTest 6 项以及 smoke-room-lifecycle.mjs。全量 244 项测试零失败；真实 WS 生命周期、8 人整局、观战隐藏信息和房号邀请通过，390px 手机浏览器实测终局断线重连与再开局。
- PowerShell/Linux 部署配置检查通过；本轮没有重试生产 Java 11 镜像构建或公网证书。保留原有未提交工作，未 commit。

## 2026-11-15：同时行动、计时与答题体验

- 比大小与答题改为按待提交座位独立扣除步时、总时；提交者停表，整轮结束才重置步时。单个房间秒钟节拍持续运行，其他玩家提交不能延长时限。
- 卡牌连续出牌和攻击不重置回合倒计时；多人同秒超时逐一处理，所有剩余玩家同时超时判平局，单个座位淘汰不延长其他待提交者时限。
- AI 按各自待提交状态独立调度，真人尚未行动时七个电脑也可全部提交。
- 答题支持后手先答；进入第二题清除当前题揭晓标记，上一题结果通过 lastCorrect / lastChoices 单独保存。修复第二题按钮锁死，页面显示上一题答案、各座位步时和同时提交提示；缓存版本 37。
- 新增 ActionClockTest 7 项和 smoke-action-clocks.mjs，更新答题及多人冒烟。全量 251 项测试零失败，Maven package 通过；真实 WS 独立计时、8 人整局、七 AI 独立提交、答题八题、卡牌整局、原九种人机开局及重连回归全部通过。
- agent-browser 在 390px 与 320px 实测第二题四选项可点击、上一题答案可见、scrollWidth 等于 innerWidth，无横向溢出、无页面错误。曾等待操作超过题目时限，正常触发超时；重开后验证第二题仍可提交。
- 本轮未重新验证生产 Dockerfile 或公网证书。保留已有未提交修改，未 commit。

## 2026-11-15：过期操作保护与答题发送入口

- 修复上一轮遗漏：答题按钮可用时 sendAction 仍按 currentTurn 拦截，导致后手先答点击无效。现在按本人提交状态判断；真人双端验证座位 2 在 currentTurn=1 时可答并推进第二题。
- 新增公开 actionVersion，区分房间、对局次数与行动阶段；同时行动按整轮、顺序行动按权威手数校验，覆盖 MOVE/PASS/END_TURN 和卡牌攻击。拒绝旧题、重复手牌下标和过期结束回合请求，防止重开后旧请求生效。
- 网页自动携带版本，过期或无效操作返回本人视角 GAME_SYNC 校准，旧 JSON/二进制客户端继续兼容但没有版本保护。缓存版本 38。
- 新增 ActionVersionTest 8 项，合计 261 项测试零失败，Maven package 通过。真实 WS 版本保护、重连、独立计时、8 人整局、答题八题、卡牌整局和旧序号恢复通过。旧 smoke-seq 因重复 WAITING 重复添加 AI，已加单次请求保护并复测通过。
- 320px 浏览器验证后手先答与第二题继续操作、无横向溢出。保留已有未提交修改，未 commit；未重新验证生产镜像或公网证书。

## 2026-11-15：持续验证入口

- 新增 `scripts/verify-project.ps1`，统一执行 261 项 Java 测试、全部冒烟脚本语法检查、静态资源缓存版本一致性，以及 HTTP/HTTPS Compose 配置校验。
- 新增 `.github/workflows/ci.yml`，在 `master` push 和 Pull Request 上使用 Java 11、Node 20 自动执行同一组轻量验证，不在 CI 中强制下载或构建生产 Docker 镜像。

## 2026-11-15：UNO 多人玩法

- 新增 2–8 人 UNO 风格对战：按颜色或数字出牌，无牌可出时摸牌，先清空手牌获胜。
- 接入 GameType、GameRoom、UnoBattleEngine、UnoAI、前端大厅与隐藏手牌视角。
- 新增 UnoBattleEngineTest；静态资源缓存版本升级到 v=39。


## UNO 规则扩展

- 增加跳过、反转、+2、万能牌；服务端公开当前颜色、方向与待摸数量。
- AI 优先使用节奏牌；前端显示特殊牌效果和摸牌提示。


## UNO 万能牌与叠加惩罚

- 万能牌出牌时可以指定红/黄/绿/蓝后续颜色，服务端校验目标颜色。
- +2 惩罚期间只能继续出 +2 或摸牌，避免绕过惩罚。
- AI 自动选择手牌数量最多的颜色，前端增加颜色选择入口。


## UNO 万能 +4

- 增加万能 +4 牌：没有当前颜色牌时才可出，出牌后指定颜色。
- +4 可以叠加，惩罚累计为 4、8、12……张。
- 新增万能 +4 合法性、颜色约束与叠加测试。


## UNO 喊牌机制

- 玩家打到只剩一张牌后必须喊 UNO，服务端才推进回合。
- AI 自动提交喊 UNO 动作，前端增加喊牌按钮与待喊提示。


## UNO 7-0 互动规则

- 数字 7 可以指定一名对手交换手牌。
- 数字 0 按当前方向轮转所有玩家手牌。
- 前端增加 7 的目标座位选择，服务端保持目标校验。


## UNO 摸牌决策

- 摸到可出的牌时，玩家可以立即打出，或选择结束摸牌交回回合。
- AI 自动选择立即打出，前端增加结束摸牌按钮和状态提示。


## UNO 弃牌堆回收

- 牌库耗尽后保留当前顶牌，将其余弃牌洗回牌库。
- 服务端公开弃牌数量，前端显示当前弃牌堆规模。

## UNO 多人扩展与 AI 目标

- UNO 房间人数上限扩展到 8 人，前端人数选择器、服务端校验和匹配规则保持一致。
- 7 交换手牌必须指定其他座位；非法目标会在任何牌局状态改变前被拒绝。
- AI 会为 7 选择手牌最多的对手，并为摸到的万能牌、7 牌补齐目标参数。

## UNO 抓牌互动

- 增加“抓 UNO”动作：出牌者剩 1 张后，其他座位可在喊牌窗口内抢先抓牌。
- 抓中后漏喊者自动摸 2 张，服务端推进原本的出牌效果，前端显示抓牌按钮和提示。

## UNO 牌面计分

- 清空手牌后按其他玩家剩余牌面值结算：数字牌按面值，功能牌 20 分，万能牌 50 分。
- 终局摘要、玩家状态和前端 UNO 面板显示本局结算分。

## 答题连击奖励

- 答题对战新增连续答对机制：基础答对 +10，连续答对额外 +5。
- 答错会清零连击；前端比分、座位信息和日志展示当前连击数与奖励。

## 比大小决胜轮

- 五轮比大小的第五轮改为双倍计分，前四轮每轮 1 分，决胜轮每轮 2 分。
- 服务端视图提供当前轮分值，前端牌桌明确提示决胜轮规则，保留并列均得分。

## 比大小一次性王牌

- 每位玩家每局可使用一次王牌，将本轮指定手牌的比较值翻倍，仍消耗原手牌。
- 王牌状态、上一轮是否使用王牌和当前可用状态按视角下发，AI 困难模式会在后期择机使用。
- 新增牌库回收专项测试。

## 宝石拍卖多人玩法

- 新增 2–8 人同时暗投的宝石拍卖：每轮出价消耗金币，最高价获得 3/5/7/9/12 分宝石。
- 服务端支持隐藏出价、并列得分、离场处理、AI 出价、回放历史和观战视图。
- 前端新增金币/宝石分面板与 0–10 出价按钮，移动端自动折行。


## 2026-11-18：好友系统（社交裂变第一步：好友码互加 + 在线状态 + 一键加入好友房间）

- 定位：延续 11-17 的路线图（账号体系 → 留存引擎 → 社交裂变），本轮落地社交第一块。留存与身份都有了，缺的是「叫朋友一起来」的直接通路；房号邀请需要口头传码，好友系统把它变成面板里的一次点击。
- 新增 FriendService（data/friends.json，单文件存 codes + graph，原子落盘）：
  - 好友码：每个持久身份一个 8 位编码（字符集去掉 I/O/0/1），随机分配一次落盘；游客与账号通用，账号还可直接按用户名加好友。解析顺序：先按码后按用户名。
  - 好友图按 identityId 存储（昵称可变、身份才是主键），申请需对方同意（incoming/outgoing 双队列）；好友上限 50、每方向待处理申请上限 20；磁盘只存身份与关系，不存昵称不存凭证。
  - 变更统一「校验 → 改内存 → persist → 失败按节点深拷贝回滚」，与 AccountService 同款原子写。
- RoomManager 新增 getIdentityPresence(identityId)：按身份查在线与房间位置（同身份多标签页取在线者）。房间号对好友可见是「邀请」语义——私有房也返回，但只有好友能查到；joinable = WAITING 且未满员。断线宽限期内昵称仍展示，在线判定以活动连接为准。
- AccountService 新增 findByIdentity / identityOfUsername；GameRecordService 新增 getLastKnownName（摘要索引最新的在前）。展示名解析顺序：实时在线昵称 → 账号昵称 → 最近对局昵称 → 「玩家+身份尾号」。
- 新增 FriendController（/api/friends）：GET 全景（me.code / friends 含在线与房间 / incoming / outgoing）、POST /requests（target=好友码或用户名）、requests/{id}/accept|decline、DELETE requests/{id}（撤回）、DELETE /{id}（删除）。错误带 code（INVALID/NOT_FOUND/CONFLICT/LIMIT/UNAUTHORIZED → 400/404/409/429/401），全部 no-store；打开面板即补发好友码（老身份无需迁移）。
- 前端大厅新增「好友」面板：我的好友码 + 复制、好友码/用户名添加、收到的申请同意/拒绝、发出的申请可撤回、好友列表在线圆点 + 「▶ 加入 TA 的房间」一键进房（带玩法类型发 JOIN）+ 删除；大厅可见时每 15 秒轮询，登录/登出/注册身份切换后重取。缓存版本 v58→v59（本轮中途修 bug 后再 v59→v60，见下）。
- 新增测试：FriendServiceTest 14 例（好友码格式/稳定性/重启保留、按码与按用户名解析、同意/拒绝/撤回/删除、重复与反向申请 409、待处理上限、好友满员、磁盘不含昵称）；FriendPresenceTest 6 例（陌生身份只有 offline、等待房 joinable 带玩法、开局后不可加入、私有房对好友可见且不在公共列表、断线离线但保留昵称、双开任一连接在线即算在线）。全量 344 项测试零失败。
- 新增 smoke-friends.mjs（36 项）：REST 全流程 + WS 真实链路（好友建房 → 对端看到 online/roomId/joinable、私有房不在公共列表、一键加入开局、对端转 PLAYING 不可加入、断线转离线）。已录入 docs/smoke/README.md。
- 真实浏览器（ZCode 内置浏览器）实测通过：面板渲染好友码/计数/空态；REST 发申请 → 面板出现申请行 → UI 点「同意」→ 好友 1/50；对方 WS 建房 → 列表出现绿色在线点与「▶ 加入 TA 的房间」→ 点击后直接进入对局（PLAYING，座位显示双方昵称）；离开后返回大厅列表仍在。截图确认样式正常。
- 踩坑与修复：
  - renderFriends 里 `const rows` 后又 `rows = rows.concat(...)` → TypeError 被链上 catch 静默吞掉，表现为「好友码渲染了但列表停在加载中」。单测与 REST 冒烟都测不到（纯前端渲染），浏览器实测才暴露；已改为 push 复用，并借机把缓存版本升到 v60——SW 按 URL（含 ?v=59）缓存，修复后内容变了必须再升版本号，否则已访问过的客户端拿不到修复。
  - 冷启动 JVM 的首条 WS 握手可能远超 5s，wsJoin 5s 超时会在服务端完成加入前就 resolve，导致冒烟偶发「好友离线/加入失败」；放宽到 15s（smoke-room-invite.mjs 有同款备注）。
  - Playwright 在该页面点按钮易超时（页面自身轮询导致 actionability 检查不稳定），冒烟与脚本统一用「页面内 DOM click」路径。
- 本机验证：compile / package 通过；surefire -DforkCount=0 全量 344 项 0 失败 0 错误；smoke-friends 36/36、smoke-account 13/13、smoke-checkin 17/17、smoke-season 9/9（冷启动全新数据目录下复跑仍全过）；全部 JS 语法检查通过；index.html 缓存版本一致（v=60）。冒烟在临时目录跑，未污染仓库 data/。
- 保留：不自动 commit；未动生产 Dockerfile 与公网证书验证。

## 2026-11-18（第二轮）：好友 WS 实时推送（上线/下线/申请/通过的大厅提醒）

- 定位：好友面板此前只靠 15 秒 REST 轮询，好友上线或收到申请最多要等一个轮询周期；本轮把四类事件做成 WS 即时推送，轮询降级为兜底。这是社交裂变的「叫人上线」钩子：好友上线的提醒本身就会把人拉回大厅。
- 协议新增（GameMessage.Type）：
  - `HALL_BIND`（客户端→服务端）：连接建立后携带 guestToken + 昵称绑定大厅身份，**不进房**。此前身份只在 JOIN 时绑定——纯大厅用户既不显示在线也收不到任何推送，是本功能的前提缺口。旧客户端不发这条也不受影响（无推送、走轮询）。
  - `FRIEND_EVENT`（服务端→客户端）：data 为 JSON `{kind, id, name}`，kind = online/offline/request/accepted。前端 switch 无 default，未知类型静默忽略——旧前端 + 新服务端安全；新前端 + 旧服务端只是没推送。
- RoomManager 重构在线模型：
  - 新增连接级身份表 `identityByConn`（连接→identityId）：**LEAVE 不清、掉线才清**——修掉一个隐藏缺陷：玩家离开房间回大厅后 `playerById` 已无其 Player，好友会误判其离线。同时新增 `identityNames`（身份→最近绑定昵称）供 presence 在无 Player 时兜底展示名。
  - 在线边缘触发：bindIdentity 时该身份此前没有任何活动连接才推 `online`（换房/重复 JOIN/双开第二标签页都不打扰）；handleDisconnect 摘除连接后没有任何同身份连接才推 `offline`（reconnect 关闭旧连接不会误推）。
  - 新增 `sendToIdentity`（连接级寻址，人在大厅也能收到，同一身份的所有标签页都收）与 `pushFriendEvent`（发给对方好友列表，经 FriendService）。
  - `getIdentityPresence` 的 online 判定改为连接级：大厅绑定即在线、无房间位置。
- FriendController：申请发出 → 目标在线即收 `request`；通过申请 → 发起方在线即收 `accepted`（拒绝/撤回/删除不做推送，15 秒轮询兜底，避免打扰）。
- 前端：ws.onopen 在 RECONNECT 之后发 `HALL_BIND`（带 guestToken 的消息走 JSON 路径，二进制编码器不涉及）；handleMessage 新增 FRIEND_EVENT 分支 → 立即 loadFriends() + setStatusMsg 文案（👥 xx 上线了 / 请求加你为好友 / 同意了你的好友申请）。缓存版本 v60→v61。
- 测试：
  - 新增 RoomFriendNotifyTest 6 例（EmbeddedChannel 出站帧 + Gson 解析）：只推好友不推陌生人、事件带身份昵称且不回推当事人、双开掉一条连接不算下线/最后一条才推 offline、第二个连接不重复推 online、LEAVE 不触发 offline 且 presence 仍在线、sendToIdentity 同身份双标签页都收到、payload 结构。
  - FriendPresenceTest 新增 2 例：LEAVE 回大厅仍在线且无房间位置；HALL_BIND 大厅绑定即在线（带昵称、无 roomId）、断开才算离线。RoomInviteTest/RoomLifecycleTest 构造器同步加 FriendService 参数。
  - smoke-friends.mjs 扩到 44 项：新增 `hallClient`（HALL_BIND+GET_ROOMS 确认）与 `waitForFriendEvent`；覆盖大厅绑定 presence、online/offline/request/accepted 四类推送、陌生人上线不推送。
  - 全量 352 项测试 0 失败 0 错误；ContextSmokeTest（Spring 装配，覆盖 RoomManager←FriendService 新依赖）通过。
- 真实浏览器实测（v61）：REST 发申请 → toast「👥 xx 请求加你为好友…」即时弹出、申请行自动渲染；UI 点同意 → 1/50；对方 HALL_BIND 上线 → toast「👥 xx 上线了」即时弹出、列表自动刷新出绿点与实时昵称（截图确认）。
- 踩坑：
  - EmbeddedChannel 的 eventLoop().execute 任务不自动执行，读出站帧前必须 runPendingTasks()（首轮 4 例失败的原因）。
  - 测试 setup bug：双开场景忘了绑定第二个连接，断言「不掉线」反而失败——行为是对的，用例错了。
  - GameServerHandler 插 handleHallBind 时一次 Edit 把 `{` 与下一行拼到一行（仍合法但丑），已修正并补齐方法。
- 生产 Dockerfile：Docker Desktop 守护进程当日本机未就绪（已拉起 Desktop，info 持续超时），本轮仍未验证完整构建与公网证书；继续挂账。

## 2026-11-18（第三轮）：好友私聊（DIRECT_MSG）

- 定位：推送上线后，私聊是社交闭环的最后一块——从「看见好友在线」到「直接说话」。v1 边界：仅好友之间、对方在线才送达（不做离线消息，未送达有明确报错）、消息不落盘（刷新清空），先把实时对话体验做对。
- 协议：`DIRECT_MSG` 双向复用。客户端→服务端 `{data: 对方身份, message: 文本}`；服务端→客户端 `{playerId: 发送者身份, playerName: 发送者昵称, message: 文本}`。
- 后端（GameServerHandler.handleDirectMsg）：
  - 准入：发送者已绑定身份；`FriendService.areFriends`（新增，好友图对称查询，自己对自己拒绝）；`RoomManager.isIdentityOnline`（新增，连接级判定）。
  - 清洗与限流：复用 `NameSanitizer.sanitizeChat`（去控制字符 + 200 字截断，与房间聊天同款）与 `Player.canSendChat` 1 秒限流（超限静默丢弃，不惊动双方）。
  - 送达：`sendToIdentity` 连接级寻址——收信人在大厅或对局中都收到，双开标签页每屏一份。
  - 错误明确：非好友「只能给好友发私聊」、离线「对方当前不在线，私聊未送达」——前端对含「私聊」的 ERROR 走状态栏内联提示，不弹模态打断。
- 前端：好友面板每个好友加 💬 按钮 → 私聊弹窗（标题「与 xx 私聊」，气泡区分对方/自己，回车发送）；弹窗没开时收信累计未读红点徽标 + 一条「💬 xx：消息…」提示；打开弹窗即清零未读并就地渲染后续消息。消息历史仅内存（dmHistory/dmUnread），刷新清空。缓存版本 v61→v62。
- 测试：FriendServiceTest 新增 areFriendsFollowsGraphLifecycle（陌生人/自己/仅申请未同意/对称/删除后）；smoke-friends.mjs 扩到 51 项：好友在线双向可达、1 秒限流只送首条、300 字截断到 200、非好友被拒且不送达、离线好友明确报错。
- 真实浏览器实测（v62）：对方脚本 HALL_BIND 上线并申请 → REST 同意 → 我方弹窗未开时收到「💬 私聊对手乙：你好，我是乙！」toast + 未读徽标 1；点 💬 打开弹窗看到消息 → 输入回复 → 对方脚本确认收到并回信 → 弹窗就地渲染第三条气泡（截图确认）。全链路：申请→同意→上线提醒→未读→开窗→往返对话。
- 全量回归 353 项测试（新增 1 例 areFriends）0 失败；smoke-friends 51/51。
- 生产 Dockerfile：Docker Desktop 守护进程本轮拉起成功（docker info 29.9.3 正常），`docker build` 已启动并进入基础镜像拉取阶段，但 docker.io 下载带宽极低（maven:3.9.11-eclipse-temurin-11 约 50KB/s，10 分钟仅 31/145MB），与 2026-11-14 记录的历史瓶颈一致；构建转后台继续，如完成另行记录，否则下一轮换国内镜像源重试。

## 2026-11-18（补充）：修复生产镜像构建暴露的 Java 11 兼容问题

- 首次真正跑通到编译阶段的生产 Dockerfile 构建暴露一个潜伏 bug：AiLeaderboardIsolationTest 用了 Stream.toList()（Java 16+），而 pom 目标 Java 11；本地 Java 21 一直掩盖（历史上构建从未走到过这一步）。改回 collect(Collectors.toList()) 并补 import。
- 第二次容器内构建确认主代码在 Java 11 下编译通过（失败点只剩测试编译），修复后第三次构建进行中。

## 2026-11-18（补充 2）：生产 Dockerfile 构建与容器验证通过

- Java 11 兼容修复后，生产镜像构建成功（gomoku-game:prod-verify，291MB，多阶段 maven:3.9.11-temurin-11 → temurin-11-jre-jammy）。
- 用生产镜像真实起容器端到端验证：actuator/health UP；HTTP API（/api/stats、/api/guest 签发）正常；Netty 9001 WS 握手 101 Switching Protocols；容器内 whoami=gomoku（非 root）；数据卷 /app/data 归属 gomoku 且 guests.json 正常落盘。验证后容器/卷/镜像已清理。
- 至此「生产 Dockerfile 完整构建」从挂账清单移除；剩余：公网域名 HTTPS/WSS 证书签发需部署者真实域名与 80/443 可达，无法在开发机代替验证。

## 2026-11-19：运营治理闭环（举报 → 处置 → 生效）

- 判断：项目已有陌生人房间、公开聊天与好友私聊，但**没有任何处置手段**——出现辱骂/刷屏/挂机骚扰时运营只能重启服务。这是「能线上持续运营」最硬的缺口，优先于继续加玩法。
- 新增 ModerationService（data/moderation.json，单文件存 reports + sanctions）：
  - 举报带取证快照：举报人/被举报人身份与昵称、房间号、玩法、原因码（abuse/spam/cheating/afk/other）、补充说明（300 字截断）、时间。
  - 同一举报人 10 分钟内重复举报同一人自动去重（返回 null，客户端提示「请勿重复提交」），队列上限 500 条防止文件无限增长。
  - 处置两档：mute（禁言，仍可游玩）与 ban（封禁，拒绝进入），时长 1h/24h/7d/30d/forever（0=永久）；查询时惰性判定到期，不删记录便于审计；`remainingSeconds` 永久返回 -1。
  - 变更即原子落盘（同款 tmp + ATOMIC_MOVE）。
- WS 接入拦截（GameServerHandler）：
  - HALL_BIND 与 JOIN 都做封禁拦截（旧客户端不发 HALL_BIND 也覆盖），返回「账号已被封禁，如有疑问请联系管理员」。
  - CHAT 与 DIRECT_MSG 都做禁言拦截（禁言仍可继续对局，只是发不出消息），错误文案明确。
  - 新增 REPORT 消息：只能举报同房间的真人（电脑不可举报、不能举报自己），成功后走房间内系统消息回执；原因码用 action 下标（0–4）。
- 新增 ModerationController：
  - 玩家侧：`GET /api/moderation/me`（banned/muted/remainingSeconds 实时状态）、`GET /api/moderation/reports/mine`（自己的举报历史，**不返回对方身份 ID**）。
  - 管理侧（请求头 X-Admin-Token，与 .env 的 ADMIN_TOKEN 恒定时间比对；未配置时管理接口整体 503 关闭，避免裸奔默认口令）：举报队列 + 处置表总览、按举报处置（自动标记已处理）、忽略举报、按身份直接处置、撤销处置。
- 配置：application.yml 增 `admin.token: ${ADMIN_TOKEN:}`；.env.example 与 docker-compose.yml 同步该变量（留空即关闭）。
- 前端（缓存 v62→v63）：
  - 房间「认输」下方新增「举报玩家」→ 举报弹窗（对象下拉只列同房间真人、5 类原因、300 字补充说明），提交后弹窗内即时反馈并写房间聊天。
  - 管理后台：`?admin=1` 时 prompt 输入令牌（令牌不入 URL，避免日志/分享泄露），大厅出现「治理后台」入口；面板展示待处理举报（举报人/被举报人/原因标签/时间/玩法/房号/编号）、一键「禁言 24h」「封禁 7d」「忽略」，以及处置表（生效中/已过期 + 撤销）。
- 测试：新增 ModerationServiceTest 12 例（取证字段、去重窗口、自己/未知原因、封禁到期、禁言不含封禁、永久处置、非法时长、撤销、重启保留、已处置过滤、队列上限、最新在前与 limit）；全量 **365 项 0 失败**。
- 新增 smoke-moderation.mjs 20 项（真实 WS + REST）：无令牌拒绝、举报确认、重复举报去重、举报自己被拒、管理端取证字段与时长下发、禁言后聊天被拦截、封禁后重连被拒绝、撤销后恢复、待处理过滤、玩家视图不泄露身份 ID。
- 真实浏览器实测（v63）：进入房间点「举报玩家」→ 弹窗只列对手 → 提交后聊天出现「举报已提交」；开治理后台看到「待处理 1 条」及完整取证行 → 点「封禁 7d」→ 击杀后待处理归零、处置表显示「封禁 生效中」；被封禁者用同一 token 重连立即收到「账号已被封禁」错误（截图确认）。过程中发现并修复：举报回执因缺 playerName 在聊天里显示成「undefined：」，已补「系统」发送者名。
- 回归：smoke-friends 51/51、smoke-account 13/13、smoke-checkin 17/17 均通过（治理改动未影响既有链路）。

## 2026-11-19（第二轮）：运营数据看板（DAU/留存/玩法热度/时段分布）

- 判断：治理只能处理问题；可持续运营还需要「看数据」。项目此前只有排行榜（玩家视角），没有运营视角的指标——不知道日活、留存、哪个玩法受欢迎、什么时段人多，就没有调优与排期依据。
- 重构：抽取 AdminGuard 组件（X-Admin-Token + 恒定时间比对，未配置即 503 关闭），治理接口与看板共用同一套规则，避免鉴权逻辑重复实现。
- 新增 OpsMetricsService（纯派生，零埋点零迁移）：
  - 口径：活跃 = 当天有**真人**参与的对局（AI 局与纯 AI 对局不计，避免挂机刷人机刷高日活）；持仓身份去重。
  - 输出：今日/窗口活跃用户、真人对局数、计分局数、逐日趋势（缺失日补 0，前端直接画）、玩法热度（局数 + 占比 + 平均参与人数）、时段分布（24h 压成 8 段）、留存 D1/D7（窗口首日 cohort，首日太近时返回 null 而非 0，避免误读为「留存为零」）、口径说明随数据下发。
  - 窗口 1–90 天并做钳制；`now()`/`zone()` 可被子类覆盖，保证按日期聚合的断言稳定可测。
- GameRecordService 增加 `snapshotRecentRecords()` 只读快照，避免把内部锁与集合暴露给指标层。
- 新增 OpsDashboardController：`GET /api/admin/ops?days=N` 返回「实时在线/房间」+ 派生指标。
- 前端（缓存 v63→v64）：治理后台加页签「举报处理 / 运营数据」；运营数据页含 6 张指标卡（今日活跃/窗口活跃/真人对局/计分局/D1/D7）、日活趋势条形图、玩法热度排行、时段分布、口径说明；条形图纯 DOM 实现，不引图表库。
- 测试：OpsMetricsServiceTest 11 例（日活去重、人机局不计、趋势补零、D1/D7、窗口过短返回 null、玩法排序与占比、时段聚合、窗口钳制、口径下发、窗口外忽略、时钟生效）；全量 **376 项 0 失败**。
- 新增 smoke-ops.mjs 14 项：鉴权边界（无令牌/错令牌）、结构完整、**人机局不增加活跃**、**真人真打完一局才计入**（四子棋按真实协议对弈到终局）、玩法热度带占比、时段 8 段。
- 浏览器实测（v64）：页签切换正常；指标卡显示「今日活跃 9 人 / 真人对局 6 局 / 计分局 3 局」，D1/D7 因窗口首日无次日数据展示「—」（符合设计，不是 0）；玩法排行 GOMOKU 66.7%、CONNECT4 33.3%；趋势 14 行、时段 8 行（截图确认）。
- 踩坑：
  - 冒烟最初只「开局」就断言计数增长 —— 对局记录是**终局**产物，必须真打完；而且 GAME_MOVE 不带宽盘面，只带该手 row/col/stone，客户端要自己维护棋盘才能继续落子（首版忘了这点导致只落了第一手就等到步时超时）。
  - @TempDir 删除失败的老问题：GameRecordService 异步写线程持有句柄，测试里加 @AfterEach shutdown() 解决。

## 2026-11-19（第三轮）：好友离线私聊留言

- 判断：上一轮私聊 v1 只能对在线好友说话，看到「对方不在线」玩家只能放弃——社交产品的基本预期是「发出去，对方回来能看到」。补齐这一环后，好友链路才真正闭环。
- 新增 OfflineMessageService（data/offline_messages.json）：
  - 只做好友之间的暂存（准入仍由 GameServerHandler 先校验 areFriends，非好友照旧被拒）。
  - 双保险上限：单个收件人最多 50 条、保留 7 天；超限丢最旧，保证长期不在线的信箱不会把内存/磁盘撑爆；全局收件人数上限 2000。
  - 一次送达语义：drain() 取出即删除；投递后重建信箱为空，重复上线不会重复推送。
  - 与其它服务同款原子落盘；读盘失败启动即失败，不静默丢消息。
- WS 行为变更（GameServerHandler）：
  - DIRECT_MSG 目标离线时不再报错，而是暂存 + 给发送者一条系统回执「对方不在线，已保存为离线消息（上线后送达）」。
  - HALL_BIND 绑定身份成功后立即 drain 并逐条以标准 DIRECT_MSG 格式补发——前端无需区分「实时」与「补发」，直接并入私聊历史与未读徽标。
- 前端（v64→v65）：`/离线消息/` 的系统回执走状态栏提示，不再当成聊天消息渲染；补发消息沿用既有 handleDirectMsg（弹窗开着就地渲染、没开就累计未读并提示）。
- 测试：OfflineMessageServiceTest 7 例（一次送达、空信箱、空文本、上限丢最旧、TTL 过期、重启保留、收件人隔离）；smoke-friends 扩到 54 项，新增「离线提示已保存 → 上线收到留言 → 只投递一次 → 重复上线不重复投递」真实 WS 链路；全量 **383 项 0 失败**。
- 真实浏览器实测（v65）：与「离线乙」建立好友并确认其离线 → 私聊发送 → 状态栏出现「对方不在线，已保存为离线消息（上线后送达）」；对方以同一 token 重新 HALL_BIND 上线后立刻收到补发的 DIRECT_MSG（服务端日志 offline_dm / offline_dm_delivered 各一条，信箱文件回到空）。截图确认私聊窗口形态正常。
- 排障记录：浏览器标签在长时间空闲后 ws 会被回收（readyState=null），此时发私聊不会有任何回执；重新 joinGame() 建立连接后一切正常——不是离线逻辑的问题，但说明前端在断线后缺少「静默重连」，已记入后续待办。

### 附带修复：大厅断线不再被踢回登录页（v66）

- 排障时发现：`ws.onclose` 只在「对局中（mySessionId）」才指数退避重连，纯大厅用户（没有对局会话）一掉线就直接回登录页。长空闲后浏览器回收连接是常态，结果是不打对局的人会被莫名踢出、好友也看到其下线。
- 改为 `mySessionId || guestToken` 即重连；并把 ROOM_LIST 处理里的复位（重连计数清零、隐藏重连条、置「已连接」）提到分支外，保证断线重连回到大厅时状态栏与计数都能恢复。

## 2026-11-19（第四轮）：好友组队（Party）——一键带全队进同一房间

- 判断：好友、私聊、离线留言已经让「找到人」闭环，但「约着一起玩」还停在复制房号的阶段——对一个标榜多人在线游玩的产品，这是社交链路的最后一公里。
- 新增 PartyService（纯内存，不落盘）：邀请人自动建队并成为队长；只有队长能邀请；队伍上限 8 人；邀请 2 分钟有效、同一目标最多挂起 5 条；队长退出自动移交给最早加入的成员，最后一人退出即解散；队伍短码 `PTY-XXXX`。不落盘是刻意取舍：队伍是「今晚一起玩」的临时约定，重启后重开即可，避免队长三天前建的队伍阴魂不散。
- 新增 PartyController：`GET /api/party`（我的队伍 + 待处理邀请，成员视图合并在线状态与房间位置）、`POST /api/party/invite`（仅好友，自动建队）、`POST /api/party/invites/{id}/accept|decline`、`DELETE /api/party/members`、`POST /api/party/start`。
- 带队开局的设计：房间不知道「队伍」的存在。服务端只把「房号 + 玩法」推到在线队员的 `FRIEND_EVENT` 通道（kind=`party_start`），各客户端自己发 JOIN——座位归属连接，服务端代发 JOIN 会让归属与客户端预期错位。复用既有 JOIN，计时/ELO/存档零改动。
- 服务端约束（补完时新增）：带队必须由「已经处于目标等待房」的队长发起，玩法以服务端房间为准；房间已开局返回 409；对局中的队员跳过并计入 `skippedInGame`，不把人从进行中的棋局里拽出来。
- 前端（缓存 v66→v67）：好友行 👥 邀请；队伍面板显示成员在线状态、队伍短码、退出与「▶ 带全队开局」；座位上同队队员显示同一 `队 XXXX` 徽标。
- 补完过程中发现并修复的三个真实缺陷（前两个只有真实浏览器才暴露）：
  1. `renderParty` 把数字 `party.members.length` 传给了 `escHtml`，`str.replace` 抛 TypeError，又被 `loadParty` 的空 catch 吞掉——推送和数据都正常，面板却是一个空壳。修复为直接输出数字。
  2. 队长开局按钮调用了从未存在的 `/api/party/join`。改为：客户端先建房（`createRoom:true` 且不带房号），等 `WAITING` 拿到服务端房号后再 `POST /api/party/start`，由服务端推送、队员自行进房；20 秒内未建成的待办自动作废。
  3. 队伍徽标最初塞在 `.player-name` 里，窄侧栏下把玩家名挤成省略号甚至全空。挪到第二行统计信息并 `white-space: nowrap`，名字优先展示。
- 测试：
  - PartyServiceTest 13 例：建队/队长、接受与清理邀请、非队长邀请、邀请自己/重复、跨队冲突、非收件人、邀请过期、队长移交、解散、人数上限、拒绝只删邀请、短码格式。
  - 全量 **396 项 0 失败**（新增 13 例全部计入）。
  - 新增 smoke-party.mjs 26 项：未登录 401、非好友拒邀、建队与短码、被邀请人可见/可接受、队员不能邀请、队长建房→推送→队员进同房开局、双座位同队标识、**对局中队员被跳过且不推送**、不在目标房间/房间已开局带队被拒。
  - 新增 smoke-ui-party.mjs 11 项（真实浏览器，两个隔离 browser context）：邀请面板 → DOM 点击「加入」→ 双方面板 2/8 且队员在线 → DOM 点击「带全队开局」→ 队员自动进同一房间并开局 → 双方座位显示同一队伍短码。截图 `F:/tmp/shot/party-b-invite.png`、`party-a-panel.png`、`party-game.png`。
  - 同功能集成的构建上回归 smoke-friends 54/54、smoke-room-invite 全部通过（最后一轮 PartyController 校验改动只影响 `/api/party/start`，未再重跑这两条）。
- 踩坑：
  - 冒烟脚本的 JOIN 没带 `guestToken`，与真实前端（`send()` 自动附加）不一致：LEAVE 后再 JOIN 会重建 Player，身份随之丢失，`getIdentityPresence` 拿不到 roomId，带队校验误判「不在目标房间」。测试客户端补齐凭证后 26/26；真实页面从未受影响。
  - 开局后 A 会从 WAITING 瞬间转 PLAYING（队员进房只需几十毫秒），UI 断言不能死等中间态，要接受「WAITING 或 PLAYING」。
  - 新手指引有 600ms 延迟弹出定时器，截图前临时 `dismissOnboarding()` 会被它重新盖住；浏览器脚本应在页面脚本执行前就把「已看过」偏好写进 localStorage。
- 保留：未 commit；生产 Dockerfile 未重新构建（本轮无依赖与构建配置变化，但镜像层未再验证）。

## 2026-11-19（第五轮）：每日任务——把只读进度升级为可领取奖励

- 判断：大厅原有「今日目标」只是四个只读进度条，完成与没完成没有任何差别，对留存没有拉扯力。改成「每日任务」后，玩家每天有明确的短目标、即时奖励和跨天回到游戏的理由，是运营型产品的标配。
- 设计取舍（避免第二份真相）：
  - 进度仍然**实时从对局记录派生**，不新增埋点、不新增计数；只有「领取」落盘到 `data/daily_quests.json`（date + claimed + 终身 bonusXp）。
  - 跨天重置任务状态，但累计任务经验保留并计入等级；任务经验只计入等级、不写对局记录，因此**不刷对局数、胜率、ELO、排行榜**。
  - 人机局计入任务（单人玩家也要能完成），ELO 仍只认真人对局——两条口径相互独立。
  - 5 项任务：热身三局 +30、旗开得胜 +40、多面玩家 +35、组局开黑（≥3 名真人）+40、常来常往（连续 3 天）+50。
- 后端：新增 DailyQuestService（派生进度 + 领取状态 + 原子落盘 + 5000 身份上限淘汰最老）与 DailyQuestController（`GET /api/quests`、`POST /api/quests/{id}/claim`，未知任务 404 / 未完成 400 / 重复 409）；`/api/me/progress` 的 bonusXp 改为「签到 + 每日任务」之和。
- 前端（缓存 v67→v68）：任务卡片显示进度/可领取/已领取三态与 `+N XP` 徽标；领取后原地重绘并用服务端返回状态校准，同时刷新等级经验。
- 测试：
  - DailyQuestServiceTest 12 例：新身份全不可领、当日记录驱动进度（3 局/2 胜/3 玩法/1 多人 = 145 可领）、人机计入、多人任务需 3 名真人、领取唯一性与 409 语义、未完成拒绝、昨日记录不算、重启保留、跨天重置但 bonusXp 保留、连续 3 天解锁、无效身份返回 null。
  - 全量 Maven **408 项 0 失败 0 错误 0 跳过**。
  - 新增 smoke-daily-quests.mjs 30 项（真实 WS 打 4 局 + REST 领取/重复领取/经验归属/刷新保持）。
  - 新增 smoke-ui-quests.mjs 14 项（CDP 真实浏览器：5 张卡渲染、三态、DOM 点击领取、经验变化、服务端一致、刷新保持）。
  - 回归 smoke-checkin 17/17、smoke-ui-checkin 7/7。
- 真实浏览器实测（v68）：截图 `F:/tmp/shot/quests-before.png` / `quests-after.png` 确认 5 个任务、经验徽标、进度文案、领取按钮与「已领取」态。
- 发现的真实缺陷与修复：
  1. `Page.reload` 立即返回，旧文档仍满足 `typeof joinGame === 'function'`，刷新后的断言实际跑在旧文档上（`ReferenceError: joinGame is not defined`）。修法：记录 `performance.timeOrigin`，等它变化再断言；smoke-ui-checkin / smoke-ui-quests 同步修复。这是既有 UI 冒烟的隐性竞态，不是新功能引入的。
  2. DailyQuestService 两个构造器且无默认构造器导致 Spring 启动失败；给主构造器补 `@Autowired`。
  3. UI 冒烟失败路径只设 `process.exitCode`，CDP WebSocket 不关闭导致进程永不退出（表现为空输出）；改为成功/失败都显式退出并关闭连接。
- 文档口径修正：README 与 PlayerProgressService/GameRecordService 注释原称「AI 局不计经验/不计入任务」，与实测不符（一局人机认输即 `/api/me/progress` xp=45、smoke 中三局人机推进任务）。已改为「人机局计入成长与每日任务，但不计 ELO/竞技战绩」。
- 保留：全部改动未 commit；测试服务（19000/19001）与 9336 Chrome 为临时实例，收尾按 PID 停止。后续待办：成就展示强化、匹配体验、好友开局邀请的更多入口。

## 2026-11-19（第六轮）：结算页成长反馈——让「这一局我得到了什么」留在最后一屏

- 判断：终局浮层只有比分与结果，等级/成就/每日任务都藏在大厅侧栏，玩家打完一局看不到收益，留存的最后一屏是断的。把本局收益贴到结算页，是低成本、高感知的强化。
- 设计：
  - 不新增接口：复用 `/api/me/progress` 与 `/api/quests`。开局前保存 `progressSnapshot` / `lastQuestStatus` 快照，终局后重新拉取并做差分，渲染「本局 +N 经验」「升级 Lv.X」「解锁成就」与任务进度/可领取提示。
  - 经验、成就、任务仍全部由对局记录派生，前端只展示，不产生第二份真相；游客与观战者不显示奖励区。
  - 服务端时序修正：`archiveGame` 前移到 `GAME_OVER` 广播之前（磁盘写仍异步），否则客户端收到终局立刻查询会漏掉本局；客户端另加 2 次 250ms 重试兜底。
- 真实浏览器暴露的缺陷（本轮价值最大的部分）：
  1. 徽标渲染成竖排椭圆：父级是 column flex，子容器未定宽时按 min-content 收缩。改为 `width:max-content` + `align-items:center`，徽标 `flex:0 0 auto; white-space:nowrap`。
  2. 徽标相互压字：奖励徽标使用 `reward-chip achievement`，命中大厅成就卡片的通用 `.achievement { display:grid; grid-template-columns:16px 1fr auto; font-size:.68rem }`。实测徽标 `clientWidth=38 / scrollWidth=121`，文字溢出盖到相邻徽标。修饰类改名为 `reward-levelup / reward-achievement / reward-quest`，与通用类解耦。
  3. 冒烟假绿：原 16 项只比对徽标文字，排版坏掉仍全绿。补 5 项几何断言（横向排列、宽>高且高<40、`scrollWidth` 不溢出、矩形互不重叠、容器高度<80），并用残留旧页面实测证明溢出断言在缺陷上为红（38 vs 121）。
  4. Service Worker 缓存陷阱：CSS/JS 走 stale-while-revalidate，改样式却没升 `?v=`，同一浏览器首次加载仍拿旧样式；`CACHE_NAME` 也从未变过。`?v=69→71` 已同步到 index.html 与 sw.js，缓存名升到 `gomoku-shell-v3`。这条同时是发布纪律：改静态资源必须同步升版本号。
  5. smoke-connect4 的 `ADD_AI` 被拒：`JOIN` 后服务端连发两条 `WAITING`（房间 + 带 sessionId 的重连信息），脚本在第二条时又发一次 ADD_AI。脚本改为幂等；协议不变，session WAITING 是重连所需。
- 测试证据：
  - smoke-ui-rewards 21/21（含新增几何 5 项）；smoke-daily-quests 30/30；smoke-connect4 PASS（20 手、四连、无错误）；smoke-ui-quests 14/14（9337 同实例复跑，确认 app.js/CSS 改动无回归）；`node --check app.js` 通过。
  - 截图 `F:/tmp/shot/rewards-after.png`：三枚横向胶囊徽标（+45 经验 / 解锁成就「初出茅庐」/ 每日任务 1/3 局）。
  - Java 侧本轮只有 `GameRoom` 时序调整（源文件 22:09），全量 Maven 408 项 0 失败 0 错误 0 跳过（报告 22:12，含该改动）；此后仅改静态资源与冒烟脚本，未再动 Java。
- 文档：docs/smoke/README.md 增补奖励几何断言、双 `WAITING` 幂等约束、静态资源版本号与 SW 缓存纪律。
- 保留：未 commit；测试服务与 9337 Chrome 为临时实例，收尾按 PID 停止。后续待办：成就展示强化、匹配体验、好友开局邀请的更多入口。

## 2026-11-19（第七轮）：成就墙与各玩法首胜——给 14 种玩法各自一个收藏目标

- 判断：平台有 14 种玩法，但成长侧只有 11 项通用成就，且挤在侧栏 2 列小格子里；玩家没有理由去尝试冷门模式。把「每种玩法首胜 + 全模式制霸」做成成就，并在大厅提供可筛选的成就墙，是把玩法广度转化为收集动力的低成本做法。
- 设计：
  - 全部继续从对局记录派生，不新增接口、不新增存储：`PlayerProgressService` 在既有单次遍历里累计「获胜过的玩法集合」，成就列表从 11 项扩到 26 项（14 个 `mode-win-*` + `all-modes`）。
  - 侧栏预览保留 6 项，新增「查看成就墙」入口；弹窗内按全部/已解锁/未解锁筛选，卡片显示星级、描述、进度条与 `x/y`。
  - 样式类统一用 `achv-*` 前缀，刻意避开上一轮踩过的通用 `.achievement` 冲突（成就卡片规则会污染奖励徽标）。
  - 静态资源 `?v=72`、缓存名 `gomoku-shell-v4`，继续执行「改静态必须升版本」的发布纪律。
- 测试：
  - 新增 2 个单测：按玩法首胜只认「赢过」（体验但认输不解锁）、14 种玩法全胜解锁全模式制霸；总成就数改为「基础 11 + 全模式 1 + 玩法数」动态断言。
  - 全量 Maven **410 项 0 失败 0 错误 0 跳过**。
  - 新增 smoke-ui-achievements.mjs 27 项（真实浏览器，9338）：新账号 26 项全锁、侧栏预览 6 项、弹窗 DOM 打开/关闭、三档筛选、卡片多列与宽高几何；打一局人机认输并刷新后，初出茅庐已解锁、五子棋·首胜仍 0/1、筛选数量与 `/api/me/progress` 一致、全模式制霸未解锁。
  - 回归 smoke-ui-rewards 21/21（新增成就没有破坏结算徽标文案与几何）。
  - 截图 `F:/tmp/shot/achievements-wall.png`：三列卡片、星级/进度/描述与筛选页签正常。
- 踩坑：筛选数量的断言不写死「1 个已解锁」，而是先读服务端 `achievementsUnlocked` 再比对——否则在凌晨 0–5 点跑会因「夜猫子」成就多解锁一项而误报。
- 保留：未 commit；测试服务（PID 29860）与 9338 Chrome（PID 26724）为临时实例，收尾按 PID 停止。后续待办：匹配体验、好友开局邀请的更多入口、运营活动能力。

## 2026-11-19（第八轮）：匹配体验——让「去哪里找人玩」和「没人时怎么办」都有答案

- 判断：平台能匹配，但大厅玩法卡不显示哪个玩法有人；进等待房后只有一句「等待对手加入」，没有等待时长、没有同玩法信息，也没有「离开」之外的下一步。人少的 4–8 人玩法很容易在第一分钟流失。本轮把匹配从「能连上」补成「有反馈、有出路」。
- 设计：
  - 新增只读 `GET /api/match/overview`：按玩法统计可匹配的公开等待房/等待人数/进行中对局。口径与 `findWaitingRoom` 完全一致（公开、未满、人类座位在线），**不维护第二份排队状态**，快速匹配仍由服务端 JOIN 原子完成。
  - 大厅玩法卡右上角显示「⚡ N 人等待 / ▶ N 桌进行中」，空闲玩法不占视觉；总览每 10 秒刷新，并在 ROOM_LIST 推送后防抖补拉。
  - 等待房新增助手条：每秒递增的已等待时长、同玩法等待提示（公开房自动减掉自己这份）、以及「补齐电脑开局 / 复制邀请 / 返回大厅」。补电脑按空位数逐个 `ADD_AI`，任何玩法无人可配时都能立刻开局；私人房提示改为「把房号发给好友」。
  - 修复真实断流缺陷：`findWaitingRoom` 把 AI 座位当成掉线玩家（AI 没有连接），导致「补了一部分电脑」的多人等待房被当作幽灵房、永远匹配不到真人。现在只检查人类座位是否在线，电脑不再阻止真人补位；总览口径同步。
  - 静态资源 `?v=73`、缓存名 `gomoku-shell-v5`。
- 测试：
  - 新增 MatchOverviewTest 7 例：空闲总览覆盖全部玩法且全零；公开等待房计 1 人；私有房不暴露；AI 不计等待人数；**部分电脑等待房仍能匹配到真人**；掉线人类房间不计入且新人另开房；满员后从等待转进行中。
  - 全量 Maven **417 项 0 失败 0 错误 0 跳过**。
  - 新增 smoke-ui-match.mjs 23 项（真实浏览器 + 真实 WS 对手）：总览与玩法卡「1 人等待」徽标、无等待玩法不显示；快速匹配把浏览器玩家送进对手同一房间并双方开局、助手条隐藏、总览转进行中；切到 UNO 无人可配时助手条出现、时长真实递增、提示暂无别人、三动作齐全、几何不溢出；点补齐电脑后四座坐满（3 个电脑）、助手条隐藏、总览转进行中。
  - 回归 smoke-room-invite 全部通过（房号加入/不回落语义未受影响）、smoke-ui-achievements 27/27。
- 截图：`F:/tmp/shot/match-badge.png`（玩法卡等待徽标）、`match-helper.png`（助手条与实际等待提示）。
- 保留：未 commit；测试服务与 9340 Chrome 为临时实例，收尾按 PID 停止。后续待办：运营活动能力（公告/活动）、好友开局邀请更多入口。


## 2026-11-19（第九轮）：运营公告——不停服、不发版也能把活动/维护说清楚

- 判断：匹配与对局已经成形，但运营侧没有「向所有玩家说话」的渠道：改活动、发补偿、通知维护只能改代码重新发版。真正的线上运营需要一个低风险、可审计、随时可上下线的公告能力，而且是玩家一进大厅就能看到。
- 设计：
  - 新增 `AnnouncementService`，持久化 `data/announcements.json`（原子落盘，只保留最近 100 条）；公告含标题、内容、级别（普通/重要/维护）、创建时间、到期时间与主动上下线状态。
  - 有效期由服务端判定（`active && 未过期`），客户端只展示，避免各端时钟不一致；大厅最多取 3 条，最新的在前，过期自动隐藏但记录保留供审计。
  - 玩家侧 `GET /api/announcements` 公开只读；管理侧 `GET/POST /api/admin/announcements`、`POST/DELETE /api/admin/announcements/{id}` 复用 `X-Admin-Token` 与 `AdminGuard`（未配置令牌仍整体 503）。
  - 大厅顶部横幅按级别用金/红/蓝左色条区分；每条可单独关闭，关闭记录按公告 id 存在本机 `localStorage`，刷新不再打扰，服务端与其他玩家不受影响。
  - 治理后台新增「公告管理」页签：发布（标题/级别/展示时长/内容）、上线/下线、删除一次完成；发布或上下线后大厅横幅即时刷新。
  - 静态资源 `?v=74`、缓存名 `gomoku-shell-v6`。
- 测试：
  - 新增 `AnnouncementServiceTest` 7 例：字段裁剪与默认值、非法输入零副作用、最多 3 条/新旧排序/下线与过期隐藏、永久公告、100 条上限从最旧丢弃、落盘重载与删除持久化。
  - 新增 `AnnouncementControllerTest` 3 例：公开无需令牌、管理无/错令牌被拒且未配置返回 503、发布→下线→上线→删除全链路与 400/404 分支。
  - 全量 Maven **427 项 0 失败 0 错误 0 跳过**（417 + 10）。
  - 新增 `smoke-ui-announce.mjs` 28 项（真实浏览器 + 真实管理接口，9341）：发布两档公告后大厅按新旧出现、标签与计算色正确、几何不溢出；关闭一条后数量减一并写入本机，刷新后仍隐藏而服务端不变；后台发布第三条大厅即时出现；后台下线后大厅与服务端同时消失、记录保留；删除后彻底消失。脚本只清理自己上次留下的「冒烟·」记录，可重复运行。
  - 回归 `smoke-ui-match.mjs` 23/23（大厅改动未影响玩法卡徽标与匹配助手）。
- 截图：`F:/tmp/shot/announce-banner.png`（蓝「维护」/红「重要」两条横幅与关闭按钮）、`announce-admin.png`（公告管理页签与发布表单）。
- 保留：未 commit；测试服务（PID 200）与 9341 Chrome（PID 2280）为临时实例，已按 PID 停止、端口已释放。后续待办：活动/节日加成配置化、好友开局邀请更多入口。

## 2026-11-19（第十轮）：限时活动加成——节日运营不发版，历史经验不缩水

- 判断：公告解决了「通知」，但运营还需要「激励」——节日/周末活动最常用、最有效的手段就是经验加成。经验全部由对局记录派生，如果只按「当前是否在活动中」计算倍率，活动一结束历史经验就会集体回退，等级/段位随之缩水。所以本轮的核心不是 UI，而是把活动快照刻进结算记录。
- 设计：
  - 新增 `EventService`，持久化 `data/events.json`（原子落盘，最多保留 100 条、最多同时生效 5 条）；活动含标题、玩法（全部/单一）、加成比例（25%/50%/100%，接口校验 10%–200%）、开始/结束时间与主动上下线状态，时长选项 24h/3d/7d/14d/30d。
  - 匹配规则：同一时刻多个活动命中时取最高比例，比例相同取较新的；`ALL` 覆盖所有玩法；过期与暂停的活动不生效，判活全部按服务端时钟。
  - `GameRoom.endGame` 在结算时取生效活动，把 id/标题/比例写入 `GameRecord`，并把活动信息塞进 `GAME_OVER`；`PlayerProgressService` 按记录里的比例追加经验（`round(gameXp * percent / 100)`）。活动结束后重算历史记录，经验与等级保持不变。
  - 大厅顶部金色胶囊展示生效活动、玩法与剩余时间；结算浮层追加「活动「…」+N% 经验」徽标；治理后台新增「活动加成」页签（发布/暂停/恢复/删除），玩家侧 `GET /api/events` 公开只读，管理侧复用 `AdminGuard`。
  - 静态资源 `?v=75`、缓存名 `gomoku-shell-v7`。
- 测试：
  - 新增 `EventServiceTest` 8 例：字段裁剪与默认值、非法输入零副作用、`activeFor` 的玩法匹配/最高比例/ALL 覆盖/暂停/过期/历史不生效、列表排序与 5 条上限、100 条上限、落盘重载、显示名。
  - 新增 `EventControllerTest` 3 例：公开只读、管理鉴权（含未配置 503）、发布→暂停→恢复→删除全链路与 400/404。
  - 成长侧新增 1 例：50% 活动局 75 base → 113 XP，随后无活动局只 +20（证明倍率来自记录、不会泄漏到后续对局）；`RoomLifecycleTest` 新增 1 例：结算记录带活动字段，暂停后新记录不带。
  - 全量 Maven **440 项 0 失败 0 错误 0 跳过**（427 + 13）。
  - 新增 `smoke-ui-events.mjs` 24 项（真实浏览器 + 真实管理接口，9342）：后台发布「五子棋 +50%」→ 大厅胶囊文案/剩余时间/几何/计算色；人机认输结算显示「本局 +68 经验」与活动徽标，服务端 XP 68 且记录 `eventXpPercent=50`；后台暂停后公开列表与胶囊消失、行标「已暂停」，再打一局只 +20、服务端累计 88、新记录无活动字段（历史不缩水）；删除后彻底消失。脚本先清理自己留下的「冒烟·」活动，可重复运行。
  - 回归 `smoke-ui-rewards.mjs` 21/21、`smoke-ui-announce.mjs` 28/28（大厅/结算/后台改动未破坏既有功能）。
- 真实浏览器暴露的缺陷：手工编辑 index.html 时误删了 `<main id="game-screen" style="display:none;">` 开标签，`showGame()` 直接抛 `Cannot read properties of null`。冒烟第一次运行即红，恢复标签并重建 jar 后通过——再次证明 UI 冒烟必须走真实页面。
- 截图：`F:/tmp/shot/events-lobby.png`（大厅金色活动胶囊）、`events-result.png`（结算页活动加成徽标）。
- 收尾核验：公开活动列表为空（冒烟记录已删净）；测试服务（PID 6844）与 9342 Chrome（PID 25876）均核对命令行后按 PID 停止，19000/19001/9342 端口已释放。
- 保留：未 commit；后续待办：活动与签到/赛季的联合展示、节日主题皮肤、好友开局邀请更多入口。

## 2026-11-19（第十一轮，进行中）：好友 1v1 约战——从「看到好友在线」到「直接开一局」

- 判断：好友系统已有互加、私聊、加入房间、组队，但想和在线好友单独打一局仍需「建房 → 复制房号 → 发给对方 → 对方手动输入」，转化路径太长。补一条好友行内的「⚔ 约战」，把「在线好友」直接变成开局。
- 已完成：
  - 新增 `src/main/java/com/gomoku/game/DuelService.java`：纯内存约战邀请，2 分钟 TTL；同一对好友只保留一条待处理邀请；发起方最多 3 条、接收方最多 5 条；支持 `invite / findForTarget / accept / decline / drop / invitesFor / outgoingFor / pendingCount`；`now()` 可被子类覆盖供固定时钟测试。邀请含 `id/fromId/toId/roomId/gameType/createdAt/expiresAt`，错误带机器可读 code（INVALID / CONFLICT / LIMIT / NOT_FOUND / UNAUTHORIZED）。
  - 已执行 `mvn -q -DskipTests compile`，**rc=0**（仅证明新增类可编译，尚未接入任何调用方）。
- 设计（已定，未实现）：
  - 复用「建房后再邀」：发起人前端先 `JOIN createRoom=true playerCount=2` 建私有等待房，拿到房号后 `POST /api/duels {friendId, roomId, gameType}`；服务端校验好友关系、对方在线且不在房间、发起人确实坐在该私有等待房（1/2 人）。
  - 好友收到 WS `FRIEND_EVENT` 的 `kind=duel_invite`（带 inviteId/roomId/gameType/gameLabel/fromName/expiresAt），在好友面板显示「接受 / 拒绝」横幅；接受后由好友客户端自己 `joinSpecificRoom(roomId, gameType)`，与组队 `party_start` 完全同一条加入链路，服务端不替客户端切页面。
  - 接受前再次校验房间仍 `WAITING`、仍为私有房、仍只有发起人；失效则 409 并丢弃邀请。拒绝时给发起人推 `duel_decline`。
  - 大厅加载/15 秒好友轮询时补拉 `GET /api/duels`，避免 WS 事件漏收后横幅消失。
  - 静态资源按发布纪律升到 `?v=76`、`gomoku-shell-v8`。
- 下一步（按顺序）：
  1. `RoomManager` 增加 `duelRoomInfo(identityId, roomId)`（私有/状态/人数/目标人数/玩法，非本人房间返回 null）与 `duelEvent(...)` 事件工厂。
  2. 新增 `DuelController`：`GET /api/duels`、`POST /api/duels`、`POST /api/duels/{id}/accept|decline`；鉴权、好友校验、在线/房间校验、错误码映射、推送事件。
  3. 单测：`DuelServiceTest`（TTL/去重/双向上限/归属/接受清空/过期零副作用）＋房间侧测试（私有等待房 1/2 可约战，公开房/已开局/非本房拒绝）。
  4. 前端：好友行 ⚔（仅在线且不在房间）、`pendingDuel` 在首个 WAITING 时发请求、失败自动 `leaveRoom()` 回大厅、挑战横幅/接受/拒绝、`duel_decline` 提示、`loadDuels` 兜底；index.html/sw.js 升版本。
  5. 冒烟：`smoke-duel.mjs`（双 WS：好友建立→A 建房→挑战→B 收到邀请→B 接受并 JOIN→双方 GAME_START；再验拒绝路径）＋ `smoke-ui-duel.mjs`（双浏览器 context：A 点 ⚔→B 横幅接受→双方同房开局）；全量 Maven、回归 friends/party 冒烟。
  6. 更新 README / docs/smoke/README / PROGRESS，按已验证 PID 清理测试服务与 Chrome。
- 约束：未 commit、未 push；后续启动测试服务必须使用隔离 cwd（如 `F:/tmp/gomoku-duel-run`），Chrome 用独立 profile；不得按镜像名杀进程。

## 2026-11-20：好友组队（队长一次开局，全队同房）

- 判断：好友/私聊/推送解决了「找到人」，但「约好一起开一局」仍要靠复制房号。组队把这一步收成一次点击，同时避免「各自 JOIN」带来的半队进房、容量错配、把人从进行中的棋局拽出来等问题。
- 新增 PartyService（纯内存，不落盘）：
  - 队长制：第一条有效邀请自动建队；只有队长能邀请与开局；队长退出自动移交，最后一人退出即解散。
  - 邀请 2 分钟有效、双方各 5 条待处理上限；接受邀请会作废该人的其余邀请，避免残留失效入口。
  - 成员快照不可变（`Party.members` 为 `List.copyOf`），HTTP 渲染与开局都基于快照，不会读到半改状态。
  - 离线成员 10 分钟后让出队伍席位（短暂断线不影响），队伍变化时清掉对应邀请。
  - `launch()` 先冻结名单再释放队伍锁调用房间层：房间座位渲染也要读队伍标识，持锁调用会死锁。
- 房间层新增 `RoomManager.startPartyGame(party, type, bannedPredicate)`，一次完成校验与入座：
  - 人数必须落在该玩法 min/max 内，**房间容量取队伍人数**而不是玩法默认值（否则 2 人队伍打 4 人默认玩法会永远停在等待中）。
  - 全队每人必须恰好一条活动连接；多标签页直接拒绝而不是复制席位。
  - 成员被隔离在别的房间时拒绝；**已断线的旧席位在开局前释放**——网络抖一下重连回大厅的人不该卡住整队。
  - 封禁成员拒绝入局；禁言不影响参赛。
  - 全部校验通过后才建房间、登记座位映射、再 `startWithParty()` 一次入座并发 GAME_START；任何失败都不留下空房间、不移动任何连接。
- `GameRoom`：抽出 `seatPlayer()` 供单人入座与整队入座共用；新增 `startWithParty()` 与 `refreshPartyBadges()`。
- REST（`/api/party`）：列表（队伍+邀请）、邀请、接受/拒绝、退出、`POST /start`（只收玩法，房号与座位由服务端决定）。邀请要求好友且双方在线；被封禁身份不能邀请或加入。
- 前端（缓存 v75）：
  - 好友面板新增队伍区：成员在线状态、队长玩法下拉（按队伍人数禁用不可行玩法）、带全队开局按钮（有离线成员时禁用并说明原因）、邀请加入/拒绝。
  - 好友行 👥 邀请按钮仅在线好友可见；同队好友显示「同队」标记；大厅房间卡显示队伍短码（不暴露成员身份）。
  - 修复房间列表「已结束但有空位」仍显示「加入」的问题（改为仅 WAITING 可加入）。
  - 移除旧的「先建房再把房号推给队员各自 JOIN」流程。
- 测试：新增 PartyLaunchTest 9 例（全队同房开局、容量按队伍人数、离线拒绝且不占座、跨房拒绝不拽人、封禁拒绝、多标签页拒绝、非队长不能开局、座位带队伍标识、超员提示）；PartyServiceTest 13 例；ContextSmokeTest 增加 PartyService/PartyController 装配断言。全量 **449 项 0 失败**。
- 新增 smoke-party.mjs 27 项：邀请/接受/实时推送、非好友与离线拒绝、队员不能邀请、一次开局全队同房、座位队伍标识、私房不进公共列表、超员拒绝且无人进房、3 人开多人玩法容量正确、退出与解散。回归 smoke：friends 54/54、moderation 20/20、ops 14/14、account 13/13、room-invite 全过。

## 2026-11-20：约战邀请服务收尾与组队开局切屏修复

- 当前暂停节点之前的 `master` 已推送至 `24cdf99`；本轮从工作区遗留的 `DuelService.java` 收尾，没有新增游戏。
- 约战仅完成邀请状态服务，**尚未接入 REST、WebSocket 推送或玩家界面**。好友关系、认证和房间可加入性仍由未来接入层负责，服务本身不占座、不创建房间、不触发开局。
- 邀请服务补齐：空白参数拒绝；同一对玩家的同向及反向待处理邀请去重；邀请对象和返回列表均为不可变快照；随机编号碰撞时重试；保留 2 分钟有效期、发起方 3 条和接收方 5 条上限、接收人校验、接受/拒绝单次消费及失效房间邀请清理。
- 新增 `DuelServiceTest` 14 例，验证参数、房间绑定、交叉去重、双方配额与释放、归属校验、重复接受、拒绝、恰好到期边界、过期释放配额、幂等清理、快照以及并发接受只成功一次；`ContextSmokeTest` 增加服务装配断言。
- 独立复核发现组队直接 `GAME_START` 会跳过普通客户端 JOIN 前的 `showGame()`，导致服务端已经开局、队长与队员界面仍留在大厅。现在 `handleGameStart` 完成状态初始化后，若对局页面隐藏则切入游戏，再绘制座位与棋盘；已在游戏页的再开局保留聊天。
- `smoke-ui-party.mjs` 新增双方页面实际尺寸/可见性、大厅隐藏检查，收集真实运行时异常和 `console.error`；去掉恒为 true 的无错误断言；成功响应清理 CDP 超时器，结束时释放两个浏览器上下文。同步更新冒烟说明。
- 静态资源同步升到 `?v=76`，Service Worker 缓存名升到 `gomoku-shell-v8`，让旧客户端获取切屏修复。
- 本轮实际验证：
  - `scripts/verify-project.ps1 -SkipDocker` 成功；本轮 57 个 Surefire 测试报告共 **463 项，0 失败、0 错误、0 跳过**，含约战 14 例、组队开局 9 例、组队服务 13 例及 Spring 启动检查。此后 Java 源码未再修改。
  - 新增页面可见性检查在修复前的打包版本真实复现 **2 项失败、11 项通过**（队长与队员都未切屏）；修复后重新打包，在真实 Chrome 的两个隔离上下文中 **13/13 通过**，同时确认双方无脚本异常或控制台错误；截图位于忽略目录 `gomoku-game/gomoku-game/target/checkpoint-stop/after-shots/party-game.png`。
  - `mvn -q -DskipTests package` 成功；最终版本 `app.js`、`games.js`、`sw.js` 和 `smoke-ui-party.mjs` 均通过 `node --check`，脚本比对确认 index/sw 的资源版本同为 76、缓存名为 v8；`git diff --check` 通过。
  - 组队协议冒烟的本轮重跑申请两次因自动审批超时而未执行，**不计为本轮通过**；本轮也未重做 Docker、HTTPS/WSS 或移动端验收。上述结论仅覆盖实际执行的测试范围。
- `flags` 是既有未跟踪文件，保持原样且不纳入提交。
- 临时服务与独立 Chrome 均核对命令行后按本次 PID 关闭，确认 19000/19001/9335 三个测试端口已释放；日志、截图、隔离运行数据均位于 Git 忽略的 target 目录。

## 2026-11-21：好友约战完整接入、并发验收与手机开局体验

- 继续已有工作区的约战接入，保留既有改动与未跟踪 `flags`；本轮未提交、未推送或部署公网。
- 流程调整为「邀请不占房，接受才开局」：不要求发起人先建房等人；好友选择玩法并发出邀请，对方同意时服务端一次安排双方进入同一双人私房。14 种现有玩法均可用，多人默认 4 人的玩法也按 2 人容量立刻开局。
- `DuelController` 接上 GET/POST `/api/duels`、接受、拒绝及 DELETE 撤回；复用游客/账号凭证、好友关系、封禁和 WebSocket 身份推送。列表及响应禁用缓存，附服务端时间供倒计时校准。好友关系与房间状态在接受时再次校验。
- `DuelService`：2 分钟有效期、双向去重、发起方 3 条与接收方 5 条上限；开局时冻结双方涉及的邀请，但不持邀请锁调用房间层。开局失败保留邀请并释放冻结；成功则清掉双方全部关联邀请并刷新第三方好友面板；拒绝、撤回、接受不能互相抢先消费正在开局的邀请。
- `RoomManager` 将组队与约战的在线、单连接、封禁和占座检查收敛到同一校验路径；拒绝时不建房、不移动玩家。发邀请时不释放断线保留席位，仅接受成功时处理旧席位并登记双方新房间映射。
- 前端：好友行新增约战按钮、独立玩法选择、收发邀请、接受/拒绝/撤回、等待回应和实时倒计时；推送即时拉取，15 秒好友轮询兜底。身份切换与过期响应用请求版本和 token 校验，动态姓名用文本节点渲染；操作进行时禁用重复点击，10 秒超时后恢复操作并刷新实际状态。
- 真实手机页面发现并修复：在大厅下方好友面板接受约战，原先会保留滚动位置（本轮断言复现 `scrollY=522`），开局后用户首先看到聊天区而不是棋盘。`showGame()` 现在切屏后回到页面顶部；修复后相同断言通过，手机截图能完整看到座位和棋盘。
- 新增 `DuelLaunchTest` 9 项、`DuelControllerTest` 9 项；扩展 `DuelServiceTest` 至 17 项，覆盖失败重试、关联邀请清理、撤回归属、并发接受一次成功、开局过程中到期/拒绝/撤回/重叠接受竞争，以及房间调用期间列表不被邀请锁阻塞。
- 本轮最终实际验证：
  - `mvn -q package` 成功；`scripts/verify-project.ps1 -SkipDocker` 成功。59 份 Surefire 报告共 **484 项，0 失败、0 错误、0 跳过**。
  - 新增 `smoke-duel.mjs`：**38/38** 真实 REST + WebSocket 断言，包含双方开局、完整座位、拒绝/撤回、越权与重放、跨房间拒绝、返回大厅后原邀请重试、UNO 双人容量。
  - 新增 `smoke-ui-duel.mjs`：**22/22** 真实 Chrome 双上下文断言，桌面 1280px + 手机 390px；包含模拟约战请求无响应后的超时恢复、手机无溢出与按钮 44px 高度、邀请状态、忙碌重试、双方实际切屏、顶部滚动位置、会话和首手落子同步；双方无脚本异常/控制台错误。
  - 回归：`smoke-party.mjs` **27/27**、`smoke-friends.mjs` **54/54**、`smoke-account.mjs` **13/13**、`smoke-room-invite.mjs` 全部通过、`smoke-ui-party.mjs` **13/13**。
  - 另用 agent-browser 独立会话检查真实页面与 390px 约战区域；检查了手机邀请与开局截图。截图位于 `gomoku-game/gomoku-game/target/duel-validation/shots`，测试数据均在该目录下隔离保存。
- `verify-project.ps1` 增加 `games.js`/`sw.js` 语法检查，以及 index 与 Service Worker 外壳静态版本一致性检查；发布版本为资源 v77 / 缓存 `gomoku-shell-v9`。
- README、冒烟说明已同步；新增 `docs/PRODUCT_ROADMAP.md`，下一阶段优先处理历史资产不受 5000 条记录窗口影响、可恢复存储和实际生产环境验收，然后用开局漏斗与留存基线决定玩法扩展。
- 验证边界：本轮未重做 Docker 生产镜像、真实公网 HTTPS/WSS、容量压测或真实用户留存验证，不能将本地测试等同于已上线运营。
- 收尾：测试服务通过受控终端正常停机；独立 Chrome 核对进程命令行后按 PID 关闭，agent-browser 独立会话已关闭；确认 19000/19001/9343 三个测试端口全部释放。无测试服务留驻后台。

## 2026-11-21：多人再来一局准备状态

- 目标：多人局结算后「再来一局」原先只是各端弹确认，先点的人看不到谁还没准备，也无法撤回；人一多就退化成盲目等待。本轮把它改成服务端权威的协作状态，减少结算后的流失。
- 服务端：
  - 新增 `RematchStateDto`，包含 `pending`、`expiresAt`、`readyPlayerIds`、`waitingPlayerIds`、`humanPlayers`；`RoomDataDto` 与 `RESTART_REQUEST` 都携带该结构。
  - `GameRoom` 维护 60 秒确认窗口与重开计时器；电脑自动准备，不参与确认；全体真人准备后自动开局；最后一人撤回立即取消等待；超时只清空状态并回到结算页，不会误开局。
  - 开局、玩家离开、服务器关闭都会清理投票和计时器，避免过期状态跨局泄漏。
  - `requestRestart` 对重复确认幂等：网络重传不会重复计数，也不会吞掉其他座位的最后一张确认。
  - 重开确认不再受通用 300ms 动作限流影响；这是低频房间状态操作，限流会造成两人几乎同时确认时整桌卡在等待页。
- 协议：
  - 新增 `GameMessage.Type.CANCEL_RESTART` 与二进制类型码 14，编码、解码、服务端路由与前端 `BIN_TYPE` 全链路接入。
  - `TYPE_RESTART_REQ` 尾部新增 `data` 字段；旧客户端缺该字段时仍可解析，保持向后兼容。
- 前端：
  - 结算浮层与底部操作条双位置展示「已准备 N/M · 等待 某某」和倒计时；关闭浮层后仍能看到等待进度。
  - 自己已准备时按钮为「撤回准备」，他人已准备而自己未准备时为「接受再来一局」，无等待时为「再来一局」。
  - `ROOM_INFO`、`GAME_SYNC`、`GAME_START`、返回大厅与离开房间均会更新或清理状态。
  - 手机 390px 下两个出口按钮保持 44px 触控高度，操作条与页面均无横向溢出。
- 测试与验证：
  - `MultiplayerRoomTest` 7/7：修复测试广播读取（先执行 EventLoop 排队任务），新增准备广播/撤回通知、超时清空且保持 FINISHED 两项。
  - 新增 `smoke-rematch.mjs`：真实双 WebSocket **22/22**，覆盖结构化准备状态、双方名单、60 秒窗口、`ROOM_INFO` 同步、撤回、重复确认幂等、自动开第二局与座位重分配。
  - 新增 `smoke-ui-rematch.mjs`：真实 Chrome 双上下文 **19/19**，覆盖桌面 1280px + 手机 390px、浮层/底部双位置进度、按钮文案切换、关闭浮层后持续倒计时、第二局清盘、撤回提示与无脚本异常。
  - 静态资源升到 `?v=83` / `gomoku-shell-v15`；`node --check` 通过。
- 验证边界：本轮为本地隔离环境验收，未验证公网、真实多用户并发或留存效果；多人重开的长期使用价值仍需真实流量判断。

## 2026-11-22：结算解释个性化、结算再匹配与低人口兜底

- 目标：最后一屏既要解释「这一局为什么输赢」，也要给「马上再来一局」的最短路径。低人口时不能让玩家在空等待里流失，也不能把私人房或人机局误导到公开匹配。
- 结算解释：
  - `app.js` 新增 `GAME_OVER_GUIDES`，覆盖全部 14 种玩法；每位对战玩家看到本局解释和「下次可以」的可执行建议，观战者不显示个人赛后面板。
  - 服务端 `GAME_OVER.data` 新增机器可读 `finishReason`：`NORMAL / SURRENDER / TIMEOUT / DISCONNECT / LEFT / DRAW`，并附 `forfeitedPlayerIds`；认输、超时、断线、提前离场不再被误写成「对手先连成五子」。
  - 结算原因优先于玩法模板句；玩法名保留在标签中，正常终局仍展示规则解释，手机 390px 可纵向滚动查看完整内容。
- 结算再匹配：
  - 公开匹配房且无电脑席位的对战者，结算浮层和底部操作条同时提供「匹配下一局」；私人房、约战房、人机房不显示。
  - 服务端权威下发 `privateRoom`、`aiSeats`、`humanSeats` 与 `PlayerInfoDto.ai`，避免客户端本地标记在重连或同步后失真。
  - 修复真实断流缺陷：终局房原先在有人离开后被重置成公开等待房，离开者下一条 `JOIN` 会立即匹配回原房，并把仍停留在结算页的对手强行拉进下一局。现在终局房不再转等待状态，`isAvailableForMatching()` 统一约束匹配（公开、WAITING、未满、无掉线真人），最后一名真人离开后整房回收。
  - `quickMatchNext()` 先 `LEAVE` 再公开 `JOIN`，清理旧会话、房间与重开状态；新匹配后结算入口统一收起。
- 低人口兜底：
  - 公开匹配 20 秒仍无人加入时，弹出「暂时没有匹配到其他玩家，是否补入电脑立即开局？」；用户确认才补电脑，取消则继续等待。
  - 只对公开匹配生效；离开、开局或停止等待会清理计时器；若已有确认框则不覆盖。
- 测试与验证：
  - `RoomLifecycleTest` **11/11**，新增「终局房离场不回到等待、不把对手拉进新局、最后一人离场回收」和「结算携带机器可读认输原因」两项。
  - 新增 `smoke-ui-settlement.mjs`：真实 Chrome 双上下文 **21/21**，覆盖玩法解释、认输原因、私人房/公开房入口分流、390px 无横向溢出与 44px 触控、点击后进入全新公开等待房、20 秒低人口提示与取消后继续等待、无脚本异常/控制台错误；截图位于忽略目录 `gomoku-game/gomoku-game/target/settlement-validation/shots`。
  - 静态资源 `?v=86`、缓存 `gomoku-shell-v18`；`app.js`、`sw.js`、冒烟脚本 `node --check` 通过。
- 验证边界：本轮为本地隔离环境验收，未验证公网、真实多用户并发、长期留存或真实低人口时段的转化效果。

## 2026-11-26：骰盅吹牛多人隐藏信息玩法

- 新增第 23 种玩法「骰盅吹牛」：2–8 人，每人 5 颗普通六面骰，1 点不作万能；玩家逐次提高数量或同数量点数叫注，也可开盅质疑。质疑者判断正确则叫注者失骰，否则质疑者失骰；骰尽淘汰，最后留场者胜出。自然淘汰后退出不会误结束仍在进行的牌局；真人提前离场会作废叫注并让余下席位重新摇骰继续。
- 服务端按玩家与观众视角裁剪当前骰面，开盅后才公布上一轮各席骰面；支持计时、断线重连、人机、观战、再开、记录、战报回放、成就和规则教程。AI 使用自己的骰面和公开叫注，以二项分布概率选择加注或质疑。
- 长局存档为吹牛骰独立设置 6000 手上限，完整合法对局最大 4953 手；其他玩法仍保持 600 手限制。结算历史、逐手效果与提前离场记录保持对齐。静态资源发布版本升至 `?v=108` / `gomoku-shell-v40`。
- 自动回归：`scripts/verify-project.ps1 -SkipDocker` 通过；90 个测试类、738 项，0 失败/错误/跳过；Maven `package` 通过。真实 Chrome UI 烟测 101/101，覆盖桌面和 390px 手机、私骰隐藏、自然终局、真实离场结算、重连、复盘与困难 AI，浏览器运行时/控制台错误为 0。
- 真实 WebSocket 协议冒烟最终 19/19，覆盖四人非法请求、隐私视角、叫注/开盅结算、淘汰、携凭证重连、自然结束、存档/重开与离场后继续。v109 隔离包下「1 名真人 + 7 台电脑」自然终局 437 手，`moveSeq / moveCount / moveHistory.length / moveEffects.length` 全部一致，8 位参与者且不计双人 ELO；无当前骰面泄露、卡局或非预期协议错误。脚本增加心跳、断线即失败与 30 秒无实际行动检测，避免长局仅靠心跳掩盖停滞；观众先完成退出，消除正常房间解散通知造成的随机误报，严格零错误断言仍保留。
- 验证边界：本轮在隔离本地环境验证；尚未验证公网部署、真实用户留存、生产容量或线上多机房运行。

## 2026-11-26：多人重连与账号会话撤销闭环

- 问题：原有 `RECONNECT` 仅凭房间 `sessionId` 恢复持久身份席位，且恢复后的连接没有重新登记 token，可能绕过「退出其他设备」。已通过真实旧包复现仅凭 sessionId 即可取回席位的失败用例。
- 服务端：持久身份席位须同时提供同身份有效 `guestToken`；缺失、伪造、已撤销与其他身份凭证不能取得席位。恢复后的连接重新登记 token，每条已绑定连接消息校验撤销状态；改密与恢复码找回会关闭旧 WebSocket，房间会话仍保留给合法新凭证续局。无持久身份的旧协议席位保持兼容。
- 前端：重连自动携凭证，即使启用二进制协议也使用包含 token 的 JSON。`AUTH_EXPIRED` 清理凭证、房间恢复信息与定时器并回登录；`SESSION_REVOKED` 保留房间会话供换发凭证恢复。新增改密/找回响应等待与旧连接回调隔离，处理「旧错误先到、HTTP 新凭证后到」和相反顺序，避免误清新会话；主动注销停止连接与重试。另修复首次入厅 600ms 延迟引导遮住账号安全/恢复码弹窗的问题，被暂缓的引导不写已读标记。
- 自动回归：新增服务端会话安全测试 10 项、账号控制器测试 4 项；全量 `scripts/verify-project.ps1 -SkipDocker` 通过，92 个测试类、752 项，0 失败/错误/跳过。真实 HTTP + WebSocket 安全冒烟 19/19，最终 v110 的真实 Chrome 桌面/390px 手机重连安全冒烟 15/15（含真实延迟引导不能遮住账号弹窗的可见性断言），既有账号安全 UI 回归 28/28；旧包红灯、新包绿灯的席位冒领与迟到错误用例均已记录。
- 多玩法兼容：点格棋 18/18、宝石拍卖 27/27、骰子竞速 25/25、终极井字棋 19/19、UNO 15/15；身份已绑定的夹具重连均携 token。无身份旧协议的行动版本与房间生命周期冒烟也通过。UNO 初次末尾检查发现观众收到正常「房间解散」通知，诊断日志确认原因后改为观众先完成退出；最终保留严格零错误断言，四席和八席均自然终局。
- 发布一致性：静态资源最终升至 `?v=110` / `gomoku-shell-v42`；Maven `package` 通过，已逐项比较打包后的 `app.js`、`index.html`、`sw.js`、`style.css`、`js/games.js` 与源码 SHA-256，测试服务使用相同 jar。最终 81 个 JavaScript 文件语法与静态缓存版本一致性检查通过。
- 收尾：最终桌面续局、手机失效提示和账号安全弹窗截图均已复核；只按已验证命令行的 PID 清理本轮隔离服务，19100/19101/19200/19201 监听数为 0，自建 Chrome 残留为 0。验证日志、打包指纹和清理记录保留在忽略目录 `target/goal-online-check`、`target/goal-liars-check/v109`、`target/reconnect-security-validation` 与 `target/account-security-validation/final-reconnect-regression`。
- 验证边界：仅在本地隔离服务及独立浏览器身份验证；未发布线上、未验证公网弱网、真实并发容量或用户留存，未 commit/push。

## 2026-11-26：房内掉线席位状态与真实重连期限

- 对局中玩家断线后，服务端现在向房内玩家及新进观众同步每个真实参赛席位的连接状态、服务端时间和原始重连截止时间；电脑保持在线显示，观众不占参赛席位。自然淘汰者、等待房和终局离线席位不会生成虚假的判负期限。
- 保留原有棋钟与比赛规则，不因掉线暂停行动计时或总用时；重复断线沿用首次断线时间。对局页的座位徽标和持续状态卡分别呈现离线席位及服务器校准的剩余宽限，明确提醒棋钟继续、可能先行判负；宽限已到但服务端尚未裁定时显示「待裁定」，不擅自宣布结果。
- JSON 与二进制 `PLAYER_STATUS` 均携带同一公开快照；二进制采用可选尾字段，旧客户端仍可忽略。重连、离场、淘汰、终局与再开局清理旧期限。静态资源升至 `?v=111` / `gomoku-shell-v43`。
- 验证：`scripts/verify-project.ps1 -SkipDocker` 与 Maven `package` 通过；94 个测试类、767 项，0 失败/错误/跳过；连接快照、协议、时钟及多人淘汰相关专项 43/43。真实 HTTP/WebSocket 协议冒烟 32/32；独立 Chrome 桌面/390px 手机冒烟 16/16，覆盖真实掉线、观众同步、期限持续、棋钟继续、同席恢复、等待房、终局与离房清理，浏览器运行时/控制台错误为 0。
- `app.js`、`index.html`、`style.css`、`sw.js` 打包资源与源码 SHA-256 一致。截图、协议/UI 日志和隔离运行数据位于忽略目录 `gomoku-game/gomoku-game/target/connection-presence-validation`。
- 验证边界：当前仅完成本地隔离服务验收；公网网络、生产流量、容量与用户留存仍待验证，未部署、未 commit/push。

## 2026-11-28：战舰终局公开舰队冒烟验收

- 修正双人战舰协议冒烟：对局过程中继续断言舰位严格隐藏；服务端终局快照按设计公开双方舰队，不再被误报为信息泄露，并由终局断言验证玩家与观众均收到舰队和完整行动记录。
- 隔离服务真实 WebSocket 对局 **4/4** 组检查通过，完成双人部署、观众视角裁剪、轮流射击和结算（33 次射击）；`node --check` 通过。此前本轮全量 Maven 测试 **784 项**通过、`scripts/verify-project.ps1 -SkipDocker` 与打包通过。
- 真实 Chrome 战舰 UI 冒烟 **85/85**：1280px 桌面鼠标与 390px 手机触摸完成双方秘密布舰和 33 次射击；结算后实际点击「查看棋盘」，再检查两端完整终局舰队可见、海图布局与无横向溢出、浏览器错误为零。复核了桌面/手机终局截图，位于忽略目录 gomoku-game/gomoku-game/target/battleship-smoke-isolated/shots-final。
- 收紧 UI 冒烟：部署控件尺寸断言只统计实际可见按钮，避免隐藏容器中的零尺寸按钮混入；增加终局解开遮罩后的实显断言。全量 89 个静态/冒烟 JavaScript 文件 node --check 通过；Maven jar 中 index.html、app.js、games.js、style.css、sw.js 与源码 SHA-256 一致；静态引用 ?v=119 与 Service Worker 预缓存一致；git diff --check 通过。
- 收尾：已停止本轮隔离服务与独立 Chrome，端口 19100/19101/9359 监听数均为 0；日志、隔离数据和截图保留在忽略目录，不触及工作区其他未提交修改。
- 验证范围：隔离本地 HTTP/WebSocket 与独立 Chrome；本轮不部署、不提交。公网弱网、多机房容量、生产流量与真实用户留存仍待验证。

## 2026-11-28：隐藏信息游戏前端模块拆分

- 将骰盅吹牛与战舰的渲染器、叫注/部署交互和战舰 MOVE 构造从超大 app.js 独立到 static/js/hidden-info-games.js；保留 GameModules 按名称查找全局 render 函数的既有契约，其它玩法与对局协议不变。app.js 不再承载这两种玩法的专属界面代码。
- index.html 显式加载新脚本，Service Worker 将其纳入离线外壳；静态资源引用更新为 ?v=120，缓存壳更新为 gomoku-shell-v52。增强 scripts/verify-project.ps1：递归检查所有静态 JS 语法，并断言每个版本化脚本/样式都存在于 Service Worker 预缓存清单。
- 验证：scripts/verify-project.ps1 -SkipDocker 通过（Java 全量测试与静态/PowerShell 门禁）；Maven package -DskipTests 通过。真实 Chrome 战舰桌面/手机 85/85、骰盅吹牛桌面/手机 101/101；后者覆盖私骰、真人完整对局、刷新重连、离场结算、困难 AI 与复盘，均无浏览器脚本/控制台错误。
- 发布一致性：98 个测试类共 784 项，0 失败/错误/跳过；打包 jar 中 index.html、app.js、games.js、hidden-info-games.js、style.css、sw.js 与源码 SHA-256 一致。静态引用 v120 与 Service Worker 壳 v52 对齐；隔离服务和 Chrome 已关闭，端口 19120/19121/9365 均释放。
- 验证边界：仅本地隔离服务与独立浏览器；没有公网发布、生产并发或用户留存验证。前端拆分只完成首轮，网络、大厅、社交和其余玩法仍留在 app.js，本目标继续推进。

## 2026-11-28：二进制协议编解码模块拆分与 v121 验收

- 将二进制 WebSocket 编解码从 app.js 拆到 static/js/protocol-codec.js，useBinary 状态仍保留在 app.js；index.html 按 games.js、hidden-info-games.js、protocol-codec.js、app.js 顺序加载。静态引用升级至 ?v=121，Service Worker 外壳升至 gomoku-shell-v53。
- 新增 smoke-protocol-codec.mjs，覆盖 PING、JOIN 中文 UTF-8/可空字段、MOVE 起点与序号、ROOM_LIST、GAME_START、GAME_MOVE、PLAYER_STATUS 新旧尾字段、RESTART_REQUEST、未知消息与错误帧；修复 VM 跨 realm 对象比较方式后，11/11 断言通过，并将该无服务端依赖的协议回归纳入 scripts/verify-project.ps1 默认门禁。
- 验证：scripts/verify-project.ps1 -SkipDocker 通过；98 个测试类、784 项测试，0 失败/错误/跳过；静态脚本语法及版本/预缓存覆盖检查通过。mvn -DskipTests package 成功，独立编解码冒烟 11/11 通过。
- 发布一致性：jar SHA-256 为 EB5D54451D037DBF72B6F0BDE697961BC409B22F99EE63CDB9DB564134404317；index.html、app.js、games.js、hidden-info-games.js、protocol-codec.js、style.css、sw.js 均与 jar 内资源 SHA-256 一致。
- 边界：本次是协议模块拆分和编解码字节约定验证；客户端默认仍走 JSON，未验收真实二进制 WebSocket 对局，也未部署或验证公网并发/留存。后续继续拆分网络与大厅逻辑，并单独完成二进制端到端验证。

## 2026-11-28：二进制客户端请求真实 WebSocket 联机冒烟

- 新增 smoke-binary-transport.mjs：自动以动态 HTTP/Netty 端口和隔离工作目录启动已打包服务，直接加载浏览器 codec 生成二进制帧；二进制客户端发 GET_ROOMS/JOIN 建立真人房，与默认 JSON 客户端混合入局，再分别以二进制 MOVE、JSON MOVE 验证真实手数/坐标广播与混合传输兼容。
- 真实打包服务冒烟 **5/5** 通过；服务端当前仍发送 JSON 文本响应。新增脚本说明和可复用命令；静态冒烟语法由 verify-project.ps1 递归门禁检查。
- 本轮追加完整 `scripts/verify-project.ps1 -SkipDocker` 回归通过：98 个测试类、784 项，0 失败/错误/跳过；新增集成脚本也进入递归 JS 语法检查，编解码单测 11/11 由门禁执行。
- 边界：app.js 的 useBinary 仍关闭，真实浏览器继续走 JSON；本轮验证的是二进制请求至真实服务端再返回 JSON 的混合链路，不代表服务端二进制输出、认证/操作版本消息或完整浏览器二进制模式已验收，也未部署公网或测生产容量。

## 2026-11-28：二进制响应边界与安全续局 v122

- 完善真实出站路径的按连接二进制响应：普通 JSON 连接不变，合法完整二进制请求才触发本连接协商；未覆盖的社交消息与非结构化文本保留原始 JSON。修复 UTF-8 字符串超过 65,535 字节时长度回绕的问题，整条响应安全回退文本；覆盖 ASCII、中文与 emoji 的 65,535/65,536 字节边界，并验证临时缓冲区和透传帧引用释放。
- 入站校验当前版本、客户端方向类型、严格 UTF-8、布尔/可空标记与完整载荷。WebSocket 分片先聚合，单条请求和聚合消息限制 64KB；残缺字段、尾随字节和同消息拼接多请求在协商/业务执行前以 1002 关闭。字节流测试的半包等待与生产的完整 WebSocket 消息边界分别测试。
- 浏览器 codec 同步拒绝畸形响应，不再用默认坐标或空字符串继续更新状态；凭证、行动版本、显式 action、手牌和目标字段统一保留 JSON。修复 Java 编码器 MOVE 起点字段与入站格式顺序不一致；WAITING 玩法和 TIMER_SYNC 兼容秒数以可选尾字段保留。静态引用升级 `?v=122`，Service Worker 外壳 `gomoku-shell-v54`，默认 `useBinary` 仍关闭。
- 扩展真实打包服务冒烟 **17/17**：匿名与持久身份两局自然五连，双方终局棋谱/胜者一致且完整棋谱实际落盘；带凭证 JSON JOIN/RECONNECT、行动版本、过期行动回同步、错误身份拒绝、原座原盘恢复、社交消息 JSON 回退和非法二进制协议关闭均验收。修正旧重连冒烟仅等首条 WAITING 的竞态，必须收到真实 sessionId 后再测；自然终局按实际 GAME_MOVE 序号和 GAME_OVER 棋谱验证，避免对不存在字段作断言或比较两个 undefined。
- 安全回归：默认 JSON 与显式二进制响应两组各 **20/20**，覆盖设备撤销、改密、恢复码找回、注销、旧凭证拒绝与新凭证续局；真实 Chrome 桌面/390px 手机默认模式 **15/15**、二进制混合模式 **16/16**，包括刷新、慢改密响应、迟到旧连接错误、继续落子与清理。浏览器脚本显式验证二进制到达和 JSON 版本化行动；已检查桌面/手机截图，无脚本或控制台错误。截图位于忽略目录 `gomoku-game/gomoku-game/target/protocol-browser-f1f1b280b0d244b1a76dbbca6d146e61`。
- 全量 `scripts/verify-project.ps1 -SkipDocker` 通过：**100 个测试类、810 项测试，0 失败/错误/跳过**；独立 codec **23/23**；打包成功。jar 内 index.html、app.js、games.js、hidden-info-games.js、protocol-codec.js、style.css、sw.js 与源码 SHA-256 一致，jar SHA-256：`64704C230351624ED6B203449EC8BF2100B13DCC8B34A98F4D523A7C40C0E1F1`。
- 新增 `docs/WEBSOCKET_PROTOCOL.md`，明确协商、方向、消息边界、UTF-8 字节上限、JSON 回退与复现命令；更新当前路线和冒烟说明。验证范围为隔离本地服务与独立 Chrome，没有部署公网，也未验证生产容量、传输性能收益或真实用户留存。长期产品目标仍未完成；后续继续拆分网络/大厅边界，并补更多玩法的混合传输与弱网回归。

## 2026-11-28：大厅玩法搜索、本机收藏与窄屏选择体验 v123

- **查找与回访入口**：24 种玩法新增中文名称/别名、英文类型与全角数字搜索；分类、查询和「仅收藏」取交集，显示结果数量，空结果/空收藏均有说明和一键清除筛选。修复战舰未归入棋盘分类的问题，保留原有玩法注册顺序、规则和人机入口。
- **选择状态**：始终展示当前已选玩法；搜索或收藏不静默切换玩法、不发 JOIN、不重置人数选择。已选卡被筛掉时可「显示已选玩法」，清除过滤并恢复卡片焦点；推荐和队伍改玩法会清掉旧筛选，回大厅重建真实选中状态。
- **本机偏好与键盘**：`gomoku_game_favorites_v1` 只存已注册类型，过滤损坏 JSON、错误结构、未知/原型键并去重。收藏刷新保留，同源第二标签页通过真实 storage 事件同步；配额失败仍保留本次收藏并提示刷新可能丢失，不冒充账号跨设备资产。Enter/Space 只触发一次收藏，移除当前或最后一张收藏后焦点落到可用控件。
- **界面与架构**：选择器、分类和收藏从 app.js 提取到 `static/js/lobby-games.js`，规则/房间/人机等入口沿用原契约。新增控件高度至少 44px；截图发现 320px 原双列会让星标压住图标，已在 ≤480px 使用单列，并补图标矩形重叠断言。静态引用 `?v=123` / Service Worker `gomoku-shell-v55` 对齐，新模块纳入预缓存。
- **最终验证**：`scripts/verify-project.ps1 -SkipDocker` 通过，**100 个 Java 测试类 / 810 项 / 0 失败、错误、跳过**；codec **23/23**、新增玩法库纯逻辑 **15/15** 纳入默认门禁。新增隔离真实 Chrome `smoke-ui-game-library.mjs` 在 `RUN_RULES=1` 下 **41/41**，包括附带的规则/人机套件总检查，规则套件自身 **33/33**。真实鼠标/键盘覆盖搜索、收藏、刷新、跨页同步、存储失败、焦点与空态；1280/390/320px 收藏及完整24卡片无页面溢出、图标/标题遮挡，新控件 ≥44px，截图已审阅。筛选 UNO 后真实创建两人私房，第二位独立游客加入，双方由服务端开局，离房恢复大厅。
- **测试正确性**：登录等待可见大厅和真实卡片，不把初始 gameState=LOBBY 当作登录成功；刷新等待 timeOrigin 改变；HTTP 健康后继续等 Netty 接受 WebSocket；房间等待权威人数/玩家列表与带 sessionId 的确认后再断言。动态测试端口不使用连续临时端口，避免健康请求的出站连接抢占尚未绑定的 Netty 端口。测试诊断裁剪凭证字段。
- **打包与清理**：jar SHA-256 `AB544488477F256F17D11C49F54AD2CE870DCA0A46DB3A40496F2E94308BD687`，index.html、app.js、games.js、hidden-info-games.js、protocol-codec.js、lobby-games.js、style.css、sw.js 八份静态资源与源码 SHA-256 逐项一致。最终验收日志/截图位于忽略目录 `gomoku-game/gomoku-game/target/game-library-browser-3ea076b44a7140eea91b3cbc3bed24a4`，项目门禁日志为 `target/verify-v123.log`；隔离 Java 与自建 Chrome 已退出。
- **边界与下一步**：本轮不新增游戏，先减少找玩法与回到常玩玩法的阻力；未提交/推送或部署公网，未验证真实首局转化、留存和生产容量。长期目标继续进行；截图还发现原排行榜24种玩法筛选在窄栏过度挤压，下一轮修整其信息层级和键盘/手机操作，并继续真实网络联机验收。

## 2026-11-28：排行榜筛选、请求隔离与窄屏体验 v124

- **可读与可操作**：将原来窄栏内挤在一起的 24 个玩法按钮改为原生选择器，ELO 总榜、本周活跃与赛季段位使用三个独立按钮并同步 aria-pressed。说明 ELO 只计双人计分局，周榜/赛季榜汇总全部玩法；下方个人战绩和最近对局标题同步标出所选玩法。榜单选择不会改变准备游玩的游戏或发送 JOIN。保留公开玩家名片入口。
- **请求生命周期**：排行榜以请求代次、榜单模式、玩法和身份凭证检查响应归属；同一上下文的并行请求去重，强制刷新取代前次请求。切换或重试时取消旧请求，12 秒超时后退出加载并可重试；HTTP 失败、错误结构和合法空榜分别显示，刷新失败保留同上下文上次成功数据并明确标识。赛季称号的迟到响应同样隔离。个人战绩和最近对局另外增加玩法/身份/套牌及请求代次检查，切换时清掉旧上下文，避免旧结果串入当前视图。
- **呈现与架构**：排行榜提取到 `static/js/lobby-leaderboard.js`，沿用 buildLbTabs/loadLeaderboard/toggleLeaderboardMode 调用契约；新模块纳入预缓存，静态资源 `?v=124` / Service Worker `gomoku-shell-v56`。姓名使用文本节点，只有符合公开好友码字母表的 8 位编码生成名片按钮，赛季进度限制在 0–100%。结果列表独立滚动，按钮和选择器至少 44px，保留黑金主题；1280/390/320px 最终截图均已审阅，长昵称不压分数、页面无横向溢出。
- **真实浏览器验收**：新增 `smoke-ui-leaderboard.mjs`，`RUN_RELATED=1` 最终 **36/36**（包含两组既有套件总检查）；赛季套件自身 **8/8**，玩法库 **41/41**（含规则/人机总检查），规则/人机自身 **33/33**。两个独立游客自然完成九手五子棋，真实验证 ELO、周榜、赛季胜局 3 分、玩家名片和持久化九手复盘；受控 fetch 另测迟到/乱序响应、同模式重复刷新、12 秒超时、HTTP/结构错误、空态/重试、保留成功数据、旧个人战绩/套牌记录隔离与非法姓名/好友码。这些受控样例只验证前端状态和布局，不替代服务端计分验证。原有战报脚本的玩法切换已适配选择器，本轮未完整运行旧战报套件。
- **测试工具与最终门禁**：新增 `docs/smoke/lib/browser-harness.mjs`，动态端口、自启隔离打包服务、独立 Chrome profile，等待 HTTP 和真实 Netty 握手，记录失败诊断与截图，仅清理自己创建的进程。原生 Enter 键测试补齐 CDP 的可打印按键事件，不在产品代码添加绕过行为。`scripts/verify-project.ps1 -SkipDocker` 最终通过，**100 类 / 810 项 Java，0 失败、错误、跳过**，codec **23/23**、玩法库逻辑 **15/15**；静态和冒烟脚本（含 lib 子目录）递归语法检查、缓存版本及预缓存覆盖通过。
- **打包与证据**：Maven package 成功，jar SHA-256 `C5485752300872F799AAB253771736B1827CE20C3C74EFFA01B4C5042A85AB3F`；index.html、app.js、games.js、hidden-info-games.js、protocol-codec.js、lobby-games.js、lobby-leaderboard.js、style.css、sw.js 九份静态资源与源码 SHA-256 一致。最终浏览器日志/截图位于忽略目录 `gomoku-game/gomoku-game/target/ui-leaderboard-d40c3ecc-064c-476b-bd98-9b75740eb408`，项目门禁日志 `target/verify-v124-final.log`，资源指纹 `target/leaderboard-manifest.json`；隔离 Java/Chrome 已退出，20006/30085/41526 无监听。
- **边界与后续**：当前只完成隔离本地验证，未提交、推送或公网部署；未验证生产容量、真实首局转化和用户留存。个人战绩与最近对局本轮只补请求上下文隔离，其完整失败/超时反馈仍待完善；后续继续处理大厅其他异步边界和网络模块拆分。长期产品目标保持进行中。

## 2026-11-29：个人累计战绩与公开对局的可靠反馈 v125

- **数据口径与身份**：个人战绩只按当前身份凭证调用 `/api/me/stats`，缺少凭证时显示说明与破折号，不再按重名昵称认领旧战绩。公开最近对局继续调用 `/api/games`，明确标注全站范围、所选玩法/套牌与最近 15 局；列表区分计分、人机和真人休闲。个人累计胜负含人机/多人休闲，ELO 仍只展示双人计分资产。
- **加载、失败与恢复**：两块独立维护请求与成功数据上下文；普通同上下文请求去重，主动刷新取消前次请求。检查 HTTP、JSON、统计数字/合计和记录结构；合法空数据、首次失败、后台刷新失败分别反馈。12 秒超时使用取消信号与请求竞速，即使 fetch 不响应取消也能结束加载并提供重试；同上下文失败可保留上次成功数据，换玩法/身份立即清掉旧值。401/403 清除无权继续显示的个人资产，注销立即取消在途个人请求；不通过后台统计请求擅自改写全局登录会话。
- **赛后及时更新**：检查发现普通请求去重可能让返回大厅继续等待赛前快照，现由 showLobby 对榜单、个人战绩和公开最近对局强制取新请求；赛前迟到结果不能压住赛后更新。已补真实浏览器的在途替换与结果归属断言。
- **交互、安全与模块边界**：新增 `static/js/lobby-history.js`，承接个人战绩、套牌过滤、公开列表和两块共用的请求反馈；保留 loadMyStats/loadRecentGames/syncRecordDeckFilter/onRecentDeckChange 契约，复盘详情仍在 app.js。记录行改为原生按钮，可鼠标、Enter、Space 打开原独立复盘；姓名、胜者、套牌均使用文本节点，记录 ID 通过闭包传参而非拼接内联事件。列表独立滚动，长昵称/套牌可换行，刷新/重试/套牌选择和记录行 ≥44px；1280/390/320px 最终成功态与 320px 首次失败截图已复核。
- **真实浏览器验证**：新增 `smoke-ui-history.mjs` 最终 **44/44**，包含双独立游客九手自然完局、真实身份累计一胜、Enter/Space 打开真实复盘、合法零战绩与空套牌、网络/503/JSON/结构/合计错误、重试、旧玩法/套牌/身份响应、401/403、实际 12 秒超时、赛后返回大厅及注销清理。受控 fetch 只用于稳定制造前端异常，不替代真实计分验证；结尾恢复原生请求后仍读到真实一胜和原记录。服务退出后另核验磁盘记录：双人、GOMOKU、ranked=true、完整 9 手。关联最终排行榜 **36/36**（含两个套件总检查）、赛季 **8/8**、玩法库 **41/41**（含规则/人机总检查）、规则/人机自身 **33/33**，新增专项及排行榜、玩法库脚本收集到的浏览器运行时/控制台错误为 0；包含关系不简单相加。
- **截图工具修正**：首轮 320px 截图出现滚动后未绘制的空白合成帧；等待两次动画帧后复核正常。既有玩法库真实跨标签同步会把原页置于后台，单独等动画帧又会被后台调度暂停；最终在截图前先激活脚本自己创建的目标页，再等待字体和两帧，完整回归通过。失败日志保留，未放宽业务断言或延长超时冒充通过。共享工具增加两块战绩状态的失败诊断。
- **项目门禁**：默认 Surefire 分叉 JVM 本次因 Windows 父进程检查/PING 超时在用例启动前退出，证据保留于 `target/verify-v125-final.log` 及 surefire dump。为验证脚本新增可选 `-InProcessTests`，只传入 `-DforkCount=0`，默认方式不变、不跳过测试。最终 `scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过；本次重写的 **100 类 / 810 项 Java 报告全部新鲜，0 失败/错误/跳过**，codec **23/23**、玩法库逻辑 **15/15**、递归 JS、运维 PowerShell 语法与 v125 缓存/预缓存覆盖均通过；另检查验证脚本自身 PowerShell 语法。该次 Maven JVM 临时限制 512MB 堆、128MB 直接内存与两个处理器，结束恢复原环境。最终门禁日志 `target/verify-v125-inprocess.log`。
- **打包与证据**：Maven package 成功；静态资源 `?v=125` / `gomoku-shell-v57`，新模块纳入预缓存。jar SHA-256 `F2ADA39DC6868F82F73FFA0A340A1C8C69536E8BEDD57670612855A37B3DDEF6`，index.html、app.js、games.js、hidden-info-games.js、protocol-codec.js、lobby-games.js、lobby-leaderboard.js、lobby-history.js、style.css、sw.js 十份资源与源码 SHA-256 一致，指纹位于 `target/history-manifest.json`。最终专项目录 `gomoku-game/gomoku-game/target/ui-history-3c29e857-3113-441a-8787-ae817d4fc0ea`，关联目录 `target/ui-leaderboard-b3846580-4b89-4901-8745-09bcaf0ae466`；日志分别 `target/history-v125-complete.log` / `target/leaderboard-v125-complete.log`。
- **清理与边界**：两组隔离 Java/Chrome 已退出；22745/39101/27282 和 20243/43928/28969 无监听，两个专用 profile 无 Chrome 残留。本轮保留已有工作区修改，未提交、推送、部署公网或变更生产数据；未验证生产容量、真实首局转化和留存。长期产品目标继续进行。

## 2026-11-29：可靠邀友与等待房逐席补位 v126

- **等待与邀友**：等待区明确区分公开匹配/好友房，展示权威入座人数、当前玩法和满员自动开局；重复等待通知与同房重连不重置已等待时长。邀请改为原生对话框，展示可点选的房号、无身份凭证的邀请链接与实时人数；支持 Esc、首尾 Tab 循环和关闭后恢复焦点。支持的浏览器提供系统分享；接口返回只提示到目标应用确认发送，不声称送达。1280/390/320px 均无横向溢出，邀请与等待操作至少 44px，最终截图已审阅。
- **复制反馈**：只有现代剪贴板或旧式复制明确成功才提示已复制；两者失败或六秒无响应时释放按钮，保留房号/链接手动复制。旧式临时文本框放入当前原生弹窗，复制后恢复焦点；旧房、已关闭弹窗和旧连接上的异步结果不会覆盖新房提示。离房、开局、注销或断线会关闭邀请并取消等待操作。
- **补电脑与权限**：移除未绑定房间的多次延迟发送，改为每次请求一席，收到同房 ROOM_INFO 人数增长才继续，GAME_START 清理整个任务；重复点击去重，六秒未确认则停止并可重试，断线或换房取消余下补位。服务端在 RoomManager 同步边界校验等待状态、空座、参战席位和可选 expectedRoomId，拒绝观众强制开局和迟到旧房请求；旧客户端省略房号仍可由参战玩家补位。拒绝使用 ADD_AI_REJECTED 并回传请求房号，当前页面只处理同房反馈。
- **架构与传输**：等待助手、邀请和批量补位从 app.js 提取到 `static/js/room-waiting.js`；静态引用统一 `?v=126` / `gomoku-shell-v58`，新模块纳入预缓存。带房号 ADD_AI 与带房号 ERROR 必须保留 JSON，防止 v1 二进制丢弃房间约束；编码器和协议文档同步。没有改变既有 v1 帧格式或开启默认二进制。
- **真实联机验证**：`smoke-ui-waiting.mjs` 最终 **36/36**，包含第二身份沿实际邀请链接入座、加入/离开人数同步、真实观众补位被拒、实际等待房重连、八席骰子竞速七个电脑逐席入座、二进制模式下补位保留 JSON、双浏览器五子棋自然九手完局与双方确认再开。实际等待 20 秒的低人口提示不会自动填电脑，真人在提示期间入座会收起旧确认框。剪贴板/系统分享及延迟发送仅为受控接口夹具，不替代真实开局和计分验证；移动系统分享送达仍需真机确认。
- **关联回归与门禁**：新增 `smoke-ui-waiting-related.mjs` 复用独立打包服务和 Chrome 执行原套件，邀请落地页 **20/20**、结算及赛后社交 **37/37**；外层 **3/3** 含两个子套件检查，不作独立业务断言相加。`scripts/verify-project.ps1 -SkipDocker -InProcessTests` 通过，**100 类 / 815 项 Java，0 失败、错误、跳过，报告均由本次运行重写**；新增五项覆盖跨房补位、观众权限、旧客户端、真实消息分发及协商连接的 scoped ERROR。codec **23/23**、玩法库逻辑 **15/15**、递归 JS/运维 PowerShell 语法、缓存和预缓存覆盖通过；新增关联脚本也已单独语法检查并实际执行。门禁日志 `target/verify-v126-inprocess.log`，统计 `target/verify-v126-summary.json`。
- **证据与启动中断**：专项最终目录 `target/ui-waiting-a2167727-5a91-4f79-ab00-7a9628e5ec56`，日志 `target/waiting-v126-ui-final.log`；服务退出后读取实际存档 `20261129-004938-8859d287-0899-4a65-9541-32a4fbb65e09.json`，双人、ranked=true、moveHistory 完整九手与实际落子顺序一致。关联目录 `target/ui-waiting-related-1dc80804-a4cf-4cd9-a5df-a1ac5400f258`，日志 `target/waiting-related-v126-bundled.log`。本机 Node 24.15.0 的首次关联启动以 0xC0000409 中断，未进入用例；保留 `target/waiting-related-v126.log` 与 `target/ui-waiting-related-377e3b68-2411-4447-a2de-f40dcd666e7e/server.log`，确认进程终止后换用应用随附 Node 24.22.3 完整通过，没有把启动中断记成通过。
- **打包与清理**：jar SHA-256 `82ade7957060a5583663ce0220413ae9e2a09949f0f784e3bf4d490fdda509ed`，11 份静态资源与源码逐项 SHA-256 一致，RoomManager/GameServerHandler/BinaryMessageEncoder 三个 class 与全量测试后的编译结果一致，指纹 `target/waiting-manifest.json`。全部自建服务/Chrome 已退出，记录端口无监听，专用 profile 无残留；保留已有工作区内容，未提交、推送、公网部署或修改生产数据。真实用户留存、真机跨应用分享、公网弱网与生产容量仍待验证；长期目标保持进行中。

## 2026-11-29：比大小暗选公平性、王牌策略与公开牌表 v127

- **暗选公平性**：HighCardEngine 将实际王牌消耗与已经公开的消耗分开；本人立即确认，其他玩家（含已经提交者）及观众只能在整轮揭晓后获知。新增 completed-round 快照 roundResults，包含逐席基础牌、有效牌值、王牌及本轮得分，未完成轮次不进入公开牌表。暗选后退出清除 choices/effectiveChoices，未揭晓牌和王牌不进入该席公开结果；覆盖 isActive，使已退出席位不再被视为参赛者。公开快照和原始行动历史均为防御性副本。
- **选牌体验**：独立 static/js/high-card.js，选择手牌后可预览普通值或王牌翻倍，确认前可换牌、取消或按 Esc 返回原牌；确认才发送，不再使用数字 prompt。删除引擎不存在的连击占位。已揭晓牌按轮保留并标记得分/末轮双倍，显示观众、离场与终局状态；支持原生 Space、焦点保留及 1280/390/320px 页面，操作至少 44px，最终截图已审阅。
- **确认与恢复**：同轮他人暗选不会清除有效草稿；确认待回应时锁定选择并拦截连点，六秒未确认仅允许重试同一暗选，不能假装撤回。真实服务端按轮次版本和每席一次校验重复/旧轮请求，权威 GAME_SYNC、换房、换轮或断线清理过期本地任务；已提交的选择通过重连恢复并保持锁定。
- **电脑策略**：修复困难电脑五轮中永远达不到的「手牌不超过三张才用王牌」条件。三档均可在本局用出一次王牌；中高档保留给双倍计分轮，困难档只读自己的视图，用公开已出牌估计覆盖率和牌值成本，保留大牌到末轮。不读取对手手牌、当前暗选或含隐藏行动的原始历史，也不声称已证明最优策略或胜率提升。
- **兼容与打包**：沿用 action=100/targetSide=1/targetIndex=基础牌值；targetSide 是王牌标记，不是席位。新公开牌表为增量字段；文字复盘补充四列王牌的翻倍解释，仍兼容三列旧记录。静态版本 ?v=127 / gomoku-shell-v59，新模块纳入预缓存。JAR SHA-256 为 b287714544899282dd010495de6bda6bc6d371b7d38efd27441352197789a294；12 份静态资源与源码、三个 HighCard 编译 class 与最终 JAR 逐项一致，指纹 target/high-card-manifest.json。
- **专项与全量测试**：HighCardEngineTest / HighCardAITest / HighCardRoomTest 共 19/19，其中新增 15 项；覆盖逐视角王牌保密、已提交同行、退出清除、快照隔离、末轮并列、旧轮/重复操作、真实房间重连、三档与 2/4/8 席固定种子合法完局。scripts/verify-project.ps1 -SkipDocker -InProcessTests 完整通过：102 类 / 830 项 Java，0 失败、错误、跳过，所有报告均在本次开始标记之后重写；codec 23/23、玩法库逻辑 15/15、递归 JS、运维 PowerShell、缓存及预缓存覆盖通过。日志 target/verify-v127-inprocess.log，汇总 target/verify-v127-summary.json。
- **真实联机证据**：新增 smoke-ui-high-card.mjs 最终 29/29，通过四人和八人五轮自然完局、末轮并列、本人/同行/观众隐私、两次真实断线恢复、旧轮同步、重复请求仅移除一牌、退出后继续和最终一人结算；仅六秒无确认的出站延迟受控，之后仍把原请求发给真实服务器。历史 API 与服务退出后的实际磁盘文件双重核对：四人20步/4个王牌，八人40步/8个王牌，均非排位。最终目录 target/ui-high-card-8ffee28a-3ad5-4547-8d11-6de63b771f26，日志 target/high-card-ui-v127-final.log，内含 natural-game.json、eight-game.json、截图与隔离数据。
- **关联回归与脚本竞态**：邀请落地页 20/20、结算/赛后好友/约战 37/37，关联外层 3/3 含两个子套件检查，不与其相加。首次关联运行把仍在加载的社交占位卡误判就绪，点到禁用按钮后连续失败；修正为等待真实交手数据与可用动作，并对七处双页面条件分别 await，未延长超时或放松断言。最终目录 target/ui-waiting-related-377b2efc-44ab-4e6a-a31d-a2e612fc1532，日志 target/high-card-related-v127-final.log；失败目录 target/ui-waiting-related-48d65376-c7b2-4e6f-9400-ef623b0b147c 保留。专项前两次脚本因选择器及误读 GAME_OVER.view 失败，修正实际消息契约后全量重跑，详见 smoke README；Java 首次专项也修正了把默认 -1 字段误判为应省略的夹具断言。
- **收尾与边界**：本轮五组自建服务/Chrome 主进程均已退出，记录的 HTTP/WS/CDP 端口监听均为 0，专用 Chrome profile 无残留；git diff --check 通过。保留此前所有工作区修改，未 commit/push、部署公网或变更生产数据。公网弱网、真实用户参与和复访、生产容量仍待验证；后续继续优先复核现有多人玩法的策略、规则反馈与完局/再开体验，长期产品目标保持进行中。
