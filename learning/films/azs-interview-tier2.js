LabFilm.kit("azs-interview-tier2", `
# azs-interview-tier2 | ☎️ | Half asleep, / and no free line
@title 😴 ☎️
- The machine is half asleep. And still, nobody gets through. {shake 2}
@scene control | Vikram, CTO ; Amit, developer
- It's lunchtime. People press Pay, and they get an error. {sign 💳❌ Payment failed}
Vikram: Is our machine too slow?
Amit: It has almost nothing to do. 15 percent. {sign 😴 Processor: 15%}
Vikram: And the payment partner?
Amit: They're fine. All green. {sign ✅ Partner: all green}
- Everybody is fine. And nothing works. {dark}
@map a 🛒 Shop > b ☎️ Port > c 🏦 Partner
- For each call to the partner, the shop needs a port. That's like a phone line. {hot b}
- New payment, new line. Next payment, next new line. {a>b call} {b>c call}
- And a used line must rest before the next call. {shake b}
@bars Lines for one machine at lunch | It has = 128 = 128 | +It needs = 6000 = 6,000
- Each machine has 128 lines. {hot 1}
- At lunch, it needs 6,000. {show 2} {hot 2}
@stall
p: My brother hangs up after each sentence. Then he calls again. {table ☎️}
j: And then he wonders why the line is busy?
@decide No free line at lunch | ☎️
- Now you. All the lines are in use. What do you do first?
A Take a bigger machine = This one was half asleep. The next one sleeps, too. C is better: keep the line open.
B Just try again more often = Each new try needs one more line. C is better: keep the line open.
C* Keep the line open = Good choice! One open line carries many payments, one after the other.
@scene control | Vikram, CTO ; Amit, developer
Amit: Now we don't hang up any more. {num 300 | lines in use, not 36,000}
Vikram: Then why do you want a new door to the internet? {clear} {look vikram}
Amit: Because we grow. But first, the partner must know our address. {sign 🚪 The next step}
- So don't ask only who is busy. {rule Ask what ran out, | not only what is busy.}
@lesson ☎️ | Quiet doesn't mean healthy. | First keep the lines open. | Don't hang up after each word
r: A quiet machine can still have no free line.
j: So first, I use the open line again.
p: I told my brother. He hung up! {hop thing}
- On the page, twelve machines help, too. But only until the next busy day.
`);
