import { describe, it, expect } from 'vitest';
import { CONFIG } from '../src/config.js';
import { createRulesState, evaluateShot } from '../src/rules.js';

describe('Snooker Rules (SPEC.md Section 4)', () => {
  it('1. Potting a red awards 1 point, keeps turn, and switches phase to color', () => {
    const s0 = createRulesState(CONFIG);
    const events = [
      { type: 'collision', ballA: 'cue', ballB: 'red_1' },
      { type: 'pocketed', ball: 'red_1' },
    ];
    const res = evaluateShot(s0, events, null, CONFIG);
    expect(res.foul).toBe(false);
    expect(res.pointsScored).toBe(1);
    expect(res.nextState.scores).toEqual([1, 0, 0]);
    expect(res.nextState.currentPlayer).toBe(0);
    expect(res.nextState.phase).toBe('color');
    expect(res.nextState.redsRemaining).toBe(14);
  });

  it('2. Potting a color after red awards its points, respots it, and returns to red phase', () => {
    const s0 = { ...createRulesState(CONFIG), phase: 'color', redsRemaining: 14 };
    const events = [
      { type: 'collision', ballA: 'cue', ballB: 'black' },
      { type: 'pocketed', ball: 'black' },
    ];
    const res = evaluateShot(s0, events, 'black', CONFIG);
    expect(res.foul).toBe(false);
    expect(res.pointsScored).toBe(7);
    expect(res.respotColors).toEqual(['black']);
    expect(res.nextState.phase).toBe('red');
    expect(res.nextState.currentPlayer).toBe(0);
  });

  it('3. Fouls: miss all balls, wrong ball first, cue pocketed -> penalty to all other players', () => {
    const s0 = createRulesState(CONFIG);

    // ตีไม่โดนลูกใดเลย -> ฟาวล์ 4 แต้มให้ผู้เล่น 1 และ 2
    const missRes = evaluateShot(s0, [], null, CONFIG);
    expect(missRes.foul).toBe(true);
    expect(missRes.foulPoints).toBe(4);
    expect(missRes.nextState.scores).toEqual([0, 4, 4]);
    expect(missRes.nextState.currentPlayer).toBe(1);

    // ตีโดนลูกดำเมื่อต้องตีแดง -> ฟาวล์ 7 แต้ม
    const wrongHit = evaluateShot(s0, [{ type: 'collision', ballA: 'cue', ballB: 'black' }], null, CONFIG);
    expect(wrongHit.foul).toBe(true);
    expect(wrongHit.foulPoints).toBe(7);
    expect(wrongHit.nextState.scores).toEqual([0, 7, 7]);

    // ลูกขาวลงหลุม -> cueInD = true
    const inOff = evaluateShot(
      s0,
      [
        { type: 'collision', ballA: 'cue', ballB: 'red_1' },
        { type: 'pocketed', ball: 'cue' },
      ],
      null,
      CONFIG
    );
    expect(inOff.foul).toBe(true);
    expect(inOff.cueInD).toBe(true);
  });

  it('4. End-game colors sequence (yellow -> ... -> black) and respotted black on tie', () => {
    let state = {
      ...createRulesState(CONFIG),
      phase: 'colors_sequence',
      redsRemaining: 0,
      colorsRemaining: ['black'],
      targetColor: 'black',
      scores: [50, 57, 30], // ผู้เล่น 0 ตามอยู่ 7 แต้ม
      currentPlayer: 0,
    };

    const res = evaluateShot(
      state,
      [
        { type: 'collision', ballA: 'cue', ballB: 'black' },
        { type: 'pocketed', ball: 'black' },
      ],
      null,
      CONFIG
    );
    // เสมอ 57-57 -> ต้องตีลูกดำตัดสิน (respotted_black)
    expect(res.foul).toBe(false);
    expect(res.nextState.scores).toEqual([57, 57, 30]);
    expect(res.nextState.phase).toBe('respotted_black');
    expect(res.respotColors).toEqual(['black']);

    // ตีลูกดำตัดสินลง -> จบเฟรม
    const tieBreak = evaluateShot(
      res.nextState,
      [
        { type: 'collision', ballA: 'cue', ballB: 'black' },
        { type: 'pocketed', ball: 'black' },
      ],
      null,
      CONFIG
    );
    expect(tieBreak.nextState.phase).toBe('finished');
    expect(tieBreak.nextState.winner).toBe(0);
  });
});
