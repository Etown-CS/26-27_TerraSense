// Import the functions you need from the SDKs you need
import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore } from 'firebase/firestore';
import { getDatabase } from 'firebase/database'
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: "Enter your API key here",
  authDomain: "Enter your auth domain here",
  projectId: "Enter your project ID here",
  storageBucket: "Enter your storage bucket here",
  messagingSenderId: "Enter your messaging sender ID here",
  appId: "Enter your app ID here",
  measurementId: "Enter your measurement ID here",
  databaseURL: 'Enter your database URL here'
};

// Initialize Firebase
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const realtimeDb = getDatabase(app);
export const auth = Platform.OS === 'web'
  ? getAuth(app)
  : initializeAuth(app, {
      persistence: getReactNativePersistence(createAsyncStorage('app')),
    });