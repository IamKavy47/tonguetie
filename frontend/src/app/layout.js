import "@fontsource-variable/nunito";
import "./globals.css";

const description = "A cheeky plushie tutor that roasts how you speak, so you sound natural.";
export const metadata = {
  title: "TongueTie",
  description,
  openGraph: { title: "TongueTie", description, type: "website" }, // WhatsApp link preview text
};
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#fbf4ea" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
