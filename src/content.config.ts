import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/blog' }),
  schema: ({ image }) => z.object({
    title: z.string(),
    /** One or two sentences: why a curious reader should care */
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    /** Short label shown above the title, e.g. "Release notes · v0.7" */
    kicker: z.string().optional(),
    cover: image().optional(),
    coverAlt: z.string().optional(),
    /** Three to five bullets for readers in a hurry */
    takeaways: z.array(z.string()).optional(),
    draft: z.boolean().default(false),
  }),
});

const history = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/history' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
  }),
});

export const collections = { blog, history };
