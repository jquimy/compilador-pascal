// =========================================================
// MOTOR DEL COMPILADOR: ACADEMIC LAB (ROBUSTO Y BLINDADO)
// =========================================================

let stackTrace = [];
let terminalMessages = [];
let symTable = new Map();
let refCounter = 1; 
let tokens = [];

// --- 1. LÉXICO (Armadura Restaurada) ---
function ejecutarScanner(codigo) {
    tokens = []; terminalMessages = []; symTable.clear(); refCounter = 1;
    let lineaActual = 1;
    
    // Se reintegraron los dos puntos (:) y la coma (,) al delimitador
    const reglas = [
        { tipo: 'comentario', regex: /^\{[\s\S]*?\}/ },
        { tipo: 'espacios', regex: /^\s+/ },
        { tipo: 'mensaje', regex: /^("[^"]*"|'[^']*')/ }, 
        { tipo: 'asignar', regex: /^:=/ },
        { tipo: 'operRel', regex: /^(<=|>=|<>|<|>|=)/ },
        { tipo: 'operArit', regex: /^(\+|-|\*|\/)/ },
        { tipo: 'simbDelim', regex: /^(;|\.|:|,)/ }, 
        { tipo: 'simbAgrup', regex: /^(\(|\))/ },
        { tipo: 'ident', regex: /^[a-zA-Z][a-zA-Z0-9_]*/ },
        { tipo: 'valorNum', regex: /^[0-9]+/ }
    ];

    // Se reintegraron 'var' e 'integer'
    const palabrasReservadas = ['program', 'begin', 'end', 'while', 'do', 'if', 'then', 'else', 'write', 'var', 'integer'];

    let i = 0;
    while (i < codigo.length) {
        let match = false;
        let subStr = codigo.substring(i);

        for (let regla of reglas) {
            let resultado = subStr.match(regla.regex);
            if (resultado) {
                let lexema = resultado[0];
                match = true;
                let saltos = (lexema.match(/\n/g) || []).length;
                
                if (regla.tipo !== 'espacios' && regla.tipo !== 'comentario') {
                    let catLexica = regla.tipo;
                    let claseGenerada = '';
                    let refGenerada = '';

                    if (catLexica === 'ident') {
                        if (palabrasReservadas.includes(lexema.toLowerCase())) {
                            catLexica = 'PR';
                            claseGenerada = 'PR';
                            refGenerada = `"${lexema.toLowerCase()}"`;
                        } else {
                            claseGenerada = 'ident';
                            if (!symTable.has(lexema)) {
                                let technicalRef = `Ref.S_${refCounter}`;
                                symTable.set(lexema, { ref: technicalRef, lines: [lineaActual] });
                                refCounter++;
                                refGenerada = technicalRef;
                            } else {
                                symTable.get(lexema).lines.push(lineaActual);
                                refGenerada = symTable.get(lexema).ref;
                            }
                        }
                    } else if (catLexica === 'valorNum') {
                        claseGenerada = 'valorNum'; refGenerada = `"${lexema}"`;
                    } else if (catLexica === 'mensaje') {
                        claseGenerada = 'mensaje'; refGenerada = `"${lexema.replace(/["']/g, '')}"`;
                    } else {
                        claseGenerada = catLexica; refGenerada = `"${lexema}"`;
                    }

                    let tokenOutput = `&lt; ${claseGenerada}, ${refGenerada} &gt;`;
                    let parserKey = catLexica === 'PR' ? lexema.toLowerCase() : 
                                   (catLexica === 'ident' ? 'ident' : 
                                   (catLexica === 'valorNum' ? 'valorNum' : 
                                   (catLexica === 'mensaje' ? 'mensaje' : 
                                   (catLexica === 'operRel' ? 'operRel' : 
                                   (catLexica === 'asignar' ? 'asignar' : lexema)))));

                    tokens.push({ linea: lineaActual, lexema: lexema, afdCat: catLexica, token: tokenOutput, parserKey: parserKey });
                }

                lineaActual += saltos;
                i += lexema.length;
                break;
            }
        }
        if (!match) {
            terminalMessages.push(`[Error de Sistema] Falla Léxica en Línea ${lineaActual}. Símbolo no reconocido: '${codigo[i]}'`);
            i++;
        }
    }
    return lineaActual;
}

// --- 2. SINTÁCTICO LL1 (Gramática Extendida e Invisible) ---
const ll1Table = {
    "SISTEMA": { "program": ["program", "ident", ";", "DECLS", "RUTINA", "."] },
    
    // Soporte para variables (var a, b: integer;)
    "DECLS": { "var": ["var", "DECL_LIST"], "begin": ["e"] },
    "DECL_LIST": { "ident": ["ident", "VAR_LIST", ":", "integer", ";", "DECL_LIST_P"] },
    "VAR_LIST": { ",": [",", "ident", "VAR_LIST"], ":": ["e"] },
    "DECL_LIST_P": { "ident": ["ident", "VAR_LIST", ":", "integer", ";", "DECL_LIST_P"], "begin": ["e"] },
    
    "RUTINA": { "begin": ["begin", "CMDS", "end"] },
    
    // Absorción de sentencias vacías (puntos y comas sobrantes)
    "CMDS": { 
        "ident": ["CMD", "CMDS'"], "while": ["CMD", "CMDS'"], "if": ["CMD", "CMDS'"], 
        "write": ["CMD", "CMDS'"], "begin": ["CMD", "CMDS'"], ";": ["CMD", "CMDS'"], "end": ["CMD", "CMDS'"] 
    },
    "CMDS'": { ";": [";", "CMD", "CMDS'"], "end": ["e"] },
    "CMD": { 
        "ident": ["ident", "asignar", "EXP"], 
        "while": ["while", "LOGICA", "do", "CMD"], 
        "if": ["if", "LOGICA", "then", "CMD", "SINO'"], 
        "write": ["write", "(", "W_ARG", ")"], 
        "begin": ["RUTINA"],
        ";": ["e"], 
        "end": ["e"] 
    },
    
    // El write ahora soporta mensajes, variables y números
    "W_ARG": { "mensaje": ["mensaje"], "ident": ["EXP"], "valorNum": ["EXP"], "(": ["EXP"] },
    
    "SINO'": { "else": ["else", "CMD"], ";": ["e"], "end": ["e"] },
    "LOGICA": { "ident": ["EXP", "operRel", "EXP"], "valorNum": ["EXP", "operRel", "EXP"], "(": ["EXP", "operRel", "EXP"] },
    "EXP": { "ident": ["TERM", "EXP'"], "valorNum": ["TERM", "EXP'"], "(": ["TERM", "EXP'"] },
    "EXP'": { "+": ["+", "TERM", "EXP'"], "-": ["-", "TERM", "EXP'"], "operRel": ["e"], "do": ["e"], "then": ["e"], ";": ["e"], "end": ["e"], "else": ["e"], ")": ["e"] },
    "TERM": { "ident": ["BASE", "TERM'"], "valorNum": ["BASE", "TERM'"], "(": ["BASE", "TERM'"] },
    "TERM'": { "*": ["*", "BASE", "TERM'"], "/": ["/", "BASE", "TERM'"], "+": ["e"], "-": ["e"], "operRel": ["e"], "do": ["e"], "then": ["e"], ";": ["e"], "end": ["e"], "else": ["e"], ")": ["e"] },
    "BASE": { "ident": ["ident"], "valorNum": ["valorNum"], "(": ["(", "EXP", ")"] }
};

let rootNode = null;

function runParser() {
    rootNode = { sym: 'SISTEMA', isNt: true, children: [] };
    let pila = [{ sym: '$', node: null }, { sym: 'SISTEMA', node: rootNode }];
    let tokenIdx = 0;
    
    let buffer = tokens.map(t => t.parserKey);
    buffer.push('$');

    while (pila.length > 0) {
        let top = pila.pop();
        let currentWord = buffer[tokenIdx];
        let tokenData = tokenIdx < tokens.length ? tokens[tokenIdx] : { linea: 'FIN', lexema: 'EOF' };

        let pilaStr = pila.map(p => p.sym).concat(top.sym).join(' ');
        let bufferStr = buffer.slice(tokenIdx).join(' ');

        if (top.sym === '$') {
            if (currentWord === '$') {
                stackTrace.push({ stack: "$", input: "$" });
                terminalMessages.push(`[Análisis Exitoso] Gramática validada. Árbol Sintáctico (AST) generado correctamente.`);
                break; 
            } else { 
                terminalMessages.push(`[Falla Sintáctica] Línea ${tokenData.linea}. Entrada no vacía al terminar la pila. Lexema sobrante: ${tokenData.lexema}`);
                break; 
            }
        }

        if (!ll1Table[top.sym]) { 
            if (top.sym === currentWord) {
                top.node.lex = tokenData.lexema; 
                stackTrace.push({ stack: pilaStr, input: bufferStr });
                tokenIdx++; 
            } else {
                terminalMessages.push(`[Falla Sintáctica] Línea ${tokenData.linea}. Error de Match. Se esperaba '${top.sym}', se encontró '${tokenData.lexema}'.`);
                break;
            }
        } else { 
            let rule = ll1Table[top.sym][currentWord];
            if (rule) {
                stackTrace.push({ stack: pilaStr, input: bufferStr });

                if (rule[0] !== 'e') {
                    let kids = [];
                    for (let sym of rule) {
                        let isNt = ll1Table[sym] !== undefined;
                        kids.push({ sym: sym, isNt: isNt, children: [] });
                    }
                    top.node.children = kids;
                    for (let i = kids.length - 1; i >= 0; i--) {
                        pila.push({ sym: rule[i], node: kids[i] });
                    }
                } else {
                    top.node.children.push({ sym: 'e', isNt: false, lex: 'ε' });
                }
            } else {
                terminalMessages.push(`[Falla Sintáctica] Línea ${tokenData.linea}. Estructura LL(1) inválida en NoTerminal '${top.sym}'. Token: '${tokenData.lexema}'.`);
                break;
            }
        }
    }
}

// --- 3. INTERFAZ Y EVENTOS ---

// Navegación Sidebar
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
        
        e.target.classList.add('active');
        document.getElementById(e.target.dataset.view).classList.add('active');
    });
});

// Ejecución
document.getElementById('btnEjecutar').addEventListener('click', () => {
    let input = document.getElementById('codigoEntrada').value.trim();
    if(input === "") return;
    
    stackTrace = [];
    terminalMessages = [];
    document.getElementById('tbodyTokens').innerHTML = '';
    document.getElementById('tbodySimbolos').innerHTML = '';
    document.getElementById('tbodyPila').innerHTML = '';
    document.getElementById('treeContainer').innerHTML = '';

    ejecutarScanner(input);
    
    if (terminalMessages.length === 0 && tokens.length > 0) {
        runParser();
    }
    
    renderResults();
});

function printTerminal() {
    let terminal = document.getElementById('consolaLog');
    if (terminalMessages.length === 0) {
        terminal.innerHTML = `<span class="log-neutral">Ejecución finalizada. Revisar pestañas de resultados.</span>`;
    } else {
        if(terminalMessages.some(m => m.includes("Análisis Exitoso"))) {
            let okMsg = terminalMessages.find(m => m.includes("Análisis Exitoso"));
            let errors = terminalMessages.filter(m => !m.includes("Análisis Exitoso"));
            terminal.innerHTML = errors.map(m => `<span class="log-error">! ${m}</span>`).join('') 
                                + `<span class="log-success">✓ ${okMsg}</span>`;
        } else {
             terminal.innerHTML = terminalMessages.map(m => `<span class="log-error">X ${m}</span>`).join('');
        }
    }
}

function renderResults() {
    printTerminal();

    document.getElementById('tbodyTokens').innerHTML = tokens.map(t => 
        `<tr><td>${t.linea}</td><td><strong>${t.lexema}</strong></td><td>${t.afdCat}</td><td style="color:var(--accent-blue); font-family:monospace;">${t.token}</td></tr>`
    ).join('');

    let trSimbolos = '';
    symTable.forEach((val, key) => {
        trSimbolos += `<tr><td style="color:var(--accent-blue); font-weight:bold;">${val.ref}</td><td>${key}</td><td>${val.lines.join(', ')}</td></tr>`;
    });
    document.getElementById('tbodySimbolos').innerHTML = trSimbolos;

    document.getElementById('tbodyPila').innerHTML = stackTrace.map(t => 
        `<tr>
            <td style="text-align:right; color:var(--primary-blue); padding-right:20px; border-right:1px solid var(--border-color);">${t.stack}</td>
            <td style="color:var(--success); padding-left:20px;">${t.input}</td>
        </tr>`
    ).join('');

    let arbolUI = document.getElementById('treeContainer');
    if (terminalMessages.some(m => m.includes("Análisis Exitoso")) && rootNode) {
        arbolUI.innerHTML = generarArbolCurvo(rootNode);
    } else {
        arbolUI.innerHTML = `<li><div class="n-base n-e" style="color:var(--error);">No se pudo trazar el AST debido a errores lógicos.</div></li>`;
    }
}

function generarArbolCurvo(node) {
    let html = `<li>`;
    if (node.isNt) html += `<div class="n-base n-nt">${node.sym}</div>`;
    else if (node.sym === 'e') html += `<div class="n-base n-e">e</div>`;
    else html += `<div class="n-base n-t">${node.lex}</div>`;

    if (node.children && node.children.length > 0) {
        html += `<ul>`;
        for (let child of node.children) html += generarArbolCurvo(child);
        html += `</ul>`;
    }
    html += `</li>`;
    return html;
}

// Botón Zoom Árbol
document.getElementById('btnZoom').addEventListener('click', function() {
    const vista = document.getElementById('view-tree');
    vista.classList.toggle('zoom-active');
    this.innerText = vista.classList.contains('zoom-active') ? "Minimizar Vista" : "Activar Zoom Completo";
});