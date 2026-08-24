const PDFJS_VERSION = "6.2.108";
const PDFJS_MODULE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.mjs`;
const PDFJS_WORKER = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.mjs`;

let pdfJsPromise = null;

async function getPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import(PDFJS_MODULE).then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      return pdfjs;
    });
  }
  return pdfJsPromise;
}

function dataUrlToBytes(source) {
  const comma = source.indexOf(",");
  if (comma < 0) throw new Error("PDF inválido.");
  const base64 = source.slice(comma + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export class QlashPdfViewer {
  constructor(root, { source, filename = "Atividade.pdf", onError = () => {} } = {}) {
    this.root = root;
    this.source = source;
    this.filename = filename;
    this.onError = onError;
    this.pdf = null;
    this.pageNumber = 1;
    this.zoom = 1;
    this.renderTask = null;
    this.resizeTimer = null;
    this.destroyed = false;
    this.boundResize = () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this.renderPage(), 160);
    };
  }

  async init() {
    if (!this.root) return;
    this.paintShell();
    try {
      const pdfjs = await getPdfJs();
      const bytes = dataUrlToBytes(this.source);
      this.pdf = await pdfjs.getDocument({ data: bytes }).promise;
      this.updateToolbar();
      await this.renderPage();
      window.addEventListener("resize", this.boundResize);
    } catch (error) {
      console.error("Qlashh PDF viewer error", error);
      this.root.innerHTML = `<div class="custom-pdf-error"><strong>Não foi possível abrir o PDF.</strong><span>Tente recarregar a atividade ou peça ao dono da sala para anexar o arquivo novamente.</span></div>`;
      this.onError(error);
    }
  }

  paintShell() {
    this.root.innerHTML = `
      <div class="custom-pdf-shell">
        <div class="custom-pdf-toolbar">
          <div class="custom-pdf-file">
            <span class="custom-pdf-label">PDF</span>
            <strong>${this.escape(this.filename)}</strong>
          </div>
          <div class="custom-pdf-controls">
            <button class="pdf-control-button" type="button" data-pdf-action="previous">Anterior</button>
            <span class="custom-pdf-page" data-pdf-page-label>1 / 1</span>
            <button class="pdf-control-button" type="button" data-pdf-action="next">Próxima</button>
            <span class="custom-pdf-divider"></span>
            <button class="pdf-control-button compact" type="button" data-pdf-action="zoom-out" aria-label="Diminuir zoom">−</button>
            <span class="custom-pdf-zoom" data-pdf-zoom-label>100%</span>
            <button class="pdf-control-button compact" type="button" data-pdf-action="zoom-in" aria-label="Aumentar zoom">+</button>
            <button class="pdf-control-button" type="button" data-pdf-action="fit">Ajustar</button>
          </div>
        </div>
        <div class="custom-pdf-stage" data-pdf-stage>
          <div class="custom-pdf-loading" data-pdf-loading>Preparando PDF...</div>
          <canvas class="custom-pdf-canvas" data-pdf-canvas hidden></canvas>
        </div>
      </div>`;

    this.root.querySelector('[data-pdf-action="previous"]')?.addEventListener("click", () => this.goToPage(this.pageNumber - 1));
    this.root.querySelector('[data-pdf-action="next"]')?.addEventListener("click", () => this.goToPage(this.pageNumber + 1));
    this.root.querySelector('[data-pdf-action="zoom-out"]')?.addEventListener("click", () => this.setZoom(this.zoom - 0.15));
    this.root.querySelector('[data-pdf-action="zoom-in"]')?.addEventListener("click", () => this.setZoom(this.zoom + 0.15));
    this.root.querySelector('[data-pdf-action="fit"]')?.addEventListener("click", () => this.setZoom(1));
  }

  escape(value = "") {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  }

  updateToolbar() {
    if (!this.pdf || !this.root) return;
    const label = this.root.querySelector("[data-pdf-page-label]");
    const zoomLabel = this.root.querySelector("[data-pdf-zoom-label]");
    const previous = this.root.querySelector('[data-pdf-action="previous"]');
    const next = this.root.querySelector('[data-pdf-action="next"]');
    if (label) label.textContent = `${this.pageNumber} / ${this.pdf.numPages}`;
    if (zoomLabel) zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
    if (previous) previous.disabled = this.pageNumber <= 1;
    if (next) next.disabled = this.pageNumber >= this.pdf.numPages;
  }

  async goToPage(pageNumber) {
    if (!this.pdf) return;
    const target = Math.min(this.pdf.numPages, Math.max(1, Number(pageNumber || 1)));
    if (target === this.pageNumber) return;
    this.pageNumber = target;
    this.updateToolbar();
    await this.renderPage();
    this.root.querySelector("[data-pdf-stage]")?.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }

  async setZoom(value) {
    this.zoom = Math.min(2.2, Math.max(0.65, Math.round(value * 100) / 100));
    this.updateToolbar();
    await this.renderPage();
  }

  async renderPage() {
    if (!this.pdf || this.destroyed || !this.root?.isConnected) return;
    const stage = this.root.querySelector("[data-pdf-stage]");
    const canvas = this.root.querySelector("[data-pdf-canvas]");
    const loading = this.root.querySelector("[data-pdf-loading]");
    if (!stage || !canvas) return;

    try { this.renderTask?.cancel?.(); } catch {}
    if (loading) loading.hidden = false;
    canvas.hidden = true;

    const page = await this.pdf.getPage(this.pageNumber);
    const naturalViewport = page.getViewport({ scale: 1 });
    const availableWidth = Math.max(280, stage.clientWidth - 36);
    const fitScale = availableWidth / naturalViewport.width;
    const cssScale = fitScale * this.zoom;
    const viewport = page.getViewport({ scale: cssScale });
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.floor(viewport.width * pixelRatio);
    canvas.height = Math.floor(viewport.height * pixelRatio);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const context = canvas.getContext("2d", { alpha: false });
    context.setTransform(1, 0, 0, 1, 0, 0);
    this.renderTask = page.render({
      canvasContext: context,
      viewport,
      transform: pixelRatio === 1 ? null : [pixelRatio, 0, 0, pixelRatio, 0, 0]
    });
    try {
      await this.renderTask.promise;
    } catch (error) {
      if (error?.name === "RenderingCancelledException") return;
      throw error;
    }
    if (loading) loading.hidden = true;
    canvas.hidden = false;
    this.updateToolbar();
  }

  async destroy() {
    this.destroyed = true;
    clearTimeout(this.resizeTimer);
    window.removeEventListener("resize", this.boundResize);
    try { this.renderTask?.cancel?.(); } catch {}
    try { await this.pdf?.destroy?.(); } catch {}
    this.pdf = null;
  }
}
