import { z } from 'zod';

export const SPORT_TYPES = ['FOOTBALL', 'CRICKET', 'BADMINTON', 'TENNIS', 'BASKETBALL'];
export const BOOKING_STATUSES = ['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED'];
export const ROLES = ['PLAYER', 'OWNER', 'ADMIN'];

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(72, 'Password is too long'),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  role: z.enum(['PLAYER', 'OWNER']).default('PLAYER'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(10, 'Firebase ID token is required'),
  role: z.enum(['PLAYER', 'OWNER']).optional(),
});

export const createTurfSchema = z.object({
  name: z.string().trim().min(3, 'Turf name must be at least 3 characters').max(100),
  description: z.string().trim().min(15, 'Description must be at least 15 characters').max(1500),
  sportType: z.enum(SPORT_TYPES, {
    errorMap: () => ({ message: 'Please select a valid sport type' }),
  }),
  city: z.string().trim().min(2, 'City is required').max(60),
  address: z.string().trim().min(5, 'Address must be at least 5 characters').max(200),
  pricePerHour: z.coerce
    .number()
    .int('Price must be a whole number')
    .min(5, 'Price must be at least $5/hour')
    .max(1000, 'Price cannot exceed $1000/hour'),
  imageUrl: z.string().trim().url('Please provide a valid image URL'),
  amenities: z
    .array(z.string().trim().min(1).max(40))
    .min(1, 'Select or add at least one amenity')
    .max(12),
  openTime: z
    .string()
    .regex(/^\d{2}:00$/, 'Open time must be in HH:00 format')
    .default('06:00'),
  closeTime: z
    .string()
    .regex(/^\d{2}:00$/, 'Close time must be in HH:00 format')
    .default('23:00'),
  isActive: z.boolean().optional().default(true),
});

export const updateTurfSchema = createTurfSchema.partial();

export const createBookingSchema = z.object({
  turfId: z.string().min(1, 'Turf ID is required'),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Booking date must be YYYY-MM-DD'),
  timeSlot: z
    .string()
    .regex(/^\d{2}:00-\d{2}:00$/, 'Time slot must be in HH:00-HH:00 format'),
  notes: z.string().trim().max(300, 'Notes cannot exceed 300 characters').optional().or(z.literal('')),
});

export const updateBookingSchema = z.object({
  notes: z.string().trim().max(300, 'Notes cannot exceed 300 characters'),
});

export const updateBookingStatusSchema = z.object({
  status: z.enum(BOOKING_STATUSES),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(ROLES),
});

export const toggleUserBlockSchema = z.object({
  isBlocked: z.boolean(),
});

export const createCheckoutSessionSchema = z.object({
  bookingId: z.string().min(1, 'Booking ID is required'),
});

export const verifyPaymentSessionSchema = z.object({
  sessionId: z.string().min(5, 'Stripe session ID is required'),
});
