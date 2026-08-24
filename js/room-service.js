import {
  auth,
  db,
  storage,
  ref,
  get,
  set,
  update,
  onValue,
  onDisconnect,
  push,
  serverTimestamp,
  runTransaction,
  storageRef,
  uploadBytes,
  getDownloadURL,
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
  let attempts = 0;
  while (attempts < 8) {
    code = randomRoomCode();
    const exists = await get(ref(db, `rooms/${code}/meta`));
    if (!exists.exists()) break;
    attempts++;
  }
  if (!code || attempts >= 8) throw new Error("Não foi possível gerar um código de sala. Tente novamente.");

  const now = await getServerNow();
  const meta = {
    roomName,
    ownerUid: user.uid,
    ownerPlayerId: user.uid,
    ownerNickname: nickname,
    phase: "lobby",
    maxPlayers: 10,
    activityMode: "collaborative",
    useCreationTimer: true,
    creationSeconds: 60,
    useAnswerTimer: true,
    answerSeconds: 30,
    allowMultiple: true,
    allowDiscursive: true,
    scoringEnabled: true,
    pdfUrl: "",
    pdfName: "",
    pdfStoragePath: "",
    pdfQuestionCount: 7,
    pdfAnswerSeconds: 1800,
    currentQuestionId: "",
    currentIndex: -1,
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

export async function joinPlayer(code, playerId, nickname, { google = false } = {}) {
  if (!playerId) throw new Error("Identidade do jogador indisponível.");

  const metaSnap = await get(ref(db, `rooms/${code}/meta`));
  if (!metaSnap.exists()) throw new Error("Sala não encontrada.");
  const meta = metaSnap.val();

  const myRef = ref(db, `rooms/${code}/players/${playerId}`);
  const memberRef = ref(db, `rooms/${code}/members/${playerId}`);
  const [mySnap, memberSnap, playersSnap] = await Promise.all([
    get(myRef),
    get(memberRef),
    get(ref(db, `rooms/${code}/players`))
  ]);
  const players = playersSnap.val() || {};
  const onlineCount = Object.keys(players).length;
  const returningMember = memberSnap.exists();

  if (!mySnap.exists() && !returningMember) {
    if (meta.phase !== "lobby") throw new Error("A partida já começou. Novos jogadores não podem entrar agora.");
    if (onlineCount >= 10) throw new Error("A sala já atingiu o limite de 10 jogadores.");
  }

  const previousMember = memberSnap.val() || {};
  const memberData = {
    nickname,
    joinedAt: previousMember.joinedAt || mySnap.val()?.joinedAt || serverTimestamp(),
    google: Boolean(google)
  };
  const playerData = { ...memberData, online: true };

  await set(memberRef, memberData);
  await set(myRef, playerData);

  localStorage.setItem(`qlash:nickname:${code}:${playerId}`, nickname);
  await setupPresence(code, playerId, playerData);
  return meta;
}

export async function setupPresence(code, playerId, playerData = null) {
  if (presenceUnsubscribe) presenceUnsubscribe();
  try { await presenceDisconnectTask?.cancel?.(); } catch {}

  const connectedRef = ref(db, ".info/connected");
  const playerRef = ref(db, `rooms/${code}/players/${playerId}`);

  let cachedPlayer = playerData;
  if (!cachedPlayer) {
    const [playerSnap, memberSnap] = await Promise.all([
      get(playerRef),
      get(ref(db, `rooms/${code}/members/${playerId}`))
    ]);
    const source = playerSnap.val() || memberSnap.val();
    if (source) cachedPlayer = { ...source, online: true };
  }

  presenceSession = { code, playerId, playerData: cachedPlayer };
  presenceUnsubscribe = onValue(connectedRef, async (snap) => {
    if (snap.val() !== true || !presenceSession?.playerData) return;
    try {
      presenceDisconnectTask = onDisconnect(playerRef);
      await presenceDisconnectTask.remove();
      await set(playerRef, { ...presenceSession.playerData, online: true });
    } catch (error) {
      console.warn("Presence error", error);
    }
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
    remove(ref(db, `roomRegistry/${code}`))
  ]);
}

export async function cleanupRoomIfEmpty(code) {
  if (!code) return false;

  const [metaSnap, playersSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/players`))
  ]);

  if (!metaSnap.exists()) {
    await Promise.allSettled([
      remove(ref(db, `roomSecrets/${code}`)),
      remove(ref(db, `scores/${code}`)),
      remove(ref(db, `roomRegistry/${code}`))
    ]);
    return true;
  }

  const players = playersSnap.val() || {};
  const staleIds = Object.entries(players)
    .filter(([, player]) => player?.online !== true)
    .map(([playerId]) => playerId);

  if (staleIds.length) {
    await Promise.allSettled(staleIds.map((playerId) => remove(ref(db, `rooms/${code}/players/${playerId}`))));
  }

  const remainingSnap = staleIds.length
    ? await get(ref(db, `rooms/${code}/players`))
    : playersSnap;

  if (!remainingSnap.exists() || remainingSnap.numChildren() === 0) {
    await deleteRoomData(code);
    return true;
  }
  return false;
}

export async function leaveRoom(code, playerId) {
  if (!code || !playerId) return;
  try { await presenceDisconnectTask?.cancel?.(); } catch {}
  if (presenceUnsubscribe) presenceUnsubscribe();
  presenceUnsubscribe = null;
  presenceDisconnectTask = null;
  presenceSession = null;

  await Promise.allSettled([
    remove(ref(db, `rooms/${code}/players/${playerId}`)),
    remove(ref(db, `rooms/${code}/members/${playerId}`))
  ]);
  await cleanupRoomIfEmpty(code);
}

export async function cleanupAbandonedRooms({ excludeCode = "" } = {}) {
  const candidates = new Set();

  try {
    const registrySnap = await get(ref(db, "roomRegistry"));
    if (registrySnap.exists()) {
      Object.keys(registrySnap.val() || {}).forEach((code) => candidates.add(code));
    }
  } catch {}

  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index) || "";
      const match = key.match(/^qlash:roomPlayer:([A-Z0-9]{6})$/i);
      if (match) candidates.add(match[1].toUpperCase());
    }
  } catch {}

  const excluded = String(excludeCode || "").toUpperCase();
  for (const code of candidates) {
    if (code === excluded) continue;
    try { await cleanupRoomIfEmpty(code); } catch {}
  }
}

export async function uploadRoomPdf(code, file) {
  const user = auth.currentUser;
  if (!isGoogleUser(user)) throw new Error("Apenas o dono autenticado pode enviar o PDF.");
  if (!(file instanceof File)) throw new Error("Selecione um arquivo PDF.");
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("O arquivo precisa estar em formato PDF.");
  if (file.size > 15 * 1024 * 1024) throw new Error("O PDF pode ter no máximo 15 MB.");

  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta || meta.ownerUid !== user.uid) throw new Error("Somente o dono da sala pode enviar o PDF.");

  const path = `room-pdfs/${user.uid}/${code}/${Date.now()}.pdf`;
  const fileRef = storageRef(storage, path);
  await uploadBytes(fileRef, file, { contentType: "application/pdf" });
  const url = await getDownloadURL(fileRef);
  return { url, path, name: file.name };
}

export async function updateRoomSettings(code, patch) {
  const user = auth.currentUser;
  if (!isGoogleUser(user)) throw new Error("Apenas o dono autenticado pode alterar as configurações.");
  const metaSnap = await get(ref(db, `rooms/${code}/meta`));
  const meta = metaSnap.val();
  if (!meta) throw new Error("Sala não encontrada.");
  if (meta.ownerUid !== user.uid) throw new Error("Somente o dono da sala pode alterar as configurações.");
  if (meta.phase !== "lobby") throw new Error("As configurações só podem ser alteradas no lobby.");

  await update(ref(db, `rooms/${code}/meta`), {
    ...patch,
    maxPlayers: 10,
    updatedAt: await getServerNow()
  });
}

export async function submitQuestion(code, playerId, payload) {
  if (!playerId) throw new Error("Você não está identificado nesta sala.");
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta) throw new Error("Sala não encontrada.");
  if (meta.activityMode === "pdf") throw new Error("Esta sala está usando uma atividade em PDF.");
  if (payload.type === "multiple" && !meta.allowMultiple) throw new Error("A sala não está aceitando múltipla escolha.");
  if (payload.type === "discursive" && !meta.allowDiscursive) throw new Error("A sala não está aceitando questões discursivas.");

  const qRef = push(ref(db, `rooms/${code}/questions`));
  const questionId = qRef.key;
  const now = await getServerNow();

  const publicQuestion = {
    authorUid: playerId,
    authorNickname: payload.authorNickname,
    type: payload.type,
    text: payload.text,
    createdAt: now
  };

  if (payload.type === "multiple") publicQuestion.options = payload.options;

  const writes = {};
  writes[`rooms/${code}/questions/${questionId}`] = publicQuestion;
  if (payload.type === "multiple") {
    writes[`roomSecrets/${code}/keys/${questionId}`] = {
      authorUid: playerId,
      correctIndex: payload.correctIndex
    };
  }
  await update(ref(db), writes);
  return questionId;
}

export async function startGame(code) {
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta) throw new Error("Sala não encontrada.");
  if (meta.activityMode === "pdf") return startPdfPhase(code);
  return startCreationPhase(code);
}

export async function startCreationPhase(code) {
  const now = await getServerNow();
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta) throw new Error("Sala não encontrada.");
  if (!meta.allowMultiple && !meta.allowDiscursive) throw new Error("Ative pelo menos um tipo de questão.");

  await update(ref(db, `rooms/${code}/meta`), {
    phase: "creating",
    phaseEndsAt: meta.useCreationTimer !== false ? now + Number(meta.creationSeconds) * 1000 : 0,
    currentIndex: -1,
    currentQuestionId: "",
    updatedAt: now
  });
}

export async function startPdfPhase(code) {
  const now = await getServerNow();
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta) throw new Error("Sala não encontrada.");
  if (!meta.pdfUrl) throw new Error("Anexe um PDF antes de iniciar a atividade.");
  if (!Number(meta.pdfQuestionCount)) throw new Error("Informe a quantidade de respostas da atividade.");

  await update(ref(db, `rooms/${code}/meta`), {
    phase: "pdfAnswering",
    phaseEndsAt: now + Number(meta.pdfAnswerSeconds || 1800) * 1000,
    currentIndex: -1,
    currentQuestionId: "",
    updatedAt: now
  });
}

export async function submitPdfAnswers(code, playerId, answers) {
  if (!playerId) throw new Error("Sessão indisponível.");
  const responseRef = ref(db, `rooms/${code}/pdfResponses/${playerId}`);
  const existing = await get(responseRef);
  if (existing.exists()) throw new Error("Suas respostas já foram enviadas.");
  await set(responseRef, {
    answers,
    submittedAt: serverTimestamp()
  });
}

export async function finishPdfPhase(code) {
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta || meta.phase !== "pdfAnswering") return;
  await update(ref(db, `rooms/${code}/meta`), {
    phase: "pdfResult",
    phaseEndsAt: 0,
    updatedAt: await getServerNow()
  });
}

export async function finalizeCreationPhase(code) {
  const [metaSnap, questionsSnap, playersSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/questions`)),
    get(ref(db, `rooms/${code}/players`))
  ]);
  const meta = metaSnap.val();
  const questions = questionsSnap.val() || {};
  const ids = Object.keys(questions);

  if (!ids.length) {
    await update(ref(db, `rooms/${code}/meta`), { phase: "lobby", phaseEndsAt: 0, updatedAt: await getServerNow() });
    throw new Error("Nenhuma questão foi criada. A sala voltou ao lobby.");
  }

  const order = shuffle(ids);
  const scoreReset = {};
  Object.keys(playersSnap.val() || {}).forEach((uid) => { scoreReset[uid] = 0; });
  await set(ref(db, `scores/${code}`), scoreReset);
  await set(ref(db, `rooms/${code}/questionOrder`), order);

  const now = await getServerNow();
  await update(ref(db, `rooms/${code}/meta`), {
    phase: "answering",
    currentIndex: 0,
    currentQuestionId: order[0],
    phaseEndsAt: meta.useAnswerTimer !== false ? now + Number(meta.answerSeconds) * 1000 : 0,
    updatedAt: now
  });
}

export async function submitAnswer(code, questionId, playerId, value) {
  if (!playerId) throw new Error("Sessão indisponível.");
  await set(ref(db, `rooms/${code}/responses/${questionId}/${playerId}`), {
    value,
    submittedAt: serverTimestamp()
  });
}

export async function finishAnswerPhase(code) {
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  if (!meta?.currentQuestionId) return;
  const qid = meta.currentQuestionId;
  const question = (await get(ref(db, `rooms/${code}/questions/${qid}`))).val();
  if (!question) return;

  if (question.type === "discursive") {
    await update(ref(db, `rooms/${code}/meta`), {
      phase: "voting",
      phaseEndsAt: 0,
      updatedAt: await getServerNow()
    });
    return;
  }

  const [responsesSnap, keySnap] = await Promise.all([
    get(ref(db, `rooms/${code}/responses/${qid}`)),
    get(ref(db, `roomSecrets/${code}/keys/${qid}`))
  ]);
  const responses = responsesSnap.val() || {};
  const correctIndex = Number(keySnap.val()?.correctIndex);

  if (meta.scoringEnabled) {
    for (const [uid, response] of Object.entries(responses)) {
      if (Number(response.value) === correctIndex) {
        await runTransaction(ref(db, `scores/${code}/${uid}`), (score) => Number(score || 0) + 100);
      }
    }
  }

  await update(ref(db, `rooms/${code}/meta`), {
    phase: "result",
    phaseEndsAt: 0,
    updatedAt: await getServerNow()
  });
}

export async function toggleVote(code, questionId, playerId, targetUid, active) {
  if (!playerId) throw new Error("Sessão indisponível.");
  const voteRef = ref(db, `rooms/${code}/votes/${questionId}/${targetUid}/${playerId}`);
  if (active) await set(voteRef, true);
  else await set(voteRef, null);
}

export async function finishVoting(code) {
  const meta = (await get(ref(db, `rooms/${code}/meta`))).val();
  const qid = meta?.currentQuestionId;
  if (!qid) return;

  const [responsesSnap, votesSnap, playersSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/responses/${qid}`)),
    get(ref(db, `rooms/${code}/votes/${qid}`)),
    get(ref(db, `rooms/${code}/players`))
  ]);

  const responses = responsesSnap.val() || {};
  const votes = votesSnap.val() || {};
  const players = playersSnap.val() || {};
  const onlineCount = Object.values(players).filter((player) => player?.online).length;
  const threshold = Math.max(1, Math.ceil(onlineCount / 2));

  if (meta.scoringEnabled) {
    for (const uid of Object.keys(responses)) {
      const voteCount = Object.values(votes[uid] || {}).filter(Boolean).length;
      if (voteCount < threshold) {
        await runTransaction(ref(db, `scores/${code}/${uid}`), (score) => Number(score || 0) + 100);
      }
    }
  }

  await update(ref(db, `rooms/${code}/meta`), {
    phase: "result",
    phaseEndsAt: 0,
    updatedAt: await getServerNow()
  });
}

export async function goToNextQuestion(code) {
  const [metaSnap, orderSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/questionOrder`))
  ]);
  const meta = metaSnap.val();
  const orderValue = orderSnap.val() || [];
  const order = Array.isArray(orderValue)
    ? orderValue
    : Object.keys(orderValue).sort((a, b) => Number(a) - Number(b)).map((key) => orderValue[key]);
  const nextIndex = Number(meta.currentIndex) + 1;
  const now = await getServerNow();

  if (nextIndex >= order.length) {
    await update(ref(db, `rooms/${code}/meta`), {
      phase: "finished",
      currentQuestionId: "",
      currentIndex: nextIndex,
      phaseEndsAt: 0,
      updatedAt: now
    });
    return;
  }

  await update(ref(db, `rooms/${code}/meta`), {
    phase: "answering",
    currentIndex: nextIndex,
    currentQuestionId: order[nextIndex],
    phaseEndsAt: meta.useAnswerTimer !== false ? now + Number(meta.answerSeconds) * 1000 : 0,
    updatedAt: now
  });
}

export function listenRoomMeta(code, callback) {
  return onValue(ref(db, `rooms/${code}/meta`), (snap) => callback(snap.val()));
}
export function listenPlayers(code, callback) {
  return onValue(ref(db, `rooms/${code}/players`), (snap) => callback(snap.val() || {}));
}
export function listenScores(code, callback) {
  return onValue(ref(db, `scores/${code}`), (snap) => callback(snap.val() || {}));
}
export function listenQuestions(code, callback) {
  return onValue(ref(db, `rooms/${code}/questions`), (snap) => callback(snap.val() || {}));
}
export function listenVotes(code, questionId, callback) {
  return onValue(ref(db, `rooms/${code}/votes/${questionId}`), (snap) => callback(snap.val() || {}));
}
export function listenResponses(code, questionId, callback) {
  return onValue(ref(db, `rooms/${code}/responses/${questionId}`), (snap) => callback(snap.val() || {}));
}
export function listenPdfResponses(code, callback) {
  return onValue(ref(db, `rooms/${code}/pdfResponses`), (snap) => callback(snap.val() || {}));
}

export async function getQuestion(code, qid) {
  return (await get(ref(db, `rooms/${code}/questions/${qid}`))).val();
}
export async function getMyResponse(code, qid, playerId) {
  return (await get(ref(db, `rooms/${code}/responses/${qid}/${playerId}`))).val();
}
export async function getAnswerKey(code, qid) {
  return (await get(ref(db, `roomSecrets/${code}/keys/${qid}`))).val();
}
export async function getAllResponses(code, qid) {
  return (await get(ref(db, `rooms/${code}/responses/${qid}`))).val() || {};
}
export async function getAllVotes(code, qid) {
  return (await get(ref(db, `rooms/${code}/votes/${qid}`))).val() || {};
}
export async function getMyPdfResponse(code, playerId) {
  return (await get(ref(db, `rooms/${code}/pdfResponses/${playerId}`))).val();
}
export async function getAllPdfResponses(code) {
  return (await get(ref(db, `rooms/${code}/pdfResponses`))).val() || {};
}
