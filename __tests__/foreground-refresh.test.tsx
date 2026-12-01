import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useForegroundRefresh } from '../src/hooks/useForegroundRefresh';

let change: (state: AppStateStatus) => void;
const previousState = AppState.currentState;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => { change = handler; return { remove: jest.fn() }; });
});
afterEach(() => { AppState.currentState = previousState; jest.restoreAllMocks(); jest.useRealTimers(); });

test('polls only in the foreground, refreshes on resume and removes its timer', async () => {
  const refresh = jest.fn(async () => {});
  const stop = jest.spyOn(global, 'clearInterval');
  const view = await renderHook(() => useForegroundRefresh(refresh, { intervalMs: 1000 }));
  expect(refresh).not.toHaveBeenCalled();
  await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => { change('background'); await jest.advanceTimersByTimeAsync(5000); });
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => { change('active'); });
  expect(refresh).toHaveBeenCalledTimes(2);
  await view.unmount();
  expect(stop).toHaveBeenCalled();
  await act(async () => { await jest.advanceTimersByTimeAsync(5000); });
  expect(refresh).toHaveBeenCalledTimes(2);
});

test('does not start overlapping reads while the previous refresh is pending', async () => {
  let finish!: () => void;
  const refresh = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const view = await renderHook(() => useForegroundRefresh(refresh, { intervalMs: 1000 }));
  await act(async () => { await jest.advanceTimersByTimeAsync(5000); });
  expect(refresh).toHaveBeenCalledTimes(1);
  await act(async () => { finish(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
  expect(refresh).toHaveBeenCalledTimes(2);
  await view.unmount();
});

test('uses the latest refresh function without resetting polling on every render', async () => {
  const first = jest.fn(), second = jest.fn();
  let callback = first;
  const view = await renderHook(() => useForegroundRefresh(callback, { intervalMs: 1000 }));
  callback = second;
  await view.rerender(undefined);
  await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
  expect(first).not.toHaveBeenCalled(); expect(second).toHaveBeenCalledTimes(1);
  await view.unmount();
});

test('disabled workspaces do not poll or refresh on resume', async () => {
  const refresh = jest.fn();
  const view = await renderHook(() => useForegroundRefresh(refresh, { enabled: false, intervalMs: 1000 }));
  await act(async () => { await jest.advanceTimersByTimeAsync(5000); });
  expect(refresh).not.toHaveBeenCalled(); expect(AppState.addEventListener).not.toHaveBeenCalled();
  await view.unmount();
});
