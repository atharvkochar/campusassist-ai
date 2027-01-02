import { describe, expect, it } from "vitest";
import { pdfHeadings } from "@/server/modules/ingestion/parse";
import { chunkMarkdown } from "@/server/modules/ingestion/chunk";

// Text as unpdf returns it for a multi-topic notice: layout lines, no blank lines, no markdown.
const PDF_TEXT = [
  "KESTREL UNIVERSITY",
  "North Campus · Student Helpdesk, for the Estate Office",
  "Campus Maintenance Notice: Wi-Fi, Power, Water and Road",
  "Work, 10 to 20 January 2027",
  "Wi-Fi upgrade: Sunday, 10 January 2027",
  "The campus Wi-Fi network (KestrelNet) will be upgraded on Sunday, 10 January 2027, from",
  "6:00 AM to 2:00 PM. All hostel blocks and academic blocks A, B and C will have no Wi-Fi",
  "during this window.",
  "Power shutdown in hostels H1, H2 and H3: Monday, 11 January 2027",
  "Electricity will be switched off in hostel blocks H1, H2 and H3 on Monday, 11 January 2027,",
  "from 9:00 AM to 1:00 PM for transformer maintenance. Lifts and corridor lights run on",
  "backup power.",
  "Water supply cut in hostels H4, H5 and H6: Monday, 11 January 2027",
  "Water supply to hostel blocks H4, H5 and H6 will be stopped on Monday, 11 January 2027,",
  "from 10:00 AM to 4:00 PM while the overhead tanks are cleaned.",
].join("\n");

describe("PDF notices are split per topic", () => {
  it("turns section lines into headings and keeps wrapped body lines as text", () => {
    const heads = chunkMarkdown("Campus Maintenance Notice", pdfHeadings(PDF_TEXT)).map((c) => c.heading);
    expect(heads).toEqual([
      "Campus Maintenance Notice",
      "Campus Maintenance Notice — Wi-Fi upgrade: Sunday, 10 January 2027",
      "Campus Maintenance Notice — Power shutdown in hostels H1, H2 and H3: Monday, 11 January 2027",
      "Campus Maintenance Notice — Water supply cut in hostels H4, H5 and H6: Monday, 11 January 2027",
    ]);
  });

  it("never leaves a wall of text as one passage, even with no headings", () => {
    const wall = Array.from({ length: 40 }, (_, i) => `Rule ${i + 1} applies to every hostel resident on campus.`).join(" ");
    const chunks = chunkMarkdown("Rules", wall);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.content.length).toBeLessThanOrEqual(1600 + 250);
  });
});
