// Quiz view validation: privacy leaks and malformed questions clear stale answer UI.
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-quiz-view', async ({ browser, guest, check }) => {
  const page = await browser.page((await guest()).token);
  await page.login('答题状态校验');
  const result = await page.eval('(()=>{'
    + 'const saved={view:rpgView,state:gameState,stone:myStone,id:myId,type:currentGameType};'
    + 'const valid={kind:"QUIZ",turn:1,over:false,winner:null,round:1,totalRounds:8,revealed:false,'
    + 'question:{category:"常识",text:"状态渲染测试题",options:["甲","乙","丙","丁"]},correctIndex:null,'
    + 'players:[{side:1,name:"红方",score:0,streak:0,answered:false,choice:null},'
    + '{side:2,name:"蓝方",score:3,streak:1,answered:true}],log:["双方同时作答"]};'
    + 'try{gameState="PLAYING";currentGameType="QUIZ";myStone=1;myId="QUIZ_FIXTURE";'
    + 'rpgView=valid;renderQuizPanel();'
    + 'const normal={progress:document.getElementById("quiz-progress").textContent,'
    + 'question:document.getElementById("quiz-question").textContent,options:document.querySelectorAll("#quiz-options .quiz-opt").length};'
    + 'rpgView={...valid,correctIndex:2,players:valid.players.map(player=>player.side===2?{...player,choice:2}:player)};'
    + 'renderQuizPanel();const leak={progress:document.getElementById("quiz-progress").textContent,'
    + 'score:document.getElementById("quiz-score").textContent,options:document.querySelectorAll("#quiz-options .quiz-opt").length};'
    + 'rpgView={...valid,question:{...valid.question,options:["甲","乙","丙"]}};renderQuizPanel();'
    + 'const malformed={progress:document.getElementById("quiz-progress").textContent,'
    + 'question:document.getElementById("quiz-question").textContent,options:document.querySelectorAll("#quiz-options .quiz-opt").length};'
    + 'rpgView=valid;renderQuizPanel();const restored={question:document.getElementById("quiz-question").textContent,'
    + 'options:document.querySelectorAll("#quiz-options .quiz-opt").length};'
    + 'rpgView={...valid,revealed:true,correctIndex:2,players:[{side:1,name:"红方",score:5,streak:0,answered:true,choice:1},'
    + '{side:2,name:"蓝方",score:3,streak:1,answered:true,choice:2}]};renderQuizPanel();'
    + 'const reveal={correct:document.querySelectorAll("#quiz-options .correct").length,'
    + 'wrong:document.querySelectorAll("#quiz-options .wrong").length,status:document.getElementById("quiz-status").textContent};'
    + 'return {normal,leak,malformed,restored,reveal};'
    + '}finally{rpgView=saved.view;gameState=saved.state;myStone=saved.stone;myId=saved.id;currentGameType=saved.type;renderQuizPanel();}})()');

  check('有效题目显示四个选项', result.normal.question === '状态渲染测试题' && result.normal.options === 4, result.normal);
  check('未揭晓的正确答案或对手选项泄漏会清除旧题面', result.leak.progress === '等待答题状态…'
    && result.leak.score === '' && result.leak.options === 0, result.leak);
  check('损坏选项列表会清除旧选项', result.malformed.progress === '等待答题状态…'
    && result.malformed.options === 0 && result.malformed.question === '正在等待服务器同步', result.malformed);
  check('有效快照回来后恢复同题和四个选项', result.restored.question === '状态渲染测试题' && result.restored.options === 4, result.restored);
  check('合法揭晓快照仍标注正确答案与本人/对手选择', result.reveal.correct === 1
    && result.reveal.wrong === 1 && result.reveal.status.includes('正确答案：C'), result.reveal);
});
