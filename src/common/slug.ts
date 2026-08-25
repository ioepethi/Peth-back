import slugify from "slugify";

// Generate a URL-friendly slug from a string.
export function toSlug(text: string): string {
  return slugify(text, {
    lower: true,
    strict: true,
    trim: true,
  });
}

// Generate a unique slug by appending a numeric suffix if needed.
export async function uniqueSlug(
  base: string,
  exists: (slug: string) => Promise<boolean>
): Promise<string> {
  const slug = toSlug(base) || "untitled";
  if (!(await exists(slug))) return slug;

  let i = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const candidate = `${slug}-${i}`;
    if (!(await exists(candidate))) return candidate;
    i++;
  }
}
