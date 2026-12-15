import type { Metadata, Viewport } from "next";
import "../styles";
import Nav from "@/components/nav/Nav";
import Person from "@/components/people/person/Person";
import MediaFallback from "@/components/media/MediaFallback";
import DragScroll from "@/components/scroll/DragScroll";
import MotionProvider from "@/components/motion/MotionProvider";
import { eraArmsById } from "@/services/history/media";
import { siteUrl } from "@/services/config/serverConfig";
import { getMessages } from "@/services/i18n/messages";
import { LANGUAGE_TAGS } from "@/services/i18n/locales";
import { type LocaleParams, localeAndAtlas, localeStaticParams, pageAlternates, routeLocale } from "@/services/i18n/server";

type LayoutProps = { children: React.ReactNode; params: Promise<LocaleParams> };

export function generateStaticParams() {
  return localeStaticParams();
}

export async function generateMetadata({ params }: Pick<LayoutProps, "params">): Promise<Metadata> {
  const locale = await routeLocale(params);
  const m = getMessages(locale).meta;
  return {
    metadataBase: siteUrl(),
    title: { default: m.title, template: `%s · ${m.siteName}` },
    description: m.description,
    alternates: pageAlternates(locale, "/"),
  };
}

export const viewport: Viewport = { themeColor: "#0b1736" };

export default async function RootLayout({ children, params }: LayoutProps) {
  const { locale, atlas } = await localeAndAtlas(params);
  return (
    <html lang={LANGUAGE_TAGS[locale]} data-tone="medieval" suppressHydrationWarning>
      <body>
        <MotionProvider>
          <a className="skip" href="#main">{getMessages(locale).nav.skip}</a>
          <Nav locale={locale} eraArms={eraArmsById(atlas, locale)} />
          <main id="main">{children}</main>
          <Person locale={locale} atlas={atlas} />
          <MediaFallback />
          <DragScroll />
        </MotionProvider>
      </body>
    </html>
  );
}
