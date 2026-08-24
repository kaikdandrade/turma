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

  // Apaga primeiro os dados da sessão enquanto o jogador ainda pertence à sala.
  // Assim a saída explícita deixa de contar esse participante nas esperas/avaliações.
  const [responsesSnap, feedbackSnap, votesSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/responses`)),
    get(ref(db, `rooms/${code}/questionFeedback`)),
    get(ref(db, `rooms/${code}/answerVotes`))
  ]);
  const writes = {};
  const responses = responsesSnap.val() || {};
  for (const qid of Object.keys(responses)) {
    if (responses[qid]?.[playerId] !== undefined) writes[`rooms/${code}/responses/${qid}/${playerId}`] = null;
  }
  const feedback = feedbackSnap.val() || {};
  for (const qid of Object.keys(feedback)) {
    if (feedback[qid]?.[playerId] !== undefined) writes[`rooms/${code}/questionFeedback/${qid}/${playerId}`] = null;
  }
  const votes = votesSnap.val() || {};
  for (const [mode, modeData] of Object.entries(votes)) {
    for (const [questionKey, questionData] of Object.entries(modeData || {})) {
      for (const [answerPlayerId, voterData] of Object.entries(questionData || {})) {
        if (answerPlayerId === playerId) writes[`rooms/${code}/answerVotes/${mode}/${questionKey}/${answerPlayerId}`] = null;
        else if (voterData?.[playerId] !== undefined) writes[`rooms/${code}/answerVotes/${mode}/${questionKey}/${answerPlayerId}/${playerId}`] = null;
      }
    }
  }
  writes[`rooms/${code}/progress/${playerId}`] = null;
  writes[`rooms/${code}/playerOrders/${playerId}`] = null;
  writes[`rooms/${code}/pdfResponses/${playerId}`] = null;
  writes[`scores/${code}/${playerId}`] = null;
  if (Object.keys(writes).length) await update(ref(db), writes);

  await Promise.allSettled([
    remove(ref(db, `voiceRooms/${code}/participants/${playerId}`)),
    remove(ref(db, `voiceRooms/${code}/signals/${playerId}`)),
    remove(ref(db, `rooms/${code}/players/${playerId}`))
  ]);
  // A associação permanente é removida por último. Reload/queda de conexão não chama esta função.
  await remove(ref(db, `rooms/${code}/members/${playerId}`));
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
    remove(ref(db, `rooms/${code}/answerVotes`)),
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

function memberIdsFrom(value) {
  return Object.keys(value || {});
}

function normalizeStoredArray(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  return Object.keys(value).sort((a, b) => Number(a) - Number(b)).map((key) => value[key]);
}

async function calculateQuestionScores(code, meta, memberIds, questions, responses, keys, answerVotes = {}) {
  if (!meta.scoringEnabled) return;
  const scores = {};
  memberIds.forEach((id) => { scores[id] = 0; });
  for (const [qid, question] of Object.entries(questions || {})) {
    for (const playerId of memberIds) {
      const response = responses?.[qid]?.[playerId];
      if (!response || response.timedOut) continue;
      if (question.type === "multiple") {
        if (Number(response.value) === Number(keys?.[qid]?.correctIndex)) {
          scores[playerId] += Number(question.points ?? 100);
        }
        continue;
      }
      const value = String(response.value || "").trim();
      if (!value) continue;
      const voteValues = Object.values(answerVotes?.questions?.[qid]?.[playerId] || {});
      const correct = voteValues.filter((vote) => vote === "correct").length;
      const incorrect = voteValues.filter((vote) => vote === "incorrect").length;
      // Discursivas valem pontos quando a maioria da turma que podia votar considera a resposta correta.
      if (correct > incorrect || (memberIds.length <= 1 && value)) {
        scores[playerId] += Number(question.points ?? 100);
      }
    }
  }
  await set(ref(db, `scores/${code}`), scores);
}

async function markSessionFinished(code, patch = {}) {
  const now = await getServerNow();
  await update(ref(db, `rooms/${code}/meta`), {
    phase: "finished",
    phaseEndsAt: 0,
    finishedAt: now,
    returnToLobbyAt: now + 5000,
    updatedAt: now,
    ...patch
  });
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
  if (meta.phase !== "answering") return false;
  const progress = progressSnap.val() || {};
  const members = membersSnap.val() || {};
  const memberIds = memberIdsFrom(members);
  if (!memberIds.length || !memberIds.every((id) => progress[id]?.done === true)) return false;

  const questions = questionsSnap.val() || {};
  const responses = responsesSnap.val() || {};
  const discursiveIds = Object.entries(questions).filter(([, question]) => question?.type === "discursive").map(([qid]) => qid);
  if (discursiveIds.length) {
    const now = await getServerNow();
    await update(ref(db, `rooms/${code}/meta`), {
      phase: "reviewing",
      reviewMode: "questions",
      reviewStartedAt: now,
      phaseEndsAt: 0,
      updatedAt: now
    });
    return "reviewing";
  }

  await calculateQuestionScores(code, meta, memberIds, questions, responses, keysSnap.val() || {}, {});
  await markSessionFinished(code, { reviewMode: "" });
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
  if (meta.phase !== "pdfAnswering") return false;
  const members = membersSnap.val() || {};
  const responses = responsesSnap.val() || {};
  const memberIds = memberIdsFrom(members);
  if (!force && !memberIds.every((id) => responses[id])) return false;
  const now = await getServerNow();
  await update(ref(db, `rooms/${code}/meta`), {
    phase: "reviewing",
    reviewMode: "pdf",
    reviewStartedAt: now,
    phaseEndsAt: 0,
    updatedAt: now
  });
  return "reviewing";
}

export async function setAnswerReviewVote(code, mode, questionKey, answerPlayerId, voterId, vote) {
  if (!code || !answerPlayerId || !voterId || answerPlayerId === voterId) return;
  if (mode !== "questions" && mode !== "pdf") throw new Error("Avaliação inválida.");
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta || meta.phase !== "reviewing" || meta.reviewMode !== mode) throw new Error("A avaliação não está disponível agora.");
  const member = await get(ref(db, `rooms/${code}/members/${voterId}`));
  if (!member.exists()) throw new Error("Você não faz mais parte desta sala.");
  const target = ref(db, `rooms/${code}/answerVotes/${mode}/${questionKey}/${answerPlayerId}/${voterId}`);
  if (vote !== "correct" && vote !== "incorrect") return remove(target);
  await set(target, vote);
}

function reviewIsComplete(meta, memberIds, questions, responses, pdfResponses, answerVotes) {
  const requiredVotePresent = (mode, questionKey, answerPlayerId, voterId) => {
    const value = answerVotes?.[mode]?.[questionKey]?.[answerPlayerId]?.[voterId];
    return value === "correct" || value === "incorrect";
  };

  if (meta.reviewMode === "questions") {
    for (const [qid, question] of Object.entries(questions || {})) {
      if (question?.type !== "discursive") continue;
      for (const answerPlayerId of memberIds) {
        const response = responses?.[qid]?.[answerPlayerId];
        const value = String(response?.value || "").trim();
        if (!value || response?.timedOut) continue;
        for (const voterId of memberIds) {
          if (voterId === answerPlayerId) continue;
          if (!requiredVotePresent("questions", qid, answerPlayerId, voterId)) return false;
        }
      }
    }
    return true;
  }

  const count = Math.max(1, Number(meta.pdfQuestionCount || 1));
  for (const answerPlayerId of memberIds) {
    const answers = normalizeStoredArray(pdfResponses?.[answerPlayerId]?.answers);
    for (let index = 0; index < count; index++) {
      const value = String(answers[index] || "").trim();
      if (!value) continue;
      for (const voterId of memberIds) {
        if (voterId === answerPlayerId) continue;
        if (!requiredVotePresent("pdf", String(index), answerPlayerId, voterId)) return false;
      }
    }
  }
  return true;
}

export async function finalizePeerReview(code) {
  const user = auth.currentUser;
  const [metaSnap, membersSnap, questionsSnap, responsesSnap, pdfResponsesSnap, votesSnap, keysSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/members`)),
    get(ref(db, `rooms/${code}/questions`)),
    get(ref(db, `rooms/${code}/responses`)),
    get(ref(db, `rooms/${code}/pdfResponses`)),
    get(ref(db, `rooms/${code}/answerVotes`)),
    get(ref(db, `roomSecrets/${code}/keys`))
  ]);
  const meta = metaSnap.val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid || meta.phase !== "reviewing") return false;
  const members = membersSnap.val() || {};
  const memberIds = memberIdsFrom(members);
  const questions = questionsSnap.val() || {};
  const responses = responsesSnap.val() || {};
  const pdfResponses = pdfResponsesSnap.val() || {};
  const answerVotes = votesSnap.val() || {};
  if (!reviewIsComplete(meta, memberIds, questions, responses, pdfResponses, answerVotes)) return false;

  if (meta.reviewMode === "questions") {
    await calculateQuestionScores(code, meta, memberIds, questions, responses, keysSnap.val() || {}, answerVotes);
  }
  await markSessionFinished(code, { reviewMode: meta.reviewMode || "" });
  return true;
}

async function clearCurrentSessionData(code) {
  await Promise.allSettled([
    remove(ref(db, `rooms/${code}/responses`)),
    remove(ref(db, `rooms/${code}/progress`)),
    remove(ref(db, `rooms/${code}/playerOrders`)),
    remove(ref(db, `rooms/${code}/pdfResponses`)),
    remove(ref(db, `rooms/${code}/answerVotes`)),
    remove(ref(db, `scores/${code}`))
  ]);
}

export async function returnRoomToLobby(code) {
  const user = auth.currentUser;
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) throw new Error("Somente o criador pode retornar a sala ao lobby.");
  if (meta.phase === "closed") return false;
  const now = await getServerNow();
  // Faz o retorno e a limpeza da sessão em uma única atualização para ninguém ver um lobby com dados antigos.
  await update(ref(db), {
    [`rooms/${code}/responses`]: null,
    [`rooms/${code}/progress`]: null,
    [`rooms/${code}/playerOrders`]: null,
    [`rooms/${code}/pdfResponses`]: null,
    [`rooms/${code}/answerVotes`]: null,
    [`scores/${code}`]: null,
    [`rooms/${code}/meta/phase`]: "lobby",
    [`rooms/${code}/meta/totalQuestions`]: 0,
    [`rooms/${code}/meta/startedAt`]: 0,
    [`rooms/${code}/meta/phaseEndsAt`]: 0,
    [`rooms/${code}/meta/countdownStartedAt`]: 0,
    [`rooms/${code}/meta/countdownEndsAt`]: 0,
    [`rooms/${code}/meta/reviewMode`]: "",
    [`rooms/${code}/meta/reviewStartedAt`]: 0,
    [`rooms/${code}/meta/finishedAt`]: 0,
    [`rooms/${code}/meta/returnToLobbyAt`]: 0,
    [`rooms/${code}/meta/updatedAt`]: now
  });
  return true;
}

export async function endCurrentActivity(code) {
  const user = auth.currentUser;
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!isGoogleUser(user) || !meta || meta.ownerUid !== user.uid) throw new Error("Somente o criador pode encerrar a partida.");
  if (meta.phase === "lobby") return true;
  if (meta.phase === "closed") throw new Error("Esta sala já foi encerrada.");
  return returnRoomToLobby(code);
}

export function listenRoomMeta(code, callback) { return onValue(ref(db, `rooms/${code}/meta`), (snap) => callback(snap.val())); }
export function listenPlayers(code, callback) { return onValue(ref(db, `rooms/${code}/players`), (snap) => callback(snap.val() || {})); }
export function listenMembers(code, callback) { return onValue(ref(db, `rooms/${code}/members`), (snap) => callback(snap.val() || {})); }
export function listenScores(code, callback) { return onValue(ref(db, `scores/${code}`), (snap) => callback(snap.val() || {})); }
export function listenQuestions(code, callback) { return onValue(ref(db, `rooms/${code}/questions`), (snap) => callback(snap.val() || {})); }
export function listenQuestionFeedback(code, callback) { return onValue(ref(db, `rooms/${code}/questionFeedback`), (snap) => callback(snap.val() || {})); }
export function listenProgress(code, callback) { return onValue(ref(db, `rooms/${code}/progress`), (snap) => callback(snap.val() || {})); }
export function listenPdfResponses(code, callback) { return onValue(ref(db, `rooms/${code}/pdfResponses`), (snap) => callback(snap.val() || {})); }
export function listenResponses(code, callback) { return onValue(ref(db, `rooms/${code}/responses`), (snap) => callback(snap.val() || {})); }
export function listenAnswerVotes(code, callback) { return onValue(ref(db, `rooms/${code}/answerVotes`), (snap) => callback(snap.val() || {})); }
export async function getMyPdfResponse(code, playerId) { return (await get(ref(db, `rooms/${code}/pdfResponses/${playerId}`))).val(); }
