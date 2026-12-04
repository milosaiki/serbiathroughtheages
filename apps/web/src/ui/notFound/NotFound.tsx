import Link from "next/link";
import { type Locale, localePath } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

export default function NotFound({ locale }: { locale: Locale }) {
  const m = getMessages(locale).notFound;
  return (
    <div className="page" style={{ paddingTop: 96 }}>
      <div className="eyebrow">404</div>
      <h1 className="disp" style={{ fontSize: 44, margin: "14px 0 10px" }}>{m.title}</h1>
      <p className="muted" style={{ maxWidth: 520, lineHeight: 1.6 }}>{m.body}</p>
      <Link className="ctl solid" href={localePath(locale, "/")} style={{ marginTop: 20 }}>{m.back}</Link>
    </div>
  );
}
