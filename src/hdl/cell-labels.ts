/** Student-facing names for Yosys cell types. */
export const CELL_TYPE_LABELS: Record<string, string> = {
    $and: 'AND', $or: 'OR', $xor: 'XOR', $not: 'NOT', $nand: 'NAND', $nor: 'NOR', $xnor: 'XNOR',
    $logic_and: 'AND lógico', $logic_or: 'OR lógico', $logic_not: 'NOT lógico',
    $reduce_and: 'AND de todos los bits', $reduce_or: 'OR de todos los bits', $reduce_xor: 'Paridad (XOR)', $reduce_xnor: 'Paridad (XNOR)', $reduce_bool: '¿Distinto de 0?',
    $add: 'Sumador', $sub: 'Restador', $mul: 'Multiplicador', $div: 'Divisor', $mod: 'Módulo', $neg: 'Negación', $pos: 'Buffer',
    $eq: 'Comparador =', $ne: 'Comparador ≠', $eqx: 'Comparador =', $nex: 'Comparador ≠', $lt: 'Comparador <', $le: 'Comparador ≤', $gt: 'Comparador >', $ge: 'Comparador ≥',
    $shl: 'Desplazamiento ←', $sshl: 'Desplazamiento ←', $shr: 'Desplazamiento →', $sshr: 'Desplazamiento → (con signo)', $shift: 'Desplazamiento', $shiftx: 'Selección de bits',
    $fsm: 'FSM', $mux: 'MUX', $pmux: 'MUX', $bmux: 'MUX', $demux: 'DEMUX', $tribuf: 'Buffer triestado',
    $dff: 'Registro', $dffe: 'Registro', $adff: 'Registro', $adffe: 'Registro', $sdff: 'Registro', $sdffe: 'Registro', $sdffce: 'Registro', $aldff: 'Registro', $aldffe: 'Registro', $dffsr: 'Registro', $dffsre: 'Registro',
    $dlatch: 'Latch', $adlatch: 'Latch', $sr: 'Latch SR', $mem: 'Memoria', $mem_v2: 'Memoria', $memrd: 'Lectura de memoria', $memrd_v2: 'Lectura de memoria', $memwr: 'Escritura de memoria', $memwr_v2: 'Escritura de memoria'
};

/** A cell as a student reads it: the instance name for submodules, the translated type for logic. */
export function cellCaption(name: string, cell: any): string {
    if (!name.startsWith('$')) { return name; }
    return CELL_TYPE_LABELS[cell?.type] || String(cell?.type || '').replace(/^\$/, '');
}
