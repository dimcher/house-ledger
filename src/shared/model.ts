import { z } from 'zod';

export const ENTRY_TYPES = ['expense', 'income', 'refund'] as const;
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
export const MAX_RECEIPT_BYTES = 15 * 1024 * 1024;
export const LIST_LIMIT = 500;
export const MAX_LABELS = 40;
export const BUILDING_LIST_ID = '00000000-0000-4000-8000-000000000001';
export const CATEGORY_LIST_ID = '00000000-0000-4000-8000-000000000002';
export const SUBCATEGORY_LIST_ID = '00000000-0000-4000-8000-000000000003';
export const TAGS_LIST_ID = '00000000-0000-4000-8000-000000000005';
export const REPORT_COLUMNS = {
  beforeLists: ['Date', 'Type', 'Amount'],
  afterLists: ['Vendor', 'Description', 'Receipt files'],
};
const TAKEN_NAMES = [...REPORT_COLUMNS.beforeLists, ...REPORT_COLUMNS.afterLists, 'Year', 'Search'].map((name) =>
  name.toLowerCase(),
);

export const idSchema = z.uuid();

const labelsSchema = z
  .record(idSchema, z.array(idSchema).max(MAX_LABELS))
  .refine((labels) => Object.keys(labels).length <= MAX_LABELS, 'Too many labels');

export const entryInputSchema = z.object({
  type: z.enum(ENTRY_TYPES),
  amountCents: z.int().positive().nullable(),
  entryDate: z.iso.date(),
  vendor: z.string().trim().max(200),
  description: z.string().trim().max(2000),
  labels: labelsSchema,
});

const namedSchema = z.object({ name: z.string().trim().min(1).max(80), isHidden: z.boolean().default(false) });
export const itemSchema = namedSchema.extend({ parentId: idSchema.nullable().default(null) });
export const listSchema = namedSchema
  .extend({ allowsMany: z.boolean().default(false), parentListId: idSchema.nullable().default(null) })
  .refine(({ name }) => !TAKEN_NAMES.includes(name.toLowerCase()), {
    error: 'The app already uses this name. Pick another one',
  })
  .refine((list) => !(list.allowsMany && list.parentListId), 'A list under another list takes one choice');
export const listOrderSchema = z.object({ ids: z.array(idSchema).max(200) });

export const entryFilterSchema = z.object({
  labels: z
    .string()
    .default('')
    .transform((text) => text.split(',').filter(Boolean))
    .pipe(z.array(idSchema).max(MAX_LABELS)),
  year: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  q: z.string().trim().max(100).optional(),
  view: z.enum(['active', 'inbox', 'trash']).default('active'),
  cursor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}\|\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    .optional(),
});

export type EntryType = (typeof ENTRY_TYPES)[number];
export type EntryInput = Omit<z.infer<typeof entryInputSchema>, 'labels'> & { labels: Labels };
export type EntryFilter = z.infer<typeof entryFilterSchema>;
export type EntryView = EntryFilter['view'];

export type NamedItem = { id: string; name: string };
export type Hideable = NamedItem & { isHidden: boolean };
/** An item with a parent is offered only under that item of the parent list. Without one it is offered under all. The parent never changes. */
export type ListItem = Hideable & { parentId: string | null };
/** `allowsMany` and `parentListId` are set when the list is made and never change. */
export type ListSettings = Hideable & { allowsMany: boolean; parentListId: string | null };
export type List = ListSettings & { items: ListItem[] };
export type Lists = List[];
/** The chosen items of each list. When saving, an empty list is cleared and a list that is left out stays as it was. */
export type Labels = Partial<Record<string, string[]>>;
export type Receipt = { id: string; filename: string; contentType: string };
export type Entry = EntryInput & { id: string; createdAt: string; receipts: Receipt[] };
export type Totals = Record<EntryType, number>;
export type EntryPage = { entries: Entry[]; totals: Totals; count: number; nextCursor: string | null };
export type ReceiptDetails = Pick<EntryInput, 'amountCents' | 'vendor' | 'description'> & { entryDate: string | null };
export type Features = { readReceipts: boolean };
export type SaveResult = { possibleDuplicates: number };
