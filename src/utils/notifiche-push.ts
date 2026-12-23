import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

// ---- Notifiche push (Expo) ----
// Da SDK 53, expo-notifications non è più utilizzabile dentro Expo Go: il solo import del
// modulo (a prescindere da come viene usato) lancia un'eccezione su Android — vedi
// https://docs.expo.dev/develop/development-builds/introduction/. Caricato quindi solo fuori
// da Expo Go: dentro Expo Go l'app resta perfettamente funzionante, semplicemente senza
// notifiche push (il centro notifiche in-app, salvato su Firestore, non dipende da questo).
const Notifications: typeof import('expo-notifications') | null = isRunningInExpoGo()
  ? null
  : require('expo-notifications');

// Definisce come le notifiche vengono mostrate quando l'app è in primo piano.
if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/** Richiede il permesso, registra il canale Android e restituisce il token push del dispositivo (null su web, in Expo Go, o se negato). */
export const registraPushTokenDispositivo = async () => {
  try {
    if (Platform.OS === 'web') return null;
    if (!Notifications) return null;
    if (!Device.isDevice) return null;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#C9A227'
      });
    }

    const { status: statoEsistente } = await Notifications.getPermissionsAsync();
    let statoFinale = statoEsistente;
    if (statoEsistente !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      statoFinale = status;
    }
    if (statoFinale !== 'granted') return null;

    const projectId = Constants?.expoConfig?.extra?.eas?.projectId || Constants?.easConfig?.projectId;
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    return tokenResponse.data;
  } catch (e) {
    console.warn('Impossibile registrare il token per le notifiche push:', e);
    return null;
  }
};

/** Invia una notifica push tramite il servizio Expo a un token già registrato. */
export const inviaNotificaPush = async (pushToken, titolo, corpo, extra) => {
  if (!pushToken) return;
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        to: pushToken,
        title: titolo,
        body: corpo,
        sound: 'default',
        data: extra || {}
      })
    });
  } catch (e) {
    console.warn('Invio notifica push non riuscito:', e);
  }
};
