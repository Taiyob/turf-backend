import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { getStripe } from '../config/stripe.js';
import { env } from '../config/env.js';
import { verifyAdmin, verifyToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createCheckoutSessionSchema,
  verifyPaymentSessionSchema,
} from '../validators/schemas.js';

const router = Router();

async function confirmStripeSessionInDb(session) {
  const payment = await prisma.payment.findUnique({
    where: { stripeSessionId: session.id },
    include: { booking: true },
  });

  if (!payment) return null;

  if (payment.status === 'PAID' && payment.booking.status !== 'PENDING') {
    return prisma.booking.findUnique({
      where: { id: payment.bookingId },
      include: {
        turf: true,
        player: { select: { id: true, name: true, email: true } },
        payment: true,
      },
    });
  }

  return prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        stripePaymentIntentId:
          typeof session.payment_intent === 'string' ? session.payment_intent : null,
      },
    });

    return tx.booking.update({
      where: { id: payment.bookingId },
      data: {
        status: 'PAID',
      },
      include: {
        turf: true,
        player: { select: { id: true, name: true, email: true } },
        payment: true,
      },
    });
  });
}

// POST /api/payments/create-checkout-session — Create Stripe Checkout session (sandbox)
router.post(
  '/create-checkout-session',
  verifyToken,
  validateBody(createCheckoutSessionSchema),
  async (req, res, next) => {
    try {
      const { bookingId } = req.body;

      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
          turf: true,
          payment: true,
        },
      });

      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking not found.' });
      }

      if (booking.playerId !== req.user.id && req.user.role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'You can only pay for your own booking.',
        });
      }

      if (booking.status !== 'PENDING') {
        return res.status(400).json({
          success: false,
          message: `This booking is already ${booking.status} and cannot be paid again.`,
        });
      }

      const stripe = getStripe();

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: req.user.email,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `${booking.turf.name} (${booking.turf.sportType})`,
                description: `Date: ${booking.bookingDate} | Slot: ${booking.timeSlot} | ${booking.turf.city}`,
              },
              unit_amount: booking.totalAmount * 100,
            },
            quantity: 1,
          },
        ],
        metadata: {
          bookingId: booking.id,
          userId: req.user.id,
        },
        success_url: `${env.clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${env.clientUrl}/payment/cancel?booking_id=${booking.id}`,
      });

      await prisma.payment.upsert({
        where: { bookingId: booking.id },
        update: {
          stripeSessionId: session.id,
          status: 'UNPAID',
        },
        create: {
          bookingId: booking.id,
          userId: req.user.id,
          amount: booking.totalAmount,
          currency: 'usd',
          stripeSessionId: session.id,
          status: 'UNPAID',
        },
      });

      res.json({
        success: true,
        data: {
          url: session.url,
          sessionId: session.id,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/payments/verify-session — Server verifies payment directly with Stripe before confirming
router.post(
  '/verify-session',
  verifyToken,
  validateBody(verifyPaymentSessionSchema),
  async (req, res, next) => {
    try {
      const { sessionId } = req.body;
      const stripe = getStripe();

      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (!session) {
        return res.status(404).json({
          success: false,
          message: 'Stripe checkout session not found.',
        });
      }

      if (session.payment_status !== 'paid') {
        return res.status(400).json({
          success: false,
          message: 'Payment has not been completed yet.',
        });
      }

      const payment = await prisma.payment.findUnique({
        where: { stripeSessionId: session.id },
      });

      if (!payment) {
        return res.status(404).json({
          success: false,
          message: 'Matching payment record not found in database.',
        });
      }

      if (payment.userId !== req.user.id && req.user.role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to verify this payment.',
        });
      }

      const confirmedBooking = await confirmStripeSessionInDb(session);

      res.json({
        success: true,
        message: 'Payment verified with Stripe and booking confirmed as PAID.',
        data: confirmedBooking,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Stripe Webhook handler (mounted with express.raw in app.js)
export async function stripeWebhookHandler(req, res) {
  try {
    const stripe = getStripe();
    const signature = req.headers['stripe-signature'];

    let event;
    if (env.stripeWebhookSecret && signature) {
      event = stripe.webhooks.constructEvent(req.body, signature, env.stripeWebhookSecret);
    } else {
      event = JSON.parse(req.body.toString('utf8'));
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      if (session.payment_status === 'paid') {
        await confirmStripeSessionInDb(session);
      }
    }

    res.json({ received: true });
  } catch (error) {
    console.error('[Stripe Webhook Error]', error.message);
    res.status(400).send(`Webhook Error: ${error.message}`);
  }
}

// GET /api/payments/my — Player's payment history
router.get('/my', verifyToken, async (req, res, next) => {
  try {
    const payments = await prisma.payment.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        booking: {
          include: {
            turf: { select: { id: true, name: true, city: true, sportType: true } },
          },
        },
      },
    });

    res.json({
      success: true,
      data: payments,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/payments — Admin views all payments across the platform
router.get('/', verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    const payments = await prisma.payment.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        booking: {
          include: {
            turf: { select: { id: true, name: true, city: true, sportType: true } },
          },
        },
      },
    });

    const totalRevenue = payments
      .filter((p) => p.status === 'PAID')
      .reduce((sum, p) => sum + p.amount, 0);

    res.json({
      success: true,
      data: payments,
      summary: {
        totalRevenue,
        paidCount: payments.filter((p) => p.status === 'PAID').length,
        unpaidCount: payments.filter((p) => p.status === 'UNPAID').length,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
