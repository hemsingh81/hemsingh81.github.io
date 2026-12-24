LabFilm.kit("azs-interview-tier1", `
# azs-interview-tier1 | 🪪 | The card, / not the secret word
@title 📱 🪪
- An app opens the database, and it has no password. How? {hop 2}
@scene desk | Ritu, platform lead ; Neha, candidate
Ritu: Our app needs the database. Where do you put the password? {table 📱🗄️}
Neha: In a safe. In a very good safe! {sign 🔑 In a very good safe}
Ritu: And how does the safe know that it's the app?
- Neha opens her mouth. And she closes it again. {look neha}
@scene office | Shweta, security engineer ; Amit, developer
Shweta: Our key is in a public code example. I change it now. {sign 🔑 Everybody can read it}
- One click. And three apps stop. {dark} {sign 📱📱📱 Three apps stop}
Shweta: Which apps used that key?
Amit: I hoped that you knew. {dark off} {hop amit}
@stall
p: The guard at the big office doesn't want a secret word. He looks at my card. {table 🪪🏢}
j: And who made the card?
p: The building. That's why he trusts it.
@map a 📱 App > b 🪪 Azure > c 🗄️ Database
- Azure makes a card for the app. The app asks, and gets a pass for a short time. {a>b pass?} {b>a pass}
- The database trusts Azure, and it opens. {b>c trust} {ok c}
- Nobody typed a secret. {rule No password to keep, | no password to leak.}
@decide Two copies of one app, the same rights | 🪪
- Now you. Two copies of the app need the same rights. What do you do?
A* One card for the job = Good choice! Both copies use it. A new copy works as soon as it starts.
B One card for each copy = That works. But you give every right twice, and you clean up twice. A is better: one card for the job.
C One password for both = Then the secret is back, in two places. A is better: one card for the job.
@scene desk | Ritu, platform lead ; Neha, candidate
Neha: So the card opens every door? {table 🪪}
Ritu: It opens nothing, until you give it a role. {sign 🪪 The card needs a role}
Neha: Then I give it one. The smallest that works. {hop ritu}
@lesson 🪪 | Azure looks after the card. | You give it the smallest role. | The card, not the secret word
r: Azure makes the card, and looks after it.
j: And I give it only the role that it needs.
p: My secret word? I forgot it years ago! {hop thing}
- On the page, you take a role away, and the app still gets in.
`);
