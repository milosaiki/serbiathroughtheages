import type { Metadata, Viewport } from "next";
import "./styles";
import Nav from "@/components/nav/Nav";
import MotionProvider from "@/components/motion/MotionProvider";
import NotFoundView from "@/ui/notFound/NotFound";
import { siteUrl } from "@/services/config/serverConfig";
import { LANGUAGE_TAGS } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";
import { requestLocale } from "@/services/i18n/server";

// A URL that matches no route. Next renders this file instead of any layout (the root layout sits under
// the dynamic [locale] segment, so there is none to render a 404 inside), so it brings its own document.
export async function generateMetadata(): Promise<Metadata> {
  const m = getMessages(await requestLocale());
  return { metadataBase: siteUrl(), title: `${m.notFound.title} · ${m.meta.siteName}` };
}

export const viewport: Viewport = { themeColor: "#0b1736" };

export default async function GlobalNotFound() {
  const locale = await requestLocale();
  return (
    <html lang={LANGUAGE_TAGS[locale]} data-tone="medieval">
      <body>
        <MotionProvider>
          <a className="skip" href="#main">{getMessages(locale).nav.skip}</a>
          <Nav locale={locale} eraArms={{}} />
          <main id="main">
            <NotFoundView locale={locale} />
          </main>
        </MotionProvider>
      </body>
    </html>
  );
}
