import {
  auth,
  db,
  ref,
  get,
  set,
  update,
  onValue,
  onDisconnect,
  push,
  serverTimestamp,
  runTransaction,
  remove,
  isGoogleUser
} from "./firebase-service.js";
import { randomRoomCode, shuffle } from "./utils.js";

let presenceUnsubscribe = null;
let presenceDisconnectTask = null;
let presenceSession = null;

export async function getServerNow() {
  try {
    const snap = await get(ref(db, ".info/serverTimeOffset"));
    return Date.now() + (snap.val() || 0);
  } catch {
    return Date.now();
  }
}

export async function createRoom({ roomName, nickname }) {
  const user = auth.currentUser;
  if (!isGoogleUser(user)) throw new Error("Apenas usuários cadastrados podem criar salas.");

  let code;
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = randomRoomCode();
    const exists = await get(ref(db, `rooms/${candidate}/meta`));
    if (!exists.exists()) { code = candidate; break; }
  }
  if (!code) throw new Error("Não foi possível gerar um código de sala. Tente novamente.");

  const now = await getServerNow();
  const meta = {
    roomName,
    ownerUid: user.uid,
    ownerPlayerId: user.uid,
    ownerNickname: nickname,
    phase: "lobby",
    maxPlayers: 10,
    activityMode: "questions",
    useAnswerTimer: true,
    answerSeconds: 60,
    scoringEnabled: true,
    voiceEnabled: true,
    allowParticipantInvites: true,
    allowLateJoin: false,
    usePdfTimer: true,
    pdfName: "",
    pdfSource: "",
    pdfSize: 0,
    pdfHash: "",
    pdfQuestionCount: 7,
    pdfAnswerSeconds: 1800,
    totalQuestions: 0,
    startedAt: 0,
    phaseEndsAt: 0,
    createdAt: now,
    updatedAt: now
  };

  await set(ref(db, `rooms/${code}/meta`), meta);
  await joinPlayer(code, user.uid, nickname, { google: true });
  await set(ref(db, `roomRegistry/${code}`), { ownerUid: user.uid, createdAt: now });
  return code;
}

export async function roomExists(code) {
  const snap = await get(ref(db, `rooms/${code}/meta`));
  return snap.exists() ? snap.val() : null;
}

async function initializeLateJoinQuestionPlayer(code, playerId, meta) {
  const existingProgress = await get(ref(db, `rooms/${code}/progress/${playerId}`));
  if (existingProgress.exists()) return;
  const questions = (await get(ref(db, `rooms/${code}/questions`))).val() || {};
  const qids = Object.keys(questions);
  if (!qids.length) return;
  const order = shuffle(qids);
  const now = await getServerNow();
  await update(ref(db), {
    [`rooms/${code}/playerOrders/${playerId}`]: order,
    [`rooms/${code}/progress/${playerId}`]: {
      currentIndex: 0,
      completed: 0,
      total: order.length,
      done: false,
      currentStartedAt: now,
      currentDeadline: meta.useAnswerTimer !== false ? now + Number(meta.answerSeconds || 60) * 1000 : 0
    }
  });
}

export async function joinPlayer(code, playerId, nickname, { google = false } = {}) {
  const metaSnap = await get(ref(db, `rooms/${code}/meta`));
  if (!metaSnap.exists()) throw new Error("Sala não encontrada.");
  const meta = metaSnap.val();
  const memberRef = ref(db, `rooms/${code}/members/${playerId}`);
  const memberSnap = await get(memberRef);
  const membersSnap = await get(ref(db, `rooms/${code}/members`));
  const memberCount = Object.keys(membersSnap.val() || {}).length;

  if (!memberSnap.exists()) {
    const activityRunning = ["countdown", "answering", "pdfAnswering"].includes(meta.phase);
    if (meta.phase !== "lobby" && !(activityRunning && meta.allowLateJoin === true)) {
      throw new Error("A atividade já começou e esta sala não permite novas entradas.");
    }
    if (["finished", "closed"].includes(meta.phase)) {
      throw new Error("Esta atividade já foi encerrada.");
    }
    if (memberCount >= 10) throw new Error("A sala já atingiu o limite de 10 jogadores.");
  }

  const member = {
    nickname,
    google: Boolean(google),
    joinedAt: memberSnap.val()?.joinedAt || serverTimestamp()
  };
  await set(memberRef, member);
  await set(ref(db, `rooms/${code}/players/${playerId}`), { ...member, online: true });
  localStorage.setItem(`qlash:roomPlayer:${code}`, playerId);
  await setupPresence(code, playerId, member);

  if (!memberSnap.exists() && meta.phase === "answering" && meta.allowLateJoin === true) {
    await initializeLateJoinQuestionPlayer(code, playerId, meta);
  }
  return meta;
}

export async function setupPresence(code, playerId, memberData = null) {
  if (presenceUnsubscribe) presenceUnsubscribe();
  try { await presenceDisconnectTask?.cancel?.(); } catch {}

  const connectedRef = ref(db, ".info/connected");
  const playerRef = ref(db, `rooms/${code}/players/${playerId}`);
  let member = memberData;
  if (!member) member = (await get(ref(db, `rooms/${code}/members/${playerId}`))).val();

  presenceSession = { code, playerId, member };
  presenceUnsubscribe = onValue(connectedRef, async (snap) => {
    if (snap.val() !== true || !presenceSession?.member) return;
    presenceDisconnectTask = onDisconnect(playerRef);
    await presenceDisconnectTask.remove();
    await set(playerRef, { ...presenceSession.member, online: true });
  });
}

export async function clearPresenceListener({ cancelDisconnect = false } = {}) {
  if (presenceUnsubscribe) presenceUnsubscribe();
  presenceUnsubscribe = null;
  if (cancelDisconnect) {
    try { await presenceDisconnectTask?.cancel?.(); } catch {}
  }
  presenceDisconnectTask = null;
  presenceSession = null;
}

async function deleteRoomData(code) {
  await remove(ref(db, `rooms/${code}`));
  await Promise.allSettled([
    remove(ref(db, `roomSecrets/${code}`)),
    remove(ref(db, `scores/${code}`)),
    remove(ref(db, `roomRegistry/${code}`)),
    remove(ref(db, `roomFiles/${code}`)),
    remove(ref(db, `voiceRooms/${code}`))
  ]);
}

export async function cleanupRoomIfEmpty(code) {
  const membersSnap = await get(ref(db, `rooms/${code}/members`));
  if (Object.keys(membersSnap.val() || {}).length === 0) {
    const players = (await get(ref(db, `rooms/${code}/players`))).val() || {};
    for (const playerId of Object.keys(players)) {
      try { await remove(ref(db, `rooms/${code}/players/${playerId}`)); } catch {}
    }
    await deleteRoomData(code);
    return true;
  }
  return false;
}

export async function cleanupAbandonedRooms({ excludeCode = "" } = {}) {
  try {
    const registry = (await get(ref(db, "roomRegistry"))).val() || {};
    for (const code of Object.keys(registry)) {
      if (code === excludeCode) continue;
      try { await cleanupRoomIfEmpty(code); } catch {}
    }
  } catch {}
}

export async function leaveRoom(code, playerId) {
  if (!code || !playerId) return;
  try { await presenceDisconnectTask?.cancel?.(); } catch {}
  await clearPresenceListener();
  await Promise.allSettled([
    remove(ref(db, `rooms/${code}/players/${playerId}`)),
    remove(ref(db, `rooms/${code}/members/${playerId}`)),
    remove(ref(db, `rooms/${code}/progress/${playerId}`)),
    remove(ref(db, `rooms/${code}/playerOrders/${playerId}`)),
    remove(ref(db, `rooms/${code}/pdfResponses/${playerId}`)),
    remove(ref(db, `scores/${code}/${playerId}`)),
    remove(ref(db, `voiceRooms/${code}/participants/${playerId}`)),
    remove(ref(db, `voiceRooms/${code}/signals/${playerId}`))
  ]);
  await cleanupRoomIfEmpty(code);
}

export async function closeRoom(code) {
  const user = auth.currentUser;
  const metaSnap = await get(ref(db, `rooms/${code}/meta`));
  const meta = metaSnap.val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) {
    throw new Error("Somente o criador pode fechar a sala.");
  }

  const now = await getServerNow();
  await update(ref(db, `rooms/${code}/meta`), {
    phase: "closed",
    closedAt: now,
    updatedAt: now
  });

  // Dá tempo para os clientes conectados receberem o aviso antes da exclusão definitiva.
  await new Promise((resolve) => setTimeout(resolve, 900));

  const players = (await get(ref(db, `rooms/${code}/players`))).val() || {};
  for (const playerId of Object.keys(players)) {
    try { await remove(ref(db, `rooms/${code}/players/${playerId}`)); } catch {}
  }
  await deleteRoomData(code);
}

const PDF_MAX_BYTES = 4 * 1024 * 1024;
const PDF_CHUNK_SIZE = 240000;

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const commaIndex = dataUrl.indexOf(",");
      if (commaIndex < 0) return reject(new Error("Não foi possível preparar o PDF."));
      resolve(dataUrl.slice(commaIndex + 1));
    };
    reader.onerror = () => reject(new Error("Não foi possível ler o PDF selecionado."));
    reader.readAsDataURL(file);
  });
}

function splitBase64IntoChunks(base64) {
  const chunks = {};
  let index = 0;
  for (let offset = 0; offset < base64.length; offset += PDF_CHUNK_SIZE) {
    chunks[String(index).padStart(3, "0")] = base64.slice(offset, offset + PDF_CHUNK_SIZE);
    index++;
  }
  return chunks;
}

export async function fingerprintRoomPdf(file) {
  if (!(file instanceof File)) throw new Error("Selecione um arquivo PDF.");
  if (!globalThis.crypto?.subtle) return `${file.name}:${file.size}:${file.lastModified || 0}`;
  const buffer = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

export async function uploadRoomPdf(code, file) {
  const user = auth.currentUser;
  if (!isGoogleUser(user)) throw new Error("Apenas o dono autenticado pode enviar o PDF.");
  if (!(file instanceof File)) throw new Error("Selecione um arquivo PDF.");
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("O arquivo precisa estar em formato PDF.");
  if (file.size > PDF_MAX_BYTES) throw new Error("Para manter o projeto gratuito, o PDF pode ter no máximo 4 MB.");

  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta || meta.ownerUid !== user.uid) throw new Error("Somente o dono da sala pode enviar o PDF.");

  const hash = await fingerprintRoomPdf(file);
  const base64 = await fileToBase64(file);
  const chunks = splitBase64IntoChunks(base64);
  const chunkCount = Object.keys(chunks).length;
  const payload = {
    ownerUid: user.uid,
    name: file.name,
    mime: "application/pdf",
    size: file.size,
    encoding: "base64-chunks",
    chunkCount,
    hash,
    chunks,
    updatedAt: await getServerNow()
  };

  try {
    await set(ref(db, `roomFiles/${code}/pdf`), payload);
  } catch (error) {
    console.error("PDF database upload error", error);
    throw new Error("Não foi possível salvar o PDF no Banco de dados. Verifique a conexão e tente novamente.");
  }

  return {
    name: file.name,
    size: file.size,
    hash,
    source: "realtime",
    path: `roomFiles/${code}/pdf`
  };
}

export async function getRoomPdfSource(code) {
  const snap = await get(ref(db, `roomFiles/${code}/pdf`));
  if (!snap.exists()) return "";
  const data = snap.val() || {};

  // Compatibilidade com PDFs salvos pela versão anterior diretamente como data URL.
  if (data.dataUrl) return String(data.dataUrl);

  const chunks = data.chunks || {};
  const keys = Object.keys(chunks).sort();
  if (!keys.length) return "";
  const base64 = keys.map((key) => String(chunks[key] || "")).join("");
  return `data:application/pdf;base64,${base64}`;
}

export async function updateRoomSettings(code, patch) {
  const user = auth.currentUser;
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) throw new Error("Somente o dono da sala pode alterar as configurações.");
  if (meta.phase !== "lobby") throw new Error("As configurações da atividade só podem ser alteradas antes do início.");
  await update(ref(db, `rooms/${code}/meta`), { ...patch, maxPlayers: 10, updatedAt: await getServerNow() });
}

export async function ownerAddQuestion(code, payload) {
  const user = auth.currentUser;
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) throw new Error("Somente o dono pode cadastrar questões.");
  if (meta.phase !== "lobby") throw new Error("O banco de questões só pode ser alterado antes da atividade.");

  const qRef = push(ref(db, `rooms/${code}/questions`));
  const qid = qRef.key;
  const question = {
    type: payload.type,
    text: payload.text,
    points: Math.max(0, Math.min(10000, Number(payload.points ?? 100))),
    createdAt: await getServerNow()
  };
  if (payload.type === "multiple") question.options = payload.options;

  const writes = { [`rooms/${code}/questions/${qid}`]: question };
  if (payload.type === "multiple") {
    writes[`roomSecrets/${code}/keys/${qid}`] = { correctIndex: Number(payload.correctIndex) };
  }
  await update(ref(db), writes);
  return qid;
}

export async function ownerRemoveQuestion(code, qid) {
  const user = auth.currentUser;
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) throw new Error("Somente o dono pode remover questões.");
  if (meta.phase !== "lobby") throw new Error("O banco de questões só pode ser alterado antes da atividade.");
  await Promise.all([
    remove(ref(db, `rooms/${code}/questions/${qid}`)),
    remove(ref(db, `roomSecrets/${code}/keys/${qid}`)),
    remove(ref(db, `rooms/${code}/questionFeedback/${qid}`))
  ]);
}

export async function startGame(code) {
  const user = auth.currentUser;
  const [metaSnap, playersSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/players`))
  ]);
  const meta = metaSnap.val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) throw new Error("Somente o dono pode iniciar a atividade.");
  if (meta.phase !== "lobby") throw new Error("A atividade já está sendo iniciada.");
  const players = playersSnap.val() || {};
  if (Object.keys(players).length < 2) throw new Error("É necessário pelo menos 2 jogadores na sala.");

  if (meta.activityMode === "pdf") {
    const pdfSource = await getRoomPdfSource(code, meta);
    if (!pdfSource) throw new Error("Anexe um PDF antes de iniciar.");
    if (!Number(meta.pdfQuestionCount)) throw new Error("Informe a quantidade de respostas do PDF.");
  } else {
    const questions = (await get(ref(db, `rooms/${code}/questions`))).val() || {};
    if (!Object.keys(questions).length) throw new Error("Cadastre pelo menos uma questão antes de iniciar.");
  }

  const now = await getServerNow();
  await update(ref(db, `rooms/${code}/meta`), {
    phase: "countdown",
    countdownStartedAt: now,
    countdownEndsAt: now + 6000,
    updatedAt: now
  });
}

export async function completeGameStart(code) {
  const user = auth.currentUser;
  const [metaSnap, playersSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/players`))
  ]);
  const meta = metaSnap.val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) return false;
  if (meta.phase !== "countdown") return false;
  const now = await getServerNow();
  if (Number(meta.countdownEndsAt || 0) > now) return false;
  const players = playersSnap.val() || {};
  if (Object.keys(players).length < 2) {
    await update(ref(db, `rooms/${code}/meta`), { phase: "lobby", countdownStartedAt: 0, countdownEndsAt: 0, updatedAt: now });
    throw new Error("Não há jogadores suficientes para iniciar.");
  }

  await Promise.allSettled([
    remove(ref(db, `rooms/${code}/responses`)),
    remove(ref(db, `rooms/${code}/progress`)),
    remove(ref(db, `rooms/${code}/playerOrders`)),
    remove(ref(db, `rooms/${code}/pdfResponses`)),
    remove(ref(db, `scores/${code}`))
  ]);

  if (meta.activityMode === "pdf") await startPdfGame(code, meta, players);
  else await startQuestionGame(code, meta, players);
  return true;
}

async function startQuestionGame(code, meta, players) {
  const questions = (await get(ref(db, `rooms/${code}/questions`))).val() || {};
  const qids = Object.keys(questions);
  if (!qids.length) throw new Error("Cadastre pelo menos uma questão antes de iniciar.");

  const base = shuffle(qids);
  const playerIds = Object.keys(players);
  const now = await getServerNow();
  const writes = {};
  playerIds.forEach((playerId, index) => {
    const shift = index % base.length;
    const order = [...base.slice(shift), ...base.slice(0, shift)];
    writes[`rooms/${code}/playerOrders/${playerId}`] = order;
    writes[`rooms/${code}/progress/${playerId}`] = {
      currentIndex: 0,
      completed: 0,
      total: order.length,
      done: false,
      currentStartedAt: now,
      currentDeadline: meta.useAnswerTimer !== false ? now + Number(meta.answerSeconds || 60) * 1000 : 0
    };
    writes[`scores/${code}/${playerId}`] = 0;
  });
  writes[`rooms/${code}/meta/phase`] = "answering";
  writes[`rooms/${code}/meta/totalQuestions`] = qids.length;
  writes[`rooms/${code}/meta/startedAt`] = now;
  writes[`rooms/${code}/meta/phaseEndsAt`] = 0;
  writes[`rooms/${code}/meta/countdownStartedAt`] = 0;
  writes[`rooms/${code}/meta/countdownEndsAt`] = 0;
  writes[`rooms/${code}/meta/updatedAt`] = now;
  await update(ref(db), writes);
}

async function startPdfGame(code, meta, players) {
  const pdfSource = await getRoomPdfSource(code, meta);
  if (!pdfSource) throw new Error("Anexe um PDF antes de iniciar.");
  if (!Number(meta.pdfQuestionCount)) throw new Error("Informe a quantidade de respostas do PDF.");
  const now = await getServerNow();
  const writes = {};
  Object.keys(players).forEach((playerId) => { writes[`scores/${code}/${playerId}`] = 0; });
  writes[`rooms/${code}/meta/phase`] = "pdfAnswering";
  writes[`rooms/${code}/meta/startedAt`] = now;
  writes[`rooms/${code}/meta/phaseEndsAt`] = meta.usePdfTimer !== false ? now + Number(meta.pdfAnswerSeconds || 1800) * 1000 : 0;
  writes[`rooms/${code}/meta/countdownStartedAt`] = 0;
  writes[`rooms/${code}/meta/countdownEndsAt`] = 0;
  writes[`rooms/${code}/meta/updatedAt`] = now;
  await update(ref(db), writes);
}

export async function getCurrentPlayerQuestion(code, playerId) {
  const [progressSnap, orderSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/progress/${playerId}`)),
    get(ref(db, `rooms/${code}/playerOrders/${playerId}`))
  ]);
  const progress = progressSnap.val();
  const rawOrder = orderSnap.val() || [];
  const order = Array.isArray(rawOrder) ? rawOrder : Object.keys(rawOrder).sort((a,b)=>Number(a)-Number(b)).map((k)=>rawOrder[k]);
  if (!progress || progress.done) return { progress, qid: null, question: null };
  const qid = order[Number(progress.currentIndex || 0)];
  const question = qid ? (await get(ref(db, `rooms/${code}/questions/${qid}`))).val() : null;
  return { progress, qid, question };
}

export async function submitCurrentAnswer(code, playerId, value, { timedOut = false } = {}) {
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta || meta.phase !== "answering") throw new Error("A atividade não está aceitando respostas agora.");
  const current = await getCurrentPlayerQuestion(code, playerId);
  if (!current.qid || !current.progress) throw new Error("Não há uma questão ativa para este jogador.");
  const responseRef = ref(db, `rooms/${code}/responses/${current.qid}/${playerId}`);
  if ((await get(responseRef)).exists()) throw new Error("Esta questão já foi respondida.");

  const nextIndex = Number(current.progress.currentIndex || 0) + 1;
  const total = Number(current.progress.total || 0);
  const done = nextIndex >= total;
  const now = await getServerNow();
  const writes = {
    [`rooms/${code}/responses/${current.qid}/${playerId}`]: { value, timedOut: Boolean(timedOut), submittedAt: now },
    [`rooms/${code}/progress/${playerId}/currentIndex`]: nextIndex,
    [`rooms/${code}/progress/${playerId}/completed`]: Math.min(nextIndex, total),
    [`rooms/${code}/progress/${playerId}/done`]: done,
    [`rooms/${code}/progress/${playerId}/currentStartedAt`]: done ? 0 : now,
    [`rooms/${code}/progress/${playerId}/currentDeadline`]: done || meta.useAnswerTimer === false ? 0 : now + Number(meta.answerSeconds || 60) * 1000
  };
  await update(ref(db), writes);
  return { done };
}

export async function setQuestionFeedback(code, qid, playerId, vote) {
  if (!qid || !playerId) return;
  const target = ref(db, `rooms/${code}/questionFeedback/${qid}/${playerId}`);
  if (vote !== "like" && vote !== "dislike") return remove(target);
  await set(target, vote);
}

export async function finalizeQuestionGame(code) {
  const user = auth.currentUser;
  const [metaSnap, progressSnap, questionsSnap, responsesSnap, keysSnap, membersSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/progress`)),
    get(ref(db, `rooms/${code}/questions`)),
    get(ref(db, `rooms/${code}/responses`)),
    get(ref(db, `roomSecrets/${code}/keys`)),
    get(ref(db, `rooms/${code}/members`))
  ]);
  const meta = metaSnap.val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) return false;
  const progress = progressSnap.val() || {};
  const members = membersSnap.val() || {};
  const memberIds = Object.keys(members);
  if (!memberIds.length || !memberIds.every((id) => progress[id]?.done === true)) return false;

  if (meta.scoringEnabled) {
    const questions = questionsSnap.val() || {};
    const responses = responsesSnap.val() || {};
    const keys = keysSnap.val() || {};
    const scores = {};
    memberIds.forEach((id) => { scores[id] = 0; });
    for (const [qid, question] of Object.entries(questions)) {
      for (const playerId of memberIds) {
        const response = responses[qid]?.[playerId];
        if (!response || response.timedOut) continue;
        if (question.type === "multiple") {
          if (Number(response.value) === Number(keys[qid]?.correctIndex)) scores[playerId] += Number(question.points ?? 100);
        } else if (String(response.value || "").trim()) {
          scores[playerId] += Number(question.points ?? 100);
        }
      }
    }
    await set(ref(db, `scores/${code}`), scores);
  }
  await update(ref(db, `rooms/${code}/meta`), { phase: "finished", phaseEndsAt: 0, updatedAt: await getServerNow() });
  return true;
}

export async function submitPdfAnswers(code, playerId, answers) {
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta || meta.phase !== "pdfAnswering") throw new Error("O PDF não está recebendo respostas agora.");
  const target = ref(db, `rooms/${code}/pdfResponses/${playerId}`);
  if ((await get(target)).exists()) throw new Error("Suas respostas já foram enviadas.");
  await set(target, { answers, submittedAt: serverTimestamp() });
}

export async function finalizePdfGame(code, { force = false } = {}) {
  const user = auth.currentUser;
  const [metaSnap, membersSnap, responsesSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/members`)),
    get(ref(db, `rooms/${code}/pdfResponses`))
  ]);
  const meta = metaSnap.val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) return false;
  const members = membersSnap.val() || {};
  const responses = responsesSnap.val() || {};
  if (!force && !Object.keys(members).every((id) => responses[id])) return false;
  await update(ref(db, `rooms/${code}/meta`), { phase: "finished", phaseEndsAt: 0, updatedAt: await getServerNow() });
  return true;
}

export function listenRoomMeta(code, callback) { return onValue(ref(db, `rooms/${code}/meta`), (snap) => callback(snap.val())); }
export function listenPlayers(code, callback) { return onValue(ref(db, `rooms/${code}/players`), (snap) => callback(snap.val() || {})); }
export function listenMembers(code, callback) { return onValue(ref(db, `rooms/${code}/members`), (snap) => callback(snap.val() || {})); }
export function listenScores(code, callback) { return onValue(ref(db, `scores/${code}`), (snap) => callback(snap.val() || {})); }
export function listenQuestions(code, callback) { return onValue(ref(db, `rooms/${code}/questions`), (snap) => callback(snap.val() || {})); }
export function listenQuestionFeedback(code, callback) { return onValue(ref(db, `rooms/${code}/questionFeedback`), (snap) => callback(snap.val() || {})); }
export function listenProgress(code, callback) { return onValue(ref(db, `rooms/${code}/progress`), (snap) => callback(snap.val() || {})); }
export function listenPdfResponses(code, callback) { return onValue(ref(db, `rooms/${code}/pdfResponses`), (snap) => callback(snap.val() || {})); }
export async function getMyPdfResponse(code, playerId) { return (await get(ref(db, `rooms/${code}/pdfResponses/${playerId}`))).val(); }
