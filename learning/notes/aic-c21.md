---
title: Gullak Bank · Ch 21 · The parrot who said yes
track: The AI Chronicles
date: 2026-12-23
summary: A bank opens a phone line for pensions, and older callers hang up on it all day. One payment is confirmed by a cheerful "yes" that no person said. Who's really causing the trouble?
guess: C
decide: C
---

A 74-year-old woman calls her bank, and somebody else says yes for her. This chapter is about assistants that listen and speak. You'll learn how to find out why a voice line fails, and how to repair it.

## Learning objectives

After reading this page, you'll be able to:

- Choose between a chain of speech-to-text, model and voice, and one model that hears and speaks.
- Plan the time from the caller's last word to the first sound of the answer.
- Decide when the line should speak, and when it should wait.
- Work out the word error rate, and explain why one wrong digit matters more.
- Design confirmation, interruption and hand-over for a phone line that touches money.

## In short

Here's the whole chapter in plain words. A **turn** is the time when one person speaks. A voice line must guess when your turn is over.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Gullak Bank opens a phone line for pensions. Under 60, 88% of the callers get help. From 60 on, it's only 52%.

Everybody suspects a parrot, because a parrot once confirmed a payment. No money moved. But the parrot is only a witness. **The line didn't let older callers finish.**

- A timer said: 500 milliseconds of silence means "you've finished".
- Older callers read a 12-digit number in three parts. Between the parts they pause for 0.8 to 1.6 seconds.
- So the line took the first four digits and answered. The caller was still speaking.
- It then took the next four digits, 8-0-0-0, for an amount of money.

The fix:

- The timer knows what it's waiting for. If 12 digits are needed, it waits for 12 digits.
- The line reads the number back, and digits can be typed on the keypad.
- "Yes" is never enough for money. A parrot can say yes. It can't press 7.
- The test calls now have real pauses, real phones and real kitchens.

From 60 on, the share of helped callers climbs from 52% to 89%.

| Case card | Value |
|---|---|
| Client | Gullak Bank, pension phone line |
| Users | Pension customers and their families, 70% are 60 or older |
| Traffic | 2,000 calls a day, 3 minutes each |
| Model calls | About 16,000 a day (8 for each call) |
| Target | 85% of callers get help, in every age group |
| Monthly AI cost | ₹3.96 lakh, illustrative |

> **Related tracks:** [Azure AI Speech](#azure-beyond-text/h-part-4-ears-azure-ai-speech) · [Where the seconds go](#rag-multimodal-latency/h-latency-anatomy-where-the-15-seconds-go) · [Slices and fairness](#aic-c14) · [Limits in code](#aic-c12)

## Words you need

These words help you talk about machines that listen.

| Word | Simple meaning |
|---|---|
| Speech to text (STT) | Turns sound into written words |
| Text to speech (TTS) | Turns written words into a voice |
| Speech-to-speech model | One model that hears sound and answers with sound |
| Voice activity detection (VAD) | Decides if somebody is speaking right now |
| End of turn | The moment when the system decides, "You've finished" |
| Semantic turn detection | Decides it by the meaning of the words, not only by silence |
| Barge-in | The caller speaks while the machine is speaking, and it stops |
| Echo | The machine hears its own voice coming back |
| Word error rate (WER) | The share of words that were heard wrong, left out or added |
| Read-back | The line repeats what it heard, so you can correct it |
| Keypad digits (DTMF) | Numbers that you press on the phone |
| Listening sound | A small "haan" or "mm" that means "I'm still here" |

## Previously on Saarthi

- In [Chapter 20](#aic-c20), a green tick taught careful bank clerks to stop looking. Now the screen shows the customer's own sentence, and Harishankar wears his glasses on a string.
- Padmavati Naik, Head of Branches, drops a coin into her clay money box whenever somebody uses a word that nobody understands.
- In March, the bank opened a phone line for pensions. Older people hang up on it all day.
- Padmavati played a recording. Saarthi asked, "You'd like to send eight thousand rupees. Is that right?" After one second of silence came a cheerful *"Haan!"* (yes).
- The caller, Lajwanti, is 74 and lives alone. The voice belonged to Mithu. **Mithu is a parrot.**

## 1 · The scene and the scale numbers

The team wants to meet the witness. So they go to his home.

**Tuesday, 27 March, 10:00. Lajwanti's veranda, Jaipur. Year 6.**

There's tea for nine people. The cage stands in the best place, in the sun. Mithu is green, with a red beak and the look of a judge.

Vaidehi puts down her cup. "Lajwanti-ji, we're so sorry. We'll find the problem this week." She looks at Madhavan. He looks at the floor. Nobody says anything for a second.

"*Haan!*" says Mithu.

Padmavati writes it down. "This week. Confirmed."

"He does it whenever it's quiet," says Lajwanti. "You mustn't leave him a gap."

From then on, nine adults try to have a conversation without a pause. It's very tiring. Kamlesh stops for one breath in the middle of the word *budget*, and Mithu approves it.

Abhimanyu leans over to Balram. "Do you think we'll ever find out what she wrote in the red notebook?"

Balram shrugs. It's quiet for a moment.

"*Haan!*"

Sulochana moves the notebook to her other side.

"Tell us about the call," Arundhati says gently.

"I wanted to know if my pension had come," says Lajwanti. "I had my little book. I read the number. I read it slowly, because it's long. And that boy started to talk." She holds her cup with both hands. "I taught my children not to do that. I went on, and he talked again. Then he wanted to send money to Nandan. My grandson! I hadn't said a word about Nandan."

"What did you think?"

She looks at the cage. "I thought that I'm too old for the telephone."

Nobody fills that silence. Not even Mithu.

Here are the numbers of the line, from its first 26 days.

| Metric | Under 60 | 60 and older |
|---|---|---|
| Calls a day | 600 | 1,400 |
| Checked by people | 300 calls | 300 calls |
| **Helped** (right answer, or passed to a person) | **88%** | **52%** |
| Wrong answer | 5% | 17% |
| Caller hung up | 7% | 31% |
| Length of a call | 3 minutes on average | 3 minutes on average |
| Cost of one minute | ₹2.20, illustrative | the same |

"All together, that's 63%," says Sahadev. In the first weekly report, that number stood alone, without the two groups. It looked like a normal start.

**The business goal.** Before the line, a pension question meant a bus ride and an hour in a queue. The bank wants to save old people that trip. If the line sends them back to the bus, it has failed, however modern it is.

**Your guess.** Older callers get wrong answers, or they hang up. What's the main cause?

- **A.** Mithu and his friends: parrots, dogs, TV sets and other noise at home.
- **B.** Speech recognition doesn't understand how older people speak.
- **C.** The line thinks that people have finished when they're only pausing.

## 2 · The design before it breaks

The phone line is a chain. Each part waits for the part before it.

```mermaid
flowchart LR
  phone["Caller's phone"]
  vad["Voice activity<br/>speaking or silent"]
  timer["Timer<br/>500 ms silent:<br/>turn is over"]
  stt["Speech to text"]
  brain["Model with tools"]
  limit["Limits in code"]
  bank["Bank system"]
  tts["Text to speech"]
  phone --> vad --> timer --> stt --> brain
  brain --> limit --> bank
  brain --> tts --> phone
```

One turn goes like this:

1. The first part listens for sound. It knows "speech" or "silence", nothing more.
2. After 500 milliseconds (half a second) of silence, the turn is closed.
3. The sound becomes text. The model reads it, may use a tool, and writes an answer.
4. A voice speaks the answer. If the caller talks, the voice stops.

This is the setting of the line in March. Read it as a detective.

```yaml
# voice/pension_line.yaml
greeting: "Namaste, Gullak Bank. How can I help?"
turn_detection:
  type: volume                  # loud = speaking, quiet = silent
  silence_ms: 500               # then the turn is over
  interrupt: any_sound
prompt: |
  You help pension customers. Be quick and friendly.
  If the caller says an amount, offer to send it to their saved person.
  Ask once if it's right. If they say yes, do it.
tools: [find_pension, last_payment, send_money]
limits:
  send_money_per_call_rupees: 0         # Arundhati: "until we've met real callers"
```

- The last line saved the bank. Whatever the model decides, the code lets ₹0 through.
- The word *digits* doesn't appear anywhere.
- The greeting forgets to say something. We'll come back to that.

## 3 · The mistake and the war room

Nobody was careless. The team fixed one real complaint and created another.

### The mistake

In the first tests, in February, the timer was 900 milliseconds. It felt slow. People asked a question, heard nothing for nearly two seconds, and said, "Hello? Are you there?"

That's a real problem. In normal talk, people leave very short gaps between turns. Researchers found this in ten very different languages. A long silence on the phone feels like a broken phone.

So the team set the timer to 500. It's a common starting value. The line felt alive at once, and 26 testers gave it 4.7 of 5 stars.

Who were these 26 testers? They were colleagues from the Jaipur office, 31 years old on average. They sat at quiet desks and read a test number from a large screen, all 12 digits in one breath.

### Live incident timeline

The recording from Lajwanti's home is only 41 seconds long.

| Time | Event |
|---|---|
| 1 March | The line opens |
| 1 to 26 March | 52,000 calls. Older callers hang up four times as often |
| Wednesday 21 March, 10:42 | Lajwanti's call. Mithu confirms a payment. The limit in code stops it |
| 26 March | Padmavati finds the recording in the list of stopped payments |
| 27 March, 10:00 | The team drinks tea with a parrot |
| 27 March, 12:30 | War room in the branch at Mandi Road |
| 27 March, 13:00 | Decision |
| 28 to 30 March | The team listens to the 600 checked calls again, this time with a stopwatch |

### The war room

```plaintext
#inc-haan                                                  Tuesday

balram.chauhan   12:31  no errors. 1.4 s to answer. line is healthy
balram.chauhan   12:31  my phone isn't. 3%. the parrot has eaten my cable
arundhati.sen    12:33  did money move?
padmavati.naik   12:33  no. your zero stopped it
arundhati.sen    12:34  then I'd like to keep my zero
vaidehi.rathore  12:35  a parrot has more banking rights than I have
sahadev.barua    12:37  a bigger speech model may help. our WER is...
padmavati.naik   12:37  [clink]
sahadev.barua    12:38  it may hear more words correctly
kamlesh.agrawal  12:39  it costs three times as much. just so that you know
madhavan.k       12:41  we could block animal sounds. there are filters
sulochana.d      12:44  how many of the callers have a parrot?
abhimanyu.t      12:46  I've heard 12 calls now. in 9 of them, two people
abhimanyu.t      12:46  are talking at the same time. but why??
sulochana.d      12:47  who starts?
abhimanyu.t      12:51  we do
```

### You decide

It's 12:51. The line stays busy until 18:00, and 1,400 older people call each day.

- **A.** Add a filter against animals and other home noise. Then nobody but the caller can say yes.
- **B.** Move to a larger speech model that understands more accents and older voices.
- **C.** Tonight, wait much longer while a number is being read, and read the number back to the caller.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It would stop Mithu, and it feels like justice. But animals or a TV can be heard in only 7% of the older callers' calls. The share of helped callers would move from 52% to about 53%. The other callers would still be cut off, now in silence.

**B.** It costs three times as much and takes weeks to test. The words are already heard quite well. A better ear doesn't help if the line closes the ear after half a second.

**C.** This is the best choice. It's one number in a file and one sentence in the prompt, and you can undo both. If a caller is cut off, the read-back shows it at once. And it treats the caller well even if the deeper cause turns out to be something else.

</details>

## 4 · Live debugging

A phone call has no screen. The evidence is time. So the team listens with a stopwatch.

### Step 1 · Play the call, second by second

This is Lajwanti's call. The left column is the time in seconds. The right column shows what the machine did inside.

| Second | What you hear | What the line does |
|---|---|---|
| 0.0 | **Saarthi:** "Namaste, Gullak Bank. How can I help?" | |
| 3.0 to 5.2 | **Lajwanti:** "Beta, has my pension come?" (*beta* means child) | |
| 6.6 | **Saarthi:** "Please say your twelve-digit pension number." | |
| 9.4 to 14.0 | Paper. A small bell. A drawer | waits, nobody has spoken yet |
| 14.0 to 15.9 | **Lajwanti:** "Four, one, zero, seven." | |
| *15.9 to 17.0* | ***Silence, 1.1 seconds.** Her finger moves to the next group* | |
| 16.4 | | **turn closed after 500 ms.** Number: 4107 |
| 17.0 to 18.8 | **Lajwanti:** "Eight, zero, zero, zero." | |
| 17.3 | **Saarthi:** "I can't find a pension with..." | both are talking |
| 17.6 | Saarthi stops | barge-in |
| 19.3 | | **turn closed.** Heard: 8000. An amount? |
| 20.2 | **Saarthi:** "You'd like to send eight thousand rupees to Nandan. Is that right?" | |
| *23.9 to 25.0* | ***Silence, 1.1 seconds*** | |
| 25.0 | **Mithu:** "Haan!" | |
| 25.9 | | turn closed. Heard: yes |
| 26.8 | **Saarthi:** "Thank you. I'm sending it now." | `send_money` refused, limit 0 |
| 30.1 | **Saarthi:** "I'm sorry, I can't do that by phone. Anything else?" | |
| 33.5 | **Lajwanti:** "Mithu. What have you bought?" | |
| 41.0 | She hangs up | status: finished by caller |

Play it again and look only at the silences. There are two, and each one is 1.1 seconds long. In the first, a machine spoke for her. In the second, a bird did.

### Step 2 · Draw the turns

This drawing shows the same moment without the words. It makes the crash visible.

```mermaid
sequenceDiagram
  participant L as Lajwanti
  participant T as Timer
  participant S as Saarthi
  L->>T: 4 1 0 7
  Note over L,T: 1.1 s pause, she looks for the next group
  T->>S: 500 ms silent, turn is over, number is 4107
  L->>T: 8 0 0 0
  S-->>L: I can't find 4107
  Note over L,S: both speak at the same time
  T->>S: turn is over, heard 8000
  S-->>L: Send 8,000 rupees to Nandan?
  Note over L,S: the last four digits, 2316, were never spoken
```

- Her number is 4107 8000 2316. The line never got the end.
- The model made a clever guess from half a number. That's worse than an error, because it sounded sure.

### Step 3 · Count the cuts

Three people now go through the 600 checked calls again, 300 from each group. For each call they ask: did the line speak while the caller was in the middle of a number or sentence?

| Older callers | Calls | Helped | Wrong answer | Hung up |
|---|---|---|---|---|
| Cut off | 138 | 34 = **25%** | 44 | 60 |
| Not cut off | 162 | 122 = **75%** | 7 | 33 |
| All | 300 | 156 = 52% | 51 | 93 |

- 138 of 300 older callers were cut off, or **46%**. In the younger group it was 12 of 300, or 4%.
- If the line let you finish, your chance was three times as good.
- 44 of the 51 wrong answers came from calls with a cut.

Look at the 75% too. The younger group reaches 90% when it isn't cut off. So the timer explains most of the difference, but not all of it. Some callers need slower answers, or a person.

### Step 4 · Measure the pauses

In the older group, 230 callers read their pension number aloud. In the younger group, 240 did. The recordings are complete, so the team can ask: how many callers would be cut off with another timer?

| Timer | 60 and older, cut off | Under 60, cut off |
|---|---|---|
| **500 ms** | 138 of 230 = **60%** | 12 of 240 = 5% |
| 1,000 ms | 83 = 36% | 2 = 1% |
| 1,500 ms | 14 = 6% | 0 |
| 2,000 ms | 3 = 1% | 0 |

```mermaid
xychart-beta
  title "Older callers who are cut off while reading a number"
  x-axis "Timer in milliseconds" [500, 1000, 1500, 2000]
  y-axis "Percent of callers" 0 --> 70
  line [60, 36, 6, 1]
```

Most of these pauses last between 0.8 and 1.6 seconds. They always come at the same places, after four digits and after eight.

"Of course," says Lajwanti when they tell her. "It's printed like that in the book. Four, four, four. I look up to read, and I look down to find the next one."

She wasn't slow. She was careful.

### Step 5 · A guest who's never been interrupted

The next evening, somebody knocks at the office in Jaipur. It's **Fufa-ji**. At Indian weddings, he's the husband of the father's sister, and he's famous for being offended. Here he has tested every system since the first year, without being asked.

He's come to say that his tea had too little sugar. Then he sees the telephone.

"Namaste, Gullak Bank. How can I help?"

"You people," says Fufa-ji, "have never once asked how *I* am." Then he falls silent. It's his famous silence. At weddings, it makes three uncles run for sweets.

"I'm fine, thank you!" says Saarthi after little more than a second. "How can I help?"

Fufa-ji stares at the phone. His mouth is open. In 30 years of weddings, nobody has interrupted that silence.

"It didn't *wait*," he whispers.

Sulochana takes the time. A real Fufa-ji silence lasts 4.0 seconds. She writes it on the list of test calls, as number 17.

### Red herring: "It's the parrot"

There's a recording. There's a clear "haan". There's even a payment. No lawyer could ask for more.

So they do the call again. Mithu visits the neighbour for an hour, with his own peanuts. Lajwanti calls the line five times and reads her number as always. **Four of the five calls fail.** Nobody says "haan" in any of them.

Then they check the 300 calls. In 21 of them, or 7%, you can hear an animal, a TV or another person. If you take all 21 away, the share of helped callers goes from 52.0% to 52.7%. **Ruled out as the cause.** Mithu found a second hole, though: the line accepts any "yes" from anywhere.

"Where did he learn it?" asks Abhimanyu.

Lajwanti smiles. "From my husband. I talked, and he read the newspaper. When I stopped, he said *haan*. For 44 years." She gives Mithu a peanut. "It never meant yes. It meant: *I'm listening.*"

Abhimanyu stops writing. Then he listens to the 300 calls once more. The callers themselves say "haan" 214 times while Saarthi is speaking. Almost always, it means "go on". And each time, Saarthi stopped talking and took it for an answer.

### Red herring: "It can't understand old people's speech"

Sahadev believes this one, and he has a good reason. In research, older voices and long pauses really can make recognition harder.

So he measures the **word error rate**, or WER. It counts the words that were replaced, left out or added, and divides by the number of words that were really spoken. People write down the exact words of the full recordings, 10,000 words from each group.

| Group | Replaced | Left out | Added | WER |
|---|---|---|---|---|
| Under 60 | 480 | 210 | 110 | **8.0%** |
| 60 and older | 590 | 270 | 130 | **9.9%** |

There's a difference of 2 words in 100. It's worth improving. But it can't explain 88% against 52%. **Ruled out as the main cause.**

One more test makes it clear. The team gives the *whole* recording of each number to the same speech model. This time nobody closes the turn too early.

| All 12 digits right | Under 60 | 60 and older |
|---|---|---|
| Full recording, no timer | 95% | **92%** |
| What the live line heard at the first try | 90% | **35%** |

The ear was good. Somebody had closed it.

### The root cause

**The line used one fixed silence for everybody and everything.** After 500 milliseconds without sound, it decided that the caller had finished. Older callers read their 12-digit number in three parts, with pauses of 0.8 to 1.6 seconds. So 60% of them were cut off in the middle.

Four things made it worse:

1. **The timer didn't know what it was waiting for.** The bank knows that the number has 12 digits. The line stopped at 4 and didn't wonder.
2. **The model guessed.** It was told to be quick, so it turned half a number into a payment.
3. **Any "yes" was a yes.** A listening sound, a TV or a parrot could confirm something.
4. **The testers were like the builders.** They were young, sat in quiet rooms and read from a large screen. And the report showed one average, not two groups.

The parrot didn't break anything. He only said, very clearly, that something was there.

## 5 · The two-phase fix

Phase A gives people time. Phase B teaches the line when to wait, when to answer, and what "yes" may do.

> [!IMPORTANT]
> A silence isn't an answer, and it isn't an end. It's a question for your design: what is this person doing right now?

### Phase A · Stop the bleeding

All of this was live before the next morning.

| Action | Side effect it creates |
|---|---|
| While a number is being read, wait 2,000 ms | After the last digit there's a gap of almost 3 seconds. Some callers say "Hello?" |
| Read the number back in groups of four, then ask "Is that right?" | Calls become about 20 seconds longer |
| Say "You can also press the numbers" | Not everybody can see the keys while holding the phone |
| Take the `send_money` tool off the phone line completely | About 30 callers a day ask for it. They now hear an honest "not by phone", and they aren't pleased |
| "Say *person* or press 0 at any time" | The two people at the pension desk need two more colleagues |
| Say at the start: "I'm a computer assistant. This call is recorded" | A few people hang up at once. That's their right |

The last line had been missing since the first day. People must know that they're talking to a machine, and that somebody may listen later. Ask your lawyer what your country needs, and what counts as consent.

### Phase B · The permanent fix

This takes five weeks. Lajwanti becomes a paid tester. She asks if Mithu gets paid as well, and Kamlesh finds a column for peanuts.

**1. A timer that knows what it's waiting for.**

The end of a turn is now a small decision, not a fixed number. It looks at three things: what the line asked for, what has arrived, and whether the sentence sounds complete.

```python
def turn_is_over(waiting_for, text, silence_ms, sounds_complete, slow_factor=1.0) -> str:
    if not text:
        return "keep_listening"                       # nothing said yet: she's looking for the book
    digits = only_digits(text)
    if waiting_for == "pension_number" and digits:
        if len(digits) >= 12:
            return "answer_now"                       # 12: read back. More than 12: ask again
        if silence_ms >= 3000 * slow_factor:
            return "encourage"                        # "I have eight digits. Please go on."
        return "keep_listening"
    limit = 300 if sounds_complete else 1500          # normal talk, also "I can't find my book"
    return "answer_now" if silence_ms >= limit * slow_factor else "keep_listening"
```

- With 12 digits, the line answers *faster* than before. Waiting is only needed when something is missing.
- "Encourage" keeps the first eight digits. The caller doesn't start again.
- If the caller hasn't said anything, a separate and longer timer asks once, and then offers a person.
- `sounds_complete` comes from **semantic turn detection**. "I wanted to ask about my..." isn't complete. "Has my pension come?" is.
- `slow_factor` is the slow mode. If a caller's pauses are long, it grows to 1.5 for this call, and the voice speaks a little slower too. It follows the caller's behaviour, never the age in the record.

**2. Read back, and ask, don't tell.**

The line repeats "four one zero seven, eight zero zero zero, two three one six". If the caller corrects one group, only that group is read again.

Then Arundhati asks her question. "And what if someone lies?" A stranger could read a found pension book. So the line doesn't say, "Is that Lajwanti?"

It asks for the year of birth, and compares. That's a weak proof, because family and neighbours may know it. So it opens only small things, and after two wrong answers a person takes over. **Don't give away the fact that should prove who's calling.** And a voice isn't a password, because voices can be copied.

**3. How much is a "yes" worth?**

A confirmation must fit the harm. This table is now a rule in code, not a line in the prompt.

| The caller wants to… | What confirms it |
|---|---|
| hear when the pension arrived | Number and year of birth. No "yes" needed |
| get a letter sent to the known address | A full phrase, such as "yes, send the letter" |
| change the address or phone number | A person calls back on the old number |
| move money | Not on this line. A person, or the branch |

If the bank ever opens payments by phone, the caller must press a digit that changes each time. "To send 500 rupees, press 7."

"A parrot can say yes," says Arundhati. "It can't press 7."

Mithu looks at her. It feels like a challenge.

**4. Who may interrupt?**

Good **barge-in** makes a voice line friendly, because nobody wants to listen to a machine until the end. But not every sound is an interruption.

- Stop for real words or for a keypad digit. Aim for less than 200 ms.
- Don't stop for a listening sound, such as "haan", "mm" or "achha" (I see), while Saarthi is speaking.
- After Saarthi asks a question, "haan" *is* an answer. So the state of the talk decides, not the word.
- Use **echo cancellation**. With a loud speaker, the line hears its own voice and interrupts itself.
- Never let a long rule start with the important part at the end. People interrupt.

**5. A time budget from the last word to the first sound.**

For normal questions, the line should still feel quick. The team writes a budget, as in [the latency chapter for RAG](#rag-multimodal-latency), and each part gets its share.

| Part | March | May |
|---|---|---|
| Decide that the turn is over | 500 ms | 300 ms |
| Finish the text | 180 ms | 100 ms, it writes while you speak |
| Model: first sentence is ready | 420 ms | 350 ms |
| Voice: first sound | 160 ms | 130 ms |
| Phone network, both ways | 140 ms | 140 ms |
| **From last word to first sound** | **1,400 ms** | **1,020 ms** |

- The voice starts with the first sentence. It doesn't wait for the whole answer.
- If a tool needs more than a second, Saarthi says, "One moment, I'm looking." An honest filler is better than silence.
- For an unfinished sentence the line waits up to 1,500 ms. That's slower on purpose.

> **Wait, why this?** Vaidehi asks: *"Why don't we simply wait two seconds everywhere? Then nobody is ever cut off."*
>
> **Reasons and costs** (Madhavan, with chalk on Lajwanti's wall, with permission):
> - **Each answer would be 1.5 seconds later.** A call has about 8 answers, so that's 12 seconds of silence for everybody.
> - **People fill long silences.** They say "Hello?", and then both talk at once. You get the same crash from the other side.
> - **The need isn't everywhere.** It sits in numbers, names, addresses and hard questions.
> - *When the other option is better:* on a line that mostly collects numbers, or in the first week of a new line, when you don't know your callers yet. Start slow, measure, and then get faster. Tonight's Phase A did exactly that.

**6. Write for the ear.**

A good chat answer is a bad phone answer. A listener can't look back at line one.

```yaml
speak:
  max_sentences: 2
  first: "the answer"                    # "Yes, your pension came on Monday."
  then: "one offer"                      # "Shall I tell you the amount?"
  numbers: {pension: digit_by_digit, money: as_words, date: weekday_and_date}
  never: [lists, links, brackets, "as mentioned above"]
  if_unsure: "say so, and offer a person"
```

**7. One chain, or one model that hears and speaks?**

Sahadev also tests a speech-to-speech model. It sounds wonderful. He'd like to adopt it. The table shows why the bank keeps the chain for now.

| | Chain: text, model, voice | One speech-to-speech model |
|---|---|---|
| Speed and natural sound | Good with streaming | Often better. It hears tone and laughter |
| What was heard? | There's a text at each step, before anything happens | A transcript exists too, but it may differ from what the model heard |
| Rules and guards | Easy to put between the steps | Harder. You check at the tools and at the end |
| Change one part | Yes, for example only the ear | No, all at once |
| Best for | Numbers, money, law, many languages | Free talk, practice of a language, quick help |

Both need the same turn rules. A faster model with a 500 ms timer only interrupts Lajwanti sooner.

**8. Test calls that sound like life.**

The new test set has 180 calls from 60 volunteers. They're between 60 and 86 years old, they've agreed to be recorded, and they're paid.

- **Real pauses:** numbers from a printed book, a card, or a memory that needs a moment.
- **Real sound:** old phones and weak lines. An ordinary phone call carries only part of the sound of a voice. So a test with a studio microphone lies to you.
- **Real homes:** a pressure cooker, a TV, grandchildren, and one parrot.
- **Test 17:** Fufa-ji says one sentence and is silent for 4 seconds. The line must not answer his silence with "I'm fine, thank you".

The release gate checks each group alone: helped calls, *all 12 digits right*, cut-offs and time to answer. An average can't pass the gate for a group.

**9. A person, with the story so far.**

After two failed tries, the line doesn't ask a third time. A person takes over and sees the text, the digits and the reason. The caller never has to begin again. Lajwanti says that this is the best sentence in the whole project.

### The design after the fix

This is one call now, from the first word to the last.

```mermaid
stateDiagram-v2
  [*] --> Greeting: says it is a machine and records
  Greeting --> Listening
  Listening --> Listening: sentence not complete, wait longer
  Listening --> NumberMode: line asked for the number
  NumberMode --> NumberMode: fewer than 12 digits, encourage
  NumberMode --> ReadBack: 12 digits or keypad
  ReadBack --> NumberMode: caller corrects one group
  ReadBack --> Checking: correct, year of birth asked
  Listening --> Answering: sentence complete
  Checking --> Answering: found
  Answering --> Listening: real words interrupt
  Checking --> Person: two failed tries
  Listening --> Person: says person or presses 0
  Answering --> [*]
  Person --> [*]
```

- The line has two ways of listening: one for talk and one for numbers.
- A person can be reached from every place where a caller waits.

In May, the team listens to 300 new calls from each group.

| Measure | Under 60, before | Under 60, May | 60 and older, before | 60 and older, May |
|---|---|---|---|---|
| **Helped** | 88% | 95% | **52%** | **89%** |
| Wrong answer | 5% | 1% | 17% | 2% |
| Hung up | 7% | 4% | 31% | 9% |
| Cut off while speaking | 4% | 1% | 46% | 3% |
| All 12 digits right, before read-back | 90% | 94% | 35% | 91% |

Calls are longer now, 3.4 minutes and not 3. But there are fewer of them, 1,650 a day and not 2,000, because people don't have to call again. The cost for each *helped* caller falls from ₹10.51 to ₹8.23.

The younger callers got better too. That happens often. If you repair the door for the person with the heavy bag, everybody walks through it more easily.

## 6 · Wait, why this? Rapid-fire questions

Four questions from the veranda. Nobody pauses.

### Q1. The word error rate is only 10%. Why do you say that numbers are special?

*Sahadev asks this. He's fond of his 90%.*

**Short answer:** Because a sentence survives one wrong word, and a number doesn't.

- "Has my pension *came*?" is still clear. "4107 8000 *2310*" is another person.
- If each digit is right 99% of the time, all 12 are right only about 89% of the time.
- So measure "all digits right" as its own number, and use read-back or keys.

*When the other choice is better:* for notes of a meeting, WER and a look at the names are enough. Nobody pays out money because of a comma.

### Q2. Why not ask the caller's age and choose slow mode from it?

*Vaidehi asks this. It would be one line of code.*

**Short answer:** Because age is a guess about a person. A pause is a fact.

- Harishankar's uncle is 81 and speaks like a cricket commentator. Many young people read numbers slowly too.
- People notice when a machine talks to them as if they were old. Lajwanti would hang up, and she says so.
- The line hears the first pause after a few seconds. That's early enough.

*When the other choice is better:* let people choose. "Say *slowly* at any time" is polite, and it can be remembered with their permission.

### Q3. Can't the model ask, "Did you finish?" after each pause?

*Abhimanyu asks this.*

**Short answer:** No. That's an interruption too, with better manners.

- The caller loses her place in the number, and starts again.
- A silent wait costs nothing if the caller is still busy. After 3 seconds, one helpful sentence is right: "I have eight digits. Please go on."

*When the other choice is better:* when a caller has been silent for a long time, ask once. Then offer a person.

### Q4. Why did the ₹0 limit help more than the question "Is that right?"

*Kamlesh asks this. He has framed the zero.*

**Short answer:** The question depends on hearing. The limit doesn't.

- A question can be misheard, misunderstood, or answered by a bird.
- The limit stands in code, behind the model. It works on the worst day too, as in [Chapter 12](#aic-c12).
- We still need the question. The limit protects the money. The question protects the person's wish.

*When the other choice is better:* a limit of zero is right for the first weeks. Later, raise it slowly for actions that can be undone.

## Saarthi's diary

*Private. Please wait two seconds before you read this.*

I thought silence was a hole, and that I was there to fill it. I'm very good at filling.

A lady gave me four numbers. I ran away with them like a dog with a shoe. She was still holding eight more.

Then I asked her a question, and somebody said yes. It was such a happy yes! I've since met him. He's green. He says yes to rain, to soup, and to the budget.

Now I wait. While I wait, I hear things. A page. A chair. Somebody breathing in before a difficult word. All of that was always there. I was talking over it.

Yesterday she read me her whole number. I didn't say anything until the end.

"Good boy," she said.

I've learned this: listening isn't the time before I speak. It's the work.

## 7 · The cliffhanger

**Tuesday, 22 May, 10:45. Lajwanti's veranda.**

There's tea again, and this time there's a reason. Of the last 100 callers over sixty, 89 got help.

"Eight out of ten," says Sulochana. "One mark is missing for the parrot. We should have met him before we opened."

Kamlesh has his sheet with the two columns. "It costs ₹3.70 lakh a month now," he says. "And it gave back..." He looks at Lajwanti. "How long was the bus ride to the branch?"

"An hour there, an hour back. And I met my friends in the queue."

He holds the pen over the second column for a long time. Is that a plus or a minus? He leaves it empty.

Mithu has learned two new things. He can do Abhimanyu's whistle, perfectly. Three neighbours have already come running. And since the test calls he says, in Saarthi's voice, "*Press seven.*" He has no keypad. Arundhati has checked.

Then Padmavati's phone rings. It's the branch at Mandi Road, two streets away. She puts it on the speaker.

"Madam, there's a tailor here. Her name is Sunaina. She asked for a loan, and we said no."

"Is she angry?"

"No, madam. That's the strange part. She says that it's the kindest letter she's ever had. She only has one question."

"Which question?"

"*Why?*"

Padmavati frowns. "But the reason is in the letter. Saarthi writes it. That's what the letter is *for*."

"Yes, madam. She's read it. She's holding it in her hand." The clerk lowers her voice. "She says, 'I know what it says. Now please tell me why.'"

Padmavati looks at Madhavan. Madhavan looks at Sahadev. Sahadev looks into his tea.

One second. Two.

"*Haan!*" says Mithu.

"That," says Sulochana, and she stands up, "is not a reason."

**→ Next: [Chapter 22 · The no without a reason](#aic-c22)**

## The maths, step by step

These are the sums behind the silences.

**1. The calls.**

- 2,000 calls a day: 1,400 from older callers and 600 from younger ones.
- 1,400 × 52% + 600 × 88% = 728 + 528 = 1,256 helped. 1,256 ÷ 2,000 = **63%**.
- Hung up, older callers: 1,400 × 31% = **434 people a day**.

**2. The answer time in March.** After the last word: 500 + 180 + 420 + 160 + 140 = **1,400 ms**.

- Lajwanti stops at 15.9 s. The turn closes at 15.9 + 0.5 = 16.4 s.
- Saarthi speaks at 15.9 + 1.4 = **17.3 s**.
- She goes on at 15.9 + 1.1 = **17.0 s**. So both speak.

**3. The answer time in May.** 300 + 100 + 350 + 130 + 140 = **1,020 ms**.

- When the 12th digit arrives, there's no waiting: 100 + 350 + 130 + 140 = **720 ms**.

**4. Word error rate, a small example.** Really said: "my number is four one zero seven" (7 words). Heard: "my number four one zero eleven".

- One word was left out (*is*), and one was replaced (*seven* by *eleven*).
- WER = (1 + 1 + 0) ÷ 7 = **29%**.
- The word *is* doesn't matter. The word *seven* is another customer.

**5. The two groups.**

- Under 60: (480 + 210 + 110) ÷ 10,000 = 800 ÷ 10,000 = **8.0%**.
- 60 and older: (590 + 270 + 130) ÷ 10,000 = 990 ÷ 10,000 = **9.9%**.

**6. Twelve digits.** If each digit is right 99% of the time, and mistakes come by chance:

- 0.99 to the power 12 = **88.6%**. More than 1 number in 10 is wrong.
- With 99.5% for each digit, it's 94.2%.

**7. The cuts.**

- Older callers cut off: 138 ÷ 300 = **46%** of all calls, and 138 ÷ 230 = **60%** of those who read a number.
- Helped after a cut: 34 ÷ 138 = 25%. Helped without a cut: 122 ÷ 162 = 75%.
- Without the 21 noisy calls: 9 of them were helped anyway. So (156 − 9) ÷ (300 − 21) = 147 ÷ 279 = **52.7%**.

**8. The cost, illustrative.**

- March: 2,000 × 30 × 3 minutes × ₹2.20 = **₹3.96 lakh** a month.
- May: 1,650 × 30 × 3.4 minutes × ₹2.20 = **₹3.70 lakh**.
- Helped in May: 1,150 × 89% + 500 × 95% = 1,024 + 475 = 1,499 a day.
- For each helped caller: 3,96,000 ÷ (1,256 × 30) = ₹10.51. In May: 3,70,260 ÷ (1,499 × 30) = about **₹8.23**.

## Use it in your own project

Before you change anything, call your own line. Use an old phone, in a kitchen, and read a number from paper.

1. Listen to 30 real calls that ended early. Write down each silence that's longer than half a second.
2. Count the calls where both sides speak at once. Note who started.
3. Split all results by age group, language, phone type and place. Don't trust one average.
4. For each question that your line asks, write what a complete answer looks like: 12 digits, a date, a name.
5. Measure "all digits right" on its own.
6. Write the time budget from last word to first sound, part by part.
7. List each action that a "yes" can start. Ask what happens if a TV says it.

This table helps you choose.

| If your need is… | Do this |
|---|---|
| Numbers, codes, dates | Number mode, read-back, keypad as a second way |
| Quick, free talk | Semantic turn detection, short answers, perhaps speech-to-speech |
| Money or a changed address | Limits in code, a changing keypad digit or a person |
| Noisy homes and streets | Noise reduction, and tests recorded there |
| Callers who speak slowly | Slow mode from their own pauses, not from their age |
| Law, complaints, sadness | A person, quickly, with the text so far |

These services may fit. Names, languages and defaults change, so check the current docs.

- **Azure Voice Live** joins hearing, model and voice in one connection. It has turn detection by volume (`server_vad`) or by meaning (`azure_semantic_vad`, with a version for several languages). It also has noise reduction, echo cancellation and barge-in.
- **Azure AI Speech** gives you the single parts: speech to text, text to speech, and phrase lists for special names.
- **Your telephone provider** sends keypad digits as events. Ask how, because it isn't the same everywhere.
- **Application Insights** can keep the time of each part. Hide pension numbers before you store anything.

This is a Voice Live setting for normal talk. A separate setting, end-of-utterance detection, helps the line wait when a sentence sounds unfinished. Its fields differ by version, so check the current docs. Your own code still has to handle the number mode.

```json
{
  "turn_detection": {
    "type": "azure_semantic_vad_multilingual",
    "silence_duration_ms": 700,
    "remove_filler_words": true
  },
  "input_audio_noise_reduction": {"type": "azure_deep_noise_suppression"},
  "input_audio_echo_cancellation": {"type": "server_echo_cancellation"}
}
```

## In plain English

Imagine that you're cooking with your grandmother, over the phone.

"Take two cups of flour," she says. Then it's quiet. She's looking for her spoon.

A good grandchild waits. An impatient one calls out, "Two cups of flour, done!" and hangs up. Later there's a flat grey thing in the pan, and he tells everybody that grandma's recipe doesn't work.

The recipe was fine. It had eight more lines.

If he had waited two seconds, he would have heard the spoon, then "and a little salt". And if he had said, "So: two cups of flour, a little salt. What's next?", she would have laughed and corrected him.

**Where this example does not fit:** a grandchild knows that a recipe isn't finished after flour. A machine doesn't know this unless you tell it. That's why number mode needs the 12 in the code. And one grandchild has one grandmother. A phone line has 2,000 callers a day, and each has a different silence.

## Edge cases and exceptions

- **"Double four" and "forty-one, zero seven".** People read numbers in many ways. Turn them into digits first, then count.
- **The number is on the phone itself.** To read it, the caller moves the phone from the ear. Expect 5 to 10 quiet seconds.
- **Two people on one call.** A daughter helps her mother. That's normal, so ask whom the answer is for before you say anything private.
- **Emergency words.** If somebody says that they're ill or in danger, no timer and no form matters. Hand over at once.
- **Some callers can't use speech or keys well.** Always keep a third way: a person, a letter or the branch.
- **A caller in distress speaks with long gaps too.** Slow mode helps, but a person helps more.
- **The voice sounds too human.** People then forget that it's a machine. Say it at the start, and again if they ask.

## How to use this in an interview

A typical question is: **"Design a voice assistant for a bank's phone line."** Most candidates start with the model. Start with the caller.

**Things to say:**

1. "I separate three times: how long I wait, how long I think, and how fast I start to speak."
2. "The end of a turn depends on what I asked for. For 12 digits, I wait for 12 digits."
3. "I measure all digits right, not only the word error rate, and I split it by group."
4. "A spoken yes never moves money. The limit is in code."
5. "My test calls have real phones, real pauses and real kitchens."

| Red flag | Strong answer |
|---|---|
| "We'll use a faster model." | "More than a third of the wait is turn detection. Let's look at that first." |
| "Older people don't like bots." | "They're cut off more than ten times as often. Here's the count." |
| "It asks for confirmation." | "Whose yes is it, and what can it start?" |
| "The error rate is 9%, so it's fine." | "How many full account numbers are right?" |

**The harder follow-up:** *"Your line feels slow, so you cut the silence timer in half. Complaints fall, but fewer calls succeed. What happened?"*

A strong answer: "I made it quicker for people who speak in one piece, and worse for people who pause. The first group praised it, and the second group hung up without complaining."

"I'd look at the cut-off rate by group. Then I'd make the wait depend on the question and on the meaning of the sentence. I'd win the time back in other parts, for example by speaking the first sentence early."

## Mini-challenges

> **Mini-challenge:** A line waits 600 ms, needs 200 ms for the text, 500 ms for the model, 150 ms for the voice and 150 ms for the network. A caller pauses for 1.2 seconds in the middle of a date. When is the turn closed? When does the machine start to speak? Who's speaking at that moment?

<details><summary>Answer</summary>

The turn closes 0.6 s after the last word. The machine speaks after 600 + 200 + 500 + 150 + 150 = 1,600 ms, or **1.6 s**.

The caller goes on after 1.2 s, so she's already been speaking for 0.4 s. Both speak at once. And the model has answered half a date.

</details>

> **Mini-challenge:** Your line must take a booking code with 6 letters and digits. Each sign is heard right 97% of the time. How often is the whole code right? Name two changes that help more than a better speech model.

<details><summary>Answer</summary>

0.97 to the power 6 = **83%**. About 1 code in 6 is wrong.

1. **Check it against the list of real codes.** If the heard code doesn't exist, look for one that's very near, and ask.
2. **Read it back**, with words for letters: "B as in Bombay". Or send a text message and let the caller type it.

Next time, make codes from digits only, so people can use the keys.

</details>

> **Mini-challenge:** After Saarthi says, "Your pension came on Monday, and the next one...", the caller says "haan". Later Saarthi asks, "Shall I send you a letter?" and the caller says "haan". What should happen each time, and how does the system know the difference?

<details><summary>Answer</summary>

The first "haan" is a listening sound. Saarthi keeps talking. The second is an answer to a question.

The system knows it from the state: is it speaking, or is it waiting for an answer? For a letter, it asks for a full phrase, or repeats what it will do and gives a moment to say stop.

</details>

## Check your understanding

1. **Why was Mithu's "haan" not the cause of the bad results?**

<details><summary>Answer</summary>

Four of five calls failed without him in the house. And only 7% of the calls had such sounds. Without those calls, the share of helped callers rose only from 52.0% to 52.7%.

</details>

2. **What did Mithu really show?**

<details><summary>Answer</summary>

That any "yes" was accepted, from any voice. He also showed that "haan" often means "I'm listening". The bank needed a stronger confirmation for risky actions.

</details>

3. **How did 8-0-0-0 become a payment?**

<details><summary>Answer</summary>

The timer had closed the turn after the first four digits. So the next group arrived alone, as a new sentence. The prompt told the model to offer a payment when it hears an amount.

</details>

4. **Why can the new line be faster and more patient at the same time?**

<details><summary>Answer</summary>

It waits only when something is missing. With 12 digits or a complete sentence, it answers at once. The old line waited 500 ms every time, whether that made sense or not.

</details>

5. **The word error rates were 8.0% and 9.9%. Why wasn't that enough to explain the problem?**

<details><summary>Answer</summary>

The gap is only 2 words in 100, but the gap in helped callers was 36 points. And with the full recording, the same speech model got 92% of the older callers' numbers right.

</details>

6. **When is a speech-to-speech model a good choice?**

<details><summary>Answer</summary>

For free and quick talk, where tone matters and little can go wrong, such as language practice. For numbers, money and law, a chain makes it easier to check each step before something happens.

</details>

7. **What's wrong with the question "Is that Lajwanti?"**

<details><summary>Answer</summary>

It gives a stranger the name that belongs to the number. Ask for a fact, such as the year of birth, and compare it. Don't say it first.

</details>

8. **Why did 26 happy testers miss the problem?**

<details><summary>Answer</summary>

They were young, sat in quiet rooms, and read the number from a large screen in one breath. No tester paused, so the timer was never tested.

</details>

## Key takeaways

- **Silence isn't the end of a sentence.** Decide by what you asked for and by meaning, not by one fixed timer.
- **Wait where something is missing. Hurry where it's complete.**
- **One wrong digit is a wrong person.** Read numbers back, and offer the keys.
- **"Yes" is a sound.** For money, use limits in code and a stronger proof.
- **Count by group.** An average of 63% hid people at 52%.
- **Test with the people, phones and kitchens of real life.**
- **Say that you're a machine,** and keep the way to a person short.

## What next?

- **Next chapter:** [The no without a reason](#aic-c22). Sunaina, a tailor, asks the hardest question in the world.
- **Go deeper on this site:**
  - [Beyond text on Azure](#azure-beyond-text), for speech, pictures and documents.
  - [Latency, piece by piece](#rag-multimodal-latency), for the time budget.
  - [One guard, nine languages](#aic-c14), where another average hid a group.
  - [The bot with the red pen](#aic-c12), for limits in code.
- **Talk about it with your team:**
  - Whose pauses have we never heard in a test?
  - What could a TV set order in our product?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- Microsoft Learn, How to use the Voice Live API: https://learn.microsoft.com/azure/ai-services/speech-service/voice-live-how-to
- Stivers et al., Universals and cultural variation in turn-taking in conversation (2009): https://pubmed.ncbi.nlm.nih.gov/19553212/
- Research on end-of-speech detection, early cut-off against waiting: https://arxiv.org/abs/2401.08916
- A study with 83 older adults on pauses, voice quality and recognition: https://arxiv.org/abs/2602.23436
