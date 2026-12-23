LabFilm.kit("k8s-secrets-config", `
# k8s-secrets-config | 🪞 | The secret / in mirror writing
@title 🪞 ✍️
- You write a secret in mirror writing. It looks very strange. But is it safe? {hop 1}
@stall
r: Shekhar found a payment key in the shop's shared files. {sign 🔑 A key in the files}
r: Sixty engineers could read it, for seven months. {sign Sixty people, 7 months}
j: But it's encrypted! It looks like nonsense.
p: My daughter writes in mirror writing. I hold it to a mirror, and I read it. {table 🪞📝}
@map k 🔑 Key > b 🔤 Base64 > g 📁 Git > r 👀 Reader
- Kubernetes keeps passwords in a thing called Secret. {hot k}
- It writes them in base64. That's only another way to write text. {k>b abc} {b>g YWJj}
- Everybody who can read the file can turn it back. {g>r YWJj} {no b}
- Shekhar looked at all the old files too. He found 27 secrets. {num 27 | secrets in the old files}
@map a 🛒 App > i 🪪 Azure login > s 🗄️ Storage ; a > v 🔐 Key Vault
- What's better? A password that doesn't exist. {hot i}
- The app shows Azure who it is, and gets in without a password. {a>i it's me} {i>s OK} {ok s}
- Some keys must stay, like the one for payments. They live in Key Vault, a locked store. {a>v key, please} {ok v}
@decide A real key was in the shared files | 🔑
- Now you. Many people could read this key. What do you do first?
A* Make a new key = Good choice! The old key stops working. It doesn't matter who has a copy.
B Delete the file = The old versions still have it, and so do the copies. A is better: make a new key.
C Ask everybody to forget it = They're nice people, but copies don't forget. A is better: make a new key.
@place | 🆕 New key | 📖 App reads it | 🔎 Scan
- One surprise is left. You change the key, and the app still uses the old one. {hot 1}
- Many apps read it only once, when they start. {bubble 2 I read it yesterday}
- So the app must read again, or restart. {ok 2}
- And scan the files every time, because people forget. {ok 3} {rule Strange letters | are not a lock.}
@lesson 🪞 | Base64 hides nothing. | The best password doesn't exist. | Lock up the rest
r: Base64 hides nothing. Everybody can turn it back.
j: So first remove passwords. Then lock up the few that stay.
p: And my daughter now has a box with a real lock! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
