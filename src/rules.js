/**
 * src/rules.js
 * ผู้ตัดสินกติกาสนุกเกอร์ (กติกา 3 คน, ตีวน, ค่าปรับให้ทุกคนที่เหลือ)
 * แยกออกจากฟิสิกส์ ไม่ import อะไรจาก src/physics/
 */

import { CONFIG } from './config.js';

export const COLOR_ORDER = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];
export const COLOR_POINTS = {
  red: 1,
  yellow: 2,
  green: 3,
  brown: 4,
  blue: 5,
  pink: 6,
  black: 7,
};

function ballColorFromId(id) {
  if (id === 'cue') return 'white';
  if (id.startsWith('red_')) return 'red';
  return id;
}

function ballPointsFromId(id) {
  return COLOR_POINTS[ballColorFromId(id)] ?? 0;
}

/**
 * สร้างสถานะเกมเริ่มต้นสำหรับระบบกติกา
 */
export function createRulesState(config = CONFIG) {
  const playerCount = config.rules?.playerCount ?? 3;
  return {
    playerCount,
    currentPlayer: 0,
    scores: Array(playerCount).fill(0),
    phase: 'red', // 'red' | 'color' | 'colors_sequence' | 'respotted_black' | 'finished'
    targetColor: null, // ใช้ใน phase 'colors_sequence' หรือ 'respotted_black'
    redsRemaining: config.ball?.redCount ?? 15,
    colorsRemaining: [...COLOR_ORDER],
    cueInD: true,
    winner: null,
  };
}

/**
 * ตัดสินผลของช็อตจาก events และสถานะปัจจุบัน
 * @param {object} rulesState
 * @param {Array<object>} events - เหตุการณ์จาก simulateShot ({ type, ball, ballA, ballB })
 * @param {string|null} nominatedColor - สีที่ผู้เล่นประกาศ/เลือก (ใช้ใน phase 'color' ถ้าไม่ระบุจะอิงลูกสีแรกที่โดน)
 * @param {object} config
 * @returns {{ nextState: object, foul: boolean, foulPoints: number, pointsScored: number, respotColors: Array<string>, cueInD: boolean, message: string }}
 */
export function evaluateShot(rulesState, events, nominatedColor = null, config = CONFIG) {
  if (rulesState.phase === 'finished') {
    return {
      nextState: { ...rulesState },
      foul: false,
      foulPoints: 0,
      pointsScored: 0,
      respotColors: [],
      cueInD: false,
      message: 'จบเฟรมแล้ว',
    };
  }

  const minFoul = config.rules?.minFoulPoints ?? 4;
  const scores = [...rulesState.scores];
  let redsRemaining = rulesState.redsRemaining;
  let colorsRemaining = [...rulesState.colorsRemaining];

  // หาลูกแรกที่ลูกขาวชน
  const firstCollision = events.find(
    (e) => e.type === 'collision' && (e.ballA === 'cue' || e.ballB === 'cue')
  );
  const firstHitId = firstCollision
    ? firstCollision.ballA === 'cue'
      ? firstCollision.ballB
      : firstCollision.ballA
    : null;
  const firstHitColor = firstHitId ? ballColorFromId(firstHitId) : null;

  // หาลูกที่ลงหลุมทั้งหมด
  const pocketedIds = events.filter((e) => e.type === 'pocketed').map((e) => e.ball);
  const cuePocketed = pocketedIds.includes('cue');
  const objectPocketedIds = pocketedIds.filter((id) => id !== 'cue');

  // นับจำนวนลูกแดงที่ลง (ลูกแดงลงแล้วไม่วางกลับแม้ฟาวล์)
  const redsPocketedCount = objectPocketedIds.filter((id) => ballColorFromId(id) === 'red').length;
  redsRemaining = Math.max(0, redsRemaining - redsPocketedCount);

  // ตรวจเงื่อนไขฟาวล์
  let foul = false;
  let foulReason = '';
  let maxInvolvedPoints = minFoul;

  const updateMaxFoul = (pts) => {
    if (pts > maxInvolvedPoints) maxInvolvedPoints = pts;
  };

  if (cuePocketed) {
    foul = true;
    foulReason = 'ลูกขาวลงหลุม';
  }

  if (!firstHitId) {
    foul = true;
    foulReason = foulReason || 'ตีไม่โดนลูกใดเลย';
  }

  // กำหนดลูกเป้าหมายตาม phase
  let expectedColor = null;
  if (rulesState.phase === 'red') {
    expectedColor = 'red';
  } else if (rulesState.phase === 'color') {
    expectedColor = nominatedColor || (firstHitColor && firstHitColor !== 'red' ? firstHitColor : null);
  } else if (rulesState.phase === 'colors_sequence') {
    expectedColor = rulesState.targetColor || colorsRemaining[0];
  } else if (rulesState.phase === 'respotted_black') {
    expectedColor = 'black';
  }

  if (firstHitColor) {
    updateMaxFoul(COLOR_POINTS[firstHitColor] ?? 0);
    if (expectedColor && firstHitColor !== expectedColor) {
      foul = true;
      foulReason = foulReason || `ตีโดนลูกผิด (${firstHitColor})`;
    } else if (rulesState.phase === 'color' && firstHitColor === 'red') {
      foul = true;
      foulReason = foulReason || 'ต้องตีลูกสี แต่โดนลูกแดง';
    }
  }

  // ตรวจลูกที่ลงหลุม
  for (const id of objectPocketedIds) {
    const col = ballColorFromId(id);
    updateMaxFoul(ballPointsFromId(id));
    if (expectedColor && col !== expectedColor) {
      foul = true;
      foulReason = foulReason || `ลงลูกผิด (${col})`;
    } else if (rulesState.phase === 'color' && col === 'red') {
      foul = true;
      foulReason = foulReason || 'ลงลูกแดงในตาตีสี';
    }
  }

  // กรณี phase 'color' หรือ 'colors_sequence' ห้ามลงมากกว่า 1 สีในช็อตเดียว
  if ((rulesState.phase === 'color' || rulesState.phase === 'colors_sequence') && objectPocketedIds.length > 1) {
    foul = true;
    foulReason = foulReason || 'ลงลูกสีพร้อมกันหลายลูก';
  }

  if (expectedColor) {
    updateMaxFoul(COLOR_POINTS[expectedColor] ?? 0);
  }

  const respotColors = [];
  let pointsScored = 0;
  let foulPoints = 0;
  let nextPlayer = rulesState.currentPlayer;
  let nextPhase = rulesState.phase;
  let nextTargetColor = rulesState.targetColor;
  let winner = null;

  if (foul) {
    foulPoints = maxInvolvedPoints;
    // แจกแต้มค่าปรับให้ผู้เล่นทุกคนที่เหลือ
    for (let i = 0; i < rulesState.playerCount; i++) {
      if (i !== rulesState.currentPlayer) {
        scores[i] += foulPoints;
      }
    }
    // ลูกสีที่ลงตอนฟาวล์ต้องนำกลับมาวางที่จุดเดิมเสมอ
    for (const id of objectPocketedIds) {
      const col = ballColorFromId(id);
      if (col !== 'red') {
        respotColors.push(col);
      }
    }
    nextPlayer = (rulesState.currentPlayer + 1) % rulesState.playerCount;

    if (rulesState.phase === 'respotted_black') {
      // ฟาวล์ในช็อตตัดสินลูกดำ: อีกฝ่ายชนะทันที (หรือถ้า 3 คน ใช้แต้มรวมสูงสุด)
      nextPhase = 'finished';
      winner = findWinner(scores);
    } else if (redsRemaining > 0) {
      nextPhase = 'red';
      nextTargetColor = null;
    } else {
      nextPhase = 'colors_sequence';
      nextTargetColor = colorsRemaining[0] ?? null;
      if (!nextTargetColor) {
        nextPhase = 'finished';
        winner = findWinner(scores);
      }
    }

    return {
      nextState: {
        ...rulesState,
        currentPlayer: nextPlayer,
        scores,
        phase: nextPhase,
        targetColor: nextTargetColor,
        redsRemaining,
        colorsRemaining,
        cueInD: cuePocketed,
        winner,
      },
      foul: true,
      foulPoints,
      pointsScored: 0,
      respotColors,
      cueInD: cuePocketed,
      message: `ฟาวล์ (${foulReason}) เสีย ${foulPoints} แต้ม`,
    };
  }

  // ไม่ฟาวล์
  if (objectPocketedIds.length === 0) {
    // ไม่ลงลูก -> เปลี่ยนตา
    nextPlayer = (rulesState.currentPlayer + 1) % rulesState.playerCount;
    if (rulesState.phase === 'respotted_black') {
      nextPhase = 'respotted_black';
      nextTargetColor = 'black';
    } else if (redsRemaining > 0) {
      nextPhase = 'red';
      nextTargetColor = null;
    } else {
      nextPhase = 'colors_sequence';
      nextTargetColor = colorsRemaining[0] ?? null;
    }
    return {
      nextState: {
        ...rulesState,
        currentPlayer: nextPlayer,
        scores,
        phase: nextPhase,
        targetColor: nextTargetColor,
        redsRemaining,
        colorsRemaining,
        cueInD: false,
        winner: null,
      },
      foul: false,
      foulPoints: 0,
      pointsScored: 0,
      respotColors: [],
      cueInD: false,
      message: 'ไม่ลง เปลี่ยนผู้เล่น',
    };
  }

  // ลงลูกถูกต้อง!
  for (const id of objectPocketedIds) {
    pointsScored += ballPointsFromId(id);
  }
  scores[rulesState.currentPlayer] += pointsScored;

  if (rulesState.phase === 'red') {
    nextPhase = 'color';
    nextTargetColor = null;
  } else if (rulesState.phase === 'color') {
    const col = ballColorFromId(objectPocketedIds[0]);
    respotColors.push(col);
    if (redsRemaining > 0) {
      nextPhase = 'red';
      nextTargetColor = null;
    } else {
      nextPhase = 'colors_sequence';
      nextTargetColor = colorsRemaining[0] ?? null;
    }
  } else if (rulesState.phase === 'colors_sequence') {
    const col = ballColorFromId(objectPocketedIds[0]);
    colorsRemaining = colorsRemaining.filter((c) => c !== col);
    if (colorsRemaining.length > 0) {
      nextPhase = 'colors_sequence';
      nextTargetColor = colorsRemaining[0];
    } else {
      // ลูกดำลงแล้ว: เช็กเสมอหรือไม่
      const maxScore = Math.max(...scores);
      const topPlayers = scores.filter((s) => s === maxScore);
      if (topPlayers.length > 1) {
        nextPhase = 'respotted_black';
        nextTargetColor = 'black';
        respotColors.push('black');
        colorsRemaining = ['black'];
      } else {
        nextPhase = 'finished';
        nextTargetColor = null;
        winner = findWinner(scores);
      }
    }
  } else if (rulesState.phase === 'respotted_black') {
    colorsRemaining = [];
    nextPhase = 'finished';
    nextTargetColor = null;
    winner = findWinner(scores);
  }

  return {
    nextState: {
      ...rulesState,
      currentPlayer: nextPlayer,
      scores,
      phase: nextPhase,
      targetColor: nextTargetColor,
      redsRemaining,
      colorsRemaining,
      cueInD: false,
      winner,
    },
    foul: false,
    foulPoints: 0,
    pointsScored,
    respotColors,
    cueInD: false,
    message: `ลง +${pointsScored} แต้ม`,
  };
}

function findWinner(scores) {
  let bestIdx = 0;
  for (let i = 1; i < scores.length; i++) {
    if (scores[i] > scores[bestIdx]) bestIdx = i;
  }
  return bestIdx;
}
