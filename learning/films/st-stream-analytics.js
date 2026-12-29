LabFilm.kit("st-stream-analytics", `
# st-stream-analytics | 🧂 | The recipe / that said "as always"
@title 🖥️ 🔌 ❓
- One man knows how it works. And tomorrow, he has a free day. {hop 1}
@scene office | Kiran, operations ; Rahul, data
- Saturday morning. The alarm program is standing still. The screen is black. {table 🖥️🔌}
- Rahul types three lines, very fast. {hop rahul}
Rahul: It's running again! {sign ✅ Running}
Kiran: And who starts it tomorrow?
- Rahul doesn't say anything. {look rahul}
@map e 📚 Event Hubs > j ⚙️ Job > t 🗄️ Table ; j > f 📨 Message
- So they build it again, in Azure. Kiran has the keyboard. {hop j}
- Readings go in. The job applies the rule. {e>j 17}
- One line goes into a table, and one goes to a phone. {j>t alarm} {j>f alarm}
- On Sunday, one line doesn't fit. The table says no. {no t} {sign 17B}
- The job tries again and again. Everything else is waiting. {hot j}
@decide One line will never fit. It's an alarm job | 🚧
- Now you. What should the job do with this line?
A Try again forever = Then every other alarm waits behind it. B is better.
B* Drop it, and tell somebody = Good choice! The others get through, and one person knows about the hole.
C Switch the job off = Then nobody gets an alarm at all. B is better.
@stall
p: Once, I was away for a day. My neighbour made the soup. {table 🍲🧂}
j: Did you write down how?
p: Of course! "Salt: as always." {sign 🧂 As always}
@scene office | Kiran, operations ; Rahul, data
Kiran: This page is for tomorrow. I've written it, not you. {table 📄}
Rahul: But I've built it!
Kiran: That's why. You'd write "as always". {hop kiran}
- {rule Your work is finished | when somebody else can do it.}
@lesson 🧂 | Running isn't always working | One line can stop everything | Write one page for the others
r: Look at the delay, and not only at the green word.
j: And decide early what happens to a line that doesn't fit.
p: The soup? Nobody could eat it. My neighbour likes salt! {hop thing}
- On the page, Rahul is holding two kulfis. He isn't allowed to put them down.
`);
