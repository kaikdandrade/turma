// Turma — Heroicons via CDN (jsDelivr). Uso no HTML: <span class="hi" data-hi="academic-cap"></span>
// Ícones sólidos: data-hi="solid/star". O ícone herda a cor do texto (text-*) e o tamanho (w-*/h-*).
const HEROICONS_BASE = "https://cdn.jsdelivr.net/npm/heroicons@2.2.0/24/";

export function iconUrl(name) {
  const path = name.includes("/") ? name : `outline/${name}`;
  return `${HEROICONS_BASE}${path}.svg`;
}

export function icon(name, className = "") {
  return `<span class="hi ${className}" data-hi="${name}" aria-hidden="true" style="--hi:url('${iconUrl(name)}')"></span>`;
}

function hydrate(root = document) {
  const nodes = root.querySelectorAll ? root.querySelectorAll("[data-hi]") : [];
  nodes.forEach((el) => {
    if (el.dataset.hiReady === el.dataset.hi) return;
    el.classList.add("hi");
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("--hi", `url('${iconUrl(el.dataset.hi)}')`);
    el.dataset.hiReady = el.dataset.hi;
  });
}

hydrate();
new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (m.type === "attributes") hydrate(m.target.parentNode || document);
    m.addedNodes.forEach((node) => { if (node.nodeType === 1) { if (node.dataset?.hi) hydrate(node.parentNode); hydrate(node); } });
  }
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-hi"] });
