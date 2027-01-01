import { config } from "dotenv"; config({ path: ".env.local" });
import { search } from "../src/server/modules/retrieval/service";
import { inspect } from "../src/server/modules/guard/service";
import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const qs = ["When is the last date to pay the hostel fee?","hostel fee last date kab hai?","हॉस्टल फीस जमा करने की आखिरी तारीख क्या है?","hostle fee for ac triple sharing","Can I still register for the supplementary exam?","What's the last date for course registration?","Are the bus pass rules changing soon?","How much does the annual bus pass cost?","What are the library timings?","What's the library wifi password?","When will the end-semester results be declared?","What's the last date to apply for the Kestrel sports quota scholarship?","dup marksheet kaise milega aur kitne paise lagenge?","ID card kho gaya, naya kaise banwaun?","bahut stress ho raha hai exams ka","What time does the Route 3 bus leave Station Road in the morning?"];
(async () => {
  const { data } = await sb.from("campuses").select("id").eq("slug","north").single();
  for (const q of qs) {
    const g = inspect(q, { campus: "north", otherCampuses: ["riverside"] });
    const r = await search({ campusId: data!.id, query: g.searchText, today: "2027-01-01" });
    const top = [...r.hits, ...r.expiredHits, ...r.upcomingHits].sort((a,b)=>b.score-a.score).slice(0,2).map(h=>`${h.slug}(${h.lifecycle[0]})`).join(",");
    console.log(`${r.answerable?"Y":"n"} cov=${r.coverage.toFixed(2)} sim=${r.topSim?.toFixed(3)} emb=${r.usedEmbedding} ${r.latencyMs}ms | ${q.slice(0,50)} → ${top} | ${r.freshness.map(f=>f.kind).join(",")}`);
  }
})();
