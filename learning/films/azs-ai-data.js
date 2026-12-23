LabFilm.kit("azs-ai-data", `
# azs-ai-data | 🗝️ | The helper with / every key
@title 🤖 🗝️
- A clever helper answers every question. That can be the problem. {hop 2}
@stall
r: A teacher asked Manasi's AI assistant a harmless question about prices. {sign A harmless question}
r: It answered from a private finance file. {sign 📄 Private finance file!}
j: So the model is bad. Let's take a cleverer one!
p: My helper had the key to every cupboard. Was he bad, or did he have too many keys? {table 🗝️🗄️}
@map a 🙋 Teacher > b 🤖 Assistant > c 🔎 Search > d 📚 Documents
- The teacher asks. The assistant needs the right text for an answer. {a>b question}
- So the search looks through all the documents, and finds a good passage. {b>c find} {c>d look}
- But nobody told the search who may read what. {no c} {shake c}
- The model only used what it got. A cleverer one would do the same. {hot b}
@place | 🙋 Who asks? | +🔎 Allowed texts | +💬 Answer
- So first, the search must know who is asking. {hot 1}
- Then it finds only the passages that this person may read. {cool 1} {show 2}
- The model writes its answer from those. {show 3}
- The helper gets your keys, and no others. {rule If you can't open it, | the helper can't use it.}
@decide Access lost at 09:00. Now it's 11:00 | 🔎
- Now you. Someone lost access to a folder at nine. At eleven, the assistant still quotes it. What do you do?
A Buy a cleverer model = The model isn't the cause. It still gets the old text. C is better: update the permissions.
B Nothing, the service is broken = It isn't broken. The search keeps saved copies of permissions. C is better: update them.
C* Refresh the saved permissions = Good choice! The search keeps a copy of who may read what. Refresh it more often, or check at the source.
@compare ✅ It gives | 🧾 It costs
- Now each person gets answers only from allowed documents. {left Only allowed texts}
- But you must keep the permissions fresh, and test before each release. {right Fresh permissions} {right Tests before release}
@lesson 🗝️ | The search checks who is asking. | Saved permissions can be old. | Not every key for the helper
r: The search must check who is asking.
j: And its copy of the permissions can be old.
p: A good helper, yes. But not with every key of the house! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
