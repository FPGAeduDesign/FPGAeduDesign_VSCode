/* One translator for the extension host and the webviews: Spanish is the language of the code; the dictionary maps it to another one. */
(function (root) {
    const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    function createTranslator(dictionary) {
        const exact = new Map(Object.entries(dictionary).map(([key, value]) => [key.trim(), value.trim()]));
        const keys = [...exact.keys()].sort((a, b) => b.length - a.length);
        const patterns = keys.filter(key => /\{\d\}/.test(key)).map(key => {
            const order = [...key.matchAll(/\{(\d)\}/g)].map(match => match[1]);
            return { regex: new RegExp('^' + key.split(/\{\d\}/).map(escape).join('([\\s\\S]*?)') + '$'), order, value: exact.get(key) };
        });
        // Sentences built by concatenation ("Ruta de " + tool): whole words at the start or the end.
        const fragments = keys.filter(key => key.length >= 7 && !/\{\d\}/.test(key));
        const cache = new Map();
        function translate(text, depth) {
            const lead = /^\s*/.exec(text)[0], tail = /\s*$/.exec(text.slice(lead.length))[0];
            const core = text.slice(lead.length, text.length - tail.length);
            if (!core || depth > 4) { return text; }
            let result = exact.get(core);
            if (result === undefined) {
                for (const pattern of patterns) {
                    const match = pattern.regex.exec(core);
                    if (match) { result = pattern.value.replace(/\{(\d)\}/g, (_, index) => translate(match[pattern.order.indexOf(index) + 1] || '', depth + 1)); break; }
                }
            }
            if (result === undefined && core.includes(' · ')) {
                const parts = core.split(' · '), done = parts.map(part => translate(part, depth + 1));
                if (done.some((part, i) => part !== parts[i])) { result = done.join(' · '); }
            }
            if (result === undefined) {
                const start = fragments.find(key => core.startsWith(key) && /^[\s:.,(]/.test(core.slice(key.length) || 'x') );
                if (start) { result = exact.get(start) + translate(core.slice(start.length), depth + 1); }
                else {
                    const end = fragments.find(key => core.endsWith(key) && /[\s(]$/.test(core.slice(0, -key.length)));
                    if (end) { result = translate(core.slice(0, -end.length), depth + 1) + exact.get(end); }
                }
            }
            return result === undefined ? text : lead + result + tail;
        }
        return text => {
            if (typeof text !== 'string' || !text || text.length > 2000) { return text; }
            let result = cache.get(text);
            if (result === undefined) { result = translate(text, 0); if (cache.size > 4000) { cache.clear(); } cache.set(text, result); }
            return result;
        };
    }
    /** Translate what the page shows now and whatever is added later. Source code and logs are left alone. */
    function start(dictionary) {
        const tr = createTranslator(dictionary), done = new WeakMap(), attributes = ['title', 'placeholder', 'aria-label', 'alt'];
        const skip = element => element && element.closest('pre,code,textarea,script,style');
        const text = node => {
            if (skip(node.parentElement) || done.get(node) === node.nodeValue) { return; }
            const value = tr(node.nodeValue);
            done.set(node, value);
            if (value !== node.nodeValue) { node.nodeValue = value; }
        };
        const element = node => {
            for (const name of attributes) {
                const old = node.getAttribute(name);
                if (old) { const value = tr(old); if (value !== old) { node.setAttribute(name, value); } }
            }
        };
        const walk = node => {
            if (node.nodeType === 3) { text(node); return; }
            if (node.nodeType !== 1 || skip(node)) { return; }
            element(node); node.childNodes.forEach(walk);
        };
        const run = () => {
            walk(document.body);
            new MutationObserver(records => {
                for (const record of records) {
                    if (record.type === 'childList') { record.addedNodes.forEach(walk); }
                    else if (record.type === 'characterData') { text(record.target); }
                    else if (!skip(record.target)) { element(record.target); }
                }
            }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes });
        };
        if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', run); } else { run(); }
        return tr;
    }
    const api = { createTranslator, start };
    if (typeof module === 'object' && module.exports) { module.exports = api; } else { root.FpgaeduI18n = api; }
})(typeof globalThis === 'object' ? globalThis : this);
