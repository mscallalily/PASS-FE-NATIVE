import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import DateTimeField from '../src/components/DateTimeField';

describe('Philippine date/time inputs', () => {
  it('keeps the selected calendar date in Manila when the device runs in another timezone', async () => {
    const change = jest.fn();
    const view = await render(<DateTimeField label="Visit" value="2026-12-03" onChange={change} minimumDate="2026-12-02" />);
    await fireEvent.press(view.getByLabelText('Choose Visit date'));
    const picker = view.getByTestId('native-date-time-picker');
    expect(picker.props.timeZoneName).toBe('Asia/Manila');
    await fireEvent(picker, 'onChange', { type: 'set' }, new Date('2026-12-03T16:00:00Z'));
    expect(change).toHaveBeenCalledWith('2026-12-04');
  });
  it('updates time without changing the chosen date or adding a UTC offset to the API field', async () => {
    const change = jest.fn();
    const view = await render(<DateTimeField label="Arrival" mode="datetime" value="2026-12-03T09:00" onChange={change} />);
    await fireEvent.press(view.getByLabelText('Choose Arrival time'));
    await fireEvent(view.getByTestId('native-date-time-picker'), 'onChange', { type: 'set' }, new Date('2026-12-03T02:30:00Z'));
    expect(change).toHaveBeenCalledWith('2026-12-03T10:30');
  });
  it('does not change the form after cancellation', async () => {
    const change = jest.fn();
    const view = await render(<DateTimeField label="Departure" mode="time" value="17:00" onChange={change} />);
    await fireEvent.press(view.getByLabelText('Choose Departure time'));
    await fireEvent(view.getByTestId('native-date-time-picker'), 'onChange', { type: 'dismissed' });
    expect(change).not.toHaveBeenCalled();
    expect(view.queryByTestId('native-date-time-picker')).toBeNull();
  });
  it('does not open a disabled field', async () => {
    const view = await render(<DateTimeField label="Expiry" value="" onChange={jest.fn()} disabled />);
    await fireEvent.press(view.getByLabelText('Choose Expiry date'));
    expect(view.queryByTestId('native-date-time-picker')).toBeNull();
  });
});
