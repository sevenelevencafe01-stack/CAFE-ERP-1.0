import type { NextFunction, Request, Response } from 'express';
import { eq, inArray } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import {
  auditLogs,
  permissions,
  rolePermissions,
  roles,
  stores,
  userRoles,
  users,
} from '../db/schema.ts';
import { runIdempotentSeed } from '../db/seed.ts';

export interface AuthUserContext {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  storeId: number;
  roles: string[];
  permissions: string[];
}

export interface AuthRequest extends Request {
  authUser?: AuthUserContext;
}

let seedEnsuredPromise: Promise<number> | null = null;

export async function ensureSeededStoreId(): Promise<number> {
  if (!seedEnsuredPromise) {
    seedEnsuredPromise = (async () => {
      const existing = await db.select().from(stores).where(eq(stores.code, 'SEVEN-ELEVEN-BANER'));
      if (existing.length > 0) return existing[0].id;
      const summary = await runIdempotentSeed();
      return summary.storeId;
    })().catch((err) => {
      seedEnsuredPromise = null;
      throw err;
    });
  }
  return seedEnsuredPromise;
}

const OWNER_BOOTSTRAP_EMAIL = 'navgenaiconsultancy@gmail.com';

// Lightweight sliding-window rate limiter for sensitive endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || `${decoded.uid}@user.local`).toLowerCase();
    const displayName = decoded.name || email.split('@')[0];
    const storeId = await ensureSeededStoreId();

    const [userRow] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        displayName,
        isActive: true,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    if (!userRow.isActive) {
      res.status(403).json({ error: 'This staff account has been deactivated.' });
      return;
    }

    // Load assigned roles
    let assignedUserRoles = await db
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, userRow.id));

    // Bootstrap first Owner / Super Admin automatically if none exists yet or matching owner email
    if (assignedUserRoles.length === 0) {
      const [ownerRole] = await db.select().from(roles).where(eq(roles.code, 'owner_super_admin'));
      if (ownerRole) {
        const existingOwners = await db
          .select()
          .from(userRoles)
          .where(eq(userRoles.roleId, ownerRole.id));
        if (existingOwners.length === 0 || email === OWNER_BOOTSTRAP_EMAIL) {
          await db
            .insert(userRoles)
            .values({ userId: userRow.id, roleId: ownerRole.id, storeId })
            .onConflictDoNothing();
          assignedUserRoles = [{ roleId: ownerRole.id }];
        }
      }
    }

    const roleIds = assignedUserRoles.map((r) => r.roleId);
    let roleCodes: string[] = [];
    let permCodes: string[] = [];

    if (roleIds.length > 0) {
      const roleRows = await db.select().from(roles).where(inArray(roles.id, roleIds));
      roleCodes = roleRows.map((r) => r.code);

      const rpRows = await db
        .select({ permissionId: rolePermissions.permissionId })
        .from(rolePermissions)
        .where(inArray(rolePermissions.roleId, roleIds));
      const permIds = [...new Set(rpRows.map((rp) => rp.permissionId))];
      if (permIds.length > 0) {
        const permRows = await db.select().from(permissions).where(inArray(permissions.id, permIds));
        permCodes = permRows.map((p) => p.code);
      }
    }

    req.authUser = {
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      displayName: userRow.displayName,
      storeId,
      roles: roleCodes,
      permissions: permCodes,
    };

    next();
  } catch (err) {
    console.error('Auth verification failed:', err);
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

export function requirePermission(permCode: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.roles.includes('owner_super_admin') || user.permissions.includes(permCode)) {
      next();
      return;
    }
    res.status(403).json({ error: `Permission denied: requires ${permCode}.` });
  };
}

export function requireAnyPermission(permCodes: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (
      user.roles.includes('owner_super_admin') ||
      permCodes.some((code) => user.permissions.includes(code))
    ) {
      next();
      return;
    }
    res.status(403).json({ error: 'You do not have permission to perform this action.' });
  };
}

export async function writeAuditLog(params: {
  storeId: number;
  actorUserId?: number | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  beforeJson?: unknown;
  afterJson?: unknown;
  ipAddress?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      storeId: params.storeId,
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      beforeJson: params.beforeJson ?? null,
      afterJson: params.afterJson ?? null,
      ipAddress: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}
