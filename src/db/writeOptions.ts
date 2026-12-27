import type { ClientSession } from 'mongoose';

// Методи запису Mongoose приймають undefined для операцій поза транзакцією.
export function writeOptions(session: ClientSession | null) {
  return { session: session ?? undefined };
}
