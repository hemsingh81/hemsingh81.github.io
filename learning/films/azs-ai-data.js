LabFilm.kit("azs-ai-data", `
# azs-ai-data | 🗝️ | The helper with / every key
@title 🤖 🗝️
- This helper answers every question. Really every question. {hop 1}
@scene desk | Nisha, data and AI lead ; Kavita, architect
- Tuesday, 08:40. Nisha puts her laptop on the desk. She doesn't say a word. {table 💻}
Kavita: A teacher asked our assistant about prices. That's harmless. {sign 💬 A harmless question}
Kavita: Wait. This comes from a finance file! {sign 📄 A private finance file} {shake kavita}
Nisha: That was a test account. Next time, it's a customer. {look nisha}
@stall
j: So the model is bad. We need a cleverer one!
p: My helper had the key to every cupboard. Does a cleverer helper need fewer keys? {table 🗝️🗄️}
@map a 🙋 Teacher > b 🤖 Assistant > c 🔎 Search > d 📚 All files
- The assistant only reads what the search brings. {a>b question} {b>c find}
- And the search could open every file. {c>d open} {hot d}
- Nobody had told it who may read what. {no c}
@place | 🙋 Who asks? | +🔎 Allowed files | +💬 Answer
- So now, it first looks at who is asking. {hot 1}
- Then it brings only the files that this person may read. {show 2} {1>2 name}
- The answer comes from those files alone. {show 3} {rule If you can't open it, | the helper can't use it.}
@time 09:00 🚪 Access ends | +11:00 🤖 Still quoted | +Next day 🔄 New copy
- Then a surprise. Somebody loses access to a folder at nine. {hot 1}
- At eleven, the assistant still quotes it. {show 2} {hot 2}
- The search uses a copy of the permissions. It's renewed about once a day. {show 3}
@decide One day is too long for secret files | 🗝️
- Now you. The copy is too old for secret files. What do you do?
A Take a cleverer model = It gets the same files from the same old copy. B is better: ask the source.
B* Check again at the source = Good choice! Just before the answer, your app asks the real list. That costs a little time.
C Report a broken service = It isn't broken. It works with a copy. B is better: ask the source.
@scene desk | Nisha, data and AI lead ; Kavita, architect
Nisha: Same question, same account. Look. {table 💻}
- It couldn't find that in documents you can access. {sign 🔎 Not in your documents}
Kavita: That's the best answer this week. {hop kavita}
@lesson 🗝️ | First ask who is asking. | A copy of the rules gets old. | Not every key for the helper
r: The search must know who is asking.
j: And its copy of the rules can be old.
p: A good helper, yes. But I keep the finance cupboard! {hop thing}
- On the page, you close the second gap that Shweta found.
`);
