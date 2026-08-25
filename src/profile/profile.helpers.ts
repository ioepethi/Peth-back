import { prisma } from "../database/prisma.js";

export const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Work", href: "#work" },
  { label: "UI-UX", href: "#ui-ux" },
  { label: "Contact", href: "#contact" },
];

/** Get-or-create the singleton Profile row. */
export async function getOrCreateProfile() {
  let profile = await prisma.profile.findFirst();
  if (!profile) {
    profile = await prisma.profile.create({ data: {} });
  }
  return profile;
}

/** Resolve a Media URL by media id, returning fallback if missing. */
export async function resolveMediaUrl(
  mediaId: string | null | undefined,
  fallback = "#"
): Promise<string> {
  if (!mediaId) return fallback;
  const media = await prisma.media.findUnique({ where: { id: mediaId }, select: { url: true } });
  return media?.url ?? fallback;
}
