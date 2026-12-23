LabFilm.kit("sre-cheatsheet", `
# sre-cheatsheet | ⏳ | Lunch break: / four minutes a month
@title 🍛 ⏳
- A shop promises to be open almost always. So how long may the owner eat lunch? {hop 2}
@stall
r: In a meeting, somebody always asks for more. 99.9% isn't enough. Make it 99.99! {sign 99.9% or 99.99%?}
j: Why not? It's only one more nine.
p: Percent, percent! Tell me in minutes. How long may I close my stall? {table 🍛⏰}
r: That's the best question in the whole meeting.
@place 1 | 😌 99.9% | +😰 99.99%
- Take a month of 30 days. With 99.9%, you may fail for 43 minutes. {num 43.2 | minutes a month}
- With one more nine, only 4 minutes are left. For the whole month. {show 2} {num 4.3 | minutes a month}
- This allowed time has a name: the error budget. {bubble 2 No lunch!} {sign Error budget: allowed failure}
@map a 📟 Alarm > b 🏃 Wake up > c 🔍 Look > d 🔧 Repair
- Now think of one bad night. The alarm rings, and a person wakes up. {a>b ring!}
- She looks for the problem, and repairs it. Four minutes are gone very quickly. {b>c} {c>d} {no d}
@decide The boss wants 99.99% | 🎯
- Now you. Your boss wants 99.99% for the payment page. What do you say?
A Yes, of course = Then one bad night breaks the promise. B is better: show the minutes first.
B* Show the minutes first = Good choice! 4.3 minutes a month. Now everybody talks about the real promise.
C No, impossible = Perhaps it's possible, but it asks a lot. B is better: show the minutes first.
@compare 🎯 Higher promise | 🧾 It costs
- Customers see fewer failures. {left Fewer failures}
- But repair must be almost automatic, and you have less room for changes. {right Repair in minutes} {right Less room for change}
- Turn the percent into minutes before you promise. {rule Turn the percent into minutes, | before you promise.}
@lesson ⏳ | 99.9% is 43 minutes a month. | 99.99% is about 4 minutes. | Can you eat that fast?
r: Three nines give you 43 minutes a month.
j: Four nines give you about 4. I'll never say "only one more nine" again.
p: Four minutes for a month of lunches? Then I promise less, and eat more! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
