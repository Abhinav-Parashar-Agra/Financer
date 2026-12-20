import type { Prisma } from '../generated/prisma/client.js';

/**
 * Any Prisma database handle: the root client or an interactive transaction
 * client. Repository functions accept this so services can compose them inside
 * `prisma.$transaction(...)`.
 */
export type Db = Prisma.TransactionClient;
