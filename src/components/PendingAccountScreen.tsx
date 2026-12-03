import CompleteRegistration from './CompleteRegistration';
import React, { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { LicenseScreen } from '../screens/MoreScreens';
import { Btn, Card, Frame, T } from './ui';
import { C } from '../theme';

const MESSAGES: Record<string, { title: string; description: string }> = {
  license_correction: { title: 'License correction needed', description: 'Admin returned your license submission. Read the reason, correct the details and upload a replacement below.' },
  license_processing: { title: 'License check in progress', description: 'Your license photo is being processed. Admin will review the original document before approval.' },
  license_retry: { title: 'License check needs attention', description: 'Open your license submission to see whether the server offers a retry or needs a replacement document.' },
  license_review: { title: 'License awaiting Admin review', description: 'Your license and submitted details are saved. Admin must compare them with the original document.' },
  institutional_id: { title: 'Institutional ID awaiting Admin review', description: 'Your license is approved. Admin will review your institutional ID before activating your account.' },
  account_review: { title: 'Account awaiting approval', description: 'Admin must finish reviewing your registration before you can access parking services.' },
};

export default function PendingAccountScreen() {
  const { user, refreshUser, logout } = useAuth();
  const [licenseOpen, setLicenseOpen] = useState(false), [checking, setChecking] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!licenseOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setLicenseOpen(false); return true; });
    return () => subscription.remove();
  }, [licenseOpen]);
  if (!user) return null;
  const step = user.approvalStep ?? 'account_review';
  if (licenseOpen && step.startsWith('license_')) return <LicenseScreen user={user} onBack={() => setLicenseOpen(false)} />;
  const message = user.canConsolidateRegistration ? { title: 'Complete your registration', description: 'Add your vehicle and OR/CR to your saved documents for one consolidated review.' } : MESSAGES[step] ?? MESSAGES.account_review;
  const check = async () => {
    if (checking) return;
    setChecking(true); setError('');
    try { await refreshUser(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not check your approval status.'); }
    finally { setChecking(false); }
  };
  return <Frame bottomPad={32} refreshing={checking} onRefresh={() => void check()}>
    <View style={{ padding: 20, gap: 16 }}>
      <Card style={{ gap: 14, alignItems: 'center' }}>
        <ShieldCheck size={40} color={C.royal}/>
        <T s={22} w="head" c={C.navy} style={{ textAlign: 'center' }}>{message.title}</T>
        <T s={14} style={{ textAlign: 'center', lineHeight: 21 }}>Welcome, {user.name}. {message.description}</T>
        <T s={12} c={C.slate500} style={{ textAlign: 'center' }}>Status updates automatically while PASS is open. You can also pull down to refresh.</T>
        {!!error && <T accessibilityRole="alert" s={13} c={C.red600}>{error}</T>}
        {user.canConsolidateRegistration && <CompleteRegistration/>}
        <View style={{ alignSelf: 'stretch', gap: 10 }}>
          {step.startsWith('license_') && <Btn label={step === 'license_correction' ? 'Correct license submission' : 'View license submission'} onPress={() => setLicenseOpen(true)}/>}
          <Btn label="Check approval status" loading={checking} onPress={() => void check()} bg={C.blue50} color={C.royal}/>
          <Btn label="Sign out" onPress={() => void logout()} bg={C.white} color={C.royal}/>
        </View>
      </Card>
    </View>
  </Frame>;
}
