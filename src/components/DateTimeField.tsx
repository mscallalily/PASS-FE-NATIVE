import React, { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Btn, T } from './ui';
import { C } from '../theme';
import { campusDateKey, formatCampusDate, CAMPUS_TIMEZONE } from '../services/datetime';

/** API values remain calendar dates or Philippine wall-clock times. */
export default function DateTimeField({ label, value, onChange, mode = 'date', minimumDate, disabled = false }: {
  label: string; value: string; onChange: (value: string) => void;
  mode?: 'date' | 'time' | 'datetime'; minimumDate?: string; disabled?: boolean;
}) {
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const date = mode === 'time' ? campusDateKey() : value.split('T')[0] || minimumDate || campusDateKey();
  const time = mode === 'date' ? '09:00' : (mode === 'time' ? value : value.split('T')[1]) || '09:00';
  const selected = new Date(`${date}T${time}:00+08:00`);
  const clock = (d: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: CAMPUS_TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  const choose = (part: 'date' | 'time', d: Date) => {
    const nextDate = part === 'date' ? campusDateKey(d) : date;
    const nextTime = part === 'time' ? clock(d) : time;
    onChange(mode === 'datetime' ? `${nextDate}T${nextTime}` : mode === 'date' ? nextDate : nextTime);
  };
  return <View style={{ gap: 7 }}>
    <T s={13} w="medium">{label}{mode !== 'date' ? ' · Philippine time' : ''}</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {(mode === 'datetime' ? ['date', 'time'] as const : [mode] as ('date' | 'time')[]).map(part => <Pressable
        key={part} accessibilityRole="button" accessibilityLabel={`Choose ${label} ${part}`} accessibilityState={{ disabled }}
        disabled={disabled} onPress={() => setPicker(part)}
        style={{ minHeight: 48, justifyContent: 'center', padding: 12, borderWidth: 1, borderColor: C.slate300, borderRadius: 10, backgroundColor: C.white, opacity: disabled ? 0.5 : 1 }}>
        <T s={14}>{!value ? `Choose ${part}` : part === 'date' ? formatCampusDate(date) : `${time} PHT`}</T>
      </Pressable>)}
    </View>
    {picker && !disabled && <>
      <DateTimePicker value={Number.isNaN(selected.getTime()) ? new Date() : selected} mode={picker}
        timeZoneName={CAMPUS_TIMEZONE} is24Hour display={Platform.OS === 'ios' ? 'spinner' : 'default'}
        minimumDate={picker === 'date' && minimumDate ? new Date(`${minimumDate}T00:00:00+08:00`) : undefined}
        onChange={(event, d) => {
          if (Platform.OS !== 'ios' || event.type === 'dismissed') setPicker(null);
          if (event.type === 'set' && d) choose(picker, d);
        }} />
      {Platform.OS === 'ios' && <Btn label="Done" py={10} onPress={() => { choose(picker, selected); setPicker(null); }} />}
    </>}
  </View>;
}
