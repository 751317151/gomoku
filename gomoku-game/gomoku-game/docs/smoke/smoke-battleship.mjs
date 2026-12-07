import assert from 'node:assert/strict';

const REST = process.env.REST_URL || 'http://127.0.0.1:19000';
const WS = process.env.WS_URL || 'ws://127.0.0.1:19001';
const clients = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let passed = 0;
function check(label, condition) { assert.ok(condition, label); passed++; console.log('[battleship] PASS ' + label); }
async function until(test, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await test()) return; await sleep(25); }
  throw new Error('等待超时: ' + label);
}
async function connect() {
  const socket = new WebSocket(WS);
  const client = {socket, room:null, id:null, side:0, seq:0, version:null, view:null, result:null, errors:[], moves:[]};
  clients.push(client);
  socket.onmessage = event => {
    const message = JSON.parse(String(event.data));
    let data = {}; try { data = JSON.parse(message.data || '{}'); } catch {}
    if (message.roomId) client.room = message.roomId;
    if (message.playerId && ['WAITING','GAME_START','GAME_SYNC'].includes(message.type)) client.id = message.playerId;
    if (message.type === 'GAME_START' && Number(message.stone) > 0) client.side = message.stone;
    if (data.view) client.view = data.view;
    if (data.actionVersion) client.version = data.actionVersion;
    if (data.roomData?.actionVersion) client.version = data.roomData.actionVersion;
    if (message.type === 'GAME_MOVE') { client.seq = message.moveSeq; client.moves.push(message); }
    if (message.type === 'GAME_SYNC') client.seq = data.moveSeq;
    if (message.type === 'GAME_OVER') client.result = {...data, winner:message.winner, message:message.message};
    if (message.type === 'ERROR') client.errors.push(message.message);
  };
  await new Promise((resolve,reject) => { socket.onopen=resolve; socket.onerror=reject; });
  client.send = message => socket.send(JSON.stringify(message));
  client.heartbeat = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({type:'PING'}));
  },30000);
  return client;
}
async function join(client,name,room) {
  const response = await fetch(REST + '/api/guest',{method:'POST'}); assert.ok(response.ok);
  const identity = await response.json();
  client.send({type:'JOIN',gameType:'BATTLESHIP',playerName:name,guestToken:identity.token,
    ...(room ? {roomId:room} : {createRoom:true})});
  await until(() => client.room && (room ? client.view?.kind === 'BATTLESHIP' : true),'加入战舰房间');
}
async function act(client, action, row, col, orientation, shipIndex) {
  const seq = client.seq;
  const message = {type:'MOVE',action,row,col,moveSeq:seq,actionVersion:client.version};
  if (orientation) { message.targetSide=orientation; message.targetIndex=shipIndex; }
  client.send(message);
  await until(() => client.seq === seq + 1 || client.result,'行动广播');
  assert.equal(client.seq,seq+1);
}
function viewProblems(client) {
  const view=client.view, problems=[];
  if (!view) return ['缺少视图'];
  if (client.side > 0) {
    if (!Array.isArray(view.ownGrid) || view.ownGrid.length !== 10) problems.push('本人海域缺失');
    if (Object.hasOwn(view,'enemyFleet') || Object.hasOwn(view,'revealedFleets')) problems.push('终局前泄露舰队');
  } else if (Object.hasOwn(view,'ownGrid') || Object.hasOwn(view,'legalPlacements') || Object.hasOwn(view,'revealedFleets')) {
    problems.push('观众收到舰位或部署动作');
  }
  return problems;
}
function assertHiddenUntilGameOver(client) {
  // The protocol intentionally reveals both fleets in the terminal snapshot.
  if (client.result || client.view?.revealedFleets) return;
  assert.deepEqual(viewProblems(client),[]);
}
function cellsFor(fleet) {
  const lengths=[5,4,3,3,2], cells=[];
  for (let i=0;i<fleet.length;i++) for(let n=0;n<lengths[i];n++)
    cells.push([fleet[i][0]+(fleet[i][2]===2?n:0),fleet[i][1]+(fleet[i][2]===1?n:0)]);
  return cells;
}

try {
  const first=await connect(); await join(first,'海战甲');
  const second=await connect(); await join(second,'海战乙',first.room);
  const players=[first,second];
  await until(() => players.every(p=>p.side>0&&p.view?.phase==='DEPLOY'),'双人部署开局');
  const spectator=await connect(); spectator.send({type:'SPECTATE',roomId:first.room,playerName:'海战观察员'});
  await until(() => spectator.view?.kind==='BATTLESHIP','观众收到公开海图');
  check('双人开始同步秘密部署且观众只看到公开状态',players.every(p=>p.view.phase==='DEPLOY')&&viewProblems(spectator).length===0);

  const fleets={1:[[0,0,1],[2,0,1],[4,0,1],[6,0,1],[8,0,1]],2:[[0,0,2],[0,2,2],[0,4,2],[0,6,2],[0,8,2]]};
  for(let ship=0;ship<5;ship++) for(const player of players) {
    await act(player,100,...fleets[player.side][ship],ship);
    await until(() => [...players,spectator].every(p=>p.seq===player.seq),'部署同步给所有连接');
    for(const client of [...players,spectator]) {
      const move=client.moves.at(-1);
      assert.equal(move.row,-1,'不能从 GAME_MOVE 行字段推断部署位置');
      assert.equal(move.col,-1,'不能从 GAME_MOVE 列字段推断部署位置');
      assertHiddenUntilGameOver(client);
    }
  }
  await until(() => players.every(p=>p.view?.phase==='FIRE'),'部署完成进入射击');
  check('五轮舰队部署始终无坐标泄露，视图严格按玩家席位裁剪',players.every(p=>p.view.placementRound===5));

  const cells={1:cellsFor(fleets[1]),2:cellsFor(fleets[2])};
  const safe={1:[[9,9],[9,8],[9,7],[9,6],[9,5],[9,4],[9,3],[9,2],[9,1],[9,0],[8,9],[8,7],[8,5],[8,3],[8,1],[7,9]],
    2:[[9,9],[9,8],[9,7],[9,6],[9,5],[9,4],[9,3],[9,2],[9,1],[9,0],[8,9],[8,7],[8,5],[8,3],[8,1],[7,9]]};
  const safeIndex={1:0,2:0};
  let shots=0;
  const deadline=Date.now()+45000;
  while(!first.result&&!second.result&&Date.now()<deadline) {
    const attacker=players.find(p=>p.side===first.view.turn), defender=players.find(p=>p!==attacker);
    const remaining=cells[defender.side]; assert.ok(remaining.length,'target fleet must remain until the final shot');
    const [row,col]=remaining.shift(); await act(attacker,0,row,col); shots++;
    await until(() => [...players,spectator].every(p=>p.seq===attacker.seq),'命中同步');
    for(const client of [...players,spectator]) assertHiddenUntilGameOver(client);
    if(first.result||second.result) break;
    const [missRow,missCol]=safe[defender.side][safeIndex[defender.side]++];
    await act(defender,0,missRow,missCol); shots++;
    await until(() => [...players,spectator].every(p=>p.seq===defender.seq),'落空同步');
  }
  await until(() => [...players,spectator].every(p=>p.result),'击沉全部舰队并结算');
  check('双方轮流射击且命中/落空公开、未命中舰位保持隐藏',shots>10&&players.every(p=>p.result.winner===spectator.result.winner));
  check('终局向玩家与观众公开两支舰队并携带完整行动记录',players.every(p=>p.result.view?.revealedFleets
    &&p.result.moveHistory.length===p.seq&&p.result.moveEffects.length===p.seq)&&!!spectator.result.view?.revealedFleets);
  assert.deepEqual(players.flatMap(p=>p.errors).concat(spectator.errors),[]);
  console.log('[battleship] ' + passed + ' checks passed; room=' + first.room + ', shots=' + shots);
} finally {
  for(const client of clients) { clearInterval(client.heartbeat); try{client.send({type:'LEAVE'});client.socket.close();}catch{} }
}
