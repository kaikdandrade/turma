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
  clearPresenceListener,
  leaveRoom,
  closeRoom,
  cleanupAbandonedRooms,
  uploadRoomPdf,
  fingerprintRoomPdf,
  getRoomPdfSource,
  updateRoomSettings,
  addQuestion,
  removeQuestion,
  startGame,
  completeGameStart,
  getCurrentPlayerQuestion,
  submitCurrentAnswer,
  finalizeQuestionGame,
  submitPdfAnswers,
  finalizePdfGame,
  setAnswerReviewVote,
  finalizePeerReview,
  returnRoomToLobby,
  endCurrentActivity,
  listenRoomMeta,
  listenPlayers,
  listenMembers,
  listenScores,
  listenQuestions,
  listenProgress,
  listenPdfResponses,
  listenResponses,
  listenAnswerVotes,
  getMyPdfResponse
} from "./room-service.js";
import { QlashVoiceChat } from "./voice-service.js";
import { QlashPdfViewer } from "./pdf-viewer.js";
import {
  LETTERS,
  escapeHtml,
  normalizeCode,
  cleanNickname,
  cleanRoomName,
  clampNumber
} from "./utils.js";

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const state = {
  user: null,
  playerId: null,
  roomCode: null,
  meta: null,
  players: {},
  members: {},
  scores: {},
  questions: {},
  progress: {},
  pdfResponses: {},
  responses: {},
  answerVotes: {},
  unsubs: [],
  questionTimer: null,
  pdfTimer: null,
  countdownTimer: null,
  returnLobbyTimer: null,
  countdownLastValue: null,
  voiceAutoKey: "",
  voiceJoinInFlight: false,
  voicePermissionError: "",
  pdfAnswerIndex: 0,
  pdfDraftAnswers: [],
  pdfSource: "",
  current: null,
  settingsOptions: ["", "", "", ""],
  settingsCorrect: 0,
  settingsPoints: 100,
  settingsQuestionType: "multiple",
  authReady: false,
  serverOffset: 0,
  voice: {
    active: false,
    micEnabled: true,
    participants: {},
    remoteMuted: new Set(),
    masterMuted: false,
    connectedPeers: new Set()
  },
  voiceSpeaking: {},
  pdfViewer: null,
  lobbyPdfViewer: null,
  lobbyPdfObjectUrl: "",
  roomClosedNotified: false,
  closingRoomLocally: false,
  currentMathEditor: null,
  ownerQuestionMathEditor: null
};

const homeView = $("#homeView");
const roomView = $("#roomView");
const gameContent = $("#gameContent");
const phaseHeader = $("#phaseHeader");
const playerList = $("#playerList");
const authArea = $("#authArea");
const lobbyContentPanel = $("#lobbyContentPanel");
const reviewContentPanel = $("#reviewContentPanel");
const settingsDialog = $("#settingsDialog");

let audioContext = null;

const voiceChat = new QlashVoiceChat({
  onStateChange(snapshot) {
    state.voice = snapshot;
    renderPlayers();
  },
  onSpeakingChange(playerId, speaking) {
    state.voiceSpeaking[playerId] = speaking;
    renderPlayers();
  }
});
function ensureAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();
  }
  if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  return audioContext;
}
function playTone(frequency, duration = 0.08, volume = 0.035, type = "sine") {
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state === "closed") return;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + duration + 0.02);
}
function playClickSound() {
  playTone(620, 0.045, 0.018, "triangle");
}
function playCountdownSound(value) {
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state === "closed") return;
  if (value === 0) {
    playTone(392, 0.24, 0.055, "triangle");
    setTimeout(() => playTone(523.25, 0.25, 0.052, "triangle"), 45);
    setTimeout(() => playTone(659.25, 0.28, 0.05, "sine"), 90);
    setTimeout(() => playTone(783.99, 0.34, 0.045, "sine"), 140);
  } else {
    const accent = 300 + ((5 - Math.max(1, value)) * 22);
    playTone(118, 0.15, 0.045, "square");
    setTimeout(() => playTone(accent, 0.12, 0.052, "triangle"), 18);
    setTimeout(() => playTone(accent * 2, 0.07, 0.026, "sine"), 48);
  }
}
function bindInterfaceSounds() {
  document.addEventListener("pointerdown", (event) => {
    ensureAudioContext();
    voiceChat.resumePlayback?.();
    const target = event.target.closest('button, a.btn, .tab, .radio-card, .switch-card, [role="button"]');
    if (!target || target.disabled || target.getAttribute("aria-disabled") === "true") return;
    playClickSound();
  }, { passive: true });
}


function disableInputAutocomplete() {
  $$('form').forEach((form) => form.setAttribute('autocomplete', 'off'));
  $$('input').forEach((input) => input.setAttribute('autocomplete', 'off'));
}

function toast(message, type = "") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  $("#toastContainer").append(el);
  setTimeout(() => el.remove(), 2600);
}

function setBusy(button, busy, text = "Processando...") {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
    button.textContent = text;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    delete button.dataset.originalText;
    button.disabled = false;
  }
}

function guestStorageKey() { return "qlash:guestId"; }
function roomPlayerStorageKey(code) { return `qlash:roomPlayer:${code}`; }
function lastRoomCodeStorageKey() { return "qlash:lastRoomCode"; }
function pdfDraftStorageKey(code, playerId) { return `qlash:pdfDraft:${code}:${playerId}`; }
function questionDraftStorageKey(code, playerId, qid) { return `qlash:questionDraft:${code}:${playerId}:${qid}`; }
function clearCurrentActivityDrafts(code = state.roomCode, playerId = state.playerId) {
  if (!code || !playerId) return;
  localStorage.removeItem(pdfDraftStorageKey(code, playerId));
  const prefix = `qlash:questionDraft:${code}:${playerId}:`;
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) localStorage.removeItem(key);
  }
  state.pdfDraftAnswers = [];
  state.pdfAnswerIndex = 0;
  state.current = null;
}
function clearStoredRoomState(code, playerId = state.playerId) {
  if (!code) return;
  localStorage.removeItem(roomPlayerStorageKey(code));
  if (normalizeCode(localStorage.getItem(lastRoomCodeStorageKey()) || "") === normalizeCode(code)) {
    localStorage.removeItem(lastRoomCodeStorageKey());
  }
  if (playerId) {
    localStorage.removeItem(pdfDraftStorageKey(code, playerId));
    const prefix = `qlash:questionDraft:${code}:${playerId}:`;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) localStorage.removeItem(key);
    }
  }
}

function loadPdfDraftState(count) {
  if (!state.roomCode || !state.playerId) return { answers: Array.from({ length: count }, () => ""), index: 0 };
  try {
    const raw = localStorage.getItem(pdfDraftStorageKey(state.roomCode, state.playerId));
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.answers) && parsed.answers.length === count) {
      return { answers: parsed.answers.map((value) => String(value || "")), index: Math.max(0, Math.min(Number(parsed.index || 0), count - 1)) };
    }
  } catch {}
  return { answers: Array.from({ length: count }, () => ""), index: 0 };
}

function savePdfDraftState() {
  if (!state.roomCode || !state.playerId) return;
  try {
    localStorage.setItem(pdfDraftStorageKey(state.roomCode, state.playerId), JSON.stringify({
      answers: state.pdfDraftAnswers,
      index: state.pdfAnswerIndex
    }));
  } catch {}
}

function getQuestionDraft(qid) {
  if (!state.roomCode || !state.playerId || !qid) return "";
  return localStorage.getItem(questionDraftStorageKey(state.roomCode, state.playerId, qid)) || "";
}

function setQuestionDraft(qid, value) {
  if (!state.roomCode || !state.playerId || !qid) return;
  localStorage.setItem(questionDraftStorageKey(state.roomCode, state.playerId, qid), String(value ?? ""));
}

function clearQuestionDraft(qid) {
  if (!state.roomCode || !state.playerId || !qid) return;
  localStorage.removeItem(questionDraftStorageKey(state.roomCode, state.playerId, qid));
}

function syncSharedMathKeyboard(field) {
  // O MathLive usa uma única instância de teclado virtual para todos os math-fields.
  // Mantemos as abas alfabética e matemáticas no mesmo teclado para que digitação
  // física/padrão e teclado matemático atualizem exatamente o mesmo valor.
  const keyboard = globalThis.mathVirtualKeyboard;
  if (!keyboard) return;
  try { keyboard.layouts = ["alphabetic", "numeric", "symbols", "greek"]; } catch {}
  try { keyboard.alphabeticLayout = "qwerty"; } catch {}
  try { field?.setAttribute?.("math-virtual-keyboard-policy", "auto"); } catch {}
}

function configureMathField(field, { initialValue = "", onChange = () => {}, onLineBreak = null } = {}) {
  if (!field) return;
  field.setAttribute("smart-mode", "");
  field.setAttribute("math-virtual-keyboard-policy", "auto");
  field.value = initialValue || "";

  let lineBreakHandled = false;
  const emitValue = () => onChange(String(field.value || ""));
  const handleLineBreak = () => {
    if (typeof onLineBreak === "function") onLineBreak();
    else {
      try { field.executeCommand(["insert", "\\\\"]); } catch { try { field.insert("\\\\"); } catch {} }
    }
    emitValue();
  };

  field.addEventListener("focusin", () => syncSharedMathKeyboard(field));
  field.addEventListener("keydown", (event) => {
    // Shift+Enter é tratado apenas como comando de nova linha; demais teclas físicas
    // continuam totalmente nas mãos do MathLive, evitando cancelar o teclado padrão.
    if (event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      lineBreakHandled = true;
      handleLineBreak();
      setTimeout(() => { lineBreakHandled = false; }, 0);
    }
  }, { capture: true });

  field.addEventListener("beforeinput", (event) => {
    // Em dispositivos móveis, o Return do teclado unificado chega como insertLineBreak.
    if (event.inputType === "insertLineBreak" && !lineBreakHandled) {
      event.preventDefault();
      handleLineBreak();
    }
  });
  field.addEventListener("input", emitValue);
  field.addEventListener("change", emitValue);
  syncSharedMathKeyboard(field);
}

function createMathAnswerEditor(container, { initialValue = "", onChange = () => {} } = {}) {
  if (!container) return null;
  container.innerHTML = "";
  const initialLines = String(initialValue || "").split("\n");
  if (!initialLines.length) initialLines.push("");

  const getFields = () => $$("math-field", container);
  const getValue = () => getFields().map((field) => String(field.value || "").trim()).join("\n");
  const emitChange = () => onChange(getValue());

  const insertLineAfter = (field) => {
    const next = document.createElement("math-field");
    next.className = "math-answer-line";
    field.insertAdjacentElement("afterend", next);
    bindField(next, "");
    emitChange();
    setTimeout(() => next.focus(), 0);
  };

  const bindField = (field, value) => {
    configureMathField(field, {
      initialValue: value,
      onChange: emitChange,
      onLineBreak: () => insertLineAfter(field)
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Backspace" && !String(field.value || "").trim() && getFields().length > 1) {
        const fields = getFields();
        const index = fields.indexOf(field);
        if (index > 0) {
          event.preventDefault();
          const previous = fields[index - 1];
          field.remove();
          emitChange();
          previous.focus();
        }
      }
    }, { capture: true });
  };

  initialLines.forEach((value) => {
    const field = document.createElement("math-field");
    field.className = "math-answer-line";
    container.appendChild(field);
    bindField(field, value);
  });

  return {
    getValue,
    focus() { getFields()[0]?.focus(); }
  };
}

function mathDisplayHtml(value, className = "") {
  const content = escapeHtml(String(value ?? ""));
  return `<math-field read-only tabindex="-1" class="math-display ${className}" math-virtual-keyboard-policy="manual">${content}</math-field>`;
}

function getOrCreateGuestId() {
  let id = localStorage.getItem(guestStorageKey());
  if (!id) {
    id = `guest_${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    localStorage.setItem(guestStorageKey(), id);
  }
  return id;
}
function getStoredRoomPlayerId(code) { return localStorage.getItem(roomPlayerStorageKey(code)) || ""; }
function resolvePlayerId() { return isGoogleUser(state.user) ? state.user.uid : getOrCreateGuestId(); }
function isOwner() { return Boolean(state.meta && state.playerId === state.meta.ownerPlayerId); }
function canInviteFromRoom() { return Boolean(isOwner() || state.meta?.allowParticipantInvites !== false); }
function onlinePlayers() { return Object.entries(state.players); }

function inviteCodeFromUrl() {
  const url = new URL(location.href);
  return normalizeCode(url.searchParams.get("sala") || url.searchParams.get("room") || "");
}
function buildInviteUrl(code) {
  const url = new URL("./arena.html", document.baseURI);
  url.searchParams.set("sala", normalizeCode(code));
  url.hash = "entrar";
  return url.toString();
}
async function copyPlainText(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) return navigator.clipboard.writeText(text);
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

function renderAuth() {
  if (!isGoogleUser(state.user)) {
    authArea.innerHTML = `
      <button class="btn btn-google google-button google-button-compact" data-google-login type="button">
        <img class="google-g" src="./assets/google-g-logo.png" alt="">
        <span>Entrar com Google</span>
      </button>`;
    $("#entryGoogleArea").innerHTML = `
      <div class="entry-google-card-v11">
        <div class="entry-google-card-copy">
          <strong>Quer criar uma sala?</strong>
          <span>O login com Google é necessário somente para criar e administrar uma sala.</span>
        </div>
        <button class="btn btn-google google-button" data-google-login type="button">
          <img class="google-g" src="./assets/google-g-logo.png" alt="">
          <span>Entrar com Google</span>
        </button>
      </div>`;
    $$('[data-google-login]').forEach((el) => el.addEventListener("click", handleGoogleLogin));
  } else {
    authArea.innerHTML = `
      <div class="auth-profile">
        ${state.user.photoURL ? `<img class="auth-avatar" src="${escapeHtml(state.user.photoURL)}" alt="">` : ""}
        <div class="auth-meta"><strong>${escapeHtml(state.user.displayName || "Conta Google")}</strong><small>Google conectado</small></div>
        <button id="logoutButton" class="btn btn-secondary btn-small" type="button">Sair</button>
      </div>`;
    $("#entryGoogleArea").innerHTML = "";
    $("#logoutButton")?.addEventListener("click", async () => {
      if (state.roomCode) return toast("Saia da sala antes de desconectar.", "error");
      await signOut(auth);
    });
  }
  updateCreateTabState();
}

async function handleGoogleLogin() {
  try {
    state.user = await loginWithGoogle();
    renderAuth();
    toast("Conta Google conectada.", "success");
  } catch (error) {
    if (error?.code !== "auth/popup-closed-by-user") toast("Não foi possível entrar com Google.", "error");
  }
}

function updateCreateTabState() {
  const button = $('[data-home-tab="create"]');
  if (!button) return;
  button.classList.toggle("locked", !isGoogleUser(state.user));
}

function bindHomeTabs() {
  $$('[data-home-tab]').forEach((button) => button.addEventListener("click", () => {
    if (button.dataset.homeTab === "create" && !isGoogleUser(state.user)) {
      toast("Apenas usuários cadastrados podem criar salas.", "error");
      return;
    }
    $$('[data-home-tab]').forEach((item) => item.classList.toggle("active", item === button));
    $("#joinPanel").classList.toggle("active", button.dataset.homeTab === "join");
    $("#createPanel").classList.toggle("active", button.dataset.homeTab === "create");
  }));
}
function activateJoinTab() {
  $$('[data-home-tab]').forEach((item) => item.classList.toggle("active", item.dataset.homeTab === "join"));
  $("#joinPanel").classList.add("active");
  $("#createPanel").classList.remove("active");
}
function leaveInviteMode() {
  const url = new URL(location.href);
  url.searchParams.delete("sala");
  url.searchParams.delete("room");
  url.hash = "";
  history.replaceState({}, "", `${url.pathname}${url.search}` || "./arena.html");
  const input = $("#joinCode");
  input.value = "";
  applyInviteMode();
  setTimeout(() => input.focus(), 40);
}

function applyInviteMode() {
  const inputGroup = $("#joinCodeInputGroup");
  const input = $("#joinCode");
  const inviteCard = $("#joinCodeInviteCard");
  const inviteValue = $("#joinCodeInviteValue");
  const code = inviteCodeFromUrl();

  if (!code) {
    inputGroup.hidden = false;
    inputGroup.style.display = "";
    inviteCard.hidden = true;
    input.disabled = false;
    input.readOnly = false;
    input.required = true;
    input.value = normalizeCode(input.value || "");
    $("#joinPanelTitle").textContent = "Use o código da sala";
    return;
  }

  activateJoinTab();
  input.value = code;
  input.disabled = true;
  input.readOnly = true;
  input.required = false;
  inputGroup.hidden = true;
  inputGroup.style.display = "none";
  inviteValue.textContent = code;
  inviteCard.hidden = false;
  $("#joinPanelTitle").textContent = "Entrar por convite";
  setTimeout(() => $("#joinNickname")?.focus(), 60);
}

async function showHome({ leave = false } = {}) {
  const previousCode = state.roomCode;
  const previousPlayerId = state.playerId;

  if (leave && previousCode && previousPlayerId) {
    try {
      await leaveRoom(previousCode, previousPlayerId);
    } catch (error) {
      toast(error.message || "Não foi possível sair da sala. Tente novamente.", "error");
      return false;
    }
    clearStoredRoomState(previousCode, previousPlayerId);
  } else {
    await clearPresenceListener({ cancelDisconnect: true });
  }

  try { await voiceChat.leave(); } catch {}
  try { await state.pdfViewer?.destroy?.(); } catch {}
  state.pdfViewer = null;
  try { await state.lobbyPdfViewer?.destroy?.(); } catch {}
  state.lobbyPdfViewer = null;
  if (state.lobbyPdfObjectUrl) { try { URL.revokeObjectURL(state.lobbyPdfObjectUrl); } catch {} }
  state.lobbyPdfObjectUrl = "";
  clearRoomListeners();
  state.roomCode = null;
  state.meta = null;
  state.playerId = null;
  state.players = {};
  state.members = {};
  state.scores = {};
  state.responses = {};
  state.answerVotes = {};
  state.voiceAutoKey = "";
  state.voicePermissionError = "";
  state.roomClosedNotified = false;
  state.closingRoomLocally = false;
  state.pdfDraftAnswers = [];
  state.pdfAnswerIndex = 0;
  state.current = null;
  homeView.classList.add("active");
  roomView.classList.remove("active");
  lobbyContentPanel.hidden = true;
  lobbyContentPanel.innerHTML = "";
  reviewContentPanel.hidden = true;
  reviewContentPanel.innerHTML = "";
  history.replaceState({}, "", "./arena.html");
  applyInviteMode();
  return true;
}

function clearRoomListeners() {
  state.unsubs.forEach((u) => { try { u?.(); } catch {} });
  try { state.pdfViewer?.destroy?.(); } catch {}
  state.pdfViewer = null;
  try { state.lobbyPdfViewer?.destroy?.(); } catch {}
  state.lobbyPdfViewer = null;
  if (state.lobbyPdfObjectUrl) { try { URL.revokeObjectURL(state.lobbyPdfObjectUrl); } catch {} }
  state.lobbyPdfObjectUrl = "";
  state.unsubs = [];
  clearInterval(state.questionTimer);
  clearInterval(state.pdfTimer);
  clearInterval(state.countdownTimer);
  clearTimeout(state.returnLobbyTimer);
  state.questionTimer = null;
  state.pdfTimer = null;
  state.countdownTimer = null;
  state.returnLobbyTimer = null;
}

async function enterRoom(code) {
  if (voiceChat.active && voiceChat.roomCode !== code) await voiceChat.leave();
  state.roomCode = code;
  state.players = {};
  state.members = {};
  state.scores = {};
  state.responses = {};
  state.answerVotes = {};
  state.voiceAutoKey = "";
  state.voicePermissionError = "";
  state.roomClosedNotified = false;
  state.closingRoomLocally = false;
  state.pdfDraftAnswers = [];
  state.pdfAnswerIndex = 0;
  state.current = null;
  localStorage.setItem(lastRoomCodeStorageKey(), normalizeCode(code));
  homeView.classList.remove("active");
  roomView.classList.add("active");
  history.replaceState({}, "", buildInviteUrl(code));
  setupRoomListeners(code);
}

async function showRoomClosedNotice() {
  if (state.roomClosedNotified) return;
  state.roomClosedNotified = true;
  const code = state.roomCode;
  const playerId = state.playerId;
  clearStoredRoomState(code, playerId);
  try { await voiceChat.leave(); } catch {}
  try { await clearPresenceListener({ cancelDisconnect: true }); } catch {}
  clearRoomListeners();
  const overlay = $("#roomClosedOverlay");
  if (overlay) overlay.hidden = false;
}

function setupRoomListeners(code) {
  clearRoomListeners();
  state.unsubs.push(listenRoomMeta(code, async (meta) => {
    if (!meta) {
      if (state.closingRoomLocally) return;
      if (state.roomCode === code && !state.roomClosedNotified) return showRoomClosedNotice();
      return;
    }
    if (meta.phase === "closed") {
      state.meta = meta;
      if (state.closingRoomLocally) return;
      return showRoomClosedNotice();
    }
    const previousPhase = state.meta?.phase || "";
    const phaseChanged = previousPhase !== meta.phase;
    state.meta = meta;
    if (phaseChanged && meta.phase === "lobby" && previousPhase && previousPhase !== "lobby") {
      clearCurrentActivityDrafts();
    }
    if (meta.voiceEnabled === false && voiceChat.active) {
      try { await voiceChat.leave(); } catch {}
      state.voiceAutoKey = "";
    }
    renderPhaseHeader();
    renderRoomActions();
    renderSessionActions();
    renderPlayers();
    scheduleAutomaticLobbyReturn();
    if (meta.voiceEnabled !== false && Object.keys(state.players).length) ensureAutomaticVoice({ notify: true }).catch(() => {});
    if (phaseChanged || !gameContent.dataset.phase) await renderPhase(true);
    else if (meta.phase === "lobby") {
      renderLobby();
      renderLobbyContentPanel();
    }
    if (meta.phase === "reviewing" && isOwner()) finalizePeerReview(code).catch(() => {});
    if (settingsDialog.open) paintSettingsFromState();
  }));
  state.unsubs.push(listenPlayers(code, async (players) => {
    state.players = players;
    renderPlayers();
    if (state.meta?.voiceEnabled !== false) ensureAutomaticVoice({ notify: true }).catch(() => {});
    if (isOwner() && state.meta?.phase === "answering") await finalizeQuestionGame(code);
    if (isOwner() && state.meta?.phase === "pdfAnswering") await finalizePdfGame(code);
  }));
  state.unsubs.push(listenMembers(code, async (members) => {
    state.members = members;
    renderPlayers();
    if (state.meta?.phase === "answering") {
      if (state.progress[state.playerId]?.done) renderWaitingForOthers();
      if (isOwner()) await finalizeQuestionGame(code);
    }
    if (state.meta?.phase === "pdfAnswering") {
      if (state.pdfResponses[state.playerId]) renderPdfWaiting();
      if (isOwner()) await finalizePdfGame(code);
    }
    if (state.meta?.phase === "reviewing") {
      renderPeerReview();
      if (isOwner()) await finalizePeerReview(code);
    }
  }));
  state.unsubs.push(listenScores(code, (scores) => { state.scores = scores; renderPlayers(); if (state.meta?.phase === "finished") renderFinished(); }));
  state.unsubs.push(listenQuestions(code, (questions) => {
    state.questions = questions;
    if (state.meta?.phase === "lobby") {
      renderLobby();
      renderPersonalQuestionPreview();
    }
  }));
  state.unsubs.push(listenProgress(code, async (progress) => {
    state.progress = progress;
    renderPlayers();
    if (state.meta?.phase === "answering") {
      if (isOwner()) await finalizeQuestionGame(code);
      if (progress[state.playerId]?.done) renderWaitingForOthers();
    }
  }));
  state.unsubs.push(listenPdfResponses(code, async (responses) => {
    state.pdfResponses = responses;
    renderPlayers();
    if (state.meta?.phase === "pdfAnswering" && isOwner()) await finalizePdfGame(code);
    if (state.meta?.phase === "reviewing" && state.meta?.reviewMode === "pdf") renderPeerReview();
  }));
  state.unsubs.push(listenResponses(code, (responses) => {
    state.responses = responses;
    if (state.meta?.phase === "reviewing" && state.meta?.reviewMode === "questions") renderPeerReview();
  }));
  state.unsubs.push(listenAnswerVotes(code, async (votes) => {
    state.answerVotes = votes;
    if (state.meta?.phase === "reviewing") {
      renderPeerReview();
      if (isOwner()) await finalizePeerReview(code);
    }
  }));
}

function setRoomCodeVisibility(show) {
  if (!state.roomCode) return;
  const label = $("#roomCodeLabel");
  if (!label) return;
  label.textContent = show ? state.roomCode : "••••••";
  label.setAttribute("aria-label", show ? `Código ${state.roomCode}` : "Código oculto");
}
function bindCodePeek() {
  const button = $("#toggleRoomCodeButton");
  if (!button || button.dataset.peekReady === "true") return;
  button.dataset.peekReady = "true";
  const show = (event) => { event.preventDefault(); setRoomCodeVisibility(true); };
  const hide = () => setRoomCodeVisibility(false);
  ["pointerdown", "mousedown", "touchstart"].forEach((name) => button.addEventListener(name, show, { passive: false }));
  ["pointerup", "pointercancel", "mouseleave", "mouseup", "touchend", "touchcancel", "blur"].forEach((name) => button.addEventListener(name, hide));
  button.addEventListener("keydown", (event) => { if (event.key === " " || event.key === "Enter") show(event); });
  button.addEventListener("keyup", hide);
}

function orderedPlayers() {
  return Object.entries(state.players).map(([id, player]) => ({
    id,
    ...player,
    score: Number(state.scores[id] || 0)
  })).sort((a, b) => b.score - a.score || Number(a.joinedAt || 0) - Number(b.joinedAt || 0) || String(a.nickname).localeCompare(String(b.nickname), "pt-BR"));
}

function renderRoomActions() {
  const bar = $("#roomHeaderActions");
  if (!bar || !state.meta) return;
  const inviteAllowed = canInviteFromRoom();
  const owner = isOwner();
  const inLobby = state.meta.phase === "lobby";
  const copyCode = $("#copyCodeButton");
  const copyLink = $("#copyRoomLinkButton");
  const settings = $("#openSettingsButton");
  if (copyCode) copyCode.hidden = !inLobby || !inviteAllowed;
  if (copyLink) copyLink.hidden = !inLobby || !inviteAllowed;
  if (settings) settings.hidden = !inLobby || !owner;

  const visibleButtons = [copyCode, copyLink, settings].filter((button) => button && !button.hidden);
  bar.hidden = visibleButtons.length === 0;
  bar.classList.toggle("owner-actions-visible", owner);
}

function renderSessionActions() {
  const bar = $("#sessionActionBar");
  const endButton = $("#endCurrentActivityButton");
  const leaveButton = $("#activeLeaveRoomButton");
  if (!bar || !state.meta) return;
  const ownerCanEnd = ["countdown", "answering", "pdfAnswering", "reviewing"].includes(state.meta.phase) && isOwner();
  const studentCanLeave = ["countdown", "answering", "pdfAnswering", "reviewing", "finished"].includes(state.meta.phase) && !isOwner();
  if (endButton) endButton.hidden = !ownerCanEnd;
  if (leaveButton) leaveButton.hidden = !studentCanLeave;
  bar.hidden = !(ownerCanEnd || studentCanLeave);
  bar.classList.toggle("owner-session-action", isOwner());
}

function scheduleAutomaticLobbyReturn() {
  clearTimeout(state.returnLobbyTimer);
  state.returnLobbyTimer = null;
  if (!isOwner() || state.meta?.phase !== "finished") return;
  const target = Number(state.meta.returnToLobbyAt || 0);
  if (!target) return;
  const delay = Math.max(0, target - (Date.now() + state.serverOffset));
  state.returnLobbyTimer = setTimeout(async () => {
    try { await returnRoomToLobby(state.roomCode); }
    catch (error) { console.warn("Não foi possível retornar a sala ao lobby automaticamente.", error); }
  }, delay + 80);
}

async function ensureAutomaticVoice({ force = false, notify = true } = {}) {
  if (!state.roomCode || !state.playerId || !state.meta || state.meta.voiceEnabled === false) return false;
  if (voiceChat.active) return true;
  const key = `${state.roomCode}:${state.playerId}`;
  if (state.voiceJoinInFlight) return false;
  if (!force && state.voiceAutoKey === key) return false;
  state.voiceAutoKey = key;
  state.voiceJoinInFlight = true;
  state.voicePermissionError = "";
  try {
    await voiceChat.join({
      roomCode: state.roomCode,
      playerId: state.playerId,
      nickname: state.players[state.playerId]?.nickname || "Jogador"
    });
    return true;
  } catch (error) {
    state.voicePermissionError = error.message || "Não foi possível acessar o microfone.";
    if (notify) {
      const noMic = state.voicePermissionError === "Nenhum microfone foi encontrado neste dispositivo.";
      toast(noMic ? state.voicePermissionError : `${state.voicePermissionError} Toque no microfone ao lado do seu nome para tentar novamente.`, "error");
    }
    renderPlayers();
    return false;
  } finally {
    state.voiceJoinInFlight = false;
  }
}

function renderPlayers() {
  const players = orderedPlayers();
  $("#playerCountLabel").textContent = `${players.length}/10`;
  const voiceAllowed = state.meta?.voiceEnabled !== false;
  const voiceParticipants = state.voice.participants || {};
  const remoteMuted = state.voice.remoteMuted instanceof Set ? state.voice.remoteMuted : new Set();
  const masterMuted = Boolean(state.voice.masterMuted);

  playerList.innerHTML = players.map((p, i) => {
    const isMe = p.id === state.playerId;
    const inVoice = Boolean(voiceParticipants[p.id]);
    const remoteMicOff = inVoice && voiceParticipants[p.id]?.micEnabled === false;
    const ownMicOff = isMe && (!state.voice.active || !state.voice.micEnabled);
    const micOff = isMe ? ownMicOff : remoteMicOff;
    const isSpeaking = voiceAllowed && !micOff && Boolean(state.voiceSpeaking[p.id]);
    const mutedByMe = !isMe && remoteMuted.has(p.id);
    const micIcon = (micOff || mutedByMe || (!isMe && !inVoice))
      ? "./assets/voice-mic-muted.png"
      : (isSpeaking ? "./assets/voice-mic-speaking.png" : "./assets/voice-mic-idle.png");

    let audioControls = "";
    if (voiceAllowed && isMe) {
      const micTitle = !state.voice.active
        ? "Ativar microfone"
        : (state.voice.micEnabled ? "Desligar microfone" : "Ligar microfone");
      audioControls += `<button class="voice-icon-button own-mic-button ${micOff ? "muted" : ""}" type="button" data-own-mic aria-label="${micTitle}" title="${micTitle}"><img src="${micIcon}" alt=""></button>`;
      audioControls += `<button id="masterListenButton" class="voice-icon-button master-listen-button ${masterMuted ? "muted" : ""}" type="button" ${state.voice.active ? "" : "disabled"} aria-label="${masterMuted ? "Voltar a ouvir todos" : "Parar de ouvir todos"}" title="${masterMuted ? "Voltar a ouvir todos" : "Parar de ouvir todos"}"><img src="${masterMuted ? "./assets/voice-headphones-muted.png" : "./assets/voice-headphones-on.png"}" alt=""></button>`;
    } else if (voiceAllowed && !isMe && inVoice) {
      const title = mutedByMe ? "Voltar a ouvir este jogador" : "Mutar este jogador";
      audioControls += `<button class="voice-icon-button ${mutedByMe ? "muted" : ""}" type="button" data-voice-peer="${escapeHtml(p.id)}" aria-label="${title}" title="${title}"><img src="${micIcon}" alt=""></button>`;
    }

    return `
      <div class="player-row ${isMe ? "highlight" : ""} ${isSpeaking ? "voice-speaking" : ""}" data-player-id="${escapeHtml(p.id)}">
        <div class="player-leading">
          <span class="player-position">${i + 1}º</span>
          <div class="player-meta">
            <div class="player-name">${escapeHtml(p.nickname || "Jogador")}${isMe ? " (você)" : ""}</div>
          </div>
        </div>
        <div class="player-trailing">
          ${audioControls}
          <div class="player-score">${state.meta?.scoringEnabled ? `${p.score} pts` : ""}</div>
        </div>
      </div>`;
  }).join("") || '<div class="empty-note">Nenhum jogador na sala.</div>';

  $("[data-own-mic]", playerList)?.addEventListener("click", async () => {
    if (!state.voice.active) {
      const joined = await ensureAutomaticVoice({ force: true, notify: true });
      if (joined) toast("Microfone conectado.", "success");
      return;
    }
    const enabled = voiceChat.toggleMic();
    toast(enabled ? "Microfone ligado." : "Microfone desligado.");
  });

  $$('[data-voice-peer]', playerList).forEach((button) => button.addEventListener("click", () => {
    const remoteId = button.dataset.voicePeer;
    const muted = voiceChat.toggleRemoteMuted(remoteId);
    const nickname = state.players[remoteId]?.nickname || "Jogador";
    toast(muted ? `${nickname} foi mutado para você.` : `${nickname} voltou a ser ouvido.`);
  }));

  $("#masterListenButton")?.addEventListener("click", () => {
    const muted = voiceChat.toggleMasterMuted();
    toast(muted ? "Você parou de ouvir todos os jogadores." : "Você voltou a ouvir todos os jogadores.");
  });
}

function renderPhaseHeader() {
  if (!state.meta) return;
  const titles = {
    lobby: "Lobby da sala",
    countdown: "Preparando atividade",
    answering: "Atividade em andamento",
    pdfAnswering: "Atividade em PDF",
    reviewing: "Avaliação das respostas",
    finished: "Atividade concluída"
  };
  const inviteAllowed = canInviteFromRoom();
  const showRoomCode = state.meta.phase === "lobby";
  phaseHeader.innerHTML = `
    <div class="phase-title"><strong>${escapeHtml(state.meta.roomName)} · ${titles[state.meta.phase] || "Sala"}</strong></div>
    ${showRoomCode ? `<div class="phase-room-code ${inviteAllowed ? "" : "invite-locked"}" aria-label="Código da sala">
      <span>Código</span>
      <div class="room-code-display compact-code-display">
        <strong id="roomCodeLabel" aria-label="Código oculto">••••••</strong>
        ${inviteAllowed ? `<button id="toggleRoomCodeButton" class="icon-button room-code-peek image-icon-button" type="button" aria-label="Segure para visualizar o código da sala" title="Segure para visualizar"><img src="./assets/room-code-eye.png" alt=""></button>` : `<span class="invite-private-label">Privado</span>`}
      </div>
    </div>` : ""}`;
  if (showRoomCode) {
    setRoomCodeVisibility(false);
    if (inviteAllowed) bindCodePeek();
  }
  renderRoomActions();
}

async function renderPhase(force = false) {
  if (!state.meta) return;
  if (!force && gameContent.dataset.phase === state.meta.phase) return;

  if (state.meta.phase !== "pdfAnswering" && state.meta.phase !== "reviewing" && state.pdfViewer) {
    try { await state.pdfViewer.destroy(); } catch {}
    state.pdfViewer = null;
  }
  if (state.meta.phase !== "lobby" && state.lobbyPdfViewer) {
    try { await state.lobbyPdfViewer.destroy(); } catch {}
    state.lobbyPdfViewer = null;
    if (state.lobbyPdfObjectUrl) { try { URL.revokeObjectURL(state.lobbyPdfObjectUrl); } catch {} }
    state.lobbyPdfObjectUrl = "";
  }

  gameContent.dataset.phase = state.meta.phase;
  clearInterval(state.questionTimer);
  clearInterval(state.pdfTimer);
  clearInterval(state.countdownTimer);
  state.countdownTimer = null;

  if (state.meta.phase === "lobby") {
    reviewContentPanel.hidden = true;
    reviewContentPanel.innerHTML = "";
    renderLobby();
    renderLobbyContentPanel();
  } else {
    lobbyContentPanel.hidden = true;
    lobbyContentPanel.innerHTML = "";
    if (state.meta.phase !== "reviewing") {
      reviewContentPanel.hidden = true;
      reviewContentPanel.innerHTML = "";
    }
    if (state.meta.phase === "countdown") renderCountdown();
    else if (state.meta.phase === "answering") await renderCurrentQuestion();
    else if (state.meta.phase === "pdfAnswering") await renderPdfActivity();
    else if (state.meta.phase === "reviewing") renderPeerReview();
    else if (state.meta.phase === "finished") renderFinished();
  }
}

function renderCountdown() {
  state.countdownLastValue = null;
  gameContent.innerHTML = `
    <div class="countdown-stage">
      <img class="countdown-mascot" src="./assets/qlash-mascot.png" alt="Qlashh">
      <span class="kicker">PREPARE-SE</span>
      <div id="countdownNumber" class="countdown-number">5</div>
      <p>A atividade vai começar.</p>
    </div>`;

  const tick = async () => {
    const end = Number(state.meta?.countdownEndsAt || 0);
    const left = Math.max(0, end - (Date.now() + state.serverOffset));
    const value = Math.max(0, Math.ceil(left / 1000) - 1);
    const number = $("#countdownNumber");
    if (number) number.textContent = String(value);
    if (state.countdownLastValue !== value) {
      state.countdownLastValue = value;
      playCountdownSound(value);
      number?.classList.remove("pulse");
      requestAnimationFrame(() => number?.classList.add("pulse"));
    }
    if (left <= 0) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
      if (isOwner()) {
        try { await completeGameStart(state.roomCode); }
        catch (error) { toast(error.message || "Não foi possível iniciar a atividade.", "error"); }
      }
    }
  };
  tick();
  state.countdownTimer = setInterval(tick, 100);
}

function questionAuthorIdForUi(question) {
  return String(question?.authorPlayerId || state.meta?.ownerPlayerId || "");
}

function personalQuestionEntries() {
  return Object.entries(state.questions || {})
    .filter(([, question]) => questionAuthorIdForUi(question) === String(state.playerId || ""))
    .sort(([aId, a], [bId, b]) => {
      const timeDiff = Number(a?.createdAt || 0) - Number(b?.createdAt || 0);
      return timeDiff || aId.localeCompare(bId);
    });
}

function ownerQuestionEntries() {
  return Object.entries(state.questions || {})
    .filter(([, question]) => questionAuthorIdForUi(question) === String(state.meta?.ownerPlayerId || ""))
    .sort(([aId, a], [bId, b]) => {
      const timeDiff = Number(a?.createdAt || 0) - Number(b?.createdAt || 0);
      return timeDiff || aId.localeCompare(bId);
    });
}

function renderLobby() {
  if (!state.meta) return;
  const hasPdf = Boolean(state.meta.pdfSource === "realtime" && state.meta.pdfName);
  const collaborative = state.meta.activityMode === "questions" && state.meta.allowStudentQuestions === true;
  const mine = personalQuestionEntries().length;
  const ownerCount = ownerQuestionEntries().length;
  const contentCount = state.meta.activityMode === "pdf"
    ? (hasPdf ? `${state.meta.pdfQuestionCount} respostas` : "PDF não anexado")
    : (collaborative ? `${mine} ${mine === 1 ? "questão sua" : "questões suas"}` : `${ownerCount} ${ownerCount === 1 ? "questão" : "questões"}`);
  const lobbyMessage = isOwner()
    ? "Revise o conteúdo abaixo e inicie quando a turma estiver pronta."
    : (collaborative ? "Você pode cadastrar suas próprias questões no bloco abaixo. As questões dos demais permanecem ocultas até a atividade começar." : "O criador da sala está preparando a atividade.");

  gameContent.innerHTML = `
    <div class="lobby-page">
      <div class="center-state lobby-hero-state"><div class="center-state-inner">
        <img class="lobby-mascot" src="./assets/qlash-mascot.png" alt="Qlashh">
        <h2>${isOwner() ? "Sala pronta para começar" : "Aguardando o início"}</h2>
        <p>${lobbyMessage}</p>
        <div class="settings-summary settings-summary-v9">
          <div class="summary-item"><span>Formato</span><strong>${state.meta.activityMode === "pdf" ? "PDF" : "Banco de questões"}</strong></div>
          <div class="summary-item"><span>Conteúdo</span><strong>${contentCount}</strong></div>
          <div class="summary-item"><span>Tempo</span><strong>${state.meta.activityMode === "pdf" ? (state.meta.usePdfTimer === false ? "Sem limite" : `${Math.round(Number(state.meta.pdfAnswerSeconds || 0)/60)} min`) : (state.meta.useAnswerTimer === false ? "Sem limite" : `${state.meta.answerSeconds}s por questão`)}</strong></div>
        </div>
        <div class="owner-actions lobby-start-actions">
          ${isOwner() ? '<button id="startActivityButton" class="btn btn-primary" type="button">Iniciar atividade</button>' : '<span class="status-chip green">Aguardando o criador</span>'}
        </div>
        ${isOwner() ? "" : '<div class="lobby-exit-actions"><button id="lobbyLeaveRoomButton" class="btn btn-danger" type="button">Sair da sala</button></div>'}
      </div></div>
    </div>`;

  $("#startActivityButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Iniciando...");
    try { await startGame(state.roomCode); }
    catch (error) { toast(error.message || "Não foi possível iniciar.", "error"); setBusy(event.currentTarget, false); }
  });
  $("#lobbyLeaveRoomButton")?.addEventListener("click", () => showHome({ leave: true }));
}

function renderLobbyContentPanel() {
  if (!state.meta || state.meta.phase !== "lobby") {
    lobbyContentPanel.hidden = true;
    lobbyContentPanel.innerHTML = "";
    return;
  }

  const pdfMode = state.meta.activityMode === "pdf";
  const canManage = pdfMode ? isOwner() : (isOwner() || state.meta.allowStudentQuestions === true);
  if (!canManage) {
    lobbyContentPanel.hidden = true;
    lobbyContentPanel.innerHTML = "";
    return;
  }

  try { state.lobbyPdfViewer?.destroy?.()?.catch?.(() => {}); } catch {}
  state.lobbyPdfViewer = null;
  lobbyContentPanel.hidden = false;
  lobbyContentPanel.innerHTML = renderLobbyContentManager();
  bindLobbyContentManager();
}

function renderLobbyContentManager() {
  if (state.meta.activityMode === "pdf") {
    const hasPdf = Boolean(state.meta.pdfSource === "realtime" && state.meta.pdfName);
    return `
      <section class="lobby-content-manager">
        <div class="lobby-content-heading">
          <div><span class="kicker">CONTEÚDO</span><h3>Atividade em PDF</h3></div>
          <span class="content-status">${state.meta.pdfName ? escapeHtml(state.meta.pdfName) : "Nenhum PDF anexado"}</span>
        </div>
        <div class="content-manager-grid pdf-manager-grid">
          <label class="field-group pdf-file-field">
            <span>Selecionar PDF</span>
            <input id="lobbyPdfFileInput" type="file" accept="application/pdf,.pdf" autocomplete="off">
            <small class="helper">PDF de até 4 MB. Ao selecionar um arquivo, a pré-visualização abaixo é atualizada antes do envio.</small>
          </label>
          <label class="field-group pdf-count-field">
            <span>Quantidade de respostas</span>
            <div class="numeric-control" data-lobby-numeric-control data-min="1" data-max="100" data-step="1">
              <button class="numeric-step" type="button" data-numeric-step="-1" aria-label="Diminuir quantidade">-</button>
              <div class="numeric-input-shell no-suffix"><input id="lobbyPdfQuestionCount" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${Number(state.meta.pdfQuestionCount || 7)}"></div>
              <button class="numeric-step" type="button" data-numeric-step="1" aria-label="Aumentar quantidade">+</button>
            </div>
          </label>
        </div>
        <div class="content-manager-actions"><button id="saveLobbyPdfButton" class="btn btn-primary" type="button">Salvar PDF da atividade</button></div>
        <section class="lobby-preview-block lobby-pdf-preview-block">
          <div class="lobby-preview-heading">
            <div><span class="kicker">PRÉ-VISUALIZAÇÃO</span><h3>PDF da atividade</h3></div>
            <span id="lobbyPdfPreviewStatus" class="content-status">${hasPdf ? "Arquivo salvo" : "Selecione um PDF"}</span>
          </div>
          <div id="lobbyPdfPreviewRoot" class="qlash-pdf-viewer lobby-pdf-preview-root" aria-label="Pré-visualização do PDF no lobby">
            ${hasPdf ? '<div class="pdf-preview-placeholder">Carregando pré-visualização...</div>' : '<div class="empty-note">Nenhum PDF selecionado para pré-visualização.</div>'}
          </div>
        </section>
      </section>`;
  }

  return `
    <section class="lobby-content-manager">
      <div class="lobby-content-heading">
        <div><span class="kicker">CONTEÚDO</span><h3>Banco de questões</h3></div>
        <span class="content-status">${state.meta.allowStudentQuestions === true ? "Cadastro colaborativo" : "Questões do criador"}</span>
      </div>
      <div class="question-builder panel-inset lobby-question-builder">
        <div class="type-switch question-type-switch">
          <button type="button" class="${state.settingsQuestionType === "multiple" ? "active" : ""}" data-owner-qtype="multiple">Múltipla escolha</button>
          <button type="button" class="${state.settingsQuestionType === "discursive" ? "active" : ""}" data-owner-qtype="discursive">Discursiva</button>
        </div>
        <input id="ownerQuestionType" type="hidden" autocomplete="off" value="${state.settingsQuestionType}">
        <label class="field-group"><span>Enunciado</span><div id="ownerQuestionMathEditor" class="math-multiline-editor owner-question-math-editor" aria-label="Enunciado da questão"></div></label>
        <p class="math-input-hint owner-math-hint">Teclado unificado: a digitação normal e o teclado matemático usam o mesmo campo e permanecem sincronizados.</p>
        <label id="ownerQuestionPointsField" class="field-group question-points-field" ${state.meta.scoringEnabled ? "" : "hidden"}>
          <span>Pontos desta questão</span>
          <div class="numeric-control points-control" data-lobby-numeric-control data-min="0" data-max="10000" data-step="10">
            <button class="numeric-step" type="button" data-numeric-step="-1" aria-label="Diminuir pontos">-</button>
            <div class="numeric-input-shell"><input id="ownerQuestionPoints" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="off" value="${Number(state.settingsPoints || 100)}"><span>pts</span></div>
            <button class="numeric-step" type="button" data-numeric-step="1" aria-label="Aumentar pontos">+</button>
          </div>
        </label>
        <div id="ownerMultipleFields" ${state.settingsQuestionType === "multiple" ? "" : "hidden"}>
          <div id="ownerOptionsList" class="options-list"></div>
          <div class="add-option-row">
            <button id="ownerAddOptionButton" class="btn btn-secondary btn-small" type="button">Adicionar alternativa</button>
            <p class="correct-answer-reminder">Não esqueça de marcar a alternativa correta da questão.</p>
          </div>
        </div>
        <button id="addQuestionToBankButton" class="btn btn-primary" type="button">Adicionar ao banco</button>
      </div>
      <section class="lobby-preview-block question-preview-block">
        <div class="lobby-preview-heading">
          <div><span class="kicker">PRÉ-VISUALIZAÇÃO PESSOAL</span><h3>Suas questões cadastradas</h3></div>
          <span id="questionBankCount" class="content-status">0 questões</span>
        </div>
        <div id="ownerQuestionBank" class="owner-question-bank lobby-question-bank"></div>
      </section>
    </section>`;
}

function fileToPreviewDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Não foi possível preparar a pré-visualização do PDF."));
    reader.readAsDataURL(file);
  });
}

async function initLobbyPdfPreview({ source = "", filename = "" } = {}) {
  const root = $("#lobbyPdfPreviewRoot");
  if (!root || state.meta?.activityMode !== "pdf" || !isOwner()) return;
  let previewSource = source;
  let previewFilename = filename || state.meta.pdfName || "Atividade.pdf";
  try {
    if (!previewSource && state.meta.pdfSource === "realtime" && state.meta.pdfName) {
      previewSource = await getRoomPdfSource(state.roomCode, state.meta);
    }
    if (!previewSource) {
      root.innerHTML = '<div class="empty-note">Nenhum PDF selecionado para pré-visualização.</div>';
      return;
    }
    try { await state.lobbyPdfViewer?.destroy?.(); } catch {}
    state.lobbyPdfViewer = new QlashPdfViewer(root, {
      source: previewSource,
      filename: previewFilename,
      onError: () => toast("Não foi possível renderizar a pré-visualização do PDF.", "error")
    });
    await state.lobbyPdfViewer.init();
    const status = $("#lobbyPdfPreviewStatus");
    if (status) status.textContent = source ? "Prévia local" : "Arquivo salvo";
  } catch (error) {
    root.innerHTML = `<div class="empty-note">${escapeHtml(error.message || "Não foi possível carregar a pré-visualização.")}</div>`;
  }
}

function setupLobbyNumericControls() {
  $$('[data-lobby-numeric-control]', lobbyContentPanel).forEach((control) => {
    const input = $("input", control);
    if (!input || input.dataset.numericReady === "true") return;
    input.dataset.numericReady = "true";
    const min = Number(control.dataset.min || 0);
    const max = Number(control.dataset.max || 999999);
    const step = Number(control.dataset.step || 1);
    input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, "").slice(0, input.maxLength || 5); });
    input.addEventListener("blur", () => { input.value = String(clampNumber(input.value, min, max, min)); });
    $$('[data-numeric-step]', control).forEach((button) => button.addEventListener("click", () => {
      const direction = Number(button.dataset.numericStep || 0);
      input.value = String(clampNumber(Number(input.value || min) + direction * step, min, max, min));
    }));
  });
}

function bindLobbyContentManager() {
  setupLobbyNumericControls();

  if (state.meta.activityMode === "pdf") {
    initLobbyPdfPreview().catch(() => {});
    $("#lobbyPdfFileInput")?.addEventListener("change", async (event) => {
      const file = event.currentTarget.files?.[0];
      if (!file) return initLobbyPdfPreview().catch(() => {});
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        event.currentTarget.value = "";
        return toast("O arquivo precisa estar em formato PDF.", "error");
      }
      if (file.size > 4 * 1024 * 1024) {
        event.currentTarget.value = "";
        return toast("Para manter o projeto gratuito, o PDF pode ter no máximo 4 MB.", "error");
      }
      try {
        const source = await fileToPreviewDataUrl(file);
        await initLobbyPdfPreview({ source, filename: file.name });
      } catch (error) {
        toast(error.message || "Não foi possível gerar a pré-visualização.", "error");
      }
    });
    $("#saveLobbyPdfButton")?.addEventListener("click", async (event) => {
      const file = $("#lobbyPdfFileInput")?.files?.[0];
      const count = clampNumber($("#lobbyPdfQuestionCount")?.value, 1, 100, 7);
      if (!file && !(state.meta.pdfSource === "realtime" && state.meta.pdfName)) return toast("Selecione um PDF.", "error");
      setBusy(event.currentTarget, true, file ? "Verificando PDF..." : "Salvando...");
      try {
        let patch = { pdfQuestionCount: count };
        if (file) {
          const fingerprint = await fingerprintRoomPdf(file);
          const samePdf = Boolean(state.meta.pdfHash && fingerprint === state.meta.pdfHash);
          if (!samePdf) {
            setBusy(event.currentTarget, true, "Enviando PDF...");
            const uploaded = await uploadRoomPdf(state.roomCode, file);
            patch = {
              ...patch,
              pdfName: uploaded.name,
              pdfSource: uploaded.source,
              pdfSize: uploaded.size,
              pdfHash: uploaded.hash
            };
          }
        }
        await updateRoomSettings(state.roomCode, patch);
        toast(file && state.meta.pdfHash && patch.pdfHash === undefined ? "Quantidade de respostas atualizada. O PDF não precisou ser reenviado." : "PDF da atividade salvo.", "success");
      } catch (error) {
        toast(error.message || "Não foi possível salvar o PDF.", "error");
      } finally {
        setBusy(event.currentTarget, false);
      }
    });
    return;
  }

  paintOwnerOptions();
  state.ownerQuestionMathEditor = createMathAnswerEditor($("#ownerQuestionMathEditor"), { initialValue: "" });
  $$('[data-owner-qtype]', lobbyContentPanel).forEach((button) => button.addEventListener("click", () => {
    state.settingsQuestionType = button.dataset.ownerQtype;
    $("#ownerQuestionType").value = state.settingsQuestionType;
    $$('[data-owner-qtype]', lobbyContentPanel).forEach((b) => b.classList.toggle("active", b === button));
    $("#ownerMultipleFields").hidden = state.settingsQuestionType !== "multiple";
  }));
  $("#ownerAddOptionButton")?.addEventListener("click", () => {
    if (state.settingsOptions.length < 6) { state.settingsOptions.push(""); paintOwnerOptions(); }
  });
  $("#addQuestionToBankButton")?.addEventListener("click", async (event) => {
    const text = state.ownerQuestionMathEditor?.getValue()?.trim() || "";
    if (text.length < 5) return toast("Escreva um enunciado mais completo.", "error");
    const points = state.meta.scoringEnabled ? clampNumber($("#ownerQuestionPoints")?.value, 0, 10000, 100) : 100;
    let payload = { type: state.settingsQuestionType, text, points };
    if (payload.type === "multiple") {
      const options = state.settingsOptions.map((v) => v.trim());
      if (options.some((v) => !v)) return toast("Preencha todas as alternativas.", "error");
      payload = { ...payload, options, correctIndex: state.settingsCorrect };
    }
    setBusy(event.currentTarget, true, "Adicionando...");
    try {
      await addQuestion(state.roomCode, state.playerId, payload);
      state.settingsOptions = ["", "", "", ""];
      state.settingsCorrect = 0;
      state.settingsPoints = points;
      state.ownerQuestionMathEditor = createMathAnswerEditor($("#ownerQuestionMathEditor"), { initialValue: "" });
      paintOwnerOptions();
      renderPersonalQuestionPreview();
      toast("Questão adicionada.", "success");
    } catch (error) {
      toast(error.message, "error");
    } finally {
      setBusy(event.currentTarget, false);
    }
  });
}

async function renderCurrentQuestion() {
  const current = await getCurrentPlayerQuestion(state.roomCode, state.playerId);
  state.current = current;
  if (!current.progress || current.progress.done || !current.qid) return renderWaitingForOthers();
  const q = current.question;
  const index = Number(current.progress.completed || 0) + 1;
  const total = Number(current.progress.total || 0);
  const timerHtml = state.meta.useAnswerTimer !== false ? '<div id="personalQuestionTimer" class="timer personalized-timer">00:00</div>' : '<span class="status-chip">Sem limite de tempo</span>';
  const answerHtml = q.type === "multiple"
    ? `<div class="answer-options">${(q.options || []).map((option, i) => `<button type="button" class="answer-option" data-answer-index="${i}"><span class="answer-letter">${LETTERS[i]}</span>${mathDisplayHtml(option, "answer-option-math")}</button>`).join("")}</div><div class="answer-footer"><button id="submitMultipleAnswer" class="btn btn-primary" type="button" disabled>Responder e continuar</button></div>`
    : `<div class="math-response-wrap"><label><span>Sua resposta</span><div id="discursiveMathEditor" class="math-multiline-editor" aria-label="Resposta matemática ou textual"></div></label><p class="math-input-hint">Use Espaço normalmente. Shift + Enter cria uma nova linha.</p></div><div class="answer-footer"><button id="submitDiscursiveAnswer" class="btn btn-primary" type="button">Responder e continuar</button></div>`;

  gameContent.innerHTML = `
    <div class="question-wrap individualized-question">
      <div class="question-meta"><span>${q.type === "multiple" ? "Múltipla escolha" : "Discursiva"}${state.meta.scoringEnabled ? ` · ${Number(q.points ?? 100)} pts` : ""}</span><span>${index} de ${total}</span></div>
      <div class="question-topline">${timerHtml}</div>
      <div class="question-title">${mathDisplayHtml(q.text, "question-title-math")}</div>
      ${answerHtml}
    </div>`;
  const discursiveEditorRoot = $("#discursiveMathEditor");
  state.currentMathEditor = discursiveEditorRoot ? createMathAnswerEditor(discursiveEditorRoot, {
    initialValue: getQuestionDraft(current.qid),
    onChange: (value) => setQuestionDraft(current.qid, value)
  }) : null;

  let selected = q.type === "multiple" ? Number(getQuestionDraft(current.qid) || NaN) : null;
  if (Number.isFinite(selected)) {
    $$('[data-answer-index]').forEach((button) => button.classList.toggle("selected", Number(button.dataset.answerIndex) === selected));
    if ($("#submitMultipleAnswer")) $("#submitMultipleAnswer").disabled = false;
  } else {
    selected = null;
  }
  $$('[data-answer-index]').forEach((button) => button.addEventListener("click", () => {
    selected = Number(button.dataset.answerIndex);
    setQuestionDraft(current.qid, selected);
    $$('[data-answer-index]').forEach((b) => b.classList.toggle("selected", b === button));
    $("#submitMultipleAnswer").disabled = false;
  }));
  $("#submitMultipleAnswer")?.addEventListener("click", async (event) => submitAndNext(selected, event.currentTarget));
  $("#submitDiscursiveAnswer")?.addEventListener("click", async (event) => {
    const value = String(state.currentMathEditor?.getValue?.() || "").trim();
    if (!value) return toast("Digite sua resposta antes de continuar.", "error");
    await submitAndNext(value, event.currentTarget);
  });
  if (state.meta.useAnswerTimer !== false) startPersonalQuestionTimer(current.progress.currentDeadline);
}

function startPersonalQuestionTimer(deadline) {
  clearInterval(state.questionTimer);
  const tick = async () => {
    const timer = $("#personalQuestionTimer");
    if (!timer) return clearInterval(state.questionTimer);
    const left = Math.max(0, Number(deadline || 0) - Date.now());
    const sec = Math.ceil(left / 1000);
    timer.textContent = `${String(Math.floor(sec/60)).padStart(2,"0")}:${String(sec%60).padStart(2,"0")}`;
    timer.classList.toggle("danger", sec <= 10);
    if (left <= 0) {
      clearInterval(state.questionTimer);
      const timedOutQid = state.current?.qid;
      try { await submitCurrentAnswer(state.roomCode, state.playerId, "", { timedOut: true }); clearQuestionDraft(timedOutQid); } catch {}
      await renderCurrentQuestion();
    }
  };
  tick();
  state.questionTimer = setInterval(tick, 250);
}

async function submitAndNext(value, button) {
  clearInterval(state.questionTimer);
  setBusy(button, true, "Salvando...");
  try {
    const answeredQid = state.current?.qid;
    await submitCurrentAnswer(state.roomCode, state.playerId, value);
    clearQuestionDraft(answeredQid);
    await renderCurrentQuestion();
  } catch (error) {
    toast(error.message || "Não foi possível enviar a resposta.", "error");
    setBusy(button, false);
  }
}

function renderWaitingForOthers() {
  clearInterval(state.questionTimer);
  const memberIds = Object.keys(state.members || {});
  const done = memberIds.filter((id) => state.progress[id]?.done === true).length;
  const total = Math.max(1, memberIds.length);
  gameContent.innerHTML = `
    <div class="center-state"><div class="center-state-inner">
      <img class="lobby-mascot small-mascot" src="./assets/qlash-mascot.png" alt="Qlashh">
      <h2>Você concluiu todas as questões</h2>
      <p>A atividade termina quando todos os integrantes da sala concluírem o banco inteiro.</p>
      <div class="completion-meter"><strong>${done}/${total}</strong><span>jogadores concluíram</span></div>
    </div></div>`;
}

async function renderPdfActivity() {
  const existing = await getMyPdfResponse(state.roomCode, state.playerId);
  if (existing) return renderPdfWaiting();
  const pdfSource = await getRoomPdfSource(state.roomCode, state.meta);
  if (!pdfSource) {
    gameContent.innerHTML = `<div class="center-state"><div class="center-state-inner"><h2>PDF indisponível</h2><p>O arquivo da atividade não pôde ser carregado. Peça ao criador da sala para anexá-lo novamente.</p></div></div>`;
    return;
  }
  const count = Number(state.meta.pdfQuestionCount || 1);
  state.pdfSource = pdfSource;
  if (!Array.isArray(state.pdfDraftAnswers) || state.pdfDraftAnswers.length !== count) {
    const restoredDraft = loadPdfDraftState(count);
    state.pdfDraftAnswers = restoredDraft.answers;
    state.pdfAnswerIndex = restoredDraft.index;
  } else {
    state.pdfAnswerIndex = Math.min(state.pdfAnswerIndex || 0, count - 1);
  }
  try { await state.pdfViewer?.destroy?.(); } catch {}
  state.pdfViewer = null;
  gameContent.innerHTML = `
    <div class="pdf-activity-layout pdf-activity-stacked">
      <section class="pdf-viewer-card pdf-viewer-wide custom-pdf-card">
        <div class="pdf-viewer-head">
          <div><span class="kicker">MATERIAL</span><strong>${escapeHtml(state.meta.pdfName || "Atividade.pdf")}</strong></div>
          ${state.meta.usePdfTimer !== false ? '<div id="pdfGlobalTimer" class="timer">00:00</div>' : '<span class="status-chip">Sem limite de tempo</span>'}
        </div>
        <div id="qlashPdfViewerRoot" class="qlash-pdf-viewer" aria-label="Visualizador de PDF do Qlashh"></div>
      </section>
      <section id="pdfSingleAnswerCard" class="pdf-answer-card pdf-answer-single"></section>
    </div>`;

  state.pdfViewer = new QlashPdfViewer($("#qlashPdfViewerRoot"), {
    source: pdfSource,
    filename: state.meta.pdfName || "Atividade.pdf",
    onError: () => toast("Não foi possível renderizar o PDF personalizado.", "error")
  });
  state.pdfViewer.init();
  renderPdfAnswerStep();
  if (state.meta.usePdfTimer !== false) startPdfTimer();
}

function captureCurrentPdfAnswer() {
  if (!state.currentMathEditor) return;
  state.pdfDraftAnswers[state.pdfAnswerIndex] = String(state.currentMathEditor.getValue?.() || "").trim();
  savePdfDraftState();
}

function renderPdfAnswerStep() {
  const card = $("#pdfSingleAnswerCard");
  if (!card) return;
  const count = Number(state.meta.pdfQuestionCount || 1);
  const index = Math.max(0, Math.min(state.pdfAnswerIndex, count - 1));
  state.pdfAnswerIndex = index;
  const answered = state.pdfDraftAnswers.filter((value) => String(value || "").trim()).length;
  card.innerHTML = `
    <div class="pdf-answer-head pdf-answer-step-head">
      <div>
        <span class="kicker">RESPOSTA</span>
        <h2>Questão ${index + 1} de ${count}</h2>
      </div>
      <span class="pdf-answer-counter">${answered}/${count} preenchidas</span>
    </div>
    <div class="pdf-single-field-wrap">
      <label class="math-pdf-field">
        <span>Resposta da questão ${index + 1}</span>
        <div id="pdfMathEditor" class="math-multiline-editor math-multiline-editor-large" aria-label="Resposta matemática ou textual"></div>
      </label>
      <p class="math-input-hint">Espaço é aceito normalmente. Use Shift + Enter para criar uma nova linha.</p>
    </div>
    <div class="pdf-answer-navigation">
      <button id="pdfPreviousButton" class="btn btn-secondary" type="button" ${index === 0 ? "disabled" : ""}>Anterior</button>
      <div class="pdf-question-dots" aria-label="Navegação das questões">
        ${Array.from({ length: count }, (_, i) => `<button type="button" class="pdf-question-dot ${i === index ? "active" : ""} ${String(state.pdfDraftAnswers[i] || "").trim() ? "answered" : ""}" data-pdf-index="${i}" aria-label="Ir para questão ${i + 1}">${i + 1}</button>`).join("")}
      </div>
      ${index < count - 1
        ? '<button id="pdfNextButton" class="btn btn-primary" type="button">Próxima</button>'
        : '<button id="submitPdfButton" class="btn btn-primary" type="button">Enviar respostas</button>'}
    </div>`;
  state.currentMathEditor = createMathAnswerEditor($("#pdfMathEditor"), {
    initialValue: state.pdfDraftAnswers[index] || "",
    onChange: (value) => {
      state.pdfDraftAnswers[index] = value;
      savePdfDraftState();
    }
  });
  $("#pdfPreviousButton")?.addEventListener("click", () => {
    captureCurrentPdfAnswer();
    state.pdfAnswerIndex -= 1;
    renderPdfAnswerStep();
  });
  $("#pdfNextButton")?.addEventListener("click", () => {
    captureCurrentPdfAnswer();
    state.pdfAnswerIndex += 1;
    renderPdfAnswerStep();
  });
  $$('[data-pdf-index]', card).forEach((button) => button.addEventListener("click", () => {
    captureCurrentPdfAnswer();
    state.pdfAnswerIndex = Number(button.dataset.pdfIndex);
    renderPdfAnswerStep();
  }));
  $("#submitPdfButton")?.addEventListener("click", async (event) => {
    captureCurrentPdfAnswer();
    await submitPdfFromDrafts(event.currentTarget);
  });
}

async function submitPdfFromDrafts(button, timed = false) {
  captureCurrentPdfAnswer();
  const answers = [...state.pdfDraftAnswers];
  if (!timed && answers.some((value) => !String(value || "").trim())) return toast("Preencha todas as respostas antes de enviar.", "error");
  if (button) setBusy(button, true, "Enviando...");
  try {
    await submitPdfAnswers(state.roomCode, state.playerId, answers);
    localStorage.removeItem(pdfDraftStorageKey(state.roomCode, state.playerId));
    renderPdfWaiting();
  } catch (error) {
    toast(error.message || "Não foi possível enviar as respostas.", "error");
    if (button) setBusy(button, false);
  }
}
function startPdfTimer() {
  clearInterval(state.pdfTimer);
  const tick = async () => {
    const timer = $("#pdfGlobalTimer");
    if (!timer) return clearInterval(state.pdfTimer);
    const left = Math.max(0, Number(state.meta.phaseEndsAt || 0) - Date.now());
    const sec = Math.ceil(left/1000);
    timer.textContent = `${String(Math.floor(sec/60)).padStart(2,"0")}:${String(sec%60).padStart(2,"0")}`;
    timer.classList.toggle("danger", sec <= 60);
    if (left <= 0) {
      clearInterval(state.pdfTimer);
      const existing = await getMyPdfResponse(state.roomCode, state.playerId);
      if (!existing) await submitPdfFromDrafts(null, true);
      if (isOwner()) setTimeout(() => finalizePdfGame(state.roomCode, { force: true }).catch(() => {}), 1200);
    }
  };
  tick();
  state.pdfTimer = setInterval(tick, 500);
}
function renderPdfWaiting() {
  clearInterval(state.pdfTimer);
  const memberIds = Object.keys(state.members || {});
  const done = memberIds.filter((id) => Boolean(state.pdfResponses[id])).length;
  const total = Math.max(1, memberIds.length);
  gameContent.innerHTML = `<div class="center-state"><div class="center-state-inner"><img class="lobby-mascot small-mascot" src="./assets/qlash-mascot.png" alt="Qlashh"><h2>Respostas enviadas</h2><p>A atividade termina quando todos os integrantes da sala enviarem as respostas.</p><div class="completion-meter"><strong>${done}/${total}</strong><span>jogadores concluíram</span></div></div></div>`;
}

function normalizeStoredAnswers(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  return Object.keys(value).sort((a, b) => Number(a) - Number(b)).map((key) => value[key]);
}

function mathMultilineDisplayHtml(value, className = "") {
  const lines = String(value ?? "").split(/\n/);
  return `<div class="math-review-lines ${className}">${lines.map((line) => line.trim() ? mathDisplayHtml(line, "review-answer-math") : '<span class="review-empty-line"></span>').join("")}</div>`;
}

function reviewVoteBucket(mode, questionKey, answerPlayerId) {
  return state.answerVotes?.[mode]?.[String(questionKey)]?.[answerPlayerId] || {};
}

function reviewVoteCounts(mode, questionKey, answerPlayerId) {
  const values = Object.values(reviewVoteBucket(mode, questionKey, answerPlayerId));
  return {
    correct: values.filter((vote) => vote === "correct").length,
    incorrect: values.filter((vote) => vote === "incorrect").length
  };
}

function myReviewVote(mode, questionKey, answerPlayerId) {
  return reviewVoteBucket(mode, questionKey, answerPlayerId)?.[state.playerId] || "";
}

function buildReviewTargets() {
  const members = state.members || {};
  const memberIds = Object.keys(members);
  const targets = [];
  if (state.meta?.reviewMode === "questions") {
    const activeOrder = normalizeStoredAnswers(state.meta?.questionOrder).map((qid) => String(qid || "")).filter((qid) => state.questions?.[qid]);
    const questionIds = activeOrder.length ? activeOrder : Object.keys(state.questions || {});
    for (const qid of questionIds) {
      const question = state.questions[qid];
      if (question?.type !== "discursive") continue;
      for (const playerId of memberIds) {
        const response = state.responses?.[qid]?.[playerId];
        targets.push({
          mode: "questions",
          questionKey: qid,
          questionLabel: "Questão discursiva",
          questionHtml: mathDisplayHtml(question.text, "review-question-math"),
          answerPlayerId: playerId,
          nickname: members[playerId]?.nickname || state.players[playerId]?.nickname || "Jogador",
          value: String(response?.value || ""),
          empty: !String(response?.value || "").trim() || Boolean(response?.timedOut)
        });
      }
    }
    return targets;
  }

  const count = Math.max(1, Number(state.meta?.pdfQuestionCount || 1));
  for (let index = 0; index < count; index++) {
    for (const playerId of memberIds) {
      const answers = normalizeStoredAnswers(state.pdfResponses?.[playerId]?.answers);
      const value = String(answers[index] || "");
      targets.push({
        mode: "pdf",
        questionKey: String(index),
        questionLabel: `Questão ${index + 1}`,
        questionHtml: `<strong class="review-pdf-question-title">Questão ${index + 1}</strong>`,
        answerPlayerId: playerId,
        nickname: members[playerId]?.nickname || state.players[playerId]?.nickname || "Jogador",
        value,
        empty: !value.trim()
      });
    }
  }
  return targets;
}

async function initReviewPdfViewer() {
  const root = $("#reviewPdfViewerRoot");
  if (!root || root.dataset.loading === "true" || root.dataset.ready === "true") return;
  root.dataset.loading = "true";
  try {
    const source = state.pdfSource || await getRoomPdfSource(state.roomCode, state.meta);
    if (!source) throw new Error("PDF indisponível para consulta.");
    state.pdfSource = source;
    try { await state.pdfViewer?.destroy?.(); } catch {}
    state.pdfViewer = new QlashPdfViewer(root, {
      source,
      filename: state.meta.pdfName || "Atividade.pdf",
      onError: () => toast("Não foi possível abrir o PDF durante a avaliação.", "error")
    });
    await Promise.resolve(state.pdfViewer.init());
    root.dataset.ready = "true";
  } catch (error) {
    root.innerHTML = `<div class="empty-note">${escapeHtml(error.message || "Não foi possível abrir o PDF.")}</div>`;
  } finally {
    root.dataset.loading = "false";
  }
}

function renderPeerReviewDynamic() {
  const host = $("#peerReviewDynamic");
  if (!host || state.meta?.phase !== "reviewing") return;
  const targets = buildReviewTargets();
  const voteableByMe = targets.filter((target) => !target.empty && target.answerPlayerId !== state.playerId);
  const votedByMe = voteableByMe.filter((target) => Boolean(myReviewVote(target.mode, target.questionKey, target.answerPlayerId))).length;
  const groups = new Map();
  for (const target of targets) {
    const key = `${target.mode}:${target.questionKey}`;
    if (!groups.has(key)) groups.set(key, { label: target.questionLabel, questionHtml: target.questionHtml, targets: [] });
    groups.get(key).targets.push(target);
  }

  host.innerHTML = `
      <div class="peer-review-intro">
        <div><span class="kicker">AVALIAÇÃO EM GRUPO</span><h2>Confira as respostas da turma</h2><p>${state.meta.reviewMode === "pdf" ? "Consulte o PDF e avalie cada resposta como correta ou incorreta." : "As questões discursivas são avaliadas pela turma. As múltiplas escolhas já foram corrigidas automaticamente."}</p></div>
        <div class="review-progress"><strong>${votedByMe}/${voteableByMe.length}</strong><span>avaliações feitas por você</span></div>
      </div>
      <div class="peer-review-groups">
        ${[...groups.values()].map((group) => `
          <section class="peer-review-group">
            <div class="peer-review-question-head"><span>${escapeHtml(group.label)}</span>${group.questionHtml}</div>
            <div class="peer-review-answer-grid">
              ${group.targets.map((target) => {
                const counts = reviewVoteCounts(target.mode, target.questionKey, target.answerPlayerId);
                const mine = myReviewVote(target.mode, target.questionKey, target.answerPlayerId);
                const isMine = target.answerPlayerId === state.playerId;
                return `<article class="peer-answer-card ${target.empty ? "empty-answer" : ""} ${isMine ? "my-answer" : ""}">
                  <div class="peer-answer-head"><strong>${escapeHtml(target.nickname)}</strong>${isMine ? '<span class="mini-badge">Sua resposta</span>' : ""}</div>
                  <div class="peer-answer-content">${target.empty ? '<span class="empty-answer-label">Sem resposta</span>' : mathMultilineDisplayHtml(target.value)}</div>
                  <div class="peer-answer-vote-summary"><span>${counts.correct} correta</span><span>${counts.incorrect} incorreta</span></div>
                  ${!isMine && !target.empty ? `<div class="peer-answer-actions">
                    <button class="review-vote-button correct ${mine === "correct" ? "active" : ""}" data-review-mode="${target.mode}" data-review-key="${escapeHtml(String(target.questionKey))}" data-review-author="${escapeHtml(target.answerPlayerId)}" data-review-vote="correct" type="button">Correta</button>
                    <button class="review-vote-button incorrect ${mine === "incorrect" ? "active" : ""}" data-review-mode="${target.mode}" data-review-key="${escapeHtml(String(target.questionKey))}" data-review-author="${escapeHtml(target.answerPlayerId)}" data-review-vote="incorrect" type="button">Incorreta</button>
                  </div>` : `<div class="peer-answer-status">${target.empty ? "Resposta não enviada" : "A turma avalia sua resposta"}</div>`}
                </article>`;
              }).join("")}
            </div>
          </section>`).join("") || '<div class="empty-note">Não há respostas que precisem de avaliação.</div>'}
      </div>
      <div class="review-waiting-note">${voteableByMe.length === votedByMe ? "Suas avaliações estão concluídas. Aguardando o restante da turma." : "Avalie todas as respostas disponíveis para concluir esta etapa."}</div>`;

  $$('[data-review-vote]', host).forEach((button) => button.addEventListener("click", async () => {
    const mode = button.dataset.reviewMode;
    const questionKey = button.dataset.reviewKey;
    const author = button.dataset.reviewAuthor;
    const vote = button.dataset.reviewVote;
    const next = myReviewVote(mode, questionKey, author) === vote ? null : vote;
    try {
      await setAnswerReviewVote(state.roomCode, mode, questionKey, author, state.playerId, next);
    } catch (error) {
      toast(error.message || "Não foi possível registrar a avaliação.", "error");
    }
  }));
}

function renderPeerReview() {
  if (state.meta?.phase !== "reviewing") return;
  clearInterval(state.questionTimer);
  clearInterval(state.pdfTimer);
  const reviewMode = state.meta.reviewMode === "pdf" ? "pdf" : "questions";

  if (reviewMode === "pdf") {
    const currentPage = $(".peer-review-page", gameContent);
    if (!currentPage || currentPage.dataset.reviewMode !== "pdf") {
      gameContent.innerHTML = `
        <div class="peer-review-page pdf-review-material-page" data-review-mode="pdf">
          <section class="pdf-viewer-card pdf-viewer-wide custom-pdf-card review-pdf-viewer-card">
            <div class="pdf-viewer-head">
              <div><span class="kicker">MATERIAL PARA CONSULTA</span><strong>${escapeHtml(state.meta.pdfName || "Atividade.pdf")}</strong></div>
              <span class="status-chip">Avaliação da turma abaixo</span>
            </div>
            <div id="reviewPdfViewerRoot" class="qlash-pdf-viewer" aria-label="PDF da atividade durante a avaliação"></div>
          </section>
        </div>`;
      initReviewPdfViewer().catch(() => {});
    }

    reviewContentPanel.hidden = false;
    if (!$("#peerReviewDynamic", reviewContentPanel)) {
      reviewContentPanel.innerHTML = '<div id="peerReviewDynamic" class="peer-review-dynamic peer-review-full-width"></div>';
    }
    renderPeerReviewDynamic();
    return;
  }

  reviewContentPanel.hidden = true;
  reviewContentPanel.innerHTML = "";
  const currentPage = $(".peer-review-page", gameContent);
  if (!currentPage || currentPage.dataset.reviewMode !== "questions") {
    gameContent.innerHTML = `
      <div class="peer-review-page" data-review-mode="questions">
        <div id="peerReviewDynamic" class="peer-review-dynamic"></div>
      </div>`;
  }
  renderPeerReviewDynamic();
}

function renderFinished() {
  const players = orderedPlayers();
  gameContent.innerHTML = `
    <div class="center-state finished-state"><div class="center-state-inner wide-finish">
      <img class="lobby-mascot small-mascot" src="./assets/qlash-mascot.png" alt="Qlashh">
      <h2>Atividade concluída</h2>
      <p>Todos chegaram ao final. A sala voltará ao lobby em alguns segundos para que vocês possam iniciar outra sessão.</p>
      ${state.meta?.scoringEnabled && state.meta?.activityMode === "questions" ? `<div class="ranking">${players.map((p,i)=>`<div class="rank-row"><span class="rank-pos">${i+1}º</span><span>${escapeHtml(p.nickname)}</span><span class="rank-score">${p.score} pts</span></div>`).join("")}</div>` : ""}
      <div class="owner-actions">${isOwner()
        ? '<button id="returnLobbyNowButton" class="btn btn-primary" type="button">Voltar ao lobby agora</button>'
        : '<span class="status-chip">Aguardando retorno ao lobby</span>'}</div>
    </div></div>`;
  $("#returnLobbyNowButton")?.addEventListener("click", async (event) => {
    setBusy(event.currentTarget, true, "Voltando...");
    try { await returnRoomToLobby(state.roomCode); }
    catch (error) { toast(error.message || "Não foi possível voltar ao lobby.", "error"); setBusy(event.currentTarget, false); }
  });
}

function setupNumericControls() {
  $$('[data-numeric-control]').forEach((control) => {
    const input = $("input", control);
    const min = Number(control.dataset.min || 0);
    const max = Number(control.dataset.max || 999);
    const step = Number(control.dataset.step || 1);
    input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, "").slice(0, input.maxLength || 3); });
    input.addEventListener("blur", () => { input.value = String(clampNumber(input.value, min, max, min)); });
    $$('[data-numeric-step]', control).forEach((button) => button.addEventListener("click", () => {
      const direction = Number(button.dataset.numericStep || 0);
      input.value = String(clampNumber(Number(input.value || min) + direction * step, min, max, min));
    }));
  });
}

function paintSettingsFromState() {
  if (!state.meta) return;
  $("#settingsRoomName").value = state.meta.roomName || "";
  const mode = state.meta.activityMode === "pdf" ? "pdf" : "questions";
  $("#activityModeQuestions").checked = mode === "questions";
  $("#activityModePdf").checked = mode === "pdf";
  $("#useAnswerTimer").checked = state.meta.useAnswerTimer !== false;
  $("#settingsAnswerSeconds").value = String(state.meta.answerSeconds || 60);
  $("#scoringEnabled").checked = state.meta.scoringEnabled !== false;
  $("#voiceAllowed").checked = state.meta.voiceEnabled !== false;
  $("#voiceDisabled").checked = state.meta.voiceEnabled === false;
  $("#participantInvitesAllowed").checked = state.meta.allowParticipantInvites !== false;
  $("#participantInvitesOwnerOnly").checked = state.meta.allowParticipantInvites === false;
  $("#lateJoinAllowed").checked = state.meta.allowLateJoin !== false;
  $("#lateJoinBlocked").checked = state.meta.allowLateJoin === false;
  $("#allowStudentQuestions").checked = state.meta.allowStudentQuestions === true;
  $("#usePdfTimer").checked = state.meta.usePdfTimer !== false;
  $("#pdfAnswerMinutes").value = String(Math.max(1, Math.round(Number(state.meta.pdfAnswerSeconds || 1800)/60)));
  const editable = state.meta.phase === "lobby";
  $$('input, textarea, button', settingsDialog).forEach((el) => { if (!["closeSettingsButton", "cancelSettingsButton", "settingsCloseRoomButton"].includes(el.id)) el.disabled = !editable; });
  $("#saveSettingsButton").hidden = !editable;
  if (editable) syncSettingsPanels();
}
function setControlGroupDisabled(container, disabled) {
  if (!container) return;
  container.classList.toggle("is-disabled", disabled);
  container.setAttribute("aria-disabled", disabled ? "true" : "false");
  $$("input, button", container).forEach((el) => { el.disabled = disabled; });
}

function syncSettingsPanels() {
  const mode = $('input[name="activityMode"]:checked')?.value || "questions";
  const pdfMode = mode === "pdf";
  const questionMode = !pdfMode;

  const answerSwitch = $("#useAnswerTimer");
  const pdfSwitch = $("#usePdfTimer");
  const answerSwitchCard = $("#questionTimerSwitchCard");
  const pdfSwitchCard = $("#pdfTimerSwitchCard");
  const answerField = $("#answerTimerValueField");
  const pdfField = $("#pdfTimerValueField");
  const studentQuestionsSection = $("#studentQuestionsSettingsSection");

  if (studentQuestionsSection) studentQuestionsSection.hidden = pdfMode;
  setControlGroupDisabled(answerSwitchCard, !questionMode);
  setControlGroupDisabled(pdfSwitchCard, !pdfMode);
  setControlGroupDisabled(answerField, !questionMode || !answerSwitch.checked);
  setControlGroupDisabled(pdfField, !pdfMode || !pdfSwitch.checked);
}

function paintOwnerOptions() {
  const list = $("#ownerOptionsList");
  if (!list) return;
  list.innerHTML = state.settingsOptions.map((value, i) => `<div class="option-edit-row math-option-edit-row"><label class="option-radio"><input type="radio" name="ownerCorrectOption" autocomplete="off" value="${i}" ${state.settingsCorrect === i ? "checked" : ""}></label><math-field class="owner-option-math" data-owner-option="${i}" aria-label="Alternativa ${LETTERS[i]}"></math-field><button class="remove-option" data-owner-remove="${i}" type="button" ${state.settingsOptions.length <= 2 ? "disabled" : ""}>x</button></div>`).join("");
  $$('[name="ownerCorrectOption"]', list).forEach((radio) => radio.addEventListener("change", () => { state.settingsCorrect = Number(radio.value); }));
  $$('[data-owner-option]', list).forEach((input) => {
    const optionIndex = Number(input.dataset.ownerOption);
    configureMathField(input, {
      initialValue: state.settingsOptions[optionIndex] || "",
      onChange: (value) => { state.settingsOptions[optionIndex] = String(value || ""); },
      onLineBreak: () => {}
    });
  });
  $$('[data-owner-remove]', list).forEach((button) => button.addEventListener("click", () => {
    const i = Number(button.dataset.ownerRemove);
    state.settingsOptions.splice(i,1);
    if (state.settingsCorrect >= state.settingsOptions.length) state.settingsCorrect = 0;
    paintOwnerOptions();
  }));
}
function renderPersonalQuestionPreview() {
  const bank = $("#ownerQuestionBank");
  if (!bank) return;
  const entries = personalQuestionEntries();
  const count = $("#questionBankCount");
  if (count) count.textContent = `${entries.length} ${entries.length === 1 ? "questão" : "questões"}`;
  bank.innerHTML = entries.map(([qid, q], i) => `
    <article class="owner-question-card personal-question-card">
      <div class="owner-question-main">
        <div class="owner-question-tags">
          <span class="mini-badge">${q.type === "multiple" ? "Múltipla escolha" : "Discursiva"}</span>
          ${state.meta?.scoringEnabled ? `<span class="mini-badge question-points-badge">${Number(q.points ?? 100)} pts</span>` : ""}
        </div>
        <div class="owner-question-title"><strong>${i + 1}.</strong>${mathDisplayHtml(q.text, "owner-question-math-display")}</div>
        ${q.type === "multiple" ? `<div class="question-preview-options">${(q.options || []).map((option, optionIndex) => `<span><strong>${LETTERS[optionIndex]}.</strong>${mathDisplayHtml(option, "question-preview-option-math")}</span>`).join("")}</div>` : '<div class="question-preview-type-note">Resposta discursiva</div>'}
      </div>
      ${state.meta?.phase === "lobby" ? `<button class="btn btn-danger btn-small" data-remove-question="${qid}" type="button">Remover</button>` : ""}
    </article>`).join("") || '<div class="empty-note">Você ainda não cadastrou nenhuma questão. As questões cadastradas por outras pessoas não aparecem nesta pré-visualização.</div>';

  $$('[data-remove-question]', bank).forEach((button) => button.addEventListener("click", async () => {
    const target = button;
    setBusy(target, true, "Removendo...");
    try {
      await removeQuestion(state.roomCode, state.playerId, target.dataset.removeQuestion);
      renderPersonalQuestionPreview();
    } catch (error) {
      toast(error.message, "error");
      setBusy(target, false);
    }
  }));
}

function bindSettings() {
  $("#openSettingsButton").addEventListener("click", () => { paintSettingsFromState(); settingsDialog.showModal(); });
  $("#closeSettingsButton").addEventListener("click", () => settingsDialog.close());
  $("#cancelSettingsButton").addEventListener("click", () => settingsDialog.close());
  $("#settingsCloseRoomButton")?.addEventListener("click", () => {
    settingsDialog.close();
    $("#closeRoomDialog")?.showModal();
  });
  $$('input[name="activityMode"]').forEach((radio) => radio.addEventListener("change", syncSettingsPanels));
  $("#useAnswerTimer").addEventListener("change", syncSettingsPanels);
  $("#usePdfTimer").addEventListener("change", syncSettingsPanels);
  $("#settingsForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.meta.phase !== "lobby") return settingsDialog.close();
    const mode = $('input[name="activityMode"]:checked')?.value || "questions";
    const patch = {
      roomName: cleanRoomName($("#settingsRoomName").value),
      activityMode: mode,
      useAnswerTimer: $("#useAnswerTimer").checked,
      answerSeconds: clampNumber($("#settingsAnswerSeconds").value, 5, 600, 60),
      scoringEnabled: $("#scoringEnabled").checked,
      voiceEnabled: ($('input[name="voiceMode"]:checked')?.value || "enabled") === "enabled",
      allowParticipantInvites: ($('input[name="inviteMode"]:checked')?.value || "enabled") === "enabled",
      allowLateJoin: ($('input[name="lateJoinMode"]:checked')?.value || "enabled") === "enabled",
      allowStudentQuestions: mode === "questions" && $("#allowStudentQuestions").checked,
      usePdfTimer: $("#usePdfTimer").checked,
      pdfAnswerSeconds: clampNumber($("#pdfAnswerMinutes").value, 1, 180, 30) * 60
    };
    if (patch.roomName.length < 3) return toast("O nome da sala precisa ter pelo menos 3 caracteres.", "error");
    setBusy($("#saveSettingsButton"), true, "Salvando...");
    try {
      await updateRoomSettings(state.roomCode, patch);
      settingsDialog.close();
      toast("Configurações salvas.", "success");
    } catch (error) {
      toast(error.message, "error");
    } finally {
      setBusy($("#saveSettingsButton"), false);
    }
  });
}

async function tryRestoreRoom() {
  const urlCode = inviteCodeFromUrl();
  const storedCode = normalizeCode(localStorage.getItem(lastRoomCodeStorageKey()) || "");
  const code = urlCode || storedCode;
  if (!code) return;
  if (urlCode) applyInviteMode();

  const meta = await roomExists(code);
  if (!meta) {
    clearStoredRoomState(code);
    return;
  }

  const playerId = isGoogleUser(state.user) ? state.user.uid : getStoredRoomPlayerId(code);
  if (!playerId) return;
  const memberSnap = await get(ref(db, `rooms/${code}/members/${playerId}`));
  if (!memberSnap.exists()) return;

  state.playerId = playerId;
  try {
    await joinPlayer(code, playerId, memberSnap.val().nickname, { google: memberSnap.val().google });
    await enterRoom(code);
  } catch (error) {
    console.warn("Não foi possível restaurar a participação na sala.", error);
  }
}

$("#joinCode").addEventListener("input", (e) => { e.target.value = normalizeCode(e.target.value); });
$("#enterAnotherRoomButton").addEventListener("click", leaveInviteMode);
$("#createForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isGoogleUser(state.user)) return toast("Apenas usuários cadastrados podem criar salas.", "error");
  const roomName = cleanRoomName($("#roomName").value);
  const nickname = cleanNickname($("#createNickname").value);
  if (roomName.length < 3 || nickname.length < 2) return toast("Preencha nome da sala e apelido.", "error");
  setBusy(event.submitter, true, "Criando...");
  try {
    const code = await createRoom({ roomName, nickname });
    state.playerId = state.user.uid;
    localStorage.setItem(roomPlayerStorageKey(code), state.playerId);
    await enterRoom(code);
  } catch (error) { toast(error.message, "error"); setBusy(event.submitter, false); }
});
$("#joinForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = inviteCodeFromUrl() || normalizeCode($("#joinCode").value);
  const nickname = cleanNickname($("#joinNickname").value);
  if (code.length !== 6 || nickname.length < 2) return toast("Informe um código e um apelido válidos.", "error");
  setBusy(event.submitter, true, "Entrando...");
  try {
    if (!(await roomExists(code))) throw new Error("Sala não encontrada.");
    state.playerId = resolvePlayerId();
    await joinPlayer(code, state.playerId, nickname, { google: isGoogleUser(state.user) });
    localStorage.setItem(roomPlayerStorageKey(code), state.playerId);
    await enterRoom(code);
  } catch (error) { toast(error.message, "error"); setBusy(event.submitter, false); }
});
$("#copyCodeButton").addEventListener("click", async () => { await copyPlainText(state.roomCode); toast("Código copiado.", "success"); });
$("#copyRoomLinkButton").addEventListener("click", async () => { await copyPlainText(buildInviteUrl(state.roomCode)); toast("Link copiado.", "success"); });
$("#activeLeaveRoomButton")?.addEventListener("click", () => showHome({ leave: true }));
$("#endCurrentActivityButton")?.addEventListener("click", () => $("#endActivityDialog")?.showModal());
$("#cancelEndActivityTop")?.addEventListener("click", () => $("#endActivityDialog")?.close());
$("#cancelEndActivityButton")?.addEventListener("click", () => $("#endActivityDialog")?.close());
$("#confirmEndActivityButton")?.addEventListener("click", async (event) => {
  if (!state.roomCode || !isOwner()) return;
  setBusy(event.currentTarget, true, "Encerrando...");
  try {
    await endCurrentActivity(state.roomCode);
    $("#endActivityDialog")?.close();
    toast("Partida encerrada. Todos voltaram ao lobby.", "success");
  } catch (error) {
    toast(error.message || "Não foi possível encerrar a partida.", "error");
  } finally {
    setBusy(event.currentTarget, false);
  }
});
$("#cancelCloseRoomTop")?.addEventListener("click", () => $("#closeRoomDialog")?.close());
$("#cancelCloseRoomButton")?.addEventListener("click", () => $("#closeRoomDialog")?.close());
$("#confirmCloseRoomButton")?.addEventListener("click", async (event) => {
  if (!state.roomCode || !isOwner()) return;
  setBusy(event.currentTarget, true, "Fechando...");
  state.closingRoomLocally = true;
  const code = state.roomCode;
  const playerId = state.playerId;
  try {
    await closeRoom(code);
    clearStoredRoomState(code, playerId);
    $("#closeRoomDialog")?.close();
    await showHome({ leave: false });
    toast("Sala fechada e removida.", "success");
  } catch (error) {
    state.closingRoomLocally = false;
    toast(error.message || "Não foi possível fechar a sala.", "error");
    setBusy(event.currentTarget, false);
  }
});
$("#roomClosedReturnButton")?.addEventListener("click", async () => {
  $("#roomClosedOverlay").hidden = true;
  await showHome({ leave: false });
});

disableInputAutocomplete();
bindHomeTabs();
bindCodePeek();
bindSettings();
setupNumericControls();
bindInterfaceSounds();

let authResolved = false;
onAuthStateChanged(auth, async (user) => {
  state.user = user;
  renderAuth();
  if (!authResolved) {
    authResolved = true;
    applyInviteMode();
    await tryRestoreRoom();
  }
});

(async function init() {
  if (!configLooksReady) toast("O projeto ainda não está conectado ao Banco de dados.", "error");
  try {
    const offsetSnap = await get(ref(db, ".info/serverTimeOffset"));
    state.serverOffset = Number(offsetSnap.val() || 0);
  } catch {}
  applyInviteMode();
  cleanupAbandonedRooms().catch(() => {});
})();
