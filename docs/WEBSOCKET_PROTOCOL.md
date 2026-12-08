# WebSocket 传输边界

更新日期：2026-12-08。浏览器默认仍使用 JSON（`app.js` 的 `useBinary = false`）。二进制 v1 是按连接协商的可选传输，不能代替身份认证或行动版本校验。

## 房间复盘消费契约（v172，无协议字段变更）

- `GAME_OVER.data.moveHistory` 明确为数组，首次行动前结束为 `[]`；该消息没有 `moveCount`，客户端不能要求额外零值计数才接受空棋谱。每次终局均替换旧复盘数据，缺失或损坏棋谱使入口不可用。`moveEffects` 按行动顺序应用；旧消息缺失或逐手null效果兼容空效果。
- `initialBoard` 是随机开局的重建起点，每次跳转深拷贝使用。Flight history使用`side/piece/from/to`语义，不能按落子坐标校验；Reversi效果`[-1,side,0]`表示自动PASS，不写盘面也不新增历史帧。GO9提子效果`[row,col,0]`在实盘与两种复盘都必须应用，显式PASS是独立历史行动。
- 回放不读取终局实时`view`来绘制历史帧，只从公开终局玩家资格提取点格棋与飞行棋离场席，并仅用于末帧。START、SYNC和离房丢弃旧回放与定时器；FINISHED同步里的缓存`gameOver`重新装载终局棋谱。
- 飞行棋普通行动的原始`moveEffects[i]`是逐枚全量位置：先清格，再写`[row,col,side*10+pieceIndex]`；同坐标的不同棋子ID必须保留，不能先折叠成单值棋盘。房内及存档回放从最近完整快照重建；完整须包含全部参赛席各4个唯一ID，位置是各自基地、外圈1–56或中心57。缺失、部分或损坏快照回退逐手`[side,pieceIndex,from,to,dice,finished,kickedSide]`：`to`已包含跳格，落在外圈时撞回该格全部敌子，到57允许叠子；PASS`[side,-1,-1,-1,dice,0,0]`不改变位置。
- 离场重置不新增历史行动，后续完整快照可反映重置结果，但历史无法提供精确离场时点；禁止从终局view倒推此前位置或离场。600手以上未保存完整history/effects的记录继续提示不可回放。

## 复盘控件生命周期（v172，前端交互契约）

- 房内复盘和公开存档复盘的手动上一步、下一步、Home/End、方向键及滑杆定位都必须先停止自动播放，并保持用户选中的历史帧。播放到最后一帧后立即停止并恢复为可播放状态；从最后一帧再次播放从第 0 帧开始。
- 关闭复盘、切换记录、收到新局 START/SYNC 或重开时必须使旧播放定时器失效。旧回调不得绘制新记录、改变新局的帧号或重新启动播放。
- 控件应提供稳定的无障碍名称；滑杆保留原生 range 的键盘语义，并提供足够的触控命中区。上述行为不增加 WebSocket 字段，也不改变 moveHistory、moveEffects 或终局视图授权。

## 连接和协商

- JSON 文本请求和二进制请求共用 Netty WebSocket 入口，本地支持 `/`，代理路径由 `netty.ws-path` 配置。
- 新连接的服务端响应默认为 JSON。只有完整、合法、版本正确且属于客户端方向的二进制请求，才能把该连接标记为二进制响应模式。
- 切换只影响当前连接。重连会创建新连接，须重新协商；其他 JSON 客户端不受影响。
- 已协商连接仍接受 JSON 请求，且可以收到二进制和 JSON 两种响应。不能把后续每一条消息都假定为相同帧类型。

## 消息边界与格式

一条完整的 WebSocket 消息只包含一条业务请求。WebSocket 协议分片先聚合，再交给业务路由；入站单帧及聚合后的整条消息均限制为 65,536 字节。不同 WebSocket 消息之间不拼接残缺业务载荷，也不支持在一条消息中拼接多个业务请求。

二进制头部固定为四字节，大端字节序：`MAGIC(2) + VERSION(1) + TYPE(1)`。当前魔数 `0xCAFE`、版本 `1`，类型码见 `GameProtocol.java`，不能使用枚举序号。

- 字符串：两字节无符号 UTF-8 **字节数**，随后为原始 UTF-8 字节；长度上限 65,535，不能按 Java/JavaScript 字符数计算。
- 可空字符串：先写 `0`（空）或 `1`（有值），有值时再写字符串。其他标记值无效。
- 整数：四字节有符号大端整数；布尔标记只接受 `0` 或 `1`。
- `MOVE`：`row(1), col(1), [0x80, fromRow(1), fromCol(1)], moveSeq(4)`；起点标记在序号之前。
- 为兼容旧帧，`JOIN` 和 `ADD_AI` 的已定义扩展字段允许省略尾部。客户端响应解析允许省略的尾字段包括 `GAME_START.sessionId`、`WAITING.gameType`、`TIMER_SYNC.timeLeft/totalTimeLeft`、`PLAYER_STATUS.data`、`RESTART_REQUEST.playerId/data` 和 `ERROR.data`。

错误魔数、未知版本、服务端方向类型、非法 UTF-8、非法可空标记、残缺必需字段或多余尾字节都不能执行请求或触发协商；服务端以 WebSocket `1002` 关闭连接。浏览器遇到非法二进制响应时返回解析失败，不构造缺省坐标或空字符串继续更新盘面。

## 必须保留 JSON 的消息

v1 的紧凑请求字段不能表达全部玩法和账号数据。以下请求继续走 JSON：

- 携带 `guestToken` 的 `JOIN`、`RECONNECT` 和大厅身份绑定。
- 带 `actionVersion` 的行动；服务端继续依据真实局面版本拒绝过期操作。
- 带 `roomId` 的 `ADD_AI`：房号将补位请求约束在原等待房间，v1 没有此字段，不得为了紧凑编码丢弃它。旧客户端不带房号仍可由等待中的参战席位添加电脑；观众不可补位。
- 显式 `action`、手牌下标 `handIndices`、目标方 `targetSide`、目标下标 `targetIndex` 或 `END_TURN`。
- v1 未定义的消息和编码后超过请求总长度限制的消息。

服务端将支持的响应编码为二进制；`FRIEND_EVENT`、`DIRECT_MSG` 等未定义的社交响应保留 JSON。响应中的任意字符串超过 v1 字节上限时，整条响应回退为原有 JSON 文本，不能截断字段或悄悄丢弃状态。失败时释放已经分配的临时二进制缓冲区，文本透传保留正确的引用计数。

带 `roomId` 的 `ERROR` 同样保留 JSON，确保迟到的旧房错误不会污染新房反馈。补位拒绝使用 `data=ADD_AI_REJECTED` 并回传请求房号；客户端只终止对应房间的待确认补位，不据此跳回大厅。补位成功仍以权威 `ROOM_INFO` 座位增长或 `GAME_START` 确认，浏览器每次只请求一席，六秒未确认则停止并允许玩家检查后重试。

## 状态刷新与行动计数（v163）

- `GAME_MOVE.data.moveCount` 为引擎的权威战报手数，使用与 `GAME_SYNC.data.moveCount` 相同的 `getMoveCount()` 来源；顶层 `moveSeq` 保留行动协议序号。HTML 玩法分别读取两个非负安全整数，均接受 0，不以收到消息的次数推算手数。缺少或无效的 `moveCount` 沿用旧客户端自增逻辑；缺少或无效的 `moveSeq` 保留本地序号。
- 炸弹猫认输或离开会淘汰对应席位，不追加抽牌/出牌历史，手数与序号均可保持不变。最后一席对手退出时，服务端先按本人或观众视角发送最终 `GAME_MOVE`，再发送 `GAME_OVER`；显式离开者已移出广播组，不再接收这两条消息。
- 最终视图仍按原有私牌边界裁剪：`hand` 只给对应本人，观众不获得手牌；不将某一玩家的完整视图放入公共结算。退出仅记录“退出本局”；只有实际抽到炸弹且无拆弹器时才显示“没有拆弹器，出局”。

该契约由2–8人正常发牌Java用例、全部13种HTML玩法的真实handler回归及最终163/v95包的5桌WebSocket/2组Chrome验证；存档重启后仍保持手数、胜负和统计一致。HighCard正常提交的历史与序号当前同时增长；测试中的独立字段值用于健壮性检查，不能当作该玩法的真实反例。最终证据索引为 gomoku-game/gomoku-game/target/v163-final-verification.json。

## 结算原因与点格棋最终视图（v164）

- 结束原因由服务端处理入口提供稳定枚举，不得从玩家昵称或可变消息文案解析。显式 `LEAVE` 记录 `LEFT`，认输记录 `SURRENDER`，正常计时及断线宽限结束均沿用 `TIMEOUT` 分类；对局提示仍可包含玩家昵称。
- 点格棋 `GAME_OVER.data.view` 携带终局的公开棋盘状态，包括 `over`、分数和 `players[].active`。正常 `GAME_MOVE` / `GAME_SYNC` 仍走原状态链路；客户端处理结算时先应用公开终局视图再绘制，退出直接造成终局也不会额外伪造一次移动。
- Java 房间退出/重连回归和桌面/390px 两页面浏览器冒烟验证终局活跃席位；点格棋是公开棋盘，不扩大海战、21点等隐藏信息玩法的视图授权范围。

## 斗地主建议与公开信息边界（v155）

- `view.players[].handCount` 为所有视角可见的余牌数；`hand` 仍只给本人。电脑仅读取自身手牌和公开状态，防守策略通过只读计数接口取余牌数，不读取其他座位的私牌，也不构造本人视图来反调提示。
- `view.hintIndices` 只为当前待行动的本人提供建议下标；新增布尔 `view.hintPass`，在未结束、非叫分、桌面非空且建议下标为空时为 true。其他玩家、观战者、叫分阶段和终局始终为 false。空下标既可能表示无法压牌，也可能表示策略建议让牌。
- 中高档农民通常让队友保留牌权；地主紧接行动且公开余牌数等于桌面张数时，尝试以较大合法同型牌防守。自己能一手走完仍最优先。此策略不能识别全部跨牌型炸弹/火箭威胁，也不保证阻止地主出完。简单档保持既有决策。
- 浏览器仅把严格布尔 true 显示为“建议不出”，不自动提交；玩家仍可自行选合法牌。过牌继续使用既有 JSON `MOVE.action=100`，出牌仍提交当前手牌下标，服务端校验座位、回合、版本和牌型。缺少 `hintPass` 的旧服务保持原有选牌说明。

## 比大小的暗选与公开边界（v127）

- 普通暗选使用 MOVE.action=1..10。王牌沿用 MOVE.action=100、targetSide=1、targetIndex=手牌值（1..10）；这里 targetSide=1 是王牌编码标记，不是席位号。所有行动带当前 actionVersion，并保留 JSON。
- 同时行动的 actionVersion 绑定房间、当前局及整轮；同轮他人提交不使本人的操作过期。每席每轮仅接受一次暗选，旧轮或重复请求不会再次消耗牌；带版本的无效操作返回 GAME_SYNC 权威快照。
- 每人的 hand、choice、aceChoice 只发送给本人。aceAvailable 对本人立即反映消耗；对其他玩家及观众，只反映已经整轮揭晓的王牌消耗，不能提前暴露当前暗选。
- view.roundResults 只在整轮结束时新增。每项含 round、points 和 players；各席含 side、active、card、effectiveCard、ace、points。前四轮 points=1，第五轮=2，并列最大均得分；未揭晓的本轮不出现在该列表。返回快照与引擎内部状态隔离。
- 玩家暗选后退出，本轮该席 card/effectiveCard=-1、ace=false、points=0，不公开其未揭晓牌；其此前已经揭晓的轮次记录保留。只剩一位时直接结算，不凭空生成未完成轮次的揭晓记录。
- 既有终局 moveHistory 保持兼容：出牌为 [side,card,round,aceFlag]，退出为 [side,-1,round]。文字复盘同时支持旧三列普通出牌和四列王牌记录；原始行动历史只用于终局存档，不能作为进行中公开牌表或 AI 的输入。
- 浏览器草稿只保存在本地，确认才发送；六秒未确认时锁定原暗选，仅可重试同一请求。房间、席位、轮次、版本、连接或权威同步变化会取消过期草稿/待确认状态，最终始终以服务端视图为准。

## 21 点的合法动作、暗牌与结算（v128）

- 玩家依次使用带当前 actionVersion 的 MOVE.action=0 要牌、MOVE.action=1 停牌；旧客户端 END_TURN 仍可停牌。版本绑定房间、局次与当前 moveSeq，旧版本或重复请求不会再发一张牌；带版本的无效操作返回 GAME_SYNC 权威快照。
- view.canHit / canStand 按观看席位计算，仅当前可行动席为 true；观众、其他席、已停牌席及终局均为 false。players 保留公开手牌与 total，新增 soft（仍有 A 算 11）、lowTotal（所有 A 算 1 时的点数）、left 和 active。自然停牌仍参与对庄家结算；爆牌或离场不再活跃。
- 终局前庄家第二张牌仅含 hidden=true 与 label="?"，没有 rank、suit 或点数；dealerTotal / dealerSoft 不公开，dealerBlackjack 固定为 false，不得据此窥探暗牌。全桌行动完成后才公开完整庄家牌与这些字段。
- 起手两张 21 点为天然黑杰克，优先于三张及以上的普通 21 点；双方都是天然才平局。其他普通同点平局，爆牌或离场判负；庄家软 17 也停牌。所有返回的每席 result（1/0/-1）、winningSides、drawingSides、日志、内存胜负与历史记录使用相同判定。无人赢庄家不代表所有人平局，混合平/负分别记账；21 点仍为非排位。
- 已停牌或天然黑杰克玩家仍可离场，本席判负，其余人继续；已爆牌席离开不会再次追加退出动作。非当前席离场不重置当前席步时。退出历史/效果为 [side,-1,0,0,total]，要牌与停牌沿用原有五列结构；快照返回防御性拷贝。
- GAME_OVER.data.view 新增 21 点最终公开视图，普通终局、末席退出、观战与终局重连都可恢复揭牌结果。全桌起手天然可在 GAME_START 后立即 GAME_OVER，不等待不存在的行动者，也不虚构操作。
- 终局清理离场者时保留其他玩家原 stone，直到下一局开始重新分配。缓存结算、引擎快照与剩余玩家的重连席位必须一致，不能因压缩座位编号而恢复到另一人的胜平负。
- 浏览器要牌/停牌待确认时锁定两项动作；六秒无确认只允许用同一版本重试原动作。连接、席位、局次、局面版本或权威同步变化清掉过期状态，以服务端牌面为准。

## 验证入口

在 `gomoku-game/gomoku-game` 目录：

```powershell
node docs/smoke/smoke-protocol-codec.mjs
mvn -q -DskipTests package
node docs/smoke/smoke-binary-transport.mjs
node docs/smoke/smoke-reconnect-security.mjs
$env:BINARY_RESPONSES = '1'
node docs/smoke/smoke-reconnect-security.mjs
Remove-Item Env:BINARY_RESPONSES
```

真实浏览器安全回归 `smoke-ui-reconnect-security.mjs` 同样支持 `BINARY_RESPONSES=1`；须先启动隔离服务并设置 `REST_URL` / `WS_URL`。它使用实际页面的接收与发送逻辑验证刷新、掉线、凭证轮换和继续走棋。协议脚本在临时工作目录启动已打包的服务；必须先等待打包完成，避免读到正在写入的 JAR。

Java 门禁包含 UTF-8 字节边界与缓冲区释放、完整帧拒绝、分片聚合、起点字段顺序和可选响应尾字段。根目录 `scripts/verify-project.ps1` 还执行独立浏览器 codec 回归和静态缓存一致性检查。

这些验证不能证明公网弱网、容量、CPU/带宽收益或长期留存。默认开启二进制前仍需完成多玩法浏览器覆盖和性能比较。
