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
  updateRoomSettings,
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
  getAllVotes
} from "./room-service.js";
import {
  LETTERS,
  escapeHtml,
  normalizeCode,
  cleanNickname,
  cleanRoomName,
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

const homeView = $("#homeView");
const roomView = $("#roomView");
const authArea = $("#authArea");
const gameContent = $("#gameContent");
const phaseHeader = $("#phaseHeader");
const playerList = $("#playerList");

function guestStorageKey() {
  return "qlash:guestId";
}
function roomPlayerStorageKey(code) {
  return `qlash:roomPlayer:${code}`;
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

function inviteCodeFromUrl() {
  const url = new URL(location.href);
  return normalizeCode(url.searchParams.get("sala") || url.searchParams.get("room") || "");
}

function buildInviteUrl(code) {
  const baseUrl = new URL("./arena.html", document.baseURI);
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
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Falha ao copiar.");
}

function onlinePlayers() {
  return Object.entries(state.players).filter(([, player]) => player?.online);
}
function currentNickname() {
  return state.players[state.playerId]?.nickname || "Jogador";
}
function isOwner() {
  return Boolean(state.playerId && state.meta && state.playerId === state.meta.ownerPlayerId);
}
function questionModeLabel(meta = state.meta) {
  if (!meta) return "Ambas";
  if (meta.allowMultiple && meta.allowDiscursive) return "Múltipla escolha e discursiva";
  if (meta.allowMultiple) return "Somente múltipla escolha";
  if (meta.allowDiscursive) return "Somente discursiva";
  return "Nenhum tipo ativo";
}
function scoringLabel(meta = state.meta) {
  return meta?.scoringEnabled ? "Ativa" : "Desativada";
}

function googleButtonMarkup(id, label = "Entrar com Google") {
  return `<button id="${id}" class="google-button" type="button"><img class="google-g" src="./assets/google-g-logo.png" alt=""><span>${label}</span></button>`;
}

async function handleGoogleLogin() {
  try {
    await loginWithGoogle();
    toast("Login realizado com sucesso.", "success");
  } catch (error) {
    const message = error?.code === "auth/popup-closed-by-user" ? "Login cancelado." : (error.message || "Não foi possível entrar com Google.");
    toast(message, "error");
  }
}

function renderAuth() {
  const user = state.user;
  const googleConnected = isGoogleUser(user);

  if (!googleConnected) {
    authArea.innerHTML = googleButtonMarkup("googleLoginTop");
    $("#googleLoginTop")?.addEventListener("click", handleGoogleLogin);
  } else {
    authArea.innerHTML = `
      <div class="auth-profile">
        <img class="auth-avatar" src="${escapeHtml(user.photoURL || "")}" alt="Foto do usuário">
        <div class="auth-meta">
          <strong>${escapeHtml(user.displayName || "Conta Google")}</strong>
          <small>${escapeHtml(user.email || "")}</small>
        </div>
      </div>
      <button id="logoutTop" class="btn btn-secondary btn-small" type="button">Sair</button>`;
    $("#logoutTop")?.addEventListener("click", async () => {
      if (state.roomCode) {
        toast("Volte para a arena antes de sair da conta Google.", "error");
        return;
      }
      await signOut(auth);
      toast("Sessão Google encerrada.");
    });
  }

  const prompt = $("#authPromptArea");
  if (prompt) {
    if (googleConnected) {
      prompt.innerHTML = `
        <div class="auth-prompt-copy">
          <strong>Conta Google conectada</strong>
          <span>Você pode criar salas. O apelido continua sendo escolhido separadamente.</span>
        </div>
        <span class="status-chip green">Conectado</span>`;
    } else {
      prompt.innerHTML = `
        <div class="auth-prompt-copy">
          <strong>Quer criar uma sala?</strong>
          <span>O Google é obrigatório apenas para quem cria. Para entrar em uma sala, basta apelido e código.</span>
        </div>
        ${googleButtonMarkup("googleLoginPrompt")}`;
      $("#googleLoginPrompt")?.addEventListener("click", handleGoogleLogin);
    }
  }

  $("#joinIdentityHint").textContent = googleConnected
    ? "Sua conta Google está conectada; o apelido da sala continua obrigatório."
    : "Para entrar não é necessário fazer login com Google.";
  $("#createIdentityHint").textContent = googleConnected
    ? "Conta Google conectada. Agora escolha o nome da sala e seu apelido."
    : "Faça login com Google no botão acima para liberar a criação de sala.";

  const createButton = $("#createRoomButton");
  if (createButton) createButton.disabled = !googleConnected;
}

function bindHomeTabs() {
  $$('[data-home-tab]').forEach((button) => button.addEventListener("click", () => {
    const tab = button.dataset.homeTab;
    $$('[data-home-tab]').forEach((item) => item.classList.toggle("active", item === button));
    $("#joinPanel").classList.toggle("active", tab === "join");
    $("#createPanel").classList.toggle("active", tab === "create");
  }));
}

function activateJoinTab() {
  $$('[data-home-tab]').forEach((item) => item.classList.toggle("active", item.dataset.homeTab === "join"));
  $("#joinPanel").classList.add("active");
  $("#createPanel").classList.remove("active");
}

function applyInviteMode() {
  const code = inviteCodeFromUrl();
  if (!code) return;
  activateJoinTab();
  $("#joinCode").value = code;
  $("#joinPanelTitle").textContent = "Entrar por convite";
  setTimeout(() => $("#joinNickname")?.focus(), 50);
}

function showHome() {
  state.unsubs.forEach((unsub) => unsub?.());
  state.unsubs = [];
  state.voteUnsub?.();
  state.responseUnsub?.();
  state.voteUnsub = null;
  state.responseUnsub = null;
  clearPresenceListener();
  state.roomCode = null;
  state.meta = null;
  state.playerId = null;
  state.players = {};
  state.scores = {};
  state.questions = {};
  state.phaseRenderKey = "";
  stopTimer();
  homeView.classList.add("active");
  roomView.classList.remove("active");
  history.replaceState({}, "", "./arena.html");
  applyInviteMode();
}

async function enterRoom(code) {
  state.roomCode = code;
  homeView.classList.remove("active");
  roomView.classList.add("active");
  history.replaceState({}, "", buildInviteUrl(code));
  await setupPresence(code, state.playerId);
  setupRoomListeners(code);
}

function setupRoomListeners(code) {
  state.unsubs.forEach((unsub) => unsub?.());
  state.unsubs = [];

  state.unsubs.push(listenRoomMeta(code, async (meta) => {
    state.meta = meta;
    $("#roomCodeLabel").textContent = code;
    $("#roomNameLabel").textContent = meta?.roomName || "Sala";
    const settingsButton = $("#openSettingsButton");
    if (settingsButton) settingsButton.hidden = !(isOwner() && meta?.phase === "lobby");
    renderPhaseHeader();
    await renderPhase(meta?.phase === "lobby");
  }));

  state.unsubs.push(listenPlayers(code, (players) => {
    state.players = players;
    renderPlayerList();
    if (state.meta?.phase === "lobby") renderPhase(true);
    else if (state.meta?.phase === "voting") renderVotingLive();
    else if (state.meta?.phase === "finished") renderPhase(true);
  }));

  state.unsubs.push(listenScores(code, (scores) => {
    state.scores = scores;
    renderPlayerList();
    if (state.meta?.phase === "finished") renderPhase(true);
  }));

  state.unsubs.push(listenQuestions(code, (questions) => {
    state.questions = questions;
    if (state.meta?.phase === "creating") renderCreationFeed();
  }));
}

function orderedPlayers() {
  return Object.entries(state.players)
    .map(([uid, player]) => ({ uid, ...player, score: Number(state.scores[uid] || 0) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.online !== b.online) return Number(b.online) - Number(a.online);
      return String(a.nickname || "").localeCompare(String(b.nickname || ""), "pt-BR");
    });
}

function renderPlayerList() {
  const online = onlinePlayers().length;
  $("#playerCountLabel").textContent = `${online}/${state.meta?.maxPlayers || 10}`;
  const rows = orderedPlayers().map((player, index) => {
    const isMe = player.uid === state.playerId;
    const isOwnerPlayer = player.uid === state.meta?.ownerPlayerId;
    return `
      <div class="player-row ${isMe ? "highlight" : ""}">
        <div class="player-left">
          <span class="player-dot ${player.online ? "online" : ""}"></span>
          <div class="player-meta">
            <div class="player-name">${index + 1}. ${escapeHtml(player.nickname || "Jogador")}${isMe ? " (você)" : ""}</div>
            <div class="player-extra">
              ${isOwnerPlayer ? '<span class="mini-badge">Dono</span>' : ""}
              ${player.google ? '<span class="mini-badge">Google</span>' : ""}
              ${!player.online ? '<span class="mini-badge">Offline</span>' : ""}
            </div>
          </div>
        </div>
        <div class="player-score">${state.meta?.scoringEnabled ? `${player.score} pts` : "sem pontos"}</div>
      </div>`;
  }).join("");
  playerList.innerHTML = rows || '<div class="empty-note">Nenhum jogador na sala.</div>';
}

function renderPhaseHeader() {
  if (!state.meta) return;
  const labels = {
    lobby: ["Aguardando jogadores e configurações", "Lobby da sala"],
    creating: ["Hora de criar perguntas", "Criação de questões"],
    answering: ["Responda antes do tempo acabar", "Questão em andamento"],
    voting: ["Discuta as respostas e vote contra o que estiver errado", "Discussão discursiva"],
    result: ["Confira como ficou a rodada", "Resultado da questão"],
    finished: ["Partida encerrada", "Resultado final"]
  };
  const [small, title] = labels[state.meta.phase] || ["Qlash", "Sala"];
  const showTimer = (state.meta.phase === "creating" && state.meta.useCreationTimer !== false) || (state.meta.phase === "answering" && state.meta.useAnswerTimer !== false);
  phaseHeader.innerHTML = `
    <div class="phase-title"><small>${small}</small><strong>${escapeHtml(state.meta.roomName || "Sala")} · ${title}</strong></div>
    ${showTimer ? '<div id="phaseTimer" class="timer">00:00</div>' : ""}
  `;
  if (showTimer) startTimer();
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
    <div class="center-state">
      <div class="center-state-inner">
        <div class="big-icon-brand">Q</div>
        <h2>${isOwner() ? "Sala pronta para começar" : "Você entrou na sala"}</h2>
        <p>${isOwner() ? "Revise as configurações pelo botão no topo e inicie quando houver pelo menos 2 jogadores online." : "Aguarde o dono da sala iniciar a fase de criação de questões."}</p>
        <div class="settings-summary">
          <div class="summary-item"><span>Criação</span><strong>${state.meta.useCreationTimer !== false ? `${state.meta.creationSeconds}s` : "Sem limite"}</strong></div>
          <div class="summary-item"><span>Resposta</span><strong>${state.meta.useAnswerTimer !== false ? `${state.meta.answerSeconds}s` : "Sem limite"}</strong></div>
          <div class="summary-item"><span>Questões</span><strong>${questionModeLabel()}</strong></div>
          <div class="summary-item"><span>Pontuação</span><strong>${scoringLabel()}</strong></div>
        </div>
        <div class="owner-actions">
          ${isOwner() ? `<button id="startGameButton" class="btn btn-primary btn-large" ${online < 2 ? "disabled" : ""}>Iniciar partida</button>` : '<span class="status-chip green">Aguardando o dono iniciar</span>'}
        </div>
      </div>
    </div>`;

  $("#startGameButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Iniciando...");
    try { await startCreationPhase(state.roomCode); }
    catch (error) { toast(error.message, "error"); setBusy(event.currentTarget, false); }
  });
}

function populateSettingsDialog() {
  if (!state.meta) return;
  $("#settingsRoomName").value = state.meta.roomName || "";
  $("#settingsMaxPlayers").value = state.meta.maxPlayers ?? 10;
  $("#useCreationTimer").checked = state.meta.useCreationTimer !== false;
  $("#settingsCreationSeconds").value = state.meta.creationSeconds ?? 60;
  $("#useAnswerTimer").checked = state.meta.useAnswerTimer !== false;
  $("#settingsAnswerSeconds").value = state.meta.answerSeconds ?? 30;
  $("#allowMultiple").checked = Boolean(state.meta.allowMultiple);
  $("#allowDiscursive").checked = Boolean(state.meta.allowDiscursive);
  $("#scoringEnabled").checked = Boolean(state.meta.scoringEnabled);
  syncTimerFields();
}

function syncTimerFields() {
  const creationInput = $("#settingsCreationSeconds");
  const answerInput = $("#settingsAnswerSeconds");
  if (creationInput) creationInput.disabled = !$("#useCreationTimer").checked;
  if (answerInput) answerInput.disabled = !$("#useAnswerTimer").checked;
}

function openSettingsDialog() {
  if (!isOwner() || state.meta?.phase !== "lobby") return;
  populateSettingsDialog();
  const dialog = $("#settingsDialog");
  if (dialog && !dialog.open) dialog.showModal();
}

function closeSettingsDialog() {
  const dialog = $("#settingsDialog");
  if (dialog?.open) dialog.close();
}

function bindSettingsDialog() {
  $("#openSettingsButton")?.addEventListener("click", openSettingsDialog);
  $("#closeSettingsButton")?.addEventListener("click", closeSettingsDialog);
  $("#cancelSettingsButton")?.addEventListener("click", closeSettingsDialog);
  $("#settingsDialog")?.addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeSettingsDialog();
  });
  $("#useCreationTimer")?.addEventListener("change", syncTimerFields);
  $("#useAnswerTimer")?.addEventListener("change", syncTimerFields);

  $("#settingsForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const allowMultiple = $("#allowMultiple").checked;
    const allowDiscursive = $("#allowDiscursive").checked;
    if (!allowMultiple && !allowDiscursive) return toast("Ative pelo menos um tipo de questão.", "error");

    const patch = {
      roomName: cleanRoomName($("#settingsRoomName").value),
      maxPlayers: clampNumber($("#settingsMaxPlayers").value, 2, 10, 10),
      useCreationTimer: $("#useCreationTimer").checked,
      creationSeconds: clampNumber($("#settingsCreationSeconds").value, 15, 300, 60),
      useAnswerTimer: $("#useAnswerTimer").checked,
      answerSeconds: clampNumber($("#settingsAnswerSeconds").value, 5, 180, 30),
      allowMultiple,
      allowDiscursive,
      scoringEnabled: $("#scoringEnabled").checked
    };

    if (patch.roomName.length < 3) return toast("O nome da sala precisa ter pelo menos 3 caracteres.", "error");

    const button = event.submitter;
    setBusy(button, true, "Salvando...");
    try {
      await updateRoomSettings(state.roomCode, patch);
      closeSettingsDialog();
      toast("Configurações atualizadas.", "success");
    } catch (error) {
      toast(error.message || "Não foi possível salvar as configurações.", "error");
    } finally {
      setBusy(button, false);
    }
  });
}

function renderCreating() {
  gameContent.innerHTML = `
    <div class="creator-layout">
      <div class="creator-card">
        <div class="type-switch">
          <button type="button" data-qtype="multiple">Múltipla escolha</button>
          <button type="button" data-qtype="discursive">Discursiva</button>
        </div>
        <form id="questionForm" class="form-stack">
          <input type="hidden" id="questionType" value="${state.meta.allowMultiple ? "multiple" : "discursive"}">
          <label><span>Pergunta</span><textarea id="questionText" maxlength="500" placeholder="Digite uma questão clara e objetiva..." required></textarea></label>
          <div id="multipleFields">
            <div class="options-list" id="optionsList"></div>
            <button id="addOptionButton" class="btn btn-ghost btn-small" type="button">Adicionar alternativa</button>
            <p class="helper">Marque a alternativa correta. São permitidas de 2 a 6 alternativas.</p>
          </div>
          <div id="discursiveHint" class="threshold-box" hidden>
            Depois que todos responderem, as respostas discursivas ficarão visíveis para discussão e votação contra.
          </div>
          <button class="btn btn-primary" type="submit">Registrar questão</button>
        </form>
      </div>
      <aside class="creator-side">
        <div class="creator-stat"><span>Questões que você criou</span><strong id="myQuestionCount">0</strong></div>
        <div class="creator-stat"><span>Modo liberado</span><strong style="font-size:1.05rem">${escapeHtml(questionModeLabel())}</strong></div>
        ${isOwner() && state.meta.useCreationTimer === false ? '<button id="finishCreationManuallyButton" class="btn btn-primary btn-block btn-small" type="button">Encerrar criação</button>' : ""}
        <div style="margin-top:12px">
          <div class="sidebar-title"><span>Questões registradas</span></div>
          <div id="creationFeed" class="creation-feed"></div>
        </div>
      </aside>
    </div>`;
  setupQuestionEditor();
  renderCreationFeed();
  $("#finishCreationManuallyButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Encerrando...");
    try { await finalizeCreationPhase(state.roomCode); }
    catch (error) { toast(error.message || "Não foi possível encerrar a criação.", "error"); setBusy(event.currentTarget, false); }
  });
}

function setupQuestionEditor() {
  const optionsList = $("#optionsList");
  const qtypeButtons = $$('[data-qtype]');
  const questionType = $("#questionType");
  let options = ["", "", "", ""];
  let correct = 0;

  const paintOptions = () => {
    optionsList.innerHTML = options.map((value, index) => `
      <div class="option-edit-row">
        <label class="option-radio" title="Marcar como correta"><input type="radio" name="correctOption" value="${index}" ${correct === index ? "checked" : ""}></label>
        <input class="option-text" data-index="${index}" maxlength="180" value="${escapeHtml(value)}" placeholder="Alternativa ${LETTERS[index]}">
        <button class="remove-option" data-remove-index="${index}" type="button" ${options.length <= 2 ? "disabled" : ""}>x</button>
      </div>`).join("");

    $$('input[name="correctOption"]', optionsList).forEach((radio) => radio.addEventListener("change", () => { correct = Number(radio.value); }));
    $$(".option-text", optionsList).forEach((input) => input.addEventListener("input", () => { options[Number(input.dataset.index)] = input.value; }));
    $$('[data-remove-index]', optionsList).forEach((button) => button.addEventListener("click", () => {
      const index = Number(button.dataset.removeIndex);
      options.splice(index, 1);
      if (correct === index) correct = 0;
      else if (correct > index) correct--;
      paintOptions();
    }));
  };
  paintOptions();

  const syncQuestionTypeUI = () => {
    const type = questionType.value;
    qtypeButtons.forEach((button) => button.classList.toggle("active", button.dataset.qtype === type));
    $("#multipleFields").hidden = type !== "multiple";
    $("#discursiveHint").hidden = type !== "discursive";
  };

  qtypeButtons.forEach((button) => {
    const type = button.dataset.qtype;
    const allowed = (type === "multiple" && state.meta.allowMultiple) || (type === "discursive" && state.meta.allowDiscursive);
    button.disabled = !allowed;
    button.addEventListener("click", () => {
      if (button.disabled) return;
      questionType.value = type;
      syncQuestionTypeUI();
    });
  });
  syncQuestionTypeUI();

  $("#addOptionButton").addEventListener("click", () => {
    if (options.length >= 6) return toast("O máximo é 6 alternativas.", "error");
    options.push("");
    paintOptions();
  });

  $("#questionForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.submitter;
    const type = questionType.value;
    const text = $("#questionText").value.trim();
    if (text.length < 5) return toast("Escreva uma pergunta um pouco mais completa.", "error");

    let payload = { type, text, authorNickname: currentNickname() };
    if (type === "multiple") {
      const normalized = options.map((item) => item.trim());
      if (normalized.length < 2 || normalized.some((item) => !item)) return toast("Preencha todas as alternativas.", "error");
      if (new Set(normalized.map((item) => item.toLowerCase())).size !== normalized.length) return toast("Evite alternativas duplicadas.", "error");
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
      toast("Questão registrada com sucesso.", "success");
    } catch (error) {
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
  const entries = Object.entries(state.questions).sort((a, b) => Number(b[1].createdAt || 0) - Number(a[1].createdAt || 0));
  counter.textContent = entries.filter(([, question]) => question.authorUid === state.playerId).length;
  feed.innerHTML = entries.map(([, question]) => `
    <div class="creation-item">
      <small>${question.type === "multiple" ? "Múltipla escolha" : "Discursiva"} · ${escapeHtml(question.authorNickname)}</small>
      <p>${escapeHtml(question.text)}</p>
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
  const question = state.currentQuestion;
  if (!area || !question) return;

  const manualOwnerControl = isOwner() && state.meta.useAnswerTimer === false
    ? '<div class="answer-footer"><button id="finishAnswerManuallyButton" class="btn btn-secondary" type="button">Encerrar respostas</button></div>'
    : "";

  if (state.currentResponse) {
    area.innerHTML = `<div class="submitted-state">Resposta enviada. Aguarde os outros jogadores.</div>${manualOwnerControl}`;
    bindManualAnswerFinish();
    return;
  }

  if (question.type === "multiple") {
    area.innerHTML = `
      <div class="answer-options">
        ${(question.options || []).map((option, index) => `
          <button type="button" class="answer-option ${state.selectedOption === index ? "selected" : ""}" data-answer-index="${index}">
            <span class="answer-letter">${LETTERS[index]}</span><span>${escapeHtml(option)}</span>
          </button>`).join("")}
      </div>
      <div class="answer-footer"><button id="submitMultipleButton" class="btn btn-primary" ${state.selectedOption === null ? "disabled" : ""}>Confirmar resposta</button></div>
      ${manualOwnerControl}`;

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
      } catch (error) {
        toast(error.message || "Não foi possível responder.", "error");
        setBusy(event.currentTarget, false);
      }
    });
  } else {
    area.innerHTML = `
      <label><span>Sua resposta</span><textarea id="discursiveAnswer" maxlength="1200" placeholder="Escreva sua resposta..."></textarea></label>
      <div class="answer-footer"><button id="submitDiscursiveButton" class="btn btn-primary">Enviar resposta</button></div>
      ${manualOwnerControl}`;
    $("#submitDiscursiveButton").addEventListener("click", async (event) => {
      const value = $("#discursiveAnswer").value.trim();
      if (!value) return toast("Digite sua resposta antes de enviar.", "error");
      setBusy(event.currentTarget, true, "Enviando...");
      try {
        await submitAnswer(state.roomCode, state.meta.currentQuestionId, state.playerId, value);
        state.currentResponse = { value };
        renderAnswerArea();
      } catch (error) {
        toast(error.message || "Não foi possível responder.", "error");
        setBusy(event.currentTarget, false);
      }
    });
  }
  bindManualAnswerFinish();
}

function bindManualAnswerFinish() {
  $("#finishAnswerManuallyButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Encerrando...");
    try { await finishAnswerPhase(state.roomCode); }
    catch (error) { toast(error.message || "Não foi possível encerrar as respostas.", "error"); setBusy(event.currentTarget, false); }
  });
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
      Há <strong>${online}</strong> jogador(es) online. Uma resposta é anulada ao atingir <strong>${threshold} voto(s) contra</strong>.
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
              <span class="vote-count">${voteCount}/${threshold} contra - ${invalid ? "anulada" : "válida"}</span>
            </div>
            <div class="vote-text">${escapeHtml(response.value || "")}</div>
            <div class="vote-actions">
              ${self ? '<span class="status-chip">Você não vota contra sua própria resposta</span>' : `<button type="button" class="btn btn-ghost btn-small vote-btn ${myVote ? "active" : ""}" data-vote-target="${targetUid}" data-voted="${myVote}">${myVote ? "Remover voto contra" : "Votar contra"}</button>`}
            </div>
          </div>`;
      }).join("") || '<div class="empty-note">Ninguém enviou resposta discursiva.</div>'}
    </div>
    ${isOwner() ? '<div class="answer-footer"><button id="finishVotingButton" class="btn btn-primary">Encerrar votação</button></div>' : '<div class="answer-footer"><span class="status-chip green">Aguardando o dono encerrar a votação</span></div>'}
  `;

  $$('[data-vote-target]', area).forEach((button) => button.addEventListener("click", async () => {
    const targetUid = button.dataset.voteTarget;
    const currentlyVoted = button.dataset.voted === "true";
    try { await toggleVote(state.roomCode, state.meta.currentQuestionId, state.playerId, targetUid, !currentlyVoted); }
    catch (error) { toast(error.message || "Não foi possível registrar o voto.", "error"); }
  }));

  $("#finishVotingButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, state.meta?.scoringEnabled ? "Pontuando..." : "Encerrando...");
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
      <div style="margin-top:18px" class="threshold-box">${Object.values(responses).filter((response) => Number(response.value) === correctIndex).length} de ${Object.keys(responses).length} resposta(s) enviada(s) acertaram.${state.meta.scoringEnabled ? " Cada acerto valeu 100 pontos." : " A pontuação está desativada nesta sala."}</div>`;
  } else {
    const votes = await getAllVotes(state.roomCode, qid);
    const online = onlinePlayers().length;
    const threshold = Math.max(1, Math.ceil(online / 2));
    body = `<div class="vote-grid">${Object.entries(responses).map(([uid, response]) => {
      const count = Object.values(votes[uid] || {}).filter(Boolean).length;
      const invalid = count >= threshold;
      const status = invalid ? "Anulada" : (state.meta.scoringEnabled ? "+100 pontos" : "Válida");
      const statusClass = invalid ? "red" : "green";
      return `<div class="vote-card ${invalid ? "invalid" : "valid"}"><div class="vote-head"><span class="vote-author">${escapeHtml(state.players[uid]?.nickname || "Jogador")}</span><span class="status-chip ${statusClass}">${status}</span></div><div class="vote-text">${escapeHtml(response.value || "")}</div><div class="vote-count" style="margin-top:8px">${count} voto(s) contra</div></div>`;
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
  const ranking = orderedPlayers();
  gameContent.innerHTML = `
    <div class="center-state">
      <div class="center-state-inner" style="width:min(650px,100%)">
        <div class="big-icon-brand">Q</div>
        <h2>Partida finalizada</h2>
        <p>${state.meta.scoringEnabled ? "Os jogadores foram ordenados pelos pontos conquistados nesta partida." : "A partida terminou com a pontuação desligada."}</p>
        <div class="ranking">
          ${ranking.map((player, index) => `<div class="rank-row"><span class="rank-pos">${index + 1}º</span><span>${escapeHtml(player.nickname || "Jogador")}</span><span class="rank-score">${state.meta.scoringEnabled ? `${player.score} pts` : "sem pontos"}</span></div>`).join("")}
        </div>
        <div class="owner-actions" style="margin-top:20px"><button id="leaveRoomButton" class="btn btn-secondary">Voltar para a arena</button></div>
      </div>
    </div>`;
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

  const roomName = cleanRoomName($("#roomName").value);
  const nickname = cleanNickname($("#createNickname").value);
  if (roomName.length < 3) return toast("Dê um nome para a sala com pelo menos 3 caracteres.", "error");
  if (nickname.length < 2) return toast("Escolha um apelido com pelo menos 2 caracteres.", "error");

  const button = event.submitter;
  setBusy(button, true, "Criando...");
  try {
    const code = await createRoom({ roomName, nickname });
    state.playerId = state.user.uid;
    rememberRoomPlayerId(code, state.playerId);
    toast(`Sala ${code} criada.`, "success");
    await enterRoom(code);
  } catch (error) {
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
    toast(error.message || "Não foi possível entrar na sala.", "error");
    setBusy(button, false);
  }
});

$("#copyCodeButton").addEventListener("click", async (event) => {
  event.preventDefault();
  const code = normalizeCode($("#roomCodeLabel").textContent || state.roomCode || "");
  if (code.length !== 6) return toast("Código da sala indisponível.", "error");
  try {
    await copyPlainText(code);
    toast("Código copiado.", "success");
  } catch {
    toast(`Código da sala: ${code}`, "error");
  }
});

$("#copyRoomLinkButton").addEventListener("click", async (event) => {
  event.preventDefault();
  const code = normalizeCode($("#roomCodeLabel").textContent || state.roomCode || "");
  if (code.length !== 6) return toast("Código da sala indisponível.", "error");
  try {
    await copyPlainText(buildInviteUrl(code));
    toast("Link da sala copiado.", "success");
  } catch {
    toast("Não foi possível copiar o link.", "error");
  }
});

bindHomeTabs();
bindSettingsDialog();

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

  applyInviteMode();
  if (!configLooksReady) {
    toast("Projeto criado. Agora preencha js/firebase-config.js com as credenciais do seu Firebase.");
  }
})();
