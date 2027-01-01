export const metadata = { title: "Offline" };

export default function Offline() {
  return (
    <main id="main" className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-[24px] font-semibold tracking-tight">You&apos;re offline</h1>
      <p className="mt-3 text-[15.5px] text-ink-2">CampusAssist needs a connection to search the notices. Anything you typed is saved on this phone and will be there when you come back.</p>
      <p className="mt-6 text-[14px] text-ink-3">Urgent? Tele-MANAS 14416 and KIRAN 1800-599-0019 are free and open 24×7. In an emergency call 112.</p>
    </main>
  );
}
