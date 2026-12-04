import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useLocalStorage, useTodayStats } from './useLocalStorage';

beforeEach(() => {
  window.localStorage.clear();
});

describe('useLocalStorage', () => {
  it('returns the initial value when nothing is stored', () => {
    const { result } = renderHook(() => useLocalStorage('k', 42));
    expect(result.current[0]).toBe(42);
  });

  it('reads an existing stored value', () => {
    window.localStorage.setItem('k', JSON.stringify('stored'));
    const { result } = renderHook(() => useLocalStorage('k', 'initial'));
    expect(result.current[0]).toBe('stored');
  });

  it('persists writes as JSON', () => {
    const { result } = renderHook(() => useLocalStorage('k', 0));
    act(() => result.current[1](7));
    expect(result.current[0]).toBe(7);
    expect(window.localStorage.getItem('k')).toBe('7');
  });

  it('supports functional updates', () => {
    const { result } = renderHook(() => useLocalStorage('k', 10));
    act(() => result.current[1](prev => prev + 5));
    expect(result.current[0]).toBe(15);
  });

  it('falls back to the initial value on corrupted JSON', () => {
    window.localStorage.setItem('k', '{not json');
    const { result } = renderHook(() => useLocalStorage('k', 'fallback'));
    expect(result.current[0]).toBe('fallback');
  });
});

describe('useTodayStats', () => {
  const todayKey = new Date().toISOString().split('T')[0];

  it('starts with zeroed stats for today', () => {
    const { result } = renderHook(() => useTodayStats());
    expect(result.current.stats).toEqual({
      date: todayKey,
      focusSessions: 0,
      totalFocusSeconds: 0,
      completedPomodoros: 0,
    });
  });

  it('addFocusSession increments sessions, seconds and pomodoros', () => {
    const { result } = renderHook(() => useTodayStats());
    act(() => result.current.addFocusSession(1500));
    expect(result.current.stats.focusSessions).toBe(1);
    expect(result.current.stats.totalFocusSeconds).toBe(1500);
    expect(result.current.stats.completedPomodoros).toBe(1);
  });

  it('rejects non-positive and non-finite durations', () => {
    const { result } = renderHook(() => useTodayStats());
    act(() => result.current.addFocusSession(0));
    act(() => result.current.addFocusSession(-30));
    act(() => result.current.addFocusSession(Number.NaN));
    act(() => result.current.addFocusSession(Number.POSITIVE_INFINITY));
    expect(result.current.stats.focusSessions).toBe(0);
    expect(result.current.stats.totalFocusSeconds).toBe(0);
  });

  it('addPartialFocus adds seconds without counting a session', () => {
    const { result } = renderHook(() => useTodayStats());
    act(() => result.current.addPartialFocus(120));
    expect(result.current.stats.totalFocusSeconds).toBe(120);
    expect(result.current.stats.focusSessions).toBe(0);
    expect(result.current.stats.completedPomodoros).toBe(0);
  });

  it('resets stored stats from a previous day', () => {
    window.localStorage.setItem('pomodoro-stats', JSON.stringify({
      date: '2000-01-01',
      focusSessions: 9,
      totalFocusSeconds: 9999,
      completedPomodoros: 9,
    }));
    const { result } = renderHook(() => useTodayStats());
    expect(result.current.stats.date).toBe(todayKey);
    expect(result.current.stats.focusSessions).toBe(0);
    expect(result.current.stats.totalFocusSeconds).toBe(0);
  });
});
