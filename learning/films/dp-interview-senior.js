LabFilm.kit("dp-interview-senior", `
# dp-interview-senior | 🍱 | Five dishes, / one empty bowl
@title 🍛 🥗 🍚 🥣
- You order a full lunch. One bowl stays empty. Do you send everything back? {shake 4}
@stall
r: Two people gave a good answer in our interview today. Only one got the job. {sign Two good answers, one job}
p: Was it about food? No onions today? I still serve lunch, and I say so. {table 🍛🧅}
@scene office | Kavita, interviewer ; Anjali, candidate
Kavita: One screen needs five answers. One doesn't come. What do you do? {sign 5 questions, 4 answers}
- The first person said: show an error. That's safe, and it's not wrong. {sign Answer 1: show an error}
Anjali: First, I have a question. Which one is missing? {look anjali}
@scene desk | Mary, buying manager
Mary: I only want to see my order. Why do I get an error? {sign ⚠️ Error}
- Her order was there. Only the delivery day was missing. {look mary}
- One small gap, and the whole screen is gone. {dark}
@map a 📱 Screen > b 🚪 Front door > c 📦 Order ; b > d 💳 Credit ; b > e 🚚 Delivery
- The front door asks all of them at the same time. {b>c ?} {b>d ?} {b>e ?}
- Order and credit answer. Delivery says nothing. {ok c d} {hot e}
- So it waits only a short time. Then it goes on. {cut b>e} {no e}
@decide Only the delivery day is missing | 🚚
- Now you. What should Mary see on the screen?
A An error for the whole page = Then one small gap takes everything away. B is better: show the rest, and say it.
B* Her order, and a clear note = Good choice! She can go on, and she knows what's missing.
C Her order, without a word = Then she may think that nothing will come. B is better: say it openly.
@compare 🍛 Must be there | 🧅 May be missing
- Decide it before the trouble. No order? Then an error is right. {left The order} {left Missing? An error}
- No delivery day? Then a note is enough. {right The delivery day} {right Missing? A note}
- Show what you have, say what is missing. {rule Show what you have, | say what is missing.}
@lesson 🍱 | Say where it breaks. | Plan for the missing part. | Serve the rest
r: Anjali said where it breaks. That was the job.
j: So I plan for the missing part before it's missing.
p: One empty bowl is no reason to stay hungry! {hop thing}
- On the page, 22 questions ask you where it breaks.
`);
