LabFilm.kit("react-azure-deploy", `
# react-azure-deploy | 🍽️ | The guest with / yesterday's menu
@title 🍽️ 📜
- A guest still holds yesterday's menu. He orders the soup. But the kitchen threw the soup away. What now? {shake 2}
@stall
r: At PulseStream, the build passed and the release was green. {sign ✅ Release done}
r: But people had the shop open since the morning. Their pages broke. {sign 💥 Open tabs broke}
j: They can just load the page again!
p: Does the guest know that the menu is new? Who tells him? {table 🍲📜}
@map a 📱 Open tab > b 🚪 Front Door > c 📁 Files
- An open tab still runs yesterday's code. Now it asks for one more file. {hot a}
- The request goes through the entrance, Azure Front Door, to the files. {a>b old file} {b>c old file}
- But the release deleted yesterday's files. The page stops in the middle of a booking. {no c} {no a}
@place 1 | 📁 Old files | +✨ New files | +🔔 A message
- So the first help is simple. Put the new files next to the old ones. {show 2}
- Keep the old ones for a while. Yesterday's guest still gets his soup. {ok 1}
- And show a small message: there's a new version. {show 3} {bubble 3 New version!}
@decide One file is still missing | 📱
- Now you. A tab asks for a file, and it's really gone. What should the page do?
A Show an empty page = Then the user thinks that the shop is closed. B is better: load again, once.
B* Load itself again, once = Good choice! The page gets the new menu, and everything fits together.
C Load again until it works = Then it can turn in circles for ever. B is better: load again, but once.
@compare 🔔 It helps | 🧾 It costs
- Nobody loses a half-finished order, and you can go back quickly. {left Open tabs still work} {left A quick way back}
- But two versions live side by side, so both must work. {right Two versions at once} {right Old files to clean up}
- A release isn't finished when the build passes. {rule Think of the people | who still have yesterday's page.}
@lesson 🍽️ | Keep the old files for a while. | Load again once, and tell people. | Yesterday's menu still counts
r: Keep the old files for a while.
j: If one is missing, load again once, and tell people.
p: My menu never changes. So I never have this problem! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
