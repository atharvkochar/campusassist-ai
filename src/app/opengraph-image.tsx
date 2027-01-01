import { ImageResponse } from "next/og";

export const alt = "CampusAssist for Kestrel University: answers from approved notices, with the source for every line";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share card: crest, the promise, and one real answer line with its checked amount highlighted. */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#fafafa", padding: 72, fontFamily: "sans-serif", color: "#23262b" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 64 64">
            <path d="M32 2.5 57 10.5v21c0 14.2-10.2 24.4-25 30-14.8-5.6-25-15.8-25-30v-21z" fill="#23262b" />
            <path d="M20 50c-1-10-1-20 3-26 3-4.5 7.5-6.5 12-6.5 4 0 7.5 1.5 9.5 4.3l1.5 1.8c2.6.6 4.6 2.8 4.8 5.6.1 1.4-.5 2.8-1.4 3.6-.1-1.4-.9-2.4-2.2-2.6l-3.2-.6c-.8 2-2 3.6-2.8 5 2.4 3.8 3.8 9 3.8 15.4z" fill="#fff" />
            <path d="M44.5 21.8l1.5 1.8c2.6.6 4.6 2.8 4.8 5.6.1 1.4-.5 2.8-1.4 3.6-.1-1.4-.9-2.4-2.2-2.6l-3.2-.6c.8-2.6 1-5.2.5-7.8z" fill="#a3162e" />
            <circle cx="39" cy="25" r="2.1" fill="#23262b" />
            <path d="M22 51.5 32 55.6l10-4.1" fill="none" stroke="#a3162e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34, fontWeight: 700 }}>CampusAssist</div>
            <div style={{ fontSize: 24, color: "#5d6068" }}>Kestrel University</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 66, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>Ask about fees and exams. See the notice every answer came from.</div>
          <div style={{ display: "flex", alignItems: "center", fontSize: 30, color: "#3c3f46" }}>
            The AC triple hostel fee is
            <span style={{ background: "#f8d3da", color: "#5c0a18", borderRadius: 8, padding: "2px 12px", margin: "0 10px" }}>₹62,000 per semester</span>
            <span style={{ display: "flex", background: "#a3162e", color: "#fff", borderRadius: 6, fontSize: 20, padding: "2px 9px" }}>1</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
