LabFilm.kit("why-identity", `
# why-identity | 👓 | I need my glasses / to find my glasses
@title 👓 🔍
- Something is in a very safe place. So safe that nobody can get it. {hop 2}
@stall
p: My glasses are in one of these boxes. The label says which one. {table 📦📦📦}
p: But without my glasses, I can't read the label! {sign 👓 ❓}
r: Our order API had the same problem. With a password.
@scene office | Kavita, architect ; Rohan, junior developer
- Monday. A laptop was stolen, so they check all secrets. {table 💻📋}
Kavita: Who knows the password of the orders database? {sign 🔑 Who knows it?}
Rohan: Maybe eleven people. Two have left. {num 11 | people know the password}
Kavita: And when did we last change it? {look kavita}
Rohan: Never. We were afraid that something breaks. {dark}
@map a 🧾 Order API > v 🔐 Key Vault > p 🔑 Password
- Rohan wants to lock the password in Key Vault, a safe for secrets. {hot v}
- But what does the API show to open the safe? {a>v ❓} {shake a}
- Another password? And where do we hide that one? {sign 🔑🔑🔑 A key for the key?}
@decide The order API runs in Azure | 🧾
- Now you. How does it prove who it is?
A* Use a managed identity = Good choice! Azure knows the app and signs it in. You never see a password.
B Put a password in Key Vault = That's safer than today. But the app needs something to open the vault. A is better: remove the password.
C Keep it in the app settings = Everybody who manages the app can read it there. A is better: then there's nothing to read.
@map a 🧾 Order API > e 🪪 Entra ID ; a > d 🗄️ Orders
- Now Azure itself says to Entra ID: I know this app. {a>e it's me}
- The app gets a token, a short signed pass. {sign 🎫 A pass, not a password}
- The database checks the pass, and what the app may do. {a>d 🎫} {ok d}
@scene office | Kavita, architect ; Rohan, junior developer
Kavita: Who knows the password now? {table 💻📋}
Rohan: Nobody. There isn't one! {hop rohan} {sign 🎉 No password}
Kavita: Good. But give each service its own identity, with small rights. {rule A secret that doesn't exist | can't be stolen.}
@lesson 👓 | First remove the secret. | Hide only what must stay. | No glasses, nothing to lose
r: First, remove the secrets. Managed identity does that in Azure.
j: And the few that must stay go into Key Vault.
p: The doctor repaired my eyes. Now I have no glasses to lose! {hop thing}
- On the page, you help a program that runs outside Azure.
`);
