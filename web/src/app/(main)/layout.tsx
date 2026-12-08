import { FirebaseAuthGate } from "@/components/auth/FirebaseAuthGate";
import { MainScrollRestoration } from "@/components/providers/MainScrollRestoration";
import { AppTopNav } from "@/components/shell/AppTopNav";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <AppTopNav />
      <FirebaseAuthGate>
        <MainScrollRestoration />
        <ConfirmProvider>
          <div className="flex flex-1 flex-col">{children}</div>
        </ConfirmProvider>
      </FirebaseAuthGate>
    </>
  );
}
