import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";

const prisma = new PrismaClient();

// ── Seed data — all placeholder content, no real personal info ──

async function main() {
  console.log("🌱 Seeding database...\n");

  // ── Admin user ──
  const adminEmail = "admin@peth-portfolio.local";
  const existingUser = await prisma.user.findFirst({ where: { email: adminEmail } });
  if (!existingUser) {
    const passwordHash = await argon2.hash("ChangeMe123!");
    await prisma.user.create({
      data: {
        name: "Portfolio Admin",
        email: adminEmail,
        passwordHash,
        role: "ADMIN",
        isActive: true,
      },
    });
    console.log("  ✓ Created admin user (email: admin@peth-portfolio.local, password: ChangeMe123!)");
  } else {
    console.log("  ✓ Admin user already exists");
  }

  // ── Profile (singleton) ──
  const profile = await prisma.profile.upsert({
    where: { id: "profile-singleton" },
    update: {},
    create: {
      id: "profile-singleton",
      name: "[YOUR NAME]",
      shortName: "Peth",
      role: "Graphic Designer",
      secondaryRole: "Web UI/UX Designer",
      bio: "[YOUR BIO] — A detail-oriented and versatile graphic designer with over three years of experience creating engaging visual identities, marketing collateral, and digital assets.",
      shortBio: "Graphic Designer specializing in visual communication and UI/UX design.",
      personalStatement: "Good design should communicate clearly, create emotion, solve problems, and make brands memorable.",
      intro: "Creative Graphic Designer specializing in visual communication, digital experiences, branding, advertising, and UI/UX design.",
      tagline: "I turn your ideas into clean, on-brand designs.",
      philosophy: "Good design isn't only about looking beautiful. It should communicate clearly, create emotion, solve problems, and make brands memorable.",
      location: "[YOUR LOCATION]",
      email: "[YOUR EMAIL]",
      phone: "[YOUR PHONE]",
      yearsExperience: "3",
      projectCount: "80",
      availabilityStatus: "available",
    },
  });
  console.log("  ✓ Profile created");

  // ── Settings (singleton) ──
  await prisma.settings.upsert({
    where: { id: "settings-singleton" },
    update: {},
    create: {
      id: "settings-singleton",
      siteTitle: "[YOUR NAME] — Graphic Designer & Web UI/UX Designer",
      siteDescription: "Creative Graphic Designer specializing in visual communication, digital experiences, branding, advertising, and UI/UX design.",
      defaultSeoTitle: "[YOUR NAME] — Graphic Designer & Web UI/UX Designer",
      defaultSeoDescription: "Creative Graphic Designer specializing in visual communication, digital experiences, branding, advertising, and UI/UX design.",
      footerText: "[YOUR NAME] — Graphic Designer & Web UI/UX Designer",
      contactEmail: "[YOUR EMAIL]",
      contactPhone: "[YOUR PHONE]",
      contactLocation: "[YOUR LOCATION]",
      availabilityText: "Available for freelance work",
      copyrightText: "[YOUR NAME]. All Rights Reserved.",
    },
  });
  console.log("  ✓ Settings created");

  // ── Social Links ──
  const socialLinks = [
    { platform: "linkedin", label: "LinkedIn", url: "[YOUR LINKEDIN URL]", sortOrder: 0 },
    { platform: "behance", label: "Behance", url: "[YOUR BEHANCE URL]", sortOrder: 1 },
    { platform: "instagram", label: "Instagram", url: "[YOUR INSTAGRAM URL]", sortOrder: 2 },
    { platform: "dribbble", label: "Dribbble", url: "[YOUR DRIBBBLE URL]", sortOrder: 3 },
  ];
  for (const link of socialLinks) {
    const existing = await prisma.socialLink.findFirst({ where: { platform: link.platform } });
    if (!existing) {
      await prisma.socialLink.create({ data: { ...link, published: true } });
    }
  }
  console.log("  ✓ Social links created");

  // ── Categories ──
  const categories = [
    { name: "Social Media Design", slug: "social-media", description: "Social content, campaigns, carousels, stories, and promotional graphics.", sortOrder: 0 },
    { name: "Advertising Design", slug: "advertising", description: "Digital and print advertising creatives.", sortOrder: 1 },
    { name: "Poster Design", slug: "poster", description: "Campaign, event, promotional, and experimental posters.", sortOrder: 2 },
    { name: "Typography", slug: "typography", description: "Typography compositions, lettering, and editorial type design.", sortOrder: 3 },
    { name: "Menu Design", slug: "menu-design", description: "Restaurant, café, bar, and food-service menus.", sortOrder: 4 },
    { name: "Magazine Design", slug: "magazine", description: "Editorial layouts, covers, and publication design.", sortOrder: 5 },
    { name: "Web UI/UX Design", slug: "ui-ux", description: "Website interfaces, landing pages, dashboards, and digital experiences.", sortOrder: 6 },
    { name: "Banner Design", slug: "banners", description: "Digital, social, promotional, and advertising banners.", sortOrder: 7 },
  ];

  const categoryMap: Record<string, string> = {};
  for (const cat of categories) {
    const existing = await prisma.category.findFirst({ where: { slug: cat.slug } });
    if (existing) {
      categoryMap[cat.slug] = existing.id;
    } else {
      const created = await prisma.category.create({
        data: { ...cat, published: true },
      });
      categoryMap[cat.slug] = created.id;
    }
  }
  console.log("  ✓ Categories created");

  // ── Tags ──
  const tagNames = [
    "Instagram", "Carousel", "Branding", "Reels", "Motion", "Templates",
    "Display Ads", "Campaign", "E-commerce", "Print", "Product", "Editorial",
    "Event", "Experimental", "Cultural", "Series", "Grid System",
    "Lettering", "Type System", "Restaurant", "Café", "Takeaway",
    "Fashion", "Spread", "Cover", "Dashboard", "SaaS", "Design System",
    "Mobile", "Wellness", "UI Kit", "Landing Page", "B2B", "Web Design",
    "LinkedIn", "YouTube", "Signage",
  ];
  const tagMap: Record<string, string> = {};
  for (const name of tagNames) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const existing = await prisma.tag.findFirst({ where: { slug } });
    if (existing) {
      tagMap[name] = existing.id;
    } else {
      const created = await prisma.tag.create({ data: { name, slug } });
      tagMap[name] = created.id;
    }
  }
  console.log("  ✓ Tags created");

  // ── Tools ──
  const toolNames = [
    "Photoshop", "Illustrator", "InDesign", "Figma", "Adobe XD",
    "After Effects", "Premiere Pro", "Canva", "HTML/CSS", "UI/UX Design",
    "Typography", "Branding", "Digital Design",
  ];
  const toolMap: Record<string, string> = {};
  for (let i = 0; i < toolNames.length; i++) {
    const name = toolNames[i];
    const existing = await prisma.tool.findFirst({ where: { name } });
    if (existing) {
      toolMap[name] = existing.id;
    } else {
      const created = await prisma.tool.create({
        data: { name, published: true, sortOrder: i },
      });
      toolMap[name] = created.id;
    }
  }
  console.log("  ✓ Tools created");

  // ── Services ──
  const services = [
    { number: "01", title: "Graphic Design", description: "Visual communication, layouts, marketing materials, and creative assets." },
    { number: "02", title: "Social Media Design", description: "Social content, campaigns, carousels, stories, and promotional graphics." },
    { number: "03", title: "Advertising Design", description: "Digital and print advertising creatives." },
    { number: "04", title: "Poster Design", description: "Campaign, event, promotional, and experimental posters." },
    { number: "05", title: "Typography", description: "Typography compositions, lettering, and editorial type design." },
    { number: "06", title: "Menu Design", description: "Restaurant, café, bar, and food-service menus." },
    { number: "07", title: "Magazine Design", description: "Editorial layouts, covers, and publication design." },
    { number: "08", title: "Web UI/UX", description: "Website interfaces, landing pages, dashboards, and digital experiences." },
    { number: "09", title: "Banner Design", description: "Digital, social, promotional, and advertising banners." },
  ];
  for (let i = 0; i < services.length; i++) {
    const svc = services[i];
    const existing = await prisma.service.findFirst({ where: { title: svc.title } });
    if (!existing) {
      await prisma.service.create({ data: { ...svc, published: true, sortOrder: i } });
    }
  }
  console.log("  ✓ Services created");

  // ── Design Process Steps ──
  const processSteps = [
    { number: "01", title: "Discover", description: "Understand the brand, audience, goals, and requirements." },
    { number: "02", title: "Research", description: "Explore references, competitors, trends, and visual directions." },
    { number: "03", title: "Concept", description: "Develop creative ideas and visual concepts." },
    { number: "04", title: "Design", description: "Turn the selected direction into polished visual work." },
    { number: "05", title: "Refine", description: "Review, improve, and perfect the design." },
    { number: "06", title: "Deliver", description: "Prepare final assets for their intended platforms." },
  ];
  for (let i = 0; i < processSteps.length; i++) {
    const step = processSteps[i];
    const existing = await prisma.designProcessStep.findFirst({ where: { title: step.title } });
    if (!existing) {
      await prisma.designProcessStep.create({ data: { ...step, published: true, sortOrder: i } });
    }
  }
  console.log("  ✓ Design process steps created");

  // ── Skills ──
  const skills = [
    "Adobe Photoshop", "Adobe Illustrator", "Adobe InDesign", "Figma", "Adobe XD",
    "After Effects", "Premiere Pro", "Canva", "HTML / CSS", "UI/UX Design",
    "Typography", "Branding", "Digital Design",
  ];
  for (let i = 0; i < skills.length; i++) {
    const name = skills[i];
    const existing = await prisma.skill.findFirst({ where: { name } });
    if (!existing) {
      await prisma.skill.create({ data: { name, published: true, sortOrder: i } });
    }
  }
  console.log("  ✓ Skills created");

  // ── Testimonials ──
  const testimonials = [
    {
      quote: "[CLIENT TESTIMONIAL] — Working together elevated our entire brand presence. The attention to detail and creative direction exceeded expectations.",
      name: "[CLIENT NAME]",
      position: "[POSITION / COMPANY]",
    },
    {
      quote: "[CLIENT TESTIMONIAL] — A rare mix of strategic thinking and beautiful execution. Every deliverable felt intentional and on-brand.",
      name: "[CLIENT NAME]",
      position: "[POSITION / COMPANY]",
    },
    {
      quote: "[CLIENT TESTIMONIAL] — Communicative, fast, and endlessly creative. Our UI/UX project shipped ahead of schedule and looked incredible.",
      name: "[CLIENT NAME]",
      position: "[POSITION / COMPANY]",
    },
  ];
  for (let i = 0; i < testimonials.length; i++) {
    const t = testimonials[i];
    const existing = await prisma.testimonial.findFirst({ where: { clientName: t.name, testimonial: t.quote } });
    if (!existing) {
      await prisma.testimonial.create({
        data: {
          clientName: t.name,
          position: t.position,
          testimonial: t.quote,
          rating: 5,
          published: true,
          sortOrder: i,
        },
      });
    }
  }
  console.log("  ✓ Testimonials created");

  // ── Projects (matching the frontend data) ──
  const projects = [
    {
      title: "North & Pine Social Campaign",
      slug: "north-and-pine-social-campaign",
      categorySlug: "social-media",
      client: "North & Pine",
      year: "2025",
      role: "Art Direction / Graphic Design",
      description: "A cohesive social content system spanning feed posts, carousels, and stories built around a bold, editorial visual language for a lifestyle brand relaunch.",
      tags: ["Instagram", "Carousel", "Branding"],
      tools: ["Photoshop", "Illustrator", "Figma"],
      featured: true,
      gridSpan: "large",
      tone: 0.15,
    },
    {
      title: "Aurora Reel Cover Series",
      slug: "aurora-reel-covers",
      categorySlug: "social-media",
      client: "Aurora Studio",
      year: "2024",
      role: "Graphic Design",
      description: "A set of animated reel covers and promotional graphics designed to keep a fast-moving content calendar visually consistent.",
      tags: ["Reels", "Motion", "Templates"],
      tools: ["Photoshop", "After Effects"],
      featured: false,
      gridSpan: "normal",
      tone: 0.55,
    },
    {
      title: "Solstice Digital Ad Campaign",
      slug: "solstice-digital-campaign",
      categorySlug: "advertising",
      client: "Solstice Goods",
      year: "2025",
      role: "Graphic Design / Concept",
      description: "A digital advertising campaign built to launch a seasonal product line across display, social, and marketplace placements.",
      tags: ["Display Ads", "Campaign", "E-commerce"],
      tools: ["Illustrator", "Photoshop"],
      featured: true,
      gridSpan: "wide",
      tone: 0.75,
    },
    {
      title: "Meridian Print Advertisement",
      slug: "meridian-print-advert",
      categorySlug: "advertising",
      client: "Meridian",
      year: "2023",
      role: "Graphic Design",
      description: "Full-page print advertisement concept developed for a national magazine placement, focused on bold product photography and minimal type.",
      tags: ["Print", "Product", "Editorial"],
      tools: ["InDesign", "Photoshop"],
      featured: false,
      gridSpan: "normal",
      tone: 0.4,
    },
    {
      title: "Afterglow Festival Poster",
      slug: "afterglow-festival-poster",
      categorySlug: "poster",
      client: "Afterglow Festival",
      year: "2025",
      role: "Poster Design",
      description: "An experimental event poster series exploring light, gradient, and oversized type for a three-day music festival.",
      tags: ["Event", "Experimental", "Print"],
      tools: ["Illustrator", "Photoshop"],
      featured: true,
      gridSpan: "tall",
      tone: 0.85,
    },
    {
      title: "Civic Arts Poster Series",
      slug: "civic-arts-poster-series",
      categorySlug: "poster",
      client: "Civic Arts Council",
      year: "2024",
      role: "Graphic Design",
      description: "A cultural poster series for a city arts program, designed to feel collectible while remaining legible at a glance.",
      tags: ["Cultural", "Series", "Grid System"],
      tools: ["Illustrator", "InDesign"],
      featured: false,
      gridSpan: "normal",
      tone: 0.3,
    },
    {
      title: "Form & Void — Typography Study",
      slug: "form-and-void-typography",
      categorySlug: "typography",
      client: "Personal Project",
      year: "2024",
      role: "Typography / Art Direction",
      description: "An experimental lettering study exploring negative space, scale, and rhythm across a series of full-bleed compositions.",
      tags: ["Lettering", "Experimental", "Editorial"],
      tools: ["Illustrator", "Photoshop"],
      featured: true,
      gridSpan: "wide",
      tone: 0.05,
    },
    {
      title: "Monoline Brand Typeface Direction",
      slug: "monoline-brand-type",
      categorySlug: "typography",
      client: "Monoline Co.",
      year: "2023",
      role: "Typography",
      description: "Custom typography direction and lockups developed to give a technology brand a distinct, ownable voice.",
      tags: ["Branding", "Type System"],
      tools: ["Illustrator"],
      featured: false,
      gridSpan: "normal",
      tone: 0.6,
    },
    {
      title: "Olive & Ash Restaurant Menu",
      slug: "olive-and-ash-menu",
      categorySlug: "menu-design",
      client: "Olive & Ash",
      year: "2025",
      role: "Editorial / Menu Design",
      description: "A warm, editorial menu system covering the cover, food sections, and pricing layout for a modern Mediterranean restaurant.",
      tags: ["Restaurant", "Editorial", "Print"],
      tools: ["InDesign", "Illustrator"],
      featured: true,
      gridSpan: "wide",
      tone: 0.45,
    },
    {
      title: "Spindle Café Takeaway Menu",
      slug: "spindle-cafe-menu",
      categorySlug: "menu-design",
      client: "Spindle Café",
      year: "2023",
      role: "Graphic Design",
      description: "A compact, playful takeaway menu designed for quick scanning without losing the café's handcrafted brand feel.",
      tags: ["Café", "Takeaway", "Branding"],
      tools: ["Illustrator", "InDesign"],
      featured: false,
      gridSpan: "normal",
      tone: 0.65,
    },
    {
      title: "Wanderlust Magazine — Issue 04",
      slug: "wanderlust-magazine",
      categorySlug: "magazine",
      client: "Wanderlust Publishing",
      year: "2024",
      role: "Editorial Design",
      description: "Cover and editorial spreads for a travel magazine issue, balancing photography, generous white space, and a refined type system.",
      tags: ["Editorial", "Print", "Cover"],
      tools: ["InDesign", "Photoshop"],
      featured: true,
      gridSpan: "large",
      tone: 0.2,
    },
    {
      title: "Atelier Fashion Editorial Spread",
      slug: "atelier-fashion-editorial",
      categorySlug: "magazine",
      client: "Atelier Magazine",
      year: "2023",
      role: "Layout Design",
      description: "A fashion feature spread combining large-format imagery with restrained, confident typography.",
      tags: ["Fashion", "Spread", "Print"],
      tools: ["InDesign"],
      featured: false,
      gridSpan: "normal",
      tone: 0.5,
    },
    {
      title: "Fieldnote — SaaS Dashboard",
      slug: "fieldnote-saas-dashboard",
      categorySlug: "ui-ux",
      client: "Fieldnote Inc.",
      year: "2025",
      role: "Product Designer",
      description: "End-to-end design of a project analytics dashboard, from research and wireframes through a polished, componentized UI.",
      tags: ["Dashboard", "SaaS", "Design System"],
      tools: ["Figma", "Illustrator"],
      featured: true,
      gridSpan: "large",
      tone: 0.1,
      caseStudy: [
        { key: "overview", number: "01", title: "Overview", body: "Fieldnote needed a unified dashboard to replace three disconnected internal tools used by its operations teams." },
        { key: "challenge", number: "02", title: "The Challenge", body: "Teams were losing time switching between spreadsheets and legacy tools with no shared visual language or hierarchy." },
        { key: "research", number: "03", title: "Research", body: "Interviews with eight operations leads surfaced three core workflows: monitoring, reporting, and task hand-off." },
        { key: "ux", number: "04", title: "User Experience", body: "A simplified information architecture reduced the primary navigation from eleven items to four task-based sections." },
        { key: "wireframes", number: "05", title: "Wireframes", body: "Low-fidelity wireframes validated the new navigation model before any visual design work began." },
        { key: "visual", number: "06", title: "Visual Direction", body: "A restrained neutral palette with a single accent color keeps dense data legible across long working sessions." },
        { key: "final", number: "07", title: "Final UI", body: "The final interface ships as a documented component library covering data tables, charts, and workflow states." },
        { key: "outcome", number: "09", title: "Outcome", body: "Teams reported a 40% reduction in time spent locating reports after the redesigned dashboard shipped." },
      ],
    },
    {
      title: "Haven — E-commerce Redesign",
      slug: "haven-ecommerce-redesign",
      categorySlug: "ui-ux",
      client: "Haven Home Goods",
      year: "2024",
      role: "UI/UX Designer",
      description: "A full redesign of an e-commerce storefront, prioritizing product discovery, faster checkout, and a more premium visual tone.",
      tags: ["E-commerce", "Web Design", "Prototype"],
      tools: ["Figma", "Photoshop"],
      featured: true,
      gridSpan: "wide",
      tone: 0.35,
      caseStudy: [
        { key: "overview", number: "01", title: "Overview", body: "Haven's storefront needed a visual and structural refresh to match the quality of the products it sells." },
        { key: "challenge", number: "02", title: "The Challenge", body: "A cluttered homepage and a five-step checkout were driving abandoned carts across mobile devices." },
        { key: "ux", number: "04", title: "User Experience", body: "Checkout was condensed to two steps, and product discovery was reorganized around curated collections." },
        { key: "final", number: "07", title: "Final UI", body: "A warmer neutral palette and larger product photography give the storefront a more editorial, premium feel." },
        { key: "outcome", number: "09", title: "Outcome", body: "Mobile checkout completion improved meaningfully in the first month after launch." },
      ],
    },
    {
      title: "Lumen — Wellness App UI",
      slug: "lumen-mobile-app",
      categorySlug: "ui-ux",
      client: "Lumen Health",
      year: "2023",
      role: "UI Designer",
      description: "Mobile app interface for a wellness tracking platform, designed around calm color, generous spacing, and simple daily flows.",
      tags: ["Mobile", "Wellness", "UI Kit"],
      tools: ["Figma"],
      featured: false,
      gridSpan: "tall",
      tone: 0.55,
    },
    {
      title: "Vantage — SaaS Landing Page",
      slug: "vantage-landing-page",
      categorySlug: "ui-ux",
      client: "Vantage Analytics",
      year: "2025",
      role: "Web UI/UX Designer",
      description: "A conversion-focused marketing site for a B2B analytics platform, built around a modular, reusable section system.",
      tags: ["Landing Page", "B2B", "Web Design"],
      tools: ["Figma", "Illustrator"],
      featured: false,
      gridSpan: "normal",
      tone: 0.15,
    },
    {
      title: "Nightshift LinkedIn Banner Set",
      slug: "nightshift-linkedin-banner",
      categorySlug: "banners",
      client: "Nightshift Collective",
      year: "2024",
      role: "Graphic Design",
      description: "A set of wide-format banners for LinkedIn, YouTube, and event signage, designed to preserve brand consistency across aspect ratios.",
      tags: ["LinkedIn", "YouTube", "Signage"],
      tools: ["Photoshop", "Illustrator"],
      featured: false,
      gridSpan: "wide",
      tone: 0.7,
    },
    {
      title: "Current Campaign Banner Suite",
      slug: "current-campaign-banners",
      categorySlug: "banners",
      client: "Current Co.",
      year: "2023",
      role: "Graphic Design",
      description: "A responsive banner suite spanning display advertising sizes for a multi-channel product launch.",
      tags: ["Display Ads", "Campaign", "Web"],
      tools: ["Photoshop"],
      featured: false,
      gridSpan: "normal",
      tone: 0.25,
    },
  ];

  for (let i = 0; i < projects.length; i++) {
    const p = projects[i];
    const existing = await prisma.project.findFirst({ where: { slug: p.slug } });
    if (existing) continue;

    const project = await prisma.project.create({
      data: {
        title: p.title,
        slug: p.slug,
        categoryId: categoryMap[p.categorySlug] ?? null,
        description: p.description,
        client: p.client,
        year: p.year,
        role: p.role,
        featured: p.featured,
        published: true,
        homepageDisplay: p.featured,
        sortOrder: i,
        gridSpan: p.gridSpan,
        tone: p.tone,
        publishedAt: new Date(),
        tags: {
          create: p.tags.map((name) => ({ tagId: tagMap[name] })).filter((t: any) => t.tagId),
        },
        tools: {
          create: p.tools.map((name) => ({ toolId: toolMap[name] })).filter((t: any) => t.toolId),
        },
        caseStudy: p.caseStudy
          ? {
              create: {
                sections: JSON.stringify(p.caseStudy),
                published: true,
                sortOrder: 0,
              },
            }
          : undefined,
      },
    });

    // Update case study with structured fields from the first few sections
    if (p.caseStudy) {
      const overview = p.caseStudy.find((s) => s.key === "overview");
      const problem = p.caseStudy.find((s) => s.key === "challenge");
      const research = p.caseStudy.find((s) => s.key === "research");
      const finalDesign = p.caseStudy.find((s) => s.key === "final");
      const results = p.caseStudy.find((s) => s.key === "outcome");
      const cs = await prisma.caseStudy.findUnique({ where: { projectId: project.id } });
      if (cs) {
        await prisma.caseStudy.update({
          where: { id: cs.id },
          data: {
            overview: overview?.body ?? null,
            problem: problem?.body ?? null,
            research: research?.body ?? null,
            finalDesign: finalDesign?.body ?? null,
            results: results?.body ?? null,
          },
        });
      }
    }
  }
  console.log(`  ✓ ${projects.length} projects created`);

  console.log("\n✅ Seed complete!\n");
  console.log("  Admin login:");
  console.log("    Email:    admin@peth-portfolio.local");
  console.log("    Password: ChangeMe123!");
  console.log("");
  console.log("  ⚠️  Change the admin password immediately after first login.");
  console.log("  ⚠️  Replace all [YOUR ...] placeholders with real content via the admin API.\n");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
