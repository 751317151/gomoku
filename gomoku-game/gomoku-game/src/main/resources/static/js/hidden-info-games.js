/* Hidden-information game renderers used by GameModules.render. Keep these function names global. */

// 叫注先在本地选择，确认才发送；每次服务器版本变化都丢弃旧选择。
let liarsDiceSelection = { key: '', quantity: 0, face: 0 };
function liarsDie(face) {
  const pips = {1:[5], 2:[1,9], 3:[1,5,9], 4:[1,3,7,9], 5:[1,3,5,7,9], 6:[1,3,4,6,7,9]}[face] || [];
  return '<span class="ld-die" data-face="' + face + '" role="img" aria-label="' + face + ' 点">'
    + Array.from({length:9}, (_, i) => '<i' + (pips.includes(i + 1) ? ' class="is-lit"' : '') + '></i>').join('') + '</span>';
}
function renderLiarsDicePanel() {
  const roundEl = document.getElementById('ld-round'), totalEl = document.getElementById('ld-total');
  const bidEl = document.getElementById('ld-bid'), statusEl = document.getElementById('ld-status');
  const playersEl = document.getElementById('ld-players'), handEl = document.getElementById('ld-hand');
  const quantityEl = document.getElementById('ld-quantity'), facesEl = document.getElementById('ld-faces');
  const submit = document.getElementById('ld-submit'), challenge = document.getElementById('ld-challenge');
  const revealEl = document.getElementById('ld-reveal'), logEl = document.getElementById('ld-log');
  if (!roundEl || !quantityEl) return;
  const v = rpgView;
  if (!v || v.kind !== 'LIARS_DICE' || !v.players) {
    roundEl.textContent = '等待开局'; totalEl.textContent = '';
    bidEl.textContent = '还没有人叫注'; statusEl.textContent = '入座后，每人将获得 5 颗私有骰子';
    playersEl.innerHTML = ''; handEl.innerHTML = ''; logEl.innerHTML = ''; facesEl.innerHTML = '';
    quantityEl.innerHTML = ''; quantityEl.disabled = true; submit.disabled = true; challenge.disabled = true;
    revealEl.hidden = true; revealEl.innerHTML = ''; liarsDiceSelection.key = '';
    return;
  }
  const spectator = myId === 'SPECTATOR';
  const me = !spectator && v.players.find(p => p.side === myStone);
  const nameOf = side => v.players.find(p => p.side === side)?.name || ('玩家' + side);
  const myTurn = gameState === 'PLAYING' && !v.over && !spectator && me?.active && v.turn === myStone;
  const legal = myTurn && v.canBid ? (v.legalBids || []) : [];
  const key = [roomId, myStone, gameState, actionVersion, moveSeq, v.round, v.turn, v.quantity, v.face].join(':');
  if (liarsDiceSelection.key !== key) liarsDiceSelection = { key, quantity: legal.length ? Math.floor(legal[0] / 10) : 0, face: 0 };
  const selection = liarsDiceSelection;
  roundEl.textContent = '第 ' + v.round + ' 轮'; totalEl.textContent = '全桌 ' + v.totalDice + ' 颗骰';
  bidEl.innerHTML = v.over ? '<span>本局结束 · 最后留场者获胜</span>' : v.bidder ? '<strong>' + v.quantity + '</strong><span>个</span>' + liarsDie(v.face)
    + '<span>' + v.face + ' 点</span><small>' + escHtml(nameOf(v.bidder)) + ' 的叫注</small>' : '<span>新一轮 · 等待首次叫注</span>';
  statusEl.textContent = v.over ? '本局结束 · ' + nameOf(v.winner) + ' 留到最后'
    : spectator ? '观战中 · 当前骰子不公开，开盅后可查看上一轮'
    : !me?.active ? (me?.departed ? '你已退出本局' : '你的骰子已用完，本局淘汰') + ' · 仍可观看其他玩家'
    : myTurn ? (v.canBid ? '轮到你：先选数量与点数，再确认叫注' + (v.canChallenge ? '；也可直接开盅质疑' : '') : '已到最高叫注，请开盅质疑')
    : '等待 ' + nameOf(v.turn) + ' 加注或开盅';
  playersEl.innerHTML = v.players.map(p => '<article class="ld-seat' + (p.side === myStone && !spectator ? ' is-you' : '')
    + (!p.active ? ' is-out' : '') + (p.side === v.turn && !v.over ? ' is-turn' : '') + '" data-side="' + p.side + '">'
    + '<span>' + escHtml(p.name) + (p.side === myStone && !spectator ? '（你）' : '') + '</span><strong>' + p.diceCount + '<small> 颗骰</small></strong><em>'
    + (p.departed ? '已退出' : !p.active ? '已淘汰' : v.over ? (p.side === v.winner ? '最后留场 · 获胜' : '已结束') : p.side === v.turn ? '行动中' : '等待') + '</em></article>').join('');
  handEl.innerHTML = me && Array.isArray(me.dice) && me.dice.length ? me.dice.map(liarsDie).join('')
    : '<p class="ld-empty">' + (spectator ? '观战只显示各席数量，不能查看当前骰盅。' : '当前没有在手骰子。') + '</p>';
  const quantities = [...new Set(legal.map(action => Math.floor(action / 10)))];
  quantityEl.innerHTML = quantities.map(q => '<option value="' + q + '">' + q + '</option>').join('');
  quantityEl.value = String(selection.quantity); quantityEl.disabled = !quantities.length;
  const renderChoices = () => {
    facesEl.innerHTML = Array.from({length:6}, (_, i) => {
      const f = i + 1, allowed = legal.includes(selection.quantity * 10 + f);
      return '<button type="button" data-ld-face="' + f + '" aria-label="选择 ' + f + ' 点" aria-pressed="' + (selection.face === f) + '"'
        + (allowed ? '' : ' disabled') + '>' + liarsDie(f) + '<small>' + f + ' 点</small></button>';
    }).join('');
    submit.disabled = !legal.includes(selection.quantity * 10 + selection.face);
    submit.textContent = submit.disabled ? '请选择叫注点数' : '确认叫注 ' + selection.quantity + ' 个 ' + selection.face + ' 点';
    facesEl.querySelectorAll('[data-ld-face]').forEach(button => button.onclick = () => {
      selection.face = Number(button.dataset.ldFace); renderChoices();
      facesEl.querySelector('[data-ld-face="' + selection.face + '"]')?.focus({preventScroll:true});
    });
  };
  quantityEl.onchange = () => {
    selection.quantity = Number(quantityEl.value);
    if (!legal.includes(selection.quantity * 10 + selection.face)) selection.face = 0;
    renderChoices();
  };
  renderChoices();
  submit.onclick = () => {
    const action = selection.quantity * 10 + selection.face;
    if (!submit.disabled && legal.includes(action)) sendAction(action);
  };
  challenge.disabled = !myTurn || !v.canChallenge;
  challenge.textContent = v.canChallenge ? '开盅质疑 ' + v.quantity + ' 个 ' + v.face + ' 点' : '开盅质疑';
  challenge.onclick = () => { if (!challenge.disabled) sendAction(0); };
  const reveal = v.lastReveal;
  revealEl.hidden = !reveal;
  revealEl.innerHTML = reveal ? '<div class="ld-reveal-head"><h3>第 ' + reveal.round + ' 轮 · 开盅结果</h3><b>' + reveal.face + ' 点共有 ' + reveal.actual + ' 个</b></div>'
    + '<p>' + escHtml(nameOf(reveal.challenger)) + ' 质疑 ' + escHtml(nameOf(reveal.bidder)) + ' 的「' + reveal.quantity + ' 个 ' + reveal.face + ' 点」：'
    + (reveal.actual >= reveal.quantity ? '叫注成立' : '叫注不成立') + '。' + escHtml(nameOf(reveal.loser)) + ' 失去 1 颗骰'
    + (reveal.remaining ? '，剩余 ' + reveal.remaining + ' 颗。' : '，本局淘汰。') + '</p><small>'
    + (v.over ? '以下为终局开盅时的骰子。' : '以下仅为上一轮的骰子；本轮在场玩家已重新摇骰。') + '</small><div class="ld-reveal-cups">'
    + (reveal.players || []).map(p => '<div><span>' + escHtml(p.name) + '</span><div class="ld-dice">' + (p.dice || []).map(liarsDie).join('') + '</div></div>').join('') + '</div>' : '';
  logEl.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join(''); logEl.scrollTop = logEl.scrollHeight;
}

// 战舰舰位仅由服务端按席位返回；对手海域只渲染公开的命中/未命中记录。
let battleshipOrientation = 1;
let battleshipPendingPlacement = null;
let battleshipPlacementSubmitting = false;
function renderBattleshipPanel() {
  const phaseEl = document.getElementById('bs-phase');
  const ownEl = document.getElementById('bs-own-grid');
  const targetEl = document.getElementById('bs-target-grid');
  if (!phaseEl || !ownEl || !targetEl) return;
  const v = rpgView;
  if (!v || v.kind !== 'BATTLESHIP') {
    battleshipPendingPlacement = null;
    battleshipPlacementSubmitting = false;
    const tools = document.getElementById('bs-deploy-tools');
    if (tools) tools.hidden = true;
    const confirm = document.getElementById('bs-deploy-confirm');
    const cancel = document.getElementById('bs-deploy-cancel');
    if (confirm) { confirm.hidden = true; confirm.disabled = true; }
    if (cancel) { cancel.hidden = true; cancel.disabled = true; }
    phaseEl.textContent = '等待舰队情报';
    document.getElementById('bs-turn').textContent = '加入房间后开始部署';
    document.getElementById('bs-hint').textContent = '双方舰队位置互相保密。';
    ownEl.innerHTML = ''; targetEl.innerHTML = '';
    document.getElementById('bs-fleet-status').innerHTML = '';
    return;
  }
  const spectator = myId === 'SPECTATOR' || myStone <= 0;
  const mine = v.players?.find(player => player.side === myStone);
  const waiting = v.phase === 'DEPLOY' && !spectator && (mine?.placedCount || 0) > (v.placementRound || 0);
  if (!mine || v.phase !== 'DEPLOY' || waiting || (battleshipPendingPlacement
    && (battleshipPendingPlacement.shipIndex !== Number(v.nextShipIndex)
      || Number(mine.placedCount || 0) > battleshipPendingPlacement.placedCount))) {
    battleshipPendingPlacement = null;
    battleshipPlacementSubmitting = false;
  }
  const myTurn = v.phase === 'FIRE' && !v.over && !spectator && v.turn === myStone;
  const shipNames = ['航母','战列舰','巡洋舰','潜艇','驱逐舰'];
  phaseEl.textContent = v.phase === 'DEPLOY' ? '舰队部署 · ' + (v.placementRound + 1) + ' / 5'
    : v.phase === 'OVER' ? '战斗结束' : '交战中 · 回合 ' + Math.max(1, Math.floor((v.log || []).filter(line => line.includes('射击')).length / 2) + 1);
  const acting = v.players?.find(player => player.side === v.turn);
  document.getElementById('bs-turn').textContent = v.phase === 'DEPLOY'
    ? spectator ? '观战 · 双方正在秘密布舰' : waiting ? '已就位 · 等待对手完成当前部署' : '双方同时部署，不会泄露舰位'
    : v.over ? (spectator ? '终局舰队已公开' : '双方舰队现已公开，可复盘战况')
      : spectator ? '观战 · ' + (acting?.name || '玩家') + ' 正在搜索' : myTurn ? '轮到你搜索敌方海域' : '等待 ' + (acting?.name || '对手') + ' 行动';
  const toolsEl = document.getElementById('bs-deploy-tools');
  toolsEl.hidden = v.phase !== 'DEPLOY' || spectator || waiting;
  const nextIndex = Number(v.nextShipIndex);
  document.getElementById('bs-ship-label').textContent = '部署 ' + (shipNames[nextIndex] || '舰船')
    + ' · ' + (v.nextShipLength || 0) + ' 格';
  const orientationBtn = document.getElementById('bs-orientation');
  orientationBtn.textContent = '方向：' + (battleshipOrientation === 1 ? '横向 →' : '纵向 ↓');
  orientationBtn.setAttribute('aria-pressed', String(battleshipOrientation === 2));
  orientationBtn.disabled = battleshipPlacementSubmitting;
  orientationBtn.onclick = () => {
    if (battleshipPlacementSubmitting) return;
    battleshipOrientation = battleshipOrientation === 1 ? 2 : 1;
    battleshipPendingPlacement = null;
    renderBattleshipPanel();
  };

  const placements = Array.isArray(v.legalPlacements) ? v.legalPlacements : [];
  const canPlace = v.phase === 'DEPLOY' && !waiting && !spectator && gameState === 'PLAYING';
  const confirmEl = document.getElementById('bs-deploy-confirm');
  const cancelEl = document.getElementById('bs-deploy-cancel');
  const randomEl = document.getElementById('bs-random');
  const isLegalPlacement = position => !!position && placements.some(candidate => candidate[0] === position.row
    && candidate[1] === position.col && candidate[2] === position.orientation);
  if (battleshipPendingPlacement && !isLegalPlacement(battleshipPendingPlacement)) {
    battleshipPendingPlacement = null;
    battleshipPlacementSubmitting = false;
  }
  const choosePlacement = position => {
    if (!canPlace || !position || battleshipPlacementSubmitting) return;
    battleshipPendingPlacement = {
      row: Number(position[0]), col: Number(position[1]), orientation: Number(position[2]),
      shipIndex: nextIndex, placedCount: Number(mine?.placedCount || 0)
    };
    renderBattleshipPanel();
  };
  randomEl.disabled = !canPlace || !placements.length || battleshipPlacementSubmitting;
  randomEl.onclick = () => {
    const options = placements.filter(position => position[2] === battleshipOrientation);
    const pool = options.length ? options : placements;
    if (!pool.length) return;
    const position = pool[Math.floor(Math.random() * pool.length)];
    battleshipOrientation = Number(position[2]);
    choosePlacement(position);
    if (battleshipPendingPlacement) confirmEl.focus();
  };
  confirmEl.hidden = !canPlace || !battleshipPendingPlacement;
  confirmEl.disabled = !canPlace || !battleshipPendingPlacement || battleshipPlacementSubmitting;
  confirmEl.onclick = () => {
    const position = battleshipPendingPlacement;
    if (!canPlace || !isLegalPlacement(position) || battleshipPlacementSubmitting) return;
    battleshipPlacementSubmitting = true;
    sendBattleshipMove(100, position.row, position.col, position.orientation, position.shipIndex);
    renderBattleshipPanel();
  };
  cancelEl.hidden = !canPlace || !battleshipPendingPlacement;
  cancelEl.disabled = !canPlace || !battleshipPendingPlacement || battleshipPlacementSubmitting;
  cancelEl.onclick = () => {
    if (battleshipPlacementSubmitting) return;
    battleshipPendingPlacement = null;
    renderBattleshipPanel();
    randomEl.focus();
  };

  const ownGrid = Array.isArray(v.ownGrid) ? v.ownGrid : null;
  const publicShots = v.shots || {};
  const revealedFleets = v.revealedFleets || null;
  const revealedGrid = (fleet, incomingShots) => fleet?.map((row, r) => row.map((cell, c) =>
    incomingShots?.[r]?.[c] === 2 ? 2 : incomingShots?.[r]?.[c] === 1 ? 3 : cell >= 0 ? 1 : 0));
  const publicFleetOne = revealedFleets?.['1'];
  const ownFinalFleet = !spectator && revealedFleets?.[String(myStone)];
  const incoming = ownGrid || (spectator
    ? (v.phase === 'OVER' ? revealedGrid(publicFleetOne, publicShots['2'])
      : Array.from({length:10}, (_, row) => Array.from({length:10}, (_, col) => (publicShots['2']?.[row]?.[col] || 0) === 2 ? 2 : (publicShots['2']?.[row]?.[col] || 0) === 1 ? 3 : 0)))
    : (ownFinalFleet ? revealedGrid(ownFinalFleet, publicShots[String(3 - myStone)]) : null));
  const enemyShots = publicShots[String(spectator ? 1 : myStone)] || Array.from({length:10}, () => Array(10).fill(0));
  const enemyFleet = v.enemyFleet || revealedFleets?.[String(spectator ? 2 : 3 - myStone)];
  const previewCells = new Set();
  if (battleshipPendingPlacement && isLegalPlacement(battleshipPendingPlacement)) {
    for (let offset = 0; offset < Number(v.nextShipLength || 0); offset++) {
      const row = battleshipPendingPlacement.row + (battleshipPendingPlacement.orientation === 2 ? offset : 0);
      const col = battleshipPendingPlacement.col + (battleshipPendingPlacement.orientation === 1 ? offset : 0);
      previewCells.add(row + ',' + col);
    }
  }
  const enemyBoard = Array.from({length:10}, (_, row) => Array.from({length:10}, (_, col) => {
    if (enemyShots[row]?.[col] === 2) return 2;
    if (enemyShots[row]?.[col] === 1) return 3;
    return enemyFleet && enemyFleet[row]?.[col] >= 0 ? 1 : 0;
  }));
  const renderGrid = (element, grid, label, clickable, placementGrid) => {
    let html = '<span class="bs-axis bs-corner" aria-hidden="true"></span>';
    for (let col = 0; col < 10; col++) html += '<span class="bs-axis" aria-hidden="true">' + (col + 1) + '</span>';
    for (let row = 0; row < 10; row++) {
      html += '<span class="bs-axis" aria-hidden="true">' + String.fromCharCode(65 + row) + '</span>';
      for (let col = 0; col < 10; col++) {
        const value = grid?.[row]?.[col] || 0;
        const legal = placementGrid && placements.some(position => position[0] === row && position[1] === col && position[2] === battleshipOrientation);
        const pending = placementGrid && previewCells.has(row + ',' + col);
        const className = 'bs-cell' + (value === 1 ? ' has-ship' : '') + (value === 2 ? ' is-hit' : '')
          + (value === 3 ? ' is-miss' : '') + (legal ? ' is-legal' : '') + (pending ? ' is-preview' : '');
        const state = value === 1 ? '舰船' : value === 2 ? '命中' : value === 3 ? '未命中' : '未发现';
        const accessibleState = state + (pending ? '，待确认舰位' : '');
        const enabled = placementGrid ? clickable && legal : clickable && value === 0;
        html += '<button type="button" class="' + className + '" data-row="' + row + '" data-col="' + col + '"'
          + ' role="gridcell" aria-label="' + label + ' ' + String.fromCharCode(65 + row) + (col + 1) + '，' + accessibleState + '"'
          + (enabled ? '' : ' disabled') + '>' + (value === 2 ? '✦' : value === 3 ? '·' : value === 1 ? '◆' : '') + '</button>';
      }
    }
    element.innerHTML = html;
    if (placementGrid) element.querySelectorAll('.bs-cell.is-legal').forEach(cell => {
      const clearPreview = () => element.querySelectorAll('.bs-cell.is-preview').forEach(part => part.classList.remove('is-preview'));
      const preview = () => {
        if (battleshipPendingPlacement) return;
        clearPreview();
        for (let offset = 0; offset < Number(v.nextShipLength || 0); offset++) {
          const row = Number(cell.dataset.row) + (battleshipOrientation === 2 ? offset : 0);
          const col = Number(cell.dataset.col) + (battleshipOrientation === 1 ? offset : 0);
          element.querySelector('.bs-cell[data-row="' + row + '"][data-col="' + col + '"]')?.classList.add('is-preview');
        }
      };
      cell.onpointerenter = preview;
      cell.onfocus = preview;
      cell.onpointerleave = () => { if (!battleshipPendingPlacement) clearPreview(); };
      cell.onblur = () => { if (!battleshipPendingPlacement) clearPreview(); };
      cell.onclick = () => {
        choosePlacement([Number(cell.dataset.row), Number(cell.dataset.col), battleshipOrientation]);
        if (battleshipPendingPlacement) document.getElementById('bs-deploy-confirm').focus();
      };
    });
    else if (label === '敌方') element.querySelectorAll('.bs-cell:not(:disabled)').forEach(cell => cell.onclick = () => {
      sendBattleshipMove(0, Number(cell.dataset.row), Number(cell.dataset.col));
    });
  };
  if (spectator) {
    ownEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode((v.players?.[0]?.name || '玩家一') + ' 的海域'));
    targetEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode((v.players?.[1]?.name || '玩家二') + ' 的海域'));
    renderGrid(ownEl, incoming, '玩家一', false, false);
    renderGrid(targetEl, enemyBoard, '玩家二', false, false);
  } else {
    ownEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode('我的海域'));
    targetEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode('搜索海域'));
    renderGrid(ownEl, incoming, '己方', canPlace && !battleshipPlacementSubmitting, canPlace);
    renderGrid(targetEl, enemyBoard, '敌方', myTurn, false);
  }
  ownEl.closest('.battleship-sea')?.classList.toggle('is-active', canPlace);
  targetEl.closest('.battleship-sea')?.classList.toggle('is-active', myTurn);

  document.getElementById('bs-fleet-status').innerHTML = (v.players || []).map(player => {
    const you = !spectator && player.side === myStone;
    const sunkShips = Array.isArray(player.sunkShips) && player.sunkShips.length === shipNames.length
      && player.sunkShips.every(value => typeof value === 'boolean') ? player.sunkShips : null;
    const placedCount = Number.isFinite(Number(player.placedCount)) ? Number(player.placedCount) : 0;
    const title = shipNames.map((name, index) => {
      const status = sunkShips === null ? '未知' : sunkShips[index] ? '已沉'
        : index < placedCount ? (v.phase === 'DEPLOY' ? '已部署' : '在航') : '待部署';
      const stateClass = sunkShips === null ? 'is-unknown' : sunkShips[index] ? 'is-sunk' : index < placedCount ? 'is-afloat' : 'is-pending';
      return '<span class="bs-fleet-ship ' + stateClass + '" data-side="' + Number(player.side) + '" data-ship-index="' + index
        + '" aria-label="' + name + '：' + status + '">' + name + ' · ' + status + '</span>';
    }).join('');
    return '<article class="bs-fleet-player' + (you ? ' is-you' : '') + '" data-side="' + Number(player.side) + '"><div><strong>' + escHtml(player.name)
      + (you ? '（你）' : '') + '</strong><span>' + (v.phase === 'DEPLOY' ? player.placedCount + ' / 5 艘已部署'
        : player.shipsRemaining + ' 艘在航 · ' + player.hitsReceived + ' 次命中') + '</span></div><div class="bs-fleet-ships">' + title + '</div></article>';
  }).join('');
  const hintEl = document.getElementById('bs-hint');
  hintEl.textContent = v.phase === 'DEPLOY'
    ? waiting ? '舰位已锁定，等对手完成同一艘舰船的部署。' : spectator ? '舰队部署期间不会公开任何船只位置。'
      : battleshipPlacementSubmitting ? '部署请求已发送，等待服务器确认。'
        : battleshipPendingPlacement ? '已预览舰位；确认后才会提交，取消可重新选择。'
          : '选择格子作为舰首；舰身将沿当前方向延伸。确认后才会秘密部署。'
    : v.phase === 'OVER' ? spectator ? '最终舰队布局已经公开。' : '你的舰队显示在左侧；右侧可回看敌方舰位与全部射击结果。'
      : spectator ? '观战期间只能看到射击结果，舰队位置仍然保密。'
        : myTurn ? '选择敌方海域的未搜索格开火。' : '等待对手行动；你可以查看己方海域受击位置。';
  if (waiting && document.activeElement === confirmEl) hintEl.focus();
  const event = v.lastAction;
  document.getElementById('bs-last-action').textContent = event?.kind === 'HIT'
    ? '命中 · ' + String.fromCharCode(65 + event.row) + (event.col + 1) + (event.sunk ? ' · 击沉 ' + event.sunk : '')
    : event?.kind === 'MISS' ? '落空 · ' + String.fromCharCode(65 + event.row) + (event.col + 1)
      : event?.kind === 'DEPLOYED' ? '舰船已秘密部署' : event?.kind === 'FORFEIT' ? '对局因离场结束' : '雷达待命';
  document.getElementById('bs-log').innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join('');
}

function sendBattleshipMove(action, row, col, orientation, shipIndex) {
  if (gameState !== 'PLAYING' || currentGameType !== 'BATTLESHIP' || myStone <= 0 || myId === 'SPECTATOR') return;
  const message = {type:'MOVE', action, row, col, moveSeq};
  if (orientation) { message.targetSide = orientation; message.targetIndex = shipIndex; }
  send(message);
}

function resetBattleshipPendingPlacement() {
  if (currentGameType !== 'BATTLESHIP' || rpgView?.phase !== 'DEPLOY') return;
  battleshipPlacementSubmitting = false;
  renderBattleshipPanel();
  const confirm = document.getElementById('bs-deploy-confirm');
  if (battleshipPendingPlacement && confirm && !confirm.hidden && !confirm.disabled) {
    confirm.focus({ preventScroll: true });
  }
}
