import {
  auth,
  db,
  ref,
  get,
  onAuthStateChanged,
  signOut,
  configLooksReady,
  loginWithGoogle,
  isGoogleUser
} from "./firebase-service.js";
import {
  createRoom,
  roomExists,
  joinPlayer,
  setupPresence,
  clearPresenceListener,
  submitQuestion,
  startCreationPhase,
  finalizeCreationPhase,
  submitAnswer,
  finishAnswerPhase,
  toggleVote,
  finishVoting,
  goToNextQuestion,
  listenRoomMeta,
  listenPlayers,
  listenScores,
  listenQuestions,
  listenVotes,
  listenResponses,
  getQuestion,
  getMyResponse,
  getAnswerKey,
  getAllResponses,
  getAllVotes,
  getServerNow
} from "./room-service.js";
import {
  LETTERS,
  escapeHtml,
  normalizeCode,
  cleanNickname,
  clampNumber,
  formatTimer
} from "./utils.js";

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const state = {
  user: null,
  playerId: null,
  roomCode: null,
  meta: null,
  players: {},
  scores: {},
  questions: {},
  unsubs: [],
  phaseRenderKey: "",
  timerId: null,
  serverOffset: 0,
  selectedOption: null,
  currentQuestion: null,
  currentResponse: null,
  voteUnsub: null,
  responseUnsub: null,
  liveVotes: {},
  liveResponses: {},
  finalizeLock: false
};


function guestStorageKey() {
  return "qlashh:guestId";
}

function roomPlayerStorageKey(code) {
  return `qlashh:roomPlayer:${code}`;
}

function getOrCreateGuestId() {
  let guestId = localStorage.getItem(guestStorageKey());
  if (!guestId) {
    guestId = `guest_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(guestStorageKey(), guestId);
  }
  return guestId;
}

function getStoredRoomPlayerId(code) {
  return localStorage.getItem(roomPlayerStorageKey(code)) || "";
}

function rememberRoomPlayerId(code, playerId) {
  if (!code || !playerId) return;
  localStorage.setItem(roomPlayerStorageKey(code), playerId);
}

function resolvePlayerId() {
  return isGoogleUser(state.user) ? state.user.uid : getOrCreateGuestId();
}

const homeView = $("#homeView");
const roomView = $("#roomView");
const authArea = $("#authArea");
const gameContent = $("#gameContent");
const phaseHeader = $("#phaseHeader");
const playerList = $("#playerList");
const scoreList = $("#scoreList");

function inviteCodeFromUrl() {
  const url = new URL(location.href);
  return normalizeCode(url.searchParams.get("sala") || url.searchParams.get("room") || "");
}

function buildInviteUrl(code) {
  const baseUrl = new URL("./", document.baseURI);
  baseUrl.searchParams.set("sala", normalizeCode(code));
  baseUrl.hash = "entrar";
  return baseUrl.toString();
}

async function copyPlainText(value) {
  const text = String(value ?? "").trim();
  if (!text) throw new Error("Nada para copiar.");

  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Falha ao copiar.");
}

function activateJoinTab() {
  $$('[data-home-tab]').forEach((button) => {
    const active = button.dataset.homeTab === "join";
    button.classList.toggle("active", active);
  });
  $("#joinPanel").classList.add("active");
  $("#createPanel").classList.remove("active");
}

function applyInviteMode() {
  const code = inviteCodeFromUrl();
  document.body.classList.toggle("invite-mode", Boolean(code));
  if (!code) {
    $("#joinPanelTitle").textContent = "Participar de uma gincana";
    $("#joinPanelPill").textContent = "Google opcional";
    $("#joinCode").readOnly = false;
    return;
  }

  activateJoinTab();
  $("#joinCode").value = code;
  $("#joinCode").readOnly = true;
  $("#joinPanelTitle").textContent = `Entrar na sala ${code}`;
  $("#joinPanelPill").textContent = "Convite recebido";
  requestAnimationFrame(() => {
    $("#joinNickname")?.focus();
    $("#joinPanel")?.scrollIntoView({ block: "center" });
  });
}

function toast(message, type = "") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  $("#toastContainer").append(el);
  setTimeout(() => el.remove(), 4200);
}

function setBusy(button, busy, text = "Processando...") {
  if (!button) return;
  if (busy) {
    button.dataset.originalText = button.textContent;
    button.textContent = text;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

function isOwner() {
  return Boolean(state.playerId && state.meta && state.playerId === state.meta.ownerUid);
}

function currentNickname() {
  return state.players[state.playerId]?.nickname || "Jogador";
}

function onlinePlayers() {
  return Object.entries(state.players).filter(([, player]) => player?.online);
}

function updateUrl(code = null) {
  const url = new URL(location.href);
  if (code) url.searchParams.set("sala", code);
  else url.searchParams.delete("sala");
  history.replaceState({}, "", url);
}

function renderAuth() {
  if (!state.user || state.user.isAnonymous) {
    authArea.innerHTML = `<button id="googleLoginTop" class="btn btn-google" type="button">Entrar com Google</button>`;
    $("#googleLoginTop")?.addEventListener("click", handleGoogleLogin);
  } else {
    const photo = state.user.photoURL || "";
    authArea.innerHTML = `
      <div class="auth-profile">
        ${photo ? `<img class="auth-avatar" src="${escapeHtml(photo)}" alt="">` : `<div class="auth-avatar"></div>`}
        <div class="auth-meta"><strong>${escapeHtml(state.user.displayName || "Conta Google")}</strong><small>Google conectado</small></div>
        <button id="logoutButton" class="btn btn-ghost btn-small" type="button">Sair</button>
      </div>`;
    $("#logoutButton")?.addEventListener("click", async () => {
      if (state.roomCode) {
        toast("Saia da sala antes de desconectar a conta.", "error");
        return;
      }
      await signOut(auth);
    });
  }

  const google = isGoogleUser(state.user);
  $("#createIdentityHint").textContent = google
    ? "Conta Google conectada. Escolha apenas o apelido que usará nesta sala."
    : "Para criar uma sala, faça login com Google pelo botão no topo.";
  $("#createRoomButton").disabled = !google;
  $("#joinIdentityHint").textContent = google
    ? "Você pode entrar com Google, mas o apelido da sala continua obrigatório."
    : "Sem login Google, você entra usando apenas o apelido.";
}

async function handleGoogleLogin() {
  try {
    await loginWithGoogle();
    toast("Conta Google conectada.", "success");
  } catch (error) {
    console.error(error);
    toast(error.code === "auth/popup-closed-by-user" ? "Login cancelado." : "Não foi possível entrar com Google.", "error");
  }
}

function bindHomeTabs() {
  $$('[data-home-tab]').forEach((button) => {
    button.addEventListener("click", () => {
      $$('[data-home-tab]').forEach((b) => b.classList.toggle("active", b === button));
      $("#joinPanel").classList.toggle("active", button.dataset.homeTab === "join");
      $("#createPanel").classList.toggle("active", button.dataset.homeTab === "create");
    });
  });
}

function showHome() {
  roomView.classList.remove("active");
  homeView.classList.add("active");
  clearRoomSubscriptions();
  state.roomCode = null;
  state.meta = null;
  state.playerId = null;
  updateUrl(null);
  applyInviteMode();
}

function showRoom() {
  homeView.classList.remove("active");
  roomView.classList.add("active");
  $("#roomCodeLabel").textContent = state.roomCode;
}

function clearRoomSubscriptions() {
  state.unsubs.forEach((fn) => { try { fn?.(); } catch {} });
  state.unsubs = [];
  state.voteUnsub?.();
  state.responseUnsub?.();
  state.voteUnsub = null;
  state.responseUnsub = null;
  clearPresenceListener();
  stopTimer();
}

async function enterRoom(code) {
  clearRoomSubscriptions();
  state.roomCode = code;
  state.phaseRenderKey = "";
  state.selectedOption = null;
  updateUrl(code);
  showRoom();
  await setupPresence(code, state.playerId);

  state.unsubs.push(listenRoomMeta(code, (meta) => {
    if (!meta) {
      toast("Esta sala não existe mais.", "error");
      showHome();
      return;
    }
    const previousPhase = state.meta?.phase;
    const previousQuestion = state.meta?.currentQuestionId;
    state.meta = meta;
    renderRoomChrome();
    if (previousPhase !== meta.phase || previousQuestion !== meta.currentQuestionId || !state.phaseRenderKey) {
      renderPhase(true);
    } else {
      renderPhaseHeader();
    }
  }));

  state.unsubs.push(listenPlayers(code, (players) => {
    state.players = players;
    renderPlayers();
    renderRoomChrome();
    if (state.meta?.phase === "lobby") renderLobby();
    if (state.meta?.phase === "voting") renderVotingLive();
  }));

  state.unsubs.push(listenScores(code, (scores) => {
    state.scores = scores;
    renderScores();
    if (state.meta?.phase === "finished") renderFinished();
  }));

  state.unsubs.push(listenQuestions(code, (questions) => {
    state.questions = questions;
    if (state.meta?.phase === "creating") renderCreationFeed();
  }));
}

function renderRoomChrome() {
  if (!state.meta) return;
  const online = onlinePlayers().length;
  $("#playerCountLabel").textContent = `${online}/${state.meta.maxPlayers}`;
  renderPhaseHeader();
}

function renderPlayers() {
  const rows = Object.entries(state.players)
    .sort((a, b) => Number(b[1]?.online) - Number(a[1]?.online) || Number(a[1]?.joinedAt || 0) - Number(b[1]?.joinedAt || 0))
    .map(([uid, p]) => `
      <div class="player-row">
        <div class="player-identity">
          <span class="player-dot ${p.online ? "online" : ""}"></span>
          <span class="player-name">${escapeHtml(p.nickname || "Jogador")}</span>
        </div>
        <div class="player-badges">
          ${uid === state.meta?.ownerUid ? '<span class="mini-badge">Dono</span>' : ""}
          ${p.google ? '<span class="mini-badge">Google</span>' : ""}
        </div>
      </div>`).join("");
  playerList.innerHTML = rows || '<div class="empty-note">Nenhum jogador.</div>';
}

function renderScores() {
  const data = Object.entries(state.players).map(([uid, p]) => ({ uid, name: p.nickname || "Jogador", score: Number(state.scores[uid] || 0) }));
  data.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  scoreList.innerHTML = data.map((item, index) => `
    <div class="score-row">
      <span>${index + 1}. ${escapeHtml(item.name)}</span>
      <strong>${item.score}</strong>
    </div>`).join("") || '<div class="empty-note">O placar aparecerá aqui.</div>';
}

function renderPhaseHeader() {
  if (!state.meta) return;
  const labels = {
    lobby: ["Aguardando jogadores", "Lobby"],
    creating: ["Criem o máximo que conseguirem", "Criação de questões"],
    answering: ["Responda antes do tempo acabar", "Questão em andamento"],
    voting: ["Conversem e votem contra respostas incorretas", "Discussão discursiva"],
    result: ["Confira como ficou a rodada", "Resultado"],
    finished: ["Partida encerrada", "Ranking final"]
  };
  const [small, title] = labels[state.meta.phase] || ["QLashh", "Sala"];
  phaseHeader.innerHTML = `
    <div class="phase-title"><small>${small}</small><strong>${title}</strong></div>
    ${["creating", "answering"].includes(state.meta.phase) ? '<div id="phaseTimer" class="timer">00:00</div>' : ""}
  `;
  if (["creating", "answering"].includes(state.meta.phase)) startTimer();
  else stopTimer();
}

function startTimer() {
  stopTimer();
  const timer = $("#phaseTimer");
  if (!timer || !state.meta?.phaseEndsAt) return;

  const tick = async () => {
    const now = Date.now() + state.serverOffset;
    const remaining = Number(state.meta.phaseEndsAt) - now;
    timer.textContent = formatTimer(remaining);
    timer.classList.toggle("danger", remaining <= 10000);

    if (remaining <= 0 && isOwner() && !state.finalizeLock) {
      state.finalizeLock = true;
      try {
        if (state.meta.phase === "creating") await finalizeCreationPhase(state.roomCode);
        else if (state.meta.phase === "answering") await finishAnswerPhase(state.roomCode);
      } catch (error) {
        toast(error.message || "Não foi possível avançar a fase.", "error");
      } finally {
        setTimeout(() => { state.finalizeLock = false; }, 800);
      }
    }
  };
  tick();
  state.timerId = setInterval(tick, 250);
}

function stopTimer() {
  if (state.timerId) clearInterval(state.timerId);
  state.timerId = null;
}

async function renderPhase(force = false) {
  if (!state.meta) return;
  const key = `${state.meta.phase}:${state.meta.currentQuestionId || ""}:${state.meta.currentIndex}`;
  if (!force && state.phaseRenderKey === key) return;
  state.phaseRenderKey = key;
  state.voteUnsub?.();
  state.responseUnsub?.();
  state.voteUnsub = null;
  state.responseUnsub = null;
  state.liveVotes = {};
  state.liveResponses = {};

  switch (state.meta.phase) {
    case "lobby": renderLobby(); break;
    case "creating": renderCreating(); break;
    case "answering": await renderAnswering(); break;
    case "voting": await renderVoting(); break;
    case "result": await renderResult(); break;
    case "finished": renderFinished(); break;
    default: renderLobby();
  }
}

function renderLobby() {
  const online = onlinePlayers().length;
  gameContent.innerHTML = `
    <div class="center-state"><div class="center-state-inner">
      <div class="big-icon big-icon-brand">Q</div>
      <h2>${isOwner() ? "Sua sala está pronta" : "Você entrou na sala"}</h2>
      <p>Compartilhe o código <strong>${state.roomCode}</strong>. A partida pode começar com 2 jogadores online.</p>
      <div class="settings-summary">
        <div class="summary-item"><span>Limite</span><strong>${state.meta.maxPlayers} jogadores</strong></div>
        <div class="summary-item"><span>Criação</span><strong>${state.meta.creationSeconds}s</strong></div>
        <div class="summary-item"><span>Resposta</span><strong>${state.meta.answerSeconds}s</strong></div>
      </div>
      <div class="owner-actions">
        ${isOwner() ? `<button id="startGameButton" class="btn btn-primary" ${online < 2 ? "disabled" : ""}>Iniciar criação de questões</button>` : '<span class="status-chip green">Aguardando o dono iniciar</span>'}
      </div>
    </div></div>`;

  $("#startGameButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Iniciando...");
    try { await startCreationPhase(state.roomCode); }
    catch (error) { toast(error.message, "error"); setBusy(event.currentTarget, false); }
  });
}

function renderCreating() {
  gameContent.innerHTML = `
    <div class="creator-layout">
      <div class="creator-card">
        <div class="type-switch">
          <button type="button" class="active" data-qtype="multiple">Múltipla escolha</button>
          <button type="button" data-qtype="discursive">Discursiva</button>
        </div>

        <form id="questionForm" class="form-stack">
          <input type="hidden" id="questionType" value="multiple">
          <label><span>Pergunta</span><textarea id="questionText" maxlength="500" placeholder="Digite uma questão clara e objetiva..." required></textarea></label>
          <div id="multipleFields">
            <div class="options-list" id="optionsList"></div>
            <button id="addOptionButton" class="btn btn-ghost btn-small" type="button" style="margin-top:10px">+ Adicionar alternativa</button>
            <p class="helper" style="margin-top:8px">Marque o círculo da alternativa correta. De 2 a 6 alternativas.</p>
          </div>
          <div id="discursiveHint" class="threshold-box" hidden>
            Após todos responderem, as respostas serão exibidas para discussão. Cada jogador poderá votar contra quantas respostas considerar incorretas.
          </div>
          <button class="btn btn-primary" type="submit">Registrar questão</button>
        </form>
      </div>

      <aside class="creator-side">
        <div class="creator-stat"><span>Questões que você criou</span><strong id="myQuestionCount">0</strong></div>
        <div>
          <div class="sidebar-title"><span>Questões registradas</span></div>
          <div id="creationFeed" class="creation-feed"></div>
        </div>
      </aside>
    </div>`;

  setupQuestionEditor();
  renderCreationFeed();
}

function setupQuestionEditor() {
  const optionsList = $("#optionsList");
  let options = ["", "", "", ""];
  let correct = 0;

  const paintOptions = () => {
    optionsList.innerHTML = options.map((value, index) => `
      <div class="option-edit-row">
        <label class="option-radio" title="Marcar como correta"><input type="radio" name="correctOption" value="${index}" ${correct === index ? "checked" : ""}></label>
        <input class="option-text" data-index="${index}" maxlength="180" value="${escapeHtml(value)}" placeholder="Alternativa ${LETTERS[index]}">
        <button class="remove-option" data-remove-index="${index}" type="button" ${options.length <= 2 ? "disabled" : ""}>Remover</button>
      </div>`).join("");

    $$('input[name="correctOption"]', optionsList).forEach((radio) => radio.addEventListener("change", () => { correct = Number(radio.value); }));
    $$(".option-text", optionsList).forEach((input) => input.addEventListener("input", () => { options[Number(input.dataset.index)] = input.value; }));
    $$("[data-remove-index]", optionsList).forEach((button) => button.addEventListener("click", () => {
      const index = Number(button.dataset.removeIndex);
      options.splice(index, 1);
      if (correct === index) correct = 0;
      else if (correct > index) correct--;
      paintOptions();
    }));
  };
  paintOptions();

  $("#addOptionButton").addEventListener("click", () => {
    if (options.length >= 6) return toast("O máximo é 6 alternativas.", "error");
    options.push("");
    paintOptions();
  });

  $$('[data-qtype]').forEach((button) => button.addEventListener("click", () => {
    $$('[data-qtype]').forEach((b) => b.classList.toggle("active", b === button));
    $("#questionType").value = button.dataset.qtype;
    $("#multipleFields").hidden = button.dataset.qtype !== "multiple";
    $("#discursiveHint").hidden = button.dataset.qtype !== "discursive";
  }));

  $("#questionForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.submitter;
    const type = $("#questionType").value;
    const text = $("#questionText").value.trim();
    if (text.length < 5) return toast("Escreva uma pergunta um pouco mais completa.", "error");

    let payload = { type, text, authorNickname: currentNickname() };
    if (type === "multiple") {
      const normalized = options.map((o) => o.trim());
      if (normalized.length < 2 || normalized.some((o) => !o)) return toast("Preencha todas as alternativas.", "error");
      if (new Set(normalized.map((o) => o.toLowerCase())).size !== normalized.length) return toast("Evite alternativas duplicadas.", "error");
      payload = { ...payload, options: normalized, correctIndex: correct };
    }

    setBusy(button, true, "Salvando...");
    try {
      await submitQuestion(state.roomCode, state.playerId, payload);
      $("#questionText").value = "";
      if (type === "multiple") {
        options = ["", "", "", ""];
        correct = 0;
        paintOptions();
      }
      toast("Questão registrada! Crie outra enquanto há tempo.", "success");
    } catch (error) {
      console.error(error);
      toast(error.message || "Não foi possível registrar a questão.", "error");
    } finally {
      setBusy(button, false);
    }
  });
}

function renderCreationFeed() {
  const feed = $("#creationFeed");
  const counter = $("#myQuestionCount");
  if (!feed || !counter) return;
  const entries = Object.entries(state.questions).sort((a,b) => Number(b[1].createdAt || 0) - Number(a[1].createdAt || 0));
  counter.textContent = entries.filter(([, q]) => q.authorUid === state.playerId).length;
  feed.innerHTML = entries.map(([, q]) => `
    <div class="creation-item">
      <small>${q.type === "multiple" ? "Múltipla escolha" : "Discursiva"} - ${escapeHtml(q.authorNickname)}</small>
      <p>${escapeHtml(q.text)}</p>
    </div>`).join("") || '<div class="empty-note">As questões aparecerão aqui.</div>';
}

async function renderAnswering() {
  gameContent.innerHTML = $("#spinnerTemplate").innerHTML;
  const qid = state.meta.currentQuestionId;
  const [question, response] = await Promise.all([
    getQuestion(state.roomCode, qid),
    getMyResponse(state.roomCode, qid, state.playerId)
  ]);
  state.currentQuestion = question;
  state.currentResponse = response;
  state.selectedOption = response?.value ?? null;
  if (!question) return;

  const number = Number(state.meta.currentIndex) + 1;
  const total = Object.keys(state.questions).length;
  const typeLabel = question.type === "multiple" ? "Múltipla escolha" : "Discursiva";

  gameContent.innerHTML = `
    <div class="question-wrap">
      <div class="question-meta"><span>${typeLabel}</span><span>Questão ${number} de ${total}</span></div>
      <h2 class="question-title">${escapeHtml(question.text)}</h2>
      <div id="answerArea"></div>
    </div>`;
  renderAnswerArea();
}

function renderAnswerArea() {
  const area = $("#answerArea");
  const q = state.currentQuestion;
  if (!area || !q) return;

  if (state.currentResponse) {
    area.innerHTML = `<div class="submitted-state">Resposta enviada. Aguarde os outros jogadores.</div>`;
    return;
  }

  if (q.type === "multiple") {
    area.innerHTML = `
      <div class="answer-options">
        ${(q.options || []).map((option, index) => `
          <button type="button" class="answer-option ${state.selectedOption === index ? "selected" : ""}" data-answer-index="${index}">
            <span class="answer-letter">${LETTERS[index]}</span><span>${escapeHtml(option)}</span>
          </button>`).join("")}
      </div>
      <div class="answer-footer"><button id="submitMultipleButton" class="btn btn-primary" ${state.selectedOption === null ? "disabled" : ""}>Confirmar resposta</button></div>`;

    $$('[data-answer-index]').forEach((button) => button.addEventListener("click", () => {
      state.selectedOption = Number(button.dataset.answerIndex);
      renderAnswerArea();
    }));
    $("#submitMultipleButton")?.addEventListener("click", async (event) => {
      setBusy(event.currentTarget, true, "Enviando...");
      try {
        await submitAnswer(state.roomCode, state.meta.currentQuestionId, state.playerId, state.selectedOption);
        state.currentResponse = { value: state.selectedOption };
        renderAnswerArea();
      } catch (error) { toast(error.message || "Não foi possível responder.", "error"); setBusy(event.currentTarget, false); }
    });
  } else {
    area.innerHTML = `
      <label><span>Sua resposta</span><textarea id="discursiveAnswer" maxlength="1200" placeholder="Escreva sua resposta..."></textarea></label>
      <div class="answer-footer"><button id="submitDiscursiveButton" class="btn btn-primary">Enviar resposta</button></div>`;
    $("#submitDiscursiveButton").addEventListener("click", async (event) => {
      const value = $("#discursiveAnswer").value.trim();
      if (!value) return toast("Digite sua resposta antes de enviar.", "error");
      setBusy(event.currentTarget, true, "Enviando...");
      try {
        await submitAnswer(state.roomCode, state.meta.currentQuestionId, state.playerId, value);
        state.currentResponse = { value };
        renderAnswerArea();
      } catch (error) { toast(error.message || "Não foi possível responder.", "error"); setBusy(event.currentTarget, false); }
    });
  }
}

async function renderVoting() {
  gameContent.innerHTML = $("#spinnerTemplate").innerHTML;
  const qid = state.meta.currentQuestionId;
  state.currentQuestion = await getQuestion(state.roomCode, qid);
  gameContent.innerHTML = `
    <div class="question-wrap">
      <div class="question-meta"><span>Questão discursiva</span><span>Discussão aberta</span></div>
      <h2 class="question-title">${escapeHtml(state.currentQuestion?.text || "")}</h2>
      <div id="votingArea"></div>
    </div>`;

  state.responseUnsub = listenResponses(state.roomCode, qid, (responses) => {
    state.liveResponses = responses;
    renderVotingLive();
  });
  state.voteUnsub = listenVotes(state.roomCode, qid, (votes) => {
    state.liveVotes = votes;
    renderVotingLive();
  });
}

function renderVotingLive() {
  const area = $("#votingArea");
  if (!area || state.meta?.phase !== "voting") return;
  const online = onlinePlayers().length;
  const threshold = Math.max(1, Math.ceil(online / 2));
  const responses = state.liveResponses || {};

  area.innerHTML = `
    <div class="threshold-box">
      Há <strong>${online}</strong> jogador(es) online. Uma resposta é anulada ao atingir <strong>${threshold} voto(s) contra</strong> - metade dos jogadores online, arredondada para cima.
    </div>
    <div class="vote-grid">
      ${Object.entries(responses).map(([targetUid, response]) => {
        const votesFor = state.liveVotes[targetUid] || {};
        const voteCount = Object.values(votesFor).filter(Boolean).length;
        const invalid = voteCount >= threshold;
        const myVote = Boolean(votesFor[state.playerId]);
        const self = targetUid === state.playerId;
        return `
          <div class="vote-card ${invalid ? "invalid" : "valid"}">
            <div class="vote-head">
              <span class="vote-author">${escapeHtml(state.players[targetUid]?.nickname || "Jogador")}${self ? " (você)" : ""}</span>
              <span class="vote-count">${voteCount}/${threshold} contra - ${invalid ? "ANULADA" : "válida"}</span>
            </div>
            <div class="vote-text">${escapeHtml(response.value || "")}</div>
            <div class="vote-actions">
              ${self ? '<span class="status-chip">Você não vota contra sua própria resposta</span>' : `<button type="button" class="btn btn-ghost btn-small vote-btn ${myVote ? "active" : ""}" data-vote-target="${targetUid}" data-voted="${myVote}">${myVote ? "Remover voto contra" : "Votar contra"}</button>`}
            </div>
          </div>`;
      }).join("") || '<div class="empty-note">Ninguém enviou resposta discursiva.</div>'}
    </div>
    ${isOwner() ? '<div class="answer-footer"><button id="finishVotingButton" class="btn btn-primary">Encerrar votação e pontuar</button></div>' : '<div class="answer-footer"><span class="status-chip green">Aguardando o dono encerrar a votação</span></div>'}
  `;

  $$('[data-vote-target]', area).forEach((button) => button.addEventListener("click", async () => {
    const targetUid = button.dataset.voteTarget;
    const currentlyVoted = button.dataset.voted === "true";
    try { await toggleVote(state.roomCode, state.meta.currentQuestionId, state.playerId, targetUid, !currentlyVoted); }
    catch (error) { toast(error.message || "Não foi possível registrar o voto.", "error"); }
  }));

  $("#finishVotingButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Pontuando...");
    try { await finishVoting(state.roomCode); }
    catch (error) { toast(error.message || "Não foi possível encerrar a votação.", "error"); setBusy(event.currentTarget, false); }
  });
}

async function renderResult() {
  gameContent.innerHTML = $("#spinnerTemplate").innerHTML;
  const qid = state.meta.currentQuestionId;
  const question = await getQuestion(state.roomCode, qid);
  const responses = await getAllResponses(state.roomCode, qid);
  state.currentQuestion = question;
  if (!question) return;

  let body = "";
  if (question.type === "multiple") {
    const key = await getAnswerKey(state.roomCode, qid);
    const correctIndex = Number(key?.correctIndex);
    body = `
      <div class="result-grid">
        ${(question.options || []).map((option, index) => `<div class="result-option ${index === correctIndex ? "correct" : ""}"><span class="answer-letter">${LETTERS[index]}</span><span>${escapeHtml(option)}${index === correctIndex ? " - correta" : ""}</span></div>`).join("")}
      </div>
      <div style="margin-top:18px" class="threshold-box">${Object.values(responses).filter((r) => Number(r.value) === correctIndex).length} de ${Object.keys(responses).length} resposta(s) enviada(s) acertaram.</div>`;
  } else {
    const votes = await getAllVotes(state.roomCode, qid);
    const online = onlinePlayers().length;
    const threshold = Math.max(1, Math.ceil(online / 2));
    body = `<div class="vote-grid">${Object.entries(responses).map(([uid, response]) => {
      const count = Object.values(votes[uid] || {}).filter(Boolean).length;
      const invalid = count >= threshold;
      return `<div class="vote-card ${invalid ? "invalid" : "valid"}"><div class="vote-head"><span class="vote-author">${escapeHtml(state.players[uid]?.nickname || "Jogador")}</span><span class="status-chip ${invalid ? "red" : "green"}">${invalid ? "Anulada" : "+100 pontos"}</span></div><div class="vote-text">${escapeHtml(response.value || "")}</div><div class="vote-count" style="margin-top:8px">${count} voto(s) contra</div></div>`;
    }).join("")}</div>`;
  }

  gameContent.innerHTML = `
    <div class="question-wrap">
      <div class="question-meta"><span>Resultado</span><span>Questão ${Number(state.meta.currentIndex) + 1}</span></div>
      <h2 class="question-title">${escapeHtml(question.text)}</h2>
      ${body}
      <div class="answer-footer">
        ${isOwner() ? '<button id="nextQuestionButton" class="btn btn-primary">Próxima questão</button>' : '<span class="status-chip green">Aguardando a próxima questão</span>'}
      </div>
    </div>`;

  $("#nextQuestionButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Avançando...");
    try { await goToNextQuestion(state.roomCode); }
    catch (error) { toast(error.message || "Não foi possível avançar.", "error"); setBusy(event.currentTarget, false); }
  });
}

function renderFinished() {
  const ranking = Object.entries(state.players).map(([uid, p]) => ({ uid, name: p.nickname || "Jogador", score: Number(state.scores[uid] || 0) })).sort((a,b) => b.score - a.score || a.name.localeCompare(b.name));
  gameContent.innerHTML = `
    <div class="center-state"><div class="center-state-inner" style="width:min(650px,100%)">
      <div class="big-icon big-icon-brand">Q</div>
      <h2>Gincana finalizada!</h2>
      <p>Ranking final da sala ${state.roomCode}.</p>
      <div class="ranking">
        ${ranking.map((item, index) => `<div class="rank-row"><span class="rank-pos">${index + 1}º</span><span>${escapeHtml(item.name)}</span><span class="rank-score">${item.score} pts</span></div>`).join("")}
      </div>
      <div class="owner-actions" style="margin-top:20px"><button id="leaveRoomButton" class="btn btn-secondary">Voltar ao início</button></div>
    </div></div>`;
  $("#leaveRoomButton")?.addEventListener("click", showHome);
}

async function tryRestoreRoomFromUrl() {
  const code = inviteCodeFromUrl();
  if (!code) return;
  applyInviteMode();
  const storedPlayerId = isGoogleUser(state.user) ? state.user.uid : getStoredRoomPlayerId(code);
  if (!storedPlayerId) return;
  const playerSnap = await get(ref(db, `rooms/${code}/players/${storedPlayerId}`));
  if (playerSnap.exists()) {
    state.playerId = storedPlayerId;
    await enterRoom(code);
  }
}

$("#joinCode").addEventListener("input", (event) => { event.target.value = normalizeCode(event.target.value); });

$("#createForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!configLooksReady) return toast("Configure primeiro o arquivo js/firebase-config.js.", "error");
  if (!isGoogleUser(state.user)) return toast("Faça login com Google para criar uma sala.", "error");

  const nickname = cleanNickname($("#createNickname").value);
  if (nickname.length < 2) return toast("Escolha um apelido com pelo menos 2 caracteres.", "error");

  const button = event.submitter;
  setBusy(button, true, "Criando...");
  try {
    const code = await createRoom({
      nickname,
      maxPlayers: clampNumber($("#maxPlayers").value, 2, 10, 10),
      creationSeconds: clampNumber($("#creationSeconds").value, 15, 300, 60),
      answerSeconds: clampNumber($("#answerSeconds").value, 5, 180, 30)
    });
    state.playerId = state.user.uid;
    rememberRoomPlayerId(code, state.playerId);
    toast(`Sala ${code} criada!`, "success");
    await enterRoom(code);
  } catch (error) {
    console.error(error);
    toast(error.message || "Não foi possível criar a sala.", "error");
    setBusy(button, false);
  }
});

$("#joinForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!configLooksReady) return toast("Configure primeiro o arquivo js/firebase-config.js.", "error");
  const code = normalizeCode($("#joinCode").value);
  const nickname = cleanNickname($("#joinNickname").value);
  if (code.length !== 6) return toast("Digite um código de sala válido com 6 caracteres.", "error");
  if (nickname.length < 2) return toast("Escolha um apelido com pelo menos 2 caracteres.", "error");

  const button = event.submitter;
  setBusy(button, true, "Entrando...");
  try {
    const meta = await roomExists(code);
    if (!meta) throw new Error("Sala não encontrada.");
    state.playerId = resolvePlayerId();
    await joinPlayer(code, state.playerId, nickname, { google: isGoogleUser(state.user) });
    rememberRoomPlayerId(code, state.playerId);
    await enterRoom(code);
  } catch (error) {
    console.error(error);
    toast(error.message || "Não foi possível entrar na sala.", "error");
    setBusy(button, false);
  }
});

$("#copyCodeButton").addEventListener("click", async (event) => {
  event.preventDefault();
  event.stopPropagation();
  const code = normalizeCode($("#roomCodeLabel").textContent || state.roomCode || "");
  if (code.length !== 6) return toast("Código da sala indisponível.", "error");
  try {
    await copyPlainText(code);
    toast(`Código ${code} copiado.`, "success");
  } catch {
    toast(`Código da sala: ${code}`, "error");
  }
});

$("#copyRoomLinkButton").addEventListener("click", async (event) => {
  event.preventDefault();
  event.stopPropagation();
  const code = normalizeCode($("#roomCodeLabel").textContent || state.roomCode || "");
  if (code.length !== 6) return toast("Código da sala indisponível.", "error");
  const inviteUrl = buildInviteUrl(code);
  try {
    await copyPlainText(inviteUrl);
    toast("Link da sala copiado.", "success");
  } catch {
    toast("Não foi possível copiar o link.", "error");
  }
});

bindHomeTabs();

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  renderAuth();
  if (!state.roomCode) {
    applyInviteMode();
    await tryRestoreRoomFromUrl();
  }
});

(async function init() {
  try {
    const snap = await get(ref(db, ".info/serverTimeOffset"));
    state.serverOffset = snap.val() || 0;
  } catch {}

  const code = inviteCodeFromUrl();
  if (code) applyInviteMode();
  if (!configLooksReady) {
    toast("Projeto criado. Agora preencha js/firebase-config.js com as credenciais do seu Firebase.");
  }
})();
