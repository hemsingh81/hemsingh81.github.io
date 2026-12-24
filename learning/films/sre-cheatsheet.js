LabFilm.kit("sre-cheatsheet", `
# sre-cheatsheet | ⏳ | Lunch break: / four minutes a month
@title 🍛 ⏳
- A tea stall is open 99.9 percent of the time. How long may lunch take? {hop 2}
@scene office | Vikram, CTO ; Kiran, SRE lead
- The sales director has a big customer, and a small wish. {sign 99.9% ➡️ 99.99%}
- It's only one more nine! Everybody nods. {hop vikram}
Kiran: And how many minutes is that? {clear} {look kiran}
- Silence. Somebody looks for a calculator. {table 📱☕}
Vikram: I say that number every week. And I don't know. {look vikram}
@bars Allowed failure in 30 days | 99% = 432 = 432 min | +99.9% = 43.2 = 43 min | +99.99% = 4.3 = 4 min 19 s
- Kiran opens one page. 99 percent is about seven hours. {hot 1}
- 99.9 is 43 minutes. {show 2}
- And one more nine? Four minutes. For the whole month. {show 3} {hot 3}
@stall
p: Four minutes? That isn't lunch. That's one spoon! {table 🍛🥄}
j: And if you can't find the spoon, the month is over!
@time Minute 0 📟 Ring | +Minute 2 👀 Look | +Minute 4 ⏳ Empty | +Minute 10 🔧 Repair
- One bad night, nothing works. Anjali's phone rings. {hot 1}
- After two minutes, she has read the numbers. {show 2}
- After four, the whole month is used up. {show 3} {no 3}
- And only now, the team chooses a repair. {show 4}
@decide The big customer wants 99.99% | 🎯
- Now you. What do you say to the sales director?
A Yes, that sounds good = Then one bad night breaks the promise. C is better: show the minutes first.
B No, that's impossible = Perhaps it's possible, but it costs much more. C is better: show the minutes first.
C* Show the minutes first = Good choice! Now everybody talks about the same thing.
@scene office | Kiran, SRE lead ; Vikram, CTO
- The sales director looks at the last row for a long time. {sign ⏳ 4 min 19 s}
Kiran: To take back a bad release, we need longer than that. {look kiran}
Vikram: Then we promise 99.9. That one we can keep. {sign ✅ 99.9%}
- Say it in minutes, before you promise. {rule Say it in minutes, | before you promise.}
@lesson 🍛 | 99.9% is 43 minutes. | 99.99% is about 4. | Count before you promise
r: Three nines are 43 minutes a month. Four nines are about 4.
p: So I promise a little less, and I eat with a spoon! {hop thing}
- On the page, five promises stand in one table, already in minutes.
`);
