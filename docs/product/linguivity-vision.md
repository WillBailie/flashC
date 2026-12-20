# From flashcards to fluency

**Product vision and build sequence for FlashC / Linguivity**
Proposal · December 2026 · [Open the visual concept](linguivity-vision.html)

> **The bet in one sentence.** Make the smallest unit of progress something a learner can do in the real world.

Linguivity today is a well-made engine for remembering cards. Its next form should be a personal language coach: start from something the learner wants to do, teach it in context, require real use, give one useful correction, and prove improvement in a new situation. The unit of progress changes from **cards reviewed** to **capabilities demonstrated**. The review queue becomes one input to a next-best-step plan, not the main character of the home screen. Spaced repetition stays — as the memory layer underneath a complete learning loop.

This document is a product proposal, not a description of shipped features. It is grounded in the current repository and in established learning science. The companion [visual concept](linguivity-vision.html) shows what the proposed experience could look like.

---

## The short version

1. **What exists now:** a flexible, local-first, self-graded spaced-repetition flashcard app with decks, templates, import/export, daily reminders, and two opt-in AI helpers. Its loop is *flip → self-rate → repeat*.
2. **The core gap:** it assumes the learner has already learned something and only needs to remember it. It cannot teach a beginner, hear an answer, assess production, or show whether knowledge transfers to a real conversation.
3. **The opportunity:** keep the memory engine and personal library, but wrap them in a goal-led coaching loop. Ask what the learner wants to do, teach a small piece of language in context, make them use it, respond to the gap, and bring it back later in a changed situation.
4. **The product:** a **Today** plan that selects the best next 10 minutes; a mixed **practice player** for listening, recall, speaking, and writing; a **can-do path** backed by evidence; and an AI coach grounded in the learner's actual goals and history.
5. **The order:** first make the evidence trustworthy (correct scheduling, attempt history, workload control), then ship one complete 10-minute loop in one language, then build the adaptive capability model, then expand into real-world transfer.
6. **The measure:** verified can-do gains and delayed success in new contexts — not cards reviewed, minutes in the app, or streak length.

---

## 1. What Linguivity is today

The latest commit renames the app to **Linguivity**; a few strings and package fields still carry the FlashC / Flashcard App identity. Functionally, it is a general-purpose SRS builder with thoughtful mobile polish.

| Layer | What is in the current build |
|---|---|
| **Library** | Decks, cards, custom multi-field templates, in-deck search, CSV/JSON import and export, orphan-card recovery |
| **Review** | Daily review and freeflow practice; flip a card, then self-rate Again / Hard / Good / Easy; SM-2 scheduling; swipe gestures; reverse mode; haptics, progress, confetti |
| **AI** | Bring-your-own DeepSeek key; generate five “Daily Words” from the last three recently reviewed cards and an average-interval proxy for level; optionally generate an example sentence during practice |
| **Progress** | Due count, cards reviewed today, streak, “mastered” share, average ease, total cards and decks |
| **Platform** | Expo / React Native, local SQLite, English/Chinese UI, light/dark themes, daily local reminder |

### What is genuinely good

- **Local-first ownership.** The SQLite library works offline, data is exportable, and templates already handle fields such as Hanzi, pinyin, and translation. This is a real foundation for personal relevance and trust.
- **A flexible content model.** Templates and import mean the app is not locked to one curriculum. That can become the “bring your own world” advantage rather than a niche builder feature.
- **A compact, well-crafted practice surface.** Flip, swipe, haptics, confetti, progress, and reminders are good raw materials. The problem is what the loop measures, not whether it feels good.
- **Sensibly opt-in AI.** Requiring a user key and previewing generated words before adding them is a sound privacy and control posture for experimentation. The next step is to move AI inside the learning loop without letting it become the authority.

### What the code says about learning today

The current loop is effectively:

```
build/import deck → see how many cards are due → flip → self-rate 0/2/3/5
→ overwrite one review row with an SM-2 result → repeat
```

A separate side loop generates vocabulary:

```
last three cards + average interval → generate words → keep five → preview → add to deck
→ generation never observes what the learner does with them
```

That is a memory-review tool with an AI suggestion box, not yet a language-learning system. The most consequential findings from the code audit are:

1. **It quizzes before it teaches.** A new user with no cards has nothing to study. The app assumes the learner already understands the material; for a beginner, there is no first lesson. The AI Daily Words flow is the only attempt to supply content, and it produces a word list, not a lesson.

2. **Recognition is the only evidence.** The learner reads a prompt and self-rates. There is no typed answer, listening task, spoken answer, grammar-in-use check, or conversation. Reverse mode changes what is displayed, but recognition and production share the same review row, so “I understand it” and “I can say it” cannot be distinguished. See `src/screens/PracticeScreen.tsx:601-613,645-723`, `src/models/types.ts:15-44`.

3. **The rating scale currently gives false feedback.** The four buttons show static labels of `<1m / ~1d / ~3d / ~7d`, but they do not reflect the actual schedule: first-time Good and Easy both produce a one-day interval, second-time both produce six days, and Hard maps to quality 2, which takes SM-2’s failure branch and resets repetitions without requeueing the card. Again does requeue it in-session, yet its stored next-review date is tomorrow and the UI never explains the difference. See `src/utils/spacedRepetition.ts:10-42`, `src/i18n/translations/en.json:110-113`, `src/screens/PracticeScreen.tsx:650-718`.

4. **A lapse can be accidentally erased in the same session.** After Again re-queues a card, the in-memory card still carries its pre-lapse ease, interval, and repetitions. A later Good on that same card can compute from the old state and write a long interval. Write failures are swallowed. See `src/screens/PracticeScreen.tsx:248-264`, `src/utils/practiceSession.ts:79-99`.

5. **There is no review event history.** `reviews` stores one mutable row per card. It replaces the prior result each time and never records the grade, latency, prompt, direction, or whether a hint was used (`src/storage/database.ts:51-60,409-422`). True retention, learning curves, leech detection, and outcome comparisons cannot be computed after the fact.

6. **The visible progress metrics are snapshot artifacts.** “Reviews today” counts cards last touched today, not attempts; Again repeats do not add to it. The streak is derived from distinct current rows, so reviewing the same card every day does not produce a truthful multi-day history. “Mastered” means only “interval > 21 days”; average ease is displayed as a `×` multiple and has no learner meaning. See `src/storage/database.ts:528-587`, `src/screens/HomeScreen.tsx:760-768`.

7. **The scheduler has no notion of workload or priority.** Unseen cards are due immediately because their default date is 1970; new and review cards are pooled and sampled with `ORDER BY RANDOM() LIMIT 50` (`src/storage/database.ts:57,328-343`). There is no daily new-card budget, no forecast, no overdue triage, and no way to protect tomorrow from today’s enthusiasm.

8. **AI is ungrounded and outside the loop.** Daily Words use the last three recently reviewed cards, an average interval as a proficiency proxy, and exact front-text matching for duplicates. They do not use goals, errors, CEFR level, grammar needs, or outcomes. Example sentences use only `front_text`, always request pinyin, are not saved, and disappear on advance. See `src/utils/dailyWords.ts:5-186`, `src/utils/ai.ts:58-94`.

These findings matter beyond bug-fixing. An adaptive coach cannot learn from a model that forgets every attempt, confuses recognition with production, and reports activity as ability. **Trustworthy evidence is the first feature.**

---

## 2. The product thesis

### What “fastest and most useful progress” must mean

- **Fast** = shortest time to a usable capability. The first session should end with the learner able to say or understand something they could not do before. Later sessions should spend minutes where expected learning gain is highest, not merely where a due counter points.
- **Useful** = the capability is tied to a real thing the learner wants to do, and it survives contact with a new situation: a different voice, another phrasing, a surprise follow-up.
- **Actually improving** = we can show it later, unprompted, in a changed context. Familiarity after seeing an answer is not progress. Nor is a larger completed-review count.

This is not “faster flashcards.” Throughput is the wrong target. A learner can complete 300 reviews and still freeze at a café. The product should optimise **learning gain per minute toward a real use**, with retention as a constraint rather than a vanity number.

### The central design idea

A flashcard is a review format, not a teaching method. “Knowing” one item is not one thing:

- recognising `la cuenta` when reading is different from hearing it in a noisy restaurant;
- understanding it is different from recalling it under pressure;
- recalling it is different from asking for it politely as a full sentence;
- doing it once is different from doing it next week, in a different situation.

So the atomic object should not be a card with a single schedule. It should be a **capability**: *what the learner can do, with which language, in which context, through which modality*. For example:

> **Can do:** ask for the bill in a café.
> **Evidence:** heard `la cuenta, por favor` and understood; produced `¿Me trae la cuenta, por favor?` in a new roleplay without a hint; recognised it again seven days later in a different voice.

A capability has multiple evidence channels — recognition, listening, cued recall, written/spoken production — and mastery is a claim supported by performance, not by a single self-rating. One card or content item can feed several capabilities, and a learner’s library can stay personal while the app grows a model of what they can actually do.

### The coaching loop

Every meaningful session should close this loop:

| Step | What the learner does | What Linguivity does | Evidence produced |
|---|---|---|---|
| **Aim** | Chooses or accepts a near-term can-do | Picks one valuable target from goal + current skill + time available | Goal, baseline, planned capability |
| **Encounter** | Understands a short, level-appropriate moment of meaning: mini-dialogue, audio, sign, message | Supplies audio/text at the right level, with just enough support | Comprehension response, replays, hints |
| **Notice** | Notices one or two useful words/chunks | Points out sound, form, and purpose in context | Item exposure and explicit check |
| **Use** | Responds to a real situation by speaking or writing | Presents an unpractised prompt; does not let recognition stand in for recall | Objective or rubric-scored attempt, latency, help used |
| **Refine** | Tries again after one precise correction | Gives the smallest useful feedback: what worked + one change; fades support | Error type, retry result |
| **Return & prove** | Meets the capability again later in a changed context | Schedules it, interleaves it with other skills, and requires independent success | Delayed transfer evidence; updated mastery with uncertainty |

The six steps are the product. Features earn their place by making one of them faster, more accurate, or more motivating.

### Five principles, with product tests

| Principle | What it means | Product test |
|---|---|---|
| **Start with a job, not a deck** | Onboarding begins with a real goal and a time budget. Library building is for people who want it, not the entry price for everyone. | Could a motivated beginner reach a useful first phrase without creating a deck or supplying an API key? |
| **Teach before you test** | Memory review is preceded by meaning-rich encounters and just enough explanation. | Does a brand-new item arrive in context before its first recall attempt? |
| **Make production the default evidence** | Listening, writing, and speaking are normal parts of practice, with recognition used as a stepping stone. | If a learner can only recognise a card, would the app honestly say they cannot yet produce it? |
| **Spend each minute where it matters most** | The planner weighs goal value, expected gain, forgetting risk, and time cost; it limits new material and prevents review debt. | Can the learner see *why this now*, and does the plan fit their actual ten minutes? |
| **Show proof, not activity** | Progress is stated as can-do capabilities with evidence; streaks and counts are supportive diagnostics. | Does every “you’re improving” claim link to a real, recent performance in a new context? |

### Why this is the right bet

The evidence supports a plural learning loop, not one clever algorithm:

- **Retrieval plus spacing** reliably improve durable memory, but spacing effects vary by task and interval and do not guarantee fluent use ([Adesope et al., 2017](https://doi.org/10.3102/0034654316689306); [Kim & Webb, 2022](https://doi.org/10.1111/lang.12479)).
- **Input is necessary but not sufficient.** Extensive reading produces gains, but production improves most when learners actually produce meaningful language ([Sangers et al., 2025](https://doi.org/10.1007/s10648-025-10068-6); [Morgan-Short & Bowden, 2006](https://doi.org/10.1017/S0272263106060025)).
- **Feedback, retry, and interleaving** help, especially when learners must repair an answer; more practice alone is not the active ingredient ([Li, 2010](https://doi.org/10.1111/j.1467-9922.2010.00561.x); [Nakata & Suzuki, 2019](https://doi.org/10.1111/modl.12581); [Macnamara et al., 2014](https://doi.org/10.1177/0956797614535810)).
- **Recognition and production diverge.** Delayed form recall is weaker than receptive knowledge, so the app should assess and report them separately ([Webb et al., 2020](https://doi.org/10.1111/modl.12671)).
- **AI personalisation is not automatically learning.** Content quality and overreliance are real risks; evaluate generated material and check delayed outcomes ([Lee et al., 2025](https://doi.org/10.1080/10494820.2025.2498537); [López-Solà et al., 2026](https://doi.org/10.1017/S0958344026100639)).

These are design implications from the literature, not a claim that one particular intervention has been proven as an app. The [learning evidence brief](learning-evidence-brief.md) has the sources, caveats, and concrete experiments behind them.

---

## 3. The experience: one coach, three surfaces

### Today — the next best ten minutes

Replace the due-count hero with a single clear mission derived from the learner's goal, time, and memory state:

- **Goal and time:** “Travel Spanish · Order at a café · 10 min.”
- **One primary action:** Start plan.
- **Transparent reason:** “You're two steps into Café basics. *Para llevar* is due, and listening is your weakest edge.”
- **Plan shape:** Hear 2 min → Use 5 min → Prove 3 min.
- **Path context:** Greet & order ✓ · Order at a café ● · Ask for the bill ○.

Due cards still exist, but they are woven into the plan and shown as a secondary “review health” item. A learner with 400 overdue cards is not shown a guilt-inducing wall; the planner proposes a triage that fits today and protects tomorrow. Nothing in the primary flow should require deck-building or an external API key.

### Practice — from flip to a real attempt

The practice player should support a small, deliberate set of formats that give different evidence:

1. **Hear it** — play a short clip or phrase and ask for the meaning or gist; replay is transparent and tracked. Start with 2–3 second utterances and one question, not a podcast.
2. **Recall it** — type the word/phrase, complete a cloze, or build a sentence from chunks. Accept reasonable alternatives and minor typo tolerance; log what was accepted. Self-rating remains a fallback for open recall, using real computed intervals.
3. **Say it** — respond to a situation aloud. In the first release, record, play back, and compare with a model using a short self-check; in the next, add transcript/intelligibility feedback and a retry loop. Correct one high-leverage thing at a time (for example, final-syllable stress), not every phonetic imperfection.
4. **Use it in a situation** — a brief roleplay or message task with a surprise turn. This is the transfer test, not the first exposure. Initial versions can be scripted branching dialogues; AI roleplay comes after the evidence model can score and store what happened.

Keep the number of exercise formats tight at first. Variety is useful when it changes the evidence; it becomes noise when it is cosmetic.

### Progress — the can-do path

A simple, honest profile replaces the aggregate dashboard as the main progress experience:

- **Capability list:** Greet & order — Independent · Order at a café — Independent · Ask for the bill — Growing · Change an order — Next.
- **Evidence:** every status opens to the attempt that earned it (“Ordered a coffee and handled *¿Para llevar?* in a new roleplay on 20 Dec; no hints”).
- **Modalities:** understanding, speaking, reading, and writing are separate enough to reveal the common “I know the words but can't speak” gap.
- **Next proof:** “First return: in three days, in a new café roleplay.”
- **Retention health:** a small, explainable view of what is at risk of being forgotten and what the next week's workload looks like. No “average ease ×2.5.”

Mastery labels should be defined operationally, not by feel. A workable starting ladder is:

1. **Seen** — encountered in supported context.
2. **Recognised** — got it right in a familiar receptive task.
3. **Recalled with support** — produced it with a hint or after a model.
4. **Used independently** — succeeded in a new context with no hints.
5. **Maintained** — succeeded again after a meaningful delay and in a changed situation.

Only steps 4 and 5 count as “can do” wins. Self-report can inform confidence, but not override performance evidence.

### What happens to the current app?

- **Home → Today:** the due ring becomes a supporting review-health element, not the main character.
- **Practice → mixed player:** the flip remains for open recall, but typed, listening, speaking, and situational attempts sit alongside it. Dynamic interval previews come from the real scheduler.
- **Decks → Library:** the builder, templates, import/export, and custom content stay as a power-user surface and the “bring your own world” foundation. They are no longer the default first-run experience.
- **Daily Words → Stretch:** suggestions are tied to the current goal and pulled into a session as context, audio, and a first-use task. Each accepted item gets a real capability to track, not just a new card.
- **Stats → Can-do path & learning health:** activity counts become an “under the hood” view. The learner-facing story is what they can do now and what they will do next.
- **Settings → Goals, time, data, AI:** add target language/proficiency context, daily time budget, and clear AI/privacy controls. Keep the local-first data ownership and BYO-key option.

---

## 4. The model that makes it possible

The current schema is a good content library. It needs an evidence layer around it, not a rewrite.

### Keep content and learning state separate

- **Content (“what is worth learning”):** cards/notes remain, with examples, audio, sense distinctions, and tags. Add structured roles to fields where possible: prompt, answer, reading, translation, audio, example. A card can be a simple word, a sentence, or a note with several fields.
- **Capabilities (“what the learner can do”):** a target × skill × direction, such as *ask-for-the-bill / spoken production / polite request*. Add generated prompt variants and context labels.
- **Attempts (“what happened”):** append-only events. At minimum: item/capability, session, timestamp with local offset, exercise format, direction/modality, answer, objective score or self-rating, latency, hints used, prior/next schedule state, algorithm version, and whether the context was new. Never overwrite this history.
- **State (“what we currently believe”):** the existing `reviews` table becomes a derived snapshot per capability (or per capability/direction), not the source of truth. Schedule memory strength for recognition and production separately when the evidence warrants it.
- **Plans and goals:** goal, time budget, chosen can-dos, planned sessions, and completion. A planner can then explain its choices.
- **Generative provenance:** for AI-supplied examples or suggestions, store model/prompt version, validation result, and whether the learner accepted, edited, or rejected it. That makes quality measurable.

### A practical first data shape

| New concept | Why it is needed | Minimal first version |
|---|---|---|
| `review_events` | All retention, accuracy, streak, and learning metrics; auditability | Append every daily/freeflow attempt with the data above |
| `capabilities` | Distinguish recognition, listening, speaking, writing; link to content | Start with 4 skill labels and item links for the flagship pack |
| `capability_state` | Separate schedules and mastery estimates per skill | Derived from events; start with SM-2-style scheduling and a simple mastery ladder |
| `goals` / `session_plans` | Goal-led planning and new-card/workload budgets | One active goal, daily time budget, planned sessions |
| `can_dos` / `evidence` | Human-readable progress claims tied to proof | Curated can-do statements for the flagship pack; link attempts to them |
| `examples` / media | Context and listening are content, not an afterthought | Structured example text, translation, audio URI, difficulty, source/verification state |

Do not build a large ontology before there is data. A small set of capabilities attached to curated content is enough to test the model. AI-generated variations can then be validated against curated anchors rather than inventing the curriculum from scratch.

### The scheduler and planner are different things

The scheduler answers: *When should this capability be revisited so the learner is likely to remember it?* The planner answers: *Given this learner's goal, time, current memory, and energy, which activity is the best use of the next ten minutes?*

They should be separate. The planner might choose a due listening item because it is at risk, a new café phrase because it unlocks the goal, and a quick production retry because yesterday's error is not yet fixed. It should consider:

- **expected gain:** how much the capability matters to the goal times the size of the gap;
- **forgetting risk:** what is due, fragile, or likely to decay before its next real use;
- **interleaving and variety:** avoid hammering one item or one modality; mix old and new;
- **workload:** cap new cards against tomorrow's projected reviews and triage overdue items rather than dumping them;
- **effort and time:** fit the plan into the stated budget, with a shorter fallback.

It should explain the choice in one sentence and let the learner override it. That is both a trust feature and a research instrument: overrides reveal where the model is wrong.

### How AI earns its place

AI is most useful when it is bounded by the learner model and the curated library:

- generate **new contexts and variations** for already verified items (another voice, a different café, a surprise question);
- produce **feedback and explanations** about a learner's actual response, anchored to the target and error taxonomy;
- turn **learner-owned content** (a trip email, a menu, an article) into level-appropriate encounters and tasks;
- act as a **roleplay partner** once the app can capture, score, and schedule the evidence;
- summarise the week as a **coach**, using actual attempts rather than generic encouragement.

Guardrails: curated exemplars and dictionary data anchor factual correctness; outputs are schema-validated, deduplicated, and lightly checked; the learner can report a bad item; accepted outputs are stored so they are not paid for and regenerated on every view; and the core loop works offline or without AI. For the mainstream experience, the app should supply a managed quota and key. Bring-your-own-key can remain for enthusiasts, not be the entry gate.

---

## 5. What to build, in order

The sequence matters more than the feature list. Each phase should earn the next one.

### Phase 0 — Make the engine true (2–3 weeks)

**Outcome:** every claim the app makes about memory and activity is correct and traceable.

Ship:
- Correct the rating mapping and semantics. Decide what Again/Hard/Good/Easy mean, make Hard a successful but effortful grade (or relabel the scale), show real computed next intervals, and write tests for multi-rating chains.
- Fix stale in-session scheduling after Again and handle write failures visibly or safely.
- Add an append-only `review_events` log while keeping `reviews` as a derived snapshot.
- Derive reviews today, streak, retention, mastery, and workload from events or session records; remove or clearly label the streak multiplier until it does something real.
- Separate new from review items; add a daily new-card budget and a simple workload forecast.
- Add versioned database migrations and a trustworthy analytics/telemetry seam.
- Add tests for all of the above; the current suite passes, so protect that baseline.

**Exit criteria:** every home-screen number has a defined source and can be recomputed from history; the four rating buttons match the scheduler; a mature card rated Again then Good in one session cannot end up with the pre-lapse long interval.

### Phase 1 — Ship the ten-minute loop (4–6 weeks)

**Outcome:** a motivated new learner can go from opening the app to doing something useful in the language, without building a deck or pasting an API key.

Ship:
- A 60–90 second onboarding: target language, real goal, current comfort level, daily time budget.
- A **Today** plan and a single primary action, including a short fallback plan for busy days.
- A mixed practice player with three formats to start: **listen and choose/answer**, **type/cloze/build**, and **say it with record-and-compare + a one-point self-check**. Use objective grading wherever possible.
- One flagship language and two or three curated goal packs (for example: café/food, introductions, getting around). Each pack has level-appropriate audio, verified examples, and can-do statements. License or create the content; do not rely on generation alone.
- A session proof screen that names the capability earned, the support used, and the next return.
- Existing decks remain usable as review input; Daily Words becomes a goal-aware “stretch” suggestion inside the plan.

**Exit criteria:** time the first useful phrase; a first session is complete end-to-end offline for non-AI steps; a second-session retention check can be computed; testers can explain what they can now do.

### Phase 2 — Build the capability engine and honest proof (4–6 weeks)

**Outcome:** the app adapts to observed performance and shows a learner a credible picture of their ability.

Ship:
- Separate evidence and state for recognition, listening, and spoken/written production.
- The can-do path with evidence receipts and the mastery ladder above.
- An adaptive planner that ranks activities by goal value and forgetting risk, respects time budgets, interleaves skills, and explains itself.
- A weekly coaching report: what changed, what is slipping, what is next, with a small number of concrete recommendations.
- Better feedback on production: targeted correction, retry, error tags. Begin with typing/cloze; add speech feedback as a beta and validate it across accents.
- Bounded, managed AI inside the loop with provenance and validation; keep an offline core.

**Exit criteria:** the planner's choices can be traced to evidence; delayed checks change mastery estimates; retention and workload do not regress under adaptation; learners can see a capability move from “with support” to “independent.”

### Phase 3 — Take it into the world (after the loop is proven)

- Scenario missions and bounded AI roleplay with a surprise turn.
- Voice-first conversation with targeted pronunciation and intelligibility coaching.
- “Bring your world”: turn a menu, email, article, or subtitle file the learner owns into encounters and tasks.
- More languages and goal packs, built from a repeatable content pipeline with quality gates.
- Optional sync/accounts, sharing, and tutor hand-off with a learner-controlled evidence report.

Do not start with open-ended chat, a social feed, leagues, coins, a marketplace, or a dozen languages. They are expensive distractions until the core loop demonstrates transfer.

---

## 6. How we will know it works

### North-star metric

**Verified can-do wins per weekly active learner.** A win is a capability advanced to “independent” or “maintained” by a successful novel task with no hints, or by a delayed check. Repeated attempts on the same capability do not count again until the next proof.

This is harder to move than a streak and much closer to the mission.

### Learning metrics (the reason the product exists)

- **Delayed transfer rate:** share of targeted capabilities successfully used in a new context or modality at least 7 days later, unprompted. This is the primary outcome measure for pilots.
- **Learning gain per minute:** improvement on delayed novel tasks divided by practice minutes, compared within learner across conditions. Use counterbalanced items so one learner can experience both the current card loop and the new mixed loop.
- **Production share:** share of session time spent producing language (speaking/writing/typing) rather than only reviewing recognition. Target at least 40% in a standard 10-minute session.
- **First useful phrase time:** median time from first open to first unprompted, usable production in a real situation. Target under 5 minutes for the first session.
- **Retention and workload health:** 7-day and 30-day recall on due items; share of days with a manageable forecast; overdue load; new-card pacing. A planner that improves short-term accuracy while creating a 300-card backlog is not working.

### Leading product indicators

- onboarding completion and time to first practice;
- share of learners who complete a second session within 48 hours;
- share of planned sessions completed at the chosen time budget;
- can-do path movement and weekly report open/read rates;
- AI suggestion acceptance, edit, and mistake-report rates.

### Guardrails

- No increase in reported confusion, pressure, or “I’m falling behind” after the Today redesign.
- No systematic drop in delayed retention when sessions become more varied or AI-assisted.
- Speech feedback is validated across accents and does not equate accent with error; allow “skip speaking” without losing core progress.
- AI outputs are attributable, reportable, and never silently treated as fact.
- Privacy: on-device/local by default; clear opt-in for voice upload and cloud AI; export and delete remain first-class.

### What not to count as success

Cards reviewed, minutes in the app, streak length, average ease factor, AI tokens generated, and session completion alone are **diagnostics**. They can all rise while capability stays flat. They belong in the learning team's dashboard, not in a learner-facing claim of progress.

---

## 7. Risks, tradeoffs, and choices to make

**Content is the hard part.** Verified audio, translations, and examples at the right level cannot be conjured reliably at launch. Pick a narrow beachhead, curate it well, and build a repeatable pipeline. If there is no evidence about which learner to serve first, a sensible hypothesis is: *motivated adult self-learners with a near-term real-world need and roughly ten minutes a day.* Start with one language pair and a few goal packs; let existing library users keep their builder workflow. Validate the choice before expanding.

**AI can scale the wrong thing.** Ungrounded generation produces plausible errors and shallow coverage. The design should use AI for variation, feedback, and personalisation on top of curated anchors, with evaluation and user reporting. The app must still work when the model is unavailable.

**Speech is high-variance.** Recognition and pronunciation scoring vary by accent, microphone, and environment. Start with self-record/compare and transparent rubrics; add automated feedback as a beta with uncertainty stated. Never block the learning path on it.

**Good difficulty can feel less smooth.** Interleaving, varied contexts, and production are harder than flipping a familiar card. The goal is not to make practice feel effortless; it is to make the effort visible and worthwhile. Progress moments, clear reasons, and well-designed retries matter.

**Don't break the power users.** Decks, templates, import/export, reverse mode, and local data ownership are genuine strengths. Put them in a Library surface and keep the existing SRS reliable. The new default experience should sit alongside them, not delete them.

**Open product decisions before Phase 1:**

1. Which language pair and which first two or three real-world goals?
2. Where will verified examples, translations, and audio come from, and under what licences?
3. Is the mainstream AI experience managed and paid, or does the product remain BYO-key for now? What does that imply for first-run usefulness and unit economics?
4. Which speech capability is feasible in the first release: recording and playback only, on-device transcription, or server-side scoring?
5. What is the smallest can-do taxonomy that content authors and the planner can both use without turning the app into an ontology project?

---

## The one thing to protect

The current app's best asset is not its stats or its AI key field. It is that a learner can bring their own content, own it locally, and review it in a focused, tactile loop. The vision does not replace that asset. It gives it a purpose.

**Do not try to be the app with the most features, the longest streak, or the most impressive AI chat. Be the app that can tell you, with evidence, “Here is the next ten minutes that will let you do something you couldn't do yesterday — and here is proof that it worked.”**

---

## Evidence notes

This proposal turns established findings into product choices; it is not a systematic review, and the product interpretations are recommendations rather than proven effects of this app. The full brief — ten principles, claims to avoid, sources, and proposed experiments — is in [Learning evidence brief](learning-evidence-brief.md).

Key sources include [Adesope et al. (2017)](https://doi.org/10.3102/0034654316689306) on retrieval practice; [Kim & Webb (2022)](https://doi.org/10.1111/lang.12479) on spacing in second-language learning; [Morgan-Short & Bowden (2006)](https://doi.org/10.1017/S0272263106060025) on meaningful output; [Webb et al. (2020)](https://doi.org/10.1111/modl.12671) on receptive versus productive word knowledge; the [Council of Europe’s CEFR Companion Volume (2020)](https://rm.coe.int/common-european-framework-of-reference-for-languages-learning-teaching/16809ea0d4) on can-do descriptors; and [Lee et al. (2025)](https://doi.org/10.1080/10494820.2025.2498537) on the risks of generative AI in language education.
