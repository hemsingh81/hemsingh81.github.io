---
title: Ch 9 · The UI and UX review
track: Running the project
date: 2026-12-24
summary: A screen is loved in the office and fails on a windy gas plant. You learn a review cycle from sketch to live use, how to rate findings, and see one real screen before and after.
---

You know this door. It has a handle, so you pull, but the door wants to be pushed. One day somebody puts a sign on it: PUSH. Many screens have such signs too, and we call them training. After this page, you can find the wrong handle while it's still a drawing, together with the people who must open the door.

## Learning objectives

After reading this page, you'll be able to:

- Run a review cycle from the first sketch to the weeks after release
- Check a screen with ten questions, alone and in a small group
- Rate each finding from 0 to 4, so that opinions become priorities
- Check the basic accessibility rules and know which laws to ask about
- Give hard feedback on a design without a fight about taste

## In short

**UI** is what people see and touch. **UX** is what the whole task feels like, also when the network is gone. A good review looks at the task and not at the colours. It happens several times, and each time is short. You look at a sketch, a draft with all states, and the built screen. In between, three experts check alone and real users try it. Each finding gets a place, a reason and a **severity** from 0 to 4. The severity decides what is fixed first. Nobody has to win a discussion about taste. And at least once, you review at the place where the work is done.

## The story

At SteppeStar Energy, inspectors sign certificates for each system of a gas plant. NeemTree Digital has built an app for this. In Jaipur, everybody loves it. Simran, the designer, shows it on a large monitor. "Clean," says Divya, the product owner on our side.

In week 22, three inspectors use it on site for the first time. On the second day Robert, head of completions, calls.

"They are back on paper," Robert says.

"All of them?" asks Divya.

"All three. One man took his glove off eleven times for one certificate (numbers of the story). It's two degrees and windy here. Another one pressed Submit, and nothing happened. So he pressed again. Four times. Now I have four certificates for one valve."

Karan, the frontend developer, checks the code. "It *was* sent. The network was slow. We don't show that."

"How would he know?" asks Robert.

Nobody answers. Then Simran asks: "Robert, can somebody make a video? One inspector, one certificate, no comments. I want to see the hands."

The video is four minutes long. The team watches it twice, in silence. They see a thumb in a thick glove, and two small buttons side by side.

"We tested if the app works," says Arjun, the solution architect. "We never tested if *people* can work with it."

## Words you need

| Word | Simple meaning |
|---|---|
| UI | User interface: what you see, touch and read |
| UX | User experience: how the whole task feels to a person |
| Heuristic | A simple rule that is right in most cases |
| Severity | How bad a problem is, here from 0 to 4 |
| State | One version of a screen: empty, loading, error, finished |
| Usability test | You watch a real user do a real task |
| Accessibility | People with a disability can use it too |
| WCAG | The international rules for accessible web content |

## Key takeaways

- Review the **task in its real place**, not the picture on a monitor.
- Look at all **states**: empty, slow, offline, error, long text.
- Three people check **alone first**, then together.
- Severity from 0 to 4 replaces "I like it" and "I don't".
- The review ends on the built screen, not on the drawing.

## A cycle with short looks

"Seven reviews?" asks Divya. "We have a date."

"Look at the times," says Simran. "The first two together take 75 minutes. How long do we need now, to clean up four certificates for one valve?"

Follow the arrow that goes back from step 4. It hurts, but later it would hurt more:

```mermaid
flowchart TB
  A["1 Sketch review<br/>is this the right task?"] --> B["2 Draft review<br/>all states are there"]
  B --> C["3 Expert check<br/>three people alone, then together"]
  C --> D["4 Test with users<br/>watch, do not help"]
  D -->|big finding| B
  D -->|small findings| E["5 Handoff talk<br/>design and development"]
  E --> F["6 Check the built screen<br/>on the real device"]
  F --> G["7 Look again<br/>two weeks after release"]
  G -.-> A
```

The time limits are short on purpose, and nobody has to sit in all seven:

| Look | Who | Time limit | You get |
|---|---|---|---|
| 1 Sketch | Designer, product owner, one user | 30 min | The steps of the task |
| 2 Draft | The same, plus a developer and a tester | 45 min | A list of missing states |
| 3 Expert check | Three people, not the designer alone | 60 min alone, 45 min together | Rated findings |
| 4 User test | Designer and one person who writes; 5 users | 30 min per user | What really stops people |
| 5 Handoff (design goes to development) | Designer, developer, tester | 30 min per screen | Shared picture of all states |
| 6 Built screen | Designer and tester, before "done" | 20 min per screen | Differences fixed in the same sprint |
| 7 After release | Product owner, support | 30 min | Topics for the next sketch |

The architect helps in looks 2 and 5. For example, the silence after Submit wasn't a mistake in the drawing. It was a slow network that nobody had planned for.

> **Limit:** don't use all seven looks for a small text change. Take 2 and 6. For a new task or a new place of work, take all seven.

## Ten questions for the expert check

Jakob Nielsen and Rolf Molich developed general rules for such checks in 1990. Nielsen refined them in 1994. Here are the ten rules as simple questions. The first one alone explains the four certificates from the story:

| No. | Ask this about the screen |
|---|---|
| 1 | Can I see what is happening now? |
| 2 | Does it use the words of the people who work here? |
| 3 | Can I go back or undo? |
| 4 | Is the same thing always named and placed the same way? |
| 5 | Does it stop me before I make a mistake? |
| 6 | Can I choose, or do I have to remember? |
| 7 | Is there a quick way for people who do it all day? |
| 8 | What can be removed? |
| 9 | Does an error say what happened and what to do? |
| 10 | Can I find help at the moment when I need it? |

This is how you do it. Each person goes through the task once to learn it. In the second pass, each writes findings. **No talking until all three are ready**, because the first voice changes the others. For example, if Simran says "the colours are fine", nobody looks at the colours again. Then put the lists together.

Write a finding like this: *place, what happens, who it hurts, which question*. For example: "With gloves, people hit Cancel in place of Submit, and the entry is lost."

Karan's first finding is shorter: "The button is ugly."

"Who does it hurt?" asks Simran.

Karan thinks about it. "Me." It goes off the list.

> **Mini-challenge:** you have only 20 minutes and one screen. What do you do?

<details><summary>Answer</summary>

Take the real device. Do the main task once, then without network, then with a wrong value. Finish with keyboard and contrast.

</details>

## Give each finding a severity

The scale from Nielsen Norman Group goes from 0 to 4. Ask: how often does it happen, how hard is it, and does it come back every time? For example, a spelling mistake in the help text is a 1. A wrong unit next to a pressure value is a 4.

| Severity | Meaning | Our rule by average |
|---|---|---|
| 0 | Not a problem | Close it |
| 1 | Cosmetic | Below 1.5: only if there is time |
| 2 | Small | 1.5 to 2.4: plan it |
| 3 | Big | 2.5 to 3.4: this sprint |
| 4 | Must be solved before release | 3.5 and more: stop the release |

Three people rate alone, and you take the average.

"Why three?" asks Swati, who leads the testing. "I find mistakes all day. Ask me."

"That's the reason," says Simran. "For you, everything is a 4."

One rating alone isn't reliable, and this is true for everybody. But one question comes before all numbers:

```mermaid
flowchart TB
  A["New finding"] --> B{"Does it break a law,<br/>a contract or safety?"}
  B -->|yes| C["Fix before release<br/>the average does not matter"]
  B -->|no| D["Three people rate alone"]
  D --> E{"Ratings two or more<br/>points apart?"}
  E -->|yes| F["Talk, or watch a user"]
  F --> D
  E -->|no| G["Average decides the order"]
```

> **Mini-challenge:** three people rate the same finding 1, 1 and 4. The average is 2.0, so "plan it". Is that right?

<details><summary>Answer</summary>

Not yet. The ratings are far apart. Ask the person with the 4 to show the case. Then rate again.

</details>

## Watch real users

Take people who really do this work. Give them a task and not instructions. Say it word for word:

- At the start: *"We're testing the screen, not you. If something is difficult, that's our mistake. Please say aloud what you think."*
- The task: *"This valve failed the pressure test. Please record that."* Don't say "press the red button".
- When they stop: count to ten in silence. Then ask: *"What did you expect here?"*

The silence is the hardest part. In the first test, Divya holds it for six seconds and then points at the button. "Good," says Simran. "Now we know that *you* can find it."

Do you want to film, as in the story? Ask the person and the site first. Many plants don't allow cameras or normal phones in some areas. Film the hands, not the face, and say who will see the video and when you delete it.

How many people? Five per round is common advice for small, repeated tests. A 2003 study compared many random groups of five. On average a group found 85% of the known problems, but the weakest group found only 55%. So plan two rounds, and fix things in between.

> **Limit:** five users tell you *what* goes wrong, not *how often*. For a number such as "80% finish without help", Nielsen Norman Group says at least 20 users.

## Accessibility is part of the review

"Is this for us?" asks Karan. "Our inspectors have good eyes."

"Come here at noon," says Robert on the phone. "With the sun on the screen, nobody has good eyes."

Some people see badly, some can't use a mouse, some stand in bright sun. The same rules help all of them. They're in **WCAG 2.2**. Start with these five:

| Check | Rule of thumb | WCAG level |
|---|---|---|
| Contrast of normal text | At least 4.5 to 1 | AA |
| Colour | Never the only sign; add a word or a symbol | A |
| Keyboard | Everything works without a mouse | A |
| Focus | You can see where you are | AA |
| Size of touch targets | At least 24 by 24 CSS pixels, with some exceptions | AA |

24 pixels is a minimum for the web. A thick glove needs much more, so test with the glove.

**Which law?** Ask the client's legal team, and write the answer into the contract. Starting points:

- **US states and cities:** the rule under ADA Title II asks for WCAG **2.1** AA. The dates are 26 April 2027 (50,000 people or more) and 26 April 2028 (smaller places). They were moved once already, so check again.
- **US federal agencies:** Section 508 asks for WCAG **2.0** AA.
- **European Union:** the European Accessibility Act has applied since 28 June 2025. It covers, among others, online shops and banking services for consumers. There are transition periods and exceptions, and each country has its own law for it.

Automatic tools find only a part of the problems. The technical side is in [accessibility for Angular](#ng-a11y-i18n) and [for React](#react-a11y-design-system).

## Hard feedback on a design

Speak about the user and the task, not about the designer:

| Hard to hear | Same point, better |
|---|---|
| "I don't like it." | "The inspector looks for the status first. I needed five seconds to find it." |
| "The developer ruined my design." | "Two spaces and the error text are different. Shall we go through it together?" |
| "This is wrong for our users." | "In the video, two of three stopped here. What could we try?" |

And when a powerful person wants something harmful, for example a bigger logo: *"We can make the logo bigger. Then the Submit button moves off the first screen. May I show you both on the tablet, and you decide?"* More in [feedback](#daily-feedback).

## A worked example

Simran, Karan and Swati check the certificate screen. Each works alone for one hour, with a tablet, a work glove and the video.

**The screen before**

Don't scroll yet. How many problems can you find alone?

```text
+--------------------------------------------------+
| Certificate 0417-22                              |
| Status:  (o)              <- only red or green   |
| System no.  [          ]                         |
| Pressure    [ enter val ] <- light grey hint     |
| Remark      [                              ]     |
|                          [Cancel][Submit]        |
| Error 4012: validation failed                    |
+--------------------------------------------------+
```

**The findings** (ratings: Simran, Karan, Swati)

| No. | Finding | Question | Ratings | Average |
|---|---|---|---|---|
| A | After Submit on a slow network, nothing is shown. People press again and create doubles | 1 | 4, 4, 4 | 4.0 |
| B | Buttons are 20 pixels high and touch each other. A glove hits Cancel, and the entry is lost | 5, 3 | 4, 4, 3 | 3.7 |
| C | "Error 4012" doesn't say which field is wrong | 9 | 3, 3, 2 | 2.7 |
| D | Status is only a red or green dot | 1 | 3, 2, 3 | 2.7 |
| E | Hint text has a contrast of 2.5 to 1. In the sun it's invisible | 8 | 2, 3, 2 | 2.3 |
| F | The system number is typed, although the tablet knows it | 6 | 2, 2, 3 | 2.3 |
| G | "Remark" here, "Comment" on the next screen | 4 | 1, 1, 2 | 1.3 |

And one good point, because a review also says what must stay: *the photo button is large and worked with gloves each time.*

**The decision** takes 40 minutes. A and B stop the trial. C and D go into this sprint. E has only 2.3, but it misses the contrast rule that the contract asks for, so it moves up too. F is planned. G waits.

For A, a better text isn't enough. Arjun adds storage on the tablet and a fixed ID for each certificate. If the same one arrives twice, the server keeps one.

**The screen after**

```text
+--------------------------------------------------+
| Certificate 0417-22        System 0417 (filled)  |
| Status:  X REJECTED                              |
| Pressure in bar                                  |
| [ 160 ]                                          |
|   ! Allowed: 0 to 16. You typed 160.             |
| Remark   [                                 ]     |
|                                                  |
| [ Back ]                    [   SIGN AND SEND  ] |
| Saved on this tablet. Will be sent when online.  |
+--------------------------------------------------+
```

The two buttons are now 64 pixels high and far apart. The hint text has a contrast of 7 to 1.

**The test** in week 24: five inspectors, with gloves, outside. Four finish without help. One doesn't notice the line "Saved on this tablet" and asks if it was sent. So the line gets a symbol and moves above the button.

The next week the three inspectors use the app again. Robert's message is short: "For this certificate, nobody asks for paper." Two things are left. At noon, the sun reflects on the tablet, and no design can solve that. Robert orders covers. And finding G is still open: one screen says "Remark", the next one says "Comment". Simran sees it every day.

**The checklist to copy**

```text
UI AND UX REVIEW   Screen: ________   Task: ________   Date: ______
Real place: who, where, device, light, gloves, noise, network
States
[ ] empty  [ ] loading  [ ] error  [ ] offline  [ ] done
[ ] very long text  [ ] no permission  [ ] pressed twice
Task
[ ] The user knows what to do first, without help
[ ] Errors say what happened and what to do
[ ] Nothing is lost when the user goes back
Accessibility
[ ] Contrast 4.5 to 1   [ ] not only colour   [ ] keyboard only
[ ] focus visible       [ ] targets big enough for this place
Built screen
[ ] Same as the draft, on the real device, in all states
FINDING: place / what happens / who it hurts / severity _ _ _ = __
Keep: what works well and must stay
Decision by: ________   Next look: ________
```

## What goes wrong

"We'll do accessibility at the end." It sounds like a plan, and it's line three:

| Mistake | What you see | What to do |
|---|---|---|
| Only the perfect state is drawn | Developers invent the error texts | Ask for all states in look 2 |
| The review becomes a talk about colours | 30 minutes, no finding | Start with a task and a user |
| Accessibility comes at the end | Many expensive changes before release | Five checks in every draft |
| Findings have no owner | The same list next quarter | Severity, owner and sprint for each one |

## Say it in an interview

**How do you review a user interface?**

> "I begin with the task and the place: who does this, where, and on which device. Then I look at all states, also slow network and errors. Three people check the screen alone against known rules and rate each finding from zero to four. The average gives the order of work. After that we watch about five real users, and we fix the big points before the next round. At the end I check the built screen on the real device."

Put your own example here: a screen that worked in the office and failed in real use.

**The client wants a design change that hurts users. What do you do?**

> "I don't argue about taste. I ask what the change should achieve, because there is often a good reason behind it. Then I show both versions with the real task, if possible with a user or a short video. I say clearly what the user loses. If the client still wants it, the client decides. I write down the risk, and I suggest a date to look at the numbers again."

Put your own example here: a wish from a senior person, and how you showed the effect.

**What does an architect have to do with UX?**

> "More than people think. If a user presses a button four times, maybe the text is bad. But maybe there is no offline storage, or the service is slow, or the server can't recognise a double request. Those are design decisions of mine. So I join two reviews: the draft with all states, and the handoff. I ask what happens without network, and what the user sees when another system fails. Then we choose a solution that helps both sides."

Put your own example here: a UX problem that you solved with a change in the architecture.

## Check your understanding

**1. Why do the three people first work alone?**

<details><summary>Answer</summary>

The first voice changes what the others see. Separate lists together find more.

</details>

**2. Finding E had an average of only 2.3. Why was it fixed early?**

<details><summary>Answer</summary>

It broke the contrast rule in the contract. Law, contract and safety come before the average.

</details>

**3. What do five users tell you, and what not?**

<details><summary>Answer</summary>

They show what goes wrong. They don't give a reliable percentage. For numbers, plan at least 20.

</details>

**4. What is missing if a design shows only one picture per screen?**

<details><summary>Answer</summary>

The other states: empty, loading, error, offline, long text, no permission.

</details>

## Self-check

- Have I ever watched a real user of my current system for ten minutes?
- Which screen in my project has no drawn error state?
- Can I do the main task of my system with the keyboard only?

## Sources

- Nielsen Norman Group: [ten heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [how to do the expert check](https://www.nngroup.com/articles/how-to-conduct-a-heuristic-evaluation/), [severity](https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/), [number of users](https://www.nngroup.com/articles/how-many-test-users/).
- [Human Factors International on Faulkner's 2003 study](https://www.humanfactors.com/newsletters/enough_is_enough.html): 85% on average, 55% in the weakest group of five.
- [WCAG 2.2, W3C](https://www.w3.org/TR/WCAG22/): contrast, colour, keyboard, focus, target size.
- [First steps for the ADA Title II web rule](https://www.ada.gov/resources/web-rule-first-steps/) and [Section 508 conformance](https://www.section508.gov/develop/applicability-conformance/). [European Accessibility Act, European Commission](https://commission.europa.eu/strategy-and-policy/policies/justice-and-fundamental-rights/disability/union-equality-strategy-rights-persons-disabilities-2021-2030/european-accessibility-act_en), and its [start date, AccessibleEU](https://accessible-eu-centre.ec.europa.eu/content-corner/news/eaa-comes-effect-june-2025-are-you-ready-2025-01-31_en), a centre of the European Commission.
