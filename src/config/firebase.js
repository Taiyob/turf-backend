import admin from 'firebase-admin';
import { env } from './env.js';

let initialized = false;

export function getFirebaseAuth() {
  if (!initialized) {
    if (admin.apps.length > 0) {
      initialized = true;
    } else if (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: env.firebaseProjectId,
          clientEmail: env.firebaseClientEmail,
          privateKey: env.firebasePrivateKey,
        }),
      });
      initialized = true;
    } else if (env.firebaseProjectId) {
      // Fallback: project ID only (can still initialize for token verification via public certs)
      admin.initializeApp({
        projectId: env.firebaseProjectId,
      });
      initialized = true;
    } else {
      const error = new Error(
        'Firebase Admin is not configured. Set FIREBASE_PROJECT_ID (and service account credentials) in .env.'
      );
      error.statusCode = 500;
      throw error;
    }
  }

  return admin.auth();
}
