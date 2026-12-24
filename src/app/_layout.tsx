import { Stack } from 'expo-router';
import Head from 'expo-router/head';
import { Platform } from 'react-native';

import { AvvioConAggiornamento } from '@/components/aggiornamenti-app';

export default function RootLayout() {
  return (
    <AvvioConAggiornamento>
      {Platform.OS === 'web' && (
        <Head>
          <title>DB ALEX – Gestione Aule</title>
        </Head>
      )}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
      </Stack>
    </AvvioConAggiornamento>
  );
}
