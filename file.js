const SUPABASE_URL = "https://dcawrvtttknytcmoqtpv.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRjYXdydnR0dGtueXRjbW9xdHB2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM1NTIxNDAsImV4cCI6MjA4OTEyODE0MH0._enQKW6Sx_xXa0TKsmQ0CfvehDQn7c9ijKdpxaPCUAQ";

const scores = {
  transport: {
    walking: 0,
    cycling: 0,
    bus: 166,
    taxi: 1160,
    car: 1160,
  },
  ac: {
    never: 20,
    occasionally: 150,
    often: 450,
    always: 900,
  },
  leftover_food: {
    never: 0,
    rarely: 20,
    sometimes: 50,
    often: 100,
  },
  recycle: {
    always: 15,
    often: 35,
    sometimes: 60,
    never: 100,
  },
  shower: {
    under_5: 900,
    "5_10": 2000,
    over_10: 4000,
  },
  tech: {
    under_2: 20,
    "2_4": 40,
    "4_6": 70,
    "6_8": 110,
    over_8: 180,
  },
  plastic_cutlery: {
    never: 0,
    occasionally: 8,
    often: 25,
  },
  reusable: {
    never: 25,
    occasionally: 8,
    often: 0,
  },
  airplane: {
    "0": 0,
    "1": 33,
    "2_3": 100,
    over_4: 210,
  },
};

const BAD_WORDS = [
  "fuck", "shit", "ass", "bitch", "cunt", "dick", "cock", "pussy", "bastard",
  "nigger", "nigga", "faggot", "fag", "retard", "whore", "slut", "piss",
  "damn", "crap", "bollocks", "wank", "twat", "arse", "prick", "tosser",
  "motherfucker", "asshole", "arsehole", "dumbass", "jackass", "dipshit",
];

function containsBadWord(text) {
  const lower = text.toLowerCase().replace(/[^a-z]/g, "");
  return BAD_WORDS.some(word => lower.includes(word));
}

function calculateFootprint(answers) {
  return Object.keys(scores).reduce((total, category) => {
    const answer = answers[category];
    const categoryScores = scores[category];
    return total + (categoryScores[answer] ?? 0);
  }, 0);
}

document.addEventListener("DOMContentLoaded", () => {
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // ── Leaderboard ──────────────────────────────────────────────────────────
  const lowEl = document.getElementById("leaderboard-low");
  const highEl = document.getElementById("leaderboard-high");

  const rankStyles = [
    "bg-gradient-to-b from-[#FFe168] to-[#ff8f5e]",
    "bg-gradient-to-b from-[#FFF7d8] to-[#705b52]",
    "bg-gradient-to-b from-[#FBA583] to-[#514540]",
    "bg-[#4d4040]",
    "bg-[#4d4040]",
  ];

  function renderList(el, entries) {
    if (!el) return;
    if (entries.length === 0) {
      el.innerHTML = `<p class="text-white text-center font-extralight">No submissions yet.</p>`;
      return;
    }
    el.innerHTML = entries.map((entry, i) => `
      <div class="grid grid-cols-7 items-center">
        <div class="col-span-2 flex justify-center">
          <div class="${rankStyles[i]} drop-shadow-xl rounded-full h-16 w-16 flex justify-center items-center text-white">
            <p class="font-bold text-2xl">#${i + 1}</p>
          </div>
        </div>
        <div class="col-span-3 text-center text-white text-2xl">
          ${entry.name}
        </div>
        <div class="col-span-2 text-center text-white text-2xl">
          ${entry.footprint.toLocaleString()} kg
        </div>
      </div>
    `).join("");
  }

  async function loadLeaderboard() {
    const [{ data: low, error: errLow }, { data: high, error: errHigh }] = await Promise.all([
      db.from("submissions").select("name, footprint").order("footprint", { ascending: true }).limit(5),
      db.from("submissions").select("name, footprint").order("footprint", { ascending: false }).limit(5),
    ]);

    if (errLow) console.error("Failed to load low list:", errLow.message);
    else renderList(lowEl, low);

    if (errHigh) console.error("Failed to load high list:", errHigh.message);
    else renderList(highEl, high);
  }

  if (lowEl || highEl) {
    loadLeaderboard();
    setInterval(loadLeaderboard, 10000);
  }

  // ── Form ─────────────────────────────────────────────────────────────────

  async function saveSubmission(name, footprint) {
    const { error } = await db.from("submissions").insert({ name, footprint });
    if (error) {
      console.error("Failed to save submission:", error.message);
      throw error;
    }
  }

  const form = document.getElementById("footprint-form");
  const resultEl = document.getElementById("result");
  const resultValue = document.getElementById("result-value");
  const resultName = document.getElementById("result-name");
  const resultPercentile = document.getElementById("result-percentile");

  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const submitBtn = form.querySelector("button[type=submit]");
    submitBtn.disabled = true;
    submitBtn.textContent = "Submitting...";

    const data = Object.fromEntries(new FormData(form).entries());
    const name = data.name.trim() || "Anonymous";

    if (containsBadWord(name)) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Submit";
      alert("Please enter an appropriate name.");
      return;
    }

    const footprint = calculateFootprint(data);

    try {
      await saveSubmission(name, footprint);

      // Fetch all footprints to calculate percentile (includes the one just saved)
      const { data: all } = await db.from("submissions").select("footprint");
      if (all && all.length > 1) {
        const below = all.filter(r => r.footprint > footprint).length;
        const percentile = Math.round((below / (all.length - 1)) * 100);
        document.getElementById("result-percentile-value").textContent = `${percentile}%`;
        resultPercentile.classList.remove("hidden");
      }

      form.classList.add("hidden");
      resultEl.classList.remove("hidden");
      resultEl.classList.add("flex");
      resultValue.textContent = footprint.toLocaleString();
      resultName.textContent = `Well done, ${name}!`;
    } catch {
      submitBtn.disabled = false;
      submitBtn.textContent = "Submit";
      alert("Something went wrong saving your result. Please try again.");
    }
  });
});
