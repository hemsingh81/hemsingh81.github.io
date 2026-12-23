LabFilm.kit("de-delta-streaming", `
# de-delta-streaming | 📒 | Ask the scorebook, / not the crowd
@title 📒 📣
- The crowd shouts: goal! The scorebook says: no goal. Which one counts? {hop 1}
@stall
r: One Monday, the UK shops had their best day ever. {sign 🎉 1.7 times the usual sales}
j: Wonderful! Did they get a cake?
r: They got congratulations. But it wasn't true. {sign ❌ Not true}
r: Two jobs had written in the same folder, at the same time. {sign ✍️ ✍️ 📁 Two jobs, one folder}
p: Two boys and one score board? Then every team wins! {table ⚽📋}
@map a 🌙 Night job > c 📁 Folder > d 📊 Report ; b 🔁 Returns job > c
- A folder only holds files. It doesn't know who is writing. {a>c files} {b>c files}
- The report read them all: 632 files. A normal Monday has about 410. {c>d 632 files} {no d}
@decide Which files belong to the table? | 📁
- Now you. The folder is full. How does a reader know which files count?
A* A list names them = Good choice! Only files in the list count. This list is called the log.
B All files in the folder = Then half-finished work counts too. A is better: a list names them.
C Only the newest files = Old files can be right, and new ones unfinished. A is better: a list names them.
@place 1 | 📒 The log | +📄 New file | +📄 Lost file
- Delta Lake works like this. Each table has a log, like a scorebook.
- A job first writes its new files. Then it adds one entry to the log. {show 2} {2>1 one entry}
- With the entry, the files count. Without it, they don't. {ok 2} {show 3} {no 3}
- Do two jobs clash? Then the log lets only one of them in. {sign Two at once? Only one gets in}
@compare 📒 It helps | 🧾 It costs
- Readers see a whole change, or nothing. And you can go back a few days. {left All or nothing} {left Go back a few days}
- But old files are cleaned away. So it isn't an archive. {right Old files go away} {right Not an archive}
- So don't look in the folder. {rule If it's in the log, it counts. | If not, it's only a file.}
@lesson 📒 | The log is the table. | A change is whole, or not there. | Ask the scorebook
r: The log is the table. The folder only holds files.
j: And a change is there completely, or not at all.
p: My customers shout goal at every match. Even at cricket! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
