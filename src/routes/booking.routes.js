import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { verifyAdmin, verifyOwner, verifyToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createBookingSchema,
  updateBookingSchema,
  updateBookingStatusSchema,
} from '../validators/schemas.js';
import { generateHourlySlots, isValidFutureOrTodayDate } from '../utils/slots.js';

const router = Router();

const bookingInclude = {
  turf: {
    select: {
      id: true,
      name: true,
      sportType: true,
      city: true,
      address: true,
      pricePerHour: true,
      imageUrl: true,
      ownerId: true,
    },
  },
  player: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
    },
  },
  payment: true,
};

// POST /api/bookings — Create a new booking with server-side NO DOUBLE BOOKING rule
router.post('/', verifyToken, validateBody(createBookingSchema), async (req, res, next) => {
  try {
    const { turfId, bookingDate, timeSlot, notes } = req.body;

    if (!isValidFutureOrTodayDate(bookingDate)) {
      return res.status(400).json({
        success: false,
        message: 'Booking date must be today or a future date.',
      });
    }

    const turf = await prisma.turf.findUnique({ where: { id: turfId } });
    if (!turf || !turf.isActive) {
      return res.status(404).json({
        success: false,
        message: 'This turf is unavailable or does not exist.',
      });
    }

    const validSlots = generateHourlySlots(turf.openTime, turf.closeTime);
    if (!validSlots.includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message: 'Selected time slot is outside this turf operating hours.',
      });
    }

    // Server-side business rule enforced inside a Prisma transaction:
    // Prevent double booking on the same turf + date + hourly time slot
    const booking = await prisma.$transaction(async (tx) => {
      const conflict = await tx.booking.findFirst({
        where: {
          turfId,
          bookingDate,
          timeSlot,
          status: {
            in: ['PENDING', 'PAID', 'APPROVED', 'COMPLETED'],
          },
        },
      });

      if (conflict) {
        const err = new Error(
          'This time slot is already booked. Please choose another available slot.'
        );
        err.statusCode = 409;
        throw err;
      }

      return tx.booking.create({
        data: {
          turfId,
          playerId: req.user.id,
          bookingDate,
          timeSlot,
          totalAmount: turf.pricePerHour,
          notes: notes || null,
          status: 'PENDING',
          payment: {
            create: {
              userId: req.user.id,
              amount: turf.pricePerHour,
              currency: 'usd',
              status: 'UNPAID',
            },
          },
        },
        include: bookingInclude,
      });
    });

    res.status(201).json({
      success: true,
      message: 'Booking reserved. Proceed to online payment to confirm.',
      data: booking,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/bookings/my — Player's own bookings with payment status
router.get('/my', verifyToken, async (req, res, next) => {
  try {
    const status = (req.query.status || '').toString().toUpperCase();
    const where = { playerId: req.user.id };
    if (['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      where.status = status;
    }

    const bookings = await prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: bookingInclude,
    });

    res.json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/bookings/owner — Bookings on turfs owned by the logged-in OWNER
router.get('/owner', verifyToken, verifyOwner, async (req, res, next) => {
  try {
    const status = (req.query.status || '').toString().toUpperCase();
    const where =
      req.user.role === 'ADMIN'
        ? {}
        : {
            turf: {
              ownerId: req.user.id,
            },
          };

    if (['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      where.status = status;
    }

    const bookings = await prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: bookingInclude,
    });

    res.json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/bookings — All bookings (ADMIN only)
router.get('/', verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    const status = (req.query.status || '').toString().toUpperCase();
    const where = {};
    if (['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      where.status = status;
    }

    const bookings = await prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: bookingInclude,
    });

    res.json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/bookings/:id — Player updates notes on their own active booking
router.patch('/:id', verifyToken, validateBody(updateBookingSchema), async (req, res, next) => {
  try {
    const existing = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (existing.playerId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'You can only edit your own bookings.',
      });
    }

    if (['COMPLETED', 'CANCELLED'].includes(existing.status)) {
      return res.status(400).json({
        success: false,
        message: 'Completed or cancelled bookings cannot be modified.',
      });
    }

    const updated = await prisma.booking.update({
      where: { id: existing.id },
      data: { notes: req.body.notes },
      include: bookingInclude,
    });

    res.json({
      success: true,
      message: 'Booking notes updated.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/bookings/:id/status — Role-controlled status transitions
router.patch(
  '/:id/status',
  verifyToken,
  validateBody(updateBookingStatusSchema),
  async (req, res, next) => {
    try {
      const { status: nextStatus } = req.body;
      const booking = await prisma.booking.findUnique({
        where: { id: req.params.id },
        include: {
          turf: { select: { ownerId: true } },
          payment: true,
        },
      });

      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking not found.' });
      }

      const isBookingPlayer = booking.playerId === req.user.id;
      const isTurfOwner = booking.turf.ownerId === req.user.id;
      const isAdmin = req.user.role === 'ADMIN';

      if (nextStatus === 'PAID') {
        return res.status(400).json({
          success: false,
          message: 'PAID status can only be set after server-side Stripe payment verification.',
        });
      }

      if (req.user.role === 'PLAYER') {
        if (!isBookingPlayer) {
          return res.status(403).json({
            success: false,
            message: 'You can only update your own bookings.',
          });
        }
        if (nextStatus !== 'CANCELLED' || booking.status !== 'PENDING') {
          return res.status(403).json({
            success: false,
            message: 'Players can only cancel unpaid PENDING bookings.',
          });
        }
      } else if (req.user.role === 'OWNER') {
        if (!isTurfOwner) {
          return res.status(403).json({
            success: false,
            message: 'You can only manage bookings for your own turfs.',
          });
        }

        const validOwnerTransitions = {
          PENDING: ['CANCELLED'],
          PAID: ['APPROVED', 'CANCELLED'],
          APPROVED: ['COMPLETED', 'CANCELLED'],
        };

        const allowed = validOwnerTransitions[booking.status] || [];
        if (!allowed.includes(nextStatus)) {
          return res.status(400).json({
            success: false,
            message: `Cannot transition booking from ${booking.status} to ${nextStatus}.`,
          });
        }
      } else if (isAdmin) {
        if (nextStatus === 'APPROVED' && booking.status !== 'PAID') {
          return res.status(400).json({
            success: false,
            message: 'Only PAID bookings can be approved.',
          });
        }
        if (nextStatus === 'COMPLETED' && booking.status !== 'APPROVED') {
          return res.status(400).json({
            success: false,
            message: 'Only APPROVED bookings can be marked as completed.',
          });
        }
      }

      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: { status: nextStatus },
        include: bookingInclude,
      });

      res.json({
        success: true,
        message: `Booking marked as ${nextStatus}.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/bookings/:id — Delete booking (ownership enforced)
router.delete('/:id', verifyToken, async (req, res, next) => {
  try {
    const existing = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    const isOwnerOfBooking = existing.playerId === req.user.id;
    const isAdmin = req.user.role === 'ADMIN';

    if (!isOwnerOfBooking && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own bookings.',
      });
    }

    if (!isAdmin && !['PENDING', 'CANCELLED'].includes(existing.status)) {
      return res.status(400).json({
        success: false,
        message: 'Paid, approved, or completed bookings cannot be deleted.',
      });
    }

    await prisma.booking.delete({ where: { id: existing.id } });

    res.json({
      success: true,
      message: 'Booking deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
});

export default router;
