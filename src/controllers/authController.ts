import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config';
import { Participant } from '../models';
import { registerSchema, loginSchema } from '../validators/authSchemas';
import { JwtPayload, ParticipantStatus } from '../types';

const SALT_ROUNDS = 10;

// M7 — Pre-hashed dummy for constant-time comparison on missing users
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', SALT_ROUNDS);

const signOptions: SignOptions = {
  expiresIn: config.jwtExpiresIn as any,
  algorithm: 'HS256', // H3 — explicit algorithm
};

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { email, password, role, organizationName, licenseNumber } = parsed.data;

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // C4 — Auto-approve in dev/test, PENDING in production
    const status = config.autoApproveRegistration
      ? ParticipantStatus.APPROVED
      : ParticipantStatus.PENDING;

    try {
      await Participant.create({
        email,
        passwordHash,
        role,
        organizationName,
        licenseNumber,
        status,
      });
    } catch (err: any) {
      // M4 — Generic error: don't reveal whether email exists
      if (err.code === 11000) {
        res.status(409).json({ error: 'Registration failed' });
        return;
      }
      throw err;
    }

    // Fetch without passwordHash for response
    const participant = await Participant.findOne({ email });
    if (!participant) {
      res.status(500).json({ error: 'Internal server error' });
      return;
    }

    // C4 — If pending, don't issue a token
    if (status === ParticipantStatus.PENDING) {
      res.status(201).json({
        message: 'Registration submitted — awaiting admin approval',
        participant: {
          id: participant._id,
          email: participant.email,
          role: participant.role,
          organizationName: participant.organizationName,
          status: participant.status,
        },
      });
      return;
    }

    const payload: JwtPayload = {
      id: participant._id.toString(),
      role: participant.role,
      organizationName: participant.organizationName,
    };

    const token = jwt.sign(payload, config.jwtSecret, signOptions);

    res.status(201).json({
      message: 'Participant registered successfully',
      token,
      participant: {
        id: participant._id,
        email: participant.email,
        role: participant.role,
        organizationName: participant.organizationName,
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { email, password } = parsed.data;

    // H4 — Explicitly select passwordHash (select: false in model)
    const participant = await Participant.findOne({ email }).select('+passwordHash');

    // M7 — Constant-time: always run bcrypt.compare even if user not found
    const hashToCompare = participant ? participant.passwordHash : DUMMY_HASH;
    const isMatch = await bcrypt.compare(password, hashToCompare);

    if (!participant || !isMatch) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    // C4 — Reject non-approved users
    if (participant.status !== ParticipantStatus.APPROVED) {
      res.status(403).json({ error: 'Account not yet approved' });
      return;
    }

    const payload: JwtPayload = {
      id: participant._id.toString(),
      role: participant.role,
      organizationName: participant.organizationName,
    };

    const token = jwt.sign(payload, config.jwtSecret, signOptions);

    res.json({
      message: 'Login successful',
      token,
      participant: {
        id: participant._id,
        email: participant.email,
        role: participant.role,
        organizationName: participant.organizationName,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
