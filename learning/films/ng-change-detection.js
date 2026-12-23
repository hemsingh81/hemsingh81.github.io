LabFilm.kit("ng-change-detection", `
# ng-change-detection | 🐓 | One man must get up, / the whole street wakes
@title 🐓 🏘️
- Early morning. One man must get up, and the rooster wakes the whole street. {hop 1}
@stall
r: Before a big sale, our shop page had small clocks that count down. Everything looked calm. {sign ⏱️ Looks calm}
r: But the browser checked the whole page about 70 times a second. {sign 70 checks a second}
j: So we need faster phones!
p: We have a rooster. One baker must get up at 4, and we're all awake! {table 🐓😴}
@map a ⏱️ Clock > b 🐓 Watcher > c 🏷️ Prices ; b > d 🖼️ Pictures ; b > e 🛒 Cart
- In the old way, a watcher sits in the app. A clock moves by one second. {a>b tick}
- The watcher calls: everybody, look, has something changed? {b>c changed?} {b>d changed?} {b>e changed?}
- Nothing has changed there. But all of them had to check. {sign Work for nothing}
@map a ⏱️ Signal > b 🔢 Its number ; c 🏷️ Prices ; d 🖼️ Pictures
- The new way is a signal: a value that knows who shows it. {hot a}
- Now only this one number is drawn again. The others sleep. {a>b tick} {ok b} {sign Only one small check}
@decide A picture show stops moving | 🖼️
- Now you. After the upgrade, an old picture show stands still. What do you do?
A Bring the watcher back = Then it moves, but the whole street is awake again. B is better: tell Angular.
B* Tell Angular what changed = Good choice! With a signal, Angular knows exactly where to look.
C Check again every second = That's a new rooster. B is better: only tell Angular when something changes.
@compare ⏰ With signals | 🧾 It costs
- The page has less work, and a tap gets a quick answer. {left Less work} {left Quick answers}
- But old parts that waited for the watcher can stand still. {right Old parts may stop} {right Measure and test}
- So remember. {rule Tell Angular what changed. | Then the rest can sleep.}
@lesson 🐓 | Say what changed. | Keep fast things small. | Let the street sleep
r: Say what changed, and only that part is drawn again.
j: And I keep the fast things small, and I measure.
p: And the baker got his own alarm clock. The rooster got a holiday! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
