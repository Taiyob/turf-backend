import Stripe from 'stripe';
import { env } from './env.js';

let stripeInstance = null;

export function getStripe() {
  if (!env.stripeSecretKey) {
    const error = new Error(
      'Stripe is not configured. Please set STRIPE_SECRET_KEY in the server .env file.'
    );
    error.statusCode = 500;
    throw error;
  }

  if (!stripeInstance) {
    stripeInstance = new Stripe(env.stripeSecretKey);
  }

  return stripeInstance;
}
