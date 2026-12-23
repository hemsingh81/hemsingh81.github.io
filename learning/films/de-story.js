LabFilm.kit("de-story", `
# de-story | 🕰️ | The clock that ticks, / and is wrong
@title 🕰️ 🚆
- This clock ticks all day. It's also one hour late. And you have a train to catch. {hop 2}
@stall
r: At OmniRetail, a seller sent a file with sales every night. {sign 📄 Sales file}
r: One night, it had a new column in the middle: loyalty points. {sign 📄 A new column}
j: So the job stopped with an error?
r: No. The job said: success. {sign ✅ Success}
p: When my clock stopped, I saw it. When it was only late, I missed my bus! {table 🕰️🚌}
@map a 📄 File > b ⚙️ Job > c 📊 Report
- The job only counted the columns. It didn't read their names. {a>b new column}
- So points became discounts, and discounts became tax. {b>c wrong place} {no c}
- The file had 90 days in it. So 90 days of history were wrong. {num 90 | days of wrong history}
- No alarm rang. Much later, somebody asked why the tax was so high. {sign 🔕 No alarm}
@decide The file has a new column | 📄
- Now you. A column is in a new place. What should the job do?
A Load it anyway = Then it ticks, but it's wrong. B is better: stop, and tell a person.
B* Stop and tell a person = Good choice! A late report is bad. A wrong one that nobody sees is worse.
C Guess the right column = It can guess wrong tomorrow. B is better: stop, and tell a person.
@place 1 | 🥉 Bronze: raw | +🥈 Silver: clean | +🥇 Gold: ready
- First, keep the file just as it came. This layer is called bronze.
- Then check it and clean it. That's silver. {show 2}
- Then shape it for the business. That's gold, and every number has an owner. {show 3}
@compare 🕰️ It helps | 🧾 It costs
- You find a wrong file early, and you still have the raw one. {left Found early} {left Raw data is kept}
- But some reports come late, and you store more. {right Some reports are late} {right More to store}
- Don't trust the word success alone. {rule A job can say success, | and still be wrong.}
@lesson 🕰️ | Keep the raw data. | Check before you load. | Ticking is not enough
r: Keep the raw data, so you can start again.
j: And check the file before you load it.
p: My clock ticks very well. It only shows the time of another country! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
