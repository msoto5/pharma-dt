import { Request, Response, NextFunction } from 'express';
import { Role } from '../types';

/**
 * RBAC middleware factory.
 * Returns middleware that allows only the specified roles to proceed.
 */
export function authorize(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Forbidden: insufficient permissions', // M1 — no policy details leaked
      });
      return;
    }

    next();
  };
}
