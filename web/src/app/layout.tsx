import type { Metadata, Viewport } from "next";
import { ToastLayout } from "@/components/providers/ToastLayout";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import { ErrorReporter } from "@/shared/errors/reportErrors";
import { BG_DARK, BG_LIGHT, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";
import "./motion.css";

export const metadata: Metadata = {
  title: "cogi",
  description: "cogi thinking practice app.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "cogi", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // Zoom locked: a practice tool on the phone, double-tap zoom only causes mistaps.
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BG_LIGHT },
    { media: "(prefers-color-scheme: dark)", color: BG_DARK },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <head>
        {/* data-theme is set here, before React hydrates. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
  /* Patch window.fetch so AbortError rejections (from real page navigations
     cancelling in-flight requests, incl. Next.js's own internal RSC/prefetch
     fetches) are marked "handled" before the microtask checkpoint, so they
     never become unhandledrejection noise in the console/devtools. A
     window-level unhandledrejection listener alone is NOT enough here:
     Next's dev error overlay attaches its own unhandledrejection listener
     that logs regardless of event.preventDefault(), so the only reliable
     fix is to keep the promise from ever going unhandled in the first place. */
  try{
    var f=window.fetch;
    if(f&&!f.__cogiAbortPatched){
      var orig=f.bind(window);
      var patched=function(){
        var p=orig.apply(this,arguments);
        /* Side branch only marks p handled. Rethrowing here made a second promise
           that went unhandled for every other error (e.g. iOS "Load failed"), even
           when the caller caught it. The caller still gets p and its rejection. */
        p.catch(function(){});
        return p;
      };
      patched.__cogiAbortPatched=true;
      window.fetch=patched;
    }
  }catch(_){}
  /* Fallback for any non-fetch AbortError sources. */
  try{window.addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&typeof r==="object"&&r.name==="AbortError")e.preventDefault();},{capture:true});}catch(_){}
})();`,
          }}
        />
      </head>
      {/* suppressHydrationWarning: extensions (e.g. WOT wotdisconnected on body) mutate DOM before hydrate */}
      <body className="flex min-h-full flex-col overscroll-none" suppressHydrationWarning>
        <ErrorReporter app="cogi" />
        <ServiceWorkerRegistrar />
        <ToastLayout>
          <div className="flex flex-1 flex-col">{children}</div>
        </ToastLayout>
      </body>
    </html>
  );
}
