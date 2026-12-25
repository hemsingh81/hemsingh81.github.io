LabFilm.kit("why-storage", `
# why-storage | 🚲 | Who keeps a bicycle / in the wallet?
@title 🚲 👛
- A bicycle is useful. A wallet is useful too. But not one inside the other. {hop 1}
@scene office | Suresh, on call ; Rohan, junior ; Kavita, architect
Suresh: Our orders are tiny. But the database grows by 36 gigabytes a day! {sign 📈 +36 GB a day}
Rohan: That's me. I put the invoice PDFs in it. It was one line of code. {table 📄📄📄}
Kavita: And last night's backup? {look kavita}
Suresh: Still running. {dark}
@stall
p: My bicycle stands in the bicycle park. In my wallet, I only have the ticket. {table 🚲👛🎫}
r: Right, Gopal. The PDF is the bicycle. The database keeps the ticket.
@map a 🛒 Shop > b 🗄️ Database ; a > +c 📦 File store
- So the PDFs get their own home. {show c} {a>c 📄 PDF}
- The database keeps one small row, with the name of the file. {a>b 🎫 row} {ok b}
@decide Customers open invoices in the browser | 📄
- Now you. Rohan wants a shared folder, because no code changes. Where do the invoices go?
A On one web server = Then only that server has them, and on Sunday evening there are twelve. C is better: every server can reach it.
B In a shared folder = It really works. But a browser can't open it, so your API must carry every file. C is better: each file has a web address.
C* In Blob Storage = Good choice! Each file has a web address. A customer gets a short link, for one file only.
@compare 📁 Shared folder | 📦 Blob Storage
- An old label program can only open a folder path. It gets the shared folder. {left Old label program} {left Opens a path}
- A browser opens a web address. That's Blob Storage. {right Browser, your code} {right Opens an address}
@scene office | Kavita, architect ; Rohan, junior
Kavita: Your folder works, Rohan. So why not that one? {look kavita}
Rohan: Because customers read the invoices, and they have a browser. {sign 🌐 Who reads it?}
Kavita: And what does it cost us? {look kavita}
Rohan: New code, and two steps. First the file, then the row. {sign 1 📄 file, 2 🎫 row}
- That's a whole answer. {rule Ask who reads it, and how. | Then choose its home.}
@lesson 🚲 | Big files get their own home. | The database keeps the ticket. | Who reads it, and how?
r: Big files get their own home. The database keeps only the ticket.
j: And before I choose, I ask: who reads it, and how?
p: Good. Now, where did I put my ticket? {hop thing}
- On the page, you see why three copies don't bring back a deleted file.
`);
