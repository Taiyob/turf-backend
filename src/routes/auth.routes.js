import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { getFirebaseAuth } from '../config/firebase.js';
import { signAccessToken } from '../utils/jwt.js';
import { verifyToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { googleAuthSchema, loginSchema, registerSchema } from '../validators/schemas.js';

const router = Router();

function formatPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    phone: user.phone,
    role: user.role,
    isBlocked: user.isBlocked,
    authProvider: user.authProvider,
    createdAt: user.createdAt,
  };
}

// POST /api/auth/register
router.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password, phone, role } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        phone: phone || null,
        role: role || 'PLAYER',
        authProvider: 'EMAIL',
      },
    });

    const token = signAccessToken(user);

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        token,
        user: formatPublicUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/login
router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        success: false,
        message: 'This account uses Google Sign-In. Please continue with Google.',
      });
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been blocked by an administrator.',
      });
    }

    const token = signAccessToken(user);

    res.json({
      success: true,
      message: 'Logged in successfully.',
      data: {
        token,
        user: formatPublicUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/google — Verify Firebase Google ID token and issue our backend JWT
router.post('/google', validateBody(googleAuthSchema), async (req, res, next) => {
  try {
    const { idToken, role } = req.body;

    let decoded;
    try {
      const firebaseAuth = getFirebaseAuth();
      decoded = await firebaseAuth.verifyIdToken(idToken);
    } catch (err) {
      return res.status(401).json({
        success: false,
        message:
          err.statusCode === 500
            ? err.message
            : 'Invalid or expired Google sign-in token. Please try again.',
      });
    }

    if (!decoded.email) {
      return res.status(400).json({
        success: false,
        message: 'Google account did not provide an email address.',
      });
    }

    const email = decoded.email.toLowerCase();
    let user = await prisma.user.findUnique({ where: { email } });

    if (user) {
      if (user.isBlocked) {
        return res.status(403).json({
          success: false,
          message: 'Your account has been blocked by an administrator.',
        });
      }

      if (!user.avatar && decoded.picture) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { avatar: decoded.picture },
        });
      }
    } else {
      user = await prisma.user.create({
        data: {
          name: decoded.name || email.split('@')[0],
          email,
          avatar: decoded.picture || null,
          role: role || 'PLAYER',
          authProvider: 'GOOGLE',
        },
      });
    }

    const token = signAccessToken(user);

    res.json({
      success: true,
      message: 'Signed in with Google successfully.',
      data: {
        token,
        user: formatPublicUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/auth/me — Get fresh profile for authenticated user
router.get('/me', verifyToken, (req, res) => {
  res.json({
    success: true,
    data: {
      user: req.user,
    },
  });
});

export default router;
