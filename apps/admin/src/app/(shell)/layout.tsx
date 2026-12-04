import Shell from "@/components/shell/Shell";
import { getMe } from "@/services/auth";
import { load } from "@/services/api/load";
import { logoutAction } from "@/services/actions/auth";
import { publicSiteUrl } from "@/services/resources/publicUrl";
import { loadPendingTotal } from "@/services/sync/views";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const [me, pendingTotal] = await Promise.all([load(getMe()), loadPendingTotal()]);

  return (
    <Shell email={me.ok ? me.data.email : null} pendingTotal={pendingTotal} publicSiteUrl={publicSiteUrl()} logoutAction={logoutAction}>
      {children}
    </Shell>
  );
}
