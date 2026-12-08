/**
 * Public brand and contact details used in emails.
 * Keep in sync with frontend/lib/site.ts and frontend/data/contact.ts.
 */
export const brand = {
  name: "RBTechstudio",
  url: "https://rbtechstudio.com",
  email: "info@rbtechstudio.com",
  phone: "+91 78277 94850",
  whatsapp: "917827794850",
  colors: {
    ink: "#171717",
    primary: "#7055FF",
    yellow: "#FDC700",
    whatsapp: "#25D366",
    page: "#F4F3FA",
    muted: "#6B6B76",
    line: "#E7E5F2",
  },
};

export const telHref = `tel:${brand.phone.replace(/\s/g, "")}`;

export const whatsappHref = (text) =>
  `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(text)}`;
