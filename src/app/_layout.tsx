import { Stack } from 'expo-router';

import { AvvioConAggiornamento } from '@/components/aggiornamenti-app';

export default function RootLayout() {
  return (
    <AvvioConAggiornamento>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
      </Stack>
    </AvvioConAggiornamento>
  );
}
