LabFilm.kit("react-azure-deploy", `
# react-azure-deploy | 🍽️ | The guest with / yesterday's menu
@title 🍽️ 📜
- A guest opens the menu and orders dish 14. The cook looks at him. Dish what? {shake 2}
@time 09:00 💻 Tab opens | +16:02 🚀 New version | +16:04 ⬜ White page
- One browser tab. It has been open since nine in the morning. {hot 1}
- At two minutes past four, a new version goes out. Everything is green. {show 2} {ok 2}
- Two minutes later, somebody clicks in the old tab. {show 3} {no 3}
@scene desk | Priya, creator ; Mohan, product manager
Priya: We're in the middle of our review. And the page is white! {table 💻} {shake priya}
- Mohan takes a screenshot and sends it to the developers. With one word.
- "Again?" {dark} {sign 💬 Again?}
@map a 💻 Old tab > b 🚪 Entrance > c 📁 Files
- The tab still runs the morning's code. So it asks for a file from the morning. {a>b old file} {hot a}
- But the new version has replaced every file. {cut b>c} {no c}
- By half past four, there are 3,412 errors. {num 3,412 | errors by 16:30}
@decide Tomorrow, the next version goes out | 🚀
- Now you. Many tabs will be open again. What do you do?
A Release late at night = Somebody always has a tab open, even at night. C is better: keep the old files.
B Tell everybody to reload = And who is halfway through a form? C is better: keep the old files.
C* Keep the old files, too = Good choice! The old tab finds its file, and nobody notices anything.
@stall
j: But then we keep old files for ever!
p: No. Only until the last guest with the old menu goes home. {table 📜🍲}
r: At PulseStream, that's 30 days. {sign 📁 Old files stay 30 days}
@place 1 | 📁 Old files | +✨ New files | +🔔 A message
- So the new files come next to the old ones. {show 2}
- And a small message says: there's a new version. {show 3} {bubble 3 New version!}
@scene desk | Priya, creator ; Manoj, platform engineer
Priya: A new version? I'll finish this first, and then I click. {sign 🔔 Refresh when you like}
Manoj: And until then, I look after two versions. Both must work. {look manoj}
- That's his price for her quiet afternoon. {rule A release isn't finished | while old tabs are still open.}
@lesson 🍽️ | Open tabs run the old version. | Keep its files, and say what's new. | Dish 14 is still on
r: Open tabs still run the old version.
j: So keep its files, and tell people about the new one.
p: Dish 14? Of course. It's tea. All my dishes are tea! {hop thing}
- On the page, a creator comes back from a holiday to a very, very old tab.
`);
