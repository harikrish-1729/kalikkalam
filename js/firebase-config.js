// Firebase web app settings that switch on online play.
// See README.md, "Switch on online play", for where they come from.
//
// If these are emptied, the site runs in test mode: rooms only work
// between tabs of the same browser. Add ?local=1 to a page's address to
// force test mode.
//
// These values are safe to publish: they identify the project, and the
// rules in database.rules.json decide what anyone can read or write.
export const firebaseConfig = {
  apiKey: 'AIzaSyBFGPeJtQcOxn1FM0VQ-2cybPxzJlpEqYk',
  authDomain: 'game-4b630.firebaseapp.com',
  databaseURL: 'https://game-4b630-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'game-4b630',
  appId: '1:230505387254:web:d237bcb9799e5737e508d7',
};
