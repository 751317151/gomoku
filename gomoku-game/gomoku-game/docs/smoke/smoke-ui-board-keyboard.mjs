// Real browser checks for keyboard navigation across every canvas board.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

const BOARD_TYPES = [
  'GOMOKU', 'GO9', 'REVERSI', 'XIANGQI', 'CHECKERS', 'JUNGLE',
  'DARK_CHESS', 'FLIGHT_CHESS', 'DOTS_BOXES', 'ULTIMATE_TTT', 'CONNECT4'
];

await withGameBrowser('ui-board-keyboard', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('棋盘键盘回归');

  const inspection = await page.eval('(() => {'
    + 'const types=' + JSON.stringify(BOARD_TYPES) + ';const results=[];'
    + 'for(const type of types){initGameModule(type);drawBoard();const module=GameModules[type];'
    + 'const cursor=keyboardCursor,point=boardKeyboardPoint(cursor.row,cursor.col,module);'
    + 'const hit=module.hitTest(point.x,point.y,board);'
    + 'const moves=["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].map(key=>{keyboardCursor=cursor;'
    + 'const next=moveBoardKeyboardCursor(key,module),nextPoint=boardKeyboardPoint(next.row,next.col,module);'
    + 'const nextHit=module.hitTest(nextPoint.x,nextPoint.y,board);'
    + 'const valid=module.keyboardGrid==="edge"?module.isEdge(next.row,next.col):'
    + 'module.keyboardGrid==="path"?module.isKeyboardCell(next.row,next.col):true;'
    + 'return {next,hit:nextHit,valid};});keyboardCursor=cursor;'
    + 'results.push({type,layout:module.keyboardGrid,row:cursor.row,col:cursor.col,hit,'
    + 'moves,'
    + 'tabIndex:canvas.tabIndex,label:canvas.getAttribute("aria-label"),'
    + 'description:canvas.getAttribute("aria-describedby")});}'
    + 'initGameModule("CARD");const htmlBoard={tabIndex:canvas.tabIndex,label:canvas.getAttribute("aria-label")};'
    + 'initGameModule("GOMOKU");drawBoard();return {geometry:results,htmlBoard};})()');
  check('11 款画布棋盘都有可聚焦键盘网格与正确坐标映射',
    inspection.geometry.length === BOARD_TYPES.length && inspection.geometry.every(item => item.layout
      && item.tabIndex === 0 && item.label && item.description === 'board-keyboard-status'
      && item.hit?.row === item.row && item.hit?.col === item.col
      && item.moves.every(move => move.valid && move.hit?.row === move.next.row && move.hit?.col === move.next.col)), inspection.geometry);
  check('HTML 卡牌玩法隐藏画布键盘焦点', inspection.htmlBoard.tabIndex === -1 && !inspection.htmlBoard.label, inspection.htmlBoard);

  await page.eval('selectedGameType="GOMOKU";createRoom();true');
  await until(() => page.eval('gameState==="WAITING"&&!!roomId'), '创建五子棋键盘操作房');
  await page.eval('addAI();true');
  await until(() => page.eval('gameState==="PLAYING"&&currentGameType==="GOMOKU"&&currentTurn===myStone'), '等待电脑开局');
  const initial = await page.eval('({row:keyboardCursor.row,col:keyboardCursor.col,tabIndex:canvas.tabIndex})');
  check('五子棋画布从棋盘中心开始并可 Tab 聚焦', initial.row === 7 && initial.col === 7 && initial.tabIndex === 0, initial);

  await page.eval('canvas.focus();true');
  await page.key('Tab', 'Tab', 9);
  await page.key('Tab', 'Tab', 9, 8);
  check('画布可通过真实 Tab 与 Shift+Tab 聚焦', await page.eval('document.activeElement===canvas'));
  await page.key('ArrowRight', 'ArrowRight', 39);
  const moved = await page.eval('({focused:document.activeElement===canvas,row:keyboardCursor.row,col:keyboardCursor.col,status:document.getElementById("board-keyboard-status").textContent,outline:getComputedStyle(canvas).outlineStyle})');
  check('方向键移动可见焦点并播报当前位置', moved.focused && moved.row === 7 && moved.col === 8
    && moved.status.includes('第 8 行，第 9 列') && moved.outline !== 'none', moved);

  await page.key(' ', 'Space', 32);
  await until(() => page.eval('board[7][8]===myStone&&moveCount>=1'), '服务端接受空格键落子');
  check('空格键通过真实 WebSocket 完成合法落子', await page.eval('board[7][8]===myStone&&moveCount>=1'));

  const connectPage = await browser.page((await guest()).token);
  await connectPage.login('四子棋键盘回归');
  await connectPage.eval('selectedGameType="CONNECT4";createRoom();true');
  await until(() => connectPage.eval('gameState==="WAITING"&&!!roomId'), '创建四子棋键盘操作房');
  await connectPage.eval('addAI();true');
  await until(() => connectPage.eval('gameState==="PLAYING"&&currentGameType==="CONNECT4"&&currentTurn===myStone'), '等待四子棋电脑开局');
  const connectInitial = await connectPage.eval('({row:keyboardCursor.row,col:keyboardCursor.col})');
  check('四子棋键盘焦点从中间列底部开始', connectInitial.row === 5 && connectInitial.col === 3, connectInitial);
  await connectPage.eval('canvas.focus();true');
  await connectPage.key('ArrowRight', 'ArrowRight', 39);
  const connectFocus = await connectPage.eval('({row:keyboardCursor.row,col:keyboardCursor.col,status:document.getElementById("board-keyboard-status").textContent})');
  check('四子棋方向键按列移动并播报列号', connectFocus.row === 5 && connectFocus.col === 4
    && connectFocus.status.includes('第 5 列'), connectFocus);
  await connectPage.key('Enter', 'Enter', 13);
  await until(() => connectPage.eval('board[5][4]===myStone&&moveCount>=1'), '服务端接受四子棋键盘落子');
  check('Enter 按选中列完成真实四子棋落子', await connectPage.eval('board[5][4]===myStone&&moveCount>=1'));
});
