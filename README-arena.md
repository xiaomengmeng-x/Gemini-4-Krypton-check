# Arena AI 是 Krypton 吗？｜ Is it Krypton?

> 🌐 **中文 / English** · [Türkçe](README-arena.tr.md)

在 Arena 对战页打开 Chrome 控制台（Mac 按 `⌘ Option J`，Windows 按 `Ctrl Shift J`），粘贴下面一段代码，回车检查一次。

Open Chrome DevTools on the Arena battle page with `⌘ Option J` on Mac or `Ctrl Shift J` on Windows. Paste the code below and press Enter to check once.

```js
(() => {
  const labels = new Set();
  const selector = 'button,h2,h3,[data-model-name],[data-testid*="model" i],[class*="model-name" i]';
  for (const el of document.querySelectorAll(selector)) {
    if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') continue;
    if (el.closest('aside,nav,pre,code,.prose,[role=menu],[role=listbox],[role=dialog],[contenteditable=true]')) continue;
    const name = (el.innerText || '').trim();
    if (name.length > 80 || name.includes('\n')) continue;
    if (/^(?:(?:model|assistant) [ab]\s*[:：-]\s*)?(?:(?:google|openai|anthropic)[ /-]+)?(?:gemini|krypton|neon|gpt|claude|grok|deepseek|qwen|llama|mistral|kimi|glm)(?:[ .:_/-]|$)/i.test(name)) labels.add(name);
  }
  const names = [...labels];
  const hits = names.filter(s => /(?:^|[^a-z0-9])krypton(?:$|[^a-z0-9])/i.test(s));
  if (hits.length) console.log('🟡 发现 Krypton 标签 / Krypton label found', hits);
  else if (names.length) console.log('🟢 已识别的标签中未见 Krypton / No Krypton in recognized labels', names);
  else console.log('⚪ 无法判断，模型匿名或未识别 / Unknown — anonymous or unrecognized');
})();
```

**匿名时无法确认。** 脚本只检查可见的候选模型标签，可能漏掉或误认页面文字。投票揭晓后可以再运行一次。它无法验证后台模型身份。

**Anonymous models cannot be confirmed.** The script checks visible candidate labels only. It can miss labels or mistake other text for a label. Run it again after the reveal. It cannot verify the underlying model.
