import { accessFilter, recommendations } from '../commerce/catalog.js';
import { z } from 'zod';
import { Book } from '../models.js';
import { findBooks } from '../services.js';
const searchSchema = z
  .object({
    query: z.string().max(200).optional(),
    genre: z.string().max(50).optional(),
    maxPrice: z.number().min(0).max(1000).optional(),
    limit: z.number().int().min(1).max(4).optional(),
  })
  .strict();
export const toolDefinitions = [
  {
    type: 'function',
    function: {
      name: 'search_catalog',
      description:
        'Search real store inventory. Prices are USD. Use filters for the reader’s budget and genre.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          genre: {
            type: 'string',
            enum: [
              'Fiction',
              'Mystery',
              'Fantasy',
              'Philosophy',
              'Nature',
              'Poetry',
              'Adventure',
              'Science fiction',
              'Essays',
            ],
          },
          maxPrice: { type: 'number' },
          limit: { type: 'integer', minimum: 1, maximum: 4 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_book_details',
      description: 'Read the current price, description and availability of one book.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compare_books',
      description: 'Compare 2 to 4 catalog books using their IDs.',
      parameters: {
        type: 'object',
        properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 } },
        required: ['ids'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'shipping_policy',
      description: 'Read the demo store shipping and payment policy.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
];
toolDefinitions.push({
  type: 'function',
  function: {
    name: 'get_reading_recommendations',
    description:
      'Read recommendations based on the signed-in reader’s paid purchase genres. Never exposes orders or personal data. Popularity fallback for guests.',
    parameters: {
      type: 'object',
      properties: { limit: { type: 'integer', minimum: 1, maximum: 4 } },
      additionalProperties: false,
    },
  },
});
export async function executeTool(name, args, context = {}) {
  if (name === 'get_reading_recommendations') {
    const { limit } = z
      .object({ limit: z.number().int().min(1).max(4).optional() })
      .strict()
      .parse(args);
    return recommendations(context.member, limit || 4);
  }
  if (name === 'search_catalog') {
    const p = searchSchema.parse(args);
    return {
      books: await findBooks({
        q: p.query,
        genre: p.genre,
        maxPrice: p.maxPrice,
        limit: p.limit || 4,
        sort: 'rating',
        member: context.member,
      }),
    };
  }
  if (name === 'get_book_details') {
    const { id } = z
      .object({ id: z.string().max(100) })
      .strict()
      .parse(args);
    return { books: await Book.find({ _id: id, ...(await accessFilter(context.member)) }).lean() };
  }
  if (name === 'compare_books') {
    const { ids } = z
      .object({ ids: z.array(z.string().max(100)).min(2).max(4) })
      .strict()
      .parse(args);
    return {
      books: await Book.find({ _id: { $in: ids }, ...(await accessFilter(context.member)) }).lean(),
    };
  }
  if (name === 'shipping_policy') {
    z.object({}).strict().parse(args);
    return {
      policy:
        'Demo store only. All prices in USD. Shipping is $3.99, free on book subtotals of $35 or more. Estimated delivery 3–5 business days is illustrative. No payments are collected, no books are shipped. Checkout requires explicit confirmation in the book bag.',
    };
  }
  throw new Error('Tool is not allowed.');
}
