import type { Prisma, User } from '../generated/prisma/client.js';
import type { Db } from './types.js';

export async function findUserById(db: Db, id: string): Promise<User | null> {
  return db.user.findUnique({ where: { id } });
}

export async function findUserByEmail(db: Db, email: string): Promise<User | null> {
  return db.user.findUnique({ where: { email } });
}

export async function findLocalOwner(db: Db): Promise<User | null> {
  return db.user.findFirst({ where: { isLocalOwner: true } });
}

export async function findOldestUser(db: Db): Promise<User | null> {
  return db.user.findFirst({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
}

export interface CreateUserData {
  email: string;
  fullName: string;
  isLocalOwner?: boolean;
  college?: string | null;
  course?: string | null;
  currency?: string;
  timezone?: string;
}

export async function createUser(db: Db, data: CreateUserData): Promise<User> {
  return db.user.create({
    data: {
      email: data.email,
      fullName: data.fullName,
      isLocalOwner: data.isLocalOwner ?? false,
      college: data.college ?? null,
      course: data.course ?? null,
      currency: data.currency ?? 'INR',
      timezone: data.timezone ?? 'Asia/Kolkata',
    },
  });
}

export async function updateUser(
  db: Db,
  id: string,
  data: Prisma.UserUpdateInput,
): Promise<User> {
  return db.user.update({ where: { id }, data });
}
