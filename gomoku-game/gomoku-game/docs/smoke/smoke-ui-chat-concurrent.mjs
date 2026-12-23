// Two real browser clients can use the same local request id without
// mistaking the other player's room message for their own delivery ack.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-chat-concurrent', async ({ browser, guest, check }) => {
  const first = await browser.page((await guest()).token);
  await first.login('并发聊天甲');
  await first.eval('selectedGameType="GOMOKU";quickMatch();true');
  await until(() => first.eval('gameState==="WAITING"&&!!roomId'), '公开等待房');
  const room = await first.eval('roomId');

  const second = await browser.page((await guest()).token);
  await second.login('并发聊天乙');
  await second.eval('joinSpecificRoom(' + JSON.stringify(room) + ',"GOMOKU");true');
  await until(async () => await first.eval('gameState==="PLAYING"') && await second.eval('gameState==="PLAYING"'), '双人开局');

  await first.eval('chatRequestSequence=0;lastChatSentAt=0;document.getElementById("chat-input").value="甲的消息";sendChat();true');
  await second.eval('chatRequestSequence=0;lastChatSentAt=0;document.getElementById("chat-input").value="乙的消息";sendChat();true');
  await until(async () => (await first.eval('document.getElementById("chat-messages").textContent.includes("甲的消息")&&document.getElementById("chat-messages").textContent.includes("乙的消息")'))
    && (await second.eval('document.getElementById("chat-messages").textContent.includes("甲的消息")&&document.getElementById("chat-messages").textContent.includes("乙的消息")')), '双方收到两条消息');
  check('相同本地请求编号不会丢失双方消息', await first.eval('document.getElementById("chat-messages").textContent.includes("甲的消息")&&document.getElementById("chat-messages").textContent.includes("乙的消息")')
    && await second.eval('document.getElementById("chat-messages").textContent.includes("甲的消息")&&document.getElementById("chat-messages").textContent.includes("乙的消息")'));
  check('双方自己的草稿均在服务端确认后清空', await first.eval('document.getElementById("chat-input").value===""&&document.getElementById("chat-status").hidden')
    && await second.eval('document.getElementById("chat-input").value===""&&document.getElementById("chat-status").hidden'));
});
