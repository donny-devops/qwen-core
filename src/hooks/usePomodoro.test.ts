import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePomodoro } from './usePomodoro';

const setup = () => {
  const onFocusComplete = vi.fn();
  const onPartialFocus = vi.fn();
  const utils = renderHook(() => usePomodoro(onFocusComplete, onPartialFocus));
  return { onFocusComplete, onPartialFocus, ...utils };
};

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('usePomodoro', () => {
  it('starts idle in focus mode with the full focus duration', () => {
    const { result } = setup();
    expect(result.current.state.mode).toBe('focus');
    expect(result.current.state.timeLeft).toBe(25 * 60);
    expect(result.current.state.isRunning).toBe(false);
    expect(result.current.state.sessionCount).toBe(0);
  });

  it('ticks down once per second while running and tracks elapsed focus', () => {
    const { result } = setup();
    act(() => result.current.start());
    advance(3000);
    expect(result.current.state.timeLeft).toBe(25 * 60 - 3);
    expect(result.current.state.currentSessionElapsed).toBe(3);
  });

  it('does not tick while paused', () => {
    const { result } = setup();
    advance(5000);
    expect(result.current.state.timeLeft).toBe(25 * 60);
  });

  it('pause reports partial focus time', () => {
    const { onPartialFocus, result } = setup();
    act(() => result.current.start());
    advance(10_000);
    act(() => result.current.pause());
    expect(onPartialFocus).toHaveBeenCalledWith(10);
    expect(result.current.state.isRunning).toBe(false);
  });

  it('completing a focus session reports it and moves to short break', () => {
    const { onFocusComplete, result } = setup();
    act(() => result.current.updateSettings({ focusDuration: 1 }));
    expect(result.current.state.timeLeft).toBe(60);
    act(() => result.current.start());
    advance(60_000);
    expect(onFocusComplete).toHaveBeenCalledWith(60);
    expect(result.current.state.mode).toBe('shortBreak');
    expect(result.current.state.sessionCount).toBe(1);
    expect(result.current.state.timeLeft).toBe(5 * 60);
    // autoStartBreaks defaults to false
    expect(result.current.state.isRunning).toBe(false);
  });

  it('moves to long break after longBreakInterval focus sessions', () => {
    const { result } = setup();
    act(() => result.current.updateSettings({
      focusDuration: 1,
      shortBreakDuration: 1,
      longBreakInterval: 4,
    }));
    for (let session = 1; session <= 4; session++) {
      act(() => result.current.start());
      advance(60_000); // finish focus
      if (session < 4) {
        expect(result.current.state.mode).toBe('shortBreak');
        act(() => result.current.start());
        advance(60_000); // finish short break -> back to focus
        expect(result.current.state.mode).toBe('focus');
      }
    }
    expect(result.current.state.mode).toBe('longBreak');
    expect(result.current.state.sessionCount).toBe(4);
    expect(result.current.state.timeLeft).toBe(15 * 60);
  });

  it('auto-starts breaks when autoStartBreaks is enabled', () => {
    const { result } = setup();
    act(() => result.current.updateSettings({ focusDuration: 1, autoStartBreaks: true }));
    act(() => result.current.start());
    advance(60_000);
    expect(result.current.state.mode).toBe('shortBreak');
    expect(result.current.state.isRunning).toBe(true);
  });

  it('switchMode stops the timer, resets elapsed and reports partial focus', () => {
    const { onPartialFocus, result } = setup();
    act(() => result.current.start());
    advance(120_000);
    act(() => result.current.switchMode('longBreak'));
    expect(onPartialFocus).toHaveBeenCalledWith(120);
    expect(result.current.state.mode).toBe('longBreak');
    expect(result.current.state.timeLeft).toBe(15 * 60);
    expect(result.current.state.isRunning).toBe(false);
    expect(result.current.state.currentSessionElapsed).toBe(0);
  });

  it('reset restores the full duration and stops the timer', () => {
    const { result } = setup();
    act(() => result.current.start());
    advance(300_000);
    act(() => result.current.reset());
    expect(result.current.state.timeLeft).toBe(25 * 60);
    expect(result.current.state.isRunning).toBe(false);
    expect(result.current.state.currentSessionElapsed).toBe(0);
  });

  it('clamps out-of-range settings to sane bounds', () => {
    const { result } = setup();
    act(() => result.current.updateSettings({ focusDuration: 999, longBreakInterval: 99 }));
    expect(result.current.settings.focusDuration).toBe(180);
    expect(result.current.settings.longBreakInterval).toBe(12);
    expect(result.current.state.timeLeft).toBe(180 * 60);
  });

  it('ignores settings changes for the running timer but keeps them stored', () => {
    const { result } = setup();
    act(() => result.current.start());
    advance(5000);
    act(() => result.current.updateSettings({ focusDuration: 50 }));
    // running timer keeps its countdown
    expect(result.current.state.timeLeft).toBe(25 * 60 - 5);
    expect(result.current.settings.focusDuration).toBe(50);
  });
});
