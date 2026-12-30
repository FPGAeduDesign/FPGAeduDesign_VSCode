// Pins of a board described by data: one card per peripheral, what is missing first, and a question for the next pin.
(() => {
    const TEXT = {
        es: { pending: 'Sin pin', other: 'Otros pines', ports: n => n === 1 ? '1 puerto' : n + ' puertos', count: (a, b) => `${a} de ${b} puertos`,
            search: 'Buscar puerto…', use: 'Usar', ask: 'Dónde conecto', touch: 'Toca una zona de la placa o elígelo en la lista.',
            suggested: 'sugerido', add: '+ Añadir señal a mano', empty: 'El Top no tiene puertos que asignar.', unknown: 'El Top no tiene un puerto con este nombre' },
        en: { pending: 'No pin yet', other: 'Other pins', ports: n => n === 1 ? '1 port' : n + ' ports', count: (a, b) => `${a} of ${b} ports`,
            search: 'Search port…', use: 'Use', ask: 'Where do I connect', touch: 'Touch a zone of the board or choose it in the list.',
            suggested: 'suggested', add: '+ Add a signal by hand', empty: 'The Top has no ports to assign.', unknown: 'The Top has no port with this name' }
    };
    const element = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) { node.className = className; }
        if (text !== undefined) { node.textContent = text; }
        return node;
    };
    const button = (className, text, onclick) => {
        const node = element('button', className, text);
        node.type = 'button';
        node.onclick = onclick;
        return node;
    };

    function create(api) {
        const tools = element('span'), list = element('div'), ask = element('div');
        tools.id = 'card-tools'; list.id = 'port-cards'; ask.id = 'port-ask';
        const search = element('input'), bar = element('span', 'card-progress'), fill = element('i'), count = element('span', 'card-count');
        search.type = 'search'; search.id = 'port-search';
        bar.append(fill);
        tools.append(search, bar, count);
        let asked, touched;
        search.oninput = () => filter();

        function filter() {
            const wanted = search.value.trim().toLowerCase();
            for (const card of list.querySelectorAll('.port-card')) {
                let shown = 0;
                for (const row of card.querySelectorAll('.port-row')) {
                    row.hidden = Boolean(wanted) && !row.dataset.name.toLowerCase().includes(wanted);
                    if (!row.hidden) { shown++; }
                }
                card.hidden = !shown;
            }
        }

        function render() {
            const state = api.state(), T = TEXT[state.language], { definition, entries, rows, editable } = state;
            search.placeholder = T.search;
            const suggestions = new Map();
            for (const item of globalThis.FpgaBoards?.propose(definition, entries.filter(entry => entry.inTop).map(entry => entry.name), rows) || []) {
                if (item.signal && !item.problem) { suggestions.set(item.port, item); }
            }
            const free = signal => !String(signal.pin).split(',').some(pin => state.owner(pin.trim()));
            const groups = new Map([['pending', { title: T.pending, items: [] }], ...definition.peripherals.map(item => [item.id, { title: item.name[state.language], items: [], peripheral: item }]), ['other', { title: T.other, items: [] }]]);
            for (const entry of entries) {
                const row = entry.index === null ? undefined : rows[entry.index];
                const pins = state.pinsIn(row?.location);
                const group = !pins.length ? 'pending' : state.peripheralOf(entry.name, row.location)?.id || 'other';
                groups.get(group).items.push({ ...entry, row, pins });
            }
            const pending = groups.get('pending').items;
            if (!pending.some(item => item.name === asked)) { asked = pending[0]?.name; touched = undefined; }

            const inTop = entries.filter(entry => entry.inTop), ready = inTop.filter(entry => entry.index !== null && state.pinsIn(rows[entry.index].location).length);
            bar.hidden = count.hidden = !state.topPorts;
            fill.style.width = (inTop.length ? 100 * ready.length / inTop.length : 0) + '%';
            count.textContent = T.count(ready.length, inTop.length) + (inTop.length && ready.length === inTop.length ? ' ✓' : '');

            const cards = [];
            for (const [id, group] of groups) {
                if (!group.items.length) { continue; }
                const card = element('section', 'port-card' + (id === 'pending' ? ' pending' : '') + (id === state.chosen ? ' selected' : ''));
                card.dataset.group = id;
                const head = element('header');
                const facts = [T.ports(group.items.length), ...new Set(group.items.flatMap(item => [item.row?.standard?.replace('LVCMOS33D', '3,3 V dif.').replace('LVCMOS33', '3,3 V').replace('LVCMOS18', '1,8 V'), item.row?.pullMode]).filter(Boolean))];
                head.append(element('b', '', group.title), element('small', '', facts.join(' · ')));
                if (group.peripheral) { head.onclick = () => api.choose(id); }
                card.append(head);
                for (const item of group.items) {
                    const suggestion = suggestions.get(item.name);
                    const line = element('div', 'port-row' + (item.index !== null && item.index === state.selected ? ' selected' : '') + (item.inTop ? '' : ' unknown') + (id === 'pending' && item.name === asked ? ' asked' : ''));
                    line.dataset.name = item.name;
                    if (!item.inTop) { line.title = T.unknown; }
                    line.onclick = () => {
                        if (id === 'pending') { asked = item.name; touched = undefined; }
                        api.select(item.index, group.peripheral?.id);
                    };
                    line.append(element('code', '', item.name || '?'), element('span', 'port-arrow', '→'));
                    if (editable) { line.append(api.pinSelect(item.name, item.index, item.row?.location)); }
                    else { line.append(element('span', '', item.pins.join(', '))); }
                    if (id !== 'pending') { line.append(element('span', 'port-ok', '✓')); }
                    else if (suggestion && editable) {
                        const use = button('port-use', T.use + ' ' + suggestion.signal.silk, event => { event.stopPropagation(); api.assign(item.name, item.index, suggestion.signal.pin); });
                        line.append(use);
                    } else { line.append(element('span', 'port-miss', '!')); }
                    card.append(line);
                }
                cards.push(card);
            }
            if (!cards.length && state.topPorts) { cards.push(element('p', '', T.empty)); }
            if (editable) { cards.push(button('port-add', T.add, () => api.addSignal())); }
            list.replaceChildren(...cards);
            filter();

            // The question for the next port without pin: what fits its name, or what the touched zone offers.
            ask.replaceChildren();
            const item = pending.find(entry => entry.name === asked);
            ask.hidden = !item || !editable || !item.name;
            if (ask.hidden) { return; }
            const title = element('b', '', `¿${T.ask} `.replace(/^¿(?=Where)/, ''));
            title.append(element('code', '', item.name), '?');
            const suggestion = suggestions.get(item.name);
            const peripheral = definition.peripherals.find(entry => entry.id === touched) || suggestion?.peripheral;
            const choices = element('div', 'ask-choices');
            const offered = (peripheral?.signals || []).filter(free);
            if (suggestion && (!touched || touched === suggestion.peripheral.id)) { offered.sort((a, b) => Number(b.silk === suggestion.signal.silk) - Number(a.silk === suggestion.signal.silk)); }
            for (const signal of offered.slice(0, 12)) {
                const best = signal.silk === suggestion?.signal.silk;
                choices.append(button(best ? 'ask-best' : '', `${signal.silk} · ${signal.pin}${best ? ' (' + T.suggested + ')' : ''}`, () => api.assign(item.name, item.index, signal.pin)));
            }
            ask.append(title, element('small', '', T.touch), choices);
        }

        return {
            tools, list, ask, render,
            /** A zone of the photo was touched: it answers the question with that peripheral. */
            touch(id) { touched = id; render(); }
        };
    }
    globalThis.FpgaCards = { create };
})();
