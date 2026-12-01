// Turma — animações da página inicial: elementos que surgem no scroll e o mascote que explica as etapas.

// 1) Revelar elementos ao entrar na tela
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("is-visible");
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
document.querySelectorAll("[data-reveal]").forEach((el) => revealObserver.observe(el));

// 2) Barra de progresso da rolagem
const progress = document.getElementById("scrollProgress");
const updateProgress = () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
};
addEventListener("scroll", updateProgress, { passive: true });
addEventListener("resize", updateProgress);
updateProgress();

// 3) Mascote explicando cada etapa
const steps = [...document.querySelectorAll("[data-step]")];
const mascot = document.getElementById("storyMascot");
const bubble = document.getElementById("storyBubble");
const bubbleText = document.getElementById("storyBubbleText");
const dots = document.getElementById("storyDots");
let activeStep = -1;

dots.innerHTML = steps.map(() => '<span class="h-2.5 w-2.5 rounded-full bg-sky-200 transition-all duration-300"></span>').join("");

function setStep(index) {
  if (index === activeStep || !steps[index]) return;
  activeStep = index;
  const step = steps[index];
  bubbleText.textContent = step.dataset.bubble;
  bubble.classList.remove("animate-pop");
  void bubble.offsetWidth; // reinicia a animação
  bubble.classList.add("animate-pop");
  mascot.style.transform = step.dataset.pose || "";
  [...dots.children].forEach((dot, i) => {
    dot.className = `h-2.5 rounded-full transition-all duration-300 ${i === index ? "w-8 bg-royal" : i < index ? "w-2.5 bg-royal/40" : "w-2.5 bg-sky-200"}`;
  });
  steps.forEach((s, i) => s.classList.toggle("md:opacity-35", i !== index));
}

const stepObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => { if (entry.isIntersecting) setStep(steps.indexOf(entry.target)); });
}, { rootMargin: "-45% 0px -45% 0px" });
steps.forEach((step) => stepObserver.observe(step));
setStep(0);
