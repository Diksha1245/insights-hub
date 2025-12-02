import { Request, Response, NextFunction } from 'express';
import { prisma } from '../index';

export interface AuthenticatedRequest extends Request {
  tenantId: string;
  user?: {
    email: string;
    role: string;
  };
}

export const tenantMiddleware = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    // Get tenant ID from headers or authentication
    const tenantId = req.headers['x-tenant-id'] as string;

    if (!tenantId) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Tenant ID required. Please provide x-tenant-id header.',
      });
    }

    // Verify tenant exists and is active
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, isActive: true, shopUrl: true },
    });

    if (!tenant) {
      return res.status(404).json({
        error: 'Tenant not found',
        message: `Tenant ${tenantId} does not exist.`,
      });
    }

    if (!tenant.isActive) {
      return res.status(403).json({
        error: 'Tenant inactive',
        message: `Tenant ${tenantId} is no longer active.`,
      });
    }

    // Attach tenant ID to request
    req.tenantId = tenantId;

    // Optional: Set Prisma context for Row-Level Security
    // This would be done via Prisma middleware in production
    // await prisma.$executeRaw`SET app.current_tenant_id = '${tenantId}'`;

    next();
  } catch (error) {
    console.error('Tenant middleware error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to validate tenant.',
    });
  }
};

// ============================================================================
// backend/src/middleware/authMiddleware.ts
// Basic JWT/token validation middleware

import jwt from 'jsonwebtoken';

export interface AuthPayload {
  email: string;
  role: string;
  tenantId: string;
}

export const authMiddleware = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'No authentication token provided.',
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'your-secret-key'
    ) as AuthPayload;

    req.user = {
      email: decoded.email,
      role: decoded.role,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      error: 'Invalid token',
      message: 'Authentication token is invalid or expired.',
    });
  }
};

// ============================================================================
// backend/src/middleware/errorHandler.ts
// Global error handling middleware

import { Request, Response, NextFunction } from 'express';

export interface CustomError extends Error {
  status?: number;
  code?: string;
}

export const errorHandler = (
  error: CustomError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const status = error.status || 500;
  const message = error.message || 'Internal server error';

  console.error(`[Error ${status}] ${message}`, error);

  res.status(status).json({
    error: error.name || 'Error',
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
  });
};

// ============================================================================
// Helper: Throw custom errors
// ============================================================================

export class AppError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number = 500, code: string = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }
}

// Usage examples:
// throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');
// throw new AppError('Invalid request', 400, 'INVALID_REQUEST');
// throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');