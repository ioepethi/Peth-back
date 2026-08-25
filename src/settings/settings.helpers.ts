import { prisma } from "../database/prisma.js";

/** Get-or-create the singleton Settings row. */
export async function getOrCreateSettings() {
  let settings = await prisma.settings.findFirst();
  if (!settings) {
    settings = await prisma.settings.create({ data: {} });
  }
  return settings;
}

/** Public-facing shape — excludes internal id/timestamps. */
export function buildPublicSettings(settings: Awaited<ReturnType<typeof getOrCreateSettings>>) {
  return {
    siteTitle: settings.siteTitle,
    siteDescription: settings.siteDescription,
    logo: settings.logo,
    favicon: settings.favicon,
    defaultSeoTitle: settings.defaultSeoTitle,
    defaultSeoDescription: settings.defaultSeoDescription,
    defaultSeoImage: settings.defaultSeoImage,
    footerText: settings.footerText,
    contactEmail: settings.contactEmail,
    contactPhone: settings.contactPhone,
    contactLocation: settings.contactLocation,
    availabilityText: settings.availabilityText,
    copyrightText: settings.copyrightText,
    googleAnalyticsId: settings.googleAnalyticsId,
    socialSharingImage: settings.socialSharingImage,
  };
}
