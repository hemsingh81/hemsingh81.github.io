LabFilm.kit("react-context-state", `
# react-context-state | 📢 | The loudspeaker / in the street
@title 📢 😴
- A loudspeaker tells the whole street the time. Every second. Who can still sleep here? {shake 1}
@stall
r: PulseStream had one big box for shared data. The user was in it, the colours, the cart. {sign 📦 One box for everything}
r: Then somebody added the live viewer counter. And every page became slow. {sign 📦 + a live counter}
j: But one box is so easy to find!
p: If my price changes, must the barber stop his work and listen? {table 📢💈}
@map a 📢 Big box > b 👤 Header ; a > c 🛒 Cart ; a > d 👀 Counter
- This box is called Context. It gives a value to every part below it. {hot a}
- Now the counter changes. Only one part needs that. {a>d one more}
- But all the readers hear it, and all of them draw again. {a>b one more} {a>c one more} {shake b c}
@place 1 | 📍 One part | +📢 Context | +📻 A small store
- So sort your data first. If only one part needs it, keep it there. {hot 1}
- If many parts need it, and it rarely changes, Context is fine. {show 2} {bubble 2 Who is the user?}
- Shared, and changes all the time? Use a small store. Each part listens only to its own value. {show 3} {bubble 3 Only the counter}
@decide A music app: your name, and the playing time | 🎵
- Now you. The name changes rarely. The playing time changes every second. Where do they live?
A Both in one box = Then the whole app draws again every second. B is better: two different homes.
B* Name in Context, time in a store = Good choice! The clock now moves only the progress bar.
C Hand both through every part = Then ten layers carry things that they don't need. B is better: two homes.
@compare 📻 A small store | 🧾 It costs
- With a store, quick changes stay quiet for all the others. {left Only one part draws} {left Fast changes are fine}
- But it's one more tool to learn. Often you can just pass a finished part down. {right One more tool} {right Often not needed}
- So look at the data before you look at the tools. {rule Sort your data first, | then choose the tool.}
@lesson 📢 | Sort the data first. | Fast changes need a quiet place. | No loudspeaker for one person
r: Sort your data first. Every kind has its own home.
j: Fast changes need a place where only one part listens.
p: And please, somebody turn off that loudspeaker. I know what time it is! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
