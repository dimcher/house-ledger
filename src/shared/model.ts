import { z } from 'zod';

export const ENTRY_TYPES = ['expense', 'income', 'refund'] as const;
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
export const MAX_RECEIPT_BYTES = 15 * 1024 * 1024;
export const LIST_LIMIT = 500;

export const idSchema = z.uuid();

export const entryInputSchema = z.object({
  type: z.enum(ENTRY_TYPES),
  amountCents: z.int().positive().nullable(),
  entryDate: z.iso.date(),
  vendor: z.string().trim().max(200),
  description: z.string().trim().max(2000),
  categoryId: idSchema.nullable(),
  buildingId: idSchema.nullable(),
});

export const nameSchema = z.object({ name: z.string().trim().min(1).max(80) });

export const entryFilterSchema = z.object({
  building: idSchema.optional(),
  category: idSchema.optional(),
  year: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  q: z.string().trim().max(100).optional(),
  view: z.enum(['active', 'inbox', 'trash']).default('active'),
});

export type EntryType = (typeof ENTRY_TYPES)[number];
export type EntryInput = z.infer<typeof entryInputSchema>;
export type EntryFilter = z.infer<typeof entryFilterSchema>;
export type EntryView = EntryFilter['view'];

export type NamedItem = { id: string; name: string };
export type Lists = { buildings: NamedItem[]; categories: NamedItem[] };
export type Receipt = { id: string; filename: string; contentType: string };
export type Entry = EntryInput & { id: string; receipts: Receipt[] };
export type Totals = Record<EntryType, number>;
export type EntryPage = { entries: Entry[]; totals: Totals; count: number };
export type ReceiptDetails = Pick<EntryInput, 'amountCents' | 'vendor' | 'description'> & { entryDate: string | null };
export type Features = { readReceipts: boolean };
export type SaveResult = { possibleDuplicates: number };
