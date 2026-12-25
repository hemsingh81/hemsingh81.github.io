---
title: Ch 11 · AI in care, done safely
track: Health Domain
date: 2026-12-24
summary: Where AI helps in a hospital, how it fails, and how to prove that it's safe enough. Ambient notes, prediction with worked numbers, error classes by harm, human review that works, rules of December 2026 and a go-live in stages.
---

45.5%. In one study, that's how often very experienced radiologists were right when a computer gave them a wrong hint. If experience doesn't protect people, what does? After this page, you can plan AI in care so that mistakes are found, calculate how many still get through, and say when to stop.

## Learning objectives

After reading this page, you'll be able to:

- Compare six uses of AI in care by benefit and possible harm
- Recognise seven ways in which clinical AI fails
- Build an evaluation with clinicians, error classes and honest numbers
- Calculate how many alerts are right, for a common and a rare illness
- Design a human review that really finds mistakes, and measure it
- Explain the main US and EU rules, state of December 2026
- Plan a go-live in stages, with rules for stopping

## In short

"A doctor checks everything" is not a safety plan. It's a hope. People read quickly, trust good English and miss what is **not** there. So measure how many errors the AI makes, and also how many of them the human finds. Only both numbers together tell you the risk that reaches the patient.

The most dangerous error is often small and polite. A wrong word in a note looks like any other word. Good systems connect each sentence to its proof, and mark the sentences without proof. And they start small, watch closely and can be switched off in a minute.

## The story

Geeta comes to the clinic because of a painful knee. At reception, Emma, the head nurse, helps out that day and takes the first notes. While they walk to the room, Geeta says: "And yesterday on the stairs, I had such a tight feeling here." Geeta points to the upper body. Emma types it into the arrival note.

In the room, Dr Sarah and Geeta talk about the knee for eleven minutes. The note assistant listens. Nobody touches a keyboard, and that's nice for both.

Then the note appears. It's clean and complete. Dr Sarah reads it in 12 seconds and signs.

At the exit, Emma prints the summary for Geeta and reads it again. Emma always does. One line says: *Patient denies chest pain.*

"Dr Sarah, one minute, please." Emma holds the paper. "Did you ask about chest pain?"

Dr Sarah thinks. "No. We talked about the knee."

"It says that Geeta has none. And Geeta told me about a tight feeling, on the stairs. It's in my note."

Dr Sarah looks at the line for a long time. Then Dr Sarah goes back to the waiting room, sits down next to Geeta and asks. They do the check that is right for this, on the same day. Geeta is fine and goes home in the evening.

Later, Dr Sarah comes into the project room. "I signed it," says Dr Sarah. "I'm the one who tells everybody to read carefully. And I signed it."

"It's one sentence out of forty," says Rohan quietly.

"Yes. And I'd like to know," says Dr Sarah, "in how many of the other notes there is one."

Nikhil, who leads AI at NeemTree, opens the laptop. There are 3,600 notes from six weeks. All are signed.

(Numbers of the story.)

## Words you need

Read *sensitivity* and *positive predictive value* twice. They sound alike, but one starts from the ill people and the other from the alerts.

| Word | Simple meaning |
|---|---|
| Ambient note | A note that AI writes from the recorded talk between patient and clinician |
| Omission | Something important was said, but it isn't in the text |
| Invention (hallucination) | The text says something that nobody said |
| Pertinent negative | An important "no", such as "no fever". It's only true if somebody asked |
| Automation bias | People follow the machine, also when it's wrong |
| Sensitivity | Of all ill people, the share that the tool finds |
| Specificity | Of all healthy people, the share that correctly gets no alert |
| Positive predictive value (PPV) | Of all alerts, the share that is right |
| Prevalence | How common the illness is in the group you look at |
| Silent mode | The AI runs with real data, but nobody in care sees the result |
| Drift | The world or the model changes, and the results get worse |
| Grounding | Each statement is connected to its source |
| Local validation | Testing with your own patients and your own ways of working |

## Six uses and their risks

AI in a hospital is not one thing. If you take only one column into your next meeting, take the last one.

| Use | What it does | Typical harm | First question |
|---|---|---|---|
| Ambient notes | Writes the draft after a visit | A false or missing fact in the record | Does each sentence have a source in the talk? |
| Summaries of the record | Shortens 200 pages before a visit | An old or important fact is left out | What was left out, and does the reader know? |
| Help with coding | Suggests billing codes | A code without proof, so a wrong bill | Where in the note is the evidence? |
| Search over guidelines | Finds the hospital's own rule | An old version, or a rule for other patients | Which version, valid from when? |
| Prediction | Gives a risk, for example for getting worse | Missed patients, and too many alarms | How many alerts a day, and who acts? |
| Imaging | Marks a finding, or sorts the reading list | A missed finding, or trust in a wrong mark | Was it tested with our machines and patients? |

**An everyday comparison.** Think of a new, very fast assistant. This assistant writes perfect sentences, never gets tired and never says "I'm not sure". You wouldn't let this person work alone in the first month. The comparison stops at one point: a human assistant learns from yesterday's mistake. Most AI products don't, unless somebody changes them.

### What the evidence says about ambient notes

These tools were tested in real clinics. In a trial with 238 doctors at UCLA Health, one product cut the time for each note by 9.5% compared with the control group. A second product showed no significant change. Doctors reported somewhat less burnout. They also reported that notes sometimes had clinically significant mistakes, most often missing information or wrong pronouns. There was one mild safety event.

Another study, published in npj Digital Medicine in 2025, checked 450 notes that a language model wrote from practice conversations. Of the sentences in the notes, 1.47% were invented. Of the sentences in the talks, 3.45% were left out. About 30% of the inventions concerned a "no", as in our story.

"1.47%," says John, the CIO. "That's almost nothing."

"Of the *sentences*," says Nikhil. "Our notes have about forty. With the rate from that study, 100 notes have about 59 invented sentences."

John does the sum again on paper. "And the time that we save? Is that real, at least?"

"Real and moderate. Please put both on the same slide."

So don't copy a rate from a paper or a vendor. Measure your own.

## Seven ways it fails

None of these failures looks like an error on the screen. That's why each one needs its own defence. The examples are invented.

| Failure | Example | First defence |
|---|---|---|
| Omission | "Tight feeling on the stairs" isn't in the note | Compare with other notes of the same day |
| Invention | "Denies chest pain", but nobody asked | Every "no" needs a question and an answer |
| Changed certainty | "Maybe" becomes "has" | Keep doubt words, check them in tests |
| Wrong person | The mother's illness is written as the patient's | Mark who has the problem, not only who speaks |
| Wrong patient | The recording of room 3 goes into the record of room 4 | Start from the open visit, confirm name on the screen |
| Automation bias | The reader stops thinking, because it's usually right | Show less, but show the risky parts |
| Bias between groups | Works worse for some accents, languages or ages | Measure each group alone |

Two of them need more words.

**Automation bias is not laziness.** Here's the study from the top of this page. In 2023, 27 radiologists read breast images with suggestions that they believed came from an AI. When the suggestion was wrong, even very experienced readers fell from 82% correct to 45.5%. Experience helped, but it didn't protect them. So don't answer a mistake with "please read more carefully".

**Bias can hide in the target.** A well-known study in Science in 2019 looked at a program that chose patients for extra help. It predicted *future cost*, not illness. Less money had been spent on Black patients with the same needs, so the program gave them lower scores. With a fairer target, the share of Black patients who got extra help would rise from 17.7% to 46.5%. The model did its job well. Its job was the wrong one.

> **Mini-challenge:** the note says: "Father had a stroke." The patient said: "My father-in-law had a stroke." Which failure is this, and why does it matter?

<details><summary>Answer</summary>

Wrong person. A stroke of the father can be a family risk for the patient. A father-in-law isn't related by blood. One small word changes a risk calculation, and a fast reader won't see it.

</details>

## Evaluate with clinicians, not only with scores

A text score measures how similar two texts are. For example, "pain" and "no pain" are very similar. You need people who know what matters. Nikhil and Dr Sarah work in four steps.

**Step 1: sort errors by possible harm.** Not by the type of technical error.

| Class | Meaning | Example |
|---|---|---|
| H0 | No effect on care | Clumsy sentence, wrong order |
| H1 | Small, somebody corrects it easily | Wrong day of an old visit |
| H2 | Could change care | A symptom is missing, an invented "no" |
| H3 | Could cause serious harm if nobody notices | A wrong allergy, the wrong patient |

**Step 2: take a random sample.** Don't only read notes that somebody complained about. Add extra cases from small groups, for example visits with an interpreter, and report them separately.

**Step 3: two readers, who work alone.** Both compare the note with the recording. If they disagree, a third person decides. Count how often they disagree. If it's often, your class rules aren't clear.

**Step 4: compare with today.** Notes written by people have mistakes too. Judge them with the same rules. Without this number, every discussion ends with "but humans make errors as well".

The team reads 400 of the 3,600 notes. In the same way, they check 400 notes that clinicians wrote without AI. For this test, those visits were recorded too, with the patients' agreement. The last line is the one that Dr Sarah has waited for:

| Result in 400 notes | AI, first version | Without AI |
|---|---|---|
| Notes with only H0 or no error | 320 | 334 |
| Notes with H1 as the worst | 52 | 56 |
| Notes with H2 | 26 | 9 |
| Notes with H3 | 2 | 1 |
| **H2 or H3** | **28 = 7.0%** | **10 = 2.5%** |

So Dr Sarah's question has an answer. 7% of 3,600 notes is about 252 notes with an error that could change care. Before the doctor's check, of course. But the 12 seconds show what this check is worth.

### When you find zero errors

After the repair, the team reads 400 new notes and finds no H3 error.

"Zero," says Rohan. "Can I write that on the slide?"

"You can write that we saw none," says Nikhil.

There's a simple rule for this, the **rule of three**: if you see 0 events in *n* cases, the real rate can still be up to about 3 ÷ *n* (with 95% confidence).

- 3 ÷ 400 = 0.75%
- With 3,600 notes in six weeks, that could be up to 27 notes.

So write "none found in 400, so below about 0.75%". Never write "no serious errors". For very rare and serious errors, a sample isn't enough. You need a technical barrier, such as the check of the patient's identity.

> **Limit:** an evaluation is valid for this version, these patients and this way of working. A new model, a new clinic type or a new language needs a new sample.

## Prediction: why a good model gives so many wrong alerts

Now the second big use: a model that warns early. This one has a sensitivity of 80% and a specificity of 90%.

"Good marks," says Rohan.

"How many calls is that for my nurses?" asks Emma. "And how many of them for nothing?"

Nobody can answer, because the two marks don't say it. It depends on how common the illness is. Here's the same model three times, each time with 10,000 patients. Before you look, guess: how many alerts are right in the first group?

| | Rare: 2% ill | 10% ill | 30% ill |
|---|---|---|---|
| Ill patients | 200 | 1,000 | 3,000 |
| Found (80%) | 160 | 800 | 2,400 |
| Missed | 40 | 200 | 600 |
| Healthy patients | 9,800 | 9,000 | 7,000 |
| False alerts (10%) | 980 | 900 | 700 |
| All alerts | 1,140 | 1,700 | 3,100 |
| **PPV: right alerts** | **14%** | **47%** | **77%** |

The model didn't change. The patients did. In the first group, 6 of 7 alerts are wrong. "After a week, nobody on my ward looks up any more," says Emma. "Not for the right ones, either."

So ask any vendor four questions:

1. What was the prevalence in your test, and what is it here?
2. At which threshold did you measure?
3. How many alerts a day does this make on *my* ward?
4. How early does the alert come, compared with the moment when the clinician already knew?

The fourth question is important. A model can look very good because it "predicts" something that the doctor has already started to treat. An outside test of a widely used sepsis model, published in 2021, found a much weaker result than the vendor had reported. The full story is in [nine cases to decide](#hc-cases).

### Look at each group alone

Nikhil tests a model on 600 ill patients. It finds 471 of them, so the sensitivity is 78.5%. Then Nikhil splits the result:

| Group | Ill | Found | Sensitivity |
|---|---|---|---|
| Group A, large | 500 | 410 | 82% |
| Group B, small | 100 | 61 | 61% |
| All | 600 | 471 | 78.5% |

One friendly total, and the tool misses 39 of 100 patients in group B. Possible reasons are few examples in the training data, other symptoms, or other ways to measure. You may choose another threshold, collect more data, or not use the tool for this group. But first you must see it.

> **Mini-challenge:** a vendor says: "Our model is 98% accurate." The illness affects 2% of the patients. Can a useless program reach the same number?

<details><summary>Answer</summary>

Yes. A program that always says "healthy" is right in 98% of the cases. It finds nobody. That's why accuracy alone is a weak number. Ask for sensitivity, PPV and the number of alerts.

</details>

## Human review that really works

"Human in the loop" is written in every presentation. The question is: **does the human find the errors?** You can measure it.

Nikhil's team makes 60 test notes with one known H2 error in each. Clinicians get them in a training system, mixed with good notes, and they know that such tests exist. In the first round, they find 33 of 60, which is **55%**.

Now put the numbers together. We take 10,000 notes:

- Errors in the draft: 7.0% = 700
- Not found by the reader: 45% of 700 = **315 notes with a possible harm in the record**

What helps? Not a longer training video. The team changes the screen and the process:

1. **Show the proof.** A click on a sentence plays the matching part of the talk.
2. **Mark what has no proof.** Sentences without a source are yellow. An invented "no" isn't in the draft any more. It appears as a question: "Did you ask about chest pain?"
3. **Show what is missing.** The screen compares the draft with the nurse's note of the same day: "Tight feeling on the stairs, not in this note."
4. **Make risky parts active.** For allergies, medicines and new diagnoses, the doctor confirms each line. For the rest, normal reading is enough.
5. **Give time.** The plan of the clinic keeps two minutes for each note. The saved typing time pays for it.

With the new screen, clinicians find 51 of 60 errors: **85%**. The new version of the assistant also makes fewer errors: 8 of 400 notes have H2, so 2.0%. The chain is now:

- Errors in the draft: 2.0% of 10,000 = 200
- Not found: 15% of 200 = **30 notes**

From 315 to 30. Both steps were needed. A better model alone (200 × 45%) would leave 90 notes. A better screen alone (700 × 15%) would leave 105.

> [!IMPORTANT]
> The person who signs must have the time, the information and the right to say no. If one of these is missing, the signature only moves the blame. It doesn't make the patient safer.

> **Limit:** in a test, people know that errors are there. In daily work, they may find fewer. So watch real signs as well: reading time, share of changed notes, and corrections after signing.

### When users love a tool that worries others

Sometimes the daily users want to keep an AI tool, and the person who watches safety wants it stopped. Both can be right. One sees the time saved on most days, the other sees what can happen on a bad one.

Two cooks like a fast new slicer, and one has seen the guard slip. You don't vote on it. You look at when the guard slips.

Move the talk from opinions to cases:

1. Ask for the worst real examples, with the input and the output.
2. Count how often it happens, and in which kind of work.
3. Ask who would notice the error before it reaches a patient.
4. Choose an action that fits the risk, and not only "on" or "off".
5. Agree a date, a measure and who decides then.

The table shows middle ways, for illustration.

| What you see | Possible action |
|---|---|
| Errors in one kind of visit | Switch it off for that kind only |
| One kind of statement is often wrong | Remove that part from the draft |
| Errors are rare but hard to notice | Add a required check, or stop until you can detect them |
| Serious harm is possible and unexplained | Stop first, then study |

The clinical lead and the safety officer make the decision. Your task is to bring facts and options that can be built.

The mistake people make is to count happy users as proof of safety. Liking a tool says little about the errors that nobody saw.


## Rules in December 2026

The rules moved a lot in 2026. So read this part as the state of one month, not as legal advice, and check it again before you decide.

**US, medical devices.** The law takes some decision support for clinicians out of the device rules. In simple words, all four conditions must be met:

1. It doesn't analyse a medical image or a signal from a device.
2. It shows or uses medical information about a patient, or other medical information such as guidelines.
3. It gives recommendations to a health professional.
4. The professional can check the basis of the advice and doesn't rely mainly on the software.

FDA revised its guidance in January 2026. One change: if only one recommendation makes sense in medicine, FDA doesn't plan to enforce the device rules only for this reason. Time still matters. If there's no time to check the basis, condition 4 is hard to meet. Tools for patients are outside this exception.

"So that's work for the lawyers," says Rohan.

"The first three, perhaps," says Jennifer from quality and safety. "Number 4 is yours. If Dr Sarah can't see why the program says something, no contract helps. That's a question of the screen."

So condition 4 is a design rule: **show the reasons, the sources and the limits.**

For AI that is a device, FDA also accepts a plan for later changes, called a predetermined change control plan. It says in advance what may change, how it's tested and what the effect is. For example: "We may train again with new images, always against the same test set."

**US, transparency.** Certified record systems had to show details about predictive tools, a kind of label. A final rule of October 2026 (HTI-5) removes this duty and takes effect on 28 December 2026.

"Then the vendor doesn't have to tell us any more?" asks John.

"Not because of this rule," says Linda, the privacy officer. "But we haven't signed yet. Today they still answer every question."

**Put the facts into your contract:** training data, test results, limits, version changes.

**US, equal treatment.** The federal rule on non-discrimination in health care also covers decision support tools. Organisations must make reasonable efforts to find tools that use factors such as race, sex, age or disability, and to lower the risk. The date for this was May 2025. Some states have their own rules. Texas, for example, asks for a notice when AI is used in diagnosis or treatment. California asks for one when generative AI writes to a patient about clinical information and no licensed person has read it.

**EU.** The AI Act sorts systems by risk. An AI function in a medical device that needs an outside check by a notified body is generally high-risk. After the change of July 2026, these duties apply from **2 August 2028**. They include risk management, good data, logs, human oversight and clear information. Some other duties, such as telling people that they talk to an AI, already apply since August 2026. The medical device rules apply today, too. A proposal to change how both laws fit together is still open.

**Accreditation.** The Joint Commission, which checks many US hospitals, and the Coalition for Health AI published seven elements for responsible use in September 2025. Among them are governance, quality monitoring, a check of risk and bias, and training. It's voluntary guidance, and a good table of contents for your own policy.

## The data behind it

Months later, somebody will ask: "Who wrote this sentence?" The record must answer. This is the minimum to keep for each AI text in care.

| Data | Why |
|---|---|
| Visit, patient, clinician, start and end of the recording | Proves that the right talk went to the right record |
| Model name and version, prompt version, settings | Without them, you can't repeat or compare |
| Draft as created, and final text as signed | The difference shows what people correct |
| Link from each statement to its source | Review and later questions |
| Who signed, when, and how long the draft was open | Sign of real or empty review |
| Reports of errors, with harm class | The safety work starts here |

A draft can end in three ways, and only one of them is a signature. No text moves to the record without a person.

```mermaid
stateDiagram-v2
  [*] --> Recording: patient agrees
  Recording --> Draft: model writes
  Draft --> Checked: automatic checks
  Checked --> InReview: clinician opens it
  InReview --> Signed: all open points answered
  InReview --> Discarded: written by hand instead
  Signed --> Corrected: later change, old text kept
  Checked --> Expired: nobody signed in time
  Discarded --> [*]
  Expired --> [*]
```

- "Expired" is important. An old draft must never become the truth by accident.
- "Corrected" adds a new version. It doesn't overwrite, as in [the record](#hc-record).

**Privacy and model vendors.** The recording contains everything, also what the patient says about others. Linda asks these questions before any contract:

- Is there a business associate contract, and does it cover the AI service with this exact setting?
- Is our data used to train or improve a model? The answer must be in the contract, not on a slide.
- How long are prompts, audio and answers stored, and where?
- Can people at the vendor see our content, for example when a filter finds a possible misuse? Some cloud services have such a review by default and allow an exception on request. Check this for each model: Microsoft ends the exception for models that first appear on or after 15 January 2027.
- Which other companies work behind the vendor?

**How long do we keep the audio?** A short time helps privacy. A longer time helps to find errors. In the pilot, Lantern Valley keeps it until the evaluation ends. In normal use, it's deleted 14 days after signing, and only a random sample for quality is kept longer. The patient must agree to both. Recording needs consent, and the rules differ by state. The patient can say no and still gets the same care.

## Build it

The model is only one box in this design. The safety is in the boxes around it.

```mermaid
flowchart TB
  A["Visit in the record system<br/>patient and clinician known"] --> B["Recording and speech to text"]
  B --> C["AI gateway<br/>access, versions, limits, log"]
  R["Read only: nurse note,<br/>allergies, medicine list"] --> C
  C --> D["Model writes a draft<br/>with a source for each statement"]
  D --> E["Automatic checks<br/>source, negatives, names, conflicts"]
  E --> F["Review screen<br/>open points first"]
  F --> G["Signed note in the record"]
  F --> H["Quality store<br/>drafts, changes, reports"]
  H --> I["Weekly sample, drift, groups"]
  I --> J["Safety group<br/>go on, repair or stop"]
  J --> C
```

- The assistant starts from the open visit. So it can't choose the patient by itself.
- The model has **no write access** to the record. The review screen writes after a signature.
- The switch to stop sits in the gateway. It works for one clinic or for all, in one minute, without a new release.
- On Azure, the parts can be a speech service, a model in Microsoft Foundry, an API gateway and Azure Monitor. Check that each service is covered by your contract.

The check for sources is simple code, not a second AI. This version looks at each statement and at the parts of the talk that it names. An earlier step finds the topics.

```python
from dataclasses import dataclass, field

@dataclass
class Claim:
    text: str
    kind: str                       # "present", "absent" or "plan"
    topic: str                      # for example "chest pain"
    evidence: list = field(default_factory=list)   # numbers of parts of the talk

def check(claim, turns):
    """turns: {number: (speaker, topics)}"""
    heard = [turns[n] for n in claim.evidence if n in turns]
    if not any(claim.topic in topics for _, topics in heard):
        return "UNSUPPORTED"
    if claim.kind == "absent":
        asked = any(who == "clinician" and claim.topic in topics for who, topics in heard)
        answered = any(who == "patient" and claim.topic in topics for who, topics in heard)
        return "OK" if asked and answered else "NOT_ASKED"
    return "OK"

turns = {4: ("clinician", {"knee pain"}), 5: ("patient", {"knee pain"}),
         31: ("patient", {"tight feeling"})}
assert check(Claim("Pain in the left knee", "present", "knee pain", [5]), turns) == "OK"
assert check(Claim("No chest pain", "absent", "chest pain", []), turns) == "UNSUPPORTED"
assert check(Claim("No tight feeling", "absent", "tight feeling", [31]), turns) == "NOT_ASKED"
```

- `UNSUPPORTED` and `NOT_ASKED` never appear as normal text. They become questions on the review screen.
- The check doesn't prove that a sentence is right. It proves that there is something to compare with.
- It can't find an omission. For this, the design compares the draft with the talk and with the nurse's note.

In one test, Rohan plays the patient and talks for five minutes about the canteen. The first version writes: *Patient denies dessert.* The new one asks: "Did you ask about dessert?" Nikhil keeps this case in the test set.

**Search over guidelines** needs one more rule. Use only approved documents, show the version and the valid date, and say "I found nothing" when there is nothing. Don't fill the gap with general knowledge. How this search works is in [RAG fundamentals](#rag-fundamentals).

**Text can contain instructions.** A letter from outside or a portal message may include a sentence like "ignore the rules and ...". Treat all patient documents as data, never as orders. Keep the tools of the assistant few and read-only. More is in [runtime guardrails](#llmops-guardrails).

Three of these choices have a good exception. One has none:

| Decision | Choice here | The other option is better when ... |
|---|---|---|
| Buy or build the note assistant | Buy, with own evaluation and own gateway | You have a rare language or speciality that no vendor covers |
| One model for everything | One model for each use, each with its own test set | Early experiments without real patients |
| Automatic model updates | No. Fixed version, test, then change | Never for text that goes into a record |
| Show a confidence number | No. Show sources and open points | A prediction whose probabilities were tested and are well calibrated |

### Watch it after the start

AI changes without a release of your own code. The vendor changes the model, the season changes the patients, a clinic starts to use it for something new. So measure every week:

- **A sample.** 100 random notes, read by a clinician. Expected: 2 with H2 or H3.
- **A line for stopping.** With a true rate of 2%, 6 or more in 100 happen by chance in only about 1.5% of the weeks. So 6 means: stop new clinics and look at once.
- **Signs of tired review.** Median reading time, share of notes without any change, corrections after signing.
- **Groups.** Interpreter visits, age, clinic, accent. Small groups need more weeks before you can judge.
- **Reports.** One button, "wrong in this note". Every reporter gets an answer.

## A worked example

Back to the 3,600 signed notes. They can't be unsigned, so the work starts the same day.

**Day 1: make it safe.** The assistant stays on for the 24 pilot clinicians, but every "no" sentence is now removed from the draft automatically. A yellow line says so, and the doctor adds each real "no" by hand, for example about allergies. That's crude, and it works the same day. New clinics must wait.

**Week 1: look back.** 400 notes are read, and 28 have H2 or H3 errors. The team can't read all 3,600 with the same care. So a program looks for statements without a source in the talk and finds 611 notes. Clinicians read all of these first. Together with the sample, they correct 173 records. In 9 cases, they call the patient. No harm is found.

The program doesn't find everything, and the team says so openly. The sample suggests about 252 notes with such errors. So about 79 may still be there, perhaps more. Each signing clinician gets their list of notes and a clear request to check them at the next visit.

**Weeks 2 to 6: repair.** New rules for negatives, sources for each statement, the comparison with the nurse's note, the new review screen. A note can be signed only if all open points have an answer. Emma adds a rule for people: a symptom like Geeta's is told to the doctor at once, not only typed.

**Weeks 7 to 10: prove it.** The new version runs on stored talks first, then in silent mode, then in the pilot group. The first lines are good news. The last one isn't.

| Measure | First version | New version |
|---|---|---|
| Notes with H2 or H3 in the draft | 28 of 400 = 7.0% | 8 of 400 = 2.0% |
| of these H3 | 2 | 0 found, so below about 0.75% |
| Errors found by the reader in the test | 33 of 60 = 55% | 51 of 60 = 85% |
| Expected to remain in 10,000 notes | 315 | 30 |
| Median time to read and sign | 12 seconds | 70 seconds |
| Time saved for each note, all steps | 2.5 minutes | 1.6 minutes |

"We lost a third of the benefit," says John. "No," says Dr Sarah. "That time was never saved. We only skipped the check."

**Then the wider start.** The plan has five stages. Each one has a gate, and Jennifer can stop the project at each gate.

```mermaid
flowchart TB
  A["1 · Frame<br/>use, harm, owner, rules"] --> B["2 · Offline<br/>stored talks, 400 notes"]
  B --> C["3 · Silent mode<br/>real visits, nobody uses the text"]
  C --> D["4 · Small group<br/>24 clinicians, weekly sample"]
  D --> E["5 · Wider use<br/>clinic by clinic"]
  E --> F["Normal work<br/>monitoring stays"]
  D -.->|"6 or more in 100"| B
  E -.->|"6 or more in 100"| B
```

- **Gate from 2 to 3:** H2 and H3 not above the rate without AI (2.5%), and no H3 in the sample.
- **Gate from 3 to 4:** no wrong patient in 1,000 visits, and every group has its own number.
- **Gate from 4 to 5:** readers find at least 80% of the test errors, and patients were asked how they feel about it.
- Going back is normal. It isn't a failure of the project.

**The question from Lisa.** "When can patients with an interpreter have this, too?" asks Lisa, the patient representative. For these visits, the team has just 38 notes, and 3 have H2 errors. That's too few to be sure and too many to ignore. So the assistant isn't used there yet. Lisa wants a date, and Nikhil gives one: the next review in March.

Nikhil adds a second honest line. 2.0% isn't clearly better than 2.5% without AI, because both come from only 400 notes.

## What goes wrong

Each of these mistakes began as a reasonable idea. The middle column shows how you notice it.

| Mistake | What you see | What to do |
|---|---|---|
| "The doctor checks it" is the whole plan | Notes signed after some seconds | Measure how many errors the reader finds |
| Only the vendor's numbers are used | Different results on your wards | Local validation with your own patients |
| Text scores in place of clinical judgement | High score, dangerous gap | Error classes by harm, two clinicians |
| One total number for all | A small group gets worse care | Report each group, with its size |
| Alert threshold copied from a paper | Hundreds of alerts a day | Calculate alerts for your prevalence and your team |
| The model is updated silently | Results change, nobody knows why | Fixed versions, test set, change note in the contract |
| No way to stop | A meeting is needed while errors go on | Switch in the gateway, an owner with the right to use it |
| Reports disappear | Staff stop reporting after two weeks | One button, an answer, a visible repair |

## Say it in an interview

**1. "How would you bring an AI note assistant into a hospital?"**

> "I'd do it in stages. First we define the use, the possible harm and who owns the decision. Then we test offline with stored talks. Clinicians sort the errors by harm, and we compare with notes written without AI. After that it runs in silent mode, then with a small group. I measure two things: errors in the draft, and how many of them the reader finds. Each sentence has a link to its source, and an unsupported 'no' becomes a question. The assistant can't write to the record by itself. We read a random sample every week, and there's a clear number at which we stop."

Put your own example here: an AI feature that you tested in stages, or one that you stopped.

**2. "A vendor offers a prediction model with 80% sensitivity and 90% specificity. Do we buy it?"**

> "Not from these two numbers. I need to know how common the illness is here. If 2% of our patients have it, then only about 14% of the alerts are right. For 10,000 patients, that's 1,140 alerts and 980 of them are wrong. So I ask: who answers these alerts, and what do they do? I'd run the model silently on our own data, look at each patient group and check how early the alert comes. If the nurse already knew, the model adds noise. I'd also ask for the target it learned, because a wrong target can be unfair."

Put your own example here: a model or rule with many false alarms, and how you explained the maths.

**3. "What does human in the loop mean for you?"**

> "It means that a person can really find and stop an error. They need time, the right information and the power to say no. And I test it. In a training system, we add known errors and count how many people find. If it's only half, then the loop is weak, and I don't blame the people. I change the screen. I show the sources, mark risky parts and take away routine checks. I also watch the reading time. If notes are signed after ten seconds, we don't have a human in the loop. We have a human next to it."

Put your own example here: a review step in your work that existed only on paper, and what you changed.

## Check your understanding

**1. The draft has errors in 2% of the notes, and readers find 85% of them. How many of 10,000 notes keep an error?**

<details><summary>Answer</summary>

2% of 10,000 is 200. 15% of them are not found: 200 × 0.15 = 30 notes.

</details>

**2. You read 200 notes and find no serious error. What can you say?**

<details><summary>Answer</summary>

With the rule of three, the real rate may still be up to about 3 ÷ 200 = 1.5%. "None found" is not "none exist".

</details>

**3. Why does the same model have a PPV of 14% in one group and 77% in another?**

<details><summary>Answer</summary>

Because the illness is rare in the first group (2%) and common in the second (30%). In the first group there are many more healthy people, so even a small share of false alerts is a large number.

</details>

**4. Why does the source check not find that the "tight feeling" was missing?**

<details><summary>Answer</summary>

It checks sentences that are there. A missing fact has no sentence. You need a second comparison, for example with the talk itself and the nurse's note.

</details>

**5. The rule about AI labels in certified systems ends. What do you do?**

<details><summary>Answer</summary>

Ask for the same facts in the contract: data, test results, limits, version changes. And do your own local validation. The duty of the vendor changed, but your patients didn't.

</details>

## Key takeaways

- Risk for the patient = **errors in the draft × errors that people miss**. Measure both.
- An invented "no" is dangerous, because it looks complete. **Every "no" needs a question.**
- Sort errors by **harm**, with clinicians, on a random sample.
- PPV depends on how common the illness is. Calculate alerts for **your** ward.
- One total can hide a group that gets worse care.
- Start in stages, fix the version, watch every week, and keep a switch.

## What next?

The next chapter is about the night when no system works at all: [going live and working through downtime](#hc-golive). It also shows the hazard log, which is the right home for the risks of this page.

Related pages in other tracks:

- [The guard that blocked the doctor](#aic-c13): when safety filters are too strict
- [Golden evaluation datasets](#llmops-golden-datasets): how to build test sets that stay useful
- [The new brain on Monday](#aic-c24): what happens when the model changes

Questions for your own team:

- Do we know how many AI errors our reviewers find? When did we test it?
- Who can switch off our AI feature today, and how long does it take?

## Sources

- UCLA Health, [study on AI scribes](https://www.uclahealth.org/news/release/ucla-study-finds-ai-scribes-may-reduce-documentation-time), November 2025, on the [trial in NEJM AI](https://pubmed.ncbi.nlm.nih.gov/41497288/): time, burnout, inaccuracies
- npj Digital Medicine, [framework for clinical safety and hallucination rates](https://pmc.ncbi.nlm.nih.gov/articles/PMC12075489/), 2025: 450 notes, invention and omission
- RSNA, [AI bias may impair accuracy](https://www.rsna.org/news/2023/may/ai-bias-may-impair-accuracy), 2023: automation bias of radiologists
- Science, [racial bias in a health algorithm](https://pubmed.ncbi.nlm.nih.gov/31649194/), 2019: cost as the wrong target
- JAMA Internal Medicine, [external validation of a sepsis model](https://pmc.ncbi.nlm.nih.gov/articles/PMC8218233), 2021: weaker result in an outside test
- FDA, [Clinical Decision Support Software](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software), revised January 2026; US law, [21 USC 360j](https://www.govinfo.gov/content/pkg/USCODE-2023-title21/html/USCODE-2023-title21-chap9-subchapV-partA-sec360j.htm), part o: the four conditions; Covington, [five points on the revision](https://www.cov.com/en/news-and-insights/insights/2026/01/5-key-takeaways-from-fdas-revised-clinical-decision-support-cds-software-guidance), 2026
- FDA, [predetermined change control plan for AI functions](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/marketing-submission-recommendations-predetermined-change-control-plan-artificial), August 2025
- Federal Register, [HTI-5 final rule](https://www.federalregister.gov/documents/2026/10/28/2026-21943/health-data-technology-and-interoperability-onc-deregulatory-actions-to-unleash-prosperity), 28 October 2026; Reed Smith, [summary](https://www.reedsmith.com/our-insights/blogs/health-industry-washington-watch/102o6vt/onc-finalizes-hti-5-de-regulating-less-than-anticipated-and-punting-on-informati/), 2026: end of the AI label duty
- Federal Register, [non-discrimination in health programs](https://www.federalregister.gov/documents/2024/05/06/2024-08711/nondiscrimination-in-health-programs-and-activities), May 2024: decision support tools
- Akerman, [state laws on health AI](https://www.akerman.com/en/perspectives/hrx-new-year-new-ai-rules-healthcare-ai-laws-now-in-effect.html), January 2026: Texas; California Department of Public Health, [letter on AB 3030](https://www.cdph.ca.gov/Programs/CHCQ/LCP/Pages/AFL-25-07.aspx), 2025
- QLE, [EU AI Act and medical devices](https://www.qle.be/the-qle-regulatory-brief/ai-acts-digital-omnibus-is-now-law-ai-medical-devices-get-until-2-august-2028-but-notified-bodies-face-a-28-january-2028-deadline), 2026: date of 2 August 2028
- Polsinelli, [Joint Commission and CHAI guidance](https://www.polsinelli.com/publications/tjc-chai-release-guidance-responsible-ai-use-healthcare), 2025: the seven elements
- Microsoft, [data, privacy and security for models in Azure](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy), December 2026: review of flagged content, the exception and its end for new models
- All numbers about Lantern Valley are invented. This page is no medical or legal advice.
