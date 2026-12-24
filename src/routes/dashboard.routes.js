import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { verifyToken } from '../middleware/auth.js';

const router = Router();

// GET /api/dashboard/stats — Role-specific real database statistics & chart data
router.get('/stats', verifyToken, async (req, res, next) => {
  try {
    const { id, role } = req.user;

    if (role === 'ADMIN') {
      const [
        totalUsers,
        totalPlayers,
        totalOwners,
        blockedUsers,
        totalTurfs,
        bookings,
        paidPayments,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: 'PLAYER' } }),
        prisma.user.count({ where: { role: 'OWNER' } }),
        prisma.user.count({ where: { isBlocked: true } }),
        prisma.turf.count(),
        prisma.booking.findMany({
          select: {
            status: true,
            totalAmount: true,
            turf: { select: { sportType: true } },
          },
        }),
        prisma.payment.findMany({
          where: { status: 'PAID' },
          select: { amount: true },
        }),
      ]);

      const totalRevenue = paidPayments.reduce((sum, p) => sum + p.amount, 0);

      const statusCounts = ['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'].map(
        (status) => ({
          name: status,
          count: bookings.filter((b) => b.status === status).length,
        })
      );

      const sportMap = {};
      for (const b of bookings) {
        if (b.status === 'CANCELLED' || b.status === 'PENDING') continue;
        const sport = b.turf.sportType;
        sportMap[sport] = (sportMap[sport] || 0) + b.totalAmount;
      }
      const revenueBySport = Object.entries(sportMap).map(([name, revenue]) => ({
        name,
        revenue,
      }));

      return res.json({
        success: true,
        data: {
          role: 'ADMIN',
          totalUsers,
          totalPlayers,
          totalOwners,
          blockedUsers,
          totalTurfs,
          totalBookings: bookings.length,
          paidPaymentsCount: paidPayments.length,
          totalRevenue,
          statusBreakdown: statusCounts,
          revenueBySport,
        },
      });
    }

    if (role === 'OWNER') {
      const [turfs, bookings] = await Promise.all([
        prisma.turf.findMany({
          where: { ownerId: id },
          select: { id: true, name: true, isActive: true },
        }),
        prisma.booking.findMany({
          where: { turf: { ownerId: id } },
          include: {
            turf: { select: { id: true, name: true } },
            payment: { select: { status: true, amount: true } },
          },
        }),
      ]);

      const totalRevenue = bookings
        .filter((b) => b.payment?.status === 'PAID')
        .reduce((sum, b) => sum + b.totalAmount, 0);

      const pendingApprovals = bookings.filter((b) => b.status === 'PAID').length;
      const approvedCount = bookings.filter((b) => b.status === 'APPROVED').length;
      const completedCount = bookings.filter((b) => b.status === 'COMPLETED').length;

      const revenueByTurf = turfs.map((t) => {
        const turfBookings = bookings.filter((b) => b.turfId === t.id);
        const revenue = turfBookings
          .filter((b) => b.payment?.status === 'PAID')
          .reduce((sum, b) => sum + b.totalAmount, 0);
        return {
          name: t.name.length > 18 ? `${t.name.slice(0, 18)}...` : t.name,
          bookings: turfBookings.length,
          revenue,
        };
      });

      const statusBreakdown = ['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'].map(
        (status) => ({
          name: status,
          count: bookings.filter((b) => b.status === status).length,
        })
      );

      return res.json({
        success: true,
        data: {
          role: 'OWNER',
          totalTurfs: turfs.length,
          activeTurfs: turfs.filter((t) => t.isActive).length,
          totalBookings: bookings.length,
          pendingApprovals,
          approvedCount,
          completedCount,
          totalRevenue,
          revenueByTurf,
          statusBreakdown,
        },
      });
    }

    // PLAYER stats
    const bookings = await prisma.booking.findMany({
      where: { playerId: id },
      include: {
        payment: { select: { status: true, amount: true } },
      },
    });

    const totalSpent = bookings
      .filter((b) => b.payment?.status === 'PAID')
      .reduce((sum, b) => sum + b.totalAmount, 0);

    const statusBreakdown = ['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'].map(
      (status) => ({
        name: status,
        count: bookings.filter((b) => b.status === status).length,
      })
    );

    return res.json({
      success: true,
      data: {
        role: 'PLAYER',
        totalBookings: bookings.length,
        pendingPayment: bookings.filter((b) => b.status === 'PENDING').length,
        upcomingConfirmed: bookings.filter((b) => ['PAID', 'APPROVED'].includes(b.status)).length,
        completedGames: bookings.filter((b) => b.status === 'COMPLETED').length,
        totalSpent,
        statusBreakdown,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
