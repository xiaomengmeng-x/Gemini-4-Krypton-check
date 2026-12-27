# Arena AI Krypton mu?

> 🌐 [中文 / English](README-arena.md) · **Türkçe**

Arena savaş sayfasında Chrome Geliştirici Araçları'nı açın (Mac'te `⌘ Option J`, Windows'ta `Ctrl Shift J`), aşağıdaki kodu yapıştırıp bir kez kontrol etmek için Enter'a basın.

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
  if (hits.length) console.log('🟡 Krypton etiketi bulundu', hits);
  else if (names.length) console.log('🟢 Tanınan etiketlerde Krypton yok', names);
  else console.log('⚪ Bilinmiyor — anonim veya tanınmadı');
})();
```

**Anonim modeller doğrulanamaz.** Betik yalnızca görünür aday etiketleri kontrol eder; etiketleri kaçırabilir veya başka bir metni etiket sanabilir. Açıklama (reveal) sonrasında tekrar çalıştırın. Arka plandaki gerçek modeli doğrulayamaz.
