// Turma — índice lateral das páginas de Privacidade e Termos, com destaque da seção visível.
const toc = document.getElementById("legalToc");
const sections = [...document.querySelectorAll("[data-legal-section]")];

const base = "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition lg:whitespace-normal lg:rounded-xl lg:border-l-4 lg:px-3 lg:py-2";
const idle = "bg-sky-50 text-navy/60 hover:text-navy lg:border-transparent lg:bg-transparent lg:hover:bg-sky-50";
const active = "bg-royal text-white lg:border-royal lg:bg-sky-50 lg:text-navy";

toc.innerHTML = sections.map((section) => {
  const title = section.querySelector("h2")?.textContent.trim() || "";
  return `<a href="#${section.id}" data-toc="${section.id}" class="${base} ${idle}">${title}</a>`;
}).join("");

const links = [...toc.querySelectorAll("[data-toc]")];
function setActive(id) {
  links.forEach((link) => {
    const on = link.dataset.toc === id;
    link.className = `${base} ${on ? active : idle}`;
    if (on && innerWidth < 1024) toc.scrollTo({ left: link.offsetLeft - toc.clientWidth / 2 + link.clientWidth / 2, behavior: "smooth" });
  });
}

const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => { if (entry.isIntersecting) setActive(entry.target.id); });
}, { rootMargin: "-30% 0px -60% 0px" });
sections.forEach((section) => observer.observe(section));
if (sections[0]) setActive(sections[0].id);
