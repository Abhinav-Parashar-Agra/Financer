import type { Prisma, User } from '../generated/prisma/client.js';
import type { Db } from './types.js';

export async function findUserById(db: Db, id: string): Promise<User | null> {
  return db.user.findUnique({ where: { id } });
}

export async function findUserByEmail(db: Db, email: string): Promise<User | null> {
  return db.user.findUnique({ where: { email } });
}

export async function findUserByGoogleSubject(db: Db, subject: string): Promise<User | null> {
  return db.user.findUnique({ where: { googleSubject: subject } });
}

export interface CreateUserData {
  email: string;
  fullName: string;
  googleSubject?: string | null;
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
      googleSubject: data.googleSubject ?? null,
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
