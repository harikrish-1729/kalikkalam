// One Firebase app for the whole page, shared by online rooms (firebase.js) and accounts (../account.js).
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';

export const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';

export const firebaseApp = (config) => getApps()[0] || initializeApp(config);
