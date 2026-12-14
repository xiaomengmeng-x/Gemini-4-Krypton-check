# Arena AI 模型代号监控 ｜ Arena AI Model ID Monitor

想知道 Arena 页面有没有出现 Neon-R 或 Krypton？把下方 JavaScript 粘贴到浏览器控制台。普通 Neon 也会显示。每条消息会标明来源，方便你区分页面标签和响应字段。

Paste the JavaScript below into your browser console to look for Neon-R, Krypton, and other model names. Each result identifies its source, including standard Neon matches.

## 使用方法 ｜ Quick start

1. 打开 [Arena](https://arena.ai/) 聊天页，在发送消息前按 **⌘ + Option + J**（Mac）或 **Ctrl + Shift + J**（Windows / Linux）打开 Chrome 控制台。
2. 复制下方完整代码块，粘贴到 Console，按回车。看到「监控中」后正常聊天。可以在控制台筛选框输入 `[Arena`。
3. 输入 `__arenaModelWatch.stop()` 或刷新网页即可停止。**只关闭控制台会继续监控**。刷新后需重新粘贴。重复粘贴会先停掉上一份。

**English**

1. Open [Arena](https://arena.ai/) in Chrome. Before sending a message, press **⌘ + Option + J** on macOS or **Ctrl + Shift + J** on Windows or Linux.
2. Paste the entire code block into Console and press Return. Once “Monitoring” appears, chat as usual. Filter console output by `[Arena` if needed.
3. Run `__arenaModelWatch.stop()` or reload the page to stop. **Closing DevTools alone leaves the monitor running.** Paste again after a reload. Running the script twice replaces the prior instance.

## 结果说明 ｜ Reading the results

| 标记 | 中文 | English |
|---|---|---|
| 🟢 | 读到了名称，未见 Krypton 字样 | A name was found without a Krypton match |
| 🟡 | Neon-R 或其他 Neon 名称，值得核对 | Neon-R or another Neon label worth checking |
| 🚨 | 名称或代号含 Krypton | The name or ID contains Krypton |
| ⚪ | 未读到可识别名称，暂时无法判断 | No readable name yet |

**界面 / UI** 表示页面上的候选标签。**请求 / Request #** 表示本次运行中匹配的请求序号，后面附带读到的字段名。一个请求可能有多个名称。请求序号与 Arena 会话 ID 无关。

**UI** marks a possible model label on the page. **Request #** identifies a matching request in this run and shows the field name when available. One request can yield several names. These numbers are local counters.

根据 [Arena 的 Battle 模式说明](https://help.arena.ai/articles/4489017547-how-to-use-battle-mode)，匿名对战通常在投票后才揭晓模型名。投票后如未自动更新，可执行 `__arenaModelWatch.scan()` 重新检查界面。出现 Neon-R 或 Krypton 字样都无法证明服务端使用了哪一组权重。

[Arena’s Battle Mode guide](https://help.arena.ai/articles/4489017547-how-to-use-battle-mode) explains that model names are revealed after voting. If the display does not update, run `__arenaModelWatch.scan()` to rescan the page. Labels alone cannot establish which model weights served a response.

## 复制到浏览器控制台 ｜ Paste into the browser console

```js
(() => {
  'use strict';
  if (!/(^|\.)(arena\.ai|lmarena\.ai)$/i.test(location.hostname)) {
    console.warn('请在 Arena 聊天页运行 / Run on an Arena chat page');
    return;
  }
  const key = '__arenaModelWatch';
  window[key]?.stop?.();
  const original = window.fetch, readers = new Set();
  let active = true, seq = 0, timer, last = '', path = location.pathname;
  const log = (tag, text) => {
    if (active) console.log('[Arena ' + new Date().toLocaleTimeString() + '] ' + tag + ' | ' + text);
  };
  const clean = v => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  const opaque = /^(?:[\da-f-]{24,}|\d+|unknown|anonymous|auto|(?:assistant|model)[ _-]?[ab12])$/i;
  function show(tag, value) {
    const s = clean(value);
    if (!s || s.length > 120 || opaque.test(s)) return false;
    const result = /krypton/i.test(s) ? '🚨 含 Krypton / Krypton detected'
      : /neon[ _-]+r\b/i.test(s) ? '🟡 Neon-R，未见 Krypton / No Krypton match'
      : /neon/i.test(s) && !/^(?:google[ /-]+)?gemini[ -]*4[ -]*neon(?:[ (/-]+(?:extra|xhigh|high|medium|low)\)?)?$/i.test(s)
        ? '🟡 其他 Neon 名称 / Other Neon label'
        : '🟢 未见 Krypton / No Krypton match';
    log(tag, result + ' | ' + s);
    return true;
  }

  // Read visible, short model labels. Exclude the transcript and open model lists.
  function scan() {
    if (!active) return;
    const names = new Set();
    const selector = 'button,[role=combobox],[data-testid*="model" i],[data-model-name],h2,h3,header span,[class*="model-name" i]';
    for (const el of document.querySelectorAll(selector)) {
      if (el.closest('aside,nav,[role=listbox],[role=menu],[role=dialog],pre,code,article p,[contenteditable=true],.prose') ||
          !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
      const s = clean(el.innerText || el.getAttribute('aria-label'));
      if (s.length <= 95 && /^(?:(?:google|openai|anthropic)[ /-]+)?(?:gemini|krypton|neon|gpt|claude|grok|deepseek|qwen|llama|mistral|kimi|glm|o[134])(?:[ .:_/-]|$)/i.test(s)) names.add(s);
    }
    const signature = JSON.stringify([...names]);
    if (signature === last && path === location.pathname) return;
    last = signature;
    path = location.pathname;
    if (!names.size) log('界面 / UI', '⚪ 暂无可识别名称 / No recognized label yet');
    for (const name of names) show('界面 / UI', name);
  }
  const observer = new MutationObserver(() => {
    if (!timer) timer = setTimeout(() => { timer = null; scan(); }, 450);
  });

  // Inspect structured response metadata only. Never parse message text as JSON.
  function extract(obj, add, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 5) return;
    if (Array.isArray(obj)) {
      for (const item of obj.slice(0, 12)) extract(item, add, depth + 1);
      return;
    }
    if (/^(user|system)$/i.test(obj.role)) return;
    for (const [field, value] of Object.entries(obj)) {
      if (/^(?:(?:actual|resolved|response|selected)_?)?model(?:_?(?:name|id|slug|version|displayName))?[AB]?$/i.test(field)) {
        if (typeof value === 'string') add(value, field);
        else if (value && typeof value === 'object')
          for (const k of ['name','displayName','slug','modelName','id']) add(value[k], field + '.' + k);
      } else if (/^(data|metadata|meta|response|result|message|assistantMessage|choices|participants|battle|left|right|modelInfo|providerMetadata)$/i.test(field)) {
        extract(value, add, depth + 1);
      }
    }
  }
  async function inspect(response, tag) {
    if (!active) return;
    if (!response.ok) return log(tag, 'HTTP ' + response.status);
    const seen = new Set();
    let reader;
    function add(value, field) {
      const s = clean(value);
      if (!seen.has(s) && show(tag + ' · ' + field, s)) seen.add(s);
    }
    function parse(line) {
      const s = line.trim().replace(/^(?:data:|[a-z0-9]:)\s*/i, '');
      if (s[0] !== '{' && s[0] !== '[') return;
      try { extract(JSON.parse(s), add); } catch {}
    }
    try {
      if (!response.body) return;
      reader = response.clone().body.getReader();
      readers.add(reader);
      const decoder = new TextDecoder();
      let pending = '', size = 0;
      while (active) {
        const {done, value} = await reader.read();
        if (done) { parse(pending + decoder.decode()); break; }
        size += value.byteLength;
        if (size > 4194304) break;
        const lines = (pending + decoder.decode(value, {stream:true})).split(/\r?\n/);
        pending = lines.pop();
        for (const line of lines) parse(line);
      }
    } finally {
      if (reader) { readers.delete(reader); reader.cancel().catch(() => {}); }
      if (!seen.size) log(tag, '⚪ 未读到模型名，无法判断 / No readable model ID');
    }
  }
  function watchFetch(input, init) {
    const result = Reflect.apply(original, this, arguments);
    try {
      const url = new URL(input?.url || input, location.href);
      const method = (init?.method || input?.method || 'GET').toUpperCase();
      if (active && method === 'POST' && /(^|\.)(arena\.ai|lmarena\.ai)$/i.test(url.hostname) &&
          /(?:stream|completion|generation|conversation|battle|chat|message|reveal)/i.test(url.pathname) &&
          !/(?:analytics|telemetry|feedback|history|list|delete|report|tracking)/i.test(url.pathname)) {
        const tag = '请求 / Request #' + (++seq);
        log(tag, '已检测到请求 / Request detected');
        result.then(r => inspect(r, tag), () => log(tag, '请求失败 / Request failed')).catch(() => {});
      }
    } catch {}
    return result;
  }
  function stop() {
    active = false;
    observer.disconnect();
    clearTimeout(timer);
    for (const r of readers) r.cancel().catch(() => {});
    if (window.fetch === watchFetch) window.fetch = original;
    if (window[key]?.stop === stop) delete window[key];
    console.log('[Arena] 已停止 / Stopped');
  }
  window[key] = {stop, scan: () => { last = ''; scan(); }};
  window.fetch = watchFetch;
  observer.observe(document.documentElement, {childList:true, subtree:true, characterData:true});
  log('监控中 / Monitoring', '停止 / Stop: __arenaModelWatch.stop()');
  scan();
})();
```

## 范围与验证 ｜ Scope and validation

脚本临时包装本页的 `fetch`，读取匹配的 Arena POST 响应副本，扫描前 4 MiB 内的单行 JSON 或流式事件，并观察部分可见标签。只在控制台打印候选模型字段与状态。脚本不主动发请求、不自动投票、不保存聊天记录。界面文字可能误匹配，字段也可能只代表所选模型。WebSocket、XHR、其他标签页、页面已缓存的请求函数以及未识别的格式可能漏报。

The script temporarily wraps this tab’s `fetch`, checks single-line JSON or streamed events within the first 4 MiB of matching Arena POST responses, and watches selected visible labels. It logs candidate model fields and status locally. It sends no requests of its own, casts no votes, and saves no chat history. UI text can produce false matches. Fields may identify only the selected model. WebSockets, XHR, other tabs, previously cached fetch functions, and unfamiliar formats may be missed.

Chrome 模拟测试已覆盖普通 Neon、Neon-R、Krypton、匿名 ID、页面更新、响应正文完整性与停止恢复。测试浏览器访问 Arena 时遇到验证页，未验证真实聊天的当前字段。上述模型名均为测试样例。

Chrome tests used simulated Neon, Neon-R, Krypton, and anonymous IDs. They also checked UI updates, response integrity, and restoration of the original fetch function. A verification page prevented live chat testing. These names are test examples.
