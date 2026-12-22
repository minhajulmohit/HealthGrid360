import { HeartbeatLogo } from "@/components/shared/HeartbeatLogo";

import Link from "next/link";
import { NIcon } from "niconhub";

const platformLinks = [
  { label: "Home", href: "/" },
  { label: "Find Doctors", href: "/doctors" },
  { label: "AI Assistant", href: "/ai-assistant" },
  { label: "Clinics & Departments", href: "/departments" },
];

const accessLinks = [
  { label: "Patient Dashboard", href: "/dashboard/patient" },
  { label: "Doctor Portal", href: "/dashboard/operator" },
  { label: "Login", href: "/login" },
  { label: "Register", href: "/register" },
];

const companyLinks = [
  { label: "About Us", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Emergency Helpline", href: "tel:999" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Service", href: "/terms" },
];

const socialLinks = [
  {
    label: "X",
    href: "https://x.com/healthgrid360",
    icon: "ph:x-logo",
  },
  {
    label: "Facebook",
    href: "https://facebook.com/healthgrid360",
    icon: "mdi:facebook",
  },
  {
    label: "LinkedIn",
    href: "https://linkedin.com/company/healthgrid360",
    icon: "mdi:linkedin",
  },
  {
    label: "Instagram",
    href: "https://instagram.com/healthgrid360",
    icon: "mdi:instagram",
  },
];

function FooterLinkList({
  title,
  links,
}: {
  title: string;
  links: Array<{ label: string; href: string }>;
}) {
  return (
    <div>
      <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
      <ul className="space-y-3">
        {links.map((link) => (
          <li key={link.href}>
            {link.href.startsWith("/") ? (
              <Link
                href={link.href}
                className="rounded-sm text-sm text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:text-slate-400 dark:hover:text-teal-300 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900"
              >
                {link.label}
              </Link>
            ) : (
              <a
                href={link.href}
                className="rounded-sm text-sm text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:text-slate-400 dark:hover:text-teal-300 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900"
              >
                {link.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <Link
              href="/"
              aria-label="HealthGrid 360 home"
              className="inline-flex items-center gap-2 rounded-sm text-xl font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-100 dark:text-slate-100 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900"
            >
              <HeartbeatLogo className="size-8 text-teal-400" />
              <span>
                <span className="text-blue-700 dark:text-blue-300">Health</span>
                <span className="text-teal-700 dark:text-teal-300">Grid 360</span>
              </span>
            </Link>
            <p className="mt-5 max-w-xs text-sm leading-6 text-slate-600 dark:text-slate-400">
              <span className="block">Next-generation telehealth.</span>
              <span className="block">AI-assisted care for everyone.</span>
            </p>
          </div>

          <FooterLinkList title="Platform" links={platformLinks} />
          <FooterLinkList title="User Access" links={accessLinks} />

          <div>
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Company &amp; Support
            </h2>
            <ul className="space-y-3">
              {companyLinks.map((link) => (
                <li key={link.href}>
                  {link.href.startsWith("/") ? (
                    <Link
                      href={link.href}
                      className="rounded-sm text-sm text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:text-slate-400 dark:hover:text-teal-300 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900"
                    >
                      {link.label}
                    </Link>
                  ) : (
                    <a
                      href={link.href}
                      className="rounded-sm text-sm text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:text-slate-400 dark:hover:text-teal-300 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900"
                    >
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>

            <nav
              aria-label="Social media"
              className="mt-5 flex items-center gap-2"
            >
              {socialLinks.map(({ label, href, icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Visit HealthGrid 360 on ${label}`}
                  className="inline-flex size-9 items-center justify-center rounded-full border border-slate-300 text-slate-600 transition-colors hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:border-teal-400 dark:hover:bg-teal-400/10 dark:hover:text-teal-300 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900"
                >
                  <NIcon name={icon} size={16} />
                </a>
              ))}
            </nav>
          </div>
        </div>

        <p className="mt-10 max-w-4xl text-xs leading-5 text-slate-600 dark:text-slate-400">
          HealthGrid 360 and its AI-assisted tools provide general information
          only and are not a substitute for professional medical advice,
          diagnosis, or treatment. For emergencies, contact your local
          emergency services.
        </p>

        <div className="mt-10 flex flex-col gap-3 border-t border-slate-300 pt-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:text-slate-400">
          <p>© 2026 HealthGrid 360. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
