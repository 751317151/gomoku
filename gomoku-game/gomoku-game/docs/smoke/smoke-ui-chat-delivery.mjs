// Real WebSocket delivery confirmations and draft retention across chat channels.
import { withGameBrowser, until, sleep } from './lib/browser-harness.mjs';

await withGameBrowser('ui-chat-delivery', async ({ browser, guest, check }) => {
  const page = await browser.page((await guest()).token);
  await page.login('聊天送达回归');
  await page.eval('selectedGameType="GOMOKU";quickMatch();true');
  await until(() => page.eval('gameState==="WAITING"&&!!roomId'), '进入公开等待房');
  await page.eval('addAI();true');
  await until(() => page.eval('gameState==="PLAYING"&&currentGameType==="GOMOKU"'), '电脑加入并开始对局');

  await page.eval('document.getElementById("chat-input").value="房间消息首次发送";true');
  await page.click('.chat-send');
  await until(() => page.eval('document.getElementById("chat-messages").textContent.includes("房间消息首次发送")'), '房间消息收到服务端广播回执');
  check('房间消息只在服务端确认后显示并清空草稿', await page.eval('document.getElementById("chat-input").value===""&&document.getElementById("chat-status").hidden'
    + '&&[...document.querySelectorAll("#chat-messages .chat-msg")].filter(e=>e.textContent.includes("房间消息首次发送")).length===1'));

  // Simulate another tab bypassing the page-local cooldown. The server rejects it by request id.
  await page.eval('lastChatSentAt=0;document.getElementById("chat-input").value="服务端限流草稿";true');
  await page.click('.chat-send');
  await until(() => page.eval('document.getElementById("chat-status").textContent.includes("1 秒")'), '房间限流错误回到对应请求');
  check('服务端限流拒绝不会丢掉房间草稿或伪装成已送达', await page.eval('document.getElementById("chat-input").value==="服务端限流草稿"'
    + '&&!document.getElementById("chat-messages").textContent.includes("服务端限流草稿")'));

  await sleep(1100);
  await page.click('.chat-send');
  await until(() => page.eval('document.getElementById("chat-messages").textContent.includes("服务端限流草稿")'), '限流冷却后重发成功');
  check('冷却结束后服务端确认消息并清空草稿', await page.eval('document.getElementById("chat-input").value===""&&document.getElementById("chat-status").hidden'));

  await page.eval('friendNameOf=()=>"待测好友";openFriendChat("not-a-friend");document.getElementById("dm-input").value="私聊待发送草稿";sendDm();true');
  check('房间发送后的共享冷却也保护私聊草稿', await page.eval('document.getElementById("dm-input").value==="私聊待发送草稿"'
    + '&&document.getElementById("dm-status").textContent.includes("1 秒")'));
  await sleep(1100);
  await page.eval('sendDm();true');
  await until(() => page.eval('document.getElementById("dm-status").textContent.includes("只能给好友")'), '私聊服务端拒绝确认回到请求');
  check('好友验证拒绝会保留私聊草稿且不伪造已发送消息', await page.eval('document.getElementById("dm-input").value==="私聊待发送草稿"'
    + '&&!document.getElementById("dm-messages").textContent.includes("私聊待发送草稿")'));
});
