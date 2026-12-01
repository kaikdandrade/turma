// Turma — editor de texto com fórmulas e teclado matemático próprio.
//
// O texto comum é digitado num campo contenteditable, então o teclado nativo de
// qualquer dispositivo (acentos, ditado, autocorreção, teclado físico) funciona
// normalmente. Fórmulas são "blocos" inline do MathLive dentro do texto, editados
// com o teclado matemático da Turma, que aparece fixo na parte de baixo da tela.
//
// Formato salvo: texto puro com fórmulas entre $...$. Um "$" literal no texto
// vira "\$" (assim "R$ 10" continua funcionando).

const MATH_TAG = "math-field";
const ZWSP = "​";
const KEYBOARD_PREF_KEY = "turma:mathKeyboardOpen";

// ---------------------------------------------------------------------------
// Formato
// ---------------------------------------------------------------------------

export function parseRich(value = "") {
  const source = String(value ?? "");
  const segments = [];
  let buffer = "";
  let inMath = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (char === "\\" && source[i + 1] === "$") {
      buffer += inMath ? "\\$" : "$";
      i += 1;
      continue;
    }
    if (char === "$") {
      if (buffer) segments.push({ type: inMath ? "math" : "text", value: buffer });
      buffer = "";
      inMath = !inMath;
      continue;
    }
    buffer += char;
  }
  if (buffer) segments.push({ type: inMath ? "math" : "text", value: buffer });
  return segments;
}

function escapeText(text) {
  return String(text).replace(/\$/g, "\\$");
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function richDisplayHtml(value, className = "") {
  const html = parseRich(value).map((segment) => {
    if (segment.type === "math") {
      return `<math-field read-only tabindex="-1" class="rich-display-math" math-virtual-keyboard-policy="manual">${escapeHtml(segment.value)}</math-field>`;
    }
    return escapeHtml(segment.value).replace(/\n/g, "<br>");
  }).join("");
  return `<span class="rich-display math-display ${className}">${html}</span>`;
}

// ---------------------------------------------------------------------------
// Teclado matemático (instância única, compartilhada por todos os editores)
// ---------------------------------------------------------------------------

const KEY_TABS = [
  { id: "basic", label: "Básico", keys: [
    { label: "a⁄b", latex: "\\frac{#0}{#?}", title: "Fração" },
    { label: "x²", latex: "#@^{2}", title: "Ao quadrado" },
    { label: "xⁿ", latex: "#@^{#?}", title: "Potência" },
    { label: "xₙ", latex: "#@_{#?}", title: "Índice" },
    { label: "√", latex: "\\sqrt{#0}", title: "Raiz quadrada" },
    { label: "ⁿ√", latex: "\\sqrt[#?]{#0}", title: "Raiz enésima" },
    { label: "( )", latex: "\\left(#0\\right)", title: "Parênteses" },
    { label: "[ ]", latex: "\\left[#0\\right]", title: "Colchetes" },
    { label: "|x|", latex: "\\left|#0\\right|", title: "Módulo" },
    { label: "+", latex: "+" },
    { label: "−", latex: "-" },
    { label: "×", latex: "\\times" },
    { label: "÷", latex: "\\div" },
    { label: "·", latex: "\\cdot" },
    { label: "±", latex: "\\pm" },
    { label: "=", latex: "=" },
    { label: "π", latex: "\\pi" },
    { label: "∞", latex: "\\infty" },
    { label: "%", latex: "\\%" },
    { label: "°", latex: "^{\\circ}", title: "Graus" },
    { label: "x", latex: "x" },
    { label: "y", latex: "y" },
    { label: ",", latex: "{,}" },
    { label: "n!", latex: "#@!", title: "Fatorial" }
  ] },
  { id: "relations", label: "Relações", keys: [
    { label: "≠", latex: "\\neq" },
    { label: "≈", latex: "\\approx" },
    { label: "<", latex: "<" },
    { label: ">", latex: ">" },
    { label: "≤", latex: "\\leq" },
    { label: "≥", latex: "\\geq" },
    { label: "≡", latex: "\\equiv" },
    { label: "∝", latex: "\\propto" },
    { label: "→", latex: "\\to" },
    { label: "⇒", latex: "\\Rightarrow" },
    { label: "⇔", latex: "\\Leftrightarrow" },
    { label: "∴", latex: "\\therefore" },
    { label: "∈", latex: "\\in" },
    { label: "∉", latex: "\\notin" },
    { label: "⊂", latex: "\\subset" },
    { label: "⊆", latex: "\\subseteq" },
    { label: "∪", latex: "\\cup" },
    { label: "∩", latex: "\\cap" },
    { label: "∅", latex: "\\emptyset" },
    { label: "ℕ", latex: "\\mathbb{N}" },
    { label: "ℤ", latex: "\\mathbb{Z}" },
    { label: "ℚ", latex: "\\mathbb{Q}" },
    { label: "ℝ", latex: "\\mathbb{R}" },
    { label: "ℂ", latex: "\\mathbb{C}" },
    { label: "∀", latex: "\\forall" },
    { label: "∃", latex: "\\exists" },
    { label: "¬", latex: "\\neg" },
    { label: "∧", latex: "\\land" },
    { label: "∨", latex: "\\lor" },
    { label: "{ }", latex: "\\left\\lbrace#0\\right\\rbrace", title: "Chaves" }
  ] },
  { id: "functions", label: "Funções", keys: [
    { label: "sen", latex: "\\sin\\left(#0\\right)" },
    { label: "cos", latex: "\\cos\\left(#0\\right)" },
    { label: "tg", latex: "\\tan\\left(#0\\right)" },
    { label: "sec", latex: "\\sec\\left(#0\\right)" },
    { label: "cossec", latex: "\\csc\\left(#0\\right)" },
    { label: "cotg", latex: "\\cot\\left(#0\\right)" },
    { label: "arcsen", latex: "\\arcsin\\left(#0\\right)" },
    { label: "arccos", latex: "\\arccos\\left(#0\\right)" },
    { label: "arctg", latex: "\\arctan\\left(#0\\right)" },
    { label: "log", latex: "\\log\\left(#0\\right)" },
    { label: "logₐ", latex: "\\log_{#?}\\left(#0\\right)" },
    { label: "ln", latex: "\\ln\\left(#0\\right)" },
    { label: "eˣ", latex: "e^{#0}" },
    { label: "10ˣ", latex: "10^{#0}" },
    { label: "f(x)", latex: "f\\left(x\\right)" },
    { label: "g(x)", latex: "g\\left(x\\right)" },
    { label: "f⁻¹", latex: "f^{-1}" },
    { label: "x̄", latex: "\\overline{#0}", title: "Barra / média" },
    { label: "v⃗", latex: "\\vec{#0}", title: "Vetor" },
    { label: "AB", latex: "\\overline{#?}", title: "Segmento" },
    { label: "∠", latex: "\\angle" },
    { label: "△", latex: "\\triangle" },
    { label: "⊥", latex: "\\perp" },
    { label: "∥", latex: "\\parallel" }
  ] },
  { id: "calculus", label: "Cálculo", keys: [
    { label: "lim", latex: "\\lim_{#?\\to#?}", title: "Limite" },
    { label: "d/dx", latex: "\\frac{d}{dx}", title: "Derivada" },
    { label: "f′", latex: "#@^{\\prime}", title: "Linha" },
    { label: "∂", latex: "\\partial" },
    { label: "∫", latex: "\\int #0\\,d#?", title: "Integral" },
    { label: "∫ₐᵇ", latex: "\\int_{#?}^{#?}#0\\,d#?", title: "Integral definida" },
    { label: "Σ", latex: "\\sum_{#?}^{#?}", title: "Somatório" },
    { label: "Π", latex: "\\prod_{#?}^{#?}", title: "Produtório" },
    { label: "(ⁿₖ)", latex: "\\binom{#?}{#?}", title: "Binomial" },
    { label: "Δ", latex: "\\Delta" },
    { label: "∇", latex: "\\nabla" },
    { label: "matriz", latex: "\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}", title: "Matriz 2×2" },
    { label: "det", latex: "\\begin{vmatrix}#?&#?\\\\#?&#?\\end{vmatrix}", title: "Determinante 2×2" },
    { label: "sistema", latex: "\\begin{cases}#?\\\\#?\\end{cases}", title: "Sistema" },
    { label: "→∞", latex: "\\to\\infty" },
    { label: "eⁱ", latex: "e^{i#?}" }
  ] },
  { id: "greek", label: "Grego", keys: [
    "alpha:α", "beta:β", "gamma:γ", "delta:δ", "epsilon:ε", "theta:θ", "lambda:λ", "mu:μ",
    "rho:ρ", "sigma:σ", "tau:τ", "phi:φ", "omega:ω", "Gamma:Γ", "Delta:Δ", "Theta:Θ",
    "Lambda:Λ", "Sigma:Σ", "Phi:Φ", "Omega:Ω"
  ].map((entry) => { const [name, label] = entry.split(":"); return { label, latex: `\\${name}` }; }) }
];

const keyboard = {
  element: null,
  activeEditor: null,
  tab: "basic",
  userOpen: (() => { try { return localStorage.getItem(KEYBOARD_PREF_KEY) === "1"; } catch { return false; } })()
};

function setUserOpen(open) {
  keyboard.userOpen = open;
  try { localStorage.setItem(KEYBOARD_PREF_KEY, open ? "1" : "0"); } catch {}
  document.querySelectorAll("[data-rich-kb-toggle]").forEach((button) => button.setAttribute("aria-pressed", String(open)));
  refreshKeyboard();
}

function buildKeyboard() {
  if (keyboard.element) return keyboard.element;
  const el = document.createElement("div");
  el.className = "rich-kb";
  el.hidden = true;
  el.setAttribute("role", "toolbar");
  el.setAttribute("aria-label", "Teclado matemático");
  el.innerHTML = `
    <div class="rich-kb-head">
      <div class="rich-kb-tabs">${KEY_TABS.map((tab) => `<button type="button" class="rich-kb-tab" data-kb-tab="${tab.id}">${tab.label}</button>`).join("")}</div>
      <button type="button" class="rich-kb-close" data-kb-close aria-label="Fechar teclado matemático">✕</button>
    </div>
    <div class="rich-kb-keys"></div>
    <div class="rich-kb-controls">
      <button type="button" data-kb-cmd="left" aria-label="Mover para a esquerda">←</button>
      <button type="button" data-kb-cmd="right" aria-label="Mover para a direita">→</button>
      <button type="button" data-kb-cmd="backspace" aria-label="Apagar">⌫</button>
      <button type="button" class="rich-kb-wide" data-kb-cmd="new-formula">∑ Nova fórmula</button>
      <button type="button" class="rich-kb-wide rich-kb-exit" data-kb-cmd="exit">Voltar ao texto ↵</button>
    </div>`;

  // Não deixa os botões roubarem o foco: o cursor continua no texto ou na fórmula
  // e o teclado nativo do celular não fecha.
  el.addEventListener("pointerdown", (event) => { if (event.target.closest("button")) event.preventDefault(); });
  el.addEventListener("mousedown", (event) => { if (event.target.closest("button")) event.preventDefault(); });
  el.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.kbTab) { keyboard.tab = button.dataset.kbTab; paintKeys(); return; }
    if (button.dataset.kbClose !== undefined) { setUserOpen(false); keyboard.activeEditor?.leaveMath?.(); hideKeyboard(); return; }
    const editor = keyboard.activeEditor;
    if (!editor) return;
    if (button.dataset.kbLatex !== undefined) editor.insertLatex(button.dataset.kbLatex);
    else if (button.dataset.kbCmd) editor.command(button.dataset.kbCmd);
  });

  document.body.appendChild(el);
  keyboard.element = el;
  paintKeys();

  const reposition = () => positionKeyboard();
  window.visualViewport?.addEventListener("resize", reposition);
  window.visualViewport?.addEventListener("scroll", reposition);
  window.addEventListener("resize", reposition);
  return el;
}

function paintKeys() {
  const el = keyboard.element;
  if (!el) return;
  const tab = KEY_TABS.find((t) => t.id === keyboard.tab) || KEY_TABS[0];
  el.querySelectorAll("[data-kb-tab]").forEach((button) => button.classList.toggle("active", button.dataset.kbTab === tab.id));
  el.querySelector(".rich-kb-keys").innerHTML = tab.keys.map((key) =>
    `<button type="button" class="rich-kb-key" data-kb-latex="${escapeHtml(key.latex)}" title="${escapeHtml(key.title || key.label)}">${escapeHtml(key.label)}</button>`
  ).join("");
}

function positionKeyboard() {
  const el = keyboard.element;
  if (!el || el.hidden) return;
  // Mantém o teclado acima do teclado nativo em celulares (visualViewport encolhe).
  const vv = window.visualViewport;
  const offset = vv ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0;
  el.style.bottom = `${offset}px`;
  document.documentElement.style.setProperty("--rich-kb-space", `${el.offsetHeight}px`);
}

function showKeyboard() {
  const el = buildKeyboard();
  const wasHidden = el.hidden;
  el.hidden = false;
  document.body.classList.add("rich-kb-open");
  el.classList.toggle("in-formula", Boolean(keyboard.activeEditor?.inMath()));
  positionKeyboard();
  if (wasHidden) setTimeout(() => keyboard.activeEditor?.scrollIntoView(), 60);
}

function hideKeyboard() {
  if (!keyboard.element) return;
  keyboard.element.hidden = true;
  document.body.classList.remove("rich-kb-open");
  document.documentElement.style.setProperty("--rich-kb-space", "0px");
}

function refreshKeyboard() {
  const editor = keyboard.activeEditor;
  if (editor && editor.isConnected() && (editor.inMath() || (keyboard.userOpen && editor.hasFocus()))) showKeyboard();
  else hideKeyboard();
}

let globalListenersReady = false;
function ensureGlobalListeners() {
  if (globalListenersReady) return;
  globalListenersReady = true;
  document.addEventListener("focusin", () => setTimeout(refreshKeyboard, 0));
  document.addEventListener("focusout", () => setTimeout(refreshKeyboard, 0));
  // Esconde o teclado virtual próprio do MathLive: usamos o nosso.
  customElements.whenDefined(MATH_TAG).then(() => {
    try { globalThis.mathVirtualKeyboard?.hide?.(); } catch {}
  });
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

export function createRichEditor(container, { initialValue = "", onChange = () => {}, multiline = true, placeholder = "" } = {}) {
  if (!container) return null;
  ensureGlobalListeners();
  container.innerHTML = "";
  container.classList.add("rich-editor");
  container.dataset.richEditor = multiline ? "multi" : "single";

  const label = container.getAttribute("aria-label") || "";
  const input = document.createElement("div");
  input.className = "rich-editor-input";
  input.contentEditable = "true";
  input.spellcheck = true;
  input.setAttribute("role", "textbox");
  input.setAttribute("aria-multiline", String(multiline));
  if (label) input.setAttribute("aria-label", label);
  input.dataset.placeholder = placeholder || (multiline ? "Digite aqui… use ∑ para inserir fórmulas" : "Digite a alternativa…");

  const bar = document.createElement("div");
  bar.className = "rich-editor-bar";
  bar.innerHTML = `
    <button type="button" class="rich-editor-btn" data-rich-formula title="Inserir fórmula (Ctrl+M)">∑ Fórmula</button>
    <button type="button" class="rich-editor-btn" data-rich-kb-toggle aria-pressed="${keyboard.userOpen}" title="Mostrar teclado matemático">⌨ Teclado</button>`;

  container.append(input, bar);

  let savedRange = null;
  const api = {};

  const isMath = (node) => node?.nodeType === 1 && node.localName === MATH_TAG;
  const activeMath = () => {
    const el = document.activeElement;
    return isMath(el) && input.contains(el) ? el : null;
  };

  function serialize() {
    let out = "";
    const walk = (node) => {
      node.childNodes.forEach((child) => {
        if (child.nodeType === 3) { out += escapeText(child.nodeValue.replace(new RegExp(ZWSP, "g"), "").replace(/ /g, " ")); return; }
        if (child.nodeType !== 1) return;
        if (isMath(child)) {
          const latex = String(child.value || "").trim();
          if (latex) out += `$${latex.replace(/\n/g, " ")}$`;
          return;
        }
        if (child.localName === "br") { out += "\n"; return; }
        const block = /^(div|p|li)$/.test(child.localName);
        if (block && out && !out.endsWith("\n")) out += "\n";
        walk(child);
      });
    };
    walk(input);
    out = out.replace(/[ \t]+$/gm, "").replace(/\n+$/, "");
    return multiline ? out : out.replace(/\n/g, " ");
  }

  function updateEmpty() {
    const empty = !input.querySelector(MATH_TAG) && !input.textContent.replace(new RegExp(ZWSP, "g"), "").trim();
    input.classList.toggle("is-empty", empty);
  }

  function emit() {
    updateEmpty();
    onChange(serialize());
  }

  function createChip(latex = "") {
    const field = document.createElement(MATH_TAG);
    field.className = "rich-editor-math";
    field.setAttribute("contenteditable", "false");
    field.setAttribute("math-virtual-keyboard-policy", "manual");
    field.setAttribute("smart-fence", "");
    field.setAttribute("aria-label", "Fórmula");
    field.textContent = latex;
    bindChip(field);
    return field;
  }

  function placeCaret(node, where = "after") {
    const selection = window.getSelection();
    const range = document.createRange();
    if (where === "after") {
      let next = node.nextSibling;
      if (!next || next.nodeType !== 3) { next = document.createTextNode(ZWSP); node.after(next); }
      const offset = next.nodeValue.startsWith(ZWSP) ? 1 : 0;
      range.setStart(next, offset);
    } else {
      range.setStartBefore(node);
    }
    range.collapse(true);
    input.focus({ preventScroll: true });
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
  }

  function removeChip(field, where = "before") {
    const prev = field.previousSibling;
    const next = field.nextSibling;
    const anchor = document.createTextNode("");
    field.replaceWith(anchor);
    const range = document.createRange();
    range.setStart(anchor, 0);
    range.collapse(true);
    input.focus({ preventScroll: true });
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
    void prev; void next; void where;
    emit();
  }

  function bindChip(field) {
    field.addEventListener("input", emit);
    field.addEventListener("change", emit);
    field.addEventListener("focus", () => { keyboard.activeEditor = api; refreshKeyboard(); });
    field.addEventListener("move-out", (event) => {
      event.preventDefault?.();
      const direction = event.detail?.direction;
      placeCaret(field, direction === "backward" || direction === "upward" ? "before" : "after");
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
        event.preventDefault();
        event.stopPropagation();
        placeCaret(field, "after");
        if (!String(field.value || "").trim()) removeChip(field);
        return;
      }
      if (event.key === "Backspace" && !String(field.value || "").trim()) {
        event.preventDefault();
        event.stopPropagation();
        removeChip(field);
      }
    }, { capture: true });
    field.addEventListener("focusout", () => {
      setTimeout(() => {
        if (field.isConnected && document.activeElement !== field && !String(field.value || "").trim()) {
          const anchor = document.createTextNode("");
          field.replaceWith(anchor);
          emit();
        }
      }, 0);
    });
  }

  function currentRange() {
    const selection = window.getSelection();
    if (selection.rangeCount) {
      const range = selection.getRangeAt(0);
      if (input.contains(range.startContainer)) return range;
    }
    if (savedRange && input.contains(savedRange.startContainer)) return savedRange;
    const range = document.createRange();
    range.selectNodeContents(input);
    range.collapse(false);
    return range;
  }

  function insertFormula(latex = "") {
    const range = currentRange().cloneRange();
    const selectedText = range.toString().replace(new RegExp(ZWSP, "g"), "");
    range.deleteContents();
    const field = createChip("");
    range.insertNode(field);
    const after = document.createTextNode(ZWSP);
    field.after(after);
    keyboard.activeEditor = api;
    emit();
    customElements.whenDefined(MATH_TAG).then(() => {
      field.focus();
      try {
        if (latex) field.insert(latex.replace(/#@/g, "#?").replace("#0", selectedText ? selectedText : "#?"), { selectionMode: "placeholder", format: "latex" });
        else if (selectedText) field.insert(selectedText, { format: "latex" });
      } catch {}
      emit();
      refreshKeyboard();
    });
  }

  api.insertLatex = (latex) => {
    const field = activeMath();
    if (field) {
      try { field.insert(latex, { selectionMode: "placeholder", format: "latex", focus: true }); } catch {}
      field.focus();
      emit();
    } else {
      insertFormula(latex);
    }
  };

  api.command = (cmd) => {
    const field = activeMath();
    if (cmd === "new-formula") { if (field) placeCaret(field, "after"); insertFormula(""); return; }
    if (cmd === "exit") { if (field) placeCaret(field, "after"); else setUserOpen(false); refreshKeyboard(); return; }
    if (field) {
      const map = { left: "moveToPreviousChar", right: "moveToNextChar", backspace: "deleteBackward" };
      if (cmd === "backspace" && !String(field.value || "").trim()) { removeChip(field); return; }
      try { field.executeCommand(map[cmd]); } catch {}
      emit();
      return;
    }
    input.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (cmd === "backspace") document.execCommand("delete");
    else if (selection.modify) selection.modify("move", cmd === "left" ? "backward" : "forward", "character");
    emit();
  };

  api.leaveMath = () => { const field = activeMath(); if (field) placeCaret(field, "after"); };
  api.inMath = () => Boolean(activeMath());
  api.hasFocus = () => container.contains(document.activeElement);
  api.isConnected = () => container.isConnected;
  api.scrollIntoView = () => { try { container.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch {} };
  api.getValue = () => serialize();
  api.setValue = (value) => {
    input.innerHTML = "";
    const lines = [];
    parseRich(value).forEach((segment) => {
      if (segment.type === "math") { input.appendChild(createChip(segment.value)); input.appendChild(document.createTextNode(ZWSP)); return; }
      const parts = segment.value.split("\n");
      parts.forEach((part, index) => {
        if (index > 0) input.appendChild(document.createElement("br"));
        if (part) input.appendChild(document.createTextNode(part));
      });
    });
    void lines;
    if (input.lastChild?.localName === "br") input.appendChild(document.createElement("br"));
    updateEmpty();
  };
  api.focus = () => {
    input.focus();
    const range = document.createRange();
    range.selectNodeContents(input);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  };
  api.root = container;

  // --- Eventos do campo de texto --------------------------------------------
  const fromMath = (event) => event.composedPath?.().some((node) => isMath(node));

  input.addEventListener("beforeinput", (event) => {
    if (fromMath(event)) return;
    if (event.inputType === "insertParagraph" || event.inputType === "insertLineBreak") {
      event.preventDefault();
      if (!multiline) return;
      if (!document.execCommand("insertLineBreak")) {
        const range = currentRange();
        const br = document.createElement("br");
        range.deleteContents();
        range.insertNode(br);
        if (!br.nextSibling) br.after(document.createElement("br"));
        placeCaret(br, "after");
      }
      emit();
    }
  });

  input.addEventListener("keydown", (event) => {
    if (fromMath(event)) return;
    if ((event.ctrlKey || event.metaKey) && (event.key === "m" || event.key === "M")) {
      event.preventDefault();
      insertFormula("");
      return;
    }
    if (!multiline && event.key === "Enter") event.preventDefault();
    // Seta para a esquerda/direita entra numa fórmula vizinha.
    if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && !event.shiftKey) {
      const selection = window.getSelection();
      if (!selection.isCollapsed || !selection.rangeCount) return;
      const { startContainer, startOffset } = selection.getRangeAt(0);
      let neighbor = null;
      if (startContainer.nodeType === 3) {
        const text = startContainer.nodeValue;
        const rest = event.key === "ArrowRight" ? text.slice(startOffset).replace(new RegExp(ZWSP, "g"), "") : text.slice(0, startOffset).replace(new RegExp(ZWSP, "g"), "");
        if (!rest) neighbor = event.key === "ArrowRight" ? startContainer.nextSibling : startContainer.previousSibling;
      } else {
        neighbor = startContainer.childNodes[event.key === "ArrowRight" ? startOffset : startOffset - 1];
      }
      if (isMath(neighbor)) {
        event.preventDefault();
        neighbor.focus();
        try { neighbor.executeCommand(event.key === "ArrowRight" ? "moveToMathfieldStart" : "moveToMathfieldEnd"); } catch {}
      }
    }
  });

  input.addEventListener("paste", (event) => {
    if (fromMath(event)) return;
    event.preventDefault();
    let text = event.clipboardData?.getData("text/plain") || "";
    if (!multiline) text = text.replace(/\s*\n\s*/g, " ");
    document.execCommand("insertText", false, text);
    emit();
  });

  input.addEventListener("drop", (event) => { if (!fromMath(event)) event.preventDefault(); });
  input.addEventListener("input", (event) => { if (!fromMath(event)) emit(); });
  input.addEventListener("focus", () => { keyboard.activeEditor = api; refreshKeyboard(); });

  document.addEventListener("selectionchange", () => {
    const selection = window.getSelection();
    if (selection.rangeCount && input.contains(selection.getRangeAt(0).startContainer)) savedRange = selection.getRangeAt(0).cloneRange();
  });

  // --- Barra do editor -------------------------------------------------------
  bar.addEventListener("pointerdown", (event) => { if (event.target.closest("button")) event.preventDefault(); });
  bar.addEventListener("mousedown", (event) => { if (event.target.closest("button")) event.preventDefault(); });
  bar.querySelector("[data-rich-formula]").addEventListener("click", () => {
    keyboard.activeEditor = api;
    const field = activeMath();
    if (field) placeCaret(field, "after");
    insertFormula("");
  });
  bar.querySelector("[data-rich-kb-toggle]").addEventListener("click", () => {
    keyboard.activeEditor = api;
    if (!api.hasFocus()) api.focus();
    setUserOpen(!keyboard.userOpen);
  });

  api.setValue(initialValue);
  return api;
}
