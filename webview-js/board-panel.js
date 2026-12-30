// Boards described by data (resources/boards): clickable photo, pin assignment by peripheral and automatic assignment.
(() => {
    const TEXT = {
        es: {
            auto: 'Asignación automática', sharedTitle: 'Pines compartidos', done: 'Todos los puertos ya tienen pin.', group: 'Asignar grupo', apply: 'Aplicar', cancel: 'Cancelar', searching: 'Buscando los puertos del Top…',
            proposal: 'Propuesta de pines', nothing: 'Ningún puerto del Top coincide con los nombres de esta placa.',
            noPorts: 'No se pudieron leer los puertos. Elige un Top y guarda el proyecto.', unmatched: 'Sin pin propuesto', free: 'sin asignar',
            assigned: 'ya tiene pin', taken: 'pin ocupado por', also: 'también cableado a', fix: 'Corregir', added: 'Se añadieron con los nombres de la placa.',
            wrong: (name, has, pin, want) => `${name}: ${has} no corresponde al banco del pin ${pin} (${want}).`,
            shared: (name, pin, uses) => `${name} · pin ${pin}: ${uses} comparten ese pin.`,
            pull: (name, pin, mode) => `${name}: el pin ${pin} necesita ${mode} en esta placa.`, hint: 'Elige un periférico en la foto o en la lista.'
        },
        en: {
            auto: 'Automatic assignment', sharedTitle: 'Shared pins', done: 'Every port already has a pin.', group: 'Assign group', apply: 'Apply', cancel: 'Cancel', searching: 'Reading the Top ports…',
            proposal: 'Proposed pins', nothing: 'No Top port matches the names of this board.',
            noPorts: 'The ports could not be read. Choose a Top and save the project.', unmatched: 'No pin proposed', free: 'not assigned',
            assigned: 'already has a pin', taken: 'pin used by', also: 'also wired to', fix: 'Fix', added: 'Added with the board names.',
            wrong: (name, has, pin, want) => `${name}: ${has} does not match the bank of pin ${pin} (${want}).`,
            shared: (name, pin, uses) => `${name} · pin ${pin}: ${uses} share that pin.`,
            pull: (name, pin, mode) => `${name}: pin ${pin} needs ${mode} on this board.`, hint: 'Choose a peripheral on the photo or in the list.'
        }
    };
    const pinsOf = location => String(location || '').split(',').map(pin => pin.trim()).filter(pin => /^\d+$/.test(pin));

    /** Which signal of the board each Top port asks for, by its name. */
    function match(board, ports) {
        const names = new Set(ports.map(port => port.toLowerCase()));
        const scalar = new Map(), vectors = new Map();
        for (const peripheral of board.peripherals) {
            for (const signal of peripheral.signals) {
                for (const name of [signal.name, ...(signal.aliases || [])]) { scalar.set(name.toLowerCase(), { peripheral, signal }); }
            }
            for (const [base, synonyms] of Object.entries(peripheral.vectors || {})) {
                for (const name of [base, ...synonyms]) { vectors.set(name, { peripheral, base }); }
            }
        }
        const indexed = (name, index) => {
            const vector = vectors.get(name);
            const signal = vector && vector.peripheral.signals.find(item => item.name === `${vector.base}[${index}]`);
            return signal ? { peripheral: vector.peripheral, signal } : undefined;
        };
        return ports.map(port => {
            const name = port.toLowerCase();
            let found = scalar.get(name);
            const bit = /^(.*)\[(\d+)\]$/.exec(name), numbered = /^(.*?[a-z])_?(\d+)$/.exec(name);
            if (!found && bit) { found = indexed(bit[1], Number(bit[2])); }
            // led0, led1… count from zero when there is a zero; btn1, btn2… from one.
            if (!found && numbered) { found = indexed(numbered[1], Number(numbered[2]) - (names.has(numbered[1] + '0') || names.has(numbered[1] + '_0') ? 0 : 1)); }
            if (!found && vectors.has(name)) { found = indexed(name, 0); }
            return { port, ...found };
        });
    }

    /** The match plus what stops it: the port already has a pin, or another signal took it. */
    function propose(board, ports, rows) {
        const taken = new Map();
        for (const row of rows) { for (const pin of pinsOf(row.location)) { taken.set(pin, row.name); } }
        return match(board, ports).map(item => {
            if (!item.signal) { return item; }
            const row = rows.find(entry => entry.name === item.port);
            if (row && pinsOf(row.location).length) { return { ...item, problem: 'assigned' }; }
            const busy = pinsOf(item.signal.pin).find(pin => taken.has(pin));
            if (busy) { return { ...item, problem: 'taken', by: taken.get(busy) }; }
            for (const pin of pinsOf(item.signal.pin)) { taken.set(pin, item.port); }
            return item;
        });
    }

    /** Every place each pin is wired to; the GPIO header only repeats them, so it is left out. */
    function wiring(board) {
        const uses = new Map();
        for (const peripheral of board.peripherals) {
            if (peripheral.id === 'gpio') { continue; }
            for (const signal of peripheral.signals) {
                for (const pin of pinsOf(signal.pin)) { uses.set(pin, [...(uses.get(pin) || []), signal.silk]); }
            }
        }
        return uses;
    }
    const signalAt = (board, pin) => board.peripherals.filter(item => item.id !== 'gpio').concat(board.peripherals.filter(item => item.id === 'gpio'))
        .flatMap(item => item.signals).find(signal => pinsOf(signal.pin).includes(String(pin)));

    /** As the constraints editor names it. */
    const pullOf = signal => signal?.pull === 'DOWN' ? 'Pull Down' : signal?.pull === 'UP' ? 'Pull Up' : '';

    function create(api) {
        let board, language = 'es', view, chosen, waiting, sharedOpen = false;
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
        const T = () => TEXT[language];
        const root = element('div');
        root.id = 'board-panel';
        const bar = element('div', 'panel-bar'), chips = element('div', 'panel-chips'), warnings = element('div', 'panel-warnings');
        const detail = element('div', 'panel-detail'), proposal = element('div', 'panel-proposal');
        root.append(bar, proposal, warnings, chips, detail);
        // The editor can lift the proposal and the automatic button above its table, next to the ports.
        api.proposalSlot?.append(proposal);
        api.anchor.after(root);

        function apply(items) {
            api.apply(items.map(item => ({ name: item.port, location: item.signal.pin, standard: item.signal.io || '', drive: item.signal.drive || '', pullMode: pullOf(item.signal) })));
        }

        function showProposal(items) {
            proposal.replaceChildren(element('h4', '', T().proposal));
            const usable = items.filter(item => item.signal), checks = [];
            if (!usable.length) { proposal.append(element('p', '', T().nothing)); }
            for (const item of usable) {
                const line = element('label', 'panel-line'), check = element('input');
                check.type = 'checkbox';
                check.checked = !item.problem;
                check.disabled = Boolean(item.problem);
                checks.push([check, item]);
                const reason = item.problem === 'assigned' ? T().assigned : item.problem === 'taken' ? `${T().taken} ${item.by}` : item.signal.io || '';
                line.append(check, element('span', 'panel-name', item.port), element('span', '', `${item.signal.silk} · pin ${item.signal.pin}`), element('small', item.problem === 'taken' ? 'panel-bad' : '', reason));
                proposal.append(line);
            }
            if (usable.length && usable.every(item => item.problem === 'assigned')) { proposal.append(element('p', '', T().done)); }
            const missing = items.filter(item => !item.signal).map(item => item.port);
            if (missing.length) { proposal.append(element('small', '', `${T().unmatched}: ${missing.join(', ')}`)); }
            const actions = element('div', 'panel-actions');
            if (usable.some(item => !item.problem)) {
                actions.append(button('panel-main', T().apply, () => { apply(checks.filter(([check]) => check.checked).map(([, item]) => item)); proposal.replaceChildren(); }));
            }
            actions.append(button('', T().cancel, () => proposal.replaceChildren()));
            proposal.append(actions);
        }

        /** Every port, or only those of one peripheral; a group nobody asked for is added with the board's names. */
        function assign(peripheral) {
            waiting = ports => {
                const items = propose(board, ports, api.rows()).filter(item => !peripheral || item.peripheral === peripheral);
                if (peripheral && !items.length) {
                    const names = peripheral.signals.map(signal => ({ port: signal.name, signal }));
                    const rows = api.rows();
                    const free = names.filter(item => !rows.some(row => row.name === item.port || pinsOf(row.location).some(pin => pinsOf(item.signal.pin).includes(pin))));
                    apply(free);
                    proposal.replaceChildren(element('p', '', T().added));
                } else if (!ports.length) {
                    proposal.replaceChildren(element('p', '', T().noPorts));
                } else { showProposal(items); }
            };
            proposal.replaceChildren(element('p', '', T().searching));
            api.requestPorts();
        }

        function showDetail() {
            detail.replaceChildren();
            const peripheral = board.peripherals.find(item => item.id === chosen);
            if (!peripheral) { detail.append(element('small', '', T().hint)); return; }
            const head = element('div', 'panel-head');
            head.append(element('h4', '', peripheral.name[language]));
            if (api.editable()) { head.append(button('panel-main', T().group, () => assign(peripheral))); }
            detail.append(head);
            if (peripheral.note) { detail.append(element('p', '', peripheral.note[language])); }
            const uses = wiring(board), rows = api.rows();
            for (const signal of peripheral.signals) {
                const owner = rows.find(row => pinsOf(row.location).some(pin => pinsOf(signal.pin).includes(pin)));
                const other = (uses.get(pinsOf(signal.pin)[0]) || []).filter(silk => silk !== signal.silk);
                const line = button('panel-signal' + (owner ? ' used' : ''), undefined, () => {
                    if (!signal.pin.includes(',')) { api.selectPin(Number(signal.pin)); }
                });
                line.dataset.pin = signal.pin;
                line.append(element('b', '', signal.silk), element('span', '', 'pin ' + signal.pin), element('small', '', signal.io ? signal.io.replace('LVCMOS18', '1,8 V').replace('LVCMOS33', '3,3 V') : ''),
                    element('span', 'panel-name', owner ? owner.name : T().free), element('small', '', other.length ? `${T().also} ${other.join(', ')}` : ''));
                detail.append(line);
            }
        }

        function showWarnings() {
            warnings.replaceChildren();
            const uses = wiring(board), shared = [];
            api.rows().forEach((row, index) => {
                for (const pin of pinsOf(row.location)) {
                    const signal = signalAt(board, pin);
                    if (signal && signal.io && /^LVCMOS/.test(row.standard || '') && row.standard !== signal.io) {
                        const line = element('div', 'panel-warning panel-bad', T().wrong(row.name, row.standard, pin, signal.io));
                        if (api.editable()) { line.append(button('', T().fix, () => api.setOption(index, 'standard', signal.io))); }
                        warnings.append(line);
                    }
                    if (pullOf(signal) && row.pullMode !== pullOf(signal)) {
                        const line = element('div', 'panel-warning panel-bad', T().pull(row.name, pin, pullOf(signal)));
                        if (api.editable()) { line.append(button('', T().fix, () => api.setOption(index, 'pullMode', pullOf(signal)))); }
                        warnings.append(line);
                    }
                    if ((uses.get(pin) || []).length > 1) { shared.push(T().shared(row.name, pin, uses.get(pin).join(' · '))); }
                }
            });
            if (shared.length) {
                const group = element('details', 'panel-shared');
                group.open = sharedOpen;
                group.ontoggle = () => { sharedOpen = group.open; };
                group.append(element('summary', '', `${T().sharedTitle} (${shared.length})`), ...shared.map(text => element('div', 'panel-warning', text)));
                warnings.append(group);
            }
        }

        function showView() {
            const current = board.views.find(item => item.id === view);
            api.show(current);
            const zones = board.peripherals.filter(item => item.zones && item.zones[view]).flatMap(peripheral => {
                const area = peripheral.zones[view], rects = Array.isArray(area[0]) ? area : [area], scale = 600 / current.size[0];
                return rects.map(([x, y, width, height]) => {
                    const zone = button('board-zone' + (peripheral.id === chosen ? ' selected' : ''), undefined, () => choose(peripheral.id));
                    zone.dataset.peripheral = peripheral.id;
                    zone.title = peripheral.name[language];
                    zone.setAttribute('aria-label', zone.title);
                    Object.assign(zone.style, { left: x * scale + 'px', top: y * scale + 'px', width: width * scale + 'px', height: height * scale + 'px' });
                    return zone;
                });
            });
            api.zones.replaceChildren(...zones);
            for (const tab of bar.querySelectorAll('[data-view]')) { tab.setAttribute('aria-pressed', String(tab.dataset.view === view)); }
        }

        function choose(id, silent) {
            chosen = id;
            const peripheral = board.peripherals.find(item => item.id === id);
            // A peripheral that only exists on the other side turns the board over.
            if (peripheral.zones && !peripheral.zones[view]) { view = Object.keys(peripheral.zones)[0]; }
            showView();
            for (const chip of chips.children) { chip.setAttribute('aria-pressed', String(chip.dataset.peripheral === id)); }
            showDetail();
            if (!silent) { api.chosen?.(id); }
        }

        return {
            /** Marks a peripheral without answering back to the editor. */
            highlight(id) { if (board && id && id !== chosen) { choose(id, true); } },
            /** Shows a board, or hides the panel when the board is not described by data. */
            setBoard(definition, chosenLanguage) {
                board = definition; language = chosenLanguage === 'en' ? 'en' : 'es'; waiting = undefined; chosen = undefined;
                root.hidden = !board;
                api.autoSlot?.replaceChildren(); proposal.replaceChildren();
                if (!board) { api.zones.replaceChildren(); return; }
                view = board.views[0].id;
                bar.replaceChildren(...board.views.map(item => {
                    const tab = button('panel-tab', item.name[language], () => { view = item.id; showView(); });
                    tab.dataset.view = item.id;
                    return tab;
                }));
                // A single side needs no tab.
                bar.hidden = board.views.length < 2 && Boolean(api.autoSlot);
                if (api.editable()) { (api.autoSlot || bar).append(button('panel-main panel-auto', T().auto, () => { assign(); proposal.scrollIntoView?.({ block: 'nearest' }); })); }
                chips.replaceChildren(...board.peripherals.map(peripheral => {
                    const chip = button('panel-chip', peripheral.name[language], () => choose(peripheral.id));
                    chip.dataset.peripheral = peripheral.id;
                    return chip;
                }));
                proposal.replaceChildren();
                showView();
                this.refresh();
            },
            refresh() { if (board) { showDetail(); showWarnings(); } },
            ports(ports) { const done = waiting; waiting = undefined; if (done) { done(ports); } },
            /** What the board asks of a pin: the standard of its bank and, for switches and buttons, the pull. */
            optionsFor(pin) {
                const signal = board ? signalAt(board, pin) : undefined;
                return { ...(signal?.io ? { standard: signal.io } : {}), ...(pullOf(signal) ? { pullMode: pullOf(signal) } : {}) };
            }
        };
    }
    globalThis.FpgaBoards = { create, match, propose, wiring };
})();
