LabFilm.kit("azs-interview-tier1", `
# azs-interview-tier1 | 🪪 | The app / without a password
@title 📱 🪪
- An app opens the database, and it has no password. How? {hop 2}
@stall
r: This is a favourite interview question. What is a managed identity? {sign What is a managed identity?}
r: Most people begin with the password. Where do we hide it? {sign 🔑 Where to hide it?}
j: In a very secret place. And we change it often!
p: At the big office, the guard knows my card. Nobody asks me for a secret word. {table 🪪🏢}
@map a 📱 App > b 🔑 Password > c 🗄️ Database
- The old way. The app carries a password, and shows it to the database. {a>b read} {b>c show}
- But a password can be copied, forgotten, or left in a file. {shake b}
- And someone must change it, again and again. {no b}
@map a 📱 App > b 🪪 Azure > c 🗄️ Database
- The new way. Azure gives the app an identity, like a staff card. {hot b}
- The app asks Azure for a pass that works only for a short time. {a>b pass?} {b>a pass}
- The database trusts Azure, so it opens the door. {b>c trust} {ok c}
- Nobody typed a secret, and nobody can lose one. {rule No password to keep, | no password to leak.}
@decide Five copies of the app, one database | 🪪
- Now you. Several copies of the app need the same access. A card can belong to one app, or be shared. What do you choose?
A One password for all copies = Then one secret sits in many places. C is better: a shared identity, without a password.
B Keep a password in the code = Everyone who reads the code can see it. C is better: a shared identity.
C* One shared identity = Good choice! It's called user-assigned. You create it once, and give it to every copy.
@compare ✅ It gives | 🧾 It needs
- Now say both sides in the interview. There's no secret to store or change. {left No secret to store}
- But the card alone opens nothing. You must also give it the right role. {right The right role}
- And give only the role that the app needs. {right Only what's needed}
@lesson 🪪 | Azure looks after the identity. | You give it only the right role. | The card, not the secret word
r: Azure looks after the identity.
j: And I give it only the role it needs.
p: The guard knows the card. And I can't forget a secret word! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
