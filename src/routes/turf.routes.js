import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { verifyOwner, verifyToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createTurfSchema, SPORT_TYPES, updateTurfSchema } from '../validators/schemas.js';
import { generateHourlySlots } from '../utils/slots.js';

const router = Router();

// GET /api/turfs — Public listing with server-side search, filter, sort, pagination
router.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').toString().trim();
    const sportType = (req.query.sportType || '').toString().trim().toUpperCase();
    const city = (req.query.city || '').toString().trim();
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const sort = (req.query.sort || 'newest').toString();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(24, Math.max(1, parseInt(req.query.limit, 10) || 6));

    const where = {
      isActive: true,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (sportType && SPORT_TYPES.includes(sportType)) {
      where.sportType = sportType;
    }

    if (city && city.toLowerCase() !== 'all') {
      where.city = { equals: city, mode: 'insensitive' };
    }

    if (!Number.isNaN(minPrice) && minPrice !== undefined) {
      where.pricePerHour = { ...where.pricePerHour, gte: minPrice };
    }

    if (!Number.isNaN(maxPrice) && maxPrice !== undefined) {
      where.pricePerHour = { ...where.pricePerHour, lte: maxPrice };
    }

    let orderBy = { createdAt: 'desc' };
    if (sort === 'price_asc') orderBy = { pricePerHour: 'asc' };
    else if (sort === 'price_desc') orderBy = { pricePerHour: 'desc' };
    else if (sort === 'name_asc') orderBy = { name: 'asc' };

    const [turfs, total, cityRows] = await Promise.all([
      prisma.turf.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          owner: {
            select: { id: true, name: true, email: true },
          },
          _count: {
            select: { bookings: true },
          },
        },
      }),
      prisma.turf.count({ where }),
      prisma.turf.findMany({
        where: { isActive: true },
        select: { city: true },
        distinct: ['city'],
        orderBy: { city: 'asc' },
      }),
    ]);

    res.json({
      success: true,
      data: turfs,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      filters: {
        cities: cityRows.map((row) => row.city),
        sportTypes: SPORT_TYPES,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/turfs/my — Owner's own turfs (or all turfs for Admin)
router.get('/my', verifyToken, verifyOwner, async (req, res, next) => {
  try {
    const where = req.user.role === 'ADMIN' ? {} : { ownerId: req.user.id };

    const turfs = await prisma.turf.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        owner: {
          select: { id: true, name: true, email: true },
        },
        _count: {
          select: { bookings: true },
        },
      },
    });

    res.json({
      success: true,
      data: turfs,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/turfs/:id — Turf details + available/booked slots for a date
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const requestedDate =
      (req.query.date || '').toString().trim() || new Date().toISOString().slice(0, 10);

    const turf = await prisma.turf.findUnique({
      where: { id },
      include: {
        owner: {
          select: { id: true, name: true, email: true, phone: true },
        },
        _count: {
          select: { bookings: true },
        },
      },
    });

    if (!turf) {
      return res.status(404).json({
        success: false,
        message: 'Turf not found.',
      });
    }

    const activeBookings = await prisma.booking.findMany({
      where: {
        turfId: turf.id,
        bookingDate: requestedDate,
        status: {
          in: ['PENDING', 'PAID', 'APPROVED', 'COMPLETED'],
        },
      },
      select: {
        timeSlot: true,
        status: true,
      },
    });

    const allSlots = generateHourlySlots(turf.openTime, turf.closeTime);
    const bookedSlots = activeBookings.map((b) => b.timeSlot);

    res.json({
      success: true,
      data: {
        ...turf,
        date: requestedDate,
        allSlots,
        bookedSlots,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/turfs — Create a new turf (OWNER or ADMIN)
router.post('/', verifyToken, verifyOwner, validateBody(createTurfSchema), async (req, res, next) => {
  try {
    const { openTime, closeTime } = req.body;
    if (generateHourlySlots(openTime, closeTime).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Close time must be later than open time.',
      });
    }

    const turf = await prisma.turf.create({
      data: {
        ...req.body,
        ownerId: req.user.id,
      },
      include: {
        owner: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: 'Turf created successfully.',
      data: turf,
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/turfs/:id — Update turf (Owner can edit only their own turf; Admin can edit any)
router.patch(
  '/:id',
  verifyToken,
  verifyOwner,
  validateBody(updateTurfSchema),
  async (req, res, next) => {
    try {
      const existing = await prisma.turf.findUnique({ where: { id: req.params.id } });
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Turf not found.',
        });
      }

      if (existing.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'You can only edit turfs that you own.',
        });
      }

      const nextOpen = req.body.openTime || existing.openTime;
      const nextClose = req.body.closeTime || existing.closeTime;
      if (generateHourlySlots(nextOpen, nextClose).length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Close time must be later than open time.',
        });
      }

      const updated = await prisma.turf.update({
        where: { id: existing.id },
        data: req.body,
      });

      res.json({
        success: true,
        message: 'Turf updated successfully.',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/turfs/:id — Delete turf (Owner can delete only their own turf; Admin can delete any)
router.delete('/:id', verifyToken, verifyOwner, async (req, res, next) => {
  try {
    const existing = await prisma.turf.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Turf not found.',
      });
    }

    if (existing.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'You can only delete turfs that you own.',
      });
    }

    await prisma.turf.delete({ where: { id: existing.id } });

    res.json({
      success: true,
      message: 'Turf deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
});

export default router;
