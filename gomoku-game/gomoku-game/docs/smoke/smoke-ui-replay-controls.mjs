// Real packaged-service + isolated Chrome players. All moves, seeks, and buttons
// use physical browser input; public API/WS data and layout are observed only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { withGameBrowser, until, sleep } from "./lib/browser-harness.mjs";

await withGameBrowser(
  "ui-replay-controls",
  async ({ browser, app, ws, out, guest, api, check }) => {
    const script = readFileSync(fileURLToPath(import.meta.url));
    const jar = resolve(
      process.env.JAR_PATH ||
        fileURLToPath(
          new URL("../../target/gomoku-game-1.0-SNAPSHOT.jar", import.meta.url),
        ),
    );
    const evidence = {
      provenance: {
        script: "docs/smoke/smoke-ui-replay-controls.mjs",
        scriptSha256: createHash("sha256").update(script).digest("hex"),
        jar,
        jarSha256: createHash("sha256").update(readFileSync(jar)).digest("hex"),
      },
      checks: [],
      actions: [],
      layouts: [],
      touches: [],
      playback: [],
      records: [],
      productFailures: [],
    };
    const contexts = [],
      pages = [];
    writeFileSync(join(out, "smoke-ui-replay-controls.mjs"), script);
    const save = () =>
      writeFileSync(
        join(out, "replay-controls-ui.json"),
        JSON.stringify(evidence, null, 2),
      );
    function expect(label, test) {
      try {
        test();
        evidence.checks.push({ label, passed: true });
        check(label, true);
      } catch (error) {
        evidence.productFailures.push({ label, error: error.message });
        evidence.checks.push({ label, passed: false, error: error.message });
        console.error(
          "[ui-replay-controls] PRODUCT FAILURE " +
            label +
            ": " +
            error.message,
        );
      }
      save();
    }
    class Page {
      constructor(session) {
        this.session = session;
      }
      send(method, params = {}) {
        return browser.send(method, params, this.session);
      }
      async eval(expression) {
        const r = await this.send("Runtime.evaluate", {
          expression,
          returnByValue: true,
          awaitPromise: true,
        });
        if (r.exceptionDetails)
          throw Error(
            r.exceptionDetails.exception?.description ||
              r.exceptionDetails.text,
          );
        return r.result?.value;
      }
      async settle() {
        await this.eval(
          "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
        );
      }
      viewport(width) {
        return this.send("Emulation.setDeviceMetricsOverride", {
          width,
          height: width < 600 ? 844 : 1000,
          deviceScaleFactor: 1,
          mobile: width < 600,
        });
      }
      async point(p) {
        await this.send("Page.bringToFront");
        for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
          await this.send("Input.dispatchMouseEvent", {
            type,
            ...p,
            ...(type === "mouseMoved" ? {} : { button: "left", clickCount: 1 }),
          });
      }
      async click(selector) {
        await this.send("Page.bringToFront");
        await this.eval(
          "document.querySelector(" +
            JSON.stringify(selector) +
            ').scrollIntoView({block:"center",behavior:"instant"})',
        );
        await this.settle();
        const p = await this.eval(
          "(()=>{const e=document.querySelector(" +
            JSON.stringify(selector) +
            ');if(!e||!e.getClientRects().length||e.disabled)throw Error("Not clickable: "+' +
            JSON.stringify(selector) +
            ");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()",
        );
        await this.point(p);
        await this.settle();
      }
      async cell(row, col) {
        await this.send("Page.bringToFront");
        await this.eval(
          'canvas.scrollIntoView({block:"center",behavior:"instant"})',
        );
        await this.settle();
        const p = await this.eval(
          "(()=>{const r=canvas.getBoundingClientRect(),m=mod();return {x:r.left+(m.padding+" +
            col +
            "*m.cell)*r.width/canvas.width,y:r.top+(m.padding+" +
            row +
            "*m.cell)*r.height/canvas.height}})()",
        );
        await this.point(p);
      }
      async key(key, code, value) {
        await this.send("Page.bringToFront");
        for (const type of ["keyDown", "keyUp"])
          await this.send("Input.dispatchKeyEvent", {
            type,
            key,
            code,
            windowsVirtualKeyCode: value,
          });
        await this.settle();
      }
      async seek(selector, key = "Home") {
        await this.eval(
          "document.querySelector(" + JSON.stringify(selector) + ").focus()",
        );
        await this.key(
          key,
          key,
          { Home: 36, End: 35, ArrowRight: 39, ArrowLeft: 37 }[key],
        );
      }
      async touch(point) {
        await this.send("Page.bringToFront");
        await this.send("Emulation.setTouchEmulationEnabled", {
          enabled: true,
          maxTouchPoints: 1,
        });
        try {
          await this.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [point],
          });
          await this.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          await sleep(100);
          await this.settle();
        } finally {
          await this.send("Emulation.setTouchEmulationEnabled", {
            enabled: false,
          });
        }
      }
      async shot(name) {
        await this.send("Page.bringToFront");
        await this.eval("document.fonts.ready");
        await this.settle();
        const r = await this.send("Page.captureScreenshot", { format: "png" });
        writeFileSync(
          join(out, "shots", name + ".png"),
          Buffer.from(r.data, "base64"),
        );
      }
    }
    async function open(name) {
      const identity = await guest(),
        context = await browser.send("Target.createBrowserContext");
      contexts.push(context.browserContextId);
      const { targetId } = await browser.send("Target.createTarget", {
        url: "about:blank",
        browserContextId: context.browserContextId,
      });
      browser.targets.push(targetId);
      const { sessionId } = await browser.send("Target.attachToTarget", {
        targetId,
        flatten: true,
      });
      const page = new Page(sessionId);
      pages.push(page);
      browser.pages.push(page);
      await page.send("Runtime.enable");
      await page.send("Page.enable");
      await page.viewport(1280);
      await page.send("Page.addScriptToEvaluateOnNewDocument", {
        source:
          'localStorage.setItem("gomoku_guest",' +
          JSON.stringify(identity.token) +
          ');localStorage.setItem("gomoku_onboarded","1");window.__controlFrames=[];window.__controlSent=[];const nativeSend=WebSocket.prototype.send;const observed=new WeakSet();WebSocket.prototype.send=function(raw){if(!observed.has(this)){observed.add(this);this.addEventListener("message",event=>{try{const m=JSON.parse(event.data);if(["GAME_START","GAME_MOVE","GAME_OVER"].includes(m.type))window.__controlFrames.push(m);}catch(_){}});}try{const m=JSON.parse(raw);if(["MOVE","SURRENDER"].includes(m.type))window.__controlSent.push(m);}catch(_){}return nativeSend.call(this,raw);};',
      });
      await page.send("Page.navigate", { url: app });
      await until(
        () => page.eval('typeof joinGame==="function"&&restoreAccountDone'),
        name + ": scripts ready",
      );
      await page.eval(
        'document.getElementById("ws-url").value=' +
          JSON.stringify(ws) +
          ';document.getElementById("player-name").value=' +
          JSON.stringify(name),
      );
      await page.click("#join-button");
      await until(
        () =>
          page.eval('gameState==="LOBBY"&&ws&&ws.readyState===WebSocket.OPEN'),
        name + ": lobby",
      );
      return page;
    }
    const config = (kind) =>
      kind === "room"
        ? {
            slider: "#replay-slider",
            play: "#replay-play-btn",
            prev: "#replay-prev-btn",
            next: "#replay-next-btn",
            index: "replayIndex",
            playing: "replayPlaying",
            mode: "replayMode",
          }
        : {
            slider: "#rm-slider",
            play: "#rm-play-btn",
            prev: '.replay-modal-ctrl button[onclick="rmStep(-1)"]',
            next: '.replay-modal-ctrl button[onclick="rmStep(1)"]',
            index: "rmIndex",
            playing: "rmPlaying",
            mode: 'document.getElementById("replay-modal").classList.contains("show")',
          };
    async function snapshot(page, kind) {
      const c = config(kind);
      return page.eval(
        "({index:" +
          c.index +
          ",playing:" +
          c.playing +
          ",mode:" +
          c.mode +
          ",playLabel:document.querySelector(" +
          JSON.stringify(c.play) +
          ').getAttribute("aria-label"),playText:document.querySelector(' +
          JSON.stringify(c.play) +
          ").textContent,slider:document.querySelector(" +
          JSON.stringify(c.slider) +
          ").value})",
      );
    }
    async function pause(page, kind) {
      const c = config(kind);
      if (await page.eval(c.playing)) await page.click(c.play);
    }
    async function controlsJourney(page, kind, total) {
      const c = config(kind);
      for (const width of [1280, 390, 320]) {
        await page.viewport(width);
        await page.send("Page.bringToFront");
        await page.eval(
          "document.querySelector(" +
            JSON.stringify(c.slider) +
            ').scrollIntoView({block:"center",behavior:"instant"})',
        );
        await page.settle();
        const layout = await page.eval(
          "(()=>{const e=document.querySelector(" +
            JSON.stringify(c.slider) +
            "),r=e.getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,rect:{x:r.x,y:r.y,width:r.width,height:r.height},hits:[-15,0,15].map(dy=>{const hit=document.elementFromPoint(r.x+r.width*.75,r.y+r.height/2+dy);return {dy,hit:hit?.id||hit?.tagName,isSlider:hit===e}})}})()",
        );
        evidence.layouts.push({ kind, ...layout });
        expect(
          kind +
            " " +
            width +
            "px slider has a 44px target and both near-track points hit it",
          () => {
            assert.ok(layout.rect.height >= 44, JSON.stringify(layout.rect));
            assert.ok(
              layout.hits.every((hit) => hit.isSlider),
              JSON.stringify(layout.hits),
            );
          },
        );
        expect(
          kind + " " + width + "px replay has no horizontal page overflow",
          () =>
            assert.ok(layout.scrollWidth <= width + 1, JSON.stringify(layout)),
        );
        await page.shot(kind + "-controls-" + width);
        if (width !== 1280) {
          await page.seek(c.slider);
          const before = await snapshot(page, kind);
          const point = {
            x: layout.rect.x + layout.rect.width * 0.75,
            y: layout.rect.y + layout.rect.height / 2 - 15,
          };
          await page.touch(point);
          const after = await snapshot(page, kind);
          evidence.touches.push({
            kind,
            width,
            offset: -15,
            point,
            before,
            after,
          });
          expect(
            kind +
              " " +
              width +
              "px touch 15px above track seeks the chosen frame",
            () => {
              assert.ok(after.mode);
              assert.ok(
                after.index > 0 && after.index < total,
                JSON.stringify(after),
              );
              assert.equal(after.playing, false);
            },
          );
        }
        save();
      }
      await page.viewport(390);
      await pause(page, kind);
      await page.seek(c.slider);
      const ax = await page.send("Accessibility.getFullAXTree");
      const controls = await page.eval(
        "[" +
          [c.prev, c.play, c.next, c.slider]
            .map((s) => "document.querySelector(" + JSON.stringify(s) + ")")
            .join(",") +
          '].map(e=>({tag:e.tagName,id:e.id,label:e.getAttribute("aria-label"),text:e.textContent}))',
      );
      evidence[kind + "AccessibleControls"] = {
        controls,
        ax: ax.nodes
          .filter((n) => ["slider", "button"].includes(n.role?.value))
          .map((n) => ({
            role: n.role.value,
            name: n.name?.value,
            backendDOMNodeId: n.backendDOMNodeId,
          })),
      };
      expect(
        kind +
          " icon buttons and progress slider have meaningful accessible labels",
        () => {
          assert.deepEqual(
            controls.map((x) => x.label),
            ["上一步", "播放复盘", "下一步", "复盘进度"],
          );
        },
      );
      await page.seek(c.slider, "End");
      const end = await snapshot(page, kind);
      expect(kind + " End key selects actual final frame", () =>
        assert.equal(end.index, total),
      );
      await page.seek(c.slider);
      await page.seek(c.slider, "ArrowRight");
      const right = await snapshot(page, kind);
      expect(kind + " native Home and ArrowRight select frame one", () =>
        assert.equal(right.index, 1),
      );
      await page.click(c.play);
      await until(
        () => page.eval(c.playing + "&&" + c.index + ">1"),
        kind + ": playback advancing",
      );
      const playing = await snapshot(page, kind);
      expect(kind + " playing button announces pause", () =>
        assert.equal(playing.playLabel, "暂停复盘"),
      );
      await page.click(c.prev);
      const stepped = await snapshot(page, kind);
      await sleep(600);
      const heldStep = await snapshot(page, kind);
      evidence.playback.push({
        kind,
        operation: "previous",
        before: playing,
        after: stepped,
        settled: heldStep,
      });
      expect(
        kind + " manual previous step pauses and keeps the selected frame",
        () => {
          assert.equal(stepped.playing, false);
          assert.equal(heldStep.index, stepped.index);
          assert.equal(heldStep.playing, false);
          assert.equal(stepped.playLabel, "播放复盘");
        },
      );
      await pause(page, kind);
      await page.seek(c.slider);
      await page.click(c.play);
      await until(
        () => page.eval(c.index + ">0"),
        kind + ": playback before Home",
      );
      await page.seek(c.slider);
      const sought = await snapshot(page, kind);
      await sleep(600);
      const heldSeek = await snapshot(page, kind);
      evidence.playback.push({
        kind,
        operation: "Home",
        after: sought,
        settled: heldSeek,
      });
      expect(kind + " manual Home seek pauses and holds frame zero", () => {
        assert.equal(sought.index, 0);
        assert.equal(sought.playing, false);
        assert.equal(heldSeek.index, 0);
        assert.equal(heldSeek.playing, false);
      });
      await pause(page, kind);
      await page.seek(c.slider, "End");
      await page.seek(c.slider, "ArrowLeft");
      await page.click(c.play);
      await until(
        () => page.eval(c.index + "===" + total),
        kind + ": final playback frame",
      );
      const atEnd = await snapshot(page, kind);
      evidence.playback.push({ kind, operation: "reaches end", after: atEnd });
      expect(
        kind + " playback stops immediately at final frame and announces play",
        () => {
          assert.equal(atEnd.playing, false);
          assert.equal(atEnd.playLabel, "播放复盘");
        },
      );
      await pause(page, kind);
      await page.click(c.play);
      const restarted = await snapshot(page, kind);
      evidence.playback.push({
        kind,
        operation: "replay from end",
        after: restarted,
      });
      expect(kind + " play at final frame restarts from zero", () => {
        assert.equal(restarted.index, 0);
        assert.equal(restarted.playing, true);
      });
      await pause(page, kind);
    }
    async function create(pair) {
      await pair[0].eval(
        'selectedGameType="GOMOKU";updatePlayerCountSelector();document.getElementById("room-player-count").value="2";createRoom()',
      );
      await until(
        () => pair[0].eval('gameState==="WAITING"&&!!roomId'),
        "waiting room",
      );
      const room = await pair[0].eval("roomId");
      await pair[1].eval(
        "joinSpecificRoom(" + JSON.stringify(room) + ',"GOMOKU")',
      );
      await until(
        async () =>
          (
            await Promise.all(pair.map((p) => p.eval('gameState==="PLAYING"')))
          ).every(Boolean),
        "both players started",
      );
      return {
        room,
        bySide: new Map(
          await Promise.all(
            pair.map(async (p) => [await p.eval("myStone"), p]),
          ),
        ),
      };
    }
    async function archive(room) {
      let rec;
      await until(async () => {
        rec = (await api("/api/games?gameType=GOMOKU&limit=50")).find(
          (r) => r.roomId === room,
        );
        return !!rec;
      }, "public archive");
      const detail = await api("/api/games/" + encodeURIComponent(rec.id));
      evidence.records.push(detail);
      return detail;
    }
    async function openArchive(page, rec) {
      await page.eval(
        "openRecordReplay(" + JSON.stringify(rec.id) + ',"GOMOKU")',
      );
      await until(
        () =>
          page.eval(
            'document.getElementById("replay-modal").open && !document.getElementById("rm-content").hidden',
          ),
        "open public archive",
      );
    }
    try {
      const a = await open("复盘控件甲"),
        b = await open("复盘控件乙"),
        pair = [a, b];
      const { room, bySide } = await create(pair);
      evidence.room = room;
      const moves = [
        [7, 3],
        [8, 3],
        [7, 4],
        [8, 4],
        [7, 5],
        [8, 5],
        [7, 6],
        [8, 6],
        [7, 7],
      ];
      for (let i = 0; i < moves.length; i++) {
        const side = await a.eval("currentTurn"),
          [row, col] = moves[i];
        await bySide.get(side).cell(row, col);
        await until(
          async () =>
            (
              await Promise.all(
                pair.map((p) => p.eval("moveCount===" + String(i + 1))),
              )
            ).every(Boolean),
          "real physical move " + (i + 1),
        );
        evidence.actions.push({ index: i + 1, side, row, col });
        save();
      }
      await until(
        async () =>
          (
            await Promise.all(
              pair.map((p) =>
                p.eval(
                  'gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")',
                ),
              ),
            )
          ).every(Boolean),
        "natural five-in-row win",
      );
      evidence.terminal = await a.eval(
        "({frames:window.__controlFrames,sent:window.__controlSent,history:replayMoves})",
      );
      expect(
        "nine physical Gomoku moves end naturally with a full nine-action archive",
        () => {
          assert.equal(evidence.actions.length, 9);
          assert.equal(evidence.terminal.history.length, 9);
          assert.equal(
            evidence.terminal.frames.filter((m) => m.type === "GAME_MOVE")
              .length,
            9,
          );
        },
      );
      await a.click("#btn-enter-replay");
      await controlsJourney(a, "room", 9);
      await a.click('.replay-controls button[onclick="exitReplay()"]');
      const rec = await archive(room);
      expect("public archive exactly matches the real room history", () =>
        assert.deepEqual(rec.moveHistory, evidence.terminal.history),
      );
      await openArchive(a, rec);
      await controlsJourney(a, "archive", 9);
      await a.click('.replay-modal-head button[onclick="closeRecordReplay()"]');
      for (const p of pair) {
        await p.eval("leaveRoom()");
        await until(() => p.eval('gameState==="LOBBY"'), "return to lobby");
      }
      const empty = await create(pair);
      await b.click("#surrender-btn");
      await until(
        () =>
          b.eval(
            'document.getElementById("confirm-dialog").classList.contains("show")',
          ),
        "zero-action surrender confirmation",
      );
      await b.click("#confirm-ok");
      await until(() => a.eval('gameState==="OVER"'), "zero-action game ended");
      await a.click("#btn-enter-replay");
      const roomEmpty = await a.eval(
        '[...document.querySelectorAll("#replay-prev-btn,#replay-play-btn,#replay-next-btn,#replay-slider,#replay-speed")].map(e=>({id:e.id,disabled:e.disabled}))',
      );
      evidence.roomEmpty = roomEmpty;
      expect("zero-action room disables step/play/seek/speed controls", () =>
        assert.ok(roomEmpty.length === 5 && roomEmpty.every((e) => e.disabled)),
      );
      await a.click('.replay-controls button[onclick="exitReplay()"]');
      const emptyRec = await archive(empty.room);
      await openArchive(a, emptyRec);
      const archiveEmpty = await a.eval(
        '[...document.querySelectorAll(".replay-modal-ctrl button,.replay-modal-ctrl input")].map(e=>({id:e.id,disabled:e.disabled}))',
      );
      evidence.archiveEmpty = archiveEmpty;
      expect(
        "zero-action public archive disables step/play/seek controls",
        () =>
          assert.ok(
            archiveEmpty.length === 4 && archiveEmpty.every((e) => e.disabled),
          ),
      );
      await a.click('.replay-modal-head button[onclick="closeRecordReplay()"]');
      evidence.browserErrors = browser.errors;
      save();
      assert.equal(
        evidence.productFailures.length,
        0,
        "product checks failed: " +
          evidence.productFailures.map((failure) => failure.label).join("; "),
      );
    } catch (error) {
      if (/^product checks failed:/.test(error.message)) {
        evidence.productAssertion = error.message;
      } else {
        evidence.journeyError = error.stack || error.message;
      }
      save();
      throw error;
    } finally {
      for (const page of pages) {
        try {
          await page.eval("if(ws)ws.close()");
        } catch (_) {}
      }
      for (const context of contexts) {
        try {
          await browser.send("Target.disposeBrowserContext", {
            browserContextId: context,
          });
        } catch (_) {}
      }
      for (const page of pages) {
        const index = browser.pages.indexOf(page);
        if (index >= 0) browser.pages.splice(index, 1);
      }
    }
  },
);
