import swaggerJsdoc from "swagger-jsdoc";

const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.3",
    info: {
      title: "Peth Portfolio Backend API",
      version: "1.0.0",
      description:
        "Headless CMS + REST API for a premium graphic design / UI-UX portfolio. " +
        "All editable content is stored in the database and managed via secure admin endpoints. " +
        "The frontend consumes only the documented public API.",
      license: {
        name: "MIT",
      },
    },
    servers: [
      {
        url: "http://localhost:4000/api/v1",
        description: "Local development",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Use the accessToken returned by POST /auth/login. Send as: Authorization: Bearer <token>",
        },
      },
    },
    tags: [
      { name: "Auth", description: "Authentication endpoints" },
      { name: "Profile", description: "Public profile information" },
      { name: "Social Links", description: "Public social links" },
      { name: "Settings", description: "Public website settings" },
      { name: "Categories", description: "Portfolio categories" },
      { name: "Projects", description: "Portfolio projects" },
      { name: "Services", description: "Services offered" },
      { name: "Skills", description: "Skills / tools" },
      { name: "Testimonials", description: "Client testimonials" },
      { name: "Design Process", description: "Design process steps" },
      { name: "Tags", description: "Project tags" },
      { name: "Tools", description: "Design tools" },
      { name: "Contact", description: "Contact form" },
      { name: "Admin", description: "Admin-only endpoints (require authentication)" },
      { name: "Dashboard", description: "Admin dashboard statistics" },
      { name: "Audit", description: "Audit log" },
    ],
  },
  apis: ["./src/**/*.routes.ts"],
};

export const swaggerSpec = swaggerJsdoc(swaggerOptions);
