import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { verifyAdmin, verifyToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { toggleUserBlockSchema, updateUserRoleSchema } from '../validators/schemas.js';

const router = Router();

// Every admin route requires a valid JWT AND ADMIN role
router.use(verifyToken, verifyAdmin);

// GET /api/admin/users — List all users with search & role filter
router.get('/users', async (req, res, next) => {
  try {
    const search = (req.query.search || '').toString().trim();
    const role = (req.query.role || '').toString().toUpperCase();

    const where = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (['PLAYER', 'OWNER', 'ADMIN'].includes(role)) {
      where.role = role;
    }

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true,
        phone: true,
        role: true,
        isBlocked: true,
        authProvider: true,
        createdAt: true,
        _count: {
          select: {
            turfs: true,
            bookings: true,
          },
        },
      },
    });

    res.json({
      success: true,
      data: users,
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/admin/users/:id/role — Change a user's role
router.patch(
  '/users/:id/role',
  validateBody(updateUserRoleSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { role } = req.body;

      if (id === req.user.id) {
        return res.status(400).json({
          success: false,
          message: 'You cannot change your own admin role.',
        });
      }

      const updated = await prisma.user.update({
        where: { id },
        data: { role },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isBlocked: true,
        },
      });

      res.json({
        success: true,
        message: `User role updated to ${role}.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/admin/users/:id/block — Block or unblock a user
router.patch(
  '/users/:id/block',
  validateBody(toggleUserBlockSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { isBlocked } = req.body;

      if (id === req.user.id) {
        return res.status(400).json({
          success: false,
          message: 'You cannot block your own admin account.',
        });
      }

      const updated = await prisma.user.update({
        where: { id },
        data: { isBlocked },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isBlocked: true,
        },
      });

      res.json({
        success: true,
        message: isBlocked ? 'User has been blocked.' : 'User has been unblocked.',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
