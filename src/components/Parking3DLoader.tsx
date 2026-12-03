import React, { Component, lazy, Suspense } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Btn, T } from './ui';
import { C } from '../theme';
import type ParkingWeb3DNative from './ParkingWeb3DNative';

// Importing the Parking screen must not initialize Expo GL or the Three renderer.
const Scene = lazy(() => Promise.resolve().then(() => require('./ParkingWeb3DNative') as typeof import('./ParkingWeb3DNative')));
type Props = React.ComponentProps<typeof ParkingWeb3DNative> & { onFallback: () => void };

class GraphicsBoundary extends Component<{ children: React.ReactNode; onFallback: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <View style={{ gap: 10, padding: 16 }}>
      <T s={13}>3D view could not start. You can continue using the parking plan.</T>
      <Btn label="Return to Plan View" onPress={this.props.onFallback} />
    </View>;
    return this.props.children;
  }
}

export default function Parking3DLoader({ onFallback, ...props }: Props) {
  return <GraphicsBoundary onFallback={onFallback}>
    <Suspense fallback={<View style={{ padding: 20, gap: 10 }}><ActivityIndicator color={C.royal}/><T s={12}>Loading 3D view…</T><Btn label="Return to Plan View" onPress={onFallback}/></View>}>
      <Scene {...props}/>
    </Suspense>
  </GraphicsBoundary>;
}
