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
